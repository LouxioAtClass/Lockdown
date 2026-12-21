'use strict';
// One indexed unit mesh per rig tessellation. Each visible segment supplies
// only a 3x4 affine transform and RGB, independent of its triangle count.
const SceneBatches=(()=>{
 let lamps,lampBuffer,lampCount=0,street,clock,house,ext,commonRig,houseRig,sets=null,rigs=[],right,up,forward,focalLength,lightPos,lightPower;
 function link(vertex,fragment,attributes,uniforms){
  const p=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const stage=shader(type,source);gl.attachShader(p,stage);gl.deleteShader(stage)
  }
  attributes.forEach((a,i)=>gl.bindAttribLocation(p,i,a));
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
   const message=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(message)
  }
  const u={p};
  for(const name of uniforms)u[name]=gl.getUniformLocation(p,name);
  return u
 }
 const camera=['uEye','uRight','uUp','uForward','uAspect','uFocal','uNight','uFog'];
 function bind(u){
  gl.useProgram(u.p);
  gl.uniform3f(u.uEye,cam.x,cam.eye??EYE,cam.z);
  gl.uniform3fv(u.uRight,right);gl.uniform3fv(u.uUp,up);gl.uniform3fv(u.uForward,forward);
  gl.uniform1f(u.uAspect,canvas.width/canvas.height);gl.uniform1f(u.uFocal,focalLength);
  gl.uniform1f(u.uNight,zombieMode?(MAP.name==='opera'?(state?.horde?.wave.Power?5:4):MAP.name==='relay'?(state?.horde?.wave.Power?3:2):1):0);
  gl.uniform3fv(u.uFog,palette.fog)
 }
 function cube(){
  const src=[];
  for(const f of boxFaces){
   for(const i of [f[0],f[1],f[2],f[0],f[2],f[3]]){
    src.push((i+1)&2?1:-1,i&2?1:-1,i&4?1:-1,f[4])
   }
  }
  return src
 }
 function rig(n){
  const src=n==="box"?cube():Characters.template(n),keys=new Map(),points=[],indices=[];
  for(let i=0;i<src.length;i+=4){
   const tuple=src.slice(i,i+4),key=tuple.join(',');
   if(!keys.has(key)){keys.set(key,keys.size);points.push(...tuple)}
   indices.push(keys.get(key))
  }
  const mesh=gl.createBuffer(),index=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  const g={mesh,index,stream:gl.createBuffer(),count:indices.length,size:0,used:0};
  resizeStream(g,256);return g
 }
 // 36 bytes per instance. Keep world origins as float32 for smooth motion.
 // Signed local axes and RGB use 1/8192 units with a +/-4 metre range.
 function resizeStream(g,count){
  const storage=new ArrayBuffer(count*36),bytes=new Uint8Array(storage);
  if(g.data)bytes.set(g.data);
  g.data=bytes;g.f32=new Float32Array(storage);g.i16=new Int16Array(storage)
 }
 function put(g,x,y,z,xx,xy,xz,yx,yy,yz,zx,zy,zz,c){
  const n=g.used++;
  if(n*36===g.data.length)resizeStream(g,n*2);
  const f=g.f32,i=n*9,r=g.i16,j=n*18;
  f[i]=x;f[i+1]=y;f[i+2]=z;
  r[j+6]=xx*8192;r[j+7]=xy*8192;r[j+8]=xz*8192;r[j+9]=Math.min(3.99,c[0])*8192;
  r[j+10]=yx*8192;r[j+11]=yy*8192;r[j+12]=yz*8192;r[j+13]=Math.min(3.99,c[1])*8192;
  r[j+14]=zx*8192;r[j+15]=zy*8192;r[j+16]=zz*8192;r[j+17]=Math.min(3.99,c[2])*8192
 }
 // A single immutable sprite batch. Each endpoint expands in camera space.
 // Soft edges and depth testing keep the lights inside their own rooms.
 function buildLights(){
  lamps=link(`attribute vec3 point,colour;
   attribute vec4 extent;
   uniform vec3 uEye,uRight,uUp,uForward;
   uniform float uAspect,uFocal;
   varying mediump vec3 tint;
   varying mediump vec2 uv;
   void main(){
    vec3 delta=point-uEye;
    float depth=dot(delta,uForward)-.12;
    vec2 view=vec2(dot(delta,uRight),dot(delta,uUp))+extent.xy;
    float a=180.16/179.84,b=57.6/179.84;
    gl_Position=vec4(view.x*uFocal/uAspect,view.y*uFocal,depth*a-b,depth);
    uv=extent.zw;
    tint=colour*smoothstep(.65,2.,depth)*(1.-smoothstep(17.,39.,depth));
   }`,`precision mediump float;
   varying vec3 tint;varying vec2 uv;uniform float uPower;
   void main(){
    float f=max(0.,1.-dot(uv,uv));
    gl_FragColor=vec4(tint*(uPower*f*f*f),0.);
   }`,['point','colour','extent'],camera.concat(['uPower']));
  const a=[];
  function beam(x,y,z,r,X,Y,Z,R,h,col){
   for(const i of [0,1,2,0,2,3]){
    const u=i===1||i===2?1:-1,v=i<2?-1:1;
    a.push(v>0?X:x,v>0?Y:y,v>0?Z:z,...col,(v>0?R:r)*u,v*h,u,v)
   }
  }
  const halo=(x,y,z,r,c)=>beam(x,y,z,r,x,y,z,r,r,c);
  for(const sign of [-1,1]){
   const X=28+sign*6.9;
   beam(28+sign*4.85,.92,15.3,3.1,X,6.21,16.21,.35,0,[.16,.072,.021]);
   beam(28+sign*9.5,.07,19.44,1.8,28+sign*11,5.8,18.7,.3,0,[.026,.095,.151]);
   halo(X,6.03,16.21,.85,[.34,.18,.055]);
   halo(28+sign*7,1.75,40.9,2.7,[.17,.058,.014]);
   for(let j=0;j<3;j++)halo(28+sign*(2.8+j*1.65),1.16,18.32,.87,[.35,.13,.023]);
  }
  beam(28,1,15.6,3.36,28,6.1,16.94,.62,0,[.17,.116,.052]);
  halo(28,6.02,16.96,1.11,[.39,.237,.103]);
  halo(28,7.9,11.51,3.74,[.44,.22,.073]);
  for(const [z,y] of [[25,9.63],[48,7.62]]){
   halo(28,y,z,4.7,[.245,.116,.036]);
   beam(28,0,z,4.8,28,y,z,2.23,0,[.064,.036,.009])
  }
  for(const [x,z,w,d,h,m] of MAP.walls){
   if(m==='breach')halo(x,2.05,z,2.4,[.036,.158,.23]);
   if(m!=='theatre')continue;
   const wide=w>d,L=Math.max(w,d);
   for(let j=2;j<L-.6;j+=4){
    const u=j-L/2;
    for(const sign of [-1,1]){
     const X=x+(wide?u:sign*(w*.5+.09)),Z=z+(wide?sign*(d*.5+.09):u);
     const cold=x<10||x>46||z<10;
     halo(X,2.48,Z,1.52,cold?[.035,.14,.22]:[.31,.123,.024]);
     if(!cold)halo(X,9.24,Z,1.21,[.185,.085,.021]);
    }
   }
  }
  lampBuffer=gl.createBuffer();lampCount=a.length/10;
  gl.bindBuffer(gl.ARRAY_BUFFER,lampBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);
 }
 function drawLights(){
  if(!lamps||!lampCount||MAP.name!=='opera'||!Lighting.enabled())return;
  bind(lamps);gl.uniform1f(lamps.uPower,state?.horde?.wave.Power?1:.51);
  gl.bindBuffer(gl.ARRAY_BUFFER,lampBuffer);
  for(let i=0;i<3;i++){
   gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(i,i===2?4:3,gl.FLOAT,false,40,12*i)
  }
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLES,0,lampCount);
  gl.depthMask(true);gl.disable(gl.BLEND);
  gl.disableVertexAttribArray(2);gl.useProgram(program)
 }
 // Linear colour grading on the theatre mesh commutes with interpolation.
 // Depth-tested contact shadows. Reuse a bounded stream for all visible
 // players. Airborne, downed and hidden actors submit no contact quad.
 let feet,footBuffer,footSize=0,footUsed=0,soft=false;
 const footprints=new Float32Array(64*6*5),quadUV=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
 function footprint(p){
  if(!soft||p.grounded===false||p.down||footUsed+30>footprints.length)return;
  const x=p.x,z=p.z,y=p.y+.034;
  for(let i=0;i<12;i+=2){
   const a=quadUV[i],b=quadUV[i+1];
   footprints[footUsed++]=x+.45*a;footprints[footUsed++]=y;footprints[footUsed++]=z+.34*b;
   footprints[footUsed++]=a;footprints[footUsed++]=b
  }
 }
 function drawFeet(){
  if(!footUsed)return;
  bind(feet);gl.bindBuffer(gl.ARRAY_BUFFER,footBuffer);
  if(!footSize){footSize=footprints.byteLength;gl.bufferData(gl.ARRAY_BUFFER,footSize,gl.DYNAMIC_DRAW)}
  gl.bufferSubData(gl.ARRAY_BUFFER,0,footprints.subarray(0,footUsed));
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLES,0,footUsed/5);
  gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(program)
 }
 function init(vs,fs,prec){
  try{
   feet=link(`attribute vec3 aPos;attribute vec2 aUV;varying mediump vec2 uv;
    uniform vec3 uEye,uRight,uUp,uForward;
    uniform float uAspect,uFocal;
    void main(){
     vec3 r=aPos-uEye;float z=dot(r,uForward);uv=aUV;
     gl_Position=vec4(dot(r,uRight)*uFocal/uAspect,dot(r,uUp)*uFocal,z*(180.16/179.84)-57.6/179.84,z);
    }`,`precision mediump float; varying vec2 uv;
    void main(){float a=max(0.,1.-dot(uv,uv));gl_FragColor=vec4(.018,.022,.05,.51*a*a);}
    `,['aPos','aUV'],camera);
   footBuffer=gl.createBuffer()
  }catch(e){console.warn('Contact shadow fallback',e.message)}
  const atlas=['uModel','uView','uAtlas','uWash','uMapScale','uShadow'];
  try{
   street=link(vs,'#define STREET\n'+fs,['aPos','aColor'],camera.concat(atlas,['uTile','uSunTint','uLightPos','uLightPower','uQuality','uWave']))
  }catch(e){console.warn('Using general terrain shader',e.message)}
  if(zombieMode)try{
   const houseVS='#define HOUSE\n'+vs;
   const houseFS=`precision ${prec} float;
    varying ${prec} vec3 vPos,vColor;varying ${prec} float vDepth,ember;
    uniform float uNight;uniform vec3 uEye,uFog;
    uniform sampler2D uAtlas;
    uniform vec2 uMapScale;
    uniform float uWash,uShadow,uLightPower;
    uniform vec3 uLightPos;
    void main(){
     vec4 pool=texture2D(uAtlas,vPos.xz*uMapScale);
     vec3 light=mix(vec3(.48,.415,.485),pool.rgb*2.,uWash)+step(4.5,uNight)*vec3(.20,.21,.22);
     light*=1.-uShadow*(1.-pool.a)*clamp(1.-vPos.y,0.,1.);
     vec3 rel=vPos-uEye;
     light+=vec3(.59,.56,.48)/(1.+dot(rel,rel)*.15);
     vec3 flash=vPos-uLightPos;
     light+=vec3(1.,.56,.19)*(uLightPower/(1.+dot(flash,flash)*1.3));
     vec3 c=vColor*light+ember*vec3(.67,.14,.015);
     gl_FragColor=vec4(mix(c,uFog,smoothstep(9.,58.,vDepth)*.76),1.);
     if(vColor.r<-.5)gl_FragColor=vColor.r< -4.5?vec4(vColor.gb,1.,1.):vec4(1.,.88,.47,1.);
    }`;
   house=link(houseVS,houseFS,['aPos','aColor'],camera.concat(atlas,['uLightPos','uLightPower']))
  }catch(e){console.warn('Using general terrain shader',e.message)}

  ext=gl.getExtension('ANGLE_instanced_arrays');
  if(!ext)return;
  try{
   const vsRig='#define RIG\n'+vs,fsRig='#define RIG\n'+fs;
   const smallFS=`precision ${prec} float;
    varying ${prec} vec3 vColor,vPos;
    varying ${prec} float vDepth;
    uniform vec3 uEye,uFog,uLightPos;
    uniform float uLightPower,uNight,uWash;
    uniform sampler2D uAtlas;uniform vec2 uMapScale;
    void main(){
     vec3 rel=vPos-uEye;
     float luminance=dot(vColor,vec3(.29,.58,.13));
     vec3 base=mix(vec3(luminance),vColor,1.08)+vec3(.035,.03,.07)*(1.-luminance);
     vec3 pool=texture2D(uAtlas,vPos.xz*uMapScale).rgb*1.56;
     vec3 light=mix(vec3(.45,.40,.48),pool+vec3(.11,.09,.1),uWash);
     light+=vec3(.37)+step(4.5,uNight)*.205;
     light+=vec3(.59,.56,.48)/(1.+dot(rel,rel)*.15);
     vec3 flash=vPos-uLightPos;
     light+=vec3(1.,.56,.19)*(uLightPower/(1.+dot(flash,flash)*1.3));
     vec3 c=base*light;
     if(vColor.r>.94&&vColor.g<.46)c+=vec3(.67,.14,.015);
     gl_FragColor=vec4(mix(c,uFog,smoothstep(9.,58.,vDepth)*.76),1.);
    }`;
   const rigUniforms=camera.concat(['uLightPos','uLightPower','uQuality','uView','uWash','uAtlas','uMapScale','uShadow']);
   if(zombieMode)houseRig=link(vsRig,smallFS,['unit','rowX','rowY','rowZ','origin'],rigUniforms);
   commonRig=link(vsRig,fsRig,['unit','rowX','rowY','rowZ','origin'],camera.concat(['uLightPos','uLightPower','uQuality','uView','uWash','uAtlas','uMapScale','uShadow']));
   sets={};rigs=[];
   for(const n of [4,5,6,7,'far','box'])rigs.push(sets[n]=rig(n));
   dynamicScratch.instances=sets
  }catch(e){sets=null;console.warn('Using CPU character transforms',e.message)}
 }
 function begin(r,u,f,k,t){
  clock=t;footUsed=0;
  soft=!!feet&&qualityLevel()>0&&$('sceneryShadows').checked;
  right=r;up=u;forward=f;focalLength=k;
  for(const g of rigs)g.used=0
 }
 function drawActors(){
  if(!sets||!rigs.some(g=>g.used))return;
  const actors=MAP.name==='opera'&&houseRig?houseRig:commonRig;
  bind(actors);Lighting.bind(actors);
  gl.uniform3fv(actors.uLightPos,lightPos);gl.uniform1f(actors.uLightPower,lightPower);
  gl.uniform1f(actors.uQuality,qualityLevel());gl.uniform1f(actors.uView,0);
  for(let j=0;j<5;j++){
   gl.enableVertexAttribArray(j);if(j)ext.vertexAttribDivisorANGLE(j,1)
  }
  gl.enable(gl.CULL_FACE);
  for(const g of rigs){
   if(!g.used)continue;
   gl.bindBuffer(gl.ARRAY_BUFFER,g.mesh);
   gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,g.stream);
   if(g.size<g.data.byteLength){
    g.size=g.data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,g.size,gl.DYNAMIC_DRAW)
   }
   gl.bufferSubData(gl.ARRAY_BUFFER,0,g.data.subarray(0,g.used*36));
   for(let j=1;j<=3;j++)gl.vertexAttribPointer(j,4,gl.SHORT,false,36,12+(j-1)*8);
   gl.vertexAttribPointer(4,3,gl.FLOAT,false,36,0);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.index);
   ext.drawElementsInstancedANGLE(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0,g.used)
  }
  gl.disable(gl.CULL_FACE);
  for(let j=1;j<=4;j++){ext.vertexAttribDivisorANGLE(j,0);gl.disableVertexAttribArray(j)}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);gl.useProgram(program)
 }
 function bindTerrain(){
  const u=MAP.name==='opera'?house:street;
  if(!u){bindGeometry(staticBuffer);return false}
  bind(u);gl.uniformMatrix4fv(u.uModel,false,identity);gl.uniform1f(u.uView,0);
  Lighting.bind(u);
  gl.uniform3fv(u.uLightPos,lightPos);gl.uniform1f(u.uLightPower,lightPower);
  if(u===street){
   gl.uniform1f(u.uWave,clock%4096);gl.uniform1f(u.uQuality,qualityLevel());
   gl.uniform3fv(u.uSunTint,atmosphere.sun)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);
  for(let i=0;i<2;i++){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)
  }
  return true
 }
 function prepareMap(){
  if(MAP.name==='opera'&&!lamps){
   try{buildLights()}catch(e){console.warn('Stage light fallback',e.message)}
  }
 }
 return {put,footprint,drawFeet,drawLights,prepareMap,get street(){return !!street},init,begin,drawActors,bindTerrain,light(p,k){lightPos=p;lightPower=k}}
})();

