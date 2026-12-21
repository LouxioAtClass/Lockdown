// Run from a joined test lobby, with the matching game mode. Reload the tab
// afterwards. This intentionally stops animation and changes local rendering.
(async (fallback=false)=>{
 if(!state||!me||!gl)throw Error('Join a private test match first');
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),msg=[];
 window.requestAnimationFrame=()=>0;
 await wait(150);
 if(fallback){
  const ext=gl.getExtension.bind(gl);
  gl.getExtension=name=>name==='WEBGL_multi_draw'||name==='OES_element_index_uint'?null:ext(name);
 }
 const maps=await(await fetch('/api/maps')).json();

 drawAmbient=()=>{};drawOutlets=()=>{};poses.clear();shots.length=0;particles.length=0;state.drops=[];state.bomb={state:'none'};
 canvas.width=384;canvas.height=216;
 const px=new Uint8Array(canvas.width*canvas.height*4),py=new Uint8Array(px.length);
 for(const id of (zombieMode?['opera','relay']:['coast','desert','garden','harbor','highlands','suburb','pit'])){
  if(fallback&&id===MAP.name)changeMap(maps[zombieMode?'relay':'pit']);
  changeMap(maps[id]);
  if(fallback&&(terrain.multi||terrain.indices?.BYTES_PER_ELEMENT!==2))throw Error('Expected 16-bit fallback');
  let worst=0,peak=0,count=0,full=0;
  const start=performance.now();
  const orig=visibleGroup;
  const views=id==='opera'?[[23,1.62,52,2.84,.23],[28,5.22,33.56,3.14,-.035],[17,8.82,20,0,-.3],[28,1.62,30,3.14,.22],[28,1.62,42,3.14,.01],[5,1.62,43,1.57,0]]:['T','CT'].flatMap(t=>[0,3,5].map(i=>{let {X,Z}=MAP.spawns[t][i];return [X,i===3?(id==='relay'?3:5):1.62,Z,Math.atan2(MAP.w*.5-X,MAP.h*.5-Z),i===3?-.23:.1]}));
  for(const open of [false,true]){
   syncBroken(open?[...propRanges.keys()]:[]);
   for(const [x,eye,z,yaw,pitch] of views){
    cam={x,eye,z,yaw,pitch};
    updatePartitions();const spans=curtains;
    for(const cull of [0,1]){
     curtains=cull?spans:[];
     visibleGroup=cull?orig:g=>!g.part?.gone;
     drawWorld(0,1);
     const pixels=cull?py:px;
     gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     if(gl.getError()||postFailed)throw Error('WebGL '+id);
     const n=terrain.groups.reduce((v,g)=>v+(g.shown?g.count:0),0);
     if(cull)count+=n;else full+=n;
     drawPostFX(1);
    }
    let changed=0,total=0;
    for(let i=0;i<px.length;i++){
     const d=Math.abs(px[i]-py[i]);if(d>10)changed++;total+=d;
    }
    peak=Math.max(peak,changed);worst=Math.max(worst,Math.round(total*1000/px.length));
   }
  }
  syncBroken([]);drawRadar();
  if(worst>250)throw Error('Excessive pixel difference on '+id+' (mean '+worst/1000+')');
  msg.push({id,vertices:staticCount,drawnPercent:Math.round(count/full*100),peakChannelsOver10:peak,worstMeanError:worst/1000,elapsed:Math.round(performance.now()-start)});
  await wait(30)
 }
 console.table(msg);
 return msg
})()
