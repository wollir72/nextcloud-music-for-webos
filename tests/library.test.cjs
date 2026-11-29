const test=require('node:test');
const assert=require('node:assert/strict');
require('../js/library.js');
require('../js/id3.js');
require('../js/dav.js');
const L=globalThis.MusicLibrary;
test('music root encodes each folder segment and rejects traversal',()=>{
 const dav={root:'https://example.org/remote.php/dav/files/user/'};
 assert.equal(L.root(dav,'/Music/Heavy Metal'),dav.root+'Music/Heavy%20Metal/');
 assert.equal(L.root(dav,'/'),dav.root);
 assert.throws(()=>L.root(dav,'/Music/../Other'));
});
test('album artist groups compilations; tracks are sorted numerically',()=>{
 const make=(href,title,track,artist)=>L.trackRecord({href,name:title+'.mp3',size:100},{title,track,artist,albumArtist:'Various Artists',album:'Metal'},'Folder');
 const data=L.group([make('a','Tenth','10/12','A'),make('b','Second','2/12','B')]);
 assert.equal(data.albums.length,1);assert.equal(data.artists.length,1);
 assert.deepEqual(data.albums[0].tracks.map(t=>t.title),['Second','Tenth']);
});
test('missing tags use folder and filename',()=>{
 const t=L.trackRecord({href:'a',name:'01 - Song.MP3',size:42},null,'Album folder');
 assert.equal(t.album,'Album folder');assert.equal(t.title,'01 - Song');assert.equal(t.artist,'Unbekannter Interpret');
});
test('metadata fetches only ID3 bytes rather than MP3 data',async()=>{
 const dav=Object.create(globalThis.MusicDAV.prototype);
 const calls=[];const tag=Uint8Array.from([73,68,51,3,0,0,0,0,0,12,84,73,84,50,0,0,0,2,0,0,0,65]);
 dav.range=async(item,start,end)=>{calls.push([start,end]);return tag.slice(start,end+1);};
 const result=await dav.metadata({size:1000000},null);
 assert.deepEqual(calls,[[0,9],[0,21]]);assert.equal(result.title,'A');
});
test('range rejects a full response without reading the body',async()=>{
 const dav=Object.create(globalThis.MusicDAV.prototype);let cancelled=false;
 dav.request=async()=>({status:200,body:{cancel:async()=>{cancelled=true;}}});
 await assert.rejects(()=>dav.range({},0,9,null),/Byte-Range/);assert.equal(cancelled,true);
});
test('range accepts exact response and refuses inconsistent content range',async()=>{
 const dav=Object.create(globalThis.MusicDAV.prototype);
 const response=(range)=>({status:206,headers:{get:k=>k==='content-range'?range:'10'},arrayBuffer:async()=>new ArrayBuffer(10)});
 dav.request=async()=>response('bytes 0-9/1000');
 assert.equal((await dav.range({},0,9,null)).length,10);
 dav.request=async()=>response('bytes 10-19/1000');
 await assert.rejects(()=>dav.range({},0,9,null),/Content-Range/);
});
