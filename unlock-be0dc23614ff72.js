// Public loader only. Passwords and raw content keys are never persisted.
const config={"tag":"965b654724d820a3700099cd","salt":"fBuClSqs88lZAUc0wmw6YA==","wrap":"KBLMsFh7PUMx2t1Xg4+/EsCnV0Tje0GVq88JJOHf6HcwYdeOHeZHon399IqapAsXlLyK06osGdVW2JpY","version":"969addae1b7bb2d3","core":"ce8ce99476c526ca3c9cb0a85069e2418.bin","size":312257}
const base=new URL('./',location.href)
const $=id=>document.getElementById(id)
const form=$('unlock'),field=$('secret'),go=$('go'),hint=$('hint'),meter=$('meter')
const say=(message,bad=false)=>{hint.className=bad?'bad':'';hint.textContent=message}
const utf8=new TextEncoder(),decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const keyId='talklane.key.'+config.tag
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('talklane.lock.'+config.tag):null
let entered=false,dbPromise,lastKey,auto=false
function listeners(){
 if(channel)channel.onmessage=e=>{if(e.data==='lock')location.reload()}
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 addEventListener('storage',e=>{if(e.key==='talklane:lock:'+config.tag)location.reload()})
}
listeners()
function db(){
 return dbPromise??=new Promise((yes,no)=>{
  const r=indexedDB.open('talklane-access-v1',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('keys')
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();dbPromise=null};yes(r.result)}
  r.onerror=r.onblocked=()=>no(Error('storage'))
 }).catch(e=>{dbPromise=null;throw e})
}
async function access(action,key){
 const d=await db()
 return new Promise((yes,no)=>{
  const t=d.transaction('keys',action==='get'?'readonly':'readwrite'),s=t.objectStore('keys')
  const req=action==='put'?s.put(key,keyId):s[action](keyId)
  t.oncomplete=()=>yes(req.result)
  t.onabort=t.onerror=()=>no(t.error||Error('storage'))
 })
}
async function forget(){
 if(auto){
  await access('delete')
  if(await access('get'))throw Error('device')
 }else await access('delete').catch(()=>{})
 try{localStorage.setItem('talklane:lock:'+config.tag,String(Date.now()))}catch{}
 channel?.postMessage('lock')
 location.replace(location.href)
}
const params=(iv,context)=>({name:'AES-GCM',iv,additionalData:utf8.encode('Talklane|1|'+config.tag+'|'+context),tagLength:128})
async function unlock(password){
 const input=utf8.encode(password.toUpperCase().replace(/[\s-]/g,''))
 const material=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveKey'])
 input.fill(0)
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',iterations:600000,hash:'SHA-256',salt:decode(config.salt)},material,{name:'AES-GCM',length:256},false,['unwrapKey'])
 const wrapped=decode(config.wrap)
 return crypto.subtle.unwrapKey('raw',wrapped.slice(12),key,params(wrapped.slice(0,12),'wrap'),{name:'AES-GCM'},false,['decrypt','encrypt'])
}
async function prepare(key,save){
 const decrypt=async(ctx,buffer)=>{
  const x=new Uint8Array(buffer)
  if(x.length<28)throw Error('invalid')
  return new Uint8Array(await crypto.subtle.decrypt(params(x.slice(0,12),ctx),key,x.subarray(12)))
 }
 const encrypt=async(ctx,x)=>{
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const b=await crypto.subtle.encrypt(params(iv,ctx),key,x)
  const out=new Uint8Array(b.byteLength+12);out.set(iv);out.set(new Uint8Array(b),12);return out
 }
 const progress=(n,total)=>{meter.hidden=false;meter.max=total;meter.value=n;say('正在本机加密已有下载 · '+n+' / '+total)}
 const url=new URL(config.core,base).href
 const c=await (async()=>{try{return await caches.open('talklane-launch-locked-1')}catch{return null}})()
 let data
 go.textContent='正在打开练习…'
 for(let i=-1;i<2;i++){
  try{
   const res=i<0?await c?.match(url):await fetch(url,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(35000)})
   if(!res?.ok)continue
   const sealed=await res.arrayBuffer()
   if(sealed.byteLength!==config.size)continue
   const raw=await decrypt('core|'+config.version,sealed)
   const src=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
   data=JSON.parse(await new Response(src).text())
   raw.fill(0)
   if(i>=0&&c)await c.put(url,new Response(sealed)).catch(()=>{})
   break
  }catch{}
 }
 if(!data||data.version.version!==config.version)throw Error('load')
 let memoryOnly=false
 if(save&&!auto){
  try{
   await access('put',key)
   const saved=await access('get')
   if(!saved||saved.extractable!==false)throw Error('remember')
   auto=true
  }catch{memoryOnly=true}
 }
 if(!save&&!auto)await access('delete').catch(()=>{})
 const src=URL.createObjectURL(new Blob([data.code.start],{type:'text/javascript'}))
 try{
  const mod=await import(src)
  await mod.start({base,tag:config.tag,decrypt,encrypt,progress,remembered:auto,forget,memoryOnly},data)
  entered=true
 }finally{URL.revokeObjectURL(src)}
}
function ready(label='解锁并进入'){go.textContent=label;go.disabled=false;meter.hidden=true;field.disabled=false}
function fail(){
 if(!form.isConnected){
  document.body.replaceChildren()
  const retry=document.createElement('button')
  retry.textContent='练习启动失败，点此重新加载'
  retry.onclick=()=>location.reload()
  document.body.append(retry)
 }else{
  say('练习资源未加载完成。检查网络后点重试，已有进度会保留。',true)
  ready('重新加载')
 }
}
$('show').onclick=()=>{
 const show=field.type==='password'
 field.type=show?'text':'password'
 $('show').textContent=show?'隐藏':'显示'
 $('show').setAttribute('aria-label',$('show').textContent+'口令')
}
form.addEventListener('submit',async e=>{
 e.preventDefault()
 if(go.disabled||entered)return
 say('');go.disabled=true;go.textContent='正在本机核对…'
 let key=lastKey
 if(!key){
  const pass=field.value
  field.value=''
  try{key=await unlock(pass)}
  catch{ready();say('口令不匹配，请核对后再试。可以直接粘贴完整口令。',true);field.focus();return}
 }
 lastKey=key;field.required=false;field.disabled=true
 try{await prepare(key,$('remember').checked)}catch{fail()}
})
field.addEventListener('input',()=>{lastKey=null;field.required=true})
async function begin(){
 if(!isSecureContext||!crypto.subtle||typeof DecompressionStream!=='function'){
  go.textContent='请更新浏览器';say('请使用新版 Safari、Chrome 或 Edge，通过原网址打开。',true);return
 }
 try{lastKey=await access('get')}catch{}
 if(!lastKey||lastKey.extractable!==false||lastKey.algorithm?.name!=='AES-GCM'){lastKey=null;ready();return}
 auto=true;field.required=false;field.disabled=true
 try{await prepare(lastKey,true)}catch{fail()}
}
begin()
