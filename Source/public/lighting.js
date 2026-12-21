'use strict';
// Limelight. Texture units 1–3 belong to the scene. Unit 0 stays free
// for the optional framebuffer copy. All data is generated locally.
const Lighting=(()=>{
 let tile,sky,atlas,scale,layout;
 const size=256;
 function texture(unit,pixels,repeat){
  const handle=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,handle);
  const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,repeat?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  if(repeat)gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
  return handle
 }
 // Periodic value noise. Bake once, use hardware mip levels at oblique angles.
 function materials(){
  const ground=new Uint8ClampedArray(size*size*4),cloud=new Uint8ClampedArray(ground.length);
  let seed=47;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const table=Float32Array.from({length:65536},random);
  function noise(u,v,n){
   const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);
   const a=i&(n-1),b=(i+1)&(n-1),c=(j&(n-1))*256,d=((j+1)&(n-1))*256;
   const r=x-i,t=y-j,s=r*r*(3-2*r),f=t*t*(3-2*t);
   return (table[c+a]*(1-s)+table[c+b]*s)*(1-f)+(table[d+a]*(1-s)+table[d+b]*s)*f
  }
  function line(x,width){return Math.max(0,Math.min(1,1.4-Math.abs(x-Math.round(x))/width))}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=(x+.5)/size,v=(y+.5)/size,j=4*(x+y*size),k=2*Math.PI;
   const fine=noise(u,v,32)-.5,grit=(random()-.5)*.6+fine*.4;
   const field=noise(u,v,4)*.6+noise(u,v,8)*.28+noise(u,v,16)*.12;
   const vein=Math.sin(v*48*k+3*noise(u,v,4)+noise(u,v,16)*2.3);
   ground[j]=128+grit*181+55*(field-.5);
   ground[j+1]=255*Math.max(line(v*8,.037),line(u*4+.5*Math.floor(v*8),.02));
   ground[j+2]=255*Math.max(line(u*3,.017),line(v*3,.017));
   ground[j+3]=128+vein*53+(noise(u,v,8)-.5)*115;
   const n=noise(u,v,8)*.56+noise(u,v,16)*.26+noise(u,v,32)*.12+noise(u,v,64)*.06;
   cloud[j]=n*255;cloud[j+1]=field*255;cloud[j+2]=noise(u,v,16)*255;cloud[j+3]=255;
  }
  tile=texture(1,new Uint8Array(ground.buffer),true);
  sky=texture(2,new Uint8Array(cloud.buffer),true)
 }
 // RGB stores irradiance. Alpha records contact occlusion and is faded
 // out above the floor. A moving door never leaves an imprint in the bake.
 function theatre(w,h){
  const data=new Uint8ClampedArray(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const x=(i+.5)*w/size,z=(j+.5)*h/size,k=(j*size+i)*4;
   const u=(x%8)-4,v=((z+7.5)%8)-4;
   const pool=1/(1+(u*u+v*v)*.25);
   const stage=1/(1+((x-28)*.13)**2+((z-16)*.24)**2);
   const foyer=1/(1+((x-28)*.14)**2+((z-47)*.20)**2);
   const outer=x<11||x>45||z<10.9;
   data[k]=outer?21+22*pool:25+45*pool+72*(stage+foyer);
   data[k+1]=outer?37+42*pool:31+20*pool+38*(stage+foyer);
   data[k+2]=outer?48+58*pool:50+10*pool+14*(stage+foyer);
   data[k+3]=255
  }
  function splat(x,z,r,d,R,G,B){
   const x0=Math.max(0,Math.floor((x-r)*size/w)),x1=Math.min(size,Math.ceil((x+r)*size/w));
   const z0=Math.max(0,Math.floor((z-d)*size/h)),z1=Math.min(size,Math.ceil((z+d)*size/h));
   for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
    const q=1-(((i+.5)*w/size-x)/r)**2-(((j+.5)*h/size-z)/d)**2;
    if(q<=0)continue;
    const k=4*(j*size+i),a=q*q;
    data[k]+=R*a;data[k+1]+=G*a;data[k+2]+=B*a
   }
  }
  for(const [x,z,W,D,H,m,y=0] of MAP.walls){
   if(m==='breach')splat(x,z,4.7,4.7,9,71,102);
   if(m==='theatre'){
    const wide=W>D,L=Math.max(W,D);
    for(let j=2;j<L-.6;j+=4){
     const u=j-L/2;
     splat(x+(wide?u:0),z+(wide?0:u),2.75,2.75,62,36,14)
    }
   }
   if(y>.1||m==='gate'||m==='void'||m==='rim'||m==='rail'||m==='bridge'||m==='step')continue;
   const radius=m==='seats'?.67:1.18;
   const a=Math.max(0,Math.floor((x-W/2-radius)*size/w)),b=Math.min(size,Math.ceil((x+W/2+radius)*size/w));
   const c=Math.max(0,Math.floor((z-D/2-radius)*size/h)),d=Math.min(size,Math.ceil((z+D/2+radius)*size/h));
   for(let j=c;j<d;j++)for(let i=a;i<b;i++){
    const r=Math.max(Math.abs((i+.5)*w/size-x)-W/2,0),t=Math.max(Math.abs((j+.5)*h/size-z)-D/2,0);
    const k=4*(j*size+i)+3;
    data[k]=Math.min(data[k],255-112*Math.max(0,1-(r*r+t*t)/(radius*radius))**2)
   }
  }
  for(const side of [-1,1]){
   splat(28+side*6.7,12.45,3.26,4.6,111,27,6);
   splat(28+side*10.9,19.5,3.3,4.3,8,47,67);
   splat(28+side*7,48,4.5,4,54,30,6);
   for(let i=0;i<4;i++)splat(28+side*2.4,21.9+3.6*i,1.5,2.6,52,19,3)
  }
  // The stage wash and the line of footlights are baked, with the narrow
  // overhead beams rendered separately in a single transparent batch.
  splat(28,15.6,3.67,3.67,109,89,56);
  for(let j=-10;j<=10;j++)splat(28+j*.735,18.3,1.05,1.55,61,26,6);
  splat(28,25,5.4,5.4,45,31,21);
  splat(28,48,5.5,5.5,63,42,21);
  return new Uint8Array(data.buffer)
 }
 // A single mask replaces stacked alpha polygons and their dark overlaps.
 // Rasterise the swept rectangle of each solid, then soften the penumbra.
 // Keep the immutable shadow mask and precompute scanlines for each
 // removable solid. Recompose just the dirty band, including the blur
 // border, so overlaps survive even if several props disappear at once.
 let shadowField=null;
 function soften(occlusion,out,first,end){
  for(let j=first;j<end;j++)for(let i=1;i<size-1;i++){
   const k=j*size+i;
   const a=occlusion[k]*4+2*(occlusion[k-1]+occlusion[k+1]+occlusion[k-size]+occlusion[k+size])+
    occlusion[k-size-1]+occlusion[k-size+1]+occlusion[k+size-1]+occlusion[k+size+1];
   out[4*k]=a>>4
  }
 }
 function compose(field,first,end){
  const {fixed,mask,casters,out}=field;
  mask.set(fixed.subarray((first-1)*size,(end+1)*size),(first-1)*size);
  for(const c of casters)if(c.visible){
   for(let i=0;i<c.runs.length;i+=2)mask.fill(255,c.runs[i],c.runs[i+1])
  }
  soften(mask,out,first,end)
 }
 function patchShadows(){
  let first=size,end=0;
  for(const c of shadowField.casters){
   // syncBroken preserves the identity of every surviving wall.
   const visible=MAP.walls.includes(c.wall);
   if(c.visible===visible)continue;
   c.visible=visible;
   first=Math.min(first,c.first);end=Math.max(end,c.end)
  }
  if(first>=end)return;
  compose(shadowField,first,end);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D,atlas);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,first,size,end-first,gl.RGBA,gl.UNSIGNED_BYTE,
    shadowField.out.subarray(first*size*4,end*size*4));
  gl.activeTexture(gl.TEXTURE0)
 }
 function sunlight(w,h){
  const fixed=new Uint8Array(size*size),out=new Uint8Array(size*size*4),casters=[];
  const removable=new Set(['door','cell','lamp','crate','board','gate']);
  for(const wall of MAP.walls){
   const [x,z,W,D,H,m]=wall;
   if(m==='rim'||m==='void'||m==='glass'||H<=0)continue;
   const offsetX=.55*H/.72,offsetZ=-.42*H/.72;
   const flat=m==='step'||m==='bridge',runs=removable.has(m)?[]:null;
   const zMin=Math.max(0,Math.floor((z-D/2+offsetZ)*size/h)),zMax=Math.min(size,Math.ceil((z+D/2)*size/h));
   for(let j=zMin;j<zMax;j++){
    const q=(j+.5)*h/size-z;
    const t0=Math.max(0,(q+D/2)/offsetZ),t1=Math.min(1,(q-D/2)/offsetZ);
    if(t0>t1||flat&&t1<1)continue;
    const lo=Math.max(0,Math.floor((x-W/2+(flat?1:t0)*offsetX)*size/w));
    const hi=Math.min(size,Math.ceil((x+W/2+t1*offsetX)*size/w));
    if(hi<=lo)continue;
    if(runs)runs.push(j*size+lo,j*size+hi);
    else fixed.fill(255,j*size+lo,j*size+hi)
   }
   if(runs?.length)casters.push({wall,visible:true,runs,first:Math.max(1,zMin-1),end:Math.min(size-1,zMax+1)})
  }
  shadowField={fixed,mask:new Uint8Array(fixed.length),casters,out};
  compose(shadowField,1,size-1);
  // Shore band. Only the water shader reads this channel.
  for(const [x,z,W,D] of MAP.zones||[]){
   const a=Math.max(0,Math.floor((x-W/2-.7)*size/w)),b=Math.min(size,Math.ceil((x+W/2+.7)*size/w));
   const c=Math.max(0,Math.floor((z-D/2-.7)*size/h)),d=Math.min(size,Math.ceil((z+D/2+.7)*size/h));
   for(let j=c;j<d;j++)for(let i=a;i<b;i++){
    const dx=Math.max(Math.abs((i+.5)*w/size-x)-W/2,0),dz=Math.max(Math.abs((j+.5)*h/size-z)-D/2,0),k=4*(j*size+i)+1;
    out[k]=Math.max(out[k],Math.max(0,1-(dx*dx+dz*dz)*2.35)*255)
   }
  }
  return out
 }
 function prepare(){
  if(!tile)materials();
  if(atlas)gl.deleteTexture(atlas);
  const w=MAP.w+1,h=MAP.h+1;
  scale=[1/w,1/h];
  atlas=texture(3,MAP.name==='opera'?theatre(w,h):sunlight(w,h),false);
  layout=MAP.walls
 }
 function start(){
  if(layout===MAP.walls)return;
  if(layout&&atlas){if(shadowField)patchShadows();layout=MAP.walls;return}
  prepare()
 }

 function load(){
  layout=shadowField=null;start()
 }
 function enabled(){return qualityLevel()>0&&$('lightWash').checked}
 function bind(u){
  if(u.uTile)gl.uniform1i(u.uTile,1);
  gl.uniform1i(u.uAtlas,3);
  gl.uniform2fv(u.uMapScale,scale);
  gl.uniform1f(u.uWash,enabled()?1:0);
  gl.uniform1f(u.uShadow,qualityLevel()>0&&$('sceneryShadows').checked?1:0)
 }
 return {load,start,bind,enabled}
})();
