const test=require('node:test');
const assert=require('node:assert/strict');
require('../js/session.js');
require('../js/covers.js');
const S=globalThis.MusicSession,C=globalThis.MusicCovers;
const scope='https://example.org/dav/files/user/Music/',folder=scope+'Album/',a=folder+'a.mp3',b=folder+'b.mp3';
test('queue reordering is immutable and rejects invalid indices',()=>{const q=[1,2,3];assert.deepEqual(S.move(q,2,1),[1,3,2]);assert.deepEqual(q,[1,2,3]);assert.deepEqual(S.move(q,0,3),q);});
test('idle timeout accepts only supported values',()=>{assert.equal(S.idleMinutes('0'),0);assert.equal(S.idleMinutes('15'),15);assert.equal(S.idleMinutes(-1),5);});
test('resume is scoped, bounded and cleared at end',()=>{const data=new Map(),old=globalThis.localStorage;globalThis.localStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};try{assert.equal(S.save(scope,{href:a,name:'a.mp3'},42,100),true);assert.equal(S.load(scope).position,42);assert.equal(S.load(scope+'Other/'),null);assert.equal(S.save(scope,{href:'https://evil.invalid/a.mp3'},10,100),false);S.save(scope,{href:a},100,100);assert.equal(S.load(scope).position,0);S.clear(scope);assert.equal(S.load(scope),null);}finally{globalThis.localStorage=old;}});
test('cover destination must be one dedicated album folder',()=>{assert.equal(C.target({tracks:[{href:a},{href:b}]},scope),folder);assert.throws(()=>C.target({tracks:[{href:a},{href:scope+'Other/b.mp3'}]},scope));assert.throws(()=>C.target({tracks:[{href:scope+'a.mp3'}]},scope));});
test('cover upload checks current folder and uses non-overwriting conditional PUT',async()=>{let call;const dav={list:async()=>[{href:a},{href:b}],request:async(...args)=>{call=args;}};const blob=new Blob([new Uint8Array([255,216,255])],{type:'image/jpeg'});await C.upload(dav,folder,scope,blob,null,[{href:a},{href:b}]);assert.equal(call[0],folder+'cover.jpg');assert.equal(call[1],'PUT');assert.equal(call[3]['If-None-Match'],'*');dav.list=async()=>[{href:a},{href:b},{artwork:true}];await assert.rejects(()=>C.upload(dav,folder,scope,blob,null,[{href:a},{href:b}]));dav.list=async()=>[{href:a}];await assert.rejects(()=>C.upload(dav,folder,scope,blob,null,[{href:a},{href:b}]));});
test('external image type checked by signature',()=>{assert.equal(C.imageType(new Uint8Array([255,216,255])),'image/jpeg');assert.equal(C.imageType(new Uint8Array([137,80,78,71,13,10,26,10])),'image/png');assert.equal(C.imageType(new Uint8Array([60,115,118,103])),null);});

test('last sidebar view restores albums and collection subtypes only within matching scope',()=>{
 const data=new Map(),old=globalThis.localStorage;
 globalThis.localStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 try{
  assert.deepEqual(S.loadView(scope),{view:'folders',collection:'tracks'});
  assert.equal(S.saveView(scope,'albums','tracks'),true);
  assert.deepEqual(S.loadView(scope),{view:'albums',collection:'tracks'});
  S.saveView(scope,'collections','history');
  assert.deepEqual(S.loadView(scope),{view:'collections',collection:'history'});
  assert.deepEqual(S.loadView(scope+'Other/'),{view:'folders',collection:'tracks'});
  S.saveView(scope,'queue','tracks');assert.equal(S.loadView(scope).view,'queue');
  S.saveView(scope,'invalid','invalid');assert.deepEqual(S.loadView(scope),{view:'folders',collection:'tracks'});
  S.saveView(scope,'artists','invalid');assert.deepEqual(S.loadView(scope),{view:'artists',collection:'tracks'});
  S.clearView(scope);assert.equal(S.loadView(scope).view,'folders');
 }finally{globalThis.localStorage=old;}
});

test('queue arrows move upcoming, previous and current titles without removing the active title',()=>{
 const order=[{href:'a'},{href:'b'},{href:'c'},{href:'d'}];
 const q=S.editQueue(order,2,-1,'c');assert.deepEqual(q.order.map(t=>t.href),['a','c','b','d']);assert.equal(q.index,1);
 const p=S.editQueue(q.order,0,1,'c');assert.deepEqual(p.order.map(t=>t.href),['c','a','b','d']);
 assert.deepEqual(S.editQueue(p.order,0,1,'c').order.map(t=>t.href),['a','c','b','d']);
 assert.equal(S.editQueue(order,0,-1,'c'),null);assert.equal(S.editQueue(order,3,1,'c'),null);
 assert.equal(S.editQueue(order,2,0,'c'),null);
 assert.deepEqual(S.editQueue(order,0,0,'c').order.map(t=>t.href),['b','c','d']);
 assert.deepEqual(order.map(t=>t.href),['a','b','c','d']);
});
test('queue edit crosses page boundaries and rejects invalid actions',()=>{
 const order=Array.from({length:121},(_,i)=>({href:String(i)}));
 const q=S.editQueue(order,60,-1,'0');assert.equal(q.index,59);assert.equal(q.order[59].href,'60');
 assert.equal(S.editQueue(order,2,2,'0'),null);
 assert.equal(S.editQueue(order,-1,0,'0'),null);
});
