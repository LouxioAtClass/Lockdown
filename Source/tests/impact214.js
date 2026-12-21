'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const client=fs.readFileSync('public/client.js','utf8');
const ctx=vm.createContext({console,Math,zombieMode:false});
vm.runInContext(`let particles=[];const prefs={blood:{checked:true},gore:{checked:true},impactfx:{checked:true}};const $=id=>prefs[id];function assert(ok,msg){if(!ok)throw Error(msg)};`+client.slice(client.indexOf('function bloodBurst('),client.indexOf('function decalAt('))+`
// Current multiplayer visuals scale the original v21.4 counts by 1.1.
const e={pos:[1,1,1],dir:[0,0,1],head:true,fatal:true};
bloodBurst(e);assert(particles.length===93&&particles.filter(p=>p.chunk).length===8,'fatal effect');assert(particles.every(p=>[...p.p,...p.v,p.r,p.life].every(Number.isFinite)),'finite particles');
for(const weapon of ['frag','launcher','breach']){particles=[];bloodBurst({...e,head:false,weapon});assert(particles.length===124&&particles.filter(p=>p.chunk).length===14,'heavy fatal effect '+weapon);}
particles=[];bloodBurst({...e,fatal:false});assert(particles.length===47&&!particles.some(p=>p.chunk),'nonfatal head hit');
particles=[];prefs.gore.checked=false;bloodBurst(e);assert(particles.length===47&&!particles.some(p=>p.chunk),'gore toggle');
particles=[];prefs.blood.checked=false;bloodBurst(e);assert(particles.length===0,'blood toggle');
prefs.blood.checked=true;prefs.gore.checked=true;for(let i=0;i<20;i++)bloodBurst(e);assert(particles.length===480,'particle cap');console.log('Fatal FX, nonfatal FX, toggles, finite values, particle cap: passed');`,ctx);
vm.runInContext(fs.readFileSync('public/characters.js','utf8')+`
const p={x:2,y:0,z:4,team:'CT',yaw:0,pitch:0,stance:0,alive:true},grips={right:[2.2,1.2,4.2],left:[1.8,1.2,4.4]};
Characters.draw([],p,0,grips,true,true,true);p.alive=false;Characters.mark(p,{head:true,fatal:true,pos:[2,1.6,4],dir:[1,0,0]});let a=[],b=[],c=[];Characters.draw(a,p,0,grips,true,true,true);Characters.draw(b,p,0,grips,true,true,false);Characters.draw(c,p,0,grips,true,false,true);assert(a.length<b.length&&b.length===c.length&&a.every(Number.isFinite),'head visibility and blood override');p.alive=true;let d=[];Characters.draw(d,p,0,grips,true,true,true);assert(d.length===b.length,'living head visibility');console.log('Character fatal head effect and settings: passed');`,ctx);

vm.runInContext(`
zombieMode=true;particles=[];bloodBurst(e);
assert(particles.length===61&&particles.filter(p=>p.mark).length===5,'horde hit budget');
for(let j=0;j<50;j++)bloodBurst({...e,weapon:'launcher'});
assert(particles.length===300,'horde particle cap');
assert(particles.every(p=>p.life*Math.hypot(p.v[0],p.v[2])<=1.050001),'horde horizontal travel');
console.log('Horde mark count, particle cap and travel passed');`,ctx);
