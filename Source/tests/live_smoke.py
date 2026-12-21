"""Developer test: run against a local LOCKDOWN v44 server. Requires websockets for testing only."""
import asyncio, json, sys, urllib.request, time, statistics
import websockets
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:18826'
for asset in ['/','/play','/map.js','/shared.js','/models.js','/characters.js','/audio.js','/client.js','/presentation.js','/batches.js','/lighting.js','/scene.js','/net-worker.js','/style.css','/lobby.js','/lobby.css','/theme.css','/signal.svg','/BarlowCondensed_700Bold_Italic.woff','/Inter_400Regular.woff','/Inter_700Bold.woff','/killfeed.js','/identity.js','/menu-art.jpg','/multiplayer.jpg','/api/maps',*['/vote-'+k+'.jpg' for k in ('harbor','desert','highlands','garden','coast','pit','suburb','opera','relay')]]:
    with urllib.request.urlopen(base+asset,timeout=5) as r:
        assert r.status==200 and r.read(),asset
        if asset.endswith('.js'): assert 'javascript' in r.headers['Content-Type'],asset
print('All tested HTTP routes, including audio and network worker, serve nonempty assets.',flush=True)
async def main():
    payload=json.dumps({'name':'Stability QA','map':'highlands','mode':'ffa','bots':0,'goal':20,'duration':120,'difficulty':'easy'}).encode()
    req=urllib.request.Request(base+'/api/lobbies',data=payload,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=5) as r: room=json.load(r)['id']
    url=base.replace('http://','ws://')+'/ws?room='+room
    async with websockets.connect(url,origin=base) as a,websockets.connect(url,origin=base) as b:
        await a.send(json.dumps({'type':'join','name':'Alpha'}));await b.send(json.dumps({'type':'join','name':'Beta'}))
        async def client(w,direction):
            states=[];uid=None;times=[];last=time.monotonic();end=last+8
            async def read():
                nonlocal uid
                while True:
                    m=json.loads(await w.recv())
                    if m['type']=='welcome':uid=m['id']
                    if m['type']=='state' and uid:
                        times.append(time.monotonic());states.append(m)
            task=asyncio.create_task(read())
            try:
                seq=0
                while time.monotonic()<end:
                    seq+=1
                    await w.send(json.dumps({'type':'input','seq':seq,'yaw':direction,'pitch':0,'forward':seq%80<40,'right':seq%80>=40,'jump':seq%40<8,'fire':seq%30==0}))
                    await asyncio.sleep(.025)
                assert uid and len(states)>80,(uid,len(states))
                live=[x for x in states if x['phase']=='live' and len(x['players'])==2];assert live
                assert max(x['you']['seq'] for x in live)>100
                pos={(round(p['x'],2),round(p['z'],2)) for m in live for p in m['players'] if p['id']==uid};assert len(pos)>10,len(pos)
                gaps=[(b-a)*1000 for a,b in zip(times,times[1:])]
                print('Player',uid,'snapshots',len(states),'positions',len(pos),'mean gap ms',round(statistics.mean(gaps),2),'max',round(max(gaps),2),flush=True)
                return uid
            finally:
                task.cancel();await asyncio.gather(task,return_exceptions=True)
        u,v=await asyncio.gather(client(a,0),client(b,1.5));assert u!=v
        with urllib.request.urlopen(base+'/health?room='+room,timeout=5) as r: h=json.load(r)
        assert h['humans']==2 and h['version'] == '44.0';print('Server tick diagnostics:',h['tickCount'],h['tickMaxMs'],'ms max',flush=True)
asyncio.run(main())
