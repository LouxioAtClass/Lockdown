'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const maps=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),source=fs.readFileSync('public/client.js','utf8');
const theme=source.slice(source.indexOf('const atmospheres='),source.indexOf("text('maptitle'"));
const geo=source.slice(source.indexOf('function vertex('),source.indexOf('// Static ground-only directional shadows.'));
const out=[];
for(const map of maps){
 const context=vm.createContext({MAP:map,Math,gameMode:'bomb',clamp:(x,a,b)=>Math.min(b,Math.max(a,x))});
 vm.runInContext(theme+geo,context);
 const r=vm.runInContext('const a=[];buildMap(a);({a,palette,atmosphere})',context),again=vm.runInContext('const another=[];buildMap(another);another',context);
 assert(r.a.length%18===0&&r.a.every(Number.isFinite));assert(r.a.length/6<30000);assert.deepEqual(r.a,again);out.push({map,...r});
 console.log(map.name, r.a.length/6,'deterministic static vertices');
}
const audio=vm.createContext({Math,Float32Array,Map});vm.runInContext(fs.readFileSync('public/audio.js','utf8'),audio);
vm.runInContext(`for(const m of ['coast','desert','harbor','garden','pit','highlands']){const a=ImpactAudio.ambientSamples(m,22050);if(a.length!==110250||a[0]!==0||a[a.length-1]!==0||!a.every(Number.isFinite))throw Error('ambient '+m);}for(const m of ['step','stepGrass','stepSand','stepMetal','stepWood'])for(const rate of [44100,48000]){const a=ImpactAudio.samples(m,rate,1);if(!a.length||!a.every(Number.isFinite))throw Error('step '+m);}`,audio);
console.log('6 ambient loops and 10 surface audio samples verified');
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(out));
