/* Local, account/music-root scoped collections; no server writes. */
(function(g){
'use strict';
const KEY='nc-music-collections-v1',LIMIT=1500000,MAX_FAV=5000,MAX_LISTS=50,MAX_ITEMS=2000,MAX_HISTORY=100;
const empty=()=>({tracks:[],albums:[],artists:[],lists:[],history:[]});
function unique(values,limit,check){return Array.isArray(values)?[...new Set(values.filter(check))].slice(0,limit):[];}
function validTrack(h,scope){return typeof h==='string'&&h.length<=4096&&h.startsWith(scope)&&!/[?#]/.test(h);}
function clean(data,scope){
 const d=data||{},str=v=>typeof v==='string'&&v.length>0&&v.length<=1100,href=h=>validTrack(h,scope);
 const lists=[],ids=new Set();
 for(const l of Array.isArray(d.lists)?d.lists:[]){
  if(lists.length>=MAX_LISTS)break;
  if(!l||!str(l.id)||ids.has(l.id)||!str(l.name))continue;
  ids.add(l.id);lists.push({id:l.id,name:l.name.slice(0,80),tracks:unique(l.tracks,MAX_ITEMS,href)});
 }
 return {tracks:unique(d.tracks,MAX_FAV,href),albums:unique(d.albums,MAX_FAV,str),artists:unique(d.artists,MAX_FAV,str),lists,history:unique(d.history,MAX_HISTORY,href)};
}
function load(scope){
 if(!scope)return empty();
 try{const all=JSON.parse(localStorage.getItem(KEY)||'[]');const entry=Array.isArray(all)&&all.find(x=>x&&x.scope===scope);return clean(entry&&entry.data,scope);}catch(_){return empty();}
}
function save(scope,data){
 if(!scope)throw Error('Keine verbundene Musikbibliothek.');
 let all=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(all))all=[];
 all=all.filter(x=>x&&x.scope!==scope);all.push({scope,data:clean(data,scope)});
 const json=JSON.stringify(all);if(json.length>LIMIT)throw Error('Lokales Sammlungslimit erreicht.');
 localStorage.setItem(KEY,json);
}
function clear(scope){
 if(!scope)return;
 const all=JSON.parse(localStorage.getItem(KEY)||'[]');
 if(Array.isArray(all))localStorage.setItem(KEY,JSON.stringify(all.filter(x=>x&&x.scope!==scope)));
}
function toggle(data,type,value){
 if(!['tracks','albums','artists'].includes(type)||!value)throw Error('Kein Eintrag gewählt.');
 const a=data[type],i=a.indexOf(value);
 if(i>=0)a.splice(i,1);else{if(a.length>=MAX_FAV)throw Error('Favoritenlimit erreicht.');a.push(value);}
 return i<0;
}
function nameOf(name){const s=String(name||'').trim().slice(0,80);if(!s)throw Error('Bitte einen Namen eingeben.');return s;}
function create(data,name){
 if(data.lists.length>=MAX_LISTS)throw Error('Maximal 50 Wiedergabelisten.');
 const n=nameOf(name);if(data.lists.some(l=>l.name.toLowerCase()===n.toLowerCase()))throw Error('Name bereits vorhanden.');
 const l={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name:n,tracks:[]};data.lists.push(l);return l.id;
}
function get(data,id){const l=data.lists.find(x=>x.id===id);if(!l)throw Error('Wiedergabeliste nicht gefunden.');return l;}
function add(data,id,hrefs,scope){
 const l=get(data,id),extra=unique(hrefs,MAX_ITEMS+1,h=>validTrack(h,scope)).filter(h=>!l.tracks.includes(h));
 if(l.tracks.length+extra.length>MAX_ITEMS)throw Error('Maximal 2.000 Titel pro Wiedergabeliste.');
 l.tracks.push(...extra);return extra.length;
}
function rename(data,id,name){const l=get(data,id),n=nameOf(name);if(data.lists.some(x=>x.id!==id&&x.name.toLowerCase()===n.toLowerCase()))throw Error('Name bereits vorhanden.');l.name=n;}
function remove(data,id,href){const l=get(data,id);l.tracks=l.tracks.filter(h=>h!==href);}
function move(data,id,href,delta){const l=get(data,id),i=l.tracks.indexOf(href),j=i+delta;if(i>=0&&j>=0&&j<l.tracks.length)[l.tracks[i],l.tracks[j]]=[l.tracks[j],l.tracks[i]];}
function deleteList(data,id){data.lists=data.lists.filter(x=>x.id!==id);}
function record(data,href,scope){if(validTrack(href,scope))data.history=[href,...data.history.filter(h=>h!==href)].slice(0,MAX_HISTORY);}
function resolve(hrefs,tracks){const map=new Map(tracks.map(t=>[t.href,t]));return hrefs.map(h=>map.get(h)).filter(Boolean);}
g.MusicCollections={empty,load,save,clear,toggle,create,add,rename,remove,move,deleteList,record,resolve,clean,validTrack};
})(globalThis);
