(function(g){'use strict';
class MusicAudio{
 constructor(onEnd){this.ctx=null;this.gain=null;this.buffer=null;this.source=null;this.offset=0;this.started=0;this.onEnd=onEnd;this.volume=.7;}
 async unlock(){const C=g.AudioContext||g.webkitAudioContext;if(!C)throw Error('Web Audio API ist nicht verfügbar.');if(!this.ctx){this.ctx=new C();this.gain=this.ctx.createGain();this.gain.gain.value=this.volume;this.gain.connect(this.ctx.destination);}if(this.ctx.state==='suspended')await this.ctx.resume();}
 async decode(data){await this.unlock();return await new Promise((resolve,reject)=>{try{const p=this.ctx.decodeAudioData(data,resolve,reject);if(p&&p.then)p.then(resolve,reject);}catch(e){reject(e);}});}
 setBuffer(buffer){this.clear();this.buffer=buffer;}
 get duration(){return this.buffer?this.buffer.duration:0;}
 get playing(){return !!this.source;}
 position(){return Math.min(this.duration,this.offset+(this.source?Math.max(0,this.ctx.currentTime-this.started):0));}
 async play(){if(!this.buffer||this.source)return;await this.unlock();if(!this.buffer||this.source)return;if(this.offset>=this.duration)this.offset=0;const s=this.ctx.createBufferSource();s.buffer=this.buffer;s.connect(this.gain);this.source=s;this.started=this.ctx.currentTime;s.onended=()=>{if(this.source!==s)return;this.source=null;s.disconnect();this.offset=this.duration;this.onEnd();};try{s.start(0,this.offset);}catch(e){this.source=null;s.disconnect();throw e;}}
 pause(){if(!this.source)return;this.offset=this.position();const s=this.source;this.source=null;s.onended=null;try{s.stop();}finally{s.disconnect();}}
 stop(){this.pause();this.offset=0;}
 clear(){this.stop();this.buffer=null;}
 async seek(seconds){if(!this.buffer)return;const active=this.playing;this.pause();this.offset=Math.max(0,Math.min(this.duration,seconds));if(active&&this.offset<this.duration)await this.play();}
 setVolume(v){this.volume=Math.max(0,Math.min(1,v));if(this.gain)this.gain.gain.value=this.volume;}
}
g.MusicAudio=MusicAudio;
})(globalThis);
