"""Launch against a local server. Python + Playwright Chromium only required for this QA script."""
from playwright.sync_api import sync_playwright
import sys
url=sys.argv[1]
w,h=480,270
err=[]
pw=sync_playwright().start()
options={'executable_path':sys.argv[2]} if len(sys.argv)>2 else {}
b=pw.chromium.launch(**options,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
pg=b.new_page(viewport={'width':960,'height':540})
pg.set_default_timeout(65000)
pg.on('pageerror',lambda e:err.append(str(e)))
pg.on('console',lambda m:err.append(m.text) if m.type=='error' else None)
ev=pg.evaluate
pg.goto(url)
pg.click('#zTab')
pg.click('#launch38')
pg.wait_for_url('**/play?room=*')
pg.fill('#name','QA')
pg.click('#joinform button')
pg.wait_for_function('!!state?.horde')
assert ev("MAP.name==='opera' && state.horde.wave.Shops[9].Y===7.2")
tests=[
 [23,1.62,52,2.84,.23],[28,5.22,33.56,3.14159,-.035],
 [18.3,8.82,28.8,2.46,-.405],[34,8.82,33.55,-2.8,-.38],
 [28,1.62,29.09,3.14159,.25],[48,1.62,31,3.1,.015],
 [26,1.62,7.98,-2.865,.106],[22,8.82,16.35,.55,-.37],
 [28,1.62,43,3.14,0],[28,5.22,42,3.14,.05],
 [28,1.62,34,0,.15],[51,1.62,22,-1.57,.1],
 [5,1.62,44,1.57,0],[10,1.62,23,1.57,0]]
for faces in (False,True):
 results=ev("""([views,w,h,faces])=>{
  let stats=[],diff=0,maxdiff=0,peakMean=0;drawOutlets=()=>{};drawAmbient=()=>{};
  canvas.width=w;canvas.height=h;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);poses.clear();shots.length=0;fallen.length=0;state.horde.wave.Drop=null;
  for(let op of [false,true]){
   syncBroken(op?originalWalls.flatMap((wall,i)=>wall[5]==='gate'?[i]:[]):[]);
   let a=0,b=0;
   for(let [x,eye,z,yaw,pitch] of views){
    cam={x,eye,z,yaw,pitch};updatePartitions();
    const check=visibleGroup,spans=curtains, pixels=new Uint8Array(w*h*4);
    for(const cull of [false,true]){
     curtains=cull?spans:[];
     visibleGroup=(cull||!faces)?check:g=>!g.part?.gone&&inFrame(g.x,g.y,g.z,g.w,g.h,g.d);
     drawWorld(.0,1);
     const buf=cull?new Uint8Array(w*h*4):pixels;
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);
     const count=terrain.groups.reduce((n,g)=>n+(visibleGroup(g)?g.count:0),0);
     if(cull){
      b+=count;
      let delta=0;
      for(let i=0;i<pixels.length;i++)if(pixels[i]!==buf[i]){
       diff++;const d=Math.abs(pixels[i]-buf[i]);delta+=d;maxdiff=Math.max(maxdiff,d)
      }
      peakMean=Math.max(peakMean,delta/(w*h*3))
     }
     else a+=count;
    }
   }
   stats.push([op,a,b,Math.round((a-b)*100/a)])
  }
  return [stats,diff,maxdiff,gl.getError(),peakMean]
 }""",[tests,w,h,faces])
 print('Including face culling',faces,'Closed/open index counts and percent skipped',results[0])
 print('Changed channels, maximum delta, GL error, worst mean RGB delta',results[1:])
 assert not results[3] and all(0<x[2]<x[1] for x in results[0])
 if faces:
  # Back faces can contribute fractional MSAA coverage along thin silhouettes.
  # Bound the change per view on the original 0..255 RGB scale.
  assert results[4]<.5
 else:
  # Retain the strict original full-wall occlusion check independently.
  assert results[1]<w*h*len(tests)*.001
 

print('client movement',ev("""()=>{
 syncBroken([]);
 const stairs=[[18,50.8,0,-1],[38,50.8,0,-1],[14,26.2,0,1],[42,26.2,0,1],[12.5,21.8,0,-1],[43.5,21.8,0,-1],[14.5,20.2,3.6,1],[41.5,20.2,3.6,1]];
 for (let [x,z,y,d] of stairs){
 let p={x,z,y,grounded:true,weapon:'pistol',yaw:d<0?Math.PI:0,vx:0,vy:0,vz:0};
 for(let i=0;i<48;i++)G.physics(p,{forward:true});
 if(Math.abs(p.y-y-3.6)>.005||!p.grounded||(p.z-z)*d<6.9)throw Error('stairs '+JSON.stringify(p));
 }
 const p={x:14.05,z:19.36,y:1.2,grounded:true,weapon:'pistol',yaw:0,vx:0,vy:0,vz:0};
 for(let i=0;i<19;i++)G.physics(p,{forward:true});
 if(p.z<21.5||p.y>.01)throw Error('Wedged under landing: '+JSON.stringify(p));
 const cast=(y)=>G.wallRay([28,y,41],[0,0,-1],5);
 if(cast(1.6)>2.2||cast(5.22)>2.2)throw Error('closed');
 syncBroken([originalWalls.findIndex(w=>w[5]==='gate'&&w[1]===38.5)]);
 if(cast(1.6)<4.9||cast(5.22)<4.9||cast(8.82)>2.2)throw Error('opened');
 return [stairs.length,cast(1.6),cast(5.22),cast(8.82)]
}"""))
assert not err,err
b.close();pw.stop()
