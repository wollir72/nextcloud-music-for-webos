const test=require('node:test');
const assert=require('node:assert/strict');
require('../js/library.js');
const L=globalThis.MusicLibrary;
test('search combines words across fields and normalizes German accents',()=>{
 assert.equal(L.matches('Ein böses Märchen',['Böhse Onkelz'],'bohse marchen','E'),true);
 assert.equal(L.matches('Ein böses Märchen',['Böhse Onkelz'],'onkelz','B'),false);
 assert.equal(L.matches('Song',['Straße'],'strasse',''),true);
 assert.equal(L.matches('Song',[],'missing',''),false);
});
test('alphabet ignores leading punctuation and groups numbers',()=>{
 assert.equal(L.initial('...Magni Blandinn'),'M');
 assert.equal(L.initial('Ära'),'A');
 assert.equal(L.initial('1349'),'#');
});
test('metadata and cover stats use separate manifest',()=>{
 const data=L.empty();data.coverSizes={'a':1024,'b':2048};data.persisted=true;
 const s=L.stats(data);assert.equal(s.covers,2);assert.equal(s.coverBytes,3072);assert.equal(s.persisted,true);
 assert.equal(s.tracks,0);assert.equal(s.albums,0);
});
test('session fallback counts base64 JPEG payload only',()=>{
 const data=L.empty();data.covers.a='data:image/jpeg;base64,/9j/';
 const s=L.stats(data);assert.equal(s.covers,1);assert.equal(s.coverBytes,3);assert.equal(s.persisted,false);
});
