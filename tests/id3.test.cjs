const test=require('node:test');
const assert=require('node:assert/strict');
require('../js/id3.js');
const {read}=globalThis.MusicID3;
const cat=(...parts)=>Uint8Array.from(parts.flatMap(p=>Array.from(p)));
const ascii=s=>Uint8Array.from([...s].map(c=>c.charCodeAt(0)));
const sync=n=>[(n>>>21)&127,(n>>>14)&127,(n>>>7)&127,n&127];
const be=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
const frame=(id,body,v=3)=>cat(ascii(id),v===4?sync(body.length):be(body.length),[0,0],body);
const tag=(v,...frames)=>{const payload=cat(...frames);return cat(ascii('ID3'),[v,0,0],sync(payload.length),payload);};
test('ID3v2.3 text and front cover',()=>{
 const jpeg=[255,216,255,224,0,10,255,217];
 const a=tag(3,frame('TIT2',cat([3],ascii('Test title'))),frame('TPE1',cat([0],ascii('Artist'))),frame('TALB',cat([0],ascii('Album'))),frame('APIC',cat([0],ascii('image/jpeg'),[0,3,0],jpeg)));
 const m=read(a);assert.equal(m.title,'Test title');assert.equal(m.artist,'Artist');assert.equal(m.album,'Album');assert.equal(m.cover.mime,'image/jpeg');assert.deepEqual(Array.from(m.cover.bytes),jpeg);
});
test('ID3v2.4 syncsafe length and UTF-16 BOM',()=>{
 const body=cat([1,255,254],Array.from('Grüße').flatMap(c=>[c.charCodeAt(0),0]),[0,0]);
 assert.equal(read(tag(4,frame('TIT2',body,4))).title,'Grüße');
});
test('ID3v1 fallback',()=>{const a=new Uint8Array(128);a.set(ascii('TAG'));a.set(ascii('Song'),3);a.set(ascii('1999'),93);assert.equal(read(a).title,'Song');assert.equal(read(a).year,'1999');});
test('Malformed frame and non-image APIC are ignored',()=>{assert.equal(read(tag(3,frame('APIC',cat([0],ascii('image/svg+xml'),[0,3,0],ascii('<svg>'))))).cover,null);assert.equal(read(Uint8Array.from([73,68,51,3,0,0,127,127,127,127])).title,'');});
test('ID3v2.2 title and track',()=>{const f=(id,b)=>cat(ascii(id),[0,0,b.length],b);const data=tag(2,f('TT2',cat([0],ascii('Old title'))),f('TRK',cat([0],ascii('5'))));assert.equal(read(data).title,'Old title');assert.equal(read(data).track,'5');});
