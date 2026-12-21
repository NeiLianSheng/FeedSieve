// Exercise the packaged presets against synthetic Weibo cards in a fresh profile.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2] || 'extension');
const names=fs.readFileSync('docs/weibo-blocklist.txt','utf8').trim().split(/\r?\n/);
const profile=n=>'https://weibo.com/n/'+encodeURIComponent(n);
function desktop(n,i){
  const uid=9100000000+i;
  return `<article class="woo-panel-main" id="special${i}"><header>
    <a href="/u/${uid}"></a><div class="_suffixbox_test_33">
    <a class="_link_test_124 _bolder_test_65" href="${profile(n)}">${n}</a>
    <a class="_superText_test_131" href="/p/topic">话题</a></div>
    <a class="_time_test_33" href="/${uid}/Example">今天</a></header></article>
    <article class="woo-panel-main" id="ordinary${i}"><header><a class="_name_test_120" href="/u/${uid}">${n}</a></header></article>
    <article class="woo-panel-main" id="keep${i}"><header><a class="_name_test_120" href="/u/8">${n}工作室</a></header>
    <div class="_wbtext_test_45"><a href="${profile(n)}">@${n}</a></div></article>`;
}
function search(n,i){
  const author=(name,uid)=>`<div class="info"><div><a class="name" href="https://weibo.com/${uid}">${name}</a></div></div>`;
  const post=(id,byline,extra='')=>`<div class="card-wrap" id="${id}${i}" action-type="feed_list_item" mid="${id}${i}">
    <div class="card"><div class="card-feed"><div class="content">${byline}
    <p class="txt" node-type="feed_list_content">日常分享</p>${extra}</div></div></div></div>`;
  return post('post',author(n,9100000000+i))+
    post('keep',author('普通作者',8),`<div class="card-comment">${author(n,9)} @${n}</div>`)+
    `<div class="card-wrap" id="user${i}"><div class="card-user-b">${author(n,9)}</div></div>`;
}
(async()=>{
  assert.equal(new Set(names).size,72);
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  try{
    ctx.setDefaultTimeout(5000);
    const ui=ctx.pages()[0];
    await ui.goto('chrome://extensions/');
    const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
    await ui.goto('chrome-extension://'+id+'/options.html');
    assert.deepEqual(await ui.evaluate(()=>FeedSieve.defaults.weiboAuthors),names);
    const set=state=>ui.evaluate(s=>chrome.storage.local.set(s),state);
    const page=await ctx.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',
      body:'<!doctype html><main>'+names.map(r.request().url().startsWith('https://s.')?search:desktop).join('')+'</main>'}));
    const failures=[];
    for(const [url,kinds] of [['https://weibo.com/',['special','ordinary']],['https://s.weibo.com/weibo?q=test',['post']]]){
      await page.goto(url);
      async function check(label,expected){
        const want=expected.flatMap(kind=>names.map((_,i)=>kind+i)).sort();
        const actual=()=>page.evaluate(()=>Array.from(document.querySelectorAll('main [id]')).filter(el=>
          el.matches('[data-feedsieve-folded="1"]')&&!el.offsetHeight).map(el=>el.id).sort());
        await page.waitForFunction(n=>document.querySelectorAll('[data-feedsieve-folded="1"]').length===n,want.length)
          .catch(e=>{if(e.name!=='TimeoutError')throw e;});
        const got=await actual();
        if(got.join()!==want.join()){
          failures.push([url,label,want.length,got.length,want.find(id=>!got.includes(id)),got.find(id=>!want.includes(id))]);
          return false;
        }
        return true;
      }
      if(!await check('presets',kinds))continue;
      for(const [key,off,on] of [['enabled',false,true],['offSites',['weibo'],[]],['weiboBlockEnabled',false,true]]){
        await set({[key]:off});await check(key+' paused',[]);
        await set({[key]:on});await check(key+' restored',kinds);
      }
      // Clear the old hits so a stale render cannot pass the UID check.
      await set({weiboAuthors:[]});
      await check('empty list',[]);
      await set({weiboAuthors:names.map((_,i)=>String(9100000000+i))});
      await check('UID',kinds);
      await set({weiboAuthors:[]});
      await check('remove UIDs',[]);
      await set({weiboAuthors:names});
      await check('restore names',kinds);
      const target=page.locator(kinds.length===1?'#post0 .info a':'#special0 ._link_test_124');
      await target.evaluate(a=>{a.href='https://weibo.com/u/8';a.textContent='普通作者';});
      await page.locator('#'+kinds[0]+'0').waitFor({state:'visible'});
      await target.evaluate((a,n)=>a.dataset.username='@'+n,names[0]);
      await check('reused card',kinds);
    }
    assert.deepEqual(failures,[]);
    console.log('PASS 72 Weibo presets, special and ordinary bylines, search, UID, controls, switches and reused cards');
  }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
