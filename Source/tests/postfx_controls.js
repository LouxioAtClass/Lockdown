'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('public/client.js','utf8');
const fx=src.slice(src.indexOf('function makePostFX()'),src.indexOf('// IMMERSION'));
const controls={postBloom:{checked:false},postHeat:{checked:false},postTone:{checked:false},postStatus:{textContent:''}};
const calls=[],uniforms={};
let fail=false;
const gl={TEXTURE0:1,TEXTURE_2D:2,MAX_TEXTURE_SIZE:3,NO_ERROR:0,RGB:4,RGBA:5,UNSIGNED_BYTE:6,DEPTH_TEST:7,ARRAY_BUFFER:8,FLOAT:9,TRIANGLES:10,
 isContextLost:()=>false,getParameter:()=>4096,getError:()=>0,
 activeTexture(){},bindTexture(){},texImage2D(...args){assert.equal(args[2],this.RGB);assert.equal(args[6],this.RGB);calls.push('allocate');},
 copyTexSubImage2D(){calls.push('copy');if(fail)throw Error('copy unavailable');},
 disable(){},enable(){},useProgram(){},bindBuffer(){},disableVertexAttribArray(){},enableVertexAttribArray(){},vertexAttribPointer(){},
 uniform1i(){},uniform2f(){},uniform3fv(name,v){uniforms[name]=Array.from(v)},uniform1f(name,v){uniforms[name]=v},drawArrays(){calls.push('draw')},
 deleteTexture(){},deleteBuffer(){},deleteProgram(){}};
const c=vm.createContext({assert,gl,controls,calls,uniforms,console:{warn(){}},qualityLevel:()=>0,canvas:{width:100,height:100},program:{},loc:{aPos:0,aColor:1},$:id=>controls[id],logDiag(){},makeMock:()=>({tex:{},b:{},p:{},pos:0,w:0,h:0,u:Object.fromEntries(['uScene','uPixel','uBlast','uBloom','uTone','uTime','uAspect'].map(x=>[x,x]))})});
vm.runInContext('let postFX=null,postFailed=false,postStatus="",postMaxTexture=0; let heatVisible=false;'+fx+'\nmakePostFX=makeMock;projectHeat=enabled=>[.5,.5,enabled&&heatVisible?.8:0];' ,c);
function run(){vm.runInContext('drawPostFX(.1)',c)}
run();assert.equal(calls.length,0);
controls.postBloom.checked=true;run();assert.deepEqual(calls,['allocate','copy','draw']);assert.equal(uniforms.uBloom,1);assert.equal(uniforms.uTone,0);
controls.postBloom.checked=false;controls.postTone.checked=true;run();assert.equal(uniforms.uTone,1);assert.equal(uniforms.uBloom,0);
controls.postTone.checked=false;controls.postHeat.checked=true;let count=calls.length;run();assert.equal(calls.length,count);assert.match(controls.postStatus.textContent,/explosion/);
vm.runInContext('heatVisible=true',c);run();assert.equal(uniforms.uBlast[2],.8);
vm.runInContext('canvas.width=200',c);run();assert.equal(calls.filter(x=>x==='allocate').length,2);
fail=true;run();assert.match(controls.postStatus.textContent,/GPU effects unavailable/);count=calls.length;run();assert.equal(calls.length,count);
fail=false;vm.runInContext('postFailed=false',c);run();assert.match(controls.postStatus.textContent,/Active:/);assert.equal(calls.filter(x=>x==='allocate').length,3);
console.log('PostFX toggles: independent, Performance-compatible, heat gated by explosion, resize, failure and retry passed.');
