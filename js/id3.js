/* Minimal bounded ID3 reader for the currently downloaded MP3.
 * Handles common uncompressed ID3v2.2/2.3/2.4 text and JPEG/PNG pictures.
 * Unsupported/malformed frames are ignored; audio playback is independent.
 */
(function(g){
  'use strict';
  const MAX_TAG=8*1024*1024, MAX_COVER=4*1024*1024;
  const ascii=(a,s=0,e=a.length)=>String.fromCharCode(...a.subarray(s,Math.min(e,s+128)));
  const be=(a,s,n)=>{let v=0;for(let i=0;i<n;i++)v=v*256+a[s+i];return v;};
  function sync(a,s){let v=0;for(let i=0;i<4;i++){if(a[s+i]&128)return -1;v=v*128+a[s+i];}return v;}
  function unsync(a){const out=new Uint8Array(a.length);let j=0;for(let i=0;i<a.length;i++){out[j++]=a[i];if(a[i]===255&&a[i+1]===0)i++;}return out.subarray(0,j);}
  function decode(a,enc){
    if(!a.length)return '';
    let label=enc===0?'iso-8859-1':enc===3?'utf-8':enc===2?'utf-16be':'utf-16le';
    if(enc===1&&a[0]===254&&a[1]===255){label='utf-16be';a=a.subarray(2);}
    else if(enc===1&&a[0]===255&&a[1]===254)a=a.subarray(2);
    try{
      // ID3 text frames are bounded separately; decode no more than necessary for display.
      a=a.subarray(0,4096);
      let value='';
      if(enc===0){for(const b of a)value+=String.fromCharCode(b);}
      else if(enc===1||enc===2){
        const big=label==='utf-16be';
        for(let i=0;i+1<a.length;i+=2)value+=String.fromCharCode(big?(a[i]*256+a[i+1]):(a[i]+256*a[i+1]));
      }else if(typeof TextDecoder!=='undefined')value=new TextDecoder('utf-8').decode(a);
      else{for(const b of a)value+='%'+b.toString(16).padStart(2,'0');value=decodeURIComponent(value);}
      return value.replace(/^\uFEFF/,'').replace(/\0+$/,'').replace(/\0+/g,' / ').trim().slice(0,512);
    }catch(_){return '';}
  }
  function terminator(a,start,wide){for(let i=start;i<a.length;i+=wide?2:1){if(a[i]===0&&(!wide||a[i+1]===0))return i;}return -1;}
  function picture(a,old){
    if(a.length<6||a[0]>3)return null;
    const enc=a[0];let i=1;
    if(old)i+=3;else{const end=terminator(a,i,false);if(end<0||end>128)return null;i=end+1;}
    const kind=a[i++],wide=enc===1||enc===2;
    const end=terminator(a,i,wide);if(end<0)return null;
    const data=a.subarray(end+(wide?2:1));if(!data.length||data.length>MAX_COVER)return null;
    // Never render SVG, HTML or linked artwork from untrusted tags.
    const mime=data[0]===255&&data[1]===216&&data[2]===255?'image/jpeg':
      data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71&&data[4]===13&&data[5]===10&&data[6]===26&&data[7]===10?'image/png':null;
    return mime?{mime,kind,bytes:data.slice()}:null;
  }
  function read(input){
    const a=input instanceof Uint8Array?input:new Uint8Array(input);
    const result={title:'',artist:'',albumArtist:'',album:'',year:'',genre:'',track:'',cover:null};
    const map={TIT2:'title',TT2:'title',TPE1:'artist',TP1:'artist',TPE2:'albumArtist',TP2:'albumArtist',TALB:'album',TAL:'album',TYER:'year',TDRC:'year',TYE:'year',TCON:'genre',TCO:'genre',TRCK:'track',TRK:'track'};
    if(a.length>=10&&ascii(a,0,3)==='ID3'){
      const version=a[3],size=sync(a,6),flags=a[5];
      if(version>=2&&version<=4&&size>=0&&size<=MAX_TAG&&10+size<=a.length&&!(version===2&&(flags&64))){
        let tag=a.subarray(10,10+size),pos=0;
        if(version<4&&(flags&128))tag=unsync(tag);
        if(version>=3&&(flags&64)){
          if(tag.length<4)pos=tag.length;
          else{const n=version===4?sync(tag,0):be(tag,0,4)+4;pos=n>=4&&n<=tag.length?n:tag.length;}
        }
        const header=version===2?6:10,idLen=version===2?3:4;
        while(pos+header<=tag.length){
          const id=ascii(tag,pos,pos+idLen);if(!/^[A-Z0-9]+$/.test(id))break;
          const n=version===2?be(tag,pos+3,3):version===3?be(tag,pos+4,4):sync(tag,pos+4);
          const f=version===2?0:tag[pos+9];pos+=header;
          if(n<=0||pos+n>tag.length)break;
          let body=tag.subarray(pos,pos+n);pos+=n;
          if(version===3&&(f&224)||version===4&&(f&76))continue; // compression, encryption, grouping
          if(version===4&&(f&1)){if(body.length<4)continue;body=body.subarray(4);}
          if(version===4&&((flags&128)||(f&2)))body=unsync(body);
          if(map[id]&&body.length&&body[0]<=3){const field=map[id];if(!result[field])result[field]=decode(body.subarray(1),body[0]);}
          if(id==='APIC'||id==='PIC'){const cover=picture(body,version===2);if(cover&&(!result.cover||cover.kind===3&&result.cover.kind!==3))result.cover=cover;}
        }
      }
    }
    if(a.length>=128&&ascii(a,a.length-128,a.length-125)==='TAG'){
      const i=a.length-128;
      for(const [key,start,len] of [['title',3,30],['artist',33,30],['album',63,30],['year',93,4]])if(!result[key])result[key]=decode(a.subarray(i+start,i+start+len),0);
      if(!result.track&&a[i+125]===0&&a[i+126])result.track=String(a[i+126]);
    }
    return result;
  }
  g.MusicID3={read};
})(globalThis);
