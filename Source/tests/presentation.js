'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {map,cases}=JSON.parse(fs.readFileSync(0,'utf8'));
global.LOCKDOWN_MAP=map;
const game=require('../public/shared.js');
const ui=vm.runInThisContext(fs.readFileSync('public/presentation.js','utf8')+'\nPresentation');
const original=map.walls;
let revives=0,shops=0,gates=0,arcs=0,boards=0;
for(const {data:s} of cases){
 map.walls=original.filter((w,i)=>!s.broken?.includes(i));
 s.horde.wave=s.wave;ui.hydrate(s);ui.horde(s,s.players[0],game,original);
 assert.deepEqual(s.wave.Shops,s.shops);
 for(const key in s.expected)assert.equal(s.horde[key],s.expected[key],map.name+' '+key+' player '+JSON.stringify(s.players[0]));
 revives+=!!s.horde.revive;shops+=s.horde.near>=0;gates+=s.horde.gate>=0;
 arcs+=s.horde.arc>=0;boards+=s.horde.board>=0;
}
assert.ok(revives&&shops&&gates&&arcs&&boards);
console.log(map.name,cases.length,'client prompt cases matched',{revives,shops,gates,arcs,boards});
