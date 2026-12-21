(() => {
  'use strict';
  if(FeedSieve.key!=='v2ex')return;
  const {t}=FeedSieveI18n;
  const daily='/mission/daily',redeem=daily+'/redeem';
  function account(root){
    const link=root.querySelector('#Top .tools > a[href^="/member/"]');
    return link?.getAttribute('href').match(/^\/member\/(\w{1,64})\/?$/)?.[1].toLowerCase();
  }
  function claimed(main){
    return /已成功领取每日登录奖励|登录奖励已领取|daily login reward already redeemed/i.test(main.textContent);
  }
  function action(main){
    // Accept only the fixed reward path. Never execute inline handlers or submit other fields.
    for(const el of main.querySelectorAll('a[href],input[onclick],button[onclick],form[action]')){
      if(el.matches('form')){
        if(el.getAttribute('action')!==redeem)continue;
        const once=el.querySelector('input[type="hidden"][name="once"]')?.value;
        if(!once || !/^[\w.%+-]{1,256}$/.test(once))continue;
        const params=new URLSearchParams({once});
        return el.method==='post'?{path:redeem,method:'POST',body:params}:{path:redeem+'?'+params};
      }
      const path=el.getAttribute('href') || el.getAttribute('onclick')?.match(/^\s*(?:window\.)?location\.href\s*=\s*['"]([^'"]+)['"]\s*;?\s*$/)?.[1];
      if(/^\/mission\/daily\/redeem\?once=[\w.%+-]{1,256}$/.test(path))return {path};
    }
  }
  async function request({path,method='GET',body},signal,user){
    const response=await fetch(location.origin+path,{method,body,signal,mode:'same-origin',
      credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!response.ok || ![daily,daily+'/',redeem].includes(new URL(response.url).pathname))throw Error();
    const template=document.createElement('template');
    template.innerHTML=await response.text();
    const main=template.content.querySelector('#Main');
    if(!main || account(template.content)!==user)throw Error();
    return main;
  }
  FeedSieve.v2Daily=({read,notify,active})=>{
    let controller,timer;
    async function check(signal){
      const user=account(document);
      if(!user || !active())return;
      const current=()=>!signal.aborted && active() && account(document)===user;
      await navigator.locks.request('feedsieve-v2ex-daily',{signal},async()=>{
        const day=new Date().toISOString().slice(0,10);
        const state=await read('v2exDaily');
        if(!state || !current())return;
        const log=state.v2exDaily?.day===day?state.v2exDaily:{day,done:[]};
        if(log.done.includes(user) || (log.failed===user && Date.now()-log.at<600000))return;
        const limit=new AbortController();
        const abort=()=>limit.abort();
        const timeout=setTimeout(abort,15000);
        signal.addEventListener('abort',abort,{once:true});
        try{
          const main=await request({path:daily},limit.signal,user);
          const already=claimed(main);
          if(!already){
            const next=action(main);
            if(!next)throw Error();
            const settings=await read({enabled:true,offSites:[],v2exCheckIn:false});
            if(!settings?.enabled || settings.offSites.includes('v2ex') || settings.v2exCheckIn!==true || !current())return;
            const result=await request(next,limit.signal,user);
            if(!claimed(result))throw Error();
          }
          if(!current())return;
          await chrome.storage.local.set({v2exDaily:{day,done:[...log.done,user]}});
          notify(already?t('V2EX 今日已签到'):t('V2EX 今日签到成功'));
        }catch{
          if(!current())return;
          await chrome.storage.local.set({v2exDaily:{...log,failed:user,at:Date.now()}});
          notify(t('V2EX 签到未确认，请查看每日任务页。'));
        }finally{
          clearTimeout(timeout);
          signal.removeEventListener('abort',abort);
        }
      });
    }
    function start(){
      if(!active())return;
      const {signal}=controller;
      check(signal).catch(()=>{
        if(!signal.aborted && active())notify(t('V2EX 签到未确认，请查看每日任务页。'));
      });
      // Keep an open V2EX tab eligible after the UTC reward day changes.
      timer=setTimeout(start,86400000-Date.now()%86400000+60000);
    }
    return enabled=>{
      if(!['https://www.v2ex.com','https://v2ex.com'].includes(location.origin))return;
      if(enabled && !controller){
        controller=new AbortController();
        start();
      }else if(!enabled && controller){
        controller.abort();
        controller=null;
        clearTimeout(timer);
      }
    };
  };
})();
