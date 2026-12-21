'use strict';
// Derived display data only. No interaction target/price travels back to the
// host. Use the exact snapshot position and the current unbroken map.
const Presentation=(()=>{
 let catalogue,placements,moveStamp;
 function hydrate(s){
  for(const p of s.players){
   // Each snapshot is complete, even if the worker coalesced earlier ones.
   p.dual??=false;p.pairReload??=0;p.hat??='';p.suit??='';p.glove??='';
   p.skin??='';p.title??='';p.down??=0;p.kills??=0;p.headshots??=0;
   p.deaths??=0;p.assists??=0;p.streak??=0;p.bestStreak??=0;
   p.protected??=false;p.protectedUntil??=0;p.crouch??=false;
   p.vx??=0;p.vy??=0;p.vz??=0;p.pitch??=0
  }
 }
 function stations(wave,map){
  if(wave.Shops)return;
  // Layout is a complete permutation, so late joins and lost frames are safe.
  const stamp=wave.Layout?.join(',')||'';
  if(catalogue!==map.stations||moveStamp!==stamp){
   catalogue=map.stations;moveStamp=stamp;
   placements=stamp?catalogue.map((s,i)=>{
    const at=catalogue[wave.Layout[i]];
    return {...at,ID:s.ID,Cost:s.Cost}
   }):catalogue
  }
  wave.Shops=placements
 }
 function horde(s,p,G,original){
  const z=s.horde,w=z.wave;
  stations(w,G.MAP);
  z.maxHP=(z.perks?.health?175:100)+25*(z.run.Build?.vital||0);
  z.down=p.down;z.left=w.Queue;
  for(const a of s.players)if(a.team==='CT'&&a.alive)z.left++;
  z.gate=z.near=z.board=z.arc=-1;z.gateCost=0;z.revive='';
  if(!p.alive)return;
  const eye=[p.x,p.y+(p.crouch?1.04:1.62),p.z];
  function clear(x,y,z){
   const dx=x-p.x,dy=y-eye[1],dz=z-p.z,l=Math.sqrt(dx*dx+dy*dy+dz*dz);
   return l<.1||G.wallRay(eye,[dx/l,dy/l,dz/l],l)>=l-.08
  }
  function overlaps(x,z,width,depth,r){
   const dx=p.x-G.clamp(p.x,x-width/2,x+width/2),dz=p.z-G.clamp(p.z,z-depth/2,z+depth/2);
   return dx*dx+dz*dz<r*r
  }
  for(const q of s.players){
   if(!q.bot&&!q.alive&&q.down>s.time&&Math.abs(p.y-q.y)<1.2&&
    Math.hypot(p.x-q.x,p.z-q.z)<2.35&&clear(q.x,q.y+.55,q.z)){z.revive=q.name;break}
  }
  if(!z.revive){
   let best=2.45;
   for(let i=0;i<w.Shops.length;i++){
    const b=w.Shops[i],dx=p.x-b.X,dz=p.z-b.Z;
    if(dx*b.NX+dz*b.NZ<0||Math.abs(p.y-b.Y)>.9)continue;
    const l=Math.hypot(dx,dz);
    if(l<best&&clear(b.X,b.Y+1.3,b.Z)){best=l;z.near=i}
   }
  }
  for(const [id,price] of G.MAP.gateHints){
   const b=original[id];
   if(p.y<b[4]&&!s.broken?.includes(id)&&overlaps(b[0],b[1],b[2],b[3],1.95)){
    z.gate=id;z.gateCost=price;break
   }
  }
  if(p.y<=.9&&w.Boards)z.board=w.Boards.findIndex(b=>b.Planks<3&&Math.hypot(p.x-b.X,p.z-b.Z)<2.25&&clear(b.X,1,b.Z));
  if(w.Power&&p.y<=1&&w.Arcs)z.arc=w.Arcs.findIndex(a=>overlaps(a.X,a.Z,a.W,a.D,1.5))
 }
 return {hydrate,horde}
})();
