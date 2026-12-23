const assert=require('node:assert/strict'),{chromium}=require('playwright');
const store=process.argv[2]==='--store';
const dir=require('node:path').resolve(store?process.argv[3]:'extension');
const encode=text=>Buffer.from(text).toString('base64');
const login=user=>user?`<div id="Top"><div class="tools"><a href="/member/${user}">${user}</a></div></div>`:'';
const topic=`<div class="box"><div class="header"><small><a href="/member/Alice">Alice</a></small></div>
  <div class="topic_content">${encode('中文内容')} SGVsbG8= <a href="/t/8">${encode('链接勿改')}</a>
  AAAAABBB //////// javascript 1234567890</div></div>
  <div class="cell" id="r_34"><strong><a href="/member/alice">alice</a></strong>
  <div class="reply_content">${encode('<img src="https://invalid.example/">')} @<a href="/member/eve">eve</a></div></div>`;
async function test(){
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
  try{
    ctx.setDefaultTimeout(4500);
    const ui=ctx.pages()[0];
    await ui.goto('chrome://extensions/');
    const id=await ui.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
    await ui.goto('chrome-extension://'+id+'/options.html#sites');
    const save=patch=>ui.evaluate(p=>chrome.storage.local.set(p),patch);
    await save({language:'zh-CN',xSemantic:'off'});
    const daily='/mission/daily',claim=daily+'/redeem?once=abc_123',requests=[],errors=[];
    let user='reader',mission=`<input onclick="location.href='${claim}'" value="领取每日登录奖励">`;
    const www='https://www.v2ex.com',edge='https://edge.v2ex.com';
    const release=Promise.withResolvers();
    const page=async(origin=www)=>{
      const p=await ctx.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',async r=>{
        const req=r.request(),u=new URL(req.url());
        const respond=(body,account=user)=>r.fulfill({contentType:'text/html;charset=utf-8',
          body:'<!doctype html>'+login(account)+'<div id="Main">'+body+'</div>'});
        if(req.isNavigationRequest())return respond(topic);
        requests.push([u.origin,u.pathname+u.search,req.method(),req.postData()]);
        if(user==='other' && u.pathname===daily)await release.promise;
        if(u.pathname===daily)return respond(mission,user==='stale'?'different':user);
        if(u.pathname===daily+'/redeem')return respond('已成功领取每日登录奖励 8 铜币');
        return r.abort();
      });
      await p.goto(origin+'/t/88');
      return p;
    };
    const p=await page(edge);
    const decoded=p.locator('[data-fs-v2="decoded"]');
    await decoded.first().waitFor();
    const output=(await decoded.allTextContents()).join(' ');
    assert.match(output,/中文内容/);
    assert.match(output,/Hello/);
    assert.match(output,/<img src=/);
    assert.doesNotMatch(output,/链接勿改/);
    assert.equal(await p.locator('img').count(),0);
    assert.match(await p.locator('.topic_content').textContent(),/SGVsbG8=/);
    await p.locator('.topic_content').evaluate((el,s)=>el.textContent=s,encode('更新主题'));
    await p.getByText('更新主题',{exact:true}).waitFor();
    const edit=p.locator('[data-fs-v2="member"]');
    assert.equal(await edit.count(),2);
    const tab=ctx.waitForEvent('page');
    await edit.first().click();
    const editor=await tab;
    const title=editor.locator('#v2MemberTitle');
    await title.waitFor();
    assert.match(await title.textContent(),/Alice/i);
    await editor.locator('#v2Tag').fill('数据库, 技术');
    await editor.locator('#v2Note').fill('private example');
    await editor.locator('#v2Save').click();
    await p.locator('#r_34 [data-fs-v2="member"][data-marked]').waitFor();
    assert(!await p.evaluate(()=>document.documentElement.outerHTML.includes('private example')));
    await editor.close();
    await p.reload();
    await p.locator('.header [data-marked]').waitFor();
    await ui.locator('#v2Members summary').click();
    await ui.locator('#v2Members button').first().click();
    assert.equal(await ui.locator('#v2Note').inputValue(),'private example');
    assert.equal(await ui.locator('#v2Tag').inputValue(),'数据库, 技术');
    await ui.locator('#v2Delete').click();
    await p.locator('[data-marked]').waitFor({state:'detached'});
    assert.deepEqual(requests,[],'no network by default');
    const check=ui.getByRole('switch',{name:'V2EX 自动签到'});
    if(store){
      assert.equal(await check.count(),0);
      assert.equal(await ui.locator('#v2Tools input').count(),3);
      assert.equal(await ui.locator('#agSwitch input').isChecked(),false);
      assert.equal(await ui.locator('#networkAds input').isChecked(),false);
      assert.equal(await ui.locator('#ubolSwitch input').isChecked(),false);
      assert.equal(await ui.evaluate(async()=>(await chrome.declarativeNetRequest.getDynamicRules()).length),0);
      assert(!await ui.evaluate(()=>chrome.alarms.get('adguard-base')));
      // A stale unpacked preference should have no effect on the store build.
      await save({v2exCheckIn:true});
      await p.reload();
      await decoded.first().waitFor();
      assert.deepEqual(requests,[]);
      await ui.locator('a[href="#filters"]').click();
      const opened=ctx.waitForEvent('page');
      await ui.getByRole('link',{name:'隐私政策和数据管理'}).click();
      const policy=await opened;
      await policy.waitForURL('chrome-extension://'+id+'/privacy.html');
      const text=await policy.locator('body').innerText();
      assert.match(text,/Limited Use/);
      assert.match(text,/Chrome 商店版默认关闭/);
      assert.doesNotMatch(text,/mission\/daily|redeem/);
      assert.deepEqual(errors,[]);
      console.log('PASS store defaults, offline privacy policy, V2EX reading and notes without daily requests');
      return;
    }
    await check.check();
    await p.getByText('V2EX 今日签到成功').waitFor();
    const expected=(path,origin=www)=>[origin,path,'GET',null];
    assert.deepEqual(requests,[expected(daily,edge),expected(claim,edge)]);
    await p.reload();
    await decoded.first().waitFor();
    user='other';
    mission='<form action="/mission/daily/redeem" method="post"><input type="hidden" name="once" value="321"></form>';
    // Keep the mission response pending while all three tabs start up.
    const tabs=await Promise.all([page(),page(edge),page(edge)]);
    await Promise.all(tabs.map(pg=>pg.locator('[data-fs-v2="decoded"]').first().waitFor()));
    release.resolve();
    await Promise.race(tabs.map(pg=>pg.getByText('V2EX 今日签到成功').waitFor()));
    const host=requests[2][0];
    assert([www,edge].includes(host));
    assert.deepEqual(requests.slice(2),[expected(daily,host),[host,daily+'/redeem','POST','once=321']]);
    user='third';
    mission='<a href="https://invalid.example/mission/daily/redeem?once=fake">领取</a>';
    const bad=await page(edge);
    await bad.getByText('V2EX 签到未确认，请查看每日任务页。').waitFor();
    user='fourth';
    mission='每日登录奖励已领取';
    const done=await page();
    await done.getByText('V2EX 今日已签到').waitFor();
    user='stale';
    mission=`<a href="${claim}">领取</a>`;
    const stale=await page(edge);
    await stale.getByText('V2EX 签到未确认，请查看每日任务页。').waitFor();
    user='untrusted-port';
    const alternate=await page(edge+':8443');
    await alternate.locator('[data-fs-v2="decoded"]').first().waitFor();
    user='';
    const guest=await page();
    await guest.locator('[data-fs-v2="decoded"]').first().waitFor();
    await save({v2exDecode:false,v2exMembers:false,v2exCheckIn:false});
    await decoded.first().waitFor({state:'detached'});
    assert.equal(await edit.count(),0);
    assert.deepEqual(requests.slice(4),[expected(daily,edge),expected(daily),expected(daily,edge)]);
    assert.deepEqual(errors,[]);
    console.log('PASS V2EX decoding, private notes, member tags, Edge check-in and cross-host queue');
  }finally{await ctx.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1});