// Persistent blood geometry. Each slot owns a centre and nine rim vertices.
// A visible mark keeps its slot through deletions anywhere else in the list.
// Rebuild only the short index order when visibility or ordering changes.
const SurfaceMarks=(()=>{
 const limit=650,stride=60,verts=new Float32Array(limit*stride),order=new Uint16Array(limit*27);
 const touched=new Uint8Array(limit),owners=new Array(limit);
 const starts=new Int32Array(limit),counts=new Int32Array(limit);
 let vbo,ebo,multi,previous=0;
 function write(slot,d){
  const i=slot*stride;
  const u=d.axis===0?1:0,v=d.axis===2?1:2;
  for(let j=0;j<10;j++){
   const k=i+j*6;
   verts[k]=d.p[0];verts[k+1]=d.p[1];verts[k+2]=d.p[2];
   if(j){
    const angle=d.angle+(j-1)*Math.PI*2/9,scale=d.r*d.shape[j-1];
    verts[k+u]+=Math.cos(angle)*scale;verts[k+v]+=Math.sin(angle)*scale
   }
   verts[k+3]=zombieMode?-4:.24;verts[k+4]=zombieMode?Number(j>0):.023;
   verts[k+5]=zombieMode?d.born/28000:.02
  }
 }
 function draw(marks,clock){
  if(!marks.length)return;
  if(!vbo){
   vbo=gl.createBuffer();ebo=gl.createBuffer();
   gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,verts.byteLength,gl.DYNAMIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo);
   multi=gl.getExtension('WEBGL_multi_draw');
   if(multi){
    for(let i=0,k=0;i<limit;i++)for(let j=0;j<9;j++){
     order[k++]=10*i;order[k++]=10*i+1+j;order[k++]=10*i+1+(j+1)%9
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,order,gl.STATIC_DRAW)
   }else gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,order.byteLength,gl.DYNAMIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null)
  }
  touched.fill(0);
  for(const d of marks)if(owners[d.slot]===d)touched[d.slot]=1;
  let slot=0,count=0,dirty=false,low=limit,high=-1,n=0,last=-2;
  for(let i=0;i<marks.length;i++){
   const d=marks[i],p=d.p;
   if(!inFrame(p[0],p[1],p[2],.65,.65,.65))continue;
   if(owners[d.slot]!==d){
    while(touched[slot])slot++;
    write(slot,d);owners[slot]=d;d.slot=slot;touched[slot]=1;
    low=Math.min(low,slot);high=slot++
   }
   if(multi){
    if(d.slot===last+1)counts[n-1]+=27;
    else{starts[n]=d.slot*54;counts[n++]=27}
    last=d.slot;count+=27;continue
   }
   const base=d.slot*10;
   if(count>=previous||order[count]!==base){
    dirty=true;
    for(let j=0;j<9;j++){
     order[count++]=base;order[count++]=base+1+j;order[count++]=base+1+(j+1)%9
    }
   }else count+=27
  }
  if(!count)return;
  bindGeometry(vbo);
  if(high>=low)gl.bufferSubData(gl.ARRAY_BUFFER,low*stride*4,verts.subarray(low*stride,(high+1)*stride));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo);
  if(dirty)gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,order.subarray(0,count));
  previous=count;gl.uniform1f(loc.uMarkClock,clock/28000);
  if(multi)multi.multiDrawElementsWEBGL(gl.TRIANGLES,counts,0,gl.UNSIGNED_SHORT,starts,0,n);
  else gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null)
 }
 return {draw}
})();
