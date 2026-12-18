require('fs').mkdirSync('test-results',{recursive:true});
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict');
const dir=path.resolve('extension'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const userDir=fs.mkdtempSync(path.resolve('test-results')+'/db-');
const rpt=(i,text,author='db_journal')=>`<article data-testid="tweet"><div data-testid="User-Name"><a href="/${author}">@${author}</a><a href="/${author}/status/${i}">time</a></div><div data-testid="tweetText">${text}</div></article>`;
const post=(i,msg)=>`<div data-testid="post-preview"><a data-testid="post-preview-title" href="/p/${i}?private=nosave">${msg}</a></div>`;
let ctx,ui,base;
const launch=async()=>{
 ctx=await chromium.launchPersistentContext(userDir,{headless:true,channel:'chromium',args:['--disable-extensions-except='+dir,'--load-extension='+dir],viewport:{width:1320,height:1060}});
 ctx.setDefaultTimeout(15000);
 const ext=ctx.pages()[0];await ext.goto('chrome://extensions/');
 const id=await ext.locator('extensions-item').filter({hasText:'FeedSieve'}).getAttribute('id');
 base='chrome-extension://'+id+'/';
 ui=await ctx.newPage();
 await ui.goto(base+'discover.html');
 await ui.waitForSelector('#list article');
};
const make=async (url,body)=>{
 const p=await ctx.newPage();
 await p.route('**/*',r=>r.fulfill({body:'<!doctype html><title>Archive - Data Review</title><body>'+body,contentType:'text/html;charset=utf-8'}));
 await p.goto('https://'+url);
 return p;
};
const read=()=>ui.evaluate(()=>chrome.runtime.sendMessage({type:'profiles',op:'read'}));
const rows=async()=>{const result=await read();assert(Array.isArray(result.profiles),JSON.stringify(result));return result.profiles;};
const settings=patch=>ui.evaluate(p=>chrome.storage.local.set(p),patch);
async function mutate(delta){
 return ui.evaluate(async delta=>{
   const ready=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   const db=await ready(indexedDB.open('FeedSieveProfiles'));
   const tx=db.transaction('authors','readwrite'),s=tx.objectStore('authors');
   const items=await ready(s.getAll());
   if(delta) for(const p of items){for(const e of p.events)e.day-=delta;p.last-=delta;s.put(p)}
   await new Promise(r=>tx.oncomplete=r);db.close();return items;
 },delta);
}
(async()=>{
 await launch();
 const edges=[{from:'',to:'dbmentor',topics:'数据库',reason:'实测'},{from:'dbmentor',to:'db_journal',topics:'数据库',reason:'维护者'},
  {from:'',to:'lab.substack.com',topics:'',reason:'测试',site:'substack'},
  {from:'lab.substack.com',to:'datareview.substack.com',topics:'',reason:'案例',site:'substack'}];
 await settings({xEdges:edges,interests:['数据库'],xSemantic:'off'});
 const oldX=rpt(11,'数据库性能实测，附完整索引日志和可复现实验')+rpt(12,'数据库原始数据和模型在高并发环境中的分析')+rpt(13,'进群领福利，每日数据库实战');
 const oldSub=post('a','数据库备份方案的故障复盘及恢复步骤')+post('b','数据库更新迁移方案的实测结果');
 const [x1,x2,sub1]=await Promise.all([make('x.com/home',oldX),make('x.com/search?q=DB',oldX),make('datareview.substack.com/archive',oldSub)]);
 await sleep(4250);
 const first=await rows();console.log('first day',first.map(r=>[r.id,r.total,r.route,r.blocked]));
 assert.equal(first.length,2);assert.equal(first.find(r=>r.site==='x').total,3);
 assert.equal(first.find(r=>r.site==='x').blocked,1);
 assert(first.every(r=>r.route?.split('→').length===3));
 const stored=await mutate(14);assert.doesNotMatch(JSON.stringify(stored),/数据库|高并发|索引|\/status\/|\/p\/|private=|nosave/);
 await ctx.close();
 await launch();
 const before=await rows();assert(before.every(r=>r.age===14));
 assert.equal(before.find(r=>r.site==='x').mass,1.5);
 const day2=await make('x.com/home',oldX+rpt(15,'数据库查询计划缓存的基准测试，原始数据可下载')+rpt(16,'数据库性能实测，附完整索引日志和可复现实验'));
 const day2sub=await make('datareview.substack.com/archive',oldSub+post('c','数据库分片和一致性实验，附测试脚本'));
 await sleep(4210);
 const second=await rows();console.log('second day',second.map(r=>[r.id,r.total,r.count,r.days,r.duplicates,r.score,r.ready]));
 const x=second.find(r=>r.site==='x');assert.equal(x.total,5);assert.equal(x.duplicates,1);assert.equal(x.days,2);
 assert(second.find(r=>r.site==='substack').ready);
 await day2.close();await day2sub.close();await ui.bringToFront();await ui.reload();await ui.waitForSelector('#list article');
 assert.match(await ui.innerText('#list'),/Data Review/);
 await ui.click('[data-list="profiles"]');await ui.waitForSelector('.historyBlock');
 await ui.screenshot({path:'test-results/profiles.png',fullPage:true});
 await ui.selectOption('#halfLife','7');await sleep(250);
 assert.equal((await rows()).find(r=>r.site==='x').mass,2.75);
 await settings({xEdges:[]});await sleep(300);assert((await rows()).every(r=>!r.route));
 await ui.click('#archiveSwitch input');await sleep(320);
 const off=await make('x.com/home',rpt(199,'数据库故障回顾和系统性能实测','another_lab'));
 await sleep(4000);await off.close();
 assert.equal((await rows()).length,2);
 await ui.click('#archiveSwitch input');await sleep(220);
 await ui.fill('#sourceFilter','db_journal');
 await ui.click('.delete');await ui.click('#applyErase');await sleep(350);assert.equal((await rows()).length,1);
 await ui.click('#erase');await ui.click('#applyErase');await sleep(350);
 assert.equal((await rows()).length,0);
 assert.equal((await ui.evaluate(()=>chrome.storage.local.get('profilesEnabled'))).profilesEnabled,false);
 console.log('PASS IndexedDB persistence after browser restart, time decay, updates, pause, delete and clear');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>await ctx?.close());
