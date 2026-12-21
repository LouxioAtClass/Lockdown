(()=>{
window.requestAnimationFrame=()=>0;
let sweep=false;
window.bench=function(label){
 sweep=label==="sweep";
 canvas.width=512;canvas.height=288;
 let seed=999;Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 syncBroken(label==='foyer'?[]:originalWalls.flatMap((w,i)=>w[5]==='gate'?[i]:[]));
 state.horde.wave.Power=true;state.horde.wave.Drop=null;
 poses.clear();shots.length=0;while(fallen.length)retireBody();decals=[];particles=[];
 cam=label==='foyer'?{x:23,eye:1.62,z:52,yaw:2.84,pitch:.23}:label==='balcony'?{x:28,eye:5.22,z:33.67,yaw:Math.PI,pitch:-.15}:{x:28,eye:1.62,z:30,yaw:Math.PI,pitch:.02};
 if(label!=='foyer'&&label!=='empty'){
  for(let i=0;i<20;i++){
   const p={...me,bot:true,id:'gh'+i,name:['Mordu','Sprinteur','Blindé','Traqueur','Instable'][i%5],alive:i<14,grounded:true,team:'CT',x:26.6+(i%4)*.91,z:i<14?18.97+i*.65:22+(i-14)*1.2,y:0,vx:1,vz:2,yaw:0,pitch:0,weapon:'knife',stance:0,infected:true,expires:performance.now()+600000};
   if(p.alive)poses.set(p.id,p);else fallen.push(p)
  }
  for(let i=0;i<400;i++)decalAt([23+Math.random()*10,0,18.8+Math.random()*11],[0,-1,0],true)
 }
};
let vert=0,draw=0,bytes=0,batches=[];
for(let fn of ['drawArrays','drawElements','bufferSubData','bufferData']){
 let orig=gl[fn].bind(gl);
 gl[fn]=function(...args){
 if(fn.startsWith('draw')){let v=args[fn==='drawArrays'?2:1];draw++;vert+=v;batches.push(v)}
 else{let b=args[fn==='bufferData'?1:2];bytes+=b.byteLength||0}
 return orig(...args)}
}
const angle=gl.getExtension("ANGLE_instanced_arrays");if(angle){const prev=angle.drawElementsInstancedANGLE.bind(angle);angle.drawElementsInstancedANGLE=(...a)=>{draw++;vert+=a[1]*a[4];batches.push(a[1]*a[4]);return prev(...a)}}
if(terrain.multi)for(let fn of ['multiDrawArraysWEBGL','multiDrawElementsWEBGL']){
 const obj=terrain.multi,f=obj[fn].bind(obj);
 obj[fn]=function(...args){draw++;let n=0;for(let i=0;i<args[args.length-1];i++)n+=args[fn==='multiDrawArraysWEBGL'?3:1][i];vert+=n;batches.push(n);return f(...args)}
}
window.measure=(i)=>{
 const start=performance.now();draw=bytes=vert=0;batches=[];
 if(sweep){
  cam.x=27.5+i*.075;cam.z=30.9-i*.08;cam.yaw=2.5+i*.08;cam.pitch=.12-i*.012;
  prepareWeapon(1/60,1+i/60);
  if(i%3===0)bloodBurst({fatal:true,weapon:'breach',pos:[28,1.2,24],dir:[0,0,-1]});
 }
 for(const p of poses.values())Characters.tick(p,1/60);
 drawWorld(1/60,1+i/60);
 if(sweep){gl.uniform1f(loc.uFocal,1.30);drawWeapon(1/60,1+i/60)}
 const submit=performance.now();
 drawPostFX(1+i/60);
 gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
 const end=performance.now();
 return {submit:submit-start,total:end-start,draw,vert,bytes,batches,error:gl.getError(),marks:decals.length};
};
return [!!terrain.multi,gl.getContextAttributes(),$('graphics').value,$('postBloom').checked,$('postTone').checked]
})
