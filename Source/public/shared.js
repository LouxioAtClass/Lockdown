(function(root){
  'use strict';
  const MAP=root.LOCKDOWN_MAP;
  if(!MAP)throw Error('Map configuration missing');
  const WEAPONS={legacy:{name:"LEGACY",cost:600,damage:36,head:2.4,rate:4,mag:10,reserve:40,reload:1.42,spread:.005,move:.068,range:65,auto:false},launcher:{name:"THUMPER",cost:3300,damage:132,head:1,rate:0.9,mag:1,reserve:5,reload:2.55,spread:0,move:0.055,range:37,auto:false},breach:{name:"BREACH",cost:1850,damage:28,head:1.4,rate:1.45,mag:6,reserve:30,reload:0.48,spread:0.085,move:0.065,range:28,auto:false},swift:{name:"SWIFT",cost:450,damage:24,head:2.25,rate:6.5,mag:17,reserve:48,reload:1.18,spread:0.009,move:0.052,range:51,auto:false},warden:{name:"WARDEN",cost:750,damage:52,head:2.2,rate:2.65,mag:6,reserve:24,reload:1.85,spread:0.006,move:0.084,range:70,auto:false},deagle:{name:"Desert Eagle",cost:0,damage:100,head:1,rate:2,mag:1,reserve:0,reload:1,spread:0.003,move:0.061,range:90,auto:false},knife:{name:"Couteau",cost:0,damage:68,head:1,rate:1.54,mag:1,reserve:0,reload:1,spread:0,move:0,range:2.55,auto:false},pistol:{name:'M1911',cost:0,damage:30,head:2.65,rate:4.5,mag:7,reserve:48,reload:1.32,spread:0.006,move:0.063,range:62,auto:false},smg:{name:'VX-9',cost:1250,damage:25,head:2.05,rate:10,mag:30,reserve:120,reload:1.63,spread:0.012,move:0.048,range:58,auto:true},rifle:{name:'AR-47',cost:2700,damage:35,head:2.9,rate:8,mag:30,reserve:90,reload:2.05,spread:0.004,move:0.092,range:88,auto:true},sniper:{name:'LANCE',cost:4200,damage:171,head:1.75,rate:0.93,mag:5,reserve:20,reload:2.75,spread:0.001,move:0.18,range:114,auto:false},compact:{name:'KITE',cost:950,damage:21,head:2.05,rate:12.6,mag:25,reserve:96,reload:1.4,spread:0.016,move:0.039,range:49,auto:true},carbine:{name:'VANGUARD',cost:2450,damage:34,head:2.8,rate:9,mag:30,reserve:100,reload:1.78,spread:0.005,move:0.077,range:80,auto:true},marksman:{name:'SABLE',cost:3100,damage:87,head:1.92,rate:2.85,mag:10,reserve:48,reload:2.12,spread:0.002,move:0.125,range:99,auto:false},heavy:{name:'ATLAS',cost:3500,damage:32,head:2.25,rate:8.75,mag:100,reserve:120,reload:3.25,spread:0.013,move:0.112,range:83,auto:true}};
  const R=.34, EYE=1.62, HEIGHT=1.8;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // Cache by wall-array identity. Map changes and destruction replace the array.
  const rayCells=new Map(),shortRays=new Map(),empty=[];
  let indexedWalls=null;const cells=new Map();
  const underside=w=>w[6]??(w[5]==="bridge"?w[4]-.32:0);
  const CELL=4;
  function ensureIndex(){if(indexedWalls===MAP.walls)return;indexedWalls=MAP.walls;rayCells.clear();shortRays.clear();cells.clear();for(const w of indexedWalls){const lo=[w[0]-w[2]/2,underside(w),w[1]-w[3]/2],hi=[w[0]+w[2]/2,w[4],w[1]+w[3]/2];const box=w[5]!=="void"&&w[5]!=="rim"?[lo,hi,w]:null;const lintel=w[5]==="breach"?[[lo[0],3.15,lo[2]],hi.slice()]:null;if(lintel)hi[1]=.78;
    // Share 1 m bins between the .34 m movement probe and short FX
    // rays. A window has two ray boxes but just one movement solid.
    if(box)for(let x=Math.floor(lo[0]-.35);x<=Math.floor(hi[0]+.35);x++)
     for(let z=Math.floor(lo[2]-.35);z<=Math.floor(hi[2]+.35);z++){
      const key=x*65536+z;
      let set=shortRays.get(key);if(!set)shortRays.set(key,set=[]);
      set.push(box);if(lintel)set.push(lintel)
     }
    for(let x=Math.floor((lo[0]-.5)/CELL);x<=Math.floor((hi[0]+.5)/CELL);x++)for(let z=Math.floor((lo[2]-.5)/CELL);z<=Math.floor((hi[2]+.5)/CELL);z++){const k=x*65536+z;let list=cells.get(k);if(!list)cells.set(k,list=[]);list.push(w);if(box){let rays=rayCells.get(k);if(!rays)rayCells.set(k,rays=[]);rays.push(box);if(lintel)rays.push(lintel);}}}}
  function nearby(x,z,r,visit){ensureIndex();if(r<=.5){
    const list=cells.get(Math.floor(x/CELL)*65536+Math.floor(z/CELL))||empty;
    for(let i=0;i<list.length;i++)if(visit(list[i]))return true;
    return false;
   }for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((z-r)/CELL);j<=Math.floor((z+r)/CELL);j++){const list=cells.get(i*65536+j);if(list)for(const w of list)if(visit(w))return true;}return false;}
  function blocked(x,z,r=R){if(x<r||z<r||x>MAP.w-r||z>MAP.h-r)return true;return nearby(x,z,r,w=>{if(underside(w)>=1.84)return false;let a=clamp(x,w[0]-w[2]/2,w[0]+w[2]/2),b=clamp(z,w[1]-w[3]/2,w[1]+w[3]/2);return (x-a)**2+(z-b)**2<r*r;});}
  function move(p,dx,dz){if(!blocked(p.x+dx,p.z))p.x+=dx;if(!blocked(p.x,p.z+dz))p.z+=dz;return p;}
  function direction(yaw,pitch=0){return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];}
  function rayBox(o,d,min,max,limit=100){let lo=0,hi=limit;for(let i=0;i<3;i++){if(Math.abs(d[i])<1e-8){if(o[i]<min[i]||o[i]>max[i])return Infinity;continue;}let a=(min[i]-o[i])/d[i],b=(max[i]-o[i])/d[i];if(a>b)[a,b]=[b,a];lo=Math.max(lo,a);hi=Math.min(hi,b);if(lo>hi)return Infinity;}return lo;}
  function wallRay(o,d,limit=100){let best=limit;ensureIndex();
   if(limit<=.25&&Math.abs(d[0])<=1&&Math.abs(d[2])<=1){
    const boxes=shortRays.get(Math.floor(o[0])*65536+Math.floor(o[2]))||empty;
    for(let i=0;i<boxes.length;i++){
     const box=boxes[i];
     if(o[1]-limit>box[1][1]&&Math.abs(d[1])<=1||o[1]+limit<box[0][1]&&Math.abs(d[1])<=1)continue;
     best=Math.min(best,rayBox(o,d,box[0],box[1],best))
    }
   }else{
   // Traverse only crossed cells. Padded boundaries include grazing hits.
   let x=Math.floor(o[0]/CELL),z=Math.floor(o[2]/CELL);
   const sx=Math.sign(d[0]),sz=Math.sign(d[2]);
   const dx=Math.abs(d[0])<1e-8?Infinity:CELL/Math.abs(d[0]);
   const dz=Math.abs(d[2])<1e-8?Infinity:CELL/Math.abs(d[2]);
   let tx=dx===Infinity?Infinity:((x+(sx>0))*CELL-o[0])/d[0];
   let tz=dz===Infinity?Infinity:((z+(sz>0))*CELL-o[2])/d[2];
   for(;;){
    const boxes=rayCells.get(x*65536+z)||empty;
    for(let i=0;i<boxes.length;i++){
     const box=boxes[i];best=Math.min(best,rayBox(o,d,box[0],box[1],best));
    }
    if(tx>=best&&tz>=best)break;
    if((x< -2&&sx<=0)||(z< -2&&sz<=0)||(x*CELL>MAP.w+4&&sx>=0)||(z*CELL>MAP.h+4&&sz>=0))break;
    if(tx<tz){tx+=dx;x+=sx}else{tz+=dz;z+=sz}
   }
   }
   if(d[1]<0&&o[1]>=0){
    const t=-o[1]/d[1];
    if(t<best){
     const x=o[0]+t*d[0],z=o[2]+t*d[2],ground=landAt(x,z);
     const y=ground?0:({harbor:-1.24,garden:-.32,highlands:-7.92,desert:-5,pit:-20})[MAP.name]??-1.6;
     best=Math.min(best,(y-o[1])/d[1]);
    }
   }return best;}
  function siteAt(p){return MAP.sites.find(s=>dist(p,s)<=s.r);}
  function visible(a,b){const o=[a.x,EYE,a.z],dx=b.x-a.x,dz=b.z-a.z,dy=1.35-EYE,l=Math.hypot(dx,dy,dz);return wallRay(o,[dx/l,dy/l,dz/l],l)>=l-.1;}
  // Mirrors the authoritative 40 Hz movement simulation in main.go.
  function overlaps(x,z,r,w){let a=clamp(x,w[0]-w[2]/2,w[0]+w[2]/2),b=clamp(z,w[1]-w[3]/2,w[1]+w[3]/2);return (x-a)**2+(z-b)**2<r*r;}
  function contacts(x,z){
   ensureIndex();
   return shortRays.get(Math.floor(x)*65536+Math.floor(z))||empty;
  }
  function blockedAt(x,z,y){
   if(y<-.001&&landAt(x,z))return true;
   const list=contacts(x,z);
   for(let i=0;i<list.length;i++){
    const w=list[i][2];
    if(w&&y<w[4]-.001&&y+1.84>underside(w)+.001&&overlaps(x,z,R,w))return true;
   }
   return false
  }
  // Only cache whole land cells. Use the exact inclusive check on
  // shorelines and fractional edges. A reset of a door keeps the land grid.
  let zones,ground;
  function landAt(x,z){
   if(!MAP.zones?.length)return true;
   if(zones!==MAP.zones){
    zones=MAP.zones;ground=new Uint8Array(MAP.w*MAP.h);
    for(const [cx,cz,w,d] of zones){
     const left=Math.max(0,Math.ceil(cx-w*.5)),right=Math.min(MAP.w,Math.floor(cx+w*.5));
     for(let row=Math.max(0,Math.ceil(cz-d*.5));row<Math.min(MAP.h,Math.floor(cz+d*.5));row++)
      ground.fill(1,row*MAP.w+left,row*MAP.w+right);
    }
   }
   if(x>=0&&z>=0&&x<MAP.w&&z<MAP.h&&ground[Math.floor(z)*MAP.w+Math.floor(x)])return true;
   for(let i=0;i<zones.length;i++){
    const a=zones[i];
    if(Math.abs(x-a[0])<=a[2]*.5&&Math.abs(z-a[1])<=a[3]*.5)return true;
   }
   return false
  }
  function spread(p,w,rapid=false){
   const s=clamp((Math.hypot(p.vx||0,p.vz||0)-.25)/5.75,0,1);
   const paired=p.dual&&p.weapon!=='twins';
   const base=w.spread+(paired?.048:0)+(w.move+(paired?.035:0))*s*s+(rapid&&(w.auto||paired)?.011:0);
   return p.grounded===false?base+.105:p.crouch?base*.62:base;
  }
  function floorAt(x,z,ceiling){
   let floor=landAt(x,z)?0:-100;
   const list=contacts(x,z);
   for(let i=0;i<list.length;i++){
    const w=list[i][2];
    if(w&&w[4]<=ceiling+.001&&w[4]>floor&&overlaps(x,z,R,w))floor=w[4];
   }
   return floor
  }
  function moveBlocked(x,z,y,grounded){
   if(!blockedAt(x,z,y))return false;
   if(!grounded||MAP.name!=='opera'||y<1.44)return true;
   return blockedAt(x,z,Math.max(y-.305,floorAt(x,z,y)));
  }
  function physics(p,m,locked=false){p.crouch=!!m.crouch;const f=Number(!!m.forward)-Number(!!m.back),s=Number(!!m.right)-Number(!!m.left),l=Math.max(1,Math.hypot(f,s));let wx=(Math.sin(p.yaw)*f+Math.cos(p.yaw)*s)/l,wz=(Math.cos(p.yaw)*f-Math.sin(p.yaw)*s)/l,speed=p.crouch?2.5:m.walk?2.9:p.bot?5:6.4;
   const scale=(MAP.rules?.speedPercent||100)/100*(p.weapon==='knife'?1.30:1),gravity=(MAP.rules?.gravityPercent||100)/100;speed*=scale;if(locked){wx=wz=p.vx=p.vz=0;}
   const dt=.005;for(let step=0;step<5;step++){
    if(p.grounded&&m.jump&&!p.crouch&&!locked){if(Math.hypot(p.vx,p.vz)<.3){p.vx=wx*speed*.82;p.vz=wz*speed*.82;}p.vy=6.8;p.grounded=false;}
    if(p.grounded){let v=Math.hypot(p.vx,p.vz);if(v>0){let k=Math.max(0,v-Math.max(v,2)*6.5*dt)/v;p.vx*=k;p.vz*=k;}}
    if(wx||wz){let wish=p.grounded?speed:3.2*scale,acc=p.grounded?17:16,add=Math.min(wish-p.vx*wx-p.vz*wz,acc*speed*dt);if(add>0){p.vx+=wx*add;p.vz+=wz*add;}}
    if(!p.grounded&&(wx||wz)&&!locked){let v=Math.hypot(p.vx,p.vz);if(v>.001){let dot=(p.vx*wx+p.vz*wz)/v;if(dot>0){let limit=(s!==0?2.6:5.5)*dot*dt,turn=clamp(Math.atan2(wx*p.vz-wz*p.vx,p.vx*wx+p.vz*wz),-limit,limit),c=Math.cos(turn),sn=Math.sin(turn);[p.vx,p.vz]=[p.vx*c+p.vz*sn,p.vz*c-p.vx*sn];}}}
    let v=Math.hypot(p.vx,p.vz);if(v>13.5*scale){p.vx*=13.5*scale/v;p.vz*=13.5*scale/v;}
    let oldY=p.y;if(!p.grounded){p.vy-=17.5*dt*gravity;p.y+=p.vy*dt;}let collisionY=Math.max(oldY,p.y);
    if(!p.grounded&&p.vy>0){
     const list=contacts(p.x,p.z);
     for(let i=0;i<list.length;i++){
     const w=list[i][2];if(!w)continue;
     const bottom=underside(w);if(bottom>0&&oldY+1.84<=bottom+.001&&p.y+1.84>bottom&&overlaps(p.x,p.z,.34,w)){p.y=bottom-1.84;p.vy=0;collisionY=p.y;
     }
     }
    }
    if(p.grounded)collisionY+=.305;
    if(!moveBlocked(p.x+p.vx*dt,p.z,collisionY,p.grounded))p.x+=p.vx*dt;else p.vx=0;if(!moveBlocked(p.x,p.z+p.vz*dt,collisionY,p.grounded))p.z+=p.vz*dt;else p.vz=0;
    if(p.grounded){const floor=floorAt(p.x,p.z,p.y+.305);if(floor<p.y-.305)p.grounded=false;else p.y=floor;}else if(p.vy<=0){let floor=floorAt(p.x,p.z,oldY);if(p.y<=floor){p.y=floor;p.vy=0;p.grounded=true;}}
   }return p;
  }
  if(MAP.mode==='zombies'){
   WEAPONS.twins={...WEAPONS.breach,name:'DUO / 12',mag:4,reserve:40,rate:3.5,spread:.162,move:.083,reload:2.15,range:17,damage:38,head:1.35};
   WEAPONS.breach.spread=.084;
  }
  const api={nearby,underside,spread,physics,blockedAt,MAP,WEAPONS,R,EYE,HEIGHT,clamp,dist,blocked,move,direction,rayBox,wallRay,siteAt,visible};if(typeof module!=='undefined')module.exports=api;else root.Game=api;
})(typeof window!=='undefined'?window:globalThis);
