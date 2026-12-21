// Standalone renderer checks. Run via TestKeystoneMeshes or pass the JSON
// returned by /api/maps. The game itself needs no development runtime.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const maps=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const read=name=>fs.readFileSync('public/'+name+'.js','utf8'),src=read('client');
const section=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const code=[read('scene'),section('const atmospheres=',"text('maptitle'"),
 section('function vertex(','// Static ground-only'),section('function buildRelay(','// Curtain Call.'),
 section('let terrain=null','function retireBody'),section('function limb(','\nfunction '),
 read('lighting').replace('return {load,start,bind,enabled}','return {load,start,bind,enabled,sunlight}')].join('\n');

// A connected-components check on triangle bounds catches detached scenic
// assemblies. Allow 18 mm for overlay paint, fine lettering and depth bias.
// Use a sorted sweep so only pairs sharing an X interval need a Y/Z test.
function connected(a){
 const boxes=[];
 for(let i=0;i<a.length;i+=18){
  const lo=[],hi=[];
  for(let v=0;v<3;v++){
   lo.push(Math.min(a[i+v],a[i+6+v],a[i+12+v]));
   hi.push(Math.max(a[i+v],a[i+6+v],a[i+12+v]));
  }
  boxes.push({lo,hi,k:i/18})
 }
 boxes.sort((a,b)=>a.lo[0]-b.lo[0]);
 const root=Int32Array.from(boxes,(_,i)=>i);
 const find=v=>{while(root[v]!==v){root[v]=root[root[v]];v=root[v]}return v};
 const d=.018;
 for(let i=0;i<boxes.length;i++){
  const c=boxes[i];
  for(let j=i+1;j<boxes.length&&boxes[j].lo[0]<c.hi[0]+d;j++){
   const b=boxes[j];
   if(b.lo[1]<=c.hi[1]+d&&b.hi[1]>=c.lo[1]-d&&b.lo[2]<=c.hi[2]+d&&b.hi[2]>=c.lo[2]-d)
    root[find(b.k)]=find(c.k)
  }
 }
 const pieces=new Set(Array.from(root,find));
 assert.equal(pieces.size,1,'detached theatre geometry')
}
let MAP=maps.coast,cam,gameMode='bomb',pixels,patchCount=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),EYE=1.62;
const gl={getExtension:()=>null,createTexture:()=>({}),bindTexture(){},activeTexture(){},deleteTexture(){},
 texParameteri(){},generateMipmap(){},texImage2D(t,l,f,w,h,b,F,T,data){pixels=data.slice()},
 texSubImage2D(t,l,x,y,w,h,F,T,data){assert.equal(data.length,w*h*4);pixels.set(data,y*w*4);patchCount++}};
eval(code+`
 for(const m of Object.values(maps)){
  MAP=m;gameMode=MAP.mode=(m.name==='opera'||m.name==='relay')?'zombies':'bomb';theme();
  const a=[],parts=new Map();buildMap(a,parts);
  assert(a.every(Number.isFinite));
  if(m.name==='opera')connected(a);
  const {packed,indices,groups}=partitionWorld(a,parts);
  assert(indices instanceof Uint16Array&&indices.every(i=>i<packed.length/6),m.name+' indices');
  assert.equal(groups.reduce((s,g)=>s+g.count,0),indices.length);
  const walls=m.walls;
  let draws=0;
  for(const gone of [false,true]){
   MAP.walls=walls.filter((w,i)=>!gone||!parts.has(i));
   for(const p of parts.values())p.gone=gone;
   updatePartitions();
   for(const {X,Z} of m.spawns.T){
    const yaw=Math.atan2(m.w/2-X,m.h/2-Z),s=Math.sin(yaw),c=Math.cos(yaw);
    cam={x:X,z:Z,eye:EYE,yaw,pitch:0};
    cameraPlanes([s,0,c],[c,0,-s],[0,1,0],1.3,.73);prepareSpans();
    let count=0;
    for(const g of groups)if(visibleGroup(g)){
     assert(!g.part?.gone);count+=g.count
    }
    assert(count>0&&count<indices.length);draws+=count
   }
  }
  MAP.walls=walls;
  if(m.name!=='opera'){
   const groupsOfIDs=[[...parts.keys()],[],...[...parts.keys()].map(i=>[i]),[]];
   // Standalone full rebakes are the oracle. The live path has to match
   // every channel of every pixel, including the independent water mask.
   const snapshots=groupsOfIDs.map(ids=>{
    MAP.walls=walls.filter((w,i)=>!ids.includes(i));
    return Lighting.sunlight(m.w+1,m.h+1)
   });
   MAP.walls=walls;Lighting.load();
   groupsOfIDs.forEach((ids,i)=>{
    MAP.walls=walls.filter((w,k)=>!ids.includes(k));Lighting.start();
    assert.deepEqual(pixels,snapshots[i],m.name+' shadow delta '+ids)
   });
   MAP.walls=walls
  }
  console.log(m.name,packed.length/6,'vertices',Math.round(draws/24),'visible indices')
 }
 assert(patchCount>40);
 console.log(patchCount,'shadow updates, 16-bit fallback and theatre supports verified');
`);
