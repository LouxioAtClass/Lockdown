'use strict';
// One bounded mailbox, consumed by the UI at most once per animation frame.
// Snapshots are replaceable; gameplay events and control messages are not.
let socket=null, generation=0, inbox=[], events=0, dropped=0, lastPull=performance.now(), maxGap=0, maxQueue=0;
// A consumer may leave a single request waiting for the next packet.
// No empty worker round trips between the 20 Hz server snapshots.
let waiting=false;
function deliver(){
 const now=performance.now();
 if(!waiting)maxGap=Math.max(maxGap,now-lastPull);
 lastPull=now;waiting=false;
 const batch=inbox;inbox=[];events=0;
 self.postMessage({generation,batch,buffered:socket?.bufferedAmount||0,dropped,maxGap,maxQueue});
 maxGap=0;maxQueue=0;dropped=0;
}
// Replay uses the last 24 server poses already sent to this browser.
// Read before snapshot coalescing. Only the exact finishing pose is extra.
const trails=new Map(),replays=new Set(['ffa','tdm','chamber','instagib','gungame']);
let trailEpoch=-1,serial=0;
function captureReplay(s){
 if(!replays.has(s.mode))return;
 if(s.epoch!==trailEpoch){trailEpoch=s.epoch;trails.clear()}
 for(const event of s.events||[])if(event.type==='deathcam'&&event.final){
  const r=trails.get(event.killerId),a=[];
  if(r)for(let i=r.size;i>0;i--){
   const k=(r.next+24-i)%24*5;
   a.push({x:r.buf[k],y:r.buf[k+1],z:r.buf[k+2],yaw:r.buf[k+3],pitch:r.buf[k+4]})
  }
  a.push(event.final);event.trail=a
 }
 serial++;
 for(const p of s.players){
  if(!p.alive)continue;
  let r=trails.get(p.id);
  if(!r){r={buf:new Float64Array(120),size:0,next:0,seen:0};trails.set(p.id,r)}
  const k=r.next*5;
  r.buf[k]=p.x;r.buf[k+1]=p.y+(p.crouch?1.04:1.62);r.buf[k+2]=p.z;
  r.buf[k+3]=p.yaw;r.buf[k+4]=p.pitch||0;
  r.next=(r.next+1)%24;r.size=Math.min(r.size+1,24);r.seen=serial
 }
 for(const [id,r] of trails)if(r.seen!==serial)trails.delete(id)
}
function enqueue(m){
 if(m.type==='mapChange'||m.type==='welcome')trails.clear();
 const last=inbox[inbox.length-1];
 if(m.type==='state'){
  captureReplay(m);
  const incoming=m.events||[];
  if(last?.type==='state'&&last.epoch===m.epoch&&last.phase===m.phase&&last.round===m.round){
   m.events=(last.events||[]).concat(incoming);inbox[inbox.length-1]=m;dropped++;
  }else inbox.push(m);
  events+=incoming.length;
 }else inbox.push(m);
 maxQueue=Math.max(maxQueue,inbox.length);
 // Fail visibly rather than grow without bound or silently discard gameplay events.
 if(inbox.length>128||events>2048){inbox=[{type:'transportError',text:'Network backlog exceeded safety limit'}];events=0;socket?.close(1011,'backlog');}
 if(waiting)deliver();
}
setInterval(()=>{if(!waiting)maxGap=Math.max(maxGap,performance.now()-lastPull);},250);
self.onmessage=({data:m})=>{
 if(m.op==='connect'){
  trails.clear();waiting=false;generation=m.generation;const gen=generation;socket?.close();inbox=[];events=0;dropped=0;maxQueue=0;maxGap=0;lastPull=performance.now();
  const s=socket=new WebSocket(m.url);
  s.onopen=()=>{if(gen===generation)enqueue({type:'transportOpen'});};
  s.onmessage=e=>{if(gen!==generation)return;try{enqueue(JSON.parse(e.data));}catch{enqueue({type:'transportError',text:'Invalid network message'});}};
  s.onclose=()=>{if(gen===generation)enqueue({type:'transportClose'});};
  s.onerror=()=>{if(gen===generation)enqueue({type:'transportError',text:'WebSocket error'});};
 }else if(m.generation===generation&&m.op==='send'){
  if(socket?.readyState===1){if(socket.bufferedAmount>65536){socket.close(1011,'send backlog');return;}socket.send(m.payload);}
 }else if(m.generation===generation&&m.op==='pull'){
  if(m.wait&&!inbox.length){
   maxGap=Math.max(maxGap,performance.now()-lastPull);waiting=true;
  }else deliver();
 }
};
