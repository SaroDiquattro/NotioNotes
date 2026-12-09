(async()=>{
 const visible=e=>!!(e.getClientRects().length)&&getComputedStyle(e).visibility!=='hidden';
 const label=e=>(e.getAttribute('aria-label')||e.getAttribute('title')||e.textContent||'').trim().replace(/\s+/g,' ');
 const controls=()=>[...document.querySelectorAll('button,[role=button],[role=menuitem],[role=option]')].filter(visible);
 const find=re=>controls().find(e=>re.test(label(e)));
 const wait=async(fn,ms=6000)=>{const until=Date.now()+ms;while(Date.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,180));}return null;};
 const status=message=>chrome.runtime.sendMessage({kind:'status',message});
 try{
 await status('Apertura del menu di Notion…');
 const alreadyOpen=find(/^(Markdown\s*(?:&|and)\s*CSV|PDF|HTML)$/i);
 if(!alreadyOpen){
 let exportItem=find(/^Export(?:\s|$)/i);
 if(!exportItem){
  const more=[...document.querySelectorAll('.notion-topbar-more-button')].find(visible)||find(/^(More|Page actions|More actions|Actions|\.\.\.|•••)$/i);
  if(!more)throw Error('Non trovo i tre puntini di Notion. Apri ••• → More → Export e ripremi l’icona dell’estensione.');
  more.click();
  exportItem=await wait(()=>find(/^Export(?:\s|$)/i),1800);
  if(!exportItem){const sub=find(/^More(?:\s|$)/i);if(sub){sub.click();exportItem=await wait(()=>find(/^Export(?:\s|$)/i));}}
 }
 if(!exportItem)throw Error('Non trovo Export. Puoi esportare manualmente in HTML e aprire lo ZIP nell’anteprima.');
 exportItem.click();
 }
 const format=await wait(()=>{
  const text=[...document.querySelectorAll('*')].filter(e=>visible(e)&&e.children.length===0&&/^Export format$/i.test(e.textContent.trim()));
  for(const row of text){let p=row.parentElement;for(let n=0;n<3&&p;n++,p=p.parentElement){const c=[...p.querySelectorAll('button,[role=button],[role=combobox]')].find(visible);if(c)return c;}}
  return find(/^(Markdown\s*(?:&|and)\s*CSV|PDF|HTML)$/i);
 });
 if(!format)throw Error('Non riconosco il menu del formato. Seleziona HTML ed esporta: rileverò il download.');
 if(!/^HTML$/i.test(label(format))){format.click();const html=await wait(()=>find(/^HTML$/i));if(!html)throw Error('Non trovo l’opzione HTML. Selezionala manualmente.');html.click();}
 await status('HTML selezionato. Avvio dell’esportazione…');
 const submit=await wait(()=>{
  const dialogs=[...document.querySelectorAll('[role=dialog]')].filter(visible);
  const scope=dialogs.at(-1)||document;
  return [...scope.querySelectorAll('button,[role=button]')].filter(visible).filter(e=>/^Export$/i.test(label(e))).at(-1);
 });
 if(!submit)throw Error('Premi Export nel dialogo Notion. L’anteprima è pronta a ricevere lo ZIP.');
 submit.click();await chrome.runtime.sendMessage({kind:'status',clicked:true,message:'Notion sta preparando lo ZIP. Attendi il download: l’anteprima lo aprirà da sola.'});
 }catch(e){await chrome.runtime.sendMessage({kind:'status',message:e.message,focus:true});}
})();
