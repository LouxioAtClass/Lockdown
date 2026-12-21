// Run from Source, optionally pass a reference public/ directory.
const fs=require('fs'),path=process.argv[2]||'public';
const read=id=>fs.readFileSync(path+'/'+id+'.js','utf8');
const client=read('client'),stream=client.slice(client.indexOf('let dynamicScratch'),client.indexOf('function uploadDynamic'));
eval(read('characters')+'\n'+stream+`
const actors=Array.from({length:10},(_,i)=>({team:i%2?'T':'CT',id:String(i),x:i,z:3,y:0,stance:0,alive:true,vx:4,vz:1,grounded:true,yaw:.3,pitch:.2,hat:'sprout'}));
const grip={right:[.3,1,.8],left:[.1,1,.5]};
function frame(t){
 const buf=dynamicScratch;buf.length=0;
 for(const p of actors){Characters.tick(p,1/60);Characters.draw(buf,p,t,grip,true,true)}
 if(Array.isArray(buf)){if(dynamicUpload.length<buf.length)dynamicUpload=new Float32Array(buf.length*2);dynamicUpload.set(buf)}
 return buf.length
}
let times=[];
for(let i=0;i<445;i++){let t=performance.now();frame(i/60);if(i>=45)times.push(performance.now()-t)}
const count=frame(3),data=dynamicUpload.subarray(0,count);
console.log('10 actors',count/6,'vertices, median ms',times.sort((a,b)=>a-b)[200].toFixed(3),'hash',require('crypto').createHash('sha256').update(data).digest('hex').slice(0,16));
`)
// Verify both the static corpse path and streamed survivor and infected poses.
eval(read('characters')+'\n'+stream+`
const buf=dynamicScratch,gold=[],grips={right:[.3,1,.8],left:[.1,1,.5]};
for(let i=0;i<40;i++){
 const actor={team:i%2?'T':'CT',x:i,z:3,y:i%3*3.6,alive:true,vx:1,vz:4,yaw:i*.4,pitch:-.1,grounded:true,infected:i%3===0,hat:'crown'};
 Characters.tick(actor,.025);
 if(i%4===3)actor.alive=false;
 for(const out of [gold,buf])Characters.draw(out,actor,2,grips,i%2===0,true,true);
}
require('node:assert/strict').deepEqual(dynamicUpload.subarray(0,buf.length),new Float32Array(gold));
console.log('Static and dynamic paths match',buf.length/6,'vertices');
`)
