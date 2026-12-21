'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('public/client.js','utf8');
const body=src.slice(src.indexOf('function burstVisual('),src.indexOf('function updateLight('));
const c=vm.createContext({Math,assert,quality:2,enabled:true});
vm.runInContext(`let scorch=[],debris=[],explosionFX=[],burstFX=[];const $=()=>({checked:enabled});const qualityLevel=()=>quality;function limb(a,A,B,w,c){a.push(...A,...B,w,...c)}function box(a,x,y,z,w,h,d,c){a.push(x,y,z,w,h,d,...c)};`+body+`\nfor(let i=0;i<100;i++){burstVisual({kind:'launcher',pos:[2,3,4]});emitDetail([2,3,4],'dust');}assert.equal(explosionFX.length,16);assert.ok(burstFX.length<=72);let a=[];drawExplosionFX(a,.016);drawBurstFX(a,.016);assert.ok(a.length>0&&a.every(Number.isFinite));drawExplosionFX([],1);drawBurstFX([],1);assert.equal(explosionFX.length,0);assert.equal(burstFX.length,0);quality=0;enabled=false;burstVisual({kind:'launcher',pos:[2,3,4]});a=[];drawExplosionFX(a,.016);assert.ok(a.length>0&&a.every(Number.isFinite));assert.equal(burstFX.length,0);`,c);
console.log('SPECTACLE: burst caps, finite geometry, expiration and low-quality explosion passed');
