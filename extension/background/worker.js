const isNotion=url=>{try{return /(^|\.)notion\.(so|com|site)$/.test(new URL(url).hostname)}catch{return false}};
// Notion page id (32 hex chars) from a page URL: ".../Titolo-<id>" or "?p=<id>" for pages opened as peek.
function pageIdOf(url){
 try{
  const u=new URL(url),peek=(u.searchParams.get('p')||'').replace(/-/g,'');
  if(/^[0-9a-f]{32}$/i.test(peek))return peek.toLowerCase();
  return u.pathname.split('/').pop().replace(/-/g,'').match(/[0-9a-f]{32}$/i)?.[0].toLowerCase()||null;
 }catch{return null}
}
// Notion names the HTML export "ExportBlock-<uuid>.zip" (older exports: "Export-<uuid>.zip").
const exportIdOf=text=>(text||'').match(/Export(?:Block)?-([0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12})/i)?.[1].replace(/-/g,'').toLowerCase()||null;
const WINDOW=10*60*1000;
const baseName=path=>(path||'').split(/[\\/]/).pop();

// One entry per preview tab, so two exports started from two Notion tabs never mix.
// Updates are serialized: download events can arrive together.
let queue=Promise.resolve();
function edit(fn){
 const run=queue.then(async()=>{
  const {exports={}}=await chrome.storage.session.get('exports');
  for(const [id,e] of Object.entries(exports))if(Date.now()-e.started>60*60*1000)delete exports[id];
  const result=await fn(exports);
  await chrome.storage.session.set({exports});
  return result;
 });
 queue=run.catch(()=>{});
 return run;
}
const activate=id=>chrome.tabs.update(id,{active:true}).catch(()=>{});

chrome.action.onClicked.addListener(async tab=>{
 if(!isNotion(tab.url)){await chrome.tabs.create({url:chrome.runtime.getURL('app/app.html')});return;}
 const preview=await chrome.tabs.create({url:chrome.runtime.getURL('app/app.html'),active:false});
 await edit(exports=>{exports[preview.id]={tabId:tab.id,previewId:preview.id,pageId:pageIdOf(tab.url),started:Date.now(),clickedAt:null,candidates:[],choices:[],chosen:null,message:'Preparazione dell’export HTML…'};});
 try{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['content/export.js']});}
 catch{
  await edit(exports=>{const e=exports[preview.id];if(e)e.message='Non riesco ad agire su questa scheda. Esporta in HTML da Notion: rileverò il download.';});
  await activate(preview.id);
 }
});
chrome.tabs.onRemoved.addListener(tabId=>{edit(exports=>{delete exports[tabId];});});

chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(msg.kind!=='status')return;
 edit(exports=>{
  const e=Object.values(exports).filter(x=>x.tabId===sender.tab?.id).sort((a,b)=>b.started-a.started)[0];
  if(!e)return;
  if(msg.clicked)e.clickedAt=Date.now();
  if(!e.chosen)e.message=msg.message;
  return msg.focus&&e.previewId;
 }).then(focus=>{if(focus)activate(focus);respond({ok:true});},()=>respond({ok:false}));
 return true;
});

// A download belongs to an export only if it comes from Notion, may be a ZIP and started after the export was launched.
// It is assigned to the most recent matching export (same page when the URL or file name says which one).
chrome.downloads.onCreated.addListener(item=>{
 const fromNotion=isNotion(item.referrer)||isNotion(item.url)||isNotion(item.finalUrl);
 if(!fromNotion)return;
 const name=baseName(item.filename);
 if(name&&!/\.zip$/i.test(name))return;
 if(!name&&!/\.zip(?:$|[?#])/i.test(item.url||'')&&!/(zip|octet-stream)/i.test(item.mime||''))return;
 const time=Date.parse(item.startTime)||Date.now();
 const hints=[pageIdOf(item.referrer),exportIdOf(item.url),exportIdOf(name)].filter(Boolean);
 edit(exports=>{
  let list=Object.values(exports).filter(e=>{const from=e.clickedAt??e.started;return time>=from-2000&&time-from<WINDOW;});
  const samePage=list.filter(e=>e.pageId&&hints.includes(e.pageId));
  if(samePage.length)list=samePage;
  const e=list.sort((a,b)=>(b.clickedAt??b.started)-(a.clickedAt??a.started))[0];
  if(!e||e.candidates.includes(item.id))return;
  e.candidates.push(item.id);
  if(!e.chosen)e.message='Download di Notion rilevato. Attendo il completamento…';
 });
});

chrome.downloads.onChanged.addListener(async delta=>{
 const state=delta.state?.current;
 if(state!=='complete'&&state!=='interrupted')return;
 const [item]=state==='complete'?await chrome.downloads.search({id:delta.id}):[];
 const result=await edit(exports=>{
  const e=Object.values(exports).find(x=>x.candidates.includes(delta.id));
  if(!e)return;
  e.candidates=e.candidates.filter(id=>id!==delta.id);
  if(state==='interrupted'){if(!e.chosen&&!e.candidates.length)e.message='Download interrotto. Riprova l’export da Notion.';return;}
  if(!item)return;
  const urlName=decodeURIComponent(baseName(new URL(item.url).pathname));
  const zip=/\.zip$/i.test(item.filename)||/\.zip$/i.test(urlName)||/zip/i.test(item.mime||'');
  if(!zip)return;
  const name=/\.zip$/i.test(item.filename)?baseName(item.filename):urlName;
  const url=item.url.startsWith('blob:')?item.url:(item.url||item.finalUrl);
  const info={id:item.id,url,name,time:Date.parse(item.endTime)||Date.now(),export:!!exportIdOf(name)||!!exportIdOf(item.url)};
  e.choices.push(info);
  // Only a file named like a Notion export is opened by itself; any other ZIP from Notion is offered as a choice.
  if(info.export&&!e.chosen){e.chosen=info;e.message=`ZIP scaricato: ${name}. Apertura…`;return {e,info};}
  if(e.chosen)e.message='Ho trovato più ZIP di Notion: scegli quello giusto qui sotto.';
  else e.message=`Ho trovato uno ZIP di Notion (${name}) che non sembra l’export: aprilo dall’elenco se è quello giusto.`;
  return {e};
 });
 if(!result)return;
 const {e,info}=result;
 // Older Notion versions served the export as a short-lived blob of the Notion tab: read it there while it exists.
 if(info?.url.startsWith('blob:')){
  try{
   const [{result:payload}]=await chrome.scripting.executeScript({target:{tabId:e.tabId},func:async src=>{
    const r=await fetch(src);if(!r.ok)throw Error('Download non disponibile');const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>5*1024*1024)throw Error('Troppo grande');let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);
   },args:[info.url]});
   await edit(exports=>{const x=exports[e.previewId];if(x?.chosen?.id===info.id)x.payload=payload;});
  }catch{await edit(exports=>{const x=exports[e.previewId];if(x?.chosen?.id===info.id)x.message=`ZIP scaricato: ${info.name}. Aprilo con “Scegli da Download”.`;});}
 }
 await activate(e.previewId);
});
