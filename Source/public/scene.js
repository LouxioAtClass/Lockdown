'use strict';
// All mesh decisions happen on the client. Render buffers never change
// collision volumes, climbable geometry, hit checks or authoritative doors.
const SceneMesh=(()=>{
 // A face can be dropped if one opaque, permanent solid extends beyond
 // that face and covers its entire rectangle. Do not use breakable props,
 // coincident surfaces, angled boxes, or gaps between neighbouring solids.
 function buried(boxes,parts){
  const hidden=new Set(),grid=new Map(),moving=[...parts.values()].map(p=>[p.offset/4,p.offset/4+p.length]);
  const solid=boxes.filter(b=>!moving.some(([start,end])=>b.i>=start&&b.i<end));
  for(const b of solid){
   for(let u=Math.floor(b.x/4);u<=Math.floor(b.X/4);u++)
    for(let v=Math.floor(b.z/4);v<=Math.floor(b.Z/4);v++){
     const k=u*65536+v;
     let bin=grid.get(k);if(!bin)grid.set(k,bin=[]);bin.push(b)
    }
  }
  const eps=.000001;
  for(const b of solid){
   const cell=Math.floor((b.x+b.X)/8)*65536+Math.floor((b.z+b.Z)/8);
   for(const q of grid.get(cell)||[]){
    if(q===b||q.X<b.x-eps||q.x>b.X+eps||q.Y<b.y-eps||q.y>b.Y+eps||q.Z<b.z-eps||q.z>b.Z+eps)continue;
    const x=q.x<=b.x+eps&&q.X>=b.X-eps,y=q.y<=b.y+eps&&q.Y>=b.Y-eps,z=q.z<=b.z+eps&&q.Z>=b.Z-eps;
    if(x&&y){
     if(q.z<b.z-.001&&q.Z>=b.z-eps)hidden.add(b.i);
     if(q.Z>b.Z+.001&&q.z<=b.Z+eps)hidden.add(b.i+36)
    }
    if(y&&z){
     if(q.x<b.x-.001&&q.X>=b.x-eps)hidden.add(b.i+72);
     if(q.X>b.X+.001&&q.x<=b.X+eps)hidden.add(b.i+108)
    }
    if(x&&z){
     if(q.Y>b.Y+.001&&q.y<=b.Y+eps)hidden.add(b.i+144);
     if(q.y<b.y-.001&&q.Y>=b.y-eps)hidden.add(b.i+180)
    }
   }
  }
  return hidden
 }
 // At a distance, keep the original silhouette and material breaks,
 // dropping sub-pixel triangles whose vertices share a spatial cell.
 // Representatives use original coordinates so adjacent facets stay joined.
 function simplify(data){
  const vertices=new Map(),out=[];
  let min=Infinity,max=-Infinity;
  for(let i=2;i<data.length;i+=6){min=Math.min(min,data[i]);max=Math.max(max,data[i])}
  const scale=48/Math.max(.4,max-min);
  function representative(i){
   const key=Math.round(data[i]*scale)*1048576+Math.round(data[i+1]*scale)*1024+Math.round(data[i+2]*scale);
   let j=vertices.get(key);if(j===undefined)vertices.set(key,j=i);return j
  }
  for(let i=0;i<data.length;i+=18){
   const a=representative(i),b=representative(i+6),c=representative(i+12);
   if(a===b||a===c||b===c)continue;
   for(let j=0;j<3;j++){
    const v=j===0?a:j===1?b:c,k=i+j*6;
    out.push(data[v],data[v+1],data[v+2],data[k+3],data[k+4],data[k+5])
   }
  }
  return out.length?out:data
 }
 let zoomScale=1;
 function begin(projection){
  zoomScale=Math.max(1,projection/focal())*(qualityLevel()===2?1.65:qualityLevel()===0?.67:1)
 }
 function distant(x,y,z,span){
  const d=(x-cam.x)**2+(y-(cam.eye??EYE))**2+(z-cam.z)**2;
  // A scoped spectator should see the same detail as a nearby player.
  return d>(span*zoomScale)**2
 }
 return {begin,buried,simplify,distant}
})();
