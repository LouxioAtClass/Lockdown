'use strict';
// Client-only character rigs. Gameplay hitboxes and movement remain server-authoritative.
const Characters=(()=>{
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,k)=>a+(b-a)*k;
 const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,k)=>a.map(v=>v*k), len=a=>Math.hypot(...a), norm=a=>mul(a,1/(len(a)||1)), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const links=[['hip','chest'],['chest','neck'],['neck','head'],['hip','hl'],['hip','hr'],['hl','hr'],['chest','sl'],['chest','sr'],['sl','sr'],['hl','kl'],['hr','kr'],['kl','fl'],['kr','fr'],['sl','el'],['sr','er'],['el','wl'],['er','wr'],['neck','sl'],['neck','sr']];
 const palettes={T:{shirt:[.43,.31,.20],pants:[.27,.29,.24],vest:[.48,.41,.29],helmet:[.24,.23,.20],accent:[.93,.60,.29]},CT:{shirt:[.20,.30,.39],pants:[.16,.23,.30],vest:[.18,.25,.31],helmet:[.13,.19,.24],accent:[.30,.68,.88]}};
 const boot=[.075,.085,.09], glove=[.10,.12,.13], skin=[.53,.39,.28], lens=[.13,.22,.27];
 // Cached unit ellipsoid triangle lists, no per-frame trigonometric tessellation.
 const templates={};
 function template(n){if(templates[n])return templates[n];
 const key=n,far=n==='far';if(far)n=4;
 const a=[],rings=far?[[-1,0],[-.53,.93],[.53,.93],[1,0]]:[[-1,0],[-.72,.72],[0,1],[.72,.72],[1,0]];const p=(r,i)=>[Math.cos(i*2*Math.PI/n)*rings[r][1],rings[r][0],Math.sin(i*2*Math.PI/n)*rings[r][1]];
 for(let r=0;r<rings.length-1;r++)for(let i=0;i<n;i++){let A=p(r,i),B=p(r,i+1),C=p(r+1,i+1),D=p(r+1,i);const shade=.82+.18*(Math.cos((i+.5)*2*Math.PI/n)+1)/2;for(const q of r===0?[A,C,D]:r===rings.length-2?[A,B,C]:[A,B,C,A,C,D])a.push(q[0],q[1],q[2],shade);}return templates[key]=a;}
 // Construct the segment's orthonormal basis in registers. The previous
 // vector helpers allocated eight short arrays for every limb and detail.
 function shape(a,A,B,rx,rz,color,n=6,extension=0){
  const dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2],l=Math.hypot(dx,dy,dz);
  if(l<.001)return;
  const inv=1/l,y0=dx*inv,y1=dy*inv,y2=dz*inv,flip=Math.abs(y2)>.95;
  const u0=flip?-y2:y1,u1=flip?0:-y0,u2=flip?y0:0,r=1/Math.hypot(u0,u1,u2);
  const x0=u0*r,x1=u1*r,x2=u2*r,z0=x1*y2-x2*y1,z1=x2*y0-x0*y2,z2=x0*y1-x1*y0;
  const m0=(A[0]+B[0])*.5,m1=(A[1]+B[1])*.5,m2=(A[2]+B[2])*.5;
  const sy=l*.5+extension;
  // The progressive fallback still bakes triangles for old WebGL drivers,
  // previews and frozen bodies. Only moving actors use GPU transforms.
  if(a.far)n="far";
  if(a.instances&&sy<3.99&&rx<3.99&&rz<3.99){
   SceneBatches.put(a.instances[n],m0,m1,m2,x0*rx,y0*sy,z0*rz,x1*rx,y1*sy,z1*rz,x2*rx,y2*sy,z2*rz,color);
   return
  }
  const src=template(n);
  // One bounds check per segment when streaming into the dynamic VBO.
  // Static meshes use an ordinary array until they are frozen on the GPU.
  if(a.reserve){
   let j=a.length;
   const out=a.reserve(src.length*1.5);
   for(let i=0;i<src.length;i+=4){
    const u=src[i]*rx,v=src[i+1]*sy,w=src[i+2]*rz,k=src[i+3];
    out[j++]=m0+x0*u+y0*v+z0*w;out[j++]=m1+x1*u+y1*v+z1*w;out[j++]=m2+x2*u+y2*v+z2*w;
    out[j++]=color[0]*k;out[j++]=color[1]*k;out[j++]=color[2]*k;
   }
   return
  }
  for(let i=0;i<src.length;i+=4){
   const u=src[i]*rx,v=src[i+1]*sy,w=src[i+2]*rz,k=src[i+3];
   a.push(m0+x0*u+y0*v+z0*w,m1+x1*u+y1*v+z1*w,m2+x2*u+y2*v+z2*w,color[0]*k,color[1]*k,color[2]*k);
  }
 }
 function pose(p,t,grips){const yaw=p.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw),st=clamp(p.stance||0,0,1),vx=p.animVX??p.vx??0,vz=p.animVZ??p.vz??0,forward=vx*s+vz*c,side=vx*c-vz*s,speed=Math.hypot(vx,vz),moving=clamp(speed/5,0,1),ground=p.grounded!==false,phase=p.gait||0,bob=ground?Math.cos(phase*2)*.043*moving:0,lean=clamp(side*.012,-.11,.11),flean=clamp(forward*.009,-.09,.09),hipY=.87-.41*st+bob,torso=.43-.13*st;
 const at=(x,y,z)=>[p.x+x*c+z*s,p.y+y,p.z-x*s+z*c],q={};q.hip=at(0,hipY,0);q.chest=at(lean,hipY+torso,flean+.045*st);q.neck=at(lean*1.1,hipY+torso+.18-.04*st,flean+.06*st);q.head=at(lean*1.1,hipY+torso+.36-.08*st,flean+.07*st+Math.sin(p.pitch||0)*.035);
 for(const [label,sg] of [['l',-1],['r',1]]){const wave=Math.sin(phase+(sg===1?Math.PI:0)),lift=Math.max(0,Math.cos(phase+(sg===1?Math.PI:0)))*moving*.15;
 const stride=ground?wave*moving*(.26-.10*st):sg*.08,dir=speed>.05?forward/speed:1,lat=speed>.05?side/speed:0;
 q['h'+label]=at(sg*.13,hipY-.04,0);q['k'+label]=at(sg*.15+stride*lat*.45,ground?mix(.46,.32,st)+lift*.5:.39+.08*sg, .09+.17*st+stride*dir*.45);q['f'+label]=at(sg*.16+stride*lat,ground?.095+lift:.18+.06*sg,stride*dir-.05*st-(ground?0:.12));
 q['s'+label]=at(sg*.255+lean,hipY+torso+.04,flean+.04);q['w'+label]=sg===1?grips.right:grips.left;const shoulder=q['s'+label],hand=q['w'+label];const middle=mul(add(shoulder,hand),.5);q['e'+label]=add(middle,[sg*c*.10,-.15, -sg*s*.10]);}
 if(p.infected){q.head=at(.035,hipY+torso+.26,.24);q.chest=at(0,hipY+torso-.04,.1);q.neck=at(0,hipY+torso+.11,.17)}
 return q;}
 function tick(p,dt){if(p.alive){const k=1-Math.exp(-dt*14);p.animVX=mix(p.animVX??p.vx??0,p.vx||0,k);p.animVZ=mix(p.animVZ??p.vz??0,p.vz||0,k);p.gait=((p.gait||0)+Math.hypot(p.animVX,p.animVZ)*dt*4.2)%(Math.PI*2);p.rag=null;return;}
  const r=p.rag;
  if(!r||r.age>2.5||dt<=0)return;
  dt=Math.min(dt,.05);r.age+=dt;
  const fall=9.8*dt*dt*.25;
  // Fixed substeps, same floor and link constraints, no temporary vectors.
  for(let step=0;step<2;step++){
   for(let i=0;i<r.points.length;i++){
    const point=r.points[i],q=point.q,prev=point.prev;
    for(let j=0;j<3;j++){
     const old=q[j];q[j]+=(old-prev[j])*.96;prev[j]=old
    }
    q[1]-=fall
   }
   for(let k=0;k<4;k++){
    for(let i=0;i<r.links.length;i++){
     const link=r.links[i],A=link.a,B=link.b;
     const x=B[0]-A[0],y=B[1]-A[1],z=B[2]-A[2],l=Math.sqrt(x*x+y*y+z*z)||.001;
     const f=(l-link.d)/l*.5;
     A[0]+=x*f;A[1]+=y*f;A[2]+=z*f;
     B[0]-=x*f;B[1]-=y*f;B[2]-=z*f
    }
    for(let i=0;i<r.points.length;i++){
     const point=r.points[i],q=point.q,v=point.prev;
     if(q[1]<point.floor){q[1]=point.floor;v[0]=mix(v[0],q[0],.55);v[2]=mix(v[2],q[2],.55)}
     q[0]=clamp(q[0],r.origin[0]-1.4,r.origin[0]+1.4);
     q[2]=clamp(q[2],r.origin[2]-1.4,r.origin[2]+1.4)
    }
   }
  }
 }
 function startDeath(p,q){const prev={},copy={};const dir=p.lastHitDir||[Math.sin(p.yaw||0),0,Math.cos(p.yaw||0)];for(const [key,v] of Object.entries(q)){copy[key]=v.slice();prev[key]=[v[0]-dir[0]*(p.blastDeath?.095:.024),v[1]-(p.blastDeath?.085:.018),v[2]-dir[2]*(p.blastDeath?.095:.024)];}p.rag={q:copy,prev,points:Object.keys(copy).map(key=>({q:copy[key],prev:prev[key],floor:(p.deathFloor??0)+(key==='head'?.17:key==='chest'||key==='hip'?.19:.085)})),links:links.map(([a,b])=>({a:copy[a],b:copy[b],d:len(sub(q[a],q[b]))})),floor:p.deathFloor??0,origin:[p.x,p.y,p.z],age:0};return p.rag;}
 function mark(p,e){if(!p||!e.pos)return;p.lastHitDir=e.dir||null;if(e.fatal)p.blastDeath=["frag","launcher","cell","charge","breach"].includes(e.weapon);if(e.head&&e.fatal&&!p.alive)p.fatalHead=true;const y=e.pos[1]-p.y,part=y<.65?'legs':y>1.48?'head':'body';p.wounds=p.wounds||{};p.wounds[part]=Math.min(3,(p.wounds[part]||0)+1);}
 function outfitPalette(p){
  const base=palettes[p.team]||palettes.T;
  if(!p.suit)return base;
  const shirt=p.suit.slice(1).match(/../g).map(v=>parseInt(v,16)/255*.83);
  return {...base,shirt,pants:shirt.map((v,i)=>v*.35+base.pants[i]*.42)}
 }
 function draw(a,p,t,grips,detail,blood,gore=false){
  if(a.reserve)a.far=typeof SceneMesh!=='undefined'&&SceneMesh.distant(p.x,p.y+.9,p.z,8);
  const dye=typeof Identity!=='undefined'&&Identity.gloves[p.glove]?.color;const pal=p.infected?{shirt:[.33,.34,.28],pants:[.17,.2,.19],helmet:[.27,.31,.29],vest:p.name==="Blindé"?[.42,.32,.21]:p.name==="Sprinteur"?[.47,.15,.1]:[.24,.27,.22],accent:[.54,.21,.1]}:outfitPalette(p),n=detail?7:4;const q=p.alive?(p.lastRig=pose(p,t,grips)):(p.rag||startDeath(p,p.lastRig||pose(p,t,grips))).q;const worn=(c,k)=>blood&&p.wounds?.[k]?c.map((v,i)=>mix(v,[.34,.055,.045][i],.23+.08*p.wounds[k])):c;
 const seg=(A,B,x,z,c,e=0)=>shape(a,A,B,x,z,c,n,e),part=(a0,b0,x,z,c,e)=>seg(q[a0],q[b0],x,z,c,e),body=worn(pal.shirt,'body'),legs=worn(pal.pants,'legs');
 part('hip','chest',.245,.155,body,.09);part('hip','chest',.215,.185,worn(pal.vest,'body'),.025);part('chest','neck',.11,.10,body,.01);const hiddenHead=blood&&gore&&!p.alive&&p.fatalHead;if(!hiddenHead)part('neck','head',.153,.14,worn(skin,'head'),.085);
 const up=norm(sub(q.head,q.neck)),right=norm(sub(q.sr,q.sl)),front=norm(cross(right,up)),headTop=add(q.head,mul(up,.10));if(!hiddenHead){
  const spot=(x,y,z)=>add(q.head,add(mul(right,x),add(mul(up,y),mul(front,z))));
  const ink=[.055,.048,.12],milk=[1,.99,.92],sun=[1,.77,.04];
  const bead=(x,y,z,w,h,d,c)=>shape(a,spot(x,y-h,z),spot(x,y+h,z),w,d,c,detail?7:5);
  const wob=0;
  if(p.infected){
   bead(0,0,0,.152,.19,.155,[.44,.43,.335]);
   bead(0,-.095,.091,.113,.075,.077,[.22,.135,.12]);
   for(const side of [-1,1]){
    bead(side*.062,.018,.137,.056,.041,.022,[.09,.065,.055]);
    bead(side*.062,.016,.159,.024,.014,.01,[1,.39,.045]);
   }
   if(p.name==='Blindé')bead(0,.11,0,.18,.105,.176,pal.helmet);
  }else{
   seg(add(q.head,mul(up,-.015)),headTop,.195,.18,pal.helmet,.08);
   const face=add(q.head,mul(front,.128));
   seg(add(face,mul(right,-.12)),add(face,mul(right,.12)),.055,.053,lens,.035);
   bead(0,-.077,.11,.13,.068,.058,[.085,.095,.09]);
  }
  const hat=p.infected?'plain':p.hat||(p.bot?['ears','sprout','ducky','crown','antenna'][String(p.id).charCodeAt(0)%5]:'plain');
  if(hat==='ears')for(const k of [-1,1])bead(k*.142,.205,0,.081,.114,.066,pal.accent);
  if(hat==='sprout'||hat==='antenna'){
   seg(spot(0,.18,0),spot(wob,.344,0),.016,.016,ink);
   if(hat==='sprout')for(const k of [-1,1])seg(spot(0,.295,0),spot(k*.16,.381+wob,0),.05,.042,[.49,1,.08]);
   else bead(wob,.35,0,.068,.068,.068,[1,.15,.25]);
  }
  if(hat==='crown'){bead(0,.21,0,.18,.064,.15,sun);for(let i=-1;i<2;i++)bead(i*.119,.27,.062,.04,.083,.04,sun)}
  if(hat==='ducky'){bead(0,.24,0,.114,.072,.115,sun);bead(0,.317,.049,.08,.08,.08,sun);bead(0,.31,.128,.072,.023,.05,[1,.27,.02]);for(const k of [-1,1])bead(k*.045,.34,.111,.015,.02,.013,ink)}
 }
 for(const label of ['l','r']){const h=q['h'+label],k=q['k'+label],f=q['f'+label],sh=q['s'+label],el=q['e'+label],w=q['w'+label];seg(h,k,.105,.115,legs,.04);seg(k,f,.078,.085,legs,.035);seg(add(k,mul(front,.035)),add(k,mul(front,.085)),.095,.09,pal.vest,.025);seg(add(f,mul(front,-.075)),add(f,mul(front,.12)),.117,.089,boot,.04);seg(sh,el,.093,.093,body,.04);seg(el,w,.071,.075,dye||body,.025);seg(add(w,mul(norm(sub(el,w)),.06)),w,.064,.058,dye||glove,.035);if(detail){seg(add(sh,mul(up,.025)),add(sh,mul(up,.09)),.10,.09,pal.accent,.012);}}
 if(detail){const center=add(mul(add(q.hip,q.chest),.5),mul(front,.15));for(let i=-1;i<=1;i++){const m=add(center,mul(right,i*.12));seg(add(m,mul(up,-.09)),add(m,mul(up,.09)),.058,.044,pal.helmet,.02);}if(p.team==='CT'){const b=add(center,mul(front,-.32));seg(add(b,mul(up,-.1)),add(b,mul(up,.12)),.16,.055,pal.helmet,.03);}}
 return q;}
 return {pose,draw,tick,mark,template};
})();
