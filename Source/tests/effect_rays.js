'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
let seed=32;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const walls=Array.from({length:90},(_,i)=>[Math.floor(rand()*40),Math.floor(rand()*40),2,2,3,['bridge','door','crate','void','rim'][i%5]]);
global.LOCKDOWN_MAP={w:40,h:40,walls};
const g=require(path.resolve(process.argv[2]||'public','shared.js'));
const samples=Array.from({length:16000},(_,i)=>[[rand()*40,1+rand()*3,rand()*40],g.direction(rand()*6,rand()-.5),i%7?.12:4]);
for(const set of [walls,walls.filter(w=>w[5]!=='door')]){
 g.MAP.walls=set;
 const boxes=set.filter(w=>!['void','rim'].includes(w[5])).map(([x,z,w,d,h,m])=>[[x-w/2,m==='bridge'?h-.32:0,z-d/2],[x+w/2,h,z+d/2]]);
 for(const [o,d,l] of samples){
  let expected=l;
  for(const [lo,hi] of boxes)expected=Math.min(expected,g.rayBox(o,d,lo,hi,expected));
  if(d[1]<0)expected=Math.min(expected,-o[1]/d[1]);
  assert.equal(g.wallRay(o,d,l),expected);
 }
}
const times=[];
for(let n=0;n<9;n++){
 const t=performance.now();
 for(const [o,d,l] of samples)g.wallRay(o,d,l);
 times.push(performance.now()-t)
}
console.log('32000 verified, 16000 rays median ms',times.sort((a,b)=>a-b)[4].toFixed(2))
