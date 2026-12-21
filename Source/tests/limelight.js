// Run from Source with node tests/limelight.js.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('public/'+name+'.js','utf8');
const c=vm.createContext({assert,console});
vm.runInContext(read('scene')+read('batches')+`
const outer={i:0,x:0,y:0,z:0,X:4,Y:4,Z:4},inside={i:216,x:1,y:1,z:1,X:2,Y:2,Z:2};
const fixed=SceneMesh.buried([outer,inside],new Map());
assert.equal(fixed.size,6);
for(let j=0;j<6;j++)assert(fixed.has(216+j*36));
for(const offset of [0,216*4]){
 const panels=new Map([[0,{offset,length:216}]]);
 assert.equal(SceneMesh.buried([outer,inside],panels).size,0);
}
const overhang={...inside,X:5};
assert(!SceneMesh.buried([outer,overhang],new Map()).has(324));
// Quantization cannot shift a limb origin. Stress resizing with negative axes.
const storage=new ArrayBuffer(36),g={used:0,data:new Uint8Array(storage),i16:new Int16Array(storage),f32:new Float32Array(storage)};
for(let n=0;n<1600;n++)SceneBatches.put(g,12.25,1.5,n,.23,-.8,.42,-1.38,0,.1,.2,.3,1.8,[.02,1,.64]);
for(let n=0;n<g.used;n++){
 assert.equal(g.f32[n*9+2],n);
 const values=[.23,-.8,.42,.02,-1.38,0,.1,1,.2,.3,1.8,.64];
 values.forEach((v,i)=>assert(Math.abs(g.i16[18*n+6+i]/8192-v)<1/8192));
}
console.log('Hidden surfaces, movable panels and 1,600 packed transforms verified.');
`,c);
vm.runInContext('function vertex(a,p,c){a.push(...p,...c)};function quad(a,p,q,r,s,c){for(const v of [p,q,r,p,r,s])vertex(a,v,c)};const tint=(c,k)=>c.map(x=>Math.min(1,Math.max(0,x*k)));'+read('models')+`
for(const id of ['pistol','legacy','swift','warden','deagle','compact','smg','rifle','carbine','marksman','sniper','heavy','breach','launcher','knife','twins']){
 const m=Arsenal.build(id),src=m.a.concat(m.bolt,m.mag),coarse=SceneMesh.simplify(src);
 assert(coarse.length>0&&coarse.length%18===0&&coarse.length<src.length&&coarse.every(Number.isFinite),id);
 for(let axis=0;axis<3;axis++){
  const dim=a=>{let lo=Infinity,hi=-Infinity;for(let i=axis;i<a.length;i+=6){lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i])}return hi-lo};
  assert(dim(coarse)>.53*dim(src),id+' axis '+axis);
 }
}
console.log('All distant weapon meshes retain three-dimensional silhouettes.');
`,c);
