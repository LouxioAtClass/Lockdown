"""12 live websocket clients across two independent lobbies; Python is QA only."""
import asyncio, json, time, urllib.request, statistics, sys
import websockets
base=sys.argv[1]
def room(name,mapname):
    req=urllib.request.Request(base+'/api/lobbies',data=json.dumps({'name':name,'map':mapname,'mode':'ffa','bots':0,'goal':100,'duration':120,'difficulty':'easy'}).encode(),headers={'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(req))['id']
async def client(roomid,i):
    async with websockets.connect(base.replace('http','ws',1)+'/ws?room='+roomid,origin=base) as w:
        await w.send(json.dumps({'type':'join','name':f'QA{i}'})); times=[]; last=None; uid=None; ack=0; population=0
        async def read():
            nonlocal uid,ack,population
            while True:
                m=json.loads(await w.recv())
                if m['type']=='welcome':uid=m['id']
                if m['type']=='state':
                    times.append(time.monotonic());ack=max(ack,m['you']['seq']);population=max(population,len(m['players']))
        task=asyncio.create_task(read())
        try:
            for seq in range(1,241):
                await w.send(json.dumps({'type':'input','seq':seq,'yaw':i*.5,'pitch':0,'forward':seq%80<40,'right':seq%80>=40,'jump':seq%40<8,'fire':seq%30==0}));await asyncio.sleep(.025)
            assert uid and ack>100 and population==6 and len(times)>80,(uid,ack,population,len(times))
            return [(b-a)*1000 for a,b in zip(times,times[1:])]
        finally:
            task.cancel();await asyncio.gather(task,return_exceptions=True)
async def main():
    a,b=room('QA coast','coast'),room('QA highlands','highlands')
    clients=asyncio.gather(*(client(a if i<6 else b,i) for i in range(12)))
    # Empty rooms close as soon as the final joined player disconnects.
    await asyncio.sleep(3)
    with urllib.request.urlopen(base+'/health?room='+a,timeout=3) as response:
        health=json.load(response)
    assert health['humans']==6,health
    results=await clients
    gaps=sum(results,[]);print('12 clients / 2 lobbies:',len(gaps),'snapshot gaps; mean',round(statistics.mean(gaps),2),'ms; p95',round(statistics.quantiles(gaps,n=20)[18],2),'ms; max',round(max(gaps),2),'ms')
    print('health:',health)
asyncio.run(main())
