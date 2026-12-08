const isNotion=url=>{try{return /(^|\.)notion\.(so|com|site)$/.test(new URL(url).hostname)}catch{return false}};
async function update(message){const {pending}=await chrome.storage.session.get('pending');if(pending)await chrome.storage.session.set({pending:{...pending,message}});}
chrome.action.onClicked.addListener(async tab=>{
 if(!isNotion(tab.url)){await chrome.tabs.create({url:chrome.runtime.getURL('app/app.html')});return;}
 const preview=await chrome.tabs.create({url:chrome.runtime.getURL('app/app.html'),active:false});
 await chrome.storage.session.set({pending:{tabId:tab.id,previewId:preview.id,started:Date.now(),message:'Preparazione dell’export HTML…'}});
 try{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['content/export.js']});}
 catch(e){await update('Non riesco ad agire su questa scheda. Esporta in HTML e apri lo ZIP nell’anteprima.');await chrome.tabs.update(preview.id,{active:true});}
});
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(msg.kind!=='status')return;
 (async()=>{const {pending}=await chrome.storage.session.get('pending');if(pending&&sender.tab?.id===pending.tabId){await update(msg.message);if(msg.focus)try{await chrome.tabs.update(pending.previewId,{active:true});}catch{}}respond({ok:true});})();return true;
});
// Only consider downloads whose provenance is Notion during this export session.
chrome.downloads.onCreated.addListener(async item=>{
 const {pending}=await chrome.storage.session.get('pending');
 if(!pending||pending.downloadId||Date.now()-pending.started>180000)return;
 const fromNotion=isNotion(item.referrer)||isNotion(item.url)||item.url?.startsWith('blob:https://www.notion.so/')||item.url?.startsWith('blob:https://notion.so/');
 if(!fromNotion)return;
 if(!/\.zip$/i.test(item.filename)&&!/\.zip(?:$|[?#])/i.test(item.url)&&!/(zip|octet-stream)/i.test(item.mime||''))return;
 await chrome.storage.session.set({pending:{...pending,downloadId:item.id,message:'ZIP rilevato. Attendo il completamento…'}});
});
chrome.downloads.onChanged.addListener(async delta=>{
 const {pending}=await chrome.storage.session.get('pending');
 if(!pending||pending.downloadId!==delta.id)return;
 if(delta.state?.current==='interrupted'){await update('Download interrotto. Riprova l’export da Notion.');return;}
 if(delta.state?.current!=='complete')return;
 const [item]=await chrome.downloads.search({id:delta.id});
 if(!item)return;
 const url=item.finalUrl||item.url;
 if(!/\.zip$/i.test(item.filename)){await update('Il download rilevato non è uno ZIP HTML. Seleziona lo ZIP corretto nell’anteprima.');return;}
 const downloadName=item.filename.split(/[\\/]/).pop();
 const completed={...pending,downloadName,message:`ZIP scaricato: ${downloadName}. Selezionalo in “ZIP di Notion”, senza estrarlo.`};
 await chrome.storage.session.set({pending:completed});
 try{
 if(url.startsWith('blob:')){
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:pending.tabId},func:async src=>{
   const r=await fetch(src);if(!r.ok)throw Error('Download non disponibile');const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>5*1024*1024)throw Error('Apri manualmente lo ZIP per export superiori a 5 MB');let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);
  },args:[url]});
  const current=(await chrome.storage.session.get('pending')).pending;
  if(result&&current?.previewId===pending.previewId){
   await chrome.storage.session.set({pending:{...completed,payload:result,message:'ZIP pronto: apertura dell’anteprima…'}});
  }
 }
 }catch{/* The local ZIP remains available if the temporary blob is gone. */}
 try{await chrome.tabs.update(pending.previewId,{active:true});}catch{}
});
