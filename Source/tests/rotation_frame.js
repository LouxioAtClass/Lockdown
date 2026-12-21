// Run from a joined test lobby, with the matching game mode. Reload the tab
// afterwards. This intentionally stops animation and changes local rendering.
(async (fallback=false)=>{
 if(!state||!me||!gl)throw Error('Join a private test match first');
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),msg=[];
 window.requestAnimationFrame=()=>0;await wait(150);
 const maps=await(await fetch('/api/maps')).json();

 drawAmbient=()=>{};drawOutlets=()=>{};poses.clear();shots.length=0;particles.length=0;state.drops=[];state.bomb={state:'none'};
 canvas.width=800;canvas.height=450;
 const px=new Uint8Array(4);
 for(const id of (zombieMode?['opera','relay']:['coast','desert','garden','harbor','highlands','suburb','pit'])){
  changeMap(maps[id]);let rows=[];
  if(zombieMode){syncBroken([...propRanges.keys()]);state.horde.wave.Power=true}
  for(let i=0;i<18;i++){
   const j=i%6;
   const {X,Z}=MAP.spawns[i%2&&id!=='relay'?'T':'CT'][j];
   cam={x:X,eye:1.62,z:Z,yaw:Math.atan2(MAP.w/2-X,MAP.h/2-Z)+(j-2)*.18,pitch:(j%3-1)*.12};
   if(id==='opera')cam={x:28,eye:5.22,z:34,yaw:Math.PI+(j-2)*.18,pitch:-.15};
   if(id==='relay')cam={x:5,eye:1.62,z:6,yaw:.66+(j-2)*.18,pitch:0};
   let t=performance.now();drawWorld(0,1);drawPostFX(1);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
   const total=performance.now()-t;
   if(i>5)rows.push([total,terrain.groups.reduce((n,g)=>n+(g.shown?g.count:0),0)]);
   if(gl.getError()||postFailed)throw Error('GPU error '+id)
  }
  const times=rows.map(a=>a[0]);
  const sorted=times.slice().sort((a,b)=>a-b);
  msg.push({id,medianMs:(sorted[5]+sorted[6])/2,meanIndices:Math.round(rows.reduce((s,r)=>s+r[1],0)/rows.length),times});
  await wait(10)
 }
 console.table(msg);
 return msg
})()
