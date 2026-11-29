const test=require('node:test');
const assert=require('node:assert/strict');
require('../js/library.js');
const L=globalThis.MusicLibrary;
const scope='https://example.org/remote.php/dav/files/user/Music/';
test('large library scans all 1152 subdirectories without truncation',async()=>{
 const folders=Array.from({length:1152},(_,i)=>({href:scope+'album'+i+'/',name:'album'+i,dir:true}));
 let reads=0;
 const dav={list:async url=>url===scope?folders:Array.from({length:10},(_,i)=>({href:url+i+'.mp3',name:i+'.mp3',size:1000,etag:'1'})),metadata:async()=>{reads++;return {artist:'Artist',album:'Album',title:'Song'};}};
 const result=await L.scan(dav,scope,L.empty(),new AbortController().signal,()=>{});
 assert.equal(result.tracks.length,11520);assert.equal(result.dirs,1153);assert.equal(result.partial,false);
 assert.equal(reads,11520);
 const cached=await L.scan(dav,scope,result,new AbortController().signal,()=>{});
 assert.equal(cached.tracks.length,11520);assert.equal(reads,11520);
});
test('scan ignores artwork files as tracks and distinguishes unreadable directories',async()=>{
 const dav={list:async url=>{if(url!==scope)throw Error('403');return [{href:scope+'bad/',dir:true},{href:scope+'cover.jpg',name:'cover.jpg',artwork:true,size:100},{href:scope+'song.mp3',name:'song.mp3',size:1000}];},metadata:async()=>null,artwork:async()=>null};
 const result=await L.scan(dav,scope,L.empty(),new AbortController().signal,()=>{});
 assert.equal(result.tracks.length,1);assert.equal(result.dirErrors,1);assert.equal(result.partial,true);assert.equal(result.tracks[0].fallback,true);
});
test('aborted scan is marked incomplete',async()=>{
 const ctl=new AbortController();ctl.abort();
 const result=await L.scan({},scope,L.empty(),ctl.signal,()=>{});
 assert.equal(result.partial,true);assert.equal(result.tracks.length,0);
});
