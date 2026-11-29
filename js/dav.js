(function(g){'use strict';
const XML='<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontenttype/><d:getcontentlength/><d:getetag/><d:getlastmodified/></d:prop></d:propfind>';
const LIMIT=32*1024*1024;
function validateBase(input){const u=new URL(input);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Gültige HTTPS-Serveradresse erforderlich.');return u.href.replace(/\/+$/,'');}
function isWithin(url,root){const u=new URL(url);return !u.username&&!u.password&&!u.search&&!u.hash&&u.href.startsWith(root);}
function text(node,name){const el=node.getElementsByTagNameNS('DAV:',name)[0];return el?el.textContent:'';}
class DAV{
 constructor(credentials){this.base=validateBase(credentials.url);this.root=this.base+'/remote.php/dav/files/'+encodeURIComponent(credentials.user)+'/';this.auth='Basic '+btoa(unescape(encodeURIComponent(credentials.user+':'+credentials.password)));}
 async request(url,method,signal,headers={},body){if(!isWithin(url,this.root))throw Error('Unzulässige Dateiadresse.');const res=await fetch(url,{method,signal,headers:{...headers,Authorization:this.auth},body,credentials:'omit',redirect:'error'});if(!res.ok)throw Error('Nextcloud: HTTP '+res.status);return res;}
 async list(url,signal,includeArtwork=false){const res=await this.request(url,'PROPFIND',signal,{Depth:'1','Content-Type':'application/xml'},XML);const doc=new DOMParser().parseFromString(await res.text(),'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Ungültige WebDAV-Antwort.');const items=[];for(const node of Array.from(doc.getElementsByTagNameNS('DAV:','response'))){let href;try{href=new URL(text(node,'href'),this.base).href;if(!isWithin(href,this.root)||href.replace(/\/$/,'')===url.replace(/\/$/,''))continue;const prop=Array.from(node.getElementsByTagNameNS('DAV:','propstat')).find(p=>/\s2\d\d\s/.test(text(p,'status')));if(!prop)continue;const dir=!!prop.getElementsByTagNameNS('DAV:','collection').length;const name=decodeURIComponent(new URL(href).pathname.replace(/\/$/,'').split('/').pop());if(dir&&!href.endsWith('/'))href+='/';const artwork=!dir&&/^(?:cover|folder|front|album|albumart)(?:[-_ ]?\d+)?\.(?:jpe?g|png)$/i.test(name);if(dir||/\.mp3$/i.test(name)||text(prop,'getcontenttype')==='audio/mpeg'||includeArtwork&&artwork)items.push({href,name,dir,artwork,size:Number(text(prop,'getcontentlength'))||0,etag:text(prop,'getetag'),modified:text(prop,'getlastmodified')});}catch(_){continue;}}return items.sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name,'de',{numeric:true}));}
 async range(item,start,end,signal){
  const count=end-start+1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||count<=0||count>8*1024*1024+10)throw Error('Ungültiger Metadatenbereich.');
  const res=await this.request(item.href,'GET',signal,{Range:'bytes='+start+'-'+end});
  const reject=async message=>{if(res.body&&res.body.cancel)try{await res.body.cancel();}catch(_){}throw Error(message);};
  if(res.status!==206)return reject('Server unterstützt keine Byte-Range-Anfragen.');
  const cr=res.headers.get('content-range');
  if(cr&&!new RegExp('^bytes '+start+'-'+end+'/(?:[0-9]+|\\*)$','i').test(cr))return reject('Unerwarteter Content-Range.');
  const len=Number(res.headers.get('content-length'))||0;
  if(len&&len!==count)return reject('Unerwartete Range-Länge.');
  if(!res.body||!res.body.getReader){
    if(len!==count)throw Error('Range-Länge nicht prüfbar.');
    const data=new Uint8Array(await res.arrayBuffer());if(data.length!==count)throw Error('Unvollständiger Bereich.');return data;
  }
  const reader=res.body.getReader(),out=new Uint8Array(count);let offset=0;
  try{while(true){const part=await reader.read();if(part.done)break;if(offset+part.value.byteLength>count){await reader.cancel();throw Error('Range überschreitet Sollgröße.');}out.set(part.value,offset);offset+=part.value.byteLength;}}
  finally{reader.releaseLock();}
  if(offset!==count)throw Error('Unvollständiger Bereich.');return out;
 }
 async metadata(item,signal){
  if(item.size<10)return null;
  const head=await this.range(item,0,9,signal);
  if(head[0]===73&&head[1]===68&&head[2]===51){
    let length=0;for(let i=6;i<10;i++){if(head[i]&128)return null;length=length*128+head[i];}
    if(length<=8*1024*1024&&length+10<=item.size){
      if(length===0)return MusicID3.read(head);
      return MusicID3.read(await this.range(item,0,length+9,signal));
    }
  }
  if(item.size>=128)return MusicID3.read(await this.range(item,item.size-128,item.size-1,signal));
  return null;
 }
 async artwork(item,signal){
  if(!item.artwork||item.size>4*1024*1024)return null;
  const data=new Uint8Array(await this.download(item,signal,()=>{},4*1024*1024));
  const jpeg=data[0]===255&&data[1]===216&&data[2]===255;
  const png=[137,80,78,71,13,10,26,10].every((x,i)=>data[i]===x);
  return jpeg||png?{mime:jpeg?'image/jpeg':'image/png',bytes:data}:null;
 }
 async download(item,signal,onProgress=()=>{},maxBytes=LIMIT){if(item.size>maxBytes)throw Error('Datei überschreitet das Downloadlimit.');const r=await this.request(item.href,'GET',signal);const size=Number(r.headers.get('content-length'))||0;if(size>maxBytes)throw Error('Datei überschreitet das Downloadlimit.');if(!r.body||!r.body.getReader){if(!size||size>maxBytes)throw Error('Downloadgröße nicht prüfbar.');const data=await r.arrayBuffer();if(data.byteLength>maxBytes||!data.byteLength)throw Error('Ungültige Dateigröße.');return data;}const reader=r.body.getReader();const chunks=[];let total=0;try{while(true){const part=await reader.read();if(part.done)break;total+=part.value.byteLength;if(total>maxBytes){await reader.cancel();throw Error('Datei überschreitet das Downloadlimit.');}chunks.push(part.value);onProgress(total,size||item.size);}}finally{reader.releaseLock();}if(!total)throw Error('Leere Datei.');const all=new Uint8Array(total);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.byteLength;}return all.buffer;}
}
g.MusicDAV=DAV;g.MusicDAVHelpers={validateBase,isWithin};
})(globalThis);
