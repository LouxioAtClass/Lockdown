'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let clock=0,results=[],sockets=[];
class Socket {constructor(url){this.url=url;this.readyState=1;this.bufferedAmount=0;this.sent=[];sockets.push(this);}send(x){this.sent.push(x);}close(){this.readyState=3;}}
const self={postMessage:x=>results.push(x)};
vm.runInNewContext(fs.readFileSync('public/net-worker.js','utf8'),{self,WebSocket:Socket,performance:{now:()=>clock},setInterval:()=>{},JSON,Math});
const message=data=>self.onmessage({data});const emit=(s,m)=>s.onmessage({data:JSON.stringify(m)});
message({op:'connect',generation:1,url:'ws://test'});let s=sockets[0];s.onopen();emit(s,{type:'welcome',id:'a'});
for(let i=0;i<100;i++)emit(s,{type:'state',epoch:1,round:1,phase:'live',time:i,events:[{id:i}]});
clock=15000;message({op:'pull',generation:1});let r=results.pop();assert.equal(r.batch.length,3);assert.equal(r.batch[2].time,99);assert.equal(r.batch[2].events.length,100);assert.equal(r.dropped,99);assert.equal(r.maxGap,15000);
emit(s,{type:'state',epoch:1,round:1,phase:'live',events:[]});emit(s,{type:'mapChange',map:{name:'pit'}});emit(s,{type:'state',epoch:2,round:2,phase:'buy',events:[]});message({op:'pull',generation:1});r=results.pop();assert.equal(r.batch.map(x=>x.type).join(','),'state,mapChange,state');
message({op:'send',generation:1,payload:'input'});assert.equal(s.sent[0],'input');message({op:'connect',generation:2,url:'ws://test2'});emit(s,{type:'state',events:[]});message({op:'pull',generation:2});assert.equal(results.pop().batch.length,0);
let s2=sockets[1];for(let i=0;i<2050;i++)emit(s2,{type:'state',epoch:1,round:1,phase:'live',events:[{id:i}]});assert.equal(s2.readyState,3);message({op:'pull',generation:2});assert.ok(results.pop().batch.some(x=>x.type==='transportError'));
console.log('Transport: 100 snapshots coalesced without event loss, ordering, generation isolation, 15s gap and backlog safety passed.');
message({op:'connect',generation:3,url:'ws://test3'});
message({op:'pull',generation:3,wait:true});
assert.equal(results.length,0);
clock+=700;emit(sockets[1],{type:'welcome'});assert.equal(results.length,0);
emit(sockets[2],{type:'welcome'});assert.equal(results.length,1);
let delivery=results.pop();assert.equal(delivery.batch[0].type,'welcome');assert.equal(delivery.maxGap,0);
emit(sockets[2],{type:'state',time:1,events:[]});assert.equal(results.length,0);
message({op:'pull',generation:3,wait:true});assert.equal(results.pop().batch[0].time,1);
console.log('Pending receive delivers exactly one packet batch and ignores old sockets.');
const live=sockets[2];
function camFrame(i,events=[],epoch=2){
 emit(live,{type:'state',mode:'tdm',epoch,phase:'live',round:1,players:[{id:'2',alive:true,x:i,y:3.6,z:9,yaw:.1,crouch:i===29}],events})
}
for(let i=0;i<30;i++)camFrame(i);
const final={x:31,y:5.22,z:9,yaw:.12,pitch:0};
camFrame(30,[{type:'deathcam',killerId:'2',final}]);
message({op:'pull',generation:3});
let replay=results.pop().batch[0].events[0].trail;
assert.equal(replay.length,25);assert.equal(replay[0].x,6);
assert.equal(replay[23].y,3.6+1.04);assert.equal(replay[24].x,31);
camFrame(31,[{type:'deathcam',killerId:'2',final}],3);
message({op:'pull',generation:3});
assert.equal(results.pop().batch[0].events[0].trail.length,1);
console.log('Client-side replay ring uses 24 original poses plus the final shot, even after coalescing. Epoch reset passed.');
