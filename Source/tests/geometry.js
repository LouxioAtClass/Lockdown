'use strict';
// Run with Node only for development; players do not need it.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({Math,console});
vm.runInContext(`function vertex(a,p,c){a.push(...p,...c)};function quad(a,p,q,r,s,c){for(const v of [p,q,r,p,r,s])vertex(a,v,c)};const tint=(c,k)=>c.map(x=>Math.min(1,Math.max(0,x*k)));`+fs.readFileSync('public/models.js','utf8'),ctx);
vm.runInContext(`for(const id of ['deagle','pistol','smg','rifle','sniper','compact','carbine','marksman','heavy','breach','swift','warden','launcher'])for(const yaw of [0,Math.PI/2,Math.PI])for(const pitch of [-.8,0,.8])for(const stance of [0,1]){
 const p={weapon:id,x:4,y:1,z:8,yaw,pitch,stance};const a=[],xf=Arsenal.worldHeld(a,p),m=Arsenal.worldMuzzle(p);const f=[];Arsenal.muzzleFlash(f,xf,id,1);
 if(a.length<500||a.length%18||!a.every(Number.isFinite)||!f.every(Number.isFinite))throw Error('invalid geometry '+id);
 const vertices=Array.from({length:a.length/6},(_,i)=>a.slice(i*6,i*6+3));const min=Math.min(...vertices.map(v=>Math.hypot(...v.map((n,i)=>n-m[i]))));if(min>.08)throw Error('muzzle far from mesh '+id+' '+min);
 const f0=f.slice(0,3),diff=f0.map((n,i)=>n-m[i]),dir=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];if(diff.reduce((n,v,i)=>n+v*dir[i],0)<=0)throw Error('backwards flash');
 if(!Arsenal.viewMuzzle(id,{kick:.5,reload:.4,bob:.2}).every(Number.isFinite))throw Error('view muzzle invalid');
} console.log('234 world poses: mesh, muzzle and flash geometry valid');`,ctx);

vm.runInContext(`for(const id of ['deagle','pistol','smg','rifle','sniper','compact','carbine','marksman','heavy','breach','swift','warden','launcher']){let m=Arsenal.build(id);if(m.hands.length<1000||m.hands.length%18||!m.hands.every(Number.isFinite))throw Error('bad glove mesh '+id);let fills=0;const ctx={clearRect(){},beginPath(){},moveTo(x,y){if(!Number.isFinite(x+y))throw Error('preview')},lineTo(x,y){this.moveTo(x,y)},closePath(){},fill(){fills++}};Arsenal.preview(id,{width:320,height:130,getContext(){return ctx}});if(fills<100)throw Error('bad preview '+id);}console.log('13 glove meshes and 13 model previews passed');`,ctx);
