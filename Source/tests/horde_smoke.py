"""Start a local server and pass its base URL as the first argument."""
import asyncio, json, sys, urllib.request, time
import websockets
base=sys.argv[1]
async def run():
    req=urllib.request.Request(base+'/api/lobbies',data=json.dumps(dict(name='Horde test',map='opera',mode='zombies')).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req) as r: room=json.load(r)['id']
    url=base.replace('http://','ws://')+'/ws?room='+room
    async with websockets.connect(url,origin=base) as a,websockets.connect(url,origin=base) as b:
        for sock,name in [(a,'A'),(b,'B')]:
            await sock.send(json.dumps(dict(type='join',name=name)))
        async def observe(sock):
            seq=0
            while True:
                msg=json.loads(await sock.recv())
                if msg['type']!='state': continue
                seq+=1
                if len(msg['players'])<2:continue
                assert msg['mode']=='zombies'
                if seq%40==0 and sock==a:print(msg['horde']['wave']['Queue']+sum(p['alive'] and p['team']=='CT' for p in msg['players']),[(p['name'],p['hp'],round(p['x'],1),round(p['z'],1)) for p in msg['players'][:4]])
                await sock.send(json.dumps(dict(type='input',active=True,seq=seq,use=True)))
                if msg['phase']=='match':
                    assert len(msg['players'])==2 and msg['round']==1
                    return seq
        print('Wipe after snapshots',await asyncio.wait_for(asyncio.gather(observe(a),observe(b)),50))
asyncio.run(run())
