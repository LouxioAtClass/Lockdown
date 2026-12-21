"""Measure renderer throughput on fixed multiplayer cameras without a frame cap."""
import sys, base64
from statistics import median
from playwright.sync_api import sync_playwright
url=sys.argv[1]
errors=[]
with sync_playwright() as pw:
    opts={'executable_path':sys.argv[2]} if len(sys.argv)>2 else {}
    browser=pw.chromium.launch(**opts,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':960,'height':540})
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'fallback' in m.text or 'general terrain' in m.text else None)
    page.set_default_timeout(65000)
    page.goto(url+'/play?room=default')
    page.fill('#name','Renderer')
    page.click('#joinform button')
    page.wait_for_function('!!state&&!!me')
    ev=page.evaluate
    ev("""async()=>{
     window.requestAnimationFrame=()=>0;
     const maps=await(await fetch('/api/maps')).json();
     drawAmbient=()=>{};
     window.scene=name=>{
      changeMap(maps[name]);canvas.width=960;canvas.height=540;
      poses.clear();shots=[];particles=[];decals=[];state.drops=[];state.bomb={state:'none'};
      cam={x:MAP.w*.54,z:MAP.h*.84,eye:4.8,yaw:3.29,pitch:-.16};
      if(name==='harbor')cam={x:MAP.w*.82,z:MAP.h*.86,eye:3.3,yaw:3.56,pitch:-.115};
      for(let i=0;i<8;i++)poses.set('r'+i,{...me,id:'r'+i,team:i%2?'CT':'T',bot:false,alive:true,stance:0,x:cam.x-6+i*1.22,z:cam.z-6-1.25*i,y:0,yaw:0,pitch:0,weapon:['rifle','carbine','sniper','heavy'][i%4]});
      return [staticCount,terrain.removed||0,terrain.indices?.BYTES_PER_ELEMENT]
     };
     window.render=i=>{
      const a=performance.now();
      cam.yaw=(MAP.name==='harbor'?3.56:3.29)+(i-5)*.026;
      drawWorld(1/60,10+i*.016);
      const b=performance.now();drawPostFX(10+i*.016);if(postFailed)throw Error("postprocessing");
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      return [b-a,performance.now()-a,gl.getError()]
     };
    }""")
    for name in ['harbor','suburb','highlands']:
        data=ev('scene',name)
        rows=[ev('render',i) for i in range(11)][4:]
        assert not any(x[2] for x in rows)
        print(name,data,'submit,total',[round(median(x[j] for x in rows),2) for j in (0,1)])
        if len(sys.argv)>3:
            src=ev('()=>{render(5);return canvas.toDataURL()}')
            open(sys.argv[3]+name+'.png','wb').write(base64.b64decode(src.split(',')[1]))
    assert not errors,errors
    browser.close()
