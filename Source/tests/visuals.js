'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const maps=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const source=fs.readFileSync('public/client.js','utf8');
const theme=source.slice(source.indexOf('const atmospheres='),source.indexOf("text('maptitle'"));
const geo=source.slice(source.indexOf('function vertex('),source.indexOf('function drawShadows('));
const fx=source.slice(source.indexOf('function clearVisualFX('),source.indexOf('function updateLight('));
for(const map of maps){
 let count=0;const context=vm.createContext({MAP:map,Math,gameMode:'bomb',clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),gl:{deleteBuffer(){}},staticMesh:a=>{assert(a.length>0&&a.length%18===0&&a.every(Number.isFinite));count=a.length/6;return{buffer:{},count};},$:(id)=>({checked:true}),qualityLevel:()=>2});
 context.LOCKDOWN_MAP=map;vm.runInContext(fs.readFileSync('public/shared.js','utf8')+'\nconst G=globalThis.Game;',context);
 vm.runInContext('let windowMesh=null,scorch=[],debris=[],shadowMesh=null,impactMarks=[],burstFX=[],explosionFX=[],markDirty=false;'+theme+geo+fx,context);
 const r=vm.runInContext(`const a=[];buildMap(a);rebuildShadows();for(let i=0;i<200;i++)addImpactMark([2,0,2]);for(let i=0;i<100;i++)burstVisual({kind:'frag',pos:[2,1,2]});({vertices:a.length/6,valid:a.length%18===0&&a.every(Number.isFinite),marks:impactMarks.length,bursts:burstFX.length,explosions:explosionFX.length,sky:atmosphere.zenith})`,context);
 assert(r.valid&&r.vertices>0&&count>0);assert(r.marks>0&&r.marks<=120);assert(r.bursts>0&&r.bursts<=72);assert.equal(r.explosions,16);console.log(map.name,r.vertices,'map vertices,',count,'shadow vertices,',r.marks,'marks,',r.bursts,'particles');
}

// A miss must still have visible core feedback on the lowest graphics preset.
const low=vm.createContext({Math,$:()=>({checked:false}),qualityLevel:()=>0,limb:(a,A,B,w,c)=>a.push(...A,...B,w,...c),box:(a,...v)=>a.push(v[0],v[1],v[2])});
vm.runInContext('let scorch=[],debris=[],explosionFX=[],burstFX=[];'+source.slice(source.indexOf('function burstVisual('),source.indexOf('function drawBurstFX('))+`burstVisual({kind:'launcher',pos:[2,3,4]});if(explosionFX.length!==1||burstFX.length!==0)throw Error('missing basic blast');let out=[];drawExplosionFX(out,.016);if(!out.length||!out.every(Number.isFinite))throw Error('invisible blast');drawExplosionFX(out,1);if(explosionFX.length)throw Error('expired blast retained');`,low);
