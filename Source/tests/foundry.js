'use strict';
// Run from Source with node tests/foundry.js. No browser or packages required.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('public/'+name+'.js','utf8');
const client=read('client'),shared=read('shared');
const declarations=shared.slice(shared.indexOf('const WEAPONS='),shared.indexOf('const R='));
const clock=client.slice(client.indexOf('let reloadClock='),client.indexOf('function prepareWeapon('));
const env=vm.createContext({console,assert,me:{dual:false},state:{you:{ammo:5,reserve:2}}});
vm.runInContext(declarations+read('models')+read('audio')+clock+`
function vertex(a,p,c){a.push(...p,...c)}
function quad(a,p,q,r,s,c){for(const v of [p,q,r,p,r,s])vertex(a,v,c)}
function clamp(x,l,h){return Math.max(l,Math.min(x,h))}
function tint(c,k){return c.map(x=>clamp(x*k,0,1))}
const gl={DEPTH_BUFFER_BIT:1,clear(){},uniform3f(){},uniform1f(){}},canvas={width:1366,height:768},loc={};
let created=0,drawn=0,heard=[];
function staticMesh(data){created++;return {buffer:data.length/6,count:data.length/6}}
function drawMesh(m,xf,x=0,y=0,z=0){
 assert((m.first||0)+m.count<=m.buffer && m.count%3===0);
 assert(xf(x,y,z).every(Number.isFinite));drawn++;
}
function resetModel(){}
function emitAudio(key,level){heard.push(key);assert(level>0 && level<=1)}
const all=Object.keys(WEAPONS),poses=new Set();
assert.equal(all.length,15);Arsenal.prewarm();const initial=created;
for(const id of all){
 const def=WEAPONS[id],m=Arsenal.build(id);
 const data=m.a.concat(m.mag,m.bolt);
 assert(data.length%18===0 && data.length>12000 && data.every(Number.isFinite));
 assert(m.a.length/18<5200);
 const idle=Arsenal.viewPoint(id,{},.032,.02,.41);
 const end=Arsenal.viewPoint(id,{reload:1},.032,.02,.41);
 assert.deepEqual(idle,end);
 assert(Math.hypot(...Arsenal.viewPoint(id,{inspect:.5},.032,.02,.41).map((x,i)=>x-idle[i]))>.1);
 const cues=Arsenal.reloadCues(id);heard=[];
 let prior=0;
 for(let i=0;i<=160;i++){
  const t=i/160;
  // The rendered pose, wrist and clock must agree at any framerate.
  const r=reloadFrame(id,50,50-(1-t)*def.reload,true);
  if(i<160){assert(Math.abs(r-t)<1e-9);assert(r>=prior)}
  else assert.equal(r,0);
  prior=r;
  const pose=Arsenal.reloadPose(id,t);
  assert([...pose.hand,...pose.mag,pose.turn,pose.twist,pose.wrist,pose.bolt].every(Number.isFinite));
  Arsenal.draw(id,.016,0,{reload:r,bob:.1,slash:id==='knife'?t:0});
 }
 if(id!=='knife'){
  assert(cues.length>=3);poses.add(JSON.stringify(Arsenal.reloadPose(id,.35)));
  for(const [,sound] of cues)assert(ImpactAudio.profiles[sound]);
 }else assert.equal(cues.length,0);
 assert.deepEqual(heard,cues.map(x=>x[1]));
 // Exercise the raster path used by the shop, including the actual depth test.
 let pixels=null;
 const ctx={clearRect(){},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(p){pixels=p.data}};
 Arsenal.preview(id,{width:320,height:130,getContext(){return ctx}});
 const alpha=pixels.filter((_,i)=>i%4===3);
 assert(alpha.filter(x=>x>0).length>1400,id+' preview coverage');assert(!alpha[0]);
}
assert.equal(created,initial);assert.equal(poses.size,13);
heard=[];const d=WEAPONS.rifle.reload;
const f=t=>reloadFrame('rifle',100,100-d*(1-t),true);
f(.18);f(.24);f(.24);assert(f(.19)>.23);assert.equal(heard.length,1);
assert.equal(reloadFrame('knife',0,99,true),0);
assert.equal(reloadFrame('rifle',100,100.05,true),0);
assert.equal(heard.length,1);
for(const id of ['reload','tick','lock','lockHeavy']){
 const data=ImpactAudio.samples(id,48000,1);
 assert(data.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));assert(data.some(x=>Math.abs(x)>.1));
}
console.log('FOUNDRY: all 15 raster previews, 14 motion profiles, '+drawn+' mesh submissions, cached buffers, cancellation, clock drift and audio cues passed.');
`,env);
