const assert = require('node:assert/strict');
const fs = require('node:fs');
for (const name of ['i18n','engine','increment','discovery','reputation']) require('../extension/'+name+'.js');
const {resolve,t,set}=FeedSieveI18n;
for (const locale of ['zh','ZH-cn','zh_TW','zh-Hant-HK']) assert.equal(resolve('auto',locale),'zh-CN');
for (const locale of ['en-US','de','ja','',undefined]) assert.equal(resolve('auto',locale),'en');
assert.equal(resolve('broken','zh-HK'),'zh-CN');
global.chrome={i18n:{getUILanguage:()=>'zh-HK'}};
assert.equal(set('en'),'en');
assert.equal(t('屏蔽词「{0}」','{1} $& 展开'),'Muted word “{1} $& 展开”');
const F=FeedSieve;
const posts=['Nebula released a new database engine and latency dropped by 30%.',
 'Breaking news: Nebula released a new database engine and latency dropped by 30%. Please share',
 'Nebula released a new database engine and latency dropped by 38%.'].map((text,i)=>({text,author:'lab',id:String(i+1)}));
const compare=()=>F.X.timeline({}).analyze(posts);
const en=compare();
assert.equal(en[1].kind,'repeat');
assert.equal(t(en[2].badge),'Numbers changed');
assert.doesNotMatch(en.map(r=>r.note).join(''),/\p{Script=Han}/u);
assert.equal(set('auto'),'zh-CN');
const zh=compare();
const snapshot=results=>results.map((r,i)=>F.discovery.snapshot('x',posts[i],r));
assert.deepEqual(snapshot(en),snapshot(zh));
assert(snapshot(en)[2].change);
assert.match(zh[2].note,/数字/);
for(const locale of ['en','zh_CN']){
  const dictionary=require('../extension/_locales/'+locale+'/messages.json');
  for(const key of ['extensionName','extensionDescription','actionTitle']) assert(dictionary[key]?.message);
  assert(dictionary.extensionDescription.message.length<=132);
}
require('../extension/ui-en.js');
set('en');
for(const file of fs.readdirSync('extension').filter(n=>n.endsWith('.js')&&!['i18n.js','ui-en.js'].includes(n))){
  const code=fs.readFileSync('extension/'+file,'utf8');
  for(const [,key] of code.matchAll(/\bt\('([^']+)'/g)){
    if(!/\p{Script=Han}/u.test(key))continue;
    assert.doesNotMatch(t(key),/\p{Script=Han}/u,file+' '+key);
    const slots=s=>s.match(/\{\d+\}/g)?.sort();
    assert.deepEqual(slots(t(key)),slots(key),key);
  }
}
console.log('PASS language resolution, interpolation, ranking parity, metadata and translation keys');
