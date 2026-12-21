require('fs').mkdirSync('test-results',{recursive:true});
const {chromium}=require('playwright'), path=require('path'), assert=require('node:assert/strict'), fs=require('fs');
const userDir=require('fs').mkdtempSync(path.resolve('test-results')+'/ui-');
const dir=path.resolve('extension');
const sleep=t=>new Promise(r=>setTimeout(r,t));
const x=(msg,id='4',name='alice')=>`<article data-testid="tweet"><div data-testid="User-Name"><a href="/${name}">@${name}</a><a href="/${name}/status/${id}">time</a></div><div data-testid="tweetText">${msg}</div></article>`;
const pages={
 'x.com/home': x('关注转发抽奖','1')+x('数据库性能分析','2')+x('Ad','3')+x('花开了','4').replace('</article>','<span>Ad</span></article>'),
 'twitter.com/alice/status/1':x('进群领资料','1')+x('转发抽奖','2'),
 'www.reddit.com/r/demo': '<shreddit-post author="mark" post-title="repost to win"></shreddit-post>',
 'old.reddit.com/r/demo':'<div class="thing link promoted"><a class="title">news</a></div>',
 'weibo.com/':'<article class="woo-panel-main"><span class="detail_wbtext_1">扫码进群</span></article>',
 'www.zhihu.com/':'<div class="TopstoryItem"><h2 class="ContentItem-title">评论领资料</h2></div>',
 'tieba.baidu.com/f?kw=test':'<ul id="thread_list"><li class="j_thread_list"><a class="j_th_tit">私信我领福利</a></li></ul>',
 'v2ex.com/':'<div id="Main"><div class="cell item"><span class="item_title"><a href="/t/9">加我微信</a></span></div></div>',
 'www.v2ex.com/t/956515#r_13351449':'<div id="Main"><div class="cell" id="r_13351449"><div class="reply_content">进群领红包</div></div><div class="cell" id="r_2"><div class="reply_content">进群领红包</div></div></div>',
 'news.ycombinator.com/news':'<table><tr class="athing" id="1"><td class="titleline"><a>Join my telegram</a></td></tr><tr><td class="subtext"><a class="hnuser">user</a></td></tr></table>'
};
let ctx;
(async()=>{
 ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',args:['--disable-background-timer-throttling','--disable-extensions-except='+dir,'--load-extension='+dir],viewport:{width:1270,height:875}});
 ctx.setDefaultTimeout(4000);
 let errors=[];
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(String(e))));
 const ext=ctx.pages()[0];
 await ext.goto('chrome://extensions/');
 const id=await ext.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
 console.log('id',id);
 const base='chrome-extension://'+id+'/';
 const p=await ctx.newPage();
 await p.route('**/*',r=>r.fulfill({contentType:'text/html;charset=utf-8',body:'<!doctype html><body>'+pages[r.request().url().split('https://')[1].split('#')[0]]+'</body>'}));
 const vkey='www.v2ex.com/t/956515#r_13351449';
 pages[vkey.split('#')[0]]=pages[vkey];
 const folded=p.locator('[data-feedsieve-folded]');
 const count=async n=>{await sleep(285); assert.equal(await folded.count(),n,p.url()+' folded '+await folded.count())};
 for(const url of Object.keys(pages).slice(0,10)){
   await p.goto('https://'+url);
   await count(url.startsWith('x.com')||url.startsWith('news.')?2:1);
   if(url===vkey) assert(await p.locator('#r_13351449').isVisible());
   if(url.startsWith('twitter')) assert(await p.locator('article').first().isVisible());
   console.log('OK',url);
 }
 await p.goto('https://x.com/home');
 await count(2);
 const settings=await ctx.newPage();
 await settings.goto(base+'options.html');
 await settings.selectOption('#language','zh-CN');
 await settings.waitForSelector('html[lang="zh-CN"]:not(.initializing)');
 await settings.waitForSelector('#rules label');
 await settings.screenshot({path:'test-results/settings.png'});
 const popup=await ctx.newPage();
 await popup.setViewportSize({width:376,height:600});
 await p.bringToFront();
 await popup.goto(base+'popup.html');
 await popup.waitForSelector('#rules label');
 await sleep(200);
 await popup.locator('body').screenshot({path:'test-results/popup.png'});
 console.log('popup',await popup.locator('#hero').innerText());
 await popup.evaluate(()=>document.getElementById('perspectives').click());
 await sleep(670);
 const quick=ctx.pages().find(pg=>pg.url().includes('options.html#trust?tab='));
 assert(quick);
 await quick.selectOption('#authors','alice');
 assert.equal(await quick.inputValue('#author'),'alice');
 await quick.close();
 await p.bringToFront();
 console.log('OK current authors');
 const open=await p.getByRole('button',{name:'展开'}).count();
 if(open) await p.getByRole('button',{name:'展开'}).first().click();
 else {const box=await p.locator('body>div').first().boundingBox();await p.mouse.click(box.x+box.width-34,box.y+box.height/2);}
 await count(1);
 await p.evaluate(m=>document.body.insertAdjacentHTML('beforeend',m),x('转发抽奖','13'));
 await count(2);
 await p.locator('article').last().locator('[data-testid=tweetText]').evaluate(el=>el.textContent='正常内容');
 await count(1);
 console.log('OK expand, dynamic and reused');
 await popup.fill('form input','数据库');
 await popup.press('form input','Enter');
 await count(2);
 await settings.fill('#keptForm input','性能分析');
 await settings.press('#keptForm input','Enter');
 await count(1);
 await settings.click('#kept button');await count(2);
 await settings.click('#muted button');await count(1);
 await settings.click('#power input');await count(0);
 await settings.click('#power input');await count(2);
 await settings.click('a[href="#sites"]');
 await settings.locator('#networks input').first().click();await count(0);
 await settings.locator('#networks input').first().click();await count(2);
 console.log('OK keywords, protection, global and site switch');
 await settings.click('a[href="#trust"]');
 await settings.fill('#author','@alice');
 await settings.fill('#topics','数据库，PostgreSQL');
 await settings.fill('#reason','一手实测');
 await settings.selectOption('#vote','keep');
 await settings.click('#opinion button');
 await count(2);
 const download=settings.waitForEvent('download');
 await settings.click('#export');
 const file=await (await download).path();
 const imported=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.equal(imported.opinions.length,1);
 imported.opinions[0].vote='mute'; imported.opinions[0].reason='测试条件不完整';
 await settings.setInputFiles('#file',{name:'friend.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))});
 await settings.fill('#source','读书会');
 await settings.click('#accept .action');
 await settings.waitForSelector('#peers input');
 assert(!await settings.isChecked('#peers input'));
 await settings.click('#peers input');
 await settings.click('#ex2');
 await sleep(300);
 assert.match(await settings.innerText('#result'),/视角有分歧/);
 await count(2);
 await settings.evaluate(()=>scrollTo(0,0));
 await settings.screenshot({path:'test-results/trust.png',fullPage:true});
 await settings.click('#mine button');await count(2);
 await settings.reload();await settings.waitForSelector('#peers input');
 assert(await settings.isChecked('#peers input'));
 await count(2);
 console.log('OK trust, export/import, conflict, persistence');
 pages['weibo.com/']=
   '<article id="modern" class="woo-panel-main"><header><a href="/u/87654321"></a><div class="_nick_demo_25"><a class="_cut_demo_97 _name_demo_120" href="/u/87654321"><span>IT大智</span></a></div></header><div class="_wbtext_demo_45">正常内容</div></article>'+
   '<article id="listed" class="woo-panel-main"><a class="head_name_1">陈震同学</a><span class="detail_wbtext_1">今天的天气</span></article>'+
   '<div id="mention" action-type="feed_list_item"><div class="WB_info"><a>示例作者</a></div><div class="WB_text">转发 <a href="/n/陈震同学" data-username="陈震同学">@陈震同学</a></div></div>'+
   '<article id="renamed" class="woo-panel-main"><a class="head-info_name_1" data-username="@IT大智" href="/u/12345678">新昵称</a></article>'+
   '<article id="profile" class="woo-panel-main"><a class="head_name" href="/n/IT大智?from=feed">另一昵称</a></article>'+
   '<article id="handle" class="woo-panel-main"><a class="head_name">示例昵称</a><span class="head_username">@示例作者</span></article>';
 await p.goto('https://weibo.com/');
 const listed=p.locator('#listed'),mention=p.locator('#mention');
 await listed.waitFor({state:'hidden'});
 assert(await p.locator('#modern[data-feedsieve-folded]').count(),'modern Weibo author should match');
 assert(await mention.isVisible());
 const renamed=p.locator('#renamed'),profile=p.locator('#profile');
 await renamed.waitFor({state:'hidden'});
 await profile.waitFor({state:'hidden'});
 await renamed.locator('a').evaluate(a=>a.dataset.username='IT大智工作室');
 await renamed.waitFor({state:'visible'});
 await profile.locator('a').evaluate(a=>a.href='https://example.com/n/IT大智');
 await profile.waitFor({state:'visible'});
 await profile.locator('a').evaluate(a=>a.title='@it大智');
 await profile.waitFor({state:'hidden'});
 await settings.click('a[href="#filters"]');
 await settings.click('#weiboSwitch input');
 await listed.waitFor({state:'visible'});
 await settings.click('#weiboSwitch input');
 await listed.waitFor({state:'hidden'});
 await settings.click('#weiboList summary');
 await settings.locator('#weiboAuthors button').filter({hasText:'陈震同学'}).click();
 await listed.waitFor({state:'visible'});
 await settings.fill('#weiboAuthorsForm input','@示例作者');
 await settings.press('#weiboAuthorsForm input','Enter');
 await mention.waitFor({state:'hidden'});
 await p.locator('#handle').waitFor({state:'hidden'});
 const exported=settings.waitForEvent('download');
 await settings.click('#weiboExport');
 const saved=fs.readFileSync(await (await exported).path(),'utf8');
 assert(saved.split(/\r?\n/).includes('示例作者'));
 assert(!saved.includes('陈震同学'));
 const load=text=>settings.setInputFiles('#weiboFile',{name:'weibo.txt',mimeType:'text/plain',buffer:Buffer.from(text)});
 await load(saved);
 await settings.getByText('新增 0 条，重复 72 条，跳过 0 条').waitFor();
 assert(await settings.isDisabled('#weiboApply'));
 await load('\ufeff@陈震同学\r\n＠it大智\n12345678\n12345678\n@@无效\n<script>\n\n');
 await settings.getByText('新增 2 条，重复 2 条，跳过 2 条').waitFor();
 assert(await listed.isVisible() && await renamed.isVisible());
 await settings.click('#weiboApply');
 await listed.waitFor({state:'hidden'});
 await renamed.waitFor({state:'hidden'});
 assert(await mention.isHidden());
 await p.reload();
 await mention.waitFor({state:'hidden'});
 await listed.waitFor({state:'hidden'});
 await settings.reload();
 await settings.locator('#weiboList summary').filter({hasText:'74'}).waitFor();
 console.log('OK Weibo TXT export, preview, deduplication, merge and UID filtering');
 console.log('OK Weibo authors, usernames, profile links, mentions, switch, edits and persistence');
 assert.deepEqual(errors,[]);
 console.log('PASS');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>await ctx?.close());
