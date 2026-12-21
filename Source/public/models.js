'use strict';
// LOCKDOWN / Foundry. Original low-poly game props. The profiles use stylized
// drawing coordinates [forward, up]. Only the outer shell is represented.
const Arsenal=(()=>{
 const C=h=>[h>>16,(h>>8)&255,h&255].map(n=>n/255);
 const ink=C(0x0b1016), coal=C(0x171e26), rubber=C(0x202831), gun=C(0x323e4a),
       steel=C(0x475662), satin=C(0x8294a2), edge=C(0xb6c4ca), white=C(0xe3ecdf),
       blue=C(0x405668), night=C(0x202a38), oak=C(0x98512b), walnut=C(0x653221),
       brass=C(0xdba75a), glow=C(0xffc453), orange=C(0xe3682c), red=C(0xe4492e),
       tan=C(0xa68c64), khaki=C(0x817253), olive=C(0x586153), moss=C(0x424d42),
       sea=C(0x66e4d4), cloth=C(0x3a514e);
 const sides=[-1,1],TAU=2*Math.PI;
 const pt=(x,y,z)=>[x*.001,y*.001,z*.001];
 const tri=(a,A,B,D,c)=>{vertex(a,A,c);vertex(a,B,c);vertex(a,D,c)};
 const mix=(a,b,k)=>a+(b-a)*k;
 // Longitudinal silhouette. Each section sets its own width and chamfer,
 // so a change in depth also affects the highlight on its shoulder.
 function loft(a,c,rows,x=0){
  let last;
  for(const [z,b,t,w,r=8] of rows){
   const l=w/2,k=Math.min(l*.94,(t-b)*.48,r);
   const ring=[[-l+k,b],[l-k,b],[l,b+k],[l,t-k],[l-k,t],[-l+k,t],[-l,t-k],[-l,b+k]].map(([u,y])=>pt(x+u,y,z));
   if(last)for(let i=0;i<8;i++){
    const j=(i+1)%8;
    quad(a,last[i],last[j],ring[j],ring[i],tint(c,[.53,.69,.94,1.32,1.12,1.42,1,.72][i]));
   }
   if(!last)for(let i=1;i<7;i++)tri(a,ring[0],ring[i+1],ring[i],tint(c,.83));
   last=ring;
  }
  for(let i=1;i<7;i++)tri(a,last[0],last[i],last[i+1],tint(c,.74));
 }
 function bar(a,c,z0,z1,b,t,w,r=5,x=0){loft(a,c,[[z0,b,t,w,r],[z1,b,t,w,r]],x)}
 // Ear-clipped silhouette for concave side plates, straps and cutaways.
 function faces(points){
  const cross=([x,y],[u,v],[s,t])=>(u-x)*(t-y)-(v-y)*(s-x);
  const order=points.map((_,i)=>i),out=[];
  if(points.reduce((r,[z,y],i)=>{const [s,t]=points[(i+1)%points.length];return r+z*t-s*y},0)<0)order.reverse();
  while(order.length>3){
   let found=false;
   for(let i=0;i<order.length;i++){
    const l=order[(i+order.length-1)%order.length],m=order[i],r=order[(i+1)%order.length];
    const A=points[l],B=points[m],D=points[r];
    if(cross(A,B,D)<=0)continue;
    if(order.some(k=>k!==l&&k!==m&&k!==r&&cross(A,B,points[k])>=0&&cross(B,D,points[k])>=0&&cross(D,A,points[k])>=0))continue;
    out.push([l,m,r]);order.splice(i,1);found=true;break;
   }
   if(!found)throw Error('Non-simple outline '+JSON.stringify(points));
  }
  out.push(order);return out;
 }
 function plate(a,c,w,list,x=0){
  const p=list.map(([z,y])=>pt(x-w/2,y,z)),q=list.map(([z,y])=>pt(x+w/2,y,z));
  for(let i=0;i<p.length;i++){
   const j=(i+1)%p.length;
   quad(a,p[i],p[j],q[j],q[i],tint(c,.68+.48*Math.abs(list[j][0]-list[i][0])/(Math.hypot(list[j][0]-list[i][0],list[j][1]-list[i][1])||1)));
  }
  for(const [i,j,k] of faces(list)){tri(a,p[i],p[j],p[k],c);tri(a,q[k],q[j],q[i],tint(c,.96))}
 }
 function flank(a,c,x,list,depth=3){for(const s of sides)plate(a,c,depth,list,x*s)}
 // Flush graphic inlays. No floating boxes or coplanar faces.
 function stripe(a,c,x,z,y,len,h,lean=0){
  for(const s of sides)quad(a,pt(s*x,y,z),pt(s*x,y,z+len),pt(s*x,y+h,z+len+lean),pt(s*x,y+h,z+lean),c);
 }
 function seam(a,c,x,A,B,w){
  const [z,y]=A,[l,h]=B,m=w*.5/Math.hypot(l-z,h-y),dz=(h-y)*m,dy=(z-l)*m;
  for(const s of sides)quad(a,pt(s*x,y+dy,z+dz),pt(s*x,h+dy,l+dz),pt(s*x,h-dy,l-dz),pt(s*x,y-dy,z-dz),c);
 }
 function pin(a,x,z,y,r=7,c=steel){
  for(const s of sides){
   const point=(i,d,u)=>pt(s*(x+u),y+Math.cos(i*TAU/8)*d,z+Math.sin(i*TAU/8)*d);
   for(let i=0;i<8;i++){
    quad(a,point(i,r,0),point(i+1,r,0),point(i+1,r*.70,1.65),point(i,r*.70,1.65),tint(c,i<2||i>5?1.6:.46));
    tri(a,point(i,r*.70,1.65),point(i+1,r*.70,1.65),pt(s*(x+1.65),y,z),ink);
   }
  }
 }
 function round(a,c,y,z0,z1,r,R=r,n=14,x=0){
  const point=(i,z,d)=>pt(x+Math.cos(i*TAU/n)*d,y+Math.sin(i*TAU/n)*d,z);
  for(let i=0;i<n;i++){
   quad(a,point(i,z0,r),point(i+1,z0,r),point(i+1,z1,R),point(i,z1,R),tint(c,.88+.32*Math.sin((i+.5)*TAU/n)));
   tri(a,pt(x,y,z0),point(i+1,z0,r),point(i,z0,r),tint(c,.88));
   tri(a,pt(x,y,z1),point(i,z1,R),point(i+1,z1,R),tint(c,.68));
  }
 }
 function hoop(a,c,y,z,rad,inset,d=13,n=16){
  const p=(i,t,r)=>pt(Math.cos(i*TAU/n)*r,y+Math.sin(i*TAU/n)*r,z+t*d);
  for(let i=0;i<n;i++){
   for(const s of [0,1])quad(a,p(i,s,rad),p(i+1,s,rad),p(i+1,s,inset),p(i,s,inset),tint(c,s?.77:1.19));
   for(const r of [rad,inset])quad(a,p(i,0,r),p(i+1,0,r),p(i+1,1,r),p(i,1,r),tint(c,r===rad?1:.48));
  }
 }
 function mark(a,x,z,y,c=glow){
  stripe(a,ink,x,z-4,y-3,43,16);
  for(let i=0;i<3;i++)stripe(a,i===0?c:white,x+.48,z+i*11,y,6,10,5);
 }
 function rib(a,z0,z1,y,w=70){
  bar(a,coal,z0,z1,y-8,y+6,w-13,2);
  for(let z=z0;z<z1-11;z+=23)bar(a,gun,z,z+13,y+4,y+13,w,3);
 }
 function notch(a,z,y,l=22,w=63,c=glow){
  bar(a,coal,z,z+l,y-6,y+6,w);
  for(const s of sides){
   bar(a,rubber,z-1,z+l-2,y+3,y+19,15,3,s*(w/2-8));
   bar(a,c,z-2,z,y+10,y+16,6,1,s*(w/2-8));
  }
 }
 function fin(a,z,y,h,c=glow){
  bar(a,coal,z-6,z+19,y-7,y+9,32);
  bar(a,rubber,z,z+12,y+7,y+h,13,2);
  bar(a,c,z-1,z+6,y+h-7,y+h+1,8,1);
 }
 function vents(a,x,z,y,n,step,len,h,lean=0){
  for(let i=0;i<n;i++){
   const k=z+i*step;
   stripe(a,ink,x,k,y,len,h,lean);
   stripe(a,steel,x+.3,k+1,y,len-2,2);
  }
 }
 function cap(a,z,end,r=29,color=gun,y=25){
  round(a,color,y,z,end-5,r);round(a,steel,y,end-5,end,r,r-3);
  round(a,ink,y,end,end+.5,r*.64,r*.64,12);
  round(a,coal,y,z+5,z+11,r+1.5);
 }
 // Shared design motifs at the base of the silhouettes.
 function loop(a,c,z,w,y=0,square=false){
  const low=square?-131:-133;
  const path=[[2,-46],[z,-46],[z-3,low+20],[z-19,low],[3,low],[-3,low+10],[z-24,low+11],[z-14,low+25],[z-12,-56],[2,-56]];
  if(!square){path[2][0]-=6;path[3][0]-=15;path[6][0]-=10;path[7][0]-=5}
  plate(a,c,w,path.map(([u,v])=>[u,v+y]));
  plate(a,satin,10,[[36,-50],[55,-50],[48,-76],[53,-93],[66,-103],[46,-100],[37,-84]].map(([u,v])=>[u,v+y]));
 }
 function palm(a,c=coal,lean=60,length=242){
  plate(a,rubber,78,[[-86,-36],[29,-41],[15,-85],[23-lean,12-length],[31-lean,-length],[-78-lean,-length-4],[-92-lean,10-length],[-70,-86]]);
  flank(a,c,39,[[-65,-70],[8,-72],[3-lean,22-length],[-69-lean,14-length],[-74-lean,33-length]],5);
  for(let i=0;i<6;i++)stripe(a,ink,42,-61-i*lean/8,-98-i*19,57,6,2);
  pin(a,42,-39,-83,6);
 }
 function pad(a,z,b,t,w,c=coal){
  loft(a,c,[[z-14,b+12,t-12,w-8],[z-7,b+1,t,w],[z+9,b,t,w]]);
  for(let i=b+15;i<t-15;i+=19)stripe(a,ink,w*.5+.3,z-5,i,12,5);
 }
 function boxMag(a,c,z,w,length,bend=0,slant=0,thick=77,top=-53){
  const one=(f,side)=>[z+slant*f+bend*f*f+w*side/2,top-length*f+side*f*bend*.12];
  const path=[0,.2,.4,.6,.8,1],pts=path.map(f=>one(f,1)).concat(path.slice().reverse().map(f=>one(f,-1)));
  if(!bend)plate(a,c,thick,[one(0,-1),one(0,1),one(1,1),one(1,-1)]);
  else plate(a,c,thick,pts);
  for(const k of [-.69,-.24,.24,.69])for(let i=0;i<5;i++){
   const A=one(.13+i*.155,k),B=one(.13+(i+1)*.155,k);
   seam(a,ink,thick/2+.4,A,B,w*.087);
   seam(a,tint(c,1.4),thick/2+.6,[A[0]+w*.05,A[1]],[B[0]+w*.05,B[1]],2.4);
  }
  plate(a,coal,thick+9,[one(.94,-1.04),one(.94,1.04),one(1.035,1.04),one(1.035,-1.04)]);
  stripe(a,satin,thick*.5+.7,z-w*.34,top-length*.25,w*.12,4);
 }
 // A separate silhouette for the classic sidearm, shared by both hands
 // and the world view. Drawing units and attachment poses follow Foundry.
 function classic1911(a,mag,bolt){
  const graphite=C(0x383b41),blueSteel=C(0x494c53),polish=C(0x60636a),wood=C(0x583125);
  plate(a,blueSteel,72,[[-104,17],[-94,23],[289,25],[285,-9],[170,-10],[152,-13],[140,-21],[131,-36],[121,-41],[34,-43],[21,-48],[12,-64],[-49,-249],[-167,-249],[-163,-223],[-111,-71],[-105,-46],[-105,-31],[-101,-18],[-101,-5]]);
  // Keep the small lip under the rear silhouette narrower than the grip.
  loft(a,blueSteel,[[-124,6,11,24,2],[-119,2,13,32,4],[-108,-5,14,44,5],[-98,-16,15,55,6],[-92,-18,16,57,7]]);
  plate(mag,coal,61,[[-82,-59],[5,-59],[-56,-253],[-154,-253]]);
  plate(mag,graphite,75,[[-165,-243],[-49,-243],[-44,-248],[-48,-255],[-169,-255],[-171,-249]]);
  flank(a,C(0x321e18),39,[[-90,-30],[-5,-30],[8,-39],[9,-49],[-52,-233],[-149,-233],[-150,-223]],9);
  flank(a,wood,44,[[-87,-36],[-9,-36],[1,-41],[3,-48],[-56,-228],[-143,-228]],3);
  // Intersecting diagonal strokes, clipped to the inset border.
  for(let j=-8;j<=18;j++){
   for(const dir of [-1,1]){
    const start=Math.max(0,-j*10),end=Math.min(76,179-j*10);
    if(end<=start)continue;
    const point=u=>{const h=j*10+u;return [-137+.323*h+(dir>0?u:76-u),-222+h]};
    seam(a,dir>0?C(0x351e19):C(0x74452e),dir>0?45.8:46,point(start),point(end),1.55);
   }
  }
  for(const [z,y] of [[-97,-204],[-45,-60]]){
   flank(a,C(0x70432c),46.1,[[z-17,y],[z,y+20],[z+17,y],[z,y-20]],.7);
   pin(a,47,z,y,8,polish);seam(a,satin,49,[z-4,y-4],[z+4,y+4],2);
  }
  plate(a,blueSteel,35,[[5,-37],[138,-36],[135,-65],[130,-88],[123,-101],[110,-110],[94,-114],[2,-114],[-4,-106],[92,-106],[106,-103],[116,-96],[122,-82],[125,-60],[122,-49],[115,-45],[5,-45]]);
  plate(a,graphite,15,[[29,-42],[52,-42],[45,-58],[44,-69],[49,-84],[58,-94],[44,-90],[33,-79],[29,-64]]);
  plate(a,graphite,22,[[-81,42],[-107,48],[-127,66],[-140,74],[-141,81],[-131,84],[-115,78],[-93,63],[-79,59]]);
  loft(bolt,graphite,[[-93,16,77,58,9],[-85,12,83,72,10],[403,12,83,72,10],[413,18,79,68,10]]);
  round(bolt,graphite,65,-83,405,27,27,18);
  stripe(bolt,polish,36.2,-84,24,485,48);
  stripe(bolt,C(0x89888a),36.4,-82,71,480,1.5);
  stripe(bolt,coal,36.4,-81,22,477,2);
  vents(bolt,36.7,-68,25,15,6,2.7,45,0);
  bar(bolt,coal,89,170,79,92,42,3);
  bar(bolt,polish,92,167,84,93,35,4);
  round(a,graphite,54,365,421,28);round(a,ink,54,421,422,19);
  round(bolt,graphite,16,282,409,21);
  bar(a,blueSteel,154,290,-10,17,60,7);
  flank(a,graphite,38,[[-38,-2],[59,-2],[64,5],[60,11],[-8,11],[-34,8]],5);
  flank(a,graphite,38,[[-100,2],[-88,15],[-50,13],[-44,4],[-76,-6],[-92,-6]],5);
  pin(a,42,58,4,6,polish);pin(a,37,18,-22,8,gun);pin(a,37,-85,-14,4,steel);
  notch(bolt,-68,92,16,48,creamDot);fin(bolt,375,91,12,creamDot);
  for(const mesh of [a,mag,bolt])for(let i=0;i<mesh.length;i+=6)mesh[i]*=.83;
  return 421;
 }
 const creamDot=C(0xf5e4bc);
 function sidearm(a,mag,bolt,id){
  const swift=id==='swift',large=id==='deagle',end=swift?322:large?554:421;
  const body=large?satin:swift?night:steel,finish=swift?rubber:large?steel:gun;
  const w=large?109:swift?89:84,h=large?116:swift?99:105;
  const x=w/2+.6,stop=large?221:end-12;
  // Four individual contours for the workshop and the close camera.
  plate(a,finish,w-4,[[-123,10],[-86,31],[end-10,25],[end-15,-18],[large?279:174,-21],[128,-47],[39,-54],[6,-79],[-31,-235],[-23,-258],[-132,-266],[-147,-251],[-90,-51],[-96,-23],[-131,-7]]);
  const inset=swift?gun:large?coal:oak;
  flank(a,inset,x-2,[[-91,-64],[7,-59],[-38,-235],[-123,-243],[-127,-224]],7);
  for(let j=0;j<11;j++){
   const y=-219+j*13;
   stripe(a,tint(inset,.63),x+2,-114+j*3.3,y,68,4,4);
   if(!swift)stripe(a,tint(inset,1.28),x+2.2,-113+j*3.3,y+4,64,2,-2);
  }
  for(const [z,y] of [[-90,-208],[-55,-90]])pin(a,x+2,z,y,10,swift?rubber:brass);
  loop(a,finish,large?157:134,53,2,swift||large);
  plate(mag,coal,68,[[-75,-79],[-7,-79],[-53,-274],[-123,-275]]);
  plate(mag,swift?gun:coal,w+4,[[-137,-248],[-28,-242],[-19,-260],[-30,-268],[-143,-273]]);
  stripe(mag,steel,x+2,-121,-263,79,3);
  const rear=large?-104:swift?-98:-94;
  loft(bolt,body,[[rear,20,h-8,w-7,14],[rear+9,17,h,w,16],[stop-13,17,h,w,17],[stop,19,h-(swift?9:3),w-4,15]]);
  bar(bolt,coal,rear+8,stop-6,14,24,w+1,3);
  if(large){
   // Broad stepped nose, high spine and satin planes.
   loft(a,edge,[[216,13,112,w,24],[234,14,122,w,26],[end-18,17,110,94,25],[end,23,101,87,24]]);
   bar(a,gun,216,end-8,102,119,36);
   for(let i=0;i<8;i++)bar(a,coal,233+i*31,243+i*31,118,123,39,2);
   bar(a,gun,171,484,-17,20,83,9);
   for(let j=0;j<3;j++)stripe(a,coal,51.4-j*.65,421+j*24,51,13,23,5);
   round(a,ink,58,end,end+1,28);
  }else{
   round(a,coal,58,end-25,end,29);
   round(a,ink,58,end,end+1,20);
   bar(a,finish,157,end-14,-24,20,w-12);
   if(swift){
    for(let j=0;j<4;j++)bar(a,coal,180+j*26,194+j*26,-31,-21,70,2);
    flank(a,gun,41,[[21,-22],[148,-21],[185,1],[32,2]]);
   }else round(a,rubber,10,181,end-19,25);
   vents(bolt,x,stop-81,35,4,14,6,39,swift?-9:5);
  }
  vents(bolt,x,rear+16,34,swift?5:8,swift?16:11,swift?8:5,h-56,swift?-10:14);
  stripe(bolt,tint(body,1.32),x,34,72,stop-51,3);
  mark(bolt,x+.3,55,44,swift?sea:large?red:brass);
  bar(bolt,ink,52,swift?114:136,56,82,4,2,w/2);
  bar(bolt,satin,54,swift?111:133,60,73,5,1,w/2);
  bar(a,rubber,-68,-18,-17,-4,6,2,-w/2);
  const portZ=swift?58:82;
  bar(bolt,ink,portZ,portZ+98,h-5,h+1,46,1);
  bar(bolt,swift?steel:satin,portZ+5,portZ+94,h,h+2,35,1);
  if(!swift){
   plate(a,rubber,29,[[-92,17],[-132,48],[-148,74],[-136,81],[-108,61],[-82,50]]);
   flank(a,steel,15,[[-128,52],[-140,71],[-135,74],[-113,54]]);
  }
  flank(a,coal,x-1,[[-55,-5],[-36,10],[65,10],[62,0],[-22,-8]],6);
  pin(a,x+3,21,1,6);pin(a,x-2,4,-36,9);
  bar(bolt,coal,rear-2,rear,33,h-19,w-24);
  for(let j=0;j<3;j++)bar(bolt,gun,rear-3,rear-1,41+j*12,45+j*12,w-35,1);
  notch(bolt,rear+15,h,35,w-15,swift?sea:white);
  fin(large?a:bolt,end-57,large?121:h,20,swift?sea:glow);
  return end;
 }
 function warden(a,mag,bolt){
  plate(a,steel,83,[[-135,6],[-101,78],[-70,104],[169,104],[198,74],[197,-12],[137,-47],[21,-47],[-24,-111],[-108,-101],[-86,-36]]);
  bar(a,satin,-94,-56,17,37,8,2,-43);
  plate(a,coal,35,[[-113,33],[-159,89],[-141,97],[-89,63]]);
  plate(a,walnut,87,[[-108,-26],[-32,-43],[-22,-88],[-82,-166],[-79,-218],[-59,-252],[-69,-266],[-177,-264],[-194,-248],[-180,-165]]);
  flank(a,oak,44,[[-105,-52],[-41,-72],[-97,-162],[-98,-235],[-170,-237],[-158,-160]],6);
  for(let j=0;j<5;j++)seam(a,walnut,47.5,[-99-j*10,-85-j*16],[-58-j*11,-93-j*17],4);
  pin(a,48,-127,-198,13,brass);loop(a,gun,119,42,-4);
  loft(a,satin,[[150,11,100,83],[194,-11,104,89],[425,-9,104,86],[461,7,93,75]]);
  bar(a,gun,174,454,94,110,46);
  bar(a,steel,195,437,-12,21,48);
  vents(a,45,216,50,5,37,25,18,3);
  stripe(a,edge,45,215,38,196,4);
  round(a,ink,58,459,462,26);
  bar(a,gun,-85,195,90,117,62);
  round(mag,gun,36,-49,153,74,74,18);
  for(let i=0;i<8;i++){
   const t=i*TAU/8;round(mag,coal,36+70*Math.sin(t),-27,119,9,11,8,70*Math.cos(t));
  }
  round(mag,steel,36,-49,-36,76);round(mag,satin,36,132,145,75);
  flank(a,coal,43,[[-112,-5],[-84,56],[-55,70],[-55,-12]]);
  pin(a,46,-85,18,11);pin(a,43,-12,-30,7);
  notch(a,-77,113);fin(a,407,110,24,orange);
  bar(bolt,gun,-64,69,112,118,48,2);
  return 462;
 }
 function openStock(a,z,high,low,c,wire=false){
  const w=wire?45:78;
  if(wire){
   for(const s of sides){
    bar(a,gun,z,-66,high-17,high,16,5,s*36);
    plate(a,c,15,[[z+6,low+27],[z+6,low+7],[-79,high-21],[-79,high-6]],s*32);
   }
  }else{
   round(a,gun,high-26,z+36,-60,26);
   loft(a,c,[[z,high-69,high,w],[z+25,high-77,high+10,w+4],[z+180,high-54,high+10,w+2],[z+201,high-42,high,w]]);
   plate(a,c,60,[[z,low],[z+34,low+6],[z+169,high-43],[z+133,high-42],[z+44,low+43],[z+43,high-30],[z,high-19]]);
   for(let j=0;j<4;j++)stripe(a,ink,42,z+43+j*26,high-45,13,33,11);
   pin(a,41,z+20,high-30);
  }
  pad(a,z-6,low,high+4,w+8);
 }
 function frontRing(a,z,b,y,r){
  plate(a,coal,38,[[z-30,b],[z-10,y-5],[z+9,y-4],[z+21,b]]);
  hoop(a,gun,y,z-9,r,r-7,23,14);
  bar(a,satin,z-5,z+6,y-r,y+1,6,1);
  bar(a,glow,z-6,z+4,y-3,y+3,7,1);
 }
 function arch(a,z,y,w,h,c){
  bar(a,rubber,z-9,z+54,y-7,y+13,w+12);
  for(const s of sides){
   bar(a,c,z,z+38,y+11,y+h-7,10,3,s*(w/2-5));
   rounded(a,pt(s*(w/2-5),y+h-9,z+10),pt(s*(w/2-16),y+h+2,z+10),.007,.007,c,6);
  }
  bar(a,c,z+2,z+33,y+h-3,y+h+6,w-24,3);
  bar(a,orange,z-10,z-8,y+1,y+5,23,1);
 }
 function action(a,bolt,x,y,z,len,c=gun){
  stripe(a,ink,x,z,y,len,24,5);
  stripe(a,tint(c,1.45),x+.35,z+3,y-3,len-4,3,2);
  for(const s of sides){
   bar(bolt,c,z+13,z+len*.65,y+3,y+20,7,3,s*(x+2));
   bar(bolt,steel,z+16,z+40,y+2,y+21,24,3,s*(x+13));
   bar(bolt,rubber,z+15,z+37,y-1,y+24,12,3,s*(x+25));
  }
 }
 function compact(a,mag,bolt){
  openStock(a,-341,35,-115,blue,true);
  palm(a,gun,39,226);loop(a,rubber,143,45,0,true);
  loft(a,blue,[[-108,-36,60,87],[-90,-53,75,109],[198,-60,75,109],[265,-54,75,98],[356,-39,64,96],[373,-30,56,82]]);
  bar(a,coal,-100,356,60,79,81,6);
  flank(a,night,55,[[-82,-33],[37,-32],[133,-14],[184,-15],[179,-45],[5,-55],[-77,-44]]);
  action(a,bolt,55,12,-39,155,steel);
  mark(a,56,131,23,sea);pin(a,56,-72,23);
  vents(a,53,221,3,5,25,13,37,10);
  plate(a,coal,91,[[132,-30],[247,-33],[238,-104],[154,-104]]);
  boxMag(mag,rubber,191,78,273,0,12,62,-77);
  bar(a,coal,272,364,-74,-32,108,10);
  for(let i=0;i<5;i++)bar(a,gun,274+i*18,283+i*18,-80,-60,110);
  rib(a,-16,303,79,66);arch(a,32,92,88,66,night);
  fin(a,323,71,53,sea);
  round(a,rubber,25,358,433,30);
  cap(a,396,548,44,gun);round(a,blue,25,421,432,46);
  for(let i=0;i<3;i++)round(a,coal,25,481+i*14,488+i*14,45);
  return 548;
 }
 function vx(a,mag,bolt){
  bar(a,night,-141,-78,-41,71,104,16);
  for(const s of sides)bar(a,steel,-411,-84,8,34,16,5,43*s);
  plate(a,coal,77,[[-427,62],[-399,55],[-375,12],[-374,-24],[-394,-109],[-421,-124]]);
  pad(a,-431,-122,59,77);
  palm(a,coal,48);loop(a,coal,152,47,-1);
  plate(a,rubber,95,[[-109,29],[302,33],[291,-52],[245,-68],[8,-59],[-73,-81],[-104,-43]]);
  round(a,gun,37,-119,358,52,52,16);
  round(a,coal,38,-123,-101,55);
  round(a,steel,36,321,350,55);
  plate(a,coal,97,[[143,-14],[270,-9],[257,-116],[172,-108]]);
  boxMag(mag,gun,213,87,267,57,-8,65,-78);
  stripe(a,ink,49,-63,-26,165,12);mark(a,50,-27,-20,red);
  pin(a,49,-73,-29);pin(a,49,130,-20);
  action(a,bolt,53,25,69,178);
  round(a,steel,63,304,646,22);
  round(a,gun,25,310,692,28);
  loft(a,rubber,[[311,-49,57,103,22],[351,-68,59,122,23],[541,-42,56,105,18],[585,-32,55,89,16]]);
  for(let i=0;i<9;i++){
   let z=343+i*24;bar(a,coal,z,z+8,-64+i*2.8,53,124-i*2.1,16);
  }
  round(a,coal,25,580,612,40);
  round(a,gun,25,617,632,37);
  cap(a,677,738,35,gun);
  frontRing(a,603,43,121,31);
  bar(a,gun,-82,3,75,105,74);hoop(a,rubber,123,-58,29,15,32,14);
  return 738;
 }
 function woodStock(a,z,y,c){
  loft(a,c,[[z,-159,y,94,18],[z+42,-155,y+6,100,19],[z+179,-110,y+1,84,18],[-189,-61,y-17,67,18],[-100,-57,51,87,17]]);
  pad(a,z-6,-160,y+2,98);
  bar(a,gun,-139,-98,-60,54,91,13);
  for(let i=0;i<3;i++)seam(a,tint(c,.77),49.9,[z+10,-74+22*i],[z+66,-46+18*i],3);
  pin(a,51,z+43,-91,9,brass);
 }
 function rifle(a,mag,bolt){
  woodStock(a,-533,24,oak);palm(a,walnut,51,239);loop(a,gun,147,44);
  loft(a,gun,[[-120,-53,43,91],[-93,-63,54,101],[295,-60,54,101],[365,-47,50,92]]);
  loft(a,night,[[-119,29,54,77],[-64,33,98,97,23],[239,33,96,97,25],[283,39,82,83,16]]);
  bar(a,steel,-115,272,30,40,103,3);
  for(const z of [-34,65,163])bar(a,gun,z,z+12,43,99,99,25);
  action(a,bolt,52,2,7,199,gun);
  flank(a,coal,51,[[128,-23],[146,-15],[259,-15],[286,-25],[271,-37],[140,-38]]);
  stripe(a,gun,53,153,-32,103,11,5);
  mark(a,52,-29,-38,brass);
  for(const z of [-92,-59,105,305])pin(a,51.2,z,-22,7);
  boxMag(mag,gun,219,145,331,125,-24,79,-58);
  bar(a,coal,140,304,-79,-56,96,5);
  round(a,gun,25,283,1052,21);
  round(a,steel,69,285,752,20);
  bar(a,gun,258,361,31,99,99,13);
  notch(a,257,98,29,72,edge);
  bar(a,steel,255,344,93,102,43,2);
  loft(a,oak,[[349,-28,40,95],[375,-45,40,112,14],[521,-44,40,111,15],[624,-26,39,99,15],[648,-27,39,101]]);
  loft(a,oak,[[365,45,83,75,14],[407,43,97,96,20],[565,43,94,92,20],[601,43,82,72,16]]);
  for(const z of [354,599])bar(a,coal,z,z+19,35,93,94,18);
  for(const z of [348,633])bar(a,rubber,z,z+19,-33,45,106,14);
  for(let i=0;i<4;i++)stripe(a,walnut,56.4,393+i*44,15,31,13,4);
  plate(a,gun,51,[[681,87],[737,86],[796,36],[786,14],[748,14],[724,44],[681,48]]);
  round(a,coal,25,760,790,31);
  plate(a,coal,35,[[849,15],[881,109],[909,121],[926,121],[927,15]]);
  round(a,gun,25,875,940,28);
  for(const s of sides)bar(a,gun,886,925,100,145,10,4,s*22);
  fin(a,902,105,36,edge);
  cap(a,997,1097,28,steel);
  return 1097;
 }
 function carbine(a,mag,bolt){
  openStock(a,-478,56,-129,gun);palm(a,night);loop(a,coal,144,47,-4,true);
  bar(a,coal,-172,-100,3,59,75,14);
  plate(a,gun,97,[[-118,46],[302,53],[323,-86],[168,-115],[139,-63],[12,-59],[-36,-71],[-107,-49]]);
  loft(a,steel,[[-125,6,62,80,14],[-91,1,87,109,22],[239,1,87,108,20],[295,3,72,96,23]]);
  flank(a,gun,49,[[153,-18],[300,-19],[310,-85],[171,-106]],7);
  stripe(a,ink,53,179,-83,112,7,8);stripe(a,steel,53.5,182,-71,98,3,3);
  stripe(a,coal,49.5,-105,-15,221,9);
  pin(a,50,-66,-32,10);pin(a,51,126,-34,8);mark(a,53,179,-45,glow);
  action(a,bolt,55,22,-11,173,blue);
  round(a,rubber,25,280,986,23);
  loft(a,gun,[[283,-35,79,104,16],[312,-40,78,108,20],[684,-40,78,108,20],[728,-21,77,97,16]]);
  for(const z of [282,302,686])bar(a,coal,z,z+12,-42,82,113,18);
  vents(a,55,338,22,7,48,35,22,4);vents(a,55,334,-16,7,48,33,13);
  rib(a,-104,262,84);rib(a,295,717,80,60);
  bar(a,rubber,402,624,-52,-28,68,6);
  for(let i=0;i<6;i++)bar(a,coal,418+i*32,430+i*32,-55,-36,79,4);
  arch(a,29,95,97,79,gun);fin(a,673,90,62);
  round(a,gun,25,726,764,31);round(a,steel,25,903,939,26);
  cap(a,932,1042,32,coal);
  vents(a,32,955,15,3,23,11,21,2);
  boxMag(mag,rubber,233,131,232,26,20,78,-85);
  return 1042;
 }
 function breach(a,mag,bolt){
  // A sloping, continuous walnut silhouette with two levels at the front.
  loft(a,oak,[[-586,-195,-42,93,17],[-558,-191,-26,101,22],[-404,-143,6,93,26],[-305,-104,9,81,25],[-238,-90,-19,75,22],[-185,-122,-12,83,19],[-111,-69,37,89,20],[-66,-48,48,92,17]]);
  pad(a,-592,-196,-40,98);
  plate(a,walnut,80,[[-241,-73],[-150,-24],[-57,-46],[-129,-194],[-214,-171]]);
  for(let i=0;i<6;i++)seam(a,walnut,44,[-438+i*8,-65],[-373+i*5,-47],3);
  loop(a,coal,94,45,-13);
  plate(a,coal,45,[[-101,-70],[-80,-70],[-26,-132],[28,-134],[25,-146],[-37,-145]]);
  loft(a,gun,[[-101,-70,35,91,16],[-50,-70,84,104,22],[317,-70,84,106,16],[388,-54,66,99,18]]);
  bar(a,steel,-43,351,68,85,59,7);
  action(a,bolt,54,3,49,199,steel);
  mark(a,54,280,-36,orange);
  pin(a,53,-39,-35,9);pin(a,54,24,-35,9);
  round(a,gun,25,337,1148,33);
  round(a,night,-46,336,918,31);
  round(a,steel,-46,883,926,34);
  round(a,gun,-46,926,936,27);
  for(const z of [378,821])bar(a,rubber,z,z+27,-76,50,77,19);
  loft(a,oak,[[418,-81,0,90,14],[448,-105,8,115,25],[691,-105,8,115,25],[753,-85,5,102,23],[784,-75,4,83,21]]);
  for(let i=0;i<10;i++)bar(a,walnut,454+i*25,463+i*25,-107,10,117,25);
  bar(a,rubber,335,1130,56,65,24,2);
  fin(a,1096,62,19,red);notch(a,-24,84,39,64,red);
  cap(a,1114,1165,34);
  // A red accent normally hidden by the side wall, used by the refill gesture.
  round(mag,red,-50,155,272,19);round(mag,brass,-50,143,164,20);
  round(mag,ink,-50,142,143,10);
  return 1165;
 }
 function glass(a,y,z,r,blueGlass){
  const lens=blueGlass?[C(0x0e2331),C(0x18485d),C(0x308199),C(0x78c7cd)]:[C(0x29172c),C(0x573750),C(0xcc7555),C(0xffbe92)];
  for(const s of [1,.72]){
   const at=(i,d)=>pt(Math.cos(i*TAU/24)*r*s,y+Math.sin(i*TAU/24)*r*s,z-d);
   for(let i=0;i<24;i++){
    const c=lens[s===1?(i>=4&&i<11?2:i<12?1:0):i>=6&&i<10?1:0];
    tri(a,pt(0,y-r*.22,z-(s===1?.1:.9)),at(i,s===1?.1:.9),at(i+1,s===1?.1:.9),c);
   }
  }
  tri(a,pt(-.7*r,y+.43*r,z-2),pt(-.32*r,y+.75*r,z-2),pt(.38*r,y+.60*r,z-2),lens[3]);
 }
 function scope(a,y,z,end,r,large){
  const mid=(end+z)/2,bell=large?93:65;
  for(const k of [z+123,end-173]){
   bar(a,coal,k-24,k+23,94,y-8,85);
   bar(a,gun,k-30,k+29,100,117,107);
   pin(a,54,k,108,7);
   round(a,gun,y,k-21,k+16,r*.82);
  }
  round(a,coal,y,z+12,end-30,r*.62,r*.62,20);
  round(a,rubber,y,z,z+73,r,r,24);
  round(a,gun,y,z+71,z+103,r,r*.62,20);
  for(let i=0;i<4;i++)round(a,i===0?steel:coal,y,z+i*15,z+i*15+8,r+3,r+3,20);
  round(a,large?brass:orange,y,z+62,z+67,r+1);
  hoop(a,ink,y,z-9,r+1,r*.81,11,24);glass(a,y,z-2,r*.82,large);
  round(a,gun,y,end-147,end-73,r*.63,bell,20);
  round(a,night,y,end-73,end,bell,bell,20);
  for(let i=0;i<3;i++)round(a,gun,y,end-68+i*12,end-63+i*12,bell+2,bell+2,20);
  round(a,large?brass:satin,y,end-24,end-18,bell+1,bell+1,20);
  round(a,ink,y,end,end+1,bell-9);
  bar(a,gun,mid-39,mid+39,y-38,y+44,88,12);
  for(const s of sides)rounded(a,pt(s*38,y,mid),pt(s*68,y,mid),.032,.033,rubber,12);
  rounded(a,pt(0,y+25,mid),pt(0,y+67,mid),.033,.036,coal,14);
  rounded(a,pt(0,y+59,mid),pt(0,y+69,mid),.037,.037,gun,14);
  for(let j=0;j<7;j++)stripe(a,white,44.5,mid-28+j*9,y+23,3,j===3?16:9);
 }
 function sable(a,mag,bolt){
  openStock(a,-545,44,-125,olive);palm(a,moss,54,240);loop(a,rubber,140,43);
  bar(a,moss,-492,-278,33,72,97,13);
  loft(a,olive,[[-154,-36,49,83],[-94,-53,83,99,17],[334,-64,83,101,17],[397,-48,64,98,19],[775,-27,62,96,15],[866,-1,56,83,18]]);
  bar(a,gun,-119,354,18,80,104,14);
  plate(a,moss,92,[[111,-36],[301,-27],[312,-89],[161,-98]]);
  action(a,bolt,53,32,-7,195);
  mark(a,51,186,-34,orange);pin(a,51,-33,-20,9);
  boxMag(mag,coal,222,146,144,6,8,77,-74);
  round(a,gun,25,352,1253,19);
  bar(a,coal,348,390,-53,79,111,18);
  for(let j=0;j<3;j++){
   const z=425+116*j;
   flank(a,moss,50,[[z,-22],[z+85,-16],[z+102,53],[z+12,54]]);
   vents(a,52.5,z+15,12,2,38,27,25,6);
  }
  bar(a,gun,399,779,44,66,64,6);rib(a,-106,354,81,70);
  scope(a,177,-42,401,55,false);
  round(a,steel,25,852,919,26);
  round(a,gun,25,1031,1054,29);
  cap(a,1040,1315,42,night);
  for(let z=1060;z<1120;z+=16)round(a,gun,25,z,z+6,43);
  return 1315;
 }
 function lance(a,mag,bolt){
  palm(a,rubber,52,249);loop(a,gun,145,47,-4);
  loft(a,tan,[[-586,-155,33,93,13],[-524,-145,54,110,17],[-375,-105,65,105,18],[-242,-42,57,91,16],[-123,-52,44,94,15],[-67,-65,80,99,18],[291,-68,79,110,19],[362,-42,43,118,15],[752,-31,41,117,16],[878,-16,37,89,17]]);
  pad(a,-592,-159,45,106);
  loft(a,night,[[-536,34,61,81],[-502,47,96,102,16],[-282,50,91,99,15],[-247,44,63,84]]);
  flank(a,khaki,56,[[-527,-123],[-538,25],[-302,35],[-320,-53],[-393,-81]]);
  for(const z of [-489,-383])pin(a,58,z,-23,14);
  round(a,gun,52,-153,390,42);
  bar(a,night,10,355,48,88,111,16);rib(a,-108,403,86);
  bar(a,khaki,156,315,-92,-32,103);
  boxMag(mag,gun,234,135,104,0,0,82,-79);
  round(a,gun,25,377,1458,24);round(a,night,25,831,914,34);
  for(let j=0;j<7;j++)flank(a,khaki,58.5,[[422+j*44,-22],[445+j*44,-22],[456+j*44,31],[433+j*44,31]]);
  vents(a,60.5,429,-11,7,44,10,31,7);
  pin(a,57,292,-15,10);mark(a,56,200,-27,brass);
  bar(a,night,714,796,-49,24,125,11);
  for(const s of sides){
   rounded(a,pt(61*s,-26,746),pt(63*s,-52,1029),.013,.011,coal,8);
   rounded(a,pt(64*s,-52,1006),pt(64*s,-53,1033),.019,.019,rubber,10);
  }
  scope(a,199,-112,508,70,true);
  round(bolt,steel,52,-209,-84,35);
  rounded(bolt,pt(-11,50,-175),pt(-115,2,-143),.012,.015,satin,9);
  rounded(bolt,pt(-98,6,-150),pt(-140,-10,-137),.026,.032,rubber,12);
  cap(a,1370,1505,42,gun);
  vents(a,42,1389,14,3,31,18,24);
  return 1505;
 }
 function atlas(a,mag,bolt){
  loft(a,moss,[[-506,-158,61,106,16],[-456,-152,67,104,15],[-332,-98,73,97,15],[-248,-59,60,78,14],[-115,-54,54,89,17]]);
  pad(a,-514,-160,61,112);
  bar(a,coal,-436,-222,50,79,106,13);bar(a,rubber,-181,-105,-65,65,112,14);
  palm(a,coal,47,262);loop(a,coal,138,52,-8,true);
  loft(a,olive,[[-144,-52,62,108],[-91,-70,88,146,18],[403,-65,86,147,17],[475,-35,62,123,18]]);
  bar(a,gun,-96,423,35,95,155,12);
  bar(a,moss,-83,378,81,121,127,18);rib(a,-58,338,117,76);
  bar(a,steel,75,152,-2,88,164,10);
  action(a,bolt,74,-2,153,220);
  for(const z of [-63,19,108,386])pin(a,78,z,56,10);
  arch(a,-12,129,111,76,olive);mark(a,74,-46,-33);
  // Box silhouette with reinforced corners and a contrasting pull tab.
  loft(mag,moss,[[137,-338,-58,159],[158,-355,-48,184,14],[377,-355,-48,184,14],[396,-338,-58,159]]);
  for(const z of [167,331])bar(mag,olive,z,z+32,-357,-65,191,11);
  for(const y of [-352,-114])bar(mag,coal,140,394,y,y+23,192,8);
  stripe(mag,ink,93,218,-267,95,112);stripe(mag,olive,94,226,-258,79,96);
  mark(mag,95,246,-191,glow);
  stripe(mag,brass,95,225,-268,79,19);
  for(let i=0;i<4;i++)stripe(mag,khaki,95,237,-242+i*9,56,4);
  round(a,steel,25,369,1153,30);round(a,gun,-41,461,877,23);
  loft(a,gun,[[440,-68,66,124,16],[528,-79,77,142,18],[764,-63,77,140,20],[813,-36,61,110,21]]);
  bar(a,coal,443,789,62,81,69);
  vents(a,72,527,6,6,39,23,46,6);
  for(let j=0;j<5;j++)bar(a,night,562+j*42,575+j*42,-78,-19,146,13);
  bar(a,rubber,830,881,-65,73,86,13);
  frontRing(a,855,62,144,34);
  round(a,gun,25,893,945,42);
  cap(a,1080,1214,42,coal);
  round(a,steel,25,1143,1204,43);
  vents(a,44,1146,15,3,18,9,19);
  return 1214;
 }
 function thumper(a,mag,bolt){
  openStock(a,-432,44,-138,gun);
  bar(a,orange,-422,-394,-108,52,96,9);
  palm(a,rubber,40,258);loop(a,steel,150,54,-12,true);
  loft(a,gun,[[-135,-58,58,95],[-89,-70,118,149,26],[115,-68,127,165,29],[219,-57,112,167,25]]);
  action(a,bolt,85,44,-51,172,steel);mark(a,83,-15,-36,glow);
  for(const z of [-56,65])pin(a,82,z,5,13);
  round(a,night,25,151,836,95,95,20);
  round(a,gun,25,157,206,111,111,20);
  round(a,orange,25,212,253,99,99,20);
  round(a,steel,25,249,258,99);round(a,gun,25,651,776,98,98,20);
  for(const z of [655,689,723,757])round(a,coal,25,z,z+12,102,102,20);
  round(a,orange,25,782,803,101);round(a,rubber,25,811,848,107,107,20);round(a,ink,25,848,849,87,87,20);
  bar(a,gun,157,668,95,130,56);rib(a,-10,293,133);
  arch(a,32,148,108,96,gun);fin(a,606,129,77,orange);
  flank(a,gun,94,[[300,66],[619,66],[653,36],[642,-7],[295,-7]]);
  for(let j=0;j<5;j++)stripe(a,j<3?orange:steel,96,324+j*47,6,24,46,23);
  bar(a,coal,392,635,-119,-41,143,20);
  for(let j=0;j<7;j++)bar(a,rubber,415+j*29,427+j*29,-128,-57,149,18);
  bar(mag,gun,152,355,-152,-37,144,21);
  bar(mag,orange,149,359,-153,-116,146,9);
  bar(mag,coal,144,363,-170,-146,152,12);mark(mag,73,239,-107,white);
  return 849;
 }
 function knife(a){
  // A ridged silhouette with a polished colour break along the curved edge.
  const rows=[
   [77,53,-5,-64,13],[145,58,-4,-68,13],[199,58,-5,-78,12],
   [321,53,-5,-77,11],[382,45,0,-63,10],[461,28,4,-33,6],[542,17,17,17,0]
  ];
  const ring=([z,t,m,b,x],s)=>[
   pt(0,t,z),pt(s*x*.64,t-(t-m)*.27,z),pt(s*x,m,z),
   pt(s*x*.26,b+(m-b)*.20,z),pt(0,b,z)];
  for(const side of sides)for(let i=1;i<rows.length;i++){
   const A=ring(rows[i-1],side),B=ring(rows[i],side);
   for(let k=0;k<4;k++){
    const c=[[.67,.74,.79],[.24,.32,.41],[.44,.54,.64],[.93,.98,1]][k];
    const tone=i===1?[satin,gun,steel,edge][k]:tint(c,[1,.94,1.02,1.07,1.14,1.12][i-1]);
    if(i===rows.length-1)tri(a,A[k],A[k+1],B[k],tone);else quad(a,A[k],A[k+1],B[k+1],B[k],tone);
   }
  }
  for(const s of sides){
   quad(a,pt(s*11,19,173),pt(s*10,18,326),pt(s*10,11,353),pt(s*12,8,189),night);
   tri(a,pt(s*12,8,189),pt(s*10,11,353),pt(s*11,5,207),satin);
  }
  mark(a,13.3,97,3,orange);
  for(let j=0;j<6;j++)bar(a,rubber,89+j*10,94+j*10,48,59,13,2);
  loft(a,steel,[[-253,-45,38,57],[-202,-47,47,63],[39,-46,43,62],[92,-54,53,51]]);
  loft(a,night,[[-239,-51,52,72,18],[-216,-49,56,81,18],[-161,-41,49,77,17],[-104,-52,49,82,19],[0,-42,48,81,15],[60,-56,49,76,16]]);
  for(let j=0;j<7;j++){
   const z=-199+j*31;
   flank(a,coal,40,[[z,-28],[z+15,-27],[z+37,28],[z+21,30]],4);
   seam(a,gun,42.3,[z+15,-25],[z+36,25],3);
  }
  bar(a,orange,-231,-215,-53,54,83,18);
  bar(a,rubber,-256,-233,-54,53,84,13);
  for(const z of [-184,-88,12])pin(a,43,z,-2,11,satin);
  bar(a,orange,31,48,-54,50,80,13);
  plate(a,rubber,94,[[41,-51],[12,-89],[26,-115],[53,-112],[83,-55],[83,48],[65,79],[37,78],[42,41]]);
  pin(a,47,60,-33,8);return 542;
 }
 function twins(a,mag,bolt){
  // DUO / 12. Swept walnut and warm inlays like the Warden, with the
  // Breach's fluted fore-end. The front group uses the existing paired pose.
  const blued=C(0x283341),silver=C(0x657380),honey=C(0xb8713e),umber=C(0x47241b);
  // Curved, cut-down wood silhouette. Keep the glove contact area broad.
  plate(a,walnut,73,[[-136,9],[-89,29],[-43,28],[-4,-37],[8,-49],[-1,-83],[-32,-108],[-61,-153],[-77,-195],[-92,-207],[-181,-173],[-179,-154],[-138,-109],[-115,-73],[-111,-42],[-120,-16]]);
  loft(a,oak,[[-145,1,16,73,6],[-124,-19,31,76,9],[-81,-37,40,76,11],[-46,-32,42,76,11]]);
  flank(a,oak,36,[[-118,-1],[-87,11],[-50,-15],[-15,-51],[-25,-80],[-54,-110],[-89,-188],[-166,-161],[-116,-101],[-96,-57],[-104,-15]],5);
  flank(a,umber,39,[[-87,-37],[-35,-59],[-65,-111],[-92,-172],[-145,-154],[-104,-101]],2);
  for(let i=0;i<7;i++)seam(a,walnut,40.4,[-84-7*i,-55-14*i],[-48-7*i,-69-14*i],5);
  pin(a,40,-74,-70,6,brass);pin(a,40,-107,-145,6,brass);
  plate(a,coal,78,[[-183,-171],[-91,-205],[-77,-194],[-81,-209],[-94,-216],[-184,-182]]);
  seam(a,brass,39.4,[-179,-174],[-93,-206],2);
  // Open, swept guard and a clean negative space beneath the body.
  plate(a,blued,22,[[-31,-43],[90,-43],[89,-72],[81,-100],[61,-116],[24,-120],[-13,-112],[-33,-99],[-26,-91],[-8,-103],[24,-109],[57,-105],[71,-94],[78,-68],[77,-53],[-31,-53]]);
  plate(a,silver,12,[[22,-47],[39,-47],[30,-64],[30,-78],[42,-90],[29,-87],[20,-77],[19,-64]]);
  // Scalloped side plates, dark rim and small brass keyline.
  loft(a,blued,[[-106,-21,27,78,14],[-81,-36,43,89,15],[-52,-48,54,99,17],[28,-51,59,111,16],[69,-49,60,114,15],[88,-40,26,106,11]]);
  const cover=[[-77,15],[-53,33],[4,37],[30,49],[61,45],[78,18],[81,-27],[65,-42],[-1,-43],[-19,-30],[-48,-29],[-74,-15]];
  flank(a,gun,45,cover,7);
  flank(a,steel,52.8,[[-65,12],[-48,25],[-7,28],[15,18],[28,-4],[14,-30],[-4,-35],[-21,-23],[-46,-21],[-64,-12]],5);
  seam(a,silver,55.6,[-59,12],[-45,21],2);
  seam(a,silver,55.6,[-45,21],[-9,24],2);
  pin(a,55.5,-48,0,6);mark(a,55.6,-32,-6,brass);
  flank(a,silver,56,[[12,25],[31,45],[61,42],[77,17],[78,-25],[63,-39],[21,-39],[32,-7],[26,11]],4);
  seam(a,brass,58.3,[22,-34],[63,-34],3);
  pin(a,58,53,-18,13,brass);
  stripe(a,steel,60,46,-21,13,3,2);
  // A tapered ridge and thumb-shaped ornament read from the rear as well.
  loft(a,steel,[[-123,24,30,27,2],[-82,32,48,40,5],[-36,42,60,47,7],[27,47,63,43,6],[58,49,62,34,6]]);
  loft(a,coal,[[-111,33,40,22,3],[-89,41,53,31,4],[-44,51,63,26,4],[22,56,67,28,5]]);
  loft(a,silver,[[-95,49,57,25,3],[-73,53,63,31,4],[-39,56,67,15,3],[3,59,71,18,3],[17,60,71,29,4],[28,59,68,17,2]]);
  for(let i=0;i<4;i++)bar(a,i===0?brass:gun,-91+i*6,-88+i*6,53,59+i*1.65,20,1);
  // Two distinct crowns run over the top instead of a single flat block.
  for(const s of sides){
   const x=s*30;
   round(a,gun,43,-10,12,17,27,12,x);
   round(a,steel,43,12,62,27,29,16,x);
   round(a,blued,43,62,67,29,29,16,x);
   round(a,brass,43,67,70,26,26,16,x);
   round(a,coal,43,70,71,14,14,12,x);
   round(bolt,blued,43,71,135,29,28,16,x);
   round(bolt,steel,43,77,81,29.5,29.5,16,x);
   round(bolt,gun,43,135,380,28,25,16,x);
   round(bolt,blued,43,365,380,26,26,16,x);
   round(bolt,silver,43,380,385,26,25,16,x);
   round(bolt,ink,43,385,388,21,21,16,x);
  }
  bar(bolt,coal,72,385,45,67,15,3);
  bar(bolt,steel,81,381,66,69,10,1);
  bar(bolt,brass,357,368,69,77,8,2);
  // Sloping wood tips and inset flutes, kept on the moving mesh.
  loft(bolt,walnut,[[85,-32,0,86,10],[110,-48,21,98,15],[219,-37,21,98,14],[266,-17,15,75,11],[279,6,15,49,4]]);
  loft(bolt,oak,[[95,-37,12,91,13],[116,-46,23,102,13],[213,-36,23,102,13],[246,-23,20,93,12],[266,-9,16,67,9]]);
  for(let i=0;i<6;i++){
   const z=118+i*15;
   seam(bolt,walnut,51.4,[z,-28+i*1.4],[z+12,8],7);
   seam(bolt,honey,51.6,[z+4,-28+i*1.4],[z+16,8],2);
  }
  return 388;
 }
 const designs={twins,pistol:classic1911,legacy:sidearm,swift:sidearm,deagle:sidearm,warden,compact,smg:vx,rifle,carbine,breach,marksman:sable,sniper:lance,heavy:atlas,launcher:thumper,knife};
 const short=id=>['twins','swift','pistol','legacy','deagle','warden'].includes(id);
 const supports={
  compact:[-66,-68,310],smg:[-65,-49,452],rifle:[-66,-45,523],carbine:[-65,-49,540],
  breach:[-67,-84,573],marksman:[-61,-49,556],sniper:[-67,-40,609],heavy:[-78,-68,637],
  launcher:[-86,-107,518],knife:[-563,-149,121]
 };
 function gripPoints(id){
  return {right:id==='knife'?pt(35,-24,-93):id==='breach'?pt(34,-125,-146):pt(42,-127,id==='warden'?-103:-64),
          left:pt(...(supports[id]||[-59,-151,-27]))};
 }
 // Rounded, tapered segments for the visual glove and sleeve meshes.
 function rounded(a,A,B,r0,r1,col,n=10){let d=B.map((v,i)=>v-A[i]),l=Math.hypot(...d);if(l<1e-6)return;d=d.map(v=>v/l);let u=[d[2],0,-d[0]],m=Math.hypot(...u);u=m>.001?u.map(v=>v/m):[1,0,0];let v=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];let ring=(P,r,i)=>P.map((x,k)=>x+r*(Math.cos(i/n*Math.PI*2)*u[k]+Math.sin(i/n*Math.PI*2)*v[k]));for(let i=0;i<n;i++){let c=tint(col,.74+.34*(Math.sin(i/n*Math.PI*2)+1)/2);quad(a,ring(A,r0,i),ring(A,r0,i+1),ring(B,r1,i+1),ring(B,r1,i),c);for(let q of [[A,ring(A,r0,i+1),ring(A,r0,i)],[B,ring(B,r1,i),ring(B,r1,i+1)]])for(let pt of q)vertex(a,pt,c);}}
 const elbowL=[-.29,-.46,-.48], elbowR=[.26,-.46,-.39];
 const wrist=(p,s)=>[p[0]+s*.056,p[1]-.051,p[2]-.123];
 const lerp3=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));
 function gloves(id,only=0,part='all',paired=false){
  const a=[],g=gripPoints(id);
  for(const s of sides){
   if(only&&only!==s)continue;
   const p=paired?pairGrip(id,s):s>0?g.right:g.left,elbow=s>0?elbowR:elbowL,w=wrist(p,s);
   const off=(x,y,z)=>[p[0]+s*x*.001,p[1]+y*.001,p[2]+z*.001];
   if(part!=='hand'){
    const arm=t=>lerp3(elbow,w,t);
    rounded(a,elbow,arm(.61),.112,.082,cloth,12);
    rounded(a,arm(.58),arm(.81),.089,.075,tint(cloth,1.12),12);
    rounded(a,arm(.78),arm(.96),.078,.066,cloth,12);
    rounded(a,arm(.92),w,.073,.061,coal,12);
   }
   if(part==='arm')continue;
   rounded(a,w,off(2,-2,5),.059,.069,rubber,12);
   rounded(a,lerp3(w,p,.07),lerp3(w,p,.36),.073,.069,ink,12);
   rounded(a,lerp3(w,p,.27),lerp3(w,p,.33),.071,.071,gun,12);
   rounded(a,off(24,-35,-16),off(23,31,-3),.042,.049,coal,10);
   const cradle=s<0&&!short(id)&&id!=='knife';
   if(cradle){
    for(let i=0;i<4;i++){
     const z=-47+i*32;
     rounded(a,off(12,6,z),off(-4,-35,z+5),.019,.018,rubber,8);
     rounded(a,off(-4,-35,z+5),off(-87,-45,z+12),.018,.015,gun,8);
    }
    rounded(a,off(22,0,-36),off(13,62,-14),.029,.024,rubber,10);
    rounded(a,off(13,62,-14),off(-2,74,62),.024,.018,gun,10);
    }else if(id==='knife'&&s<0){
    // Loose, half-open hand, with a distinct silhouette for each finger.
    for(let i=0;i<4;i++){
     const y=-45+i*29,l=[41,65,78,71][i];
     rounded(a,off(8,y,-23),off(3,y+11,l),.019,.016,rubber,8);
     rounded(a,off(3,y+11,l),off(-27,y+18,l+29),.016,.014,gun,8);
     rounded(a,off(-27,y+18,l+29),off(-56,y+15,l+26),.014,.011,rubber,7);
    }
    rounded(a,off(-2,21,-53),off(-49,44,-32),.025,.022,rubber);
    rounded(a,off(-49,44,-32),off(-79,62,19),.023,.017,gun);
   }else if(id==='knife'&&s>0){
    for(let i=0;i<4;i++){
     const z=-46+i*35;
     rounded(a,off(20,0,z),off(-12,-36,z+4),.022,.021,rubber,8);
     rounded(a,off(-12,-36,z+4),off(-82,-18,z+3),.020,.018,gun,8);
     rounded(a,off(-82,-18,z+3),off(-86,47,z+8),.020,.017,gun,8);
    }
    rounded(a,off(24,19,-45),off(-21,71,-9),.027,.021,rubber);
    rounded(a,off(-21,71,-9),off(-65,76,56),.023,.018,gun);
   }else{
    for(let i=0;i<4;i++){
     const y=-54+i*32;
     const long=i===3&&(s===1||paired);
     if((s>0||paired)&&!long){
      const advance=short(id)?69:62;
      rounded(a,off(21,y,-23),off(-6,y+3,advance),.021,.021,rubber,9);
      rounded(a,off(-6,y+3,advance),off(-80,y+9,advance+6),.021,.020,gun,9);
      rounded(a,off(-80,y+9,advance+6),off(-99,y+11,6),.020,.017,rubber,9);
      continue;
     }
     rounded(a,off(24,y,-22),off(14,y+6,long?89:57),.019,.018,rubber,8);
     rounded(a,off(14,y+6,long?89:57),off(long?-9:-58,y+13,long?119:60),.018,.015,gun,8);
    }
    if(s>0||paired){
     rounded(a,off(13,-16,-80),off(-47,4,-92),.052,.047,rubber,11);
     rounded(a,off(-47,4,-92),off(-94,33,-46),.043,.032,rubber,10);
     rounded(a,off(-94,33,-46),off(-101,58,36),.032,.023,gun,9);
    }else{
     rounded(a,off(28,13,-52),off(23,62,-6),.027,.024,rubber);
     rounded(a,off(23,62,-6),off(18,83,57),.023,.019,gun,9);
    }
   }
   for(let i=0;i<3;i++)rounded(a,off(59,-24+i*22,-47),off(58,-20+i*22,7),.011,.012,gun,7);
  }
  return a;
 }
 function build(id){
  const a=[],mag=[],bolt=[];
  const muzzle=designs[id](a,mag,bolt,id)*.001;
  return {a,mag,bolt,muzzle,hands:gloves(id)};
 }
 const cache=Object.create(null);
 function get(id){return cache[id]??=build(id)}
 function muzzleY(id){return short(id) ? .058 : .025}
 function muzzleZ(id){return get(id).muzzle+.0025}
 function viewPoint(id,anim,x,y,z){return (anim.dual?pairPose(pairMotion(id,anim.hand||1,anim)):viewPose(id,anim))(x,y,z)}
 function viewMuzzle(id,anim){return viewPoint(id,anim,0,muzzleY(id),muzzleZ(id))}
 // One transform for the visible third-person model, hands and effects.
 function worldPose(p,id=p.weapon,side=1){
 if(p.dual)return pairWorld(p,id,side);
 const yaw=p.yaw||0,pitch=p.pitch||0,stance=p.stance??Number(!!p.crouch),scale=(id==='pistol'||id==='legacy')?.65:.59;
 const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
 const x=.19,y=1.34*(1-.35*stance),z=(id==='pistol'||id==='legacy')?.37:.30;
 return (X,Y,Z)=>{X*=scale;Y*=scale;Z*=scale;const yy=Y*cp+Z*sp,zz=Z*cp-Y*sp;return [p.x+(x+X)*cy+(z+zz)*sy,p.y+y+yy,p.z-(x+X)*sy+(z+zz)*cy];};
 }
 function worldMuzzle(p,id=p.weapon,side=1){return worldPose(p,id,side)(0,muzzleY(id),muzzleZ(id));}
 function worldHeld(out,p){const id=p.weapon,model=get(id),xf=worldPose(p,id);for(const part of [model.a,model.bolt,model.mag])for(let i=0;i<part.length;i+=6)out.push(...xf(part[i],part[i+1],part[i+2]),part[i+3],part[i+4],part[i+5]);return xf;}
 function muzzleFlash(out,xf,id,intensity=1){const z=muzzleZ(id),y=muzzleY(id),size=({launcher:1.55,breach:1.65,sniper:1.35,marksman:1.15,heavy:1.2,swift:.72,compact:.76,legacy:.82,pistol:.82,deagle:1.25,warden:1.1}[id]||1),r=.085*intensity*size;for(let i=0;i<8;i++){let q=i*Math.PI/4;for(const p of [[0,y,z+.21*intensity*size],[Math.cos(q)*r,y+Math.sin(q)*r,z],[Math.cos(q+.30)*r*.36,y+Math.sin(q+.30)*r*.36,z+.035]])vertex(out,xf(...p),i%2?[1,.58,.12]:[1,.92,.55]);}}
 const gpuCache={};
 function splitSleeve(mesh,count){
  return {armRight:{...mesh,count},handsRight:{...mesh,first:count,count:mesh.count-count}};
 }
 function gpu(id){
  if(gpuCache[id])return gpuCache[id];
  const m=get(id),arm=gloves(id,1,'arm'),right=staticMesh(arm.concat(gloves(id,1,'hand')));
  // The world and first-person passes share one copy of the same geometry.
  const world=staticMesh(m.a.concat(m.bolt,m.mag)),piece=(first,data)=>({...world,first:first/6,count:data.length/6});
  return gpuCache[id]={
   a:piece(0,m.a),bolt:piece(m.a.length,m.bolt),mag:piece(m.a.length+m.bolt.length,m.mag),
   ...splitSleeve(right,arm.length/6),handsLeft:staticMesh(gloves(id,-1,'hand')),
   armLeft:staticMesh(gloves(id,-1,'arm')),world
  };
 }
 // One optional cosmetic mesh set per weapon. World skins use a separate bounded cache.
 const cosmeticGPU={};
 function viewGPU(id,own,remote){
  const base=gpu(id);if((!own&&!remote)||typeof Identity==='undefined')return base;
  const p=Identity.current(),skin=own?Identity.skin(p,id):remote.skin||"stock",glove=own?p.glove:remote.glove||"stock",key=skin+':'+glove;
  if(skin==='stock'&&glove==='stock'){const old=cosmeticGPU[id];if(old){for(const mesh of old.owned)gl.deleteBuffer(mesh.buffer);delete cosmeticGPU[id];}return base;}
  if(cosmeticGPU[id]?.key===key)return cosmeticGPU[id].model;
  const old=cosmeticGPU[id];if(old)for(const mesh of old.owned)gl.deleteBuffer(mesh.buffer);
  const stock=get(id),model={...base},owned=[];
  const add=(name,data,style,kind)=>{const mesh=staticMesh(Identity.paint(data,style,kind));model[name]=mesh;owned.push(mesh);};
  if(skin!=='stock'){for(const name of ['a','bolt','mag'])add(name,stock[name],skin,'weapon');}
  if(glove!=='stock'){add('handsRight',gloves(id,1),glove,'glove');Object.assign(model,splitSleeve(model.handsRight,base.armRight.count));add('handsLeft',gloves(id,-1,'hand'),glove,'glove');add('armLeft',gloves(id,-1,'arm'),glove,'glove');}
  cosmeticGPU[id]={key,model,owned};return model;
 }
 const remoteMeshes=new Map(),distantMeshes=new Map();
 function drawWorldMesh(id,xf,skin){
  if(typeof SceneMesh!=='undefined'&&SceneMesh.distant(...xf(0,0,0),9)){
   const key=id+'/'+(skin||'stock');
   let mesh=distantMeshes.get(key);
   if(!mesh){
    const m=get(id),data=SceneMesh.simplify(m.a.concat(m.bolt,m.mag));
    mesh=staticMesh(skin&&skin!=='stock'?Identity.paint(data,skin):data);
    if(distantMeshes.size>=40){
     const oldest=distantMeshes.keys().next().value;
     gl.deleteBuffer(distantMeshes.get(oldest).buffer);distantMeshes.delete(oldest)
    }
   }else distantMeshes.delete(key);
   distantMeshes.set(key,mesh);return drawMesh(mesh,xf)
  }
  if(!skin||skin==='stock')return drawMesh(gpu(id).world,xf);
  const key=id+'/'+skin;
  let mesh=remoteMeshes.get(key);
  if(!mesh){
   const m=get(id);
   mesh=staticMesh(Identity.paint(m.a.concat(m.bolt,m.mag),skin));
   if(remoteMeshes.size>=16){
    const oldest=remoteMeshes.keys().next().value;
    gl.deleteBuffer(remoteMeshes.get(oldest).buffer);remoteMeshes.delete(oldest);
   }
  }else remoteMeshes.delete(key);
  remoteMeshes.set(key,mesh);drawMesh(mesh,xf);
 }
 // Progress is sampled from the authoritative server deadline. No timers:
 // a cancel, switch or instant-reload round has no trailing animation.
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 const ramp=(t,a,b)=>smooth((t-a)/(b-a));
 const pulse=(t,a,b,c)=>ramp(t,a,b)*(1-ramp(t,b,c));
 // Screen direction, presentation roll, contact frames, artwork pivot and arc.
 // Different poses share the same sample clock as the audio.
 const tracks={
  twins:{yaw:-.35,roll:-.27,at:.25,hit:.74,p:[0,-32,60],arc:[0,-152,31],spin:.13},
  swift:   {yaw:-.54,roll:-.49,at:.19,hit:.64,p:[0,-219,-71],arc:[-71,-308,20],spin:.18},
  pistol:  {yaw:-.65,roll:-.62,at:.21,hit:.68,p:[0,-222,-74],arc:[-83,-314,29],spin:.24},
  legacy:  {yaw:-.65,roll:-.62,at:.21,hit:.68,p:[0,-222,-74],arc:[-83,-314,29],spin:.24},
  deagle:  {yaw:-.67,roll:-.53,at:.23,hit:.71,p:[0,-229,-76],arc:[-75,-334,32],spin:.21},
  warden:  {yaw:-.73,roll:-.39,at:.21,hit:.72,p:[0,36,52],arc:[-137,-22,-9],spin:.05},
  compact: {yaw:-.51,roll:-.48,at:.19,hit:.65,p:[0,-270,199],arc:[-99,-293,35],spin:-.23},
  smg:     {yaw:-.63,roll:-.43,at:.22,hit:.67,p:[0,-264,232],arc:[-107,-308,44],spin:-.37},
  rifle:   {yaw:-.65,roll:-.59,at:.23,hit:.71,p:[0,-280,252],arc:[-105,-275,96],spin:-.66},
  carbine: {yaw:-.62,roll:-.46,at:.20,hit:.68,p:[0,-241,254],arc:[-102,-278,32],spin:-.22},
  breach:  {yaw:-.67,roll:-.89,at:.19,hit:.72,p:[0,-50,190],arc:[-76,-207,-40],spin:.34},
  marksman:{yaw:-.68,roll:-.42,at:.23,hit:.69,p:[0,-164,225],arc:[-95,-260,34],spin:-.26},
  sniper:  {yaw:-.59,roll:-.44,at:.25,hit:.66,p:[0,-147,234],arc:[-84,-254,22],spin:-.14},
  heavy:   {yaw:-.72,roll:-.57,at:.25,hit:.75,p:[0,-240,264],arc:[-153,-277,61],spin:-.19},
  launcher:{yaw:-.55,roll:-.79,at:.24,hit:.72,p:[0,-142,248],arc:[-134,-294,35],spin:.38}
 };
 const quiet={mag:[0,0,0],hand:[0,0,0],bolt:0,pivot:[0,0,0],turn:0,twist:0,wrist:0};
 function reloadPose(id,r){
  const k=tracks[id];
  if(!k||r<=0||r>=1)return quiet;
  const {at,hit}=k,span=hit-at,t=(r-at)/span;
  const enter=ramp(r,.012,at),release=ramp(r,hit+.023,.967);
  const grab=enter*(1-release),wind=Math.sin(Math.PI*grab);
  const pivot=k.p.map(n=>n/1000),rest=gripPoints(id).left;
  const drift=pulse(t,.02,.45,1),beat=pulse(r,hit-.04,hit+.017,hit+.087);
  let turn=k.spin*drift,twist=-.21*drift;
  let mag=k.arc.map(n=>n*.001*drift);
  let contact=short(id)?[-.054,-.048,.013]:[-.057,-.017,.012];
  // Incoming and outgoing arcs separate in screen space instead of retracing.
  const sweep=pulse(t,.36,.68,.98);
  mag[0]-=.081*sweep;
  mag[1]+=.011*beat-.035*pulse(t,.56,.76,.97);
  mag[2]+=.045*sweep;
  // The reset happens below frame on the longer travel paths.
  if(!['breach','warden','launcher'].includes(id)){
   const dip=pulse(t,.21,.47,.71);
   mag[1]-=dip*(id==='heavy'?.31:short(id)?.19:.254);
   mag[0]-=dip*.025;
  }
  if(id==='rifle'){turn-=.16*pulse(t,.55,.81,1);mag[2]+=.044*pulse(t,0,.19,.4)}
  if(id==='heavy'){contact=[-.102,-.022,.002];mag[1]-=.047*pulse(t,.30,.63,.93)}
  if(id==='launcher'){contact=[-.084,-.025,0];twist+=.53*drift}
  if(id==='warden'){
   const out=ramp(r,.12,.32)*(1-ramp(r,.64,.75));
   mag=k.arc.map(n=>n*.001*out);
   twist=TAU*ramp(r,.27,.65);turn=0;
   contact=[-.058,-.047,.014];
  }
  if(id==='breach'){
   // Repeating hand accents stay cosmetic; all game rules remain server-owned.
   const wave=pulse(r,.13,.45,.76);
   mag=[-.036*wave,-.187*wave,-.054*wave];turn=.45*wave;twist=0;
   contact=[-.04,-.058,.014];
  }
  const hand=pivot.map((v,i)=>(v+contact[i]-rest[i])*grab+mag[i]);
  hand[0]-=.074*wind;hand[1]-=.073*wind;
  if(id==='breach')hand[2]-=.078*grab;
  const finish=pulse(r,hit+.026,hit+.107,.956);
  if(id==='sniper'||id==='smg'||id==='rifle'){
   const accent=pulse(r,hit+.006,hit+.115,.965);
   const dest=id==='sniper'?[-.176,-.023,-.162]:[-.127,-.017,.045];
   for(let i=0;i<3;i++)hand[i]=mix(hand[i],dest[i]-rest[i],accent);
  }
  if(id==='warden'){hand[1]-=.139*pulse(r,.29,.45,.62)}
  if(id==='breach')hand[2]-=.11*finish;
  const bolt=finish*(id==='sniper'?.096:short(id)?.056:.049);
  return {mag,hand,bolt,pivot,turn,twist,wrist:turn*.63+wind*.36-.11*grab};
 }
 function reloadCues(id,paired=false){
  if(paired)return [.0,.38].flatMap(start=>[[start+.088,'reload',.17],[start+.28,'tick',.17],[start+.446,id==='twins'?'lockHeavy':'lock',.28]]).sort((a,b)=>a[0]-b[0]);

  const k=tracks[id];if(!k)return [];
  const low=id==='heavy'||id==='launcher'||id==='sniper';
  const beats=[[k.at,'reload',.20],[k.hit,low?'lockHeavy':'lock',.32],[k.hit+.11,'tick',.17]];
  if(id==='breach')return [[.15,'reload',.15],[.58,'tick',.26],[.83,'lock',.13]];
  if(id==='warden')beats.splice(1,0,[.47,'tick',.15]);
  return beats;
 }
 function viewPose(id,anim){
  const {kick=0,bob=0,sway=0,hold:r=anim.reload||0,switching=0,ads=0,inspect=0,landing=0,recoilRoll=0,recoilPitch=0,slash=0}=anim;
  const close=short(id),blade=id==='knife',long=id==='sniper'||id==='marksman',k=tracks[id];
  const show=k?ramp(r,.025,k.at+.045)*(1-ramp(r,k.hit+.06,.995)):0;
  const pre=k?pulse(r,0,.059,.148):0,crisp=k?pulse(r,k.hit-.035,k.hit+.009,k.hit+.074):0;
  const ease=k?pulse(r,k.hit+.08,.882,1):0,lag=k?pulse(r,k.at,.43,k.hit):0;
  const look=(r>0?0:Math.sin(Math.PI*inspect)**2)*(1-switching);
  const swing=blade?pulse(slash,.075,.38,.96):0;
  const drawBack=blade?pulse(slash,0,.14,.37):0;
  let yaw=(blade?-.65:close?-.174:-.137)*(1-ads);
  let angle=(blade?-.22:close?-.046:-.024)+switching*.47-kick*.045-recoilPitch+landing*.10;
  let roll=(blade?-.14:-.026)+sway*.11+recoilRoll;
  let x=(blade?.315:close?.255:.285)*(1-ads)+bob*.009+sway*.023;
  let y=(blade?-.274:close?-.238:long?-.321:-.294)+bob*.009-landing*.055-switching*.225+ads*.06;
  let z=(blade?.642:close?.688:.632)-kick*.065;
  if(k){
   yaw+=k.yaw*show+.075*pre+.061*ease-.057*lag;
   angle+=.106*pre-(close?.22:.045)*show+.059*lag-.071*crisp+.062*ease;
   roll+=k.roll*show+.058*pre-.06*lag+.079*crisp+.09*ease;
   y+=(close?.165:long?.094:.124)*show-.028*pre+.016*crisp-.024*ease;
   z+=(close?.065:long?.17:.123)*show-.049*lag+.016*crisp;
   x+=(close?-.041:.039)*show-.045*lag+.018*crisp;
  }
  // Inspect presents the broad face to the player, then lets the wrist settle.
  yaw-=(blade?.63:close?.99:.93)*look+1.07*swing-.31*drawBack;
  roll+=(blade?.48:.27)*look-.59*swing;
  angle-=(blade?.11:.12)*look-.15*swing;
  x+=(blade?-.065:close?-.12:-.047)*look-.251*swing+.076*drawBack;
  y+=(blade?.155:close?.132:.082)*look+.11*swing;
  z+=(blade?.095:close?.06:.27)*look+.1*swing;
  const c=Math.cos(angle),s=Math.sin(angle),cr=Math.cos(roll),sr=Math.sin(roll),cy=Math.cos(yaw),sy=Math.sin(yaw);
  return (X,Y,Z)=>{
   // Roll about the local axis before pitch and yaw. A wide roll never
   // steers the tip into the opposite corner of the viewport.
   const u=X*cr-Y*sr,v=X*sr+Y*cr,w=v*s+Z*c;
   return [x+u*cy+w*sy,y+v*c-Z*s,z+w*cy-u*sy];
  };
 }
 function around(xf,p,shift,tilt,spin=0){
  const c=Math.cos(tilt),s=Math.sin(tilt),cs=Math.cos(spin),sn=Math.sin(spin);
  return (x,y,z)=>{
   const X=x-p[0],Y=y-p[1],Z=z-p[2],h=Y*c-Z*s;
   return xf(p[0]+shift[0]+X*cs-h*sn,p[1]+shift[1]+X*sn+h*cs,p[2]+shift[2]+Y*s+Z*c);
  };
 }
 // Orient a tapered sleeve between its animated cuff and the lower edge
 // of the screen. Changing its length never squashes the wrist cross section.
 function basis(d){
  const len=Math.hypot(...d)||1,n=d.map(x=>x/len),f=Math.hypot(n[0],n[2]);
  const u=f>.0001?[n[2]/f,0,-n[0]/f]:[1,0,0];
  const v=[n[1]*u[2],n[2]*u[0]-n[0]*u[2],-n[1]*u[0]];
  return {u,v,n,len};
 }
 function sleevePose(xf,id,shift,twist=0,side=-1,anchor=null,grip=null){
  const g=gripPoints(id),p=grip||(side<0?g.left:g.right),w=wrist(p,side),e=side<0?elbowL:elbowR;
  const origin=anchor||xf(...e),dest=around(xf,p,shift,twist)(...w);
  const src=basis(w.map((x,i)=>x-e[i])),dst=basis(dest.map((x,i)=>x-origin[i]));
  return (x,y,z)=>{
   x-=e[0];y-=e[1];z-=e[2];
   const dot=u=>x*u[0]+y*u[1]+z*u[2];
   const a=dot(src.u),b=dot(src.v),t=dot(src.n)*dst.len/src.len;
   return origin.map((q,i)=>q+a*dst.u[i]+b*dst.v[i]+t*dst.n[i]);
  };
 }
 const lowerRight=[.58,-.79,.22],lowerLeft=[-.49,-.74,.23];
 // Each arm has a separate wrist space. The model axes always form a
 // right-handed basis, including the left-hand copy of the artwork.
 function pairGrip(id,side){
  const [x,y,z]=gripPoints(id).right;
  return [side*x,y,z]
 }
 function pairMotion(id,side,a){
  const left=side<0,heavy=id==='twins',alt=id==='warden';
  const r=ramp(a.reload||0,left?0:.38,left?.62:1);
  const raise=ramp(r,0,.28)*(1-ramp(r,.62,1)),dip=pulse(r,.24,.52,.84);
  const seat=pulse(r,.62,.72,.86),open=ramp(r,.13,.35)*(1-ramp(r,.64,.78));
  const look=pulse(a.inspect||0,left?0:.32,left?.33:.68,left?.68:1);
  const draw=ramp(a.switching||0,left?.02:0,left?.78:1);
  const age=a.shots?.[side]??99,force=heavy?1.42:alt?1.2:id==='swift'?.68:.94;
  const lift=force*(Math.exp(-age*16)-.12*pulse(age,.07,.13,.24));
  const spring=force*Math.exp(-age*23);
  const wave=(a.bob||0)*side,sway=a.sway||0;
  const x=side*((left?.285:.269)+(heavy?.022:0)-.074*raise-.089*look+.038*dip+.024*draw)+.018*sway+.008*wave;
  const y=(left?-.253:-.233)+.012*wave-.055*(a.landing||0)-.32*draw+.113*raise-.163*dip+.024*seat+.124*look+.029*lift;
  const z=(left?.683:.712)-.103*spring-.06*draw+.043*raise-.043*dip+.054*look;
  const yaw=-side*((left?.146:.136)+.34*raise+.59*look-.067*draw)+.013*sway;
  const pitch=-.047-.186*lift-.19*raise+.24*dip+.084*seat-.08*look+.65*draw+.011*wave;
  const roll=side*((left?.065:.035)+.063*lift+(.52+(alt?.19:0))*raise-.26*dip-.41*look-.18*draw)+.085*sway;
  return {x,y,z,yaw,pitch,roll,open,seat,spring,raise,dip,r}
 }
 function rigid(x,y,z,yaw,pitch,roll){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  return (X,Y,Z)=>{
   const u=X*cr-Y*sr,v=X*sr+Y*cr,w=v*sp+Z*cp;
   return [x+u*cy+w*sy,y+v*cp-Z*sp,z+w*cy-u*sy]
  }
 }
 function pairPose(m){return rigid(m.x,m.y,m.z,m.yaw,m.pitch,m.roll)}
 function pairWorld(p,id,side){
  const m=pairMotion(id,side,{reload:p.pairPhase,shots:p.pairShots});
  const body=rigid(p.x,p.y+1.34*(1-.35*(p.stance||0)),p.z,p.yaw||0,0,0);
  const hand=rigid(side*(.213-.049*m.raise),.032*m.spring-.103*m.dip+(side<0?-.019:0),.483-.094*m.spring-.13*m.raise,
   m.yaw*.29,-(p.pitch||0)+m.pitch+.045,m.roll);
  return (x,y,z)=>body(...hand(x*.61,y*.61,z*.61))
 }
 const pairHands=new Map();
 function leftGripGPU(id,anim){
  const glove=typeof Identity==='undefined'?'stock':anim.identityOwn?Identity.current().glove:anim.remote?.glove||'stock';
  const key=id+'/'+glove;
  if(!pairHands.has(key)){
   const data=gloves(id,-1,'all',true),split=gloves(id,-1,'arm',true).length/6;
   const mesh=staticMesh(glove==='stock'?data:Identity.paint(data,glove,'glove'));
   pairHands.set(key,{arm:{...mesh,count:split},hand:{...mesh,first:split,count:mesh.count-split}})
  }
  return pairHands.get(key)
 }
 function drawPair(id,anim,model){
  const left=leftGripGPU(id,anim);
  for(const side of sides){
   const m=pairMotion(id,side,anim),xf=pairPose(m),pivot=pairGrip(id,side);
   const elbow=[side*(.55+.055*m.dip),-.67-.06*m.dip,.19+.035*m.raise];
   drawMesh(model.a,xf);
   if(id==='twins'){
    drawMesh(model.bolt,around(xf,[0,-.021,.083],[0,0,0],.59*m.open));
   }else{
    drawMesh(model.bolt,xf,0,0,-.042*m.spring-.03*m.seat);
    const travel=id==='warden'?[-.124*m.open,0,-.018*m.open]:[0,-.37*m.open,-.079*m.open];
    drawMesh(model.mag,around(xf,id==='warden'?[0,.036,.052]:pivot,travel,.12*m.open,id==='warden'?m.open*2.6:0))
   }
   drawMesh(side<0?left.hand:model.handsRight,xf);
   drawMesh(side<0?left.arm:model.armRight,sleevePose(xf,id,quiet.hand,0,side,elbow,pivot));
   if(anim.shots?.[side]<.07){
    resetModel();const a=[];muzzleFlash(a,xf,id,1.16-anim.shots[side]*6);
    gl.uniform1f(loc.uSurface,1);uploadDynamic(a);drawArray(buffer,a.length/6);gl.uniform1f(loc.uSurface,2)
   }
  }
  resetModel()
 }
 function draw(id,dt,t,anim){
  const model=viewGPU(id,anim.identityOwn,anim.remote),{kick=0,flash=0,reload=0}=anim;
  gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform3f(loc.uEye,0,0,0);gl.uniform3f(loc.uRight,1,0,0);gl.uniform3f(loc.uUp,0,1,0);gl.uniform3f(loc.uForward,0,0,1);
  gl.uniform1f(loc.uAspect,canvas.width/canvas.height);gl.uniform1f(loc.uView,1);gl.uniform1f(loc.uSurface,2);
  if(anim.dual){drawPair(id,anim,model);gl.uniform1f(loc.uView,0);return}
  const xf=viewPose(id,anim);
  const move=reloadPose(id,reload);
  drawMesh(model.a,xf);
  drawMesh(model.bolt,xf,0,0,-kick*(short(id)?.062:.027)-move.bolt);
  drawMesh(model.mag,move===quiet?xf:around(xf,move.pivot,move.mag,move.turn,move.twist));
  drawMesh(model.handsRight,xf);
  drawMesh(model.armRight,sleevePose(xf,id,quiet.hand,0,1,lowerRight));
  const left=gripPoints(id).left;
  const hand=move===quiet?xf:around(xf,left,move.hand,move.wrist);
  // The free hand stays in screen space when the knife is turned over.
  const free=id==='knife'?viewPose('pistol',{bob:anim.bob,sway:anim.sway,switching:anim.switching}):null;
  drawMesh(model.handsLeft,free||hand);
  drawMesh(model.armLeft,sleevePose(free||xf,id,move.hand,move.wrist,-1,lowerLeft));resetModel();
  if(flash>0&&id!=='knife'){const a=[];muzzleFlash(a,xf,id,Math.min(1.4,.75+flash*7));gl.uniform1f(loc.uSurface,1);uploadDynamic(a);drawArray(buffer,a.length/6);}
  gl.uniform1f(loc.uView,0);
 }
 function dropPose(d){const scale=.50,angle=d.id*1.71,c=Math.cos(angle),s=Math.sin(angle);return (x,y,z)=>[d.x+scale*(-y*c+z*s),d.y+.115+scale*x,d.z+scale*(y*s+z*c)];}
 function worldDrop(out,d){const m=get(d.weapon),xf=dropPose(d);for(const part of [m.a,m.bolt,m.mag])for(let i=0;i<part.length;i+=6)out.push(...xf(part[i],part[i+1],part[i+2]),part[i+3],part[i+4],part[i+5]);}
 // The old painter's sort split long surfaces in front of their trim.
 // A small orthographic depth buffer keeps the same intersections as WebGL
 // without creating a separate graphics context on each shop card.
 function portrait(id,canvas,profile,angle){
  const p={weapon:id,x:0,y:0,z:0,yaw:0,pitch:-.27,stance:0,team:profile.team,alive:true,grounded:true,hat:profile.hat,suit:profile.suit,glove:profile.glove};
  const data=[],xf=worldPose(p),g=gripPoints(id);
  Characters.draw(data,p,0,{right:xf(...g.right),left:xf(...g.left)},true,false);
  const m=get(id),gun=Identity.paint(m.a.concat(m.bolt,m.mag),profile.skin);
  for(let i=0;i<gun.length;i+=6)data.push(...xf(gun[i],gun[i+1],gun[i+2]),gun[i+3],gun[i+4],gun[i+5]);
  rasterPreview(canvas,data,angle,true);
 }
 function preview(id,canvas,skin='stock'){
  const model=get(id),raw=model.a.concat(model.bolt,model.mag);
  const data=skin!=='stock'&&typeof Identity!=='undefined'?Identity.paint(raw,skin):raw;
  rasterPreview(canvas,data,id==='knife'?.11:id==='twins'?-.49:.196,false,id==='twins'?.385:.155);
 }
 function rasterPreview(canvas,data,yaw,portraitMode,pitch=.155){
  const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  const raster=!!(ctx.createImageData&&ctx.putImageData);
  const ss=raster?2:1,width=W*ss,height=H*ss;
  const xyz=new Float32Array(data.length/2);
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  for(let i=0;i<data.length;i+=6){
   const x=data[i],y=data[i+1],z=data[i+2],side=-x*cy-z*sy;
   const u=z*cy-x*sy,v=-y*cp+side*sp-(portraitMode?0:u*.041);
   xyz[i/2]=u;xyz[i/2+1]=v;xyz[i/2+2]=side*cp+y*sp;
   x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v);
  }
  const scale=Math.min((width-20*ss)/(x1-x0),(height-16*ss)/(y1-y0));
  const ox=(width-(x1+x0)*scale)*.5,oy=(height-(y1+y0)*scale)*.5;
  const depth=raster?new Float32Array(width*height).fill(-Infinity):null;
  const colors=raster?new Uint32Array(width*height):null;
  ctx.clearRect(0,0,W,H);
  for(let i=0;i<xyz.length;i+=9){
   const ax=xyz[i]*scale+ox,ay=xyz[i+1]*scale+oy,az=xyz[i+2];
   const bx=xyz[i+3]*scale+ox,by=xyz[i+4]*scale+oy,bz=xyz[i+5];
   const cx=xyz[i+6]*scale+ox,cyy=xyz[i+7]*scale+oy,cz=xyz[i+8];
   const dx=bx-ax,dy=by-ay,dz=bz-az,ux=cx-ax,uy=cyy-ay,uz=cz-az;
   const area=dx*uy-dy*ux;
   if(Math.abs(area)<1e-6)continue;
   const slope=(dz*ux-uz*dx)*scale/area;
   const l=1.12+.22*slope/Math.hypot(1,slope);
   const color=j=>Math.min(255,Math.max(0,Math.round(255*l*(data[i*2+j]+data[i*2+j+6]+data[i*2+j+12])/3+10)));
   const R=color(3),G=color(4),B=color(5);
   if(!raster){
    ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineTo(cx,cyy);ctx.closePath();
    ctx.fillStyle='rgb('+[R,G,B].join(',')+')';ctx.fill();continue;
   }
   const color24=(1<<24)|(R<<16)|(G<<8)|B;
   const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxX=Math.min(width-1,Math.ceil(Math.max(ax,bx,cx)));
   const minY=Math.max(0,Math.floor(Math.min(ay,by,cyy))),maxY=Math.min(height-1,Math.ceil(Math.max(ay,by,cyy)));
   for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
    const u=((x+.5-ax)*uy-(y+.5-ay)*ux)/area,v=((y+.5-ay)*dx-(x+.5-ax)*dy)/area;
    if(u<0||v<0||u+v>1)continue;
    const d=az+dz*u+uz*v,p=y*width+x;
    if(d>depth[p]){depth[p]=d;colors[p]=color24}
   }
  }
  if(!raster)return;
  const frame=ctx.createImageData(W,H),out=frame.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   let n=0,r=0,g=0,b=0;
   const start=(y*width+x)*ss;
   for(let j=0;j<ss;j++)for(let k=0;k<ss;k++){
    const rgb=colors[start+j*width+k];if(!rgb)continue;
    n++;r+=rgb>>16&255;g+=rgb>>8&255;b+=rgb&255;
   }
   if(n){const i=(y*W+x)*4;out[i]=r/n;out[i+1]=g/n;out[i+2]=b/n;out[i+3]=255*n/(ss*ss)}
  }
  ctx.putImageData(frame,0,0);
 }
 function prewarm(){for(const id of Object.keys(WEAPONS))gpu(id)}
 return {pairMotion,pairPose,pairGrip,prewarm,draw,build,reloadPose,reloadCues,sleevePose,preview,portrait,gripPoints,rounded,worldDrop,worldHeld,worldPose,worldMuzzle,viewMuzzle,viewPoint,muzzleFlash,dropPose,drawWorldMesh};
})();
