export async function readZip(buffer){
 const bytes=new Uint8Array(buffer),view=new DataView(buffer),decoder=new TextDecoder();
 if(bytes.length>150*1024*1024)throw Error('ZIP troppo grande: esporta una pagina senza sottopagine (limite 150 MB).');
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){end=i;break;}
 if(end<0)throw Error('Il file non è uno ZIP valido.');
 if(view.getUint16(end+4,true)||view.getUint16(end+6,true))throw Error('ZIP suddivisi in più file non supportati.');
 const count=view.getUint16(end+10,true);let pos=view.getUint32(end+16,true),total=0;
 if(count===65535||pos===0xffffffff)throw Error('ZIP64 non supportato: esporta meno pagine.');
 const result=new Map();
 for(let n=0;n<count;n++){
  if(pos+46>bytes.length||view.getUint32(pos,true)!==0x02014b50)throw Error('Indice ZIP non valido.');
  const flags=view.getUint16(pos+8,true),method=view.getUint16(pos+10,true),size=view.getUint32(pos+20,true),plain=view.getUint32(pos+24,true),nameLen=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true),offset=view.getUint32(pos+42,true);
  const name=decoder.decode(bytes.subarray(pos+46,pos+46+nameLen));pos+=46+nameLen+extra+comment;
  if(name.endsWith('/'))continue;
  if(flags&1)throw Error('ZIP protetto da password non supportato.');
  if(name.startsWith('/')||name.split('/').includes('..'))throw Error('Percorso ZIP non valido.');
  total+=plain;if(total>250*1024*1024)throw Error('Export troppo grande (limite 250 MB estratti).');
  if(offset+30>bytes.length||view.getUint32(offset,true)!==0x04034b50)throw Error('Voce ZIP non valida.');
  const start=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
  if(start+size>bytes.length)throw Error('ZIP incompleto.');
  let data=bytes.slice(start,start+size);
  if(method===8){
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   const chunks=[];let length=0;
   for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>plain||length>250*1024*1024){await reader.cancel();throw Error('Dimensioni ZIP non valide.');}chunks.push(value);}
   data=new Uint8Array(length);let cursor=0;for(const chunk of chunks){data.set(chunk,cursor);cursor+=chunk.length;}
  }else if(method!==0)throw Error('Compressione ZIP non supportata: seleziona la cartella estratta.');
  if(data.length!==plain)throw Error('ZIP incompleto o danneggiato.');
  const ext=name.split('.').pop().toLowerCase();
  const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',webp:'image/webp',html:'text/html',htm:'text/html'};
  result.set(name,new File([data],name.split('/').pop(),{type:types[ext]||'application/octet-stream'}));
 }
 return result;
}
