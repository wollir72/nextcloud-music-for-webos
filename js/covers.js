/* On-demand public artwork lookup. Never send DAV credentials to providers. */
(function(g){
'use strict';
const MB='https://musicbrainz.org/ws/2/release/',CAA='https://coverartarchive.org/release/',MAX=4*1024*1024;
let lastSearch=0;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const quote=x=>'"'+String(x).slice(0,512).replace(/[\\"]/g,'\\$&')+'"';
function target(album,scope){
 if(!album||!album.tracks.length||!scope)throw Error('Kein Album gewählt.');
 const folders=new Set();
 for(const t of album.tracks){if(!MusicSession.validHref(t.href,scope))throw Error('Ungültiger Musikpfad.');folders.add(t.href.slice(0,t.href.lastIndexOf('/')+1));}
 if(folders.size!==1)throw Error('Album liegt in mehreren Ordnern. Kein eindeutiger Speicherort.');
 const folder=[...folders][0];if(folder===scope)throw Error('Kein eigener Albumordner.');
 return folder;
}
async function search(album,signal){
 if(Date.now()-lastSearch<1100)throw Error('Bitte Suchanfrage kurz wiederholen.');lastSearch=Date.now();
 const q='release:'+quote(album.name)+' AND artist:'+quote(album.artist);
 const url=MB+'?fmt=json&limit=12&query='+encodeURIComponent(q);
 const r=await fetch(url,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'Accept':'application/json','User-Agent':'NextcloudMusicWebOS/0.5.0 (https://github.com/wollir72/nextcloud-music-webos)'}});
 if(!r.ok)throw Error('MusicBrainz: HTTP '+r.status);
 const data=await r.json();
 return (Array.isArray(data.releases)?data.releases:[]).filter(x=>uuid(x.id)).slice(0,12).map(x=>({id:x.id,title:String(x.title||'').slice(0,512),artist:(x['artist-credit']||[]).map(a=>a.name||a.artist&&a.artist.name||'').join(' / ').slice(0,512),date:String(x.date||''),country:String(x.country||''),disambiguation:String(x.disambiguation||'').slice(0,200)}));
}
function imageType(bytes){return bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)?'image/png':null;}
async function preview(id,signal){
 if(!uuid(id))throw Error('Ungültige MusicBrainz-ID.');
 const r=await fetch(CAA+id+'/front-500',{signal,credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error('Cover Art Archive: HTTP '+r.status);
 if(new URL(r.url).protocol!=='https:')throw Error('Unsichere Cover-Adresse.');
 const size=Number(r.headers.get('content-length'))||0;if(size>MAX)throw Error('Cover zu groß.');
 let bytes;
 if(r.body&&r.body.getReader){const reader=r.body.getReader(),chunks=[];let n=0;try{while(true){const p=await reader.read();if(p.done)break;n+=p.value.length;if(n>MAX){await reader.cancel();throw Error('Cover zu groß.');}chunks.push(p.value);}bytes=new Uint8Array(n);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}}finally{reader.releaseLock();}}
 else{if(!size)throw Error('Covergröße nicht prüfbar.');bytes=new Uint8Array(await r.arrayBuffer());}
 const mime=imageType(bytes);if(!mime||bytes.length>MAX)throw Error('Nur JPEG/PNG bis 4 MiB.');
 return {bytes,mime};
}
async function jpeg(source){
 const url=URL.createObjectURL(new Blob([source.bytes],{type:source.mime}));
 try{return await new Promise((resolve,reject)=>{const im=new Image();const timer=setTimeout(()=>{im.onload=im.onerror=null;reject(Error('Bild konnte nicht decodiert werden.'));},5000);
 im.onerror=()=>{clearTimeout(timer);reject(Error('Ungültiges Bild.'));};
 im.onload=()=>{clearTimeout(timer);try{const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h||w*h>24000000)throw Error('Bildauflösung zu groß.');
 const canvas=document.createElement('canvas'),ratio=Math.min(1,500/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);canvas.toBlob(b=>b&&b.size<=MAX?resolve(b):reject(Error('JPEG-Erstellung fehlgeschlagen.')),'image/jpeg',.9);
 }catch(e){reject(e);}};im.src=url;});}finally{URL.revokeObjectURL(url);}
}
async function upload(dav,folder,scope,blob,signal,tracks){
 if(!folder.startsWith(scope)||folder===scope||!folder.endsWith('/')||new URL(folder).href!==folder)throw Error('Unzulässiger Albumordner.');
 if(!blob||blob.type!=='image/jpeg'||blob.size<1||blob.size>MAX)throw Error('Ungültiges JPEG.');
 const entries=await dav.list(folder,signal,true);
 if(entries.some(x=>x.artwork))throw Error('Im Albumordner liegt bereits ein Cover. Nichts überschrieben.');
 const expected=new Set(tracks.map(t=>t.href));const files=entries.filter(x=>!x.dir&&!x.artwork);if(!files.length||files.some(x=>!expected.has(x.href))||files.length!==expected.size)throw Error('Albumordner stimmt nicht mehr mit dem Index überein. Bitte neu scannen.');
 await dav.request(folder+'cover.jpg','PUT',signal,{'Content-Type':'image/jpeg','If-None-Match':'*'},blob);
 return folder+'cover.jpg';
}
g.MusicCovers={target,search,preview,jpeg,upload,imageType};
})(globalThis);