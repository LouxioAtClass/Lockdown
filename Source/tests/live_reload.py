"""Exercise stale empty-magazine requests over a real socket. Local test only."""
import asyncio
import json
import sys
import urllib.request
import websockets

base = sys.argv[1]
async def main():
    request = urllib.request.Request(base+'/api/lobbies', data=json.dumps(dict(name='Reload QA',map='opera',mode='zombies')).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(request, timeout=4) as response:
        room = json.load(response)['id']
    async with websockets.connect(base.replace('http://','ws://')+'/ws?room='+room,origin=base) as client:
        await client.send(json.dumps(dict(type='join',name='Test 1911')))
        got_map=False
        async def state():
            nonlocal got_map
            while True:
                msg=json.loads(await client.recv())
                if msg['type']=='welcome':
                    assert msg['map']['stations'][9]['Y']==7.2
                    got_map=True
                if msg['type']=='state':
                    assert got_map and 'Shops' not in msg['horde']['wave']
                    return msg['you']
        seq=0
        async def send(**kw):
            nonlocal seq
            seq+=1
            await client.send(json.dumps(dict(type='input',active=True,seq=seq,pitch=1.1,**kw)))
        s=await state()
        assert s['ammo']==7
        for count in range(6,-1,-1):
            await send(fire=True)
            while s['ammo']>count:
                s=await state()
            await send(fire=False)
            await asyncio.sleep(.185)
        while s['ammo']==0:
            await send(emptyReload='pistol')
            s=await state()
        assert s['ammo']==7 and not s['reloadAt']
        for count in (6,5,4):
            await send(fire=True,emptyReload='pistol')
            while s['ammo']>count:
                s=await state()
                assert not s['reloadAt'],s
            await send(fire=False,emptyReload='pistol')
            await asyncio.sleep(.185)
        await send()
        for i in range(5):
            s=await state()
            assert not s['reloadAt'] and s['ammo']==4,s
        await send(reload=True)
        await send(reload=False)
        while not s['reloadAt']:
            s=await state()
        print('M1911 live reload passed. Seven shots, one refill, three more shots under stale input, then a manual reload.')
asyncio.run(asyncio.wait_for(main(),timeout=15))
