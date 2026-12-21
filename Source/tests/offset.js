// Run from Source with node tests/offset.js.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const ctx=vm.createContext({assert,console});
const src=fs.readFileSync('public/client.js','utf8');
vm.runInContext(fs.readFileSync('public/models.js','utf8')+`
const ids=['pistol','swift','legacy','warden','twins'];
function check(xf,scale){
 const o=xf(0,0,0),vec=(x,y,z)=>xf(x,y,z).map((n,i)=>n-o[i]);
 const [a,b,c]=vec(1,0,0),[d,e,f]=vec(0,1,0),[g,h,i]=vec(0,0,1);
 const det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
 assert(Math.abs(det-scale**3)<1e-7,'reflected or distorted prop')
}
for(const id of ids){
 for(let frame=0;frame<=100;frame++){
  for(const hand of [-1,1]){
   const reload=frame/100,anim={dual:true,reload,hand,shots:{1:frame/60,[-1]:.7}};
   const m=Arsenal.pairMotion(id,hand,anim),xf=Arsenal.pairPose(m);
   check(xf,1);check(Arsenal.worldPose({x:7,y:1,z:4,weapon:id,yaw:1.2,pitch:-.4,dual:true,pairPhase:reload},id,hand),.61);
   assert(xf(...Arsenal.pairGrip(id,hand))[0]*hand>0);
   assert.deepEqual(Arsenal.viewPoint(id,anim,.04,.02,.17),xf(.04,.02,.17));
  }
 }
 const left=Arsenal.pairMotion(id,-1,{reload:.2}),right=Arsenal.pairMotion(id,1,{reload:.2});
 assert(left.open>.1&&right.open===0);
 assert.equal(Arsenal.pairMotion(id,-1,{shots:{1:0}}).spring,0);
 assert(Arsenal.pairMotion(id,1,{shots:{1:0}}).spring>.5)
}
console.log('1010 paired poses, both perspectives, positive determinants and independent recoil OK')
`,ctx);
vm.runInContext(src.slice(src.indexOf('const scaler='),src.indexOf("window.addEventListener('resize',resize)"))+`
const canvas={},innerWidth=1000,innerHeight=500,state={phase:'live'};
let quality='adaptive',mode='game';const $=()=>({value:quality});
for(let t=1;t<12000;t+=50)adaptFrame(t,0);
assert.equal(canvas.width,650);
for(let t=12001;t<80000;t+=16)adaptFrame(t,0);
assert.equal(canvas.width,1000);
quality='1.25';resize();for(let t=80001;t<94000;t+=80)adaptFrame(t,0);
assert.equal(canvas.width,1250);
console.log('auto scaler recovery, floor and fixed resolution OK')
`,ctx)
