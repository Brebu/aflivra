// Read the public AMCCRS Ninja Tables register; keep nonce handling offline.
const PAGE_URL='https://amccrs-pmb.ro/lista-imobile-2/';
const AJAX_URL='https://amccrs-pmb.ro/wp-admin/admin-ajax.php';
const UA='Aflivra-Integration-Evaluation/1.0';

export function parseAmccrsConfig(html){
 const nonce=/"ninja_table_public_nonce"\s*:\s*"([0-9a-f]+)"/i.exec(html)?.[1]||
   /ninja_table_public_nonce['"]?\s*[:=]\s*['"]([0-9a-f]+)['"]/i.exec(html)?.[1];
 // Select the buildings register by title, not the first table on the page.
 const configs=[];
 for(const match of html.matchAll(/window\[['"]ninja_table_instance_\d+['"]\]\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/gi)){
  try{const config=JSON.parse(match[1]);if(/lista\s+cl[aă]diri\b/i.test(config.title??''))configs.push(config)}catch{/* unrelated/invalid script */}
 }
 const ids=[...new Set(configs.map(config=>String(config.table_id??'')).filter(id=>/^\d+$/.test(id)))];
 // Older markup sometimes exposes the register only through its table element.
 if(!ids.length){
  for(const match of html.matchAll(/<table\b[^>]*>/gi)){
   const tag=match[0],label=/\baria-label\s*=\s*['"]([^'"]+)['"]/i.exec(tag)?.[1];
   const id=/\bdata-footable_id\s*=\s*['"](\d+)['"]/i.exec(tag)?.[1];
   if(id&&/lista\s+cl[aă]diri\b/i.test(label??'')&&!ids.includes(id))ids.push(id);
  }
 }
 if(!nonce||ids.length!==1)throw Error('Configurația Ninja Tables (nonce/tabel) nu a putut fi extrasă unic din pagina registrului.');
 return {nonce,tableId:ids[0]};
}

export async function fetchAmccrsRegister({fetchImpl=fetch,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),attempts=4,logger=console.warn}={}){
 async function read(url,label){
  const response=await fetchImpl(url,{headers:{'User-Agent':UA,'Cache-Control':'no-cache'},signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error(label+': HTTP '+response.status);
  return response.text();
 }
 for(let attempt=1;attempt<=attempts;attempt++){
  try{
   const html=await read(PAGE_URL,'Pagina AMCCRS');
   const {nonce,tableId}=parseAmccrsConfig(html);
   const url=new URL(AJAX_URL);
   url.search=new URLSearchParams({action:'wp_ajax_ninja_tables_public_action',table_id:tableId,target_action:'get-all-data',default_sorting:'old_first',skip_rows:'0',limit_rows:'-1',ninja_table_public_nonce:nonce}).toString();
   let raw;
   try{raw=JSON.parse(await read(url,'Datele AMCCRS'))}catch{throw Error('Datele AMCCRS nu au fost disponibile ca JSON valid.')}
   if(!Array.isArray(raw)||raw.length<2000)throw Error('Registrul AMCCRS are sub 2000 de înregistrări sau un răspuns invalid.');
   return {html,raw};
  }catch(error){
   // Never log a request URL with its nonce or upstream response body.
   const message=error instanceof Error?error.message:'Eroare necunoscută';
   const safeMessage=message.replace(/https?:\/\/\S+/g,'[URL omis]');
   if(attempt===attempts)throw Error('AMCCRS: '+attempts+' încercări eșuate; '+safeMessage);
   logger('AMCCRS: încercarea '+attempt+'/'+attempts+' a eșuat; '+safeMessage+'. Reîncerc.');
   await sleep(2000*2**(attempt-1));
  }
 }
 throw Error('AMCCRS: nicio încercare efectuată.');
}

export {PAGE_URL};
