(function(){'use strict';const $=id=>document.getElementById(id);const KEY='nc-music-login-v1';let dav=null,stack=[],items=[],selected=null,playlist=[],generation=0,loadController=null,listController=null,loginController=null,qrController=null;let shuffle=false,repeat='off',order=[],coverURL=null;
const PREF='nc-music-preferences-v1';let prefs={};try{prefs=JSON.parse(localStorage.getItem(PREF)||'{}')||{};}catch(_){}
function savePrefs(){try{localStorage.setItem(PREF,JSON.stringify(prefs));}catch(_){}}
let musicPath=typeof prefs.musicPath==='string'?prefs.musicPath:'/Music',musicRoot=null,view='folders',albumKey=null,artistKey=null,library=MusicLibrary.empty(),scanController=null,libraryEpoch=0,libraryPage=0;const PAGE_SIZE=60;let coverCache=new Map(),coverObserver=null,coverEpoch=0,storageEpoch=0,clearing=false;let grouped=MusicLibrary.group([]),groupedFor=null,sortedTracks=[];
let collections=MusicCollections.empty(),collectionMode='tracks',listId=null,playlistTarget=null,playlistDialogFocus=null,fullPlayer=false,oled=false,oledFocus=null;
function currentRecord(){return selected&&(library.tracks.find(t=>t.href===selected.href)||selected);}
function collectionChange(fn){
 if(!musicRoot)return false;
 const next=MusicCollections.clean(collections,musicRoot);
 try{fn(next);MusicCollections.save(musicRoot,next);collections=next;return true;}
 catch(e){$('collectionMessage').textContent=err(e);status('Sammlung: '+err(e));return false;}
}
function loadCollections(){collections=MusicCollections.load(musicRoot);listId=null;updateCollectionControls();}
function markLabel(type,value){return collections[type].includes(value)?'★':'☆';}
function favorite(type,value){
 if(!value)return;
 if(collectionChange(d=>MusicCollections.toggle(d,type,value))){updateCollectionControls();if(view!=='folders')renderLibrary();}
}
function updateCollectionControls(){
 const t=currentRecord(),valid=!!(t&&musicRoot&&MusicCollections.validTrack(t.href,musicRoot));
 $('favoriteTrack').disabled=!valid;$('favoriteTrack').textContent=valid?markLabel('tracks',t.href)+' Titel':'☆ Titel';
 $('addPlaylist').disabled=!valid;
 $('randomAll').disabled=!library.tracks.length;
}
function collectionAction(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
function rowWithAction(parent,main,actions){const row=document.createElement('div');row.className='collection-row';row.append(main,...actions);parent.append(row);}
function favoriteButton(type,value){const b=collectionAction(markLabel(type,value),()=>{favorite(type,value);const replacement=Array.from($('items').querySelectorAll('.favorite-small')).find(x=>x.dataset.favorite===type+':'+value);if(replacement)replacement.focus({preventScroll:true});else {const nav=document.querySelector('.nav-button.active');if(nav)nav.focus();}});b.dataset.favorite=type+':'+value;b.className='favorite-small';b.setAttribute('aria-label',type==='albums'?'Album-Favorit':'Interpreten-Favorit');b.setAttribute('aria-pressed',String(collections[type].includes(value)));return b;}
function collectionTracks(tracks,parent,edit){
 const visible=pageSlice(tracks),focused=document.activeElement&&document.activeElement.dataset.href;
 for(const item of visible){
  const b=document.createElement('button');b.type='button';b.className='entry'+(selected&&selected.href===item.href?' active':'');b.dataset.href=item.href;b.textContent=item.title+' — '+item.artist;b.onclick=()=>selectTrack(item,tracks);
  if(edit){rowWithAction(parent,b,[collectionAction('↑',()=>editPlaylist(item.href,1)),collectionAction('↓',()=>editPlaylist(item.href,-1)),collectionAction('×',()=>editPlaylist(item.href,0))]);}else parent.append(b);if(focused===item.href)b.focus({preventScroll:true});
 }
}
function editPlaylist(href,delta){if(!listId)return;if(collectionChange(d=>delta?MusicCollections.move(d,listId,href,-delta):MusicCollections.remove(d,listId,href)))renderLibrary();}
function openPlaylistDialog(hrefs){
 if(!musicRoot)return;playlistDialogFocus=document.activeElement;playlistTarget=hrefs.slice();$('playlistDialog').hidden=false;$('playlistName').value='';$('playlistMessage').textContent='';refreshPlaylistOptions();(collections.lists.length&&playlistTarget.length?$('playlistSelect'):$('playlistName')).focus();
}
function refreshPlaylistOptions(){
 const select=$('playlistSelect');select.replaceChildren();
 for(const l of collections.lists){const o=document.createElement('option');o.value=l.id;o.textContent=l.name;select.append(o);}
 $('playlistAdd').disabled=!collections.lists.length||!playlistTarget||!playlistTarget.length;
}
function closePlaylistDialog(){$('playlistDialog').hidden=true;playlistTarget=null;if(playlistDialogFocus&&playlistDialogFocus.isConnected)playlistDialogFocus.focus();else $('fullPlayer').focus();playlistDialogFocus=null;}
function renderCollections(parent,albums,artists,match){
 $('collectionTools').hidden=!['lists','history'].includes(collectionMode);$('up').disabled=!listId&&!albumKey&&!artistKey;
 $('newList').hidden=collectionMode!=='lists'||!!listId;$('clearHistory').hidden=collectionMode!=='history';$('listManage').hidden=true;
 if(collectionMode==='tracks'||collectionMode==='history'){
  const tracks=MusicCollections.resolve(collectionMode==='history'?collections.history:collections.tracks,library.tracks).filter(t=>match(t.title,[t.artist,t.album,t.name]));
  collectionTracks(tracks,parent,false);
 }else if(collectionMode==='lists'){
  const l=collections.lists.find(x=>x.id===listId);
  if(l){
   $('path').textContent='Wiedergabelisten / '+l.name;$('listManage').hidden=false;$('renameListInput').value=l.name;
   const all=MusicCollections.resolve(l.tracks,library.tracks),tracks=all.filter(t=>match(t.title,[t.artist,t.album,t.name]));
   $('listMissing').textContent=(l.tracks.length-all.length)+' derzeit nicht indizierte Titel';
   collectionTracks(tracks,parent,true);
  }else{
   for(const item of pageSlice(collections.lists.filter(l=>match(l.name,[])))){const b=document.createElement('button');b.className='entry';b.textContent=item.name+' · '+item.tracks.length+' Titel';b.onclick=()=>{listId=item.id;resetFilters();renderLibrary();};parent.append(b);}
  }
 }else if(collectionMode==='artists'&&!artistKey){
  for(const a of pageSlice(artists.filter(a=>collections.artists.includes(a.name)&&match(a.name,[])))){const b=document.createElement('button');b.className='entry';b.textContent=a.name+' · '+a.albums.length+' Alben';b.onclick=()=>{artistKey=a.name;resetFilters();renderLibrary();};rowWithAction(parent,b,[favoriteButton('artists',a.name)]);}
 }else{
  const found=albums.filter(a=>(artistKey?a.artist===artistKey:collections.albums.includes(a.key))&&match(a.name,[a.artist]));
  renderAlbums(parent,pageSlice(found));
 }
}
function renderAlbums(parent,albums){
 parent.classList.add('album-grid');
 for(const a of albums){
  const tile=document.createElement('div');tile.className='album-wrap';
  const b=document.createElement('button');b.type='button';b.className='entry album-tile';
  const art=document.createElement('span');art.className='album-art';art.textContent='♫';renderArt(art,a.key);
  const name=document.createElement('strong');name.textContent=a.name;const who=document.createElement('span');who.textContent=a.artist;const count=document.createElement('small');count.textContent=a.tracks.length+' Titel';
  b.append(art,name,who,count);b.onclick=()=>{albumKey=a.key;resetFilters();renderLibrary();parent.scrollTop=0;};
  tile.append(b,favoriteButton('albums',a.key));parent.append(tile);
 }
}
function randomLibrary(){
 if(!library.tracks.length)return;shuffle=true;prefs.shuffle=true;savePrefs();updateModes();
 const t=library.tracks[Math.floor(Math.random()*library.tracks.length)];selectTrack(t,library.tracks);
}
function setFull(on){
 fullPlayer=on;document.body.classList.toggle('full-player',on);$('fullLabel').textContent=on?'Bibliothek':'Vollbild';$('fullPlayer').setAttribute('aria-label',on?'Zur Bibliothek':'Vollbild');$('fullPlayer').focus();
}
function setOLED(on){activity();
 if(on){oledFocus=document.activeElement;oled=true;$('oledScreen').hidden=false;$('oledScreen').focus();}
 else{oled=false;$('oledScreen').hidden=true;if(oledFocus&&oledFocus.isConnected)oledFocus.focus();else $('oledButton').focus();oledFocus=null;}
}
function moveFocus(key){
 const active=document.activeElement;if(!active||/^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName))return false;
 const all=Array.from(document.querySelectorAll('header button,main button,main input,main select')).filter(b=>!b.disabled&&b.getClientRects().length&&b.getBoundingClientRect().width>0);
 if(!all.includes(active)){const first=document.querySelector('.nav-button.active');if(first&&first.getClientRects().length){first.focus();return true;}return false;}
 const rect=active.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2,horizontal=key==='ArrowLeft'||key==='ArrowRight',sign=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
 let best=null,score=Infinity;
 for(const b of all){if(b===active)continue;const r=b.getBoundingClientRect(),dx=r.left+r.width/2-x,dy=r.top+r.height/2-y;
  const main=(horizontal?dx:dy)*sign,cross=Math.abs(horizontal?dy:dx);if(main<6)continue;
  const aligned=horizontal?r.bottom>rect.top&&r.top<rect.bottom:r.right>rect.left&&r.left<rect.right;
  const rank=main+cross*3+(aligned?0:150);
  if(rank<score){best=b;score=rank;}
 }
 if(!best)return false;best.focus();best.scrollIntoView({block:'nearest',inline:'nearest'});return true;
}
let lastActivity=Date.now(),lastSave=0,resumeEntry=null,coverContext=null,coverController=null,coverBlob=null,coverPreviewURL=null,coverBusy=false;
function activity(){lastActivity=Date.now();}
function remember(){if(prefs.rememberPosition===false||!selected||!player.duration)return;MusicSession.save(musicRoot,currentRecord(),player.position(),player.duration);}
function loadResume(){resumeEntry=prefs.rememberPosition===false?null:MusicSession.load(musicRoot);$('resumeLast').hidden=!resumeEntry||!!(selected&&player.duration);if(resumeEntry)$('resumeLast').title=resumeEntry.title+' · '+fmt(resumeEntry.position);}
function resumeLast(){if(!resumeEntry||!dav)return;remember();const entry=resumeEntry,item=library.tracks.find(t=>t.href===entry.href)||entry;const a=libraryGroups().albums.find(a=>a.tracks.some(t=>t.href===entry.href));playlist=a?a.tracks.slice():[item];selected=item;buildOrder();openTrack(item,entry.position,true);}
function updateIdle(){const now=Date.now(),minutes=MusicSession.idleMinutes(prefs.idleOLED===undefined?0:prefs.idleOLED);if(player.playing&&now-lastSave>=5000){lastSave=now;remember();}
 if(!player.playing){if(!loadController)activity();return;}
 if(minutes&&!oled&&now-lastActivity>=minutes*60000&&['login','storagePanel','playlistDialog','playbackPanel','coverDialog'].every(id=>$(id).hidden)&&!document.hidden)setOLED(true);
}
function renderQueue(parent){
 const i=order.findIndex(t=>selected&&t.href===selected.href);$('path').textContent='Warteschlange · '+order.length+' Titel';
 const rows=order.map((item,index)=>({item,index}));
 for(const {item,index} of pageSlice(rows)){
  const b=collectionAction((index+1)+'. '+(item.title||item.name)+(item.artist?' — '+item.artist:''),()=>openTrack(item));b.className='entry'+(index===i?' active':'');b.dataset.href=item.href;b.dataset.queueIndex=String(index);b.dataset.queueAction='play';
  const up=collectionAction('↑',()=>editQueue(index,-1)),down=collectionAction('↓',()=>editQueue(index,1)),remove=collectionAction('×',()=>editQueue(index,0));
  up.disabled=index===0;down.disabled=index===order.length-1;remove.disabled=index===i;
  for(const [button,action,label] of [[up,'up','Nach oben'],[down,'down','Nach unten'],[remove,'remove','Aus Warteschlange entfernen']]){
   button.dataset.queueIndex=String(index);button.dataset.queueAction=action;button.setAttribute('aria-label',label);
  }
  rowWithAction(parent,b,[up,down,remove]);
 }
}
function editQueue(index,delta){
 const item=order[index],result=MusicSession.editQueue(order,index,delta,selected&&selected.href);
 if(!result)return;
 order=result.order;playlist=order.slice();
 if(result.index>=0)libraryPage=Math.floor(result.index/PAGE_SIZE);
 renderLibrary();
 const parent=$('items'),action=delta<0?'up':delta>0?'down':'play';
 const buttons=Array.from(parent.querySelectorAll('[data-queue-index]')).filter(b=>Number(b.dataset.queueIndex)===result.index);
 const focus=buttons.find(b=>b.dataset.queueAction===action&&!b.disabled)||buttons.find(b=>b.dataset.queueAction==='play');
 if(focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest',inline:'nearest'});}
 else{const nav=document.querySelector('.nav-button.active');if(nav)nav.focus();}
 libraryNote(delta?'Verschoben: '+(item.title||item.name)+' · Position '+(result.index+1)+' / '+order.length:'Titel aus Warteschlange entfernt.');
}
function resetCoverPreview(){coverBlob=null;$('coverSave').disabled=true;$('coverPreview').hidden=true;$('coverPreview').removeAttribute('src');if(coverPreviewURL){URL.revokeObjectURL(coverPreviewURL);coverPreviewURL=null;}}
function closeCover(){if(coverBusy)return;if(coverController)coverController.abort();coverController=null;resetCoverPreview();coverContext=null;$('coverDialog').hidden=true;const btn=$('findCover');if(!btn.hidden)btn.focus();}
async function startCover(album){
 if(!prefs.externalCovers||!dav||scanController||clearing)return;
 let folder;try{folder=MusicCovers.target(album,musicRoot);if(library.tracks.some(t=>t.href.slice(0,t.href.lastIndexOf('/')+1)===folder&&MusicLibrary.key(t)!==album.key))throw Error('Mehrere Alben teilen sich den Ordner.');}catch(e){libraryNote(err(e));return;}
 if(coverController)coverController.abort();resetCoverPreview();const ctl=new AbortController(),ctx={album,folder,scope:musicRoot,client:dav};coverContext=ctx;coverController=ctl;
 $('coverDialog').hidden=false;$('coverAlbum').textContent=album.artist+' — '+album.name;$('coverDestination').textContent='Ziel: '+decodeURIComponent(new URL(folder).pathname)+'cover.jpg';$('coverResults').replaceChildren();$('coverMessage').textContent='Suche bei MusicBrainz …';$('coverClose').focus();
 const timer=setTimeout(()=>ctl.abort(),20000);
 try{const found=await MusicCovers.search(album,ctl.signal);if(coverContext!==ctx||ctl.signal.aborted)return;
 for(const release of found){const b=collectionAction([release.title,release.artist,release.date,release.country,release.disambiguation].filter(Boolean).join(' · '),()=>chooseCover(ctx,release));b.className='entry';$('coverResults').append(b);}
 $('coverMessage').textContent=found.length?'Ausgabe wählen, um das Cover anzuzeigen.':'Keine passenden Veröffentlichungen gefunden.';
 }catch(e){if(coverContext===ctx)$('coverMessage').textContent='Suche fehlgeschlagen: '+err(e);}finally{clearTimeout(timer);}
}
async function chooseCover(ctx,release){
 if(coverContext!==ctx||coverBusy)return;if(coverController)coverController.abort();resetCoverPreview();const ctl=new AbortController();coverController=ctl;$('coverMessage').textContent='Cover wird geladen …';const timer=setTimeout(()=>ctl.abort(),25000);
 try{const raw=await MusicCovers.preview(release.id,ctl.signal),blob=await MusicCovers.jpeg(raw);if(coverContext!==ctx||ctl.signal.aborted||coverController!==ctl)return;coverBlob=blob;coverPreviewURL=URL.createObjectURL(blob);$('coverPreview').src=coverPreviewURL;$('coverPreview').hidden=false;$('coverMessage').textContent='Vorschau: '+release.title+' · '+release.artist+' — Speichern bestätigen.';$('coverSave').disabled=false;}catch(e){if(coverContext===ctx&&coverController===ctl)$('coverMessage').textContent='Cover nicht verfügbar: '+err(e);}finally{clearTimeout(timer);}
}
async function saveCover(){
 const ctx=coverContext,blob=coverBlob;if(!ctx||!blob||coverBusy||ctx.scope!==musicRoot||ctx.client!==dav||scanController)return;
 coverBusy=true;$('coverSave').disabled=true;$('coverClose').disabled=true;const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),25000);
 try{
  const href=await MusicCovers.upload(ctx.client,ctx.folder,ctx.scope,blob,ctl.signal,ctx.album.tracks);
  $('coverMessage').textContent='cover.jpg in Nextcloud gespeichert.';resetCoverPreview();$('findCover').hidden=true;
  let cached=false;
  try{const items=await ctx.client.list(ctx.folder,ctl.signal,true),item=items.find(x=>x.href===href&&x.artwork);
   if(item&&ctx.scope===musicRoot&&ctx.client===dav&&!ctl.signal.aborted){
    const thumb=await MusicLibrary.thumbnail({bytes:new Uint8Array(await blob.arrayBuffer()),mime:'image/jpeg'});
    if(thumb&&ctx.scope===musicRoot&&ctx.client===dav)cached=await MusicLibrary.storeCover(ctx.scope,library,ctx.album.key,thumb,item);
   }
  }catch(_){}
  if(cached){coverCache.delete(ctx.album.key);$('coverMessage').textContent='cover.jpg in Nextcloud gespeichert; lokaler Cover-Cache aktualisiert.';if(view!=='folders')renderLibrary();}
  else $('coverMessage').textContent='cover.jpg in Nextcloud gespeichert. Das Cover wird beim nächsten Bibliotheks-Scan übernommen.';
 }
 catch(e){$('coverMessage').textContent='Speichern fehlgeschlagen: '+err(e);$('coverSave').disabled=false;}
 finally{coverBusy=false;$('coverClose').disabled=false;clearTimeout(timer);}
}
function resetCoverCache(){groupedFor=null;grouped=MusicLibrary.group([]);sortedTracks=[];coverEpoch++;coverCache.clear();if(coverObserver){coverObserver.disconnect();coverObserver=null;}}
async function artworkFor(key){
 const scope=musicRoot,epoch=coverEpoch;
 if(!scope||!key)return null;
 if(library.covers[key])return library.covers[key];
 if(!library.coverSizes[key])return null;
 if(coverCache.has(key)){const v=coverCache.get(key);coverCache.delete(key);coverCache.set(key,v);return v;}
 const v=await MusicLibrary.getCover(scope,key);
 if(epoch!==coverEpoch||scope!==musicRoot)return null;
 if(v){coverCache.set(key,v);if(coverCache.size>12)coverCache.delete(coverCache.keys().next().value);}
 return v;
}
function renderArt(art,key){
 const epoch=coverEpoch;
 async function load(){const data=await artworkFor(key);if(epoch!==coverEpoch||!art.isConnected||!data)return;const image=document.createElement('img');image.alt='';image.src=data;image.onerror=()=>image.remove();art.append(image);}
 if(typeof IntersectionObserver==='function'){
  if(!coverObserver)coverObserver=new IntersectionObserver((entries,observer)=>{for(const entry of entries){if(entry.isIntersecting){observer.unobserve(entry.target);if(entry.target._loadCover)entry.target._loadCover();}}},{root:$('items'),rootMargin:'160px'});
  art._loadCover=load;coverObserver.observe(art);
 }else load();
}
function libraryGroups(){if(groupedFor!==library.tracks){groupedFor=library.tracks;grouped=MusicLibrary.group(library.tracks);sortedTracks=library.tracks.slice().sort((a,b)=>a.title.localeCompare(b.title,'de',{numeric:true,sensitivity:'base'})||a.artist.localeCompare(b.artist,'de'));}return grouped;}
function resetFilters(){$('search').value='';$('letter').value='';libraryPage=0;}
function filterChanged(){libraryPage=0;renderLibrary();$('items').scrollTop=0;}
function cancelScan(){if(scanController){scanController.abort();scanController=null;}$('scan').textContent='Bibliothek scannen';$('scan').disabled=false;}
async function readLibrary(){
 const epoch=++libraryEpoch,scope=musicRoot;resetCoverCache();library=MusicLibrary.empty();libraryPage=0;libraryNote('');
 loadCollections();loadResume();const loaded=await MusicLibrary.load(scope);
 if(epoch!==libraryEpoch||scope!==musicRoot||!dav||scanController)return;
 library=loaded;updateCollectionControls();libraryNote(loaded.tracks.length?loaded.tracks.length+' Titel im lokalen Index'+(loaded.partial?' · vorheriger Scan unvollständig':'')+' · zum Aktualisieren scannen':'');
 if(view!=='folders')renderLibrary();
}
function pageSlice(list){
 const pages=Math.max(1,Math.ceil(list.length/PAGE_SIZE));libraryPage=Math.min(libraryPage,pages-1);
 $('pages').hidden=pages<=1;$('pagePrevious').disabled=libraryPage===0;$('pageNext').disabled=libraryPage+1>=pages;
 $('pageLabel').textContent=(libraryPage+1)+' / '+pages;return list.slice(libraryPage*PAGE_SIZE,(libraryPage+1)*PAGE_SIZE);
}
function changeLibraryPage(delta){libraryPage=Math.max(0,libraryPage+delta);renderLibrary();$('items').scrollTop=0;}

function resetLibraryView(){view='folders';albumKey=null;artistKey=null;listId=null;resetFilters();updateTabs();}
function updateTabs(){document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===view&&(view!=='collections'||b.dataset.collection===collectionMode);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});$('reload').hidden=view!=='folders';$('scan').hidden=view==='folders'||view==='queue';$('filters').hidden=view==='folders'||view==='queue'||!!albumKey;$('collectionTools').hidden=view!=='collections'||!['lists','history'].includes(collectionMode);$('albumActions').hidden=true;$('listManage').hidden=true;$('deleteListConfirm').hidden=true;if(view==='folders'){$('pages').hidden=true;}}
function restoreLibraryView(){const saved=MusicSession.loadView(musicRoot);collectionMode=saved.collection;setView(saved.view);}
function setView(v){if(!dav)return;cancelList();view=v;MusicSession.saveView(musicRoot,view,collectionMode);albumKey=null;artistKey=null;listId=null;resetFilters();updateTabs();if(v==='folders'){if(coverObserver){coverObserver.disconnect();coverObserver=null;}list();}else renderLibrary();$('items').scrollTop=0;}
function libraryNote(message){$('libraryStatus').textContent=message||'';}
function selectTrack(item,tracks){remember();playlist=tracks.slice();selected=item;buildOrder();openTrack(item,0,true);}
function renderLibrary(){
 if(view==='folders')return;
 const {albums,artists}=libraryGroups(),parent=$('items');
 if(coverObserver){coverObserver.disconnect();coverObserver=null;}
 const query=$('search').value,letter=$('letter').value;
 const match=(primary,fields)=>MusicLibrary.matches(primary,fields,query,letter);
 $('filters').hidden=!!albumKey||view==='queue';
 const focused=document.activeElement&&document.activeElement.dataset.href;
 parent.replaceChildren();parent.classList.remove('album-grid');$('pages').hidden=true;$('albumActions').hidden=true;$('collectionTools').hidden=view!=='collections'||!!albumKey;$('listManage').hidden=true;$('deleteListConfirm').hidden=true;
 $('up').disabled=!albumKey&&!artistKey&&!listId;
 $('path').textContent=view==='collections'?({tracks:'Lieblingstitel',albums:'Lieblingsalben',artists:'Lieblingsinterpreten',lists:'Wiedergabelisten',history:'Zuletzt gespielt'})[collectionMode]:({albums:'Alben',artists:'Interpreten',tracks:'Titel',queue:'Warteschlange'})[view]||'';
 if(artistKey)$('path').textContent+=' / '+artistKey;
 const album=albums.find(a=>a.key===albumKey);
 if(album){
   $('path').textContent+=' / '+album.name;
   $('albumActions').hidden=false;$('favoriteAlbum').textContent=markLabel('albums',album.key)+' Album';$('favoriteArtist').textContent=markLabel('artists',album.artist)+' Interpret';
   $('favoriteAlbum').onclick=()=>favorite('albums',album.key);$('favoriteArtist').onclick=()=>favorite('artists',album.artist);
   $('addAlbum').onclick=()=>openPlaylistDialog(album.tracks.map(t=>t.href));$('findCover').hidden=!prefs.externalCovers||!!library.coverSizes[album.key]||!!library.covers[album.key];$('findCover').onclick=()=>startCover(album);
   for(const item of album.tracks){const b=document.createElement('button');b.type='button';b.className='entry'+(selected&&selected.href===item.href?' active':'');b.dataset.href=item.href;
     const number=document.createElement('span');number.textContent=item.track?item.track.split('/')[0]:'♫';
     const name=document.createElement('span');name.textContent=item.title;b.append(number,name);b.onclick=()=>selectTrack(item,album.tracks);parent.append(b);if(focused===item.href)b.focus({preventScroll:true});}
   return;
 }
 if(view==='queue'){renderQueue(parent);}
 else if(view==='collections'){renderCollections(parent,albums,artists,match);if(focused){const next=Array.from(parent.querySelectorAll('.entry')).find(b=>b.dataset.href===focused);if(next)next.focus({preventScroll:true});}}
 else if(view==='tracks'){
   const filtered=sortedTracks.filter(t=>match(t.title,[t.artist,t.album,t.albumArtist,t.name]));
   for(const item of pageSlice(filtered)){const b=document.createElement('button');b.type='button';b.className='entry'+(selected&&selected.href===item.href?' active':'');b.dataset.href=item.href;const detail=document.createElement('span');detail.textContent=item.title+' — '+item.artist;b.append(detail);b.onclick=()=>selectTrack(item,filtered);parent.append(b);if(focused===item.href)b.focus({preventScroll:true});}
 }else if(view==='artists'&&!artistKey){
   for(const artist of pageSlice(artists.filter(a=>match(a.name,[])))){const b=document.createElement('button');b.type='button';b.className='entry';b.textContent=artist.name+' · '+artist.albums.length+' Alben';b.onclick=()=>{artistKey=artist.name;resetFilters();renderLibrary();parent.scrollTop=0;};rowWithAction(parent,b,[favoriteButton('artists',artist.name)]);}
 }else{
   renderAlbums(parent,pageSlice(albums.filter(a=>(!artistKey||a.artist===artistKey)&&match(a.name,[a.artist]))));
 }
 if(!parent.children.length){const p=document.createElement('p');p.className='empty-library';p.textContent=view==='queue'?'Keine Titel in der Warteschlange.':view==='collections'?'Keine passenden Einträge in dieser Sammlung.':library.tracks.length?'Keine passenden Einträge.':scanController?'Bibliothek wird gescannt …':'Noch keine Musikbibliothek. Bitte „Bibliothek scannen“ wählen.';parent.append(p);}
}
async function scanLibrary(){
 if(!dav||!musicRoot||clearing)return;
 if(scanController){cancelScan();libraryNote('Scan abgebrochen. Bisheriger Index bleibt erhalten.');if(view!=='folders')renderLibrary();return;}
 const ctl=new AbortController(),client=dav,scope=musicRoot;++libraryEpoch;scanController=ctl;$('scan').textContent='Scan abbrechen';libraryNote('Musikordner wird gescannt …');
 try{
  const result=await MusicLibrary.scan(client,scope,library,ctl.signal,(data,dirs)=>{if(scanController===ctl)libraryNote(data.tracks.length+' Titel · '+dirs+' Ordner geprüft …');});
  if(scanController!==ctl||ctl.signal.aborted||dav!==client||musicRoot!==scope)return;
  resetCoverCache();library=result;updateCollectionControls();$('scan').disabled=true;$('scan').textContent='Index speichern …';const saved=await MusicLibrary.save(scope,result);
  if(scanController!==ctl||ctl.signal.aborted||dav!==client||musicRoot!==scope)return;
  libraryNote(result.tracks.length+' Titel · '+MusicLibrary.group(result.tracks).albums.length+' Alben · '+result.dirs+' Ordner · '+(saved?Object.keys(result.coverSizes).length:Object.keys(result.covers).length)+' Cover'+(result.dirErrors?' · '+result.dirErrors+' Ordnerfehler':'')+(result.tagErrors?' · '+result.tagErrors+' Tag-Lesefehler':'')+(result.coverErrors?' · '+result.coverErrors+' Coverfehler':'')+(result.partial?' · Scan unvollständig'+(result.limit?' ('+result.limit+')':''):' · Scan abgeschlossen')+(result.coverBudget?' · Cover-Speichergrenze erreicht':'')+(saved?'':' · Cache nur für diese Sitzung'));
  if(view!=='folders'){if(albumKey&&!MusicLibrary.group(result.tracks).albums.some(a=>a.key===albumKey))albumKey=null;if(artistKey&&!MusicLibrary.group(result.tracks).artists.some(a=>a.name===artistKey))artistKey=null;renderLibrary();}
 }catch(e){if(scanController===ctl)libraryNote('Scan fehlgeschlagen: '+err(e));}
 finally{if(scanController===ctl){scanController=null;$('scan').textContent='Bibliothek scannen';$('scan').disabled=false;}}
}
function libraryBack(){resetFilters();if(albumKey){albumKey=null;renderLibrary();}else if(artistKey){artistKey=null;renderLibrary();}else if(listId){listId=null;renderLibrary();}$('items').scrollTop=0;}
function applyMusicPath(){
 const path=$('musicPath').value.trim();try{MusicLibrary.pathParts(path);}catch(e){$('loginStatus').textContent=err(e);return;}
 musicPath=path; prefs.musicPath=path;savePrefs();$('loginStatus').textContent='Musikordner gespeichert.';if(!dav)return;
 cancelScan();cancelTrack();cancelList();musicRoot=MusicLibrary.root(dav,musicPath);stack=[];resetLibraryView();readLibrary();restoreLibraryView();
}
function mib(n){return (n/1048576).toFixed(2)+' MiB';}
async function storageInfo(){
 const token=++storageEpoch,s=MusicLibrary.stats(library);
 $('storeTracks').textContent=s.tracks+' Titel · '+s.albums+' Alben · '+s.covers+' Cover';
 $('storeMeta').textContent=mib(s.metadataBytes)+' (geschätzt)';
 $('storeCovers').textContent=mib(s.coverBytes)+' (JPEG-Nutzdaten)';
 $('storeMode').textContent=s.persisted?'IndexedDB':'Nur Sitzungsindex / noch kein Cache';
 $('storeUsage').textContent='Wird ermittelt …';
 try{
  if(!navigator.storage||!navigator.storage.estimate)throw Error('nicht verfügbar');
  const v=await navigator.storage.estimate();if(token!==storageEpoch)return;
  $('storeUsage').textContent=Number.isFinite(v.usage)&&Number.isFinite(v.quota)?mib(v.usage)+' belegt / '+mib(v.quota)+' Quota (App-Origin, Schätzung)':'Keine verwertbare Quota-Angabe';
 }catch(_){if(token===storageEpoch)$('storeUsage').textContent='webOS stellt keine Quota-Angabe bereit.';}
}
$('storageOpen').onclick=()=>{$('storagePanel').hidden=false;$('clearConfirm').hidden=true;$('storageMessage').textContent='';storageInfo();};
$('storageClose').onclick=()=>{if(clearing)return;++storageEpoch;$('storagePanel').hidden=true;$('storageOpen').focus();};
$('storageRefresh').onclick=storageInfo;
$('storageClear').onclick=()=>{$('clearConfirm').hidden=false;};
$('clearCancel').onclick=()=>{$('clearConfirm').hidden=true;};
$('clearYes').onclick=async()=>{
 if(clearing)return;
 if(scanController&&$('scan').disabled){$('storageMessage').textContent='Index wird gerade gespeichert. Danach erneut versuchen.';return;}
 clearing=true;$('clearYes').disabled=true;cancelScan();++libraryEpoch;resetCoverCache();
 try{const ok=await MusicLibrary.clear();if(!ok){$('storageMessage').textContent='Cache konnte nicht zuverlässig gelöscht werden.';return;}
 library=MusicLibrary.empty();updateCollectionControls();albumKey=null;artistKey=null;resetFilters();libraryNote('Lokaler Index gelöscht.');if(view!=='folders')renderLibrary();
 $('clearConfirm').hidden=true;$('storageMessage').textContent='Lokaler Bibliotheks-Cache gelöscht. Favoriten, Listen, Verlauf und Nextcloud-Dateien bleiben unverändert.';storageInfo();
 }finally{clearing=false;$('clearYes').disabled=false;}
};
const player=new MusicAudio(()=>{update();advanceOnEnd();});
function clearMetadata(){if(coverURL){URL.revokeObjectURL(coverURL);coverURL=null;}$('cover').removeAttribute('src');$('cover').hidden=true;$('coverFallback').hidden=false;$('artist').textContent='';$('album').textContent='';$('details').textContent='';}
function showMetadata(item,tag){clearMetadata();$('track').textContent=tag.title||item.name.replace(/\.mp3$/i,'');$('artist').textContent=tag.artist||'Unbekannter Interpret';$('album').textContent=tag.album||'';$('details').textContent=[tag.year,tag.genre,tag.track?'Track '+tag.track:''].filter(Boolean).join(' · ');if(tag.cover){coverURL=URL.createObjectURL(new Blob([tag.cover.bytes],{type:tag.cover.mime}));$('cover').src=coverURL;$('cover').hidden=false;$('coverFallback').hidden=true;}else{const record=library.tracks.find(t=>t.href===item.href);const token=generation;if(record)artworkFor(MusicLibrary.key(record)).then(cached=>{if(token!==generation||!cached)return;$('cover').src=cached;$('cover').hidden=false;$('coverFallback').hidden=true;});}}
$('cover').onerror=()=>{$('cover').hidden=true;$('coverFallback').hidden=false;};
function buildOrder(){order=playlist.slice();if(shuffle){const current=selected?order.findIndex(x=>x.href===selected.href):-1;if(current>=0){order.splice(current,1);for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}order.unshift(selected);}else{for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}}}}
function updateModes(){$('shuffle').setAttribute('aria-label',shuffle?'Zufall: an':'Zufall: aus');$('shuffle').title=shuffle?'Zufall: an':'Zufall: aus';$('shuffle').setAttribute('aria-pressed',String(shuffle));const label='Repeat: '+({off:'aus',all:'alle',one:'Titel'}[repeat]);$('repeat').setAttribute('aria-label',label);$('repeat').title=label;$('repeat').setAttribute('aria-pressed',String(repeat!=='off'));$('repeatOne').hidden=repeat!=='one';}
function advanceOnEnd(){if(repeat==='one'&&player.duration){player.play().then(update).catch(e=>status('Wiedergabefehler: '+err(e)));return;}if(!adjacent(1,true))status('Wiedergabeliste beendet.');}
const fmt=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');const err=e=>e&&e.message?e.message:String(e);function status(s){$('status').textContent=s;}function update(){const d=player.duration;$('time').textContent=fmt(player.position())+' / '+fmt(d);$('seek').disabled=!d;if(document.activeElement!==$('seek'))$('seek').value=d?Math.round(player.position()/d*1000):0;$('play').disabled=!d;$('playIcon').hidden=player.playing;$('pauseIcon').hidden=!player.playing;$('play').setAttribute('aria-label',player.playing?'Pause':'Abspielen');}
function cancelTrack(){remember();generation++;if(loadController)loadController.abort();loadController=null;player.clear();selected=null;playlist=[];order=[];updateCollectionControls();clearMetadata();$('track').textContent='Kein Titel gewählt';loadResume();update();}
function cancelList(){if(listController)listController.abort();listController=null;}
async function list(){if(!dav)return;cancelList();const ctl=new AbortController();listController=ctl;const timer=setTimeout(()=>ctl.abort(),20000);const path=stack.length?stack[stack.length-1].href:musicRoot||dav.root;$('path').textContent='/'+[...MusicLibrary.pathParts(musicRoot===dav.root?'':musicPath),...stack.map(i=>i.name)].join('/');$('up').disabled=!stack.length;$('items').replaceChildren();items=[];try{const found=await dav.list(path,ctl.signal);if(listController!==ctl||ctl.signal.aborted||view!=='folders')return;items=found;render();if(!items.length){const p=document.createElement('p');p.textContent='Keine MP3-Dateien oder Unterordner.';$('items').append(p);}}catch(e){if(listController===ctl&&view==='folders'){status('Ordnerfehler: '+err(e));libraryNote('Musikordner nicht erreichbar. Prüfe den Pfad unter Verbindung.');}}finally{clearTimeout(timer);}}
function render(){if(view!=='folders'){renderLibrary();return;}$('items').classList.remove('album-grid');const focus=document.activeElement&&document.activeElement.dataset.href;$('items').replaceChildren();for(const item of items){const b=document.createElement('button');b.className='entry'+(selected&&selected.href===item.href?' active':'');b.dataset.href=item.href;const symbol=document.createElement('span');symbol.textContent=item.dir?'▣':'♫';const name=document.createElement('span');name.textContent=item.name;b.append(symbol,name);b.onclick=()=>{if(item.dir){stack.push(item);list();}else{selectTrack(item,items.filter(x=>!x.dir));}};$('items').append(b);if(focus===item.href)b.focus({preventScroll:true});}}
async function openTrack(item,position=0,alreadySaved=false){if(!dav)return;if(!alreadySaved)remember();const token=++generation;if(loadController)loadController.abort();player.clear();selected=item;updateCollectionControls();clearMetadata();$('track').textContent=item.title||item.name;update();render();const ctl=new AbortController();loadController=ctl;const timer=setTimeout(()=>ctl.abort(),90000);try{await player.unlock();if(token!==generation)return;status('Lade MP3 …');const data=await dav.download(item,ctl.signal,(bytes,total)=>{if(token===generation)status('Download: '+(bytes/1048576).toFixed(1)+' MiB'+(total?' / '+(total/1048576).toFixed(1)+' MiB':''));});if(token!==generation)return;try{showMetadata(item,MusicID3.read(data));}catch(_){$('track').textContent=item.name;}status('MP3 wird über Web Audio decodiert …');const decoded=await player.decode(data);if(token!==generation)return;player.setBuffer(decoded);if(position>0)await player.seek(Math.min(position,Math.max(0,decoded.duration-0.5)));if(token!==generation)return;status('Web Audio: '+decoded.sampleRate+' Hz · '+decoded.numberOfChannels+' Kanäle');update();await player.play();if(token===generation){remember();loadResume();if(player.playing&&musicRoot&&MusicCollections.validTrack(item.href,musicRoot)){collectionChange(d=>MusicCollections.record(d,item.href,musicRoot));if(view==='collections'&&collectionMode==='history')renderLibrary();}update();}}catch(e){if(token===generation){status('Wiedergabefehler: '+(e.name||'Fehler')+' – '+err(e));update();}}finally{clearTimeout(timer);if(loadController===ctl)loadController=null;}}
function adjacent(delta,automatic=false){if(!selected||!order.length)return false;const i=order.findIndex(x=>x.href===selected.href);if(i<0)return false;let n=i+delta;if(n<0||n>=order.length){if(repeat!=='all')return false;n=(n+order.length)%order.length;}const target=order[n];if(target){openTrack(target);return true;}return false;}
async function toggle(){try{if(player.playing)player.pause();else await player.play();remember();loadResume();update();}catch(e){status('Audioausgabe: '+err(e));}}
async function connect(c,remember){if(loginController)loginController.abort();const ctl=new AbortController();loginController=ctl;const timer=setTimeout(()=>ctl.abort(),20000);$('loginStatus').textContent='Verbinde …';try{const client=new MusicDAV(c);await client.list(client.root,ctl.signal);if(loginController!==ctl||ctl.signal.aborted)return;cancelScan();cancelTrack();cancelList();dav=client;stack=[];try{musicRoot=MusicLibrary.root(client,musicPath);}catch(_){musicPath='/Music';musicRoot=MusicLibrary.root(client,musicPath);}$('musicPath').value=musicPath;resetLibraryView();readLibrary();if(remember){try{localStorage.setItem(KEY,JSON.stringify(c));}catch(_){status('Speichern der Anmeldung nicht möglich.');}}else localStorage.removeItem(KEY);$('password').value='';$('connection').textContent='Verbunden';$('login').hidden=true;status('Wähle einen MP3-Titel.');restoreLibraryView();}catch(e){if(loginController===ctl){$('login').hidden=false;$('loginStatus').textContent='Verbindung fehlgeschlagen: '+err(e);}}finally{clearTimeout(timer);}}
$('form').onsubmit=e=>{e.preventDefault();connect({url:$('server').value.trim(),user:$('user').value.trim(),password:$('password').value},$('remember').checked);};$('settings').onclick=()=>{$('login').hidden=false;};$('cancel').onclick=()=>{if(loginController)loginController.abort();if(qrController)qrController.abort();$('qrPanel').hidden=true;$('login').hidden=true;};$('logout').onclick=()=>{if(loginController)loginController.abort();if(qrController)qrController.abort();cancelScan();cancelTrack();cancelList();++libraryEpoch;resetCoverCache();MusicLibrary.clear();MusicSession.clear(musicRoot);MusicSession.clearView(musicRoot);resumeEntry=null;$('resumeLast').hidden=true;try{MusicCollections.clear(musicRoot);}catch(_){}collections=MusicCollections.empty();library=MusicLibrary.empty();musicRoot=null;updateCollectionControls();resetLibraryView();libraryNote('');dav=null;stack=[];items=[];localStorage.removeItem(KEY);$('connection').textContent='Nicht verbunden';$('items').replaceChildren();$('password').value='';$('qrPanel').hidden=true;status('Abgemeldet.');};$('up').onclick=()=>{if(view!=='folders'){libraryBack();return;}if(stack.length){stack.pop();list();}};$('reload').onclick=list;$('play').onclick=toggle;$('stop').onclick=()=>{if(loadController){generation++;loadController.abort();loadController=null;}player.stop();remember();loadResume();status('Gestoppt.');update();};$('previous').onclick=()=>adjacent(-1);$('next').onclick=()=>adjacent(1);$('shuffle').onclick=()=>{shuffle=!shuffle;prefs.shuffle=shuffle;savePrefs();buildOrder();updateModes();if(view==='queue')renderLibrary();};$('repeat').onclick=()=>{repeat=({off:'all',all:'one',one:'off'})[repeat];prefs.repeat=repeat;savePrefs();updateModes();};shuffle=prefs.shuffle===true;repeat=['off','all','one'].includes(prefs.repeat)?prefs.repeat:'off';updateModes();$('seek').onchange=async e=>{try{await player.seek(player.duration*Number(e.target.value)/1000);remember();loadResume();update();}catch(x){status(err(x));}};if(typeof prefs.volume==='number'&&Number.isFinite(prefs.volume))$('volume').value=String(Math.max(0,Math.min(100,prefs.volume)));player.setVolume(Number($('volume').value)/100);$('volume').oninput=e=>{player.setVolume(Number(e.target.value)/100);prefs.volume=Number(e.target.value);savePrefs();};$('musicPath').value=musicPath;$('applyMusicPath').onclick=applyMusicPath;$('scan').onclick=scanLibrary;$('favoriteTrack').onclick=()=>{const t=currentRecord();if(t)favorite('tracks',t.href);};$('addPlaylist').onclick=()=>{const t=currentRecord();if(t)openPlaylistDialog([t.href]);};$('randomAll').onclick=randomLibrary;$('resumeLast').onclick=resumeLast;$('queueOpen').onclick=()=>{if(fullPlayer)setFull(false);setView('queue');};$('playbackSettings').onclick=()=>{$('idleOLED').value=String(MusicSession.idleMinutes(prefs.idleOLED===undefined?0:prefs.idleOLED));$('rememberPosition').checked=prefs.rememberPosition!==false;$('externalCovers').checked=!!prefs.externalCovers;$('playbackPanel').hidden=false;$('idleOLED').focus();};$('playbackClose').onclick=()=>{$('playbackPanel').hidden=true;$('playbackSettings').focus();if(view!=='folders')renderLibrary();};$('idleOLED').onchange=e=>{prefs.idleOLED=MusicSession.idleMinutes(e.target.value);savePrefs();activity();};$('rememberPosition').onchange=e=>{prefs.rememberPosition=e.target.checked;savePrefs();if(!prefs.rememberPosition)MusicSession.clear(musicRoot);else remember();loadResume();};$('externalCovers').onchange=e=>{prefs.externalCovers=e.target.checked;savePrefs();};$('coverClose').onclick=closeCover;$('coverSave').onclick=saveCover;setInterval(updateIdle,1000);['keydown','pointermove','pointerdown','wheel','touchstart'].forEach(name=>document.addEventListener(name,activity,{passive:true}));$('fullPlayer').onclick=()=>setFull(!fullPlayer);$('oledButton').onclick=()=>setOLED(true);$('oledScreen').onclick=()=>setOLED(false);$('newList').onclick=()=>openPlaylistDialog([]);$('playlistClose').onclick=closePlaylistDialog;$('playlistCreate').onclick=()=>{let id;if(collectionChange(d=>{id=MusicCollections.create(d,$('playlistName').value);if(playlistTarget&&playlistTarget.length)MusicCollections.add(d,id,playlistTarget,musicRoot);})){refreshPlaylistOptions();$('playlistSelect').value=id;$('playlistMessage').textContent='Wiedergabeliste erstellt.';if(view==='collections')renderLibrary();}else $('playlistMessage').textContent=$('collectionMessage').textContent;};$('playlistAdd').onclick=()=>{if(collectionChange(d=>MusicCollections.add(d,$('playlistSelect').value,playlistTarget||[],musicRoot))){$('playlistMessage').textContent='Titel hinzugefügt.';if(view==='collections')renderLibrary();}else $('playlistMessage').textContent=$('collectionMessage').textContent;};$('renameList').onclick=()=>{if(listId&&collectionChange(d=>MusicCollections.rename(d,listId,$('renameListInput').value)))renderLibrary();};$('deleteList').onclick=()=>{$('deleteListConfirm').hidden=false;};$('deleteListNo').onclick=()=>{$('deleteListConfirm').hidden=true;};$('deleteListYes').onclick=()=>{if(listId&&collectionChange(d=>MusicCollections.deleteList(d,listId))){listId=null;$('deleteListConfirm').hidden=true;renderLibrary();}};$('clearHistory').onclick=()=>{if(collectionChange(d=>{d.history=[];}))renderLibrary();};updateCollectionControls();$('search').oninput=filterChanged;$('letter').onchange=filterChanged;$('clearFilter').onclick=()=>{resetFilters();filterChanged();};$('pagePrevious').onclick=()=>changeLibraryPage(-1);$('pageNext').onclick=()=>changeLibraryPage(1);document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(b.dataset.collection)collectionMode=b.dataset.collection;setView(b.dataset.view);});updateTabs();setInterval(update,250);
// Optional exact login-flow/QR implementation imported from the user's Gallery.
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s);});}
loadScript('js/login-flow.js').then(()=>loadScript('js/qr.js')).then(()=>{$('qrStart').hidden=false;}).catch(()=>{});
$('qrStart').onclick=async()=>{if(qrController)qrController.abort();const ctl=new AbortController();qrController=ctl;$('qrPanel').hidden=false;$('qr').replaceChildren();try{const flow=await NextcloudLoginFlow.start($('server').value.trim(),ctl.signal);if(ctl.signal.aborted)return;$('qr').innerHTML=makeGalleryQR(flow.login);$('loginStatus').textContent='Warte auf Bestätigung …';const c=await NextcloudLoginFlow.poll(flow,ctl.signal);if(ctl.signal.aborted)return;$('qrPanel').hidden=true;$('qr').replaceChildren();$('user').value=c.user;await connect(c,$('remember').checked);}catch(e){if(!ctl.signal.aborted)$('loginStatus').textContent=err(e);}};
$('qrCancel').onclick=()=>{if(qrController)qrController.abort();$('qrPanel').hidden=true;$('qr').replaceChildren();};document.addEventListener('keydown',e=>{if(oled){e.preventDefault();e.stopPropagation();setOLED(false);return;}if(!$('coverDialog').hidden){if(e.key==='Escape'||e.keyCode===461){e.preventDefault();closeCover();}return;}if(!$('playbackPanel').hidden){if(e.key==='Escape'||e.keyCode===461){e.preventDefault();$('playbackClose').click();}return;}if(!$('playlistDialog').hidden){if(e.key==='Escape'||e.key==='Backspace'&&document.activeElement.tagName!=='INPUT'){e.preventDefault();closePlaylistDialog();}return;}if(fullPlayer&&(e.key==='Escape'||e.key==='Backspace'||e.keyCode===461)){e.preventDefault();setFull(false);return;}if(!$('storagePanel').hidden){if(e.key==='Escape'||e.key==='Backspace'){e.preventDefault();$('storageClose').click();}return;}if(document.activeElement===$('search')&&e.key==='Backspace')return;if(!$('login').hidden){if(e.key==='Escape'||e.key==='Backspace'&&document.activeElement.tagName!=='INPUT'){e.preventDefault();$('cancel').click();}return;}if(e.key==='MediaPlayPause'){e.preventDefault();toggle();return;}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&moveFocus(e.key)){e.preventDefault();return;}
if((e.key==='Escape'||e.key==='Backspace'||e.keyCode===461)&&(view==='folders'?stack.length:albumKey||artistKey||listId)){e.preventDefault();$('up').click();}});document.addEventListener('visibilitychange',()=>{if(document.hidden)remember();else activity();});window.addEventListener('pagehide',()=>{remember();cancelScan();cancelTrack();cancelList();if(loginController)loginController.abort();if(qrController)qrController.abort();});try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved&&saved.url&&saved.user&&saved.password){$('server').value=saved.url;$('user').value=saved.user;$('remember').checked=true;connect(saved,true);}else $('login').hidden=false;}catch(_){$('login').hidden=false;}update();})();
