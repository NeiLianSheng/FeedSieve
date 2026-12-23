const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const {catalog,compile,guards,checkQuota}=await import('../extension/ubol.mjs');
  const list=catalog([{id:'chn-0',name:'中文',rules:{plain:2,regex:1}}]);
  assert.deepEqual(list,[{id:'chn-0',name:'中文',plain:2,regex:1}]);
  assert.throws(()=>catalog([{id:'../other',name:'test',rules:{plain:2,regex:1}}]));
  assert.throws(()=>catalog([]));
  const row=(type,condition={urlFilter:'||ad.example^'})=>({id:1,action:{type},condition,priority:10});
  const input=[row('block'),row('allow',{requestDomains:['safe.example'],resourceTypes:['image','main_frame']}),
    row('redirect'),row('modifyHeaders'),row('block',{resourceTypes:['media']}),
    row('block',{newConstraint:['x']}),row('block',{regexFilter:'bad'}),row('block',{regexFilter:'good'})];
  const {rules,skipped}=await compile(input,async regex=>regex==='good');
  assert.equal(skipped,5);
  assert.deepEqual(rules.map(r=>r.action.type),['block','allow','block']);
  assert.equal(new Set(rules.map(r=>r.id)).size,3);
  assert(rules.every(r=>r.id>3));
  assert.deepEqual(rules[0].condition.excludedResourceTypes,['main_frame','media']);
  assert.deepEqual(rules[1].condition.resourceTypes,['image']);
  const malformed=[
    row('block',{urlFilter:['*']}),row('allow',{requestDomains:'site.example'}),
    row('block',{urlFilter:'*',regexFilter:'x'}),row('block',{urlFilter:'x',resourceTypes:'image'}),
    row('block',{urlFilter:'x',isUrlFilterCaseSensitive:'false'}),
    row('block',{urlFilter:'x',excludedResourceTypes:['script'],resourceTypes:['image']}),
    row('block',{urlFilter:'x',requestDomains:['']}),row('block',{urlFilter:'x',requestMethods:[{}]})
  ];
  for(const item of malformed)await assert.rejects(compile([item],async()=>true),/invalid rule/);
  const {download}=await import('../extension/ubol.mjs');
  const previous=global.fetch;
  try{
    let calls=0;
    global.fetch=async(url,opts)=>{
      calls++;
      assert.equal(opts.credentials,'omit');
      assert.equal(opts.referrerPolicy,'no-referrer');
      assert.equal(opts.redirect,'error');
      return Response.json({tag_name:['2026.1218.1630']});
    };
    await assert.rejects(download(['easylist']),/version/);
    assert.equal(calls,1);
  }finally{global.fetch=previous;}
  assert.throws(()=>checkQuota(rules,5));
  assert.doesNotThrow(()=>checkQuota(rules,6));
  const scope=guards({initiatorDomains:['x.com'],excludedInitiatorDomains:['off.x.com']});
  assert.deepEqual(scope[0].condition.excludedInitiatorDomains,['x.com']);
  assert.deepEqual(scope[1].condition.initiatorDomains,['off.x.com']);
  assert(scope.every(r=>r.priority>rules[1].priority && r.action.type==='allow'));
  const bundled=JSON.parse(fs.readFileSync('extension/ubol-catalog.json'));
  assert.equal(bundled.length,57);
  assert.equal(new Set(bundled.map(x=>x.id)).size,bundled.length);
  console.log('PASS uBOL catalog, safe actions, resource constraints, regex, scope and quota');
})().catch(e=>{console.error(e);process.exitCode=1;});
