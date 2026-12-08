import {readZip} from './zip.js';

const $=id=>document.getElementById(id);
let files=new Map(), ready=false, generation=0;
let baseFontSize=16;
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
 document.title=suggestedTitle(pageTitle);
 ready=true;update();$('print').disabled=false;$('show-download').hidden=true;
 $('status').textContent='Pagina pronta · '+frameDoc.images.length+' immagini incorporate'+(missing?' · '+missing+' immagini non presenti nello ZIP':'')+'. Controlla l’anteprima, poi salva il PDF.';
 }catch(e){$('status').textContent='Non riesco a leggere questa pagina: '+e.message}
}
function update(){
 if(!ready)return;
 const w=Number($('width').value),doc=$('preview').contentDocument;
 const scale=Number(textScale.value)/100;
 $('preview').style.width=w+'px';
 doc.getElementById('export-overrides').textContent=`
 html{background:white}body{width:${w}px;max-width:none!important;margin:0!important;padding:48px 60px;box-sizing:border-box;background:white}
 ${scale===1?'':`body{font-size:${baseFontSize*scale}px}:where(table){font-size:${baseFontSize}px}`}
 .column-list{align-items:flex-start}.column{overflow:visible}
 .simple-table{width:100%;table-layout:fixed}.simple-table th,.simple-table td{min-width:0!important;width:auto!important;overflow-wrap:anywhere}
 img{height:auto;max-width:100%}
 .katex-display{max-width:100%;overflow-x:auto;overflow-y:hidden;padding-block:0.15em}
 pre{white-space:pre-wrap;overflow-wrap:anywhere}
 ${$('ink').value==='black'?'body,body *{color:#000!important}':''}
 @media print{body{margin:0!important}img{max-height:none}figure{break-inside:auto;page-break-inside:auto}
 html.paged body{width:${w-120}px;padding:0}
 html.paged .column-list,html.paged figure,html.paged tr{break-inside:avoid;page-break-inside:avoid}
 html.paged h1,html.paged h2,html.paged h3{break-after:avoid;page-break-after:avoid}
 html.paged p{orphans:3;widows:3}html.paged thead{display:table-header-group}}
 `;
 const paged=$('layout').value==='paged';doc.documentElement.classList.toggle('paged',paged);
 const h=Math.ceil(doc.body.getBoundingClientRect().height)+4;
 doc.getElementById('export-pagination').textContent=paged?`@page{size:${w}px ${Math.round(w*297/210)}px;margin:48px 60px}`:`@page{size:${w}px ${h}px;margin:0}`;
}
$('folder').onchange=()=>populate(new Map([...$('folder').files].map(f=>[f.webkitRelativePath,f])));
$('pages').onchange=loadPage;
for(const id of ['width','layout','ink'])$(id).onchange=update;
let scaleChanged=false;
textScale.onchange=()=>{
 scaleChanged=true;
 update();
 chrome.storage.local.set({textScale:textScale.value}).catch(()=>{});
};
chrome.storage.local.get('textScale').then(({textScale:saved})=>{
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
const previewTabId=chrome.tabs?.getCurrent ? (await chrome.tabs.getCurrent())?.id : undefined;
let downloadId;
async function refresh(){
 const {pending}=await chrome.storage.session.get('pending');
 downloadId=pending?.previewId===previewTabId&&pending?.downloadName ? pending.downloadId : undefined;
 $('show-download').hidden=downloadId===undefined || ready;
 if(!pending||pending.previewId!==previewTabId)return;
 if(pending.message&&!ready)$('status').textContent=pending.message;
 if(pending.payload&&!ready){
   await chrome.storage.session.set({pending:{...pending,payload:null}});
   const raw=atob(pending.payload);await openZip(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
 }
}
$('show-download').onclick=()=>{
 if(downloadId!==undefined)chrome.downloads.show(downloadId);
};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='session'&&changes.pending)refresh();});
refresh();
