(function(g){
'use strict';
const KEY='nc-music-resume-v1';
function validHref(h,scope){try{return typeof h==='string'&&!!scope&&h.startsWith(scope)&&new URL(h).href===h&&/\.mp3$/i.test(new URL(h).pathname)&&!/[?#]/.test(h);}catch(_){return false;}}
function load(scope){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');return v&&v.scope===scope&&validHref(v.href,scope)&&Number.isFinite(v.position)&&v.position>=0?v:null;}catch(_){return null;}}
function save(scope,item,position,duration){if(!item||!validHref(item.href,scope)||!Number.isFinite(position)||!Number.isFinite(duration)||duration<=0)return false;try{localStorage.setItem(KEY,JSON.stringify({scope,href:item.href,name:String(item.name||'').slice(0,512),title:String(item.title||item.name||'').slice(0,512),artist:String(item.artist||'').slice(0,512),size:Number(item.size)||0,position:position>=duration-0.5?0:Math.max(0,position)}));return true;}catch(_){return false;}}
function clear(scope){if(load(scope))try{localStorage.removeItem(KEY);}catch(_){}}
function move(order,from,to){if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=order.length||to>=order.length)return order.slice();const copy=order.slice();copy.splice(to,0,copy.splice(from,1)[0]);return copy;}
function editQueue(order,index,delta,currentHref){
 if(!Array.isArray(order)||!Number.isInteger(index)||index<0||index>=order.length||![-1,0,1].includes(delta))return null;
 if(delta){const target=index+delta;if(target<0||target>=order.length)return null;return {order:move(order,index,target),index:target};}
 if(order[index].href===currentHref)return null;
 return {order:order.filter((_,i)=>i!==index),index:Math.min(index,order.length-2)};
}
function idleMinutes(value){const n=Number(value);return [0,1,3,5,10,15,30].includes(n)?n:5;}
const VIEW_KEY='nc-music-view-v1';
function normalizeView(view,collection){
 const views=['folders','albums','artists','tracks','queue','collections'];
 const modes=['tracks','albums','artists','lists','history'];
 if(!views.includes(view))return {view:'folders',collection:'tracks'};
 return {view,collection:modes.includes(collection)?collection:'tracks'};
}
function loadView(scope){
 try{const v=JSON.parse(localStorage.getItem(VIEW_KEY)||'null');if(scope&&v&&v.scope===scope)return normalizeView(v.view,v.collection);}catch(_){}
 return normalizeView('folders','tracks');
}
function saveView(scope,view,collection){
 if(!scope)return false;
 try{localStorage.setItem(VIEW_KEY,JSON.stringify({scope,...normalizeView(view,collection)}));return true;}catch(_){return false;}
}
function clearView(scope){
 try{const v=JSON.parse(localStorage.getItem(VIEW_KEY)||'null');if(scope&&v&&v.scope===scope)localStorage.removeItem(VIEW_KEY);}catch(_){}
}
g.MusicSession={load,save,clear,move,idleMinutes,validHref,loadView,saveView,clearView,editQueue};
})(globalThis);