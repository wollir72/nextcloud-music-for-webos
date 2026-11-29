/* Nextcloud Login Flow v2: approval in external browser; no password typed on TV. */
(function(global){
  'use strict';
  const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  function baseUrl(input){
    const url=new URL(input);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash) throw new Error('Bitte eine gültige HTTPS-Serveradresse eingeben.');
    return url.href.replace(/\/+$/, '');
  }
  function trusted(url, base){
    const parsed=new URL(url);
    const server=new URL(base);
    // Reject redirects to an attacker-controlled host, protocol or path outside installation.
    if(parsed.protocol!=='https:'||parsed.origin!==server.origin||!(parsed.pathname===server.pathname.replace(/\/$/,'')||parsed.pathname.startsWith(server.pathname.replace(/\/$/,'')+'/'))) throw new Error('Nextcloud hat eine unerwartete Serveradresse geliefert.');
    return parsed.href;
  }
  async function post(url, data, signal){
    let response;
    try{ response=await fetch(url,{method:'POST',body:data,credentials:'omit',redirect:'error',signal,headers:data?{'Content-Type':'application/x-www-form-urlencoded'}:{}}); }
    catch(err){if(signal?.aborted)throw new Error('Anmeldung abgebrochen.');throw new Error('Nextcloud konnte nicht erreicht werden (Netzwerk/CORS).');}
    return response;
  }
  async function start(server, signal){
    const base=baseUrl(server);
    const response=await post(base+'/index.php/login/v2',undefined,signal);
    if(!response.ok)throw new Error('Login Flow konnte nicht gestartet werden (HTTP '+response.status+').');
    const data=await response.json();
    if(!data?.poll?.token||!data?.poll?.endpoint||!data?.login)throw new Error('Ungültige Login-Flow-Antwort.');
    return {base,login:trusted(data.login,base),endpoint:trusted(data.poll.endpoint,base),token:data.poll.token};
  }
  async function poll(flow,signal,onTick){
    const deadline=Date.now()+5*60*1000;
    while(Date.now()<deadline){
      if(signal.aborted)throw new Error('Anmeldung abgebrochen.');
      await sleep(2000);
      if(signal.aborted)throw new Error('Anmeldung abgebrochen.');
      const response=await post(flow.endpoint,new URLSearchParams({token:flow.token}).toString(),signal);
      if(response.status===404){onTick?.();continue;}
      if(!response.ok)throw new Error('Freigabe konnte nicht abgefragt werden (HTTP '+response.status+').');
      const auth=await response.json();
      if(!auth?.loginName||!auth?.appPassword||!auth?.server)throw new Error('Unvollständige Anmeldedaten von Nextcloud.');
      const returned=baseUrl(auth.server);
      if(returned!==flow.base)throw new Error('Nextcloud meldet eine andere Serveradresse zurück.');
      return {url:returned,user:auth.loginName,password:auth.appPassword};
    }
    throw new Error('Die Freigabe ist nach 5 Minuten abgelaufen. Bitte erneut starten.');
  }
  global.NextcloudLoginFlow={start,poll};
})(window);
