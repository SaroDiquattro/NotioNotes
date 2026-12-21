import {readZip} from './zip.js';

const $=id=>document.getElementById(id);
let files=new Map(), ready=false, generation=0;
let baseFontSize=16, rootFontSize=16;
const defaultTitle=document.title;
const textScale=$('text-scale');
function suggestedTitle(title){
 const name=title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').replace(/^[ .]+|[ .]+$/g,'');
 if(!name)return defaultTitle;
 return /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name) ? `_${name}` : name;
}
let mathStyles;
function loadMathStyles(){
 return mathStyles ??= fetch(chrome.runtime.getURL('vendor/katex/katex.css')).then(response=>{
  if(!response.ok)throw Error('Stili delle formule non disponibili. Ricarica l’estensione.');
  return response.text();
 });
}
// Notion stores the code block language as a class, e.g. "language-Python" or "language-Plain Text".
const codeAliases={'plain text':'',plaintext:'','notion formula':'','c++':'cpp','c#':'csharp','f#':'fsharp',shell:'bash',html:'markup',xml:'markup','objective-c':'objectivec','vb.net':'vbnet','visual basic':'visual-basic',webassembly:'wasm',mathematica:'wolfram',assembly:'nasm','llvm ir':'llvm','java/c/c++/c#':'clike'};
function highlightCode(doc){
 const prism=globalThis.Prism;let count=0;
 for(const code of doc.querySelectorAll('pre > code')){
  const name=((code.getAttribute('class')||'').match(/(?:^|\s)language-(.+)$/i)?.[1]||'').trim().toLowerCase();
  const id=codeAliases[name]??name.replace(/\s+/g,'-');
  const grammar=id&&prism?.languages[id];
  if(!grammar)continue;
  code.innerHTML=prism.highlight(code.textContent,grammar,id);count++;
 }
 return count;
}
const codeStyles=`
 :not(pre)>code{font-family:"SFMono-Regular",Menlo,Consolas,"PT Mono","Liberation Mono",Courier,monospace;color:#eb5757;background:rgba(135,131,120,.15);border-radius:4px;padding:.2em .4em;font-size:85%;line-height:normal}
 pre:has(>code){background:#f7f6f3;color:#37352f;border-radius:4px;padding:1.6em 2em;font-size:.875em;line-height:1.5;tab-size:4}
 pre>code{background:none!important;padding:0!important;font-size:100%!important;color:inherit;font-family:"SFMono-Regular",Menlo,Consolas,"PT Mono","Liberation Mono",Courier,monospace}
 pre,code{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 pre .token.comment,pre .token.prolog,pre .token.doctype,pre .token.cdata{color:#708090}
 pre .token.punctuation{color:#999}
 pre .token.namespace{opacity:.7}
 pre .token.property,pre .token.tag,pre .token.boolean,pre .token.number,pre .token.constant,pre .token.symbol,pre .token.deleted{color:#905}
 pre .token.selector,pre .token.attr-name,pre .token.string,pre .token.char,pre .token.builtin,pre .token.inserted{color:#690}
 pre .token.operator,pre .token.entity,pre .token.url{color:#9a6e3a}
 pre .token.atrule,pre .token.attr-value,pre .token.keyword{color:#07a}
 pre .token.function,pre .token.class-name{color:#dd4a68}
 pre .token.regex,pre .token.important,pre .token.variable{color:#e90}
 pre .token.important,pre .token.bold{font-weight:bold}pre .token.italic{font-style:italic}`;
// Notion's export CSS sizes h1-h3 in rem, so they ignored "Dimensione testo", and has no rule
// for h4, so a Heading 4 came out as plain bold body text. Keep Notion's sizes, scale them with the
// text, and give h4 its own size (18px at 16px, as in the app), always above the body text.
const headingStyles=(rem,scale,text)=>`
 .page-title{font-size:${2.5*rem*scale}px}
 h1:not(.page-title){font-size:${1.875*rem*scale}px}h2{font-size:${1.5*rem*scale}px}h3{font-size:${1.25*rem*scale}px}
 h4{font-size:${Math.max(1.125*rem*scale,1.125*text)}px;font-weight:600;line-height:1.3;letter-spacing:-0.01em;margin-top:1em;margin-bottom:0}
 summary :is(h1,h2,h3,h4){margin-top:0}`;
