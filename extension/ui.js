const F=FeedSieve;
const {t}=FeedSieveI18n;
// Capture only our static markup before inserting any user or site content.
// Keep the original nodes so language switches preserve focus, input and event handlers.
const localizePage=(()=>{
  const bindings=[];
  const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const text=walker.currentNode, source=text.data, key=source.trim();
    if(!/\p{Script=Han}/u.test(key) || text.parentElement.closest('option[lang]'))continue;
    bindings.push(()=>{text.data=source.replace(key,()=>t(key));});
  }
  for(const el of document.querySelectorAll('[title],[placeholder],[aria-label]')){
    for(const attr of ['title','placeholder','aria-label']){
      const key=el.getAttribute(attr);
      if(key)bindings.push(()=>el.setAttribute(attr,t(key)));
    }
  }
  return preference=>{
    const lang=FeedSieveI18n.set(preference);
    const root=document.documentElement;
    if(root.lang!==lang || root.classList.contains('initializing')){
      root.lang=lang;
      for(const apply of bindings)apply();
      root.classList.remove('initializing');
    }
    const picker=document.getElementById('language');
    picker.value=FeedSieveI18n.normalize(preference);
    picker.onchange=async()=>{
      if(!await save({language:picker.value}))picker.value=FeedSieveI18n.normalize(config.language);
    };
  };
})();
const $=id=>document.getElementById(id);
const node=(tag,cls,value)=>{
  const el=document.createElement(tag);
  if(cls) el.className=cls;
  if(value!=null) el.textContent=value;
  return el;
};
const icons={
  tune:'M3 7h4m4 0h10M3 17h10m4 0h4 M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  heart:'M20 5.8a5.5 5.5 0 0 0-8 0A5.5 5.5 0 0 0 4 14l8 7 8-7a5.5 5.5 0 0 0 0-8.2Z',
  link:'M10 13a4.6 4.6 0 0 0 7 0l3-3a4.7 4.7 0 0 0-7-7L11 5M14 11a4.6 4.6 0 0 0-7 0l-3 3a4.7 4.7 0 0 0 7 7l2-2',
  megaphone:'M3 9v6h4l12 5V4L7 9zM7 9v6l2 6h3l-1-4M22 10v4',
  spark:'M10 4q0 9 9 9-9 0-9 9 0-9-8-9 8 0 8-9ZM19 2v6m-3-3h6',
  copy:'M9 9h12v12H9zM15 6V3H3v12h3',
  bubble:'M21 11a9 9 0 0 1-13 8l-5 2 1.5-5a9 9 0 1 1 16.5-5Z',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q-8 9 0 18 8-9 0-18Z',
  people:'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm4-4a4 4 0 0 1 0 8m1 3a6 6 0 0 1 5 6',
  arrow:'m9 5 7 7-7 7',plus:'M12 5v14M5 12h14',
  shield:'M12 2 3.5 6v6q1 7 8.5 10 7.5-3 8.5-10V6ZM8 12l3 3 5-6'
};
function icon(k){
  const i=node('i');
  i.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
  return i;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));
function toggle(title,checked,update) {
  const input=node('input','toggle');
  input.type='checkbox'; input.role='switch'; input.checked=checked;
  input.setAttribute('aria-label',title);
  input.onchange=()=>update(input.checked);
  return input;
}
function row(title,sub,i,checked,fn) {
  const el=node('label','row');
  const info=node('div','grow');
  info.append(node('strong','',title));
  if(sub) info.append(node('small','',sub));
  if(i) el.append(icon(i));
  el.append(info,toggle(title,checked,fn));
  return el;
}
let config,timer;
function toast(message) {
  $('toast').textContent=message;
  $('toast').hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>$('toast').hidden=true,2400);
}
async function save(patch,msg) {
  try {
    await chrome.storage.local.set(patch);
    Object.assign(config,patch);
    if(msg) toast(msg);
    return true;
  } catch {
    toast(t('保存失败，请检查扩展存储空间'));
    return false;
  }
}
function drawRules(max=6) {
  $('rules').replaceChildren();
  for(const [key,[title,sub,i]] of Object.entries(F.rules).slice(0,max)){
    $('rules').append(row(t(title),max===6?t(sub):'',i,config[key],v=>save({[key]:v})));
  }
}
function tokens(key,limit=Infinity) {
  const el=$(key);
  el.replaceChildren();
  for (const word of config[key].slice(-limit).reverse()){
    const b=node('button','chip',word+'  ×');
    b.type='button';
    b.title=t('移除 {0}',word);
    b.onclick=async()=>{
      if(await save({[key]:config[key].filter(w=>w!==word)})) tokens(key,limit);
    };
    el.append(b);
  }
}
function wireWords(key,limit) {
  const form=$(key+'Form');
  form.onsubmit=async e=>{
    e.preventDefault();
    const input=form.querySelector('input');
    const word=input.value.trim();
    if (!F.norm(word)) return;
    if (config[key].some(w=>F.norm(w)===F.norm(word))) return toast(t('列表中已有这个词'));
    if(await save({[key]:[...config[key],word]},t('已添加「{0}」',word))){
      input.value='';
      tokens(key,limit);
    }
  };
  tokens(key,limit);
}
