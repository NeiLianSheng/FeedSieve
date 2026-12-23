const {setTimeout:delay}=require('node:timers/promises');

// Playwright's page predicate treats a pending Promise as truthy. Await the
// extension API result before deciding whether another poll is needed.
module.exports=async function waitExtension(page,condition,arg){
  const deadline=Date.now()+10000;
  while(!await page.evaluate(condition,arg)){
    if(Date.now()>=deadline)throw Error('Timed out waiting for '+condition);
    await delay(40);
  }
};