// A line could break between an inline formula and the punctuation or word touching it
// ("(N = 16" + ")" on the next line). Wrap each formula with the characters glued to it.
function glueInlineMath(doc){
 const tokens=[...doc.querySelectorAll('.notion-text-equation-token, .katex')].filter(e=>
  !e.closest('.katex-display, figure.equation')&&!e.parentElement.closest('.notion-text-equation-token, .katex'));
 for(const token of tokens){
  const glue=doc.createElement('span');glue.className='nn-math';
  token.replaceWith(glue);glue.appendChild(token);
  const before=glue.previousSibling, after=glue.nextSibling;
  const head=before?.nodeType===3&&before.data.match(/\S+$/)?.[0];
  if(head){before.data=before.data.slice(0,-head.length);glue.prepend(head)}
  const tail=after?.nodeType===3&&after.data.match(/^[\uFEFF\u200B]*[^\s\uFEFF\u200B]+/)?.[0];
  if(tail){after.data=after.data.slice(tail.length);glue.append(tail)}
 }
}
// Long formulas may still wrap; short ones (with their glued characters) stay on one line.
// Table cells are left alone: their width comes from the column fitting.
function fitInlineMath(doc){
 for(const glue of doc.querySelectorAll('.nn-math')){
  glue.classList.remove('nn-nowrap');
  if(glue.closest('td,th'))continue;
  glue.classList.add('nn-nowrap');
  const block=glue.parentElement.closest('p,li,summary,blockquote,div,h1,h2,h3,h4');
  if(block&&glue.getBoundingClientRect().width>block.clientWidth*0.6)glue.classList.remove('nn-nowrap');
 }
}
const normalize=p=>{const out=[];for(const x of p.split('/')){if(x==='..')out.pop();else if(x&&x!=='.')out.push(x)}return out.join('/')};
const dataURL=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)});
async function populate(input){
 files=input;
 const pages=[...files.keys()].filter(p=>/\.html?$/i.test(p)).sort();
 $('pages').replaceChildren(...pages.map(p=>new Option(p.split('/').pop(),p)));
 $('pages').disabled=!pages.length;
 if(!pages.length){++generation;ready=false;document.title=defaultTitle;$('status').textContent='Nessun file HTML trovato. Esporta da Notion scegliendo HTML, poi estrai lo ZIP.';$('print').disabled=true;$('preview').hidden=true;return}
 await loadPage();
};
async function loadPage(){
 const token=++generation;ready=false;$('print').disabled=true;
 $('status').textContent='Preparazione della pagina e delle immagini…';
 try{
 const path=$('pages').value, base=path.slice(0,path.lastIndexOf('/')+1);
 const doc=new DOMParser().parseFromString(await files.get(path).text(),'text/html');
 const pageTitle=doc.title.trim()||doc.querySelector('h1.page-title, h1')?.textContent.trim()||path.split('/').pop().replace(/\.html?$/i,'');
 doc.title=pageTitle;
 doc.querySelectorAll('script,iframe,object,embed,base,meta[http-equiv],link[rel=icon],link[rel=stylesheet]').forEach(e=>e.remove());
 doc.querySelectorAll('style').forEach(style=>{
  style.textContent=style.textContent.replace(/@import\s+(?:url\([^)]*\)|"[^"]*"|'[^']*')[^;\r\n]*/gi,'');
 });
 if(doc.querySelector('.katex')){
  const style=doc.createElement('style');
  style.textContent=await loadMathStyles();
  doc.head.appendChild(style);
 }
 const highlighted=highlightCode(doc);
 glueInlineMath(doc);
 for(const e of doc.querySelectorAll('*'))for(const a of [...e.attributes])if(/^on/i.test(a.name)||a.name==='srcdoc')e.removeAttribute(a.name);
 // Exported HTML contains inline formatting and formulas; retain those styles.
 let missing=0;
 await Promise.all([...doc.images].map(async img=>{
  img.removeAttribute('srcset');const src=img.getAttribute('src')||'';
  if(src.startsWith('data:'))return;
  let file;
  try{file=files.get(normalize(base+decodeURIComponent(src.split(/[?#]/)[0])))}catch{}
  if(file)img.src=await dataURL(file);
  else{const text=doc.createElement('span');if(img.closest('.page-header-icon')||/\/icons\//.test(src)){text.textContent='📄'}else{missing++;text.textContent=img.alt||'[immagine non inclusa nell’esportazione]'}img.replaceWith(text)}
 }));
 // Block requests and executable content from imported pages.
 const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'none';";doc.head.prepend(policy);
 const overrides=doc.createElement('style');overrides.id='export-overrides';doc.head.appendChild(overrides);
 const pagination=doc.createElement('style');pagination.id='export-pagination';doc.head.appendChild(pagination);
 if(token!==generation)return;
 $('preview').hidden=false;$('empty').hidden=true;
 const loaded=new Promise(resolve=>$('preview').onload=resolve);
 $('preview').srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
 await loaded;
 const frameDoc=$('preview').contentDocument;
 await frameDoc.fonts.ready;
 await Promise.all([...frameDoc.images].map(i=>i.decode().catch(()=>{})));
 if(token!==generation)return;
 baseFontSize=parseFloat(frameDoc.defaultView.getComputedStyle(frameDoc.body).fontSize)||16;
 rootFontSize=parseFloat(frameDoc.defaultView.getComputedStyle(frameDoc.documentElement).fontSize)||16;
 document.title=suggestedTitle(pageTitle);
 ready=true;update();$('print').disabled=false;$('show-download').hidden=true;
 $('status').textContent='Pagina pronta · '+frameDoc.images.length+' immagini incorporate'+(highlighted?' · '+highlighted+(highlighted===1?' blocco':' blocchi')+' di codice colorati':'')+(missing?' · '+missing+' immagini non presenti nello ZIP':'')+'. Controlla l’anteprima, poi salva il PDF.';
 }catch(e){$('status').textContent='Non riesco a leggere questa pagina: '+e.message}
}
function update(){
 if(!ready)return;
 const w=Number($('width').value),doc=$('preview').contentDocument;
 const scale=Number(textScale.value)/100,fit=$('columns').value==='fit';
 $('preview').style.width=w+'px';
 doc.getElementById('export-overrides').textContent=`
 html{background:white}body{width:${w}px;max-width:none!important;margin:0!important;padding:48px 60px;box-sizing:border-box;background:white}
 ${scale===1?'':`body{font-size:${baseFontSize*scale}px}:where(table){font-size:${baseFontSize}px}`}
 ${headingStyles(rootFontSize,scale,baseFontSize*scale)}
 .column-list{align-items:flex-start}.column{overflow:visible}
 ${fit?`table.simple-table,table.collection-content{width:auto!important;max-width:100%;table-layout:auto!important}
 :is(.simple-table,.collection-content) col{width:auto!important}
 :is(.simple-table,.collection-content) :is(th,td){width:auto!important;min-width:0!important;max-width:none!important;overflow-wrap:break-word}
 :is(.simple-table,.collection-content) .nn-break,:is(.simple-table,.collection-content).nn-tight :is(th,td){overflow-wrap:anywhere}`
 :`.simple-table{width:100%;table-layout:fixed}.simple-table th,.simple-table td{min-width:0!important;width:auto!important;overflow-wrap:anywhere}`}
 img{height:auto;max-width:100%}
 .katex-display{max-width:100%;overflow-x:auto;overflow-y:hidden;padding-block:0.15em}
 .nn-nowrap{white-space:nowrap}
 :is(h1,h2,h3,h4)+.column-list{margin-top:0.5em}
 pre{white-space:pre-wrap;overflow-wrap:anywhere}
 ${codeStyles}
 ${$('ink').value==='black'?'body,body *:not(code,code *){color:#000!important}':''}
 @media print{body{margin:0!important}img{max-height:none}figure{break-inside:auto;page-break-inside:auto}
 html.paged body{width:${w-120}px;padding:0}
 html.paged .column-list,html.paged figure,html.paged tr{break-inside:avoid;page-break-inside:avoid}
 html.paged :is(h1,h2,h3,h4,summary){break-after:avoid;page-break-after:avoid}
 html.paged :is(p,h1,h2,h3,h4,summary):has(+table){break-after:avoid;page-break-after:avoid}
 html.paged p{orphans:3;widows:3}html.paged thead{display:table-header-group}}
 `;
 fitInlineMath(doc);
 const paged=$('layout').value==='paged';doc.documentElement.classList.toggle('paged',paged);
 // Fit mode keeps words whole. If a table is wider than the page, break only very long words
 // (links, identifiers); if that is not enough, let every cell of that table break words.
 for(const table of doc.querySelectorAll('table.simple-table,table.collection-content')){
  table.classList.remove('nn-tight');table.querySelectorAll('.nn-break').forEach(cell=>cell.classList.remove('nn-break'));
  if(!fit)continue;
  const overflows=()=>table.getBoundingClientRect().width>table.parentElement.clientWidth+1;
  if(!overflows())continue;
  for(const cell of table.querySelectorAll('th,td'))if(/\S{30,}/.test(cell.textContent))cell.classList.add('nn-break');
  if(overflows())table.classList.add('nn-tight');
 }
 const h=Math.ceil(doc.body.getBoundingClientRect().height)+4;
 doc.getElementById('export-pagination').textContent=paged?`@page{size:${w}px ${Math.round(w*297/210)}px;margin:48px 60px}`:`@page{size:${w}px ${h}px;margin:0}`;
}
$('folder').onchange=()=>populate(new Map([...$('folder').files].map(f=>[f.webkitRelativePath,f])));
$('pages').onchange=loadPage;
for(const id of ['width','layout','columns','ink'])$(id).onchange=update;
let scaleChanged=false;
// New key from 0.5.0 so the new 120% default replaces the size remembered by older versions.
textScale.onchange=()=>{
 scaleChanged=true;
 update();
 chrome.storage.local.set({textScaleV2:textScale.value}).catch(()=>{});
};
chrome.storage.local.get('textScaleV2').then(({textScaleV2:saved})=>{
 if(!scaleChanged&&[...textScale.options].some(option=>option.value===saved)){
  textScale.value=saved;
  update();
 }
}).catch(()=>{});
$('print').onclick=async()=>{
 const frame=$('preview');
 await frame.contentDocument.fonts.ready;
 update();
 frame.contentWindow.focus();
 frame.contentWindow.print();
};

async function openZip(buffer){
 $('status').textContent='Apertura dello ZIP…';
 try { await populate(await readZip(buffer)); }catch(e){$('status').textContent=e.message;}
}
$('zip').onchange=async()=>{const f=$('zip').files[0];if(f)await openZip(await f.arrayBuffer());};
// File picker that opens directly in the Downloads folder (Chrome desktop).
if(globalThis.showOpenFilePicker){
 $('pick-download').hidden=false;
 $('pick-download').onclick=async()=>{
  try{
   const [handle]=await showOpenFilePicker({id:'notion-zip',startIn:'downloads',types:[{description:'ZIP di Notion',accept:{'application/zip':['.zip']}}]});
   await openZip(await (await handle.getFile()).arrayBuffer());
  }catch(e){if(e.name!=='AbortError')$('status').textContent=e.message;}
 };
}

// Export downloads are re-read from Notion's file server (the same signed link Chrome just used).
// Only these hosts are allowed, and only after the user grants the optional permission once.
const FILE_HOSTS=['file.notion.com','file.notion.so'];
const MAX_ZIP=150*1024*1024;
const previewTabId=chrome.tabs?.getCurrent ? (await chrome.tabs.getCurrent())?.id : undefined;
let current, opening=null, triedId;
const originOf=url=>{try{const u=new URL(url);return u.protocol==='https:'&&FILE_HOSTS.includes(u.hostname)?u.origin+'/*':null}catch{return null}};
async function fetchZip(info){
 const origin=originOf(info.url);
 if(!origin){$('status').textContent=`ZIP scaricato: ${info.name}. Aprilo con “Scegli da Download”.`;return;}
 if(!await chrome.permissions.contains({origins:[origin]})){
  $('allow').hidden=false;
  $('status').textContent=`ZIP scaricato: ${info.name}. Premi “Apri automaticamente” per consentire all’estensione di rileggerlo da Notion (lo chiede una volta sola).`;
  return;
 }
 $('allow').hidden=true;
 $('status').textContent=`Apertura di ${info.name}…`;
 try{
  const response=await fetch(info.url,{credentials:'include'});
  if(!response.ok)throw Error('HTTP '+response.status);
  if(Number(response.headers.get('content-length'))>MAX_ZIP)throw Error('ZIP troppo grande (limite 150 MB).');
  await openZip(await response.arrayBuffer());
 }catch(e){
  $('status').textContent=`Non riesco a riaprire ${info.name} da Notion (${e.message}). Aprilo con “Scegli da Download”.`;
 }
}
function open(info){opening=info;triedId=info.id;return fetchZip(info);}
$('allow').onclick=async()=>{
 const origin=opening&&originOf(opening.url);
 if(origin&&await chrome.permissions.request({origins:[origin]}))await fetchZip(opening);
};
$('choices').onchange=()=>{const info=current?.choices.find(c=>String(c.id)===$('choices').value);if(info)open(info);};
async function refresh(){
 const {exports={}}=await chrome.storage.session.get('exports');
 current=exports[previewTabId];
 const e=current;
 $('show-download').hidden=!e?.chosen||ready;
 if(!e)return;
 if(e.message&&!ready&&!opening)$('status').textContent=e.message;
 // More than one export ZIP (or only ZIPs not named like an export): let the user pick instead of guessing.
 const ambiguous=e.choices.filter(c=>c.export).length>1||(e.choices.length&&!e.chosen);
 $('choices-label').hidden=!ambiguous;
 if(ambiguous){
  const options=e.choices.map(c=>new Option(`${c.name} · ${new Date(c.time).toLocaleTimeString('it-IT')}`,c.id));
  $('choices').replaceChildren(new Option('Scegli lo ZIP…',''),...options);
  if(opening)$('choices').value=String(opening.id);
 }
 if(e.payload&&!ready&&triedId!==e.chosen?.id){
  const raw=atob(e.payload);opening=e.chosen;triedId=e.chosen?.id;
  await openZip(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
  return;
 }
 if(e.chosen&&triedId!==e.chosen.id&&!ready&&!e.chosen.url.startsWith('blob:'))await open(e.chosen);
}
$('show-download').onclick=()=>{
 const id=(opening||current?.chosen)?.id;
 if(id!==undefined)chrome.downloads.show(id);
};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='session'&&changes.exports)refresh();});
refresh();
