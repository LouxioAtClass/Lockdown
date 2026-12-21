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
# Exercise actual network updates, display and fire with no injected actors.
pg.click('#readyBtn')
pg.wait_for_function("mode==='game'")
pg.wait_for_function("state.players.filter(p=>p.bot&&p.alive).length>=2")
print("Live wave",ev("[state.round,state.players.length,!!dynamicScratch.instances,staticCount,terrain.groups.length,gl.getError()]"))
assert ev("!!dynamicScratch.instances&&!!terrain.ebo")
pg.mouse.down()
pg.wait_for_timeout(500)
pg.mouse.up()
pg.wait_for_function('state.you.ammo < 7')
assert ev("gl.getError()===0&&!postFailed")
print("Live gunfire",ev("[state.you.ammo,diagHistory.filter(x=>x.includes('ERROR'))]"))
# Stress slot eviction, gate and quality invalidation, then map changes.
print('Render stress',ev("""async()=>{
 const maps=await (await fetch('/api/maps')).json();
 canvas.width=320;canvas.height=180;
 const names=[];
 for(let i=0;i<5;i++){
  for(let j=0;j<270;j++)decalAt([22+Math.random()*10,0,40+Math.random()*9],[0,-1,0],true);
  if(i===1)syncBroken(originalWalls.flatMap((w,k)=>w[5]==='gate'?[k]:[]));
  cam={x:28,eye:1.62,z:52,yaw:Math.PI+(i%2)*.45,pitch:-.28};
  drawWorld(.01,4);drawRadar();
  if(gl.getError())throw Error('mark rollover');
 }
 if(decals.length!==650)throw Error('mark limit');
 $('blood').checked=false;drawWorld(.01,4);
 if(decals.length!==0)throw Error('clear marks');
 $('blood').checked=true;
 for(const id of ['relay','opera']){
  changeMap(maps[id]);
  for(const quality of ['0','1','2']){
   $('graphics').value=quality;
   $('postBloom').checked=quality==='2';$('postTone').checked=quality==='2';
   drawRadar();drawWorld(.01,4);drawPostFX(4);
   if(gl.getError()||postFailed)throw Error(id+' GPU error')
  }
  names.push(id);
 }
 return names
}"""))
assert not err,err
pg.close()
# Check general multiplayer terrain plus the compatibility path without
# the three optional WebGL extensions on real page initialisation.
for fallback in (False,True):
 pg=b.new_page(viewport={'width':800,'height':530})
 pg.on('pageerror',lambda e:err.append(str(e)))
 pg.on('console',lambda m:err.append(m.text) if m.type=='error' else None)
 pg.set_default_timeout(60000)
 ev=pg.evaluate
 if fallback:
  pg.add_init_script("""const get=WebGLRenderingContext.prototype.getExtension;
  WebGLRenderingContext.prototype.getExtension=function(name){
   if(['ANGLE_instanced_arrays','OES_element_index_uint','WEBGL_multi_draw'].includes(name))return null;
   return get.call(this,name)
  }""")
  pg.goto(url)
  pg.click('#zTab');pg.click('#launch38');pg.wait_for_url('**/play?room=*')
 else:pg.goto(url+'/play?room=default')
 pg.fill('#name','Bench')
 pg.click('#joinform button')
 pg.wait_for_function('!!state&&!!me')
 print('Fallback' if fallback else 'Multiplayer',ev("""async()=>{
  const maps=await(await fetch('/api/maps')).json();
  const stats=[];
  canvas.width=320;canvas.height=180;
  if(zombieMode&&(dynamicScratch.instances||terrain.multi||terrain.indices?.BYTES_PER_ELEMENT!==2))throw Error('fallback not active');
  if(!zombieMode&&!dynamicScratch.instances)throw Error('no instances');
  for(const id of zombieMode?['opera']:['coast','harbor','highlands','garden','desert','pit','suburb']){
   changeMap(maps[id]);
   cam={x:MAP.w*.5,eye:3,z:MAP.h*.6,yaw:Math.PI,pitch:0};
   poses.set('demo',{...me,id:'demo',team:'CT',bot:true,alive:true,stance:0,x:cam.x,z:cam.z-3,y:0,yaw:0,pitch:0,weapon:zombieMode?'knife':'rifle'});
   for(let i=0;i<2;i++){
    if(i)syncBroken([...propRanges.keys()]);
    drawWorld(.02,1);drawRadar();drawPostFX(1);
    const error=gl.getError();
    if(error||postFailed)throw Error(id+' GPU '+error);
   }
   stats.push([id,staticCount]);
  }
  return stats
 }"""))
 assert not err,err
 pg.close()
b.close()
pw.stop()
