/* Bounded, account-scoped MP3 library. No full downloads during indexing. */
(function(g){
'use strict';
const CACHE='nc-music-library-v1',DB='nc-music-library-v2',MAX_TRACKS=20000,MAX_DIRS=5000,MAX_COVER_BYTES=48*1024*1024,WORKERS=4;
const compare=(a,b)=>a.localeCompare(b,'de',{numeric:true,sensitivity:'base'});
function pathParts(path){const p=String(path||'').split('/').filter(Boolean);if(p.some(x=>x==='.'||x==='..'||/[\u0000-\u001f\\]/.test(x)))throw Error('Ungültiger Musikordner.');return p;}
function root(dav,path){const p=pathParts(path);return dav.root+(p.length?p.map(encodeURIComponent).join('/')+'/':'');}
function key(track){return JSON.stringify([track.albumArtist||track.artist,track.album]);}
function trackRecord(item,tag,parent){
 const clean=s=>String(s||'').slice(0,512);
 const artist=clean(tag&&tag.artist)||'Unbekannter Interpret';
 return {href:item.href,name:item.name,size:item.size,etag:item.etag||'',modified:item.modified||'',dir:false,
 title:clean(tag&&tag.title)||item.name.replace(/\.mp3$/i,''),artist,albumArtist:clean(tag&&tag.albumArtist)||artist,
 album:clean(tag&&tag.album)||parent||'Unbekanntes Album',year:clean(tag&&tag.year),genre:clean(tag&&tag.genre),track:clean(tag&&tag.track)};
}
function group(tracks){
 const albums=new Map(),artists=new Map();
 for(const t of tracks){const k=key(t);if(!albums.has(k))albums.set(k,{key:k,name:t.album,artist:t.albumArtist,tracks:[]});albums.get(k).tracks.push(t);}
 for(const a of albums.values()){
   a.tracks.sort((x,y)=>(parseInt(x.track,10)||9999)-(parseInt(y.track,10)||9999)||compare(x.name,y.name));
   if(!artists.has(a.artist))artists.set(a.artist,{name:a.artist,albums:[]});artists.get(a.artist).albums.push(a);
 }
 const as=[...albums.values()].sort((a,b)=>compare(a.name,b.name)||compare(a.artist,b.artist));
 const ar=[...artists.values()].sort((a,b)=>compare(a.name,b.name));for(const x of ar)x.albums.sort((a,b)=>compare(a.name,b.name));
 return {albums:as,artists:ar};
}
function empty(){return {tracks:[],covers:{},coverSources:{},coverSizes:{},persisted:false,partial:false,failed:0,dirs:0};}
let database=null;
function openDB(){
 if(database)return database;
 database=new Promise((resolve,reject)=>{
  if(!g.indexedDB){reject(Error('IndexedDB nicht verfügbar.'));return;}
  let done=false;const req=g.indexedDB.open(DB,2);
  const timer=setTimeout(()=>{done=true;reject(Error('IndexedDB-Zeitüberschreitung.'));},30000);
  req.onupgradeneeded=()=>{
   const db=req.result,tx=req.transaction;
   const lib=db.objectStoreNames.contains('library')?tx.objectStore('library'):db.createObjectStore('library');
   const covers=db.objectStoreNames.contains('covers')?tx.objectStore('covers'):db.createObjectStore('covers');
   const get=lib.get('current');
   get.onsuccess=()=>{
    const old=get.result;if(!old||!old.covers)return;
    const sizes={};
    for(const [k,v] of Object.entries(old.covers)){
     if(isCover(v)){covers.put(v,[old.scope,k]);sizes[k]=coverBytes(v);}
    }
    const next={...old,coverSizes:sizes};delete next.covers;
    lib.put(next,'current');
   };
  };
  req.onsuccess=()=>{clearTimeout(timer);if(done){req.result.close();return;}const db=req.result;db.onversionchange=()=>{db.close();database=null;};resolve(db);};
  req.onerror=()=>{clearTimeout(timer);done=true;reject(req.error||Error('IndexedDB nicht verfügbar.'));};
  req.onblocked=()=>{clearTimeout(timer);done=true;reject(Error('IndexedDB ist blockiert.'));};
 }).catch(e=>{database=null;throw e;});return database;
}
let writeQueue=Promise.resolve();
function serial(fn){const next=writeQueue.then(fn,fn);writeQueue=next.catch(()=>{});return next;}
async function transaction(names,mode,action){
 const db=await openDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(names,mode);let value;
  try{const req=action(tx);if(req)req.onsuccess=()=>{value=req.result;};}
  catch(e){try{tx.abort();}catch(_){}reject(e);}
  tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(tx.error||Error('IndexedDB-Transaktion fehlgeschlagen.'));
 });
}
function isCover(v){return typeof v==='string'&&v.startsWith('data:image/jpeg;base64,')&&v.length<=80000;}
function coverBytes(v){return Math.max(0,Math.floor((v.length-23)*3/4)-(v.endsWith('==')?2:v.endsWith('=')?1:0));}
function getCover(scope,k){return transaction(['covers'],'readonly',tx=>tx.objectStore('covers').get([scope,k])).then(v=>isCover(v)?v:null).catch(()=>null);}
function metadataBytes(data){const {covers,persisted,...rest}=data;const json=JSON.stringify(rest);return typeof Blob==='function'?new Blob([json]).size:json.length*2;}
function stats(data){const sizes=data.coverSizes||{},entries=Object.keys(sizes).length?Object.entries(sizes):Object.entries(data.covers||{}).filter(([,v])=>isCover(v)).map(([k,v])=>[k,coverBytes(v)]);return {tracks:data.tracks.length,albums:group(data.tracks).albums.length,covers:entries.length,coverBytes:entries.reduce((n,[,v])=>n+(Number(v)||0),0),metadataBytes:metadataBytes(data),persisted:!!data.persisted};}
function valid(v,scope){
 return v&&v.scope===scope&&Array.isArray(v.tracks)&&v.tracks.length<=MAX_TRACKS&&v.tracks.every(t=>t&&typeof t.href==='string'&&t.href.startsWith(scope)&&typeof t.name==='string'&&typeof t.album==='string'&&typeof t.albumArtist==='string'&&typeof t.artist==='string');
}
function clean(v){
 return {...empty(),tracks:v.tracks,covers:v.covers||{},coverSizes:v.coverSizes||{},coverSources:v.coverSources||{},partial:!!v.partial,failed:Number(v.failed)||0,dirs:Number(v.dirs)||0,limit:v.limit||'',dirErrors:Number(v.dirErrors)||0,tagErrors:Number(v.tagErrors)||0,coverErrors:Number(v.coverErrors)||0,coverBudget:!!v.coverBudget};
}
async function load(scope){
 try{await writeQueue;const v=await transaction(['library'],'readonly',tx=>tx.objectStore('library').get('current'));if(valid(v,scope))return {...clean(v),persisted:true};}catch(_){}
 // Legacy localStorage fallback (small index); keep it until a successful save.
 try{const v=JSON.parse(localStorage.getItem(CACHE)||'null');if(valid(v,scope))return {...clean(v),partial:true};}catch(_){}
 return empty();
}
async function save(scope,data){
 return serial(async()=>{
  try{
   const sizes={};for(const [k,v] of Object.entries(data.covers||{}))if(isCover(v))sizes[k]=coverBytes(v);
   const entry={...data,scope,coverSizes:sizes};delete entry.covers;delete entry.persisted;
   await transaction(['library','covers'],'readwrite',tx=>{
    const covers=tx.objectStore('covers');covers.clear();
    for(const [k,v] of Object.entries(data.covers||{}))if(isCover(v))covers.put(v,[scope,k]);
    return tx.objectStore('library').put(entry,'current');
   });
   data.coverSizes=sizes;data.persisted=true;data.covers={};
   try{localStorage.removeItem(CACHE);}catch(_){}
   return true;
  }catch(_){return false;}
 });
}
async function clear(){
 return serial(async()=>{
  try{await transaction(['library','covers'],'readwrite',tx=>{tx.objectStore('covers').clear();return tx.objectStore('library').delete('current');});}
  catch(_){return false;}
  try{localStorage.removeItem(CACHE);}catch(_){}
  return true;
 });
}
function thumbnail(cover){
 return new Promise(resolve=>{
  if(!cover){resolve(null);return;}
  let url=null,done=false,timer=null;const im=new Image();
  function finish(v){if(done)return;done=true;clearTimeout(timer);im.onload=im.onerror=null;if(url)URL.revokeObjectURL(url);resolve(v);}
  try{url=URL.createObjectURL(new Blob([cover.bytes],{type:cover.mime}));im.onerror=()=>finish(null);
   im.onload=()=>{try{const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h||w*h>24000000){finish(null);return;}
    const canvas=document.createElement('canvas'),scale=Math.min(1,320/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#111';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/jpeg',.72);finish(data.startsWith('data:image/jpeg;base64,')&&data.length<=80000?data:null);
   }catch(_){finish(null);}};timer=setTimeout(()=>finish(null),3000);im.src=url;
  }catch(_){finish(null);}
 });
}
async function timed(signal,fn){
 const ctl=new AbortController(),abort=()=>ctl.abort();if(signal.aborted)ctl.abort();else signal.addEventListener('abort',abort);
 const t=setTimeout(abort,20000);try{return await fn(ctl.signal);}finally{clearTimeout(t);signal.removeEventListener('abort',abort);}
}
function fingerprint(item){return item.etag?'e:'+item.etag:item.modified?'m:'+item.modified+':'+item.size:'';}
async function scan(dav,scope,previous,signal,progress){
 const result=empty();const old=new Map(previous.tracks.map(t=>[t.href,t]));
 const queue=[scope],scheduled=new Set(queue),files=new Set();let cursor=0,coverBytes=0,rangeDisabled=false;
 const oldSources=previous.coverSources||{},oldCovers=previous.covers||{};
 function addCover(k,data,item){
  if(!data||result.covers[k]||typeof data!=='string'||!data.startsWith('data:image/jpeg;base64,'))return;
  if(coverBytes+data.length*2>MAX_COVER_BYTES){result.coverBudget=true;return;}
  result.covers[k]=data;result.coverSources[k]={href:item.href,stamp:fingerprint(item)};coverBytes+=data.length*2;
 }
 async function reuseCover(k,item){
  const src=oldSources[k];const stamp=fingerprint(item);
  if(src&&stamp&&src.href===item.href&&src.stamp===stamp&&!result.covers[k]){const data=oldCovers[k]||(previous.persisted?await getCover(scope,k):null);if(!signal.aborted)addCover(k,data,item);}
 }
 while(cursor<queue.length&&!signal.aborted&&!result.limit){
  const url=queue[cursor++];result.dirs++;
  let items;
  try{items=await timed(signal,s=>dav.list(url,s,true));}
  catch(e){if(signal.aborted)break;if(url===scope)throw e;result.dirErrors=(result.dirErrors||0)+1;result.failed++;result.partial=true;progress(result,result.dirs);continue;}
  if(signal.aborted)break;
  const parent=decodeURIComponent(url.replace(/\/$/,'').split('/').pop()||'');
  const tracks=[],art=[];
  for(const item of items){
   if(!item.href.startsWith(scope))continue;
   if(item.dir){
    if(!scheduled.has(item.href)){if(scheduled.size<MAX_DIRS){scheduled.add(item.href);queue.push(item.href);}else{result.partial=true;result.dirLimit=true;}}
    continue;
   }
   if(item.artwork){art.push(item);continue;}
   if(files.has(item.href))continue;files.add(item.href);
   if(result.tracks.length+tracks.length>=MAX_TRACKS){result.partial=true;result.limit='Titellimit';break;}
   tracks.push(item);
  }
  const folderKeys=new Set();
  // Preseed validated artwork for unchanged tracks before parallel metadata reads.
  for(const item of tracks){
   const cached=old.get(item.href),stamp=fingerprint(item);
   if(cached&&stamp&&stamp===fingerprint(cached)&&cached.size===item.size)await reuseCover(key(cached),item);
  }
  let next=0;
  async function worker(){
   while(!signal.aborted&&next<tracks.length){
    const item=tracks[next++],cached=old.get(item.href),stamp=fingerprint(item);
    const unchanged=!!(cached&&!cached.fallback&&stamp&&stamp===fingerprint(cached)&&cached.size===item.size);
    let record=unchanged?{...cached}:null,tag=null;
    const needsTag=!unchanged||(!result.covers[key(cached)]&&(!cached.embeddedChecked||cached.hasEmbedded));
    if(needsTag&&!rangeDisabled){
     try{tag=await timed(signal,s=>dav.metadata(item,s));}
     catch(e){if(signal.aborted)return;result.tagErrors=(result.tagErrors||0)+1;result.failed++;if(/keine Byte-Range/.test(e.message||''))rangeDisabled=true;}
    }else if(needsTag&&rangeDisabled){result.tagErrors=(result.tagErrors||0)+1;result.failed++;}
    if(signal.aborted)return;
    if(tag||!record){record=trackRecord(item,tag,parent);record.fallback=!tag;record.embeddedChecked=!!tag;record.hasEmbedded=!!(tag&&tag.cover);}
    const k=key(record);folderKeys.add(k);result.tracks.push(record);
    if(tag&&tag.cover&&!result.covers[k]&&!result.coverBudget){const thumb=await thumbnail(tag.cover);if(!signal.aborted)addCover(k,thumb,item);}
    if(result.tracks.length%20===0)progress(result,result.dirs);
   }
  }
  await Promise.all(Array.from({length:Math.min(WORKERS,tracks.length)},worker));
  if(signal.aborted)break;
  // Prefer embedded artwork; otherwise use the folder's existing JPEG/PNG.
  art.sort((a,b)=>{const score=x=>/^(cover|front)\./i.test(x.name)?0:/^folder\./i.test(x.name)?1:2;return score(a)-score(b)||compare(a.name,b.name);});
  for(const item of art){
   const missing=[...folderKeys].filter(k=>!result.covers[k]);
   if(!missing.length||result.coverBudget)break;
   for(const k of missing)await reuseCover(k,item);
   const remaining=missing.filter(k=>!result.covers[k]);if(!remaining.length)break;
   try{const cover=await timed(signal,s=>dav.artwork(item,s));if(signal.aborted)break;const thumb=await thumbnail(cover);if(signal.aborted)break;for(const k of remaining)addCover(k,thumb,item);if(thumb)break;}
   catch(e){if(signal.aborted)break;result.coverErrors=(result.coverErrors||0)+1;}
  }
  progress(result,result.dirs);
 }
 if(result.dirLimit){result.limit=result.limit?result.limit+' / Ordnerlimit':'Ordnerlimit';}
 result.partial=result.partial||signal.aborted||cursor<queue.length;
 return result;
}
async function storeCover(scope,data,k,thumb,item){
 if(!isCover(thumb)||!item||!item.href.startsWith(scope)||data.coverSizes[k]||data.covers[k])return false;
 const size=coverBytes(thumb),used=data.persisted?Object.values(data.coverSizes||{}).reduce((n,v)=>n+(Number(v)||0),0):Object.values(data.covers||{}).filter(isCover).reduce((n,v)=>n+coverBytes(v),0);
 if((used+size)*8/3>MAX_COVER_BYTES)return false;
 const source={href:item.href,stamp:fingerprint(item)};
 if(!data.persisted){data.covers[k]=thumb;data.coverSources[k]=source;return true;}
 return serial(async()=>{
  let changed=false;
  try{await transaction(['library','covers'],'readwrite',tx=>{
   const lib=tx.objectStore('library'),req=lib.get('current');
   req.onsuccess=()=>{const current=req.result;
    if(!valid(current,scope)||!current.tracks.some(t=>key(t)===k)||(current.coverSizes||{})[k])return;
    current.coverSizes={...(current.coverSizes||{}),[k]:size};
    current.coverSources={...(current.coverSources||{}),[k]:source};
    tx.objectStore('covers').put(thumb,[scope,k]);lib.put(current,'current');changed=true;
   };
  });if(changed){data.coverSizes[k]=size;data.coverSources[k]=source;}return changed;}catch(_){return false;}
 });
}
function normalize(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss');}
function initial(s){const c=normalize(s).replace(/^[^a-z0-9]+/,'').charAt(0);return /^[a-z]$/.test(c)?c.toUpperCase():'#';}
function matches(primary,fields,query,letter){const tokens=normalize(query).trim().split(/\s+/).filter(Boolean),hay=normalize([primary,...fields].join(' '));return (!letter||initial(primary)===letter)&&tokens.every(t=>hay.includes(t));}
g.MusicLibrary={root,pathParts,key,trackRecord,group,load,save,clear,scan,thumbnail,empty,getCover,stats,matches,initial,normalize,storeCover};
})(globalThis);
