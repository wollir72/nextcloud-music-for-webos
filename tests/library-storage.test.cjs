const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
// Lightweight asynchronous IndexedDB double. Not a browser implementation.
function mockDB(legacy){
 const stores=new Map([['library',new Map([[JSON.stringify('current'),legacy]])]]);
 function tx(names,complete){
  let pending=0,done=false;
  const transaction={objectStore(name){
   const m=stores.get(name);const request=op=>{const req={};pending++;Promise.resolve().then(()=>{req.result=op();if(req.onsuccess)req.onsuccess();pending--;finish();});return req;};
   return {get:k=>request(()=>m.get(JSON.stringify(k))),put:(v,k)=>request(()=>{m.set(JSON.stringify(k),v);return k;}),delete:k=>request(()=>m.delete(JSON.stringify(k))),clear:()=>request(()=>m.clear())};
  }};
  function finish(){if(!pending&&!done){done=true;Promise.resolve().then(()=>{if(transaction.oncomplete)transaction.oncomplete();if(complete)complete();});}}
  setTimeout(finish,0);return transaction;
 }
 let upgraded=false;
 const db={objectStoreNames:{contains:n=>stores.has(n)},createObjectStore(n){stores.set(n,new Map());return upgrade.objectStore(n);},transaction:n=>tx(n),close(){}};
 let upgrade;
 return {open(name,version){const req={result:db};Promise.resolve().then(()=>{if(!upgraded){upgraded=true;upgrade=tx([],()=>req.onsuccess());req.transaction=upgrade;req.onupgradeneeded();}else req.onsuccess();});return req;},stores};
}
test('legacy cover migration preserves metadata and supports scoped reads and deletion',async()=>{
 const scope='https://example.org/files/user/Music/';
 const track={href:scope+'song.mp3',name:'song.mp3',title:'Song',artist:'Band',albumArtist:'Band',album:'Album'};
 const k=JSON.stringify(['Band','Album']),jpeg='data:image/jpeg;base64,/9j/';
 const idb=mockDB({scope,tracks:[track],covers:{[k]:jpeg},coverSources:{}});
 const localStorage={getItem:()=>null,removeItem:()=>{}};
 const ctx={indexedDB:idb,localStorage,setTimeout,clearTimeout};vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/library.js'),'utf8'),ctx);
 const L=ctx.MusicLibrary,loaded=await L.load(scope);
 assert.equal(loaded.tracks.length,1);assert.equal(Object.keys(loaded.covers).length,0);assert.equal(loaded.coverSizes[k],3);
 assert.equal(await L.getCover(scope,k),jpeg);assert.equal(await L.getCover(scope+'other/',k),null);
 assert.equal((await L.load(scope+'other/')).tracks.length,0);
 const newData=L.empty();newData.tracks=[track];newData.covers[k]=jpeg;
 assert.equal(await L.save(scope,newData),true);assert.equal(Object.keys(newData.covers).length,0);
 assert.equal((await L.load(scope)).coverSizes[k],3);
 assert.equal(await L.clear(),true);assert.equal((await L.load(scope)).tracks.length,0);assert.equal(await L.getCover(scope,k),null);
});
