import {appKey,locketKey} from './config.js'
import {decode,media,stamp} from './data.js'
const $=id=>document.getElementById(id)
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x}
const auth=$('auth'),view=$('view'),status=$('status')
let session,tab='chat',thread=null,next=null,run=0,busy=false,names=new Map(),seen=new Set(),prefs={theme:'plum',columns:4}
async function request(url,token,body,method){
 const headers={}
 if(token)headers.Authorization='Bearer '+token
 if(body)headers['Content-Type']='application/json'
 const r=await fetch(url,{method:method||(body?'POST':'GET'),headers,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',redirect:'error'})
 if(!r.ok)throw Error(r.status===403?'Máy chủ từ chối quyền truy cập (403).':r.status===401?'Phiên đã hết hạn. Đăng nhập lại.':r.status===429?'Đã gửi quá nhiều yêu cầu. Hãy thử lại sau.':'Yêu cầu không thành công (HTTP '+r.status+').')
 return r.json()
}
const explain=e=>e instanceof TypeError?'Trình duyệt không kết nối được dịch vụ. Kiểm tra mạng hoặc quyền truy cập web.':e.message
async function sign(form,key){
 const data=new FormData(form)
 form.elements.password.value=''
 const res=await request('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+key,null,{email:data.get('email').trim(),password:data.get('password'),returnSecureToken:true})
 if(!res.idToken||!res.localId)throw Error('Cần xác minh thêm trong ứng dụng gốc.')
 return {localId:res.localId,idToken:res.idToken,expiresIn:res.expiresIn}
}
auth.onsubmit=async e=>{
 e.preventDefault();const b=auth.querySelector('button'),out=auth.querySelector('output');b.disabled=true;out.textContent='Đang xác thực…'
 try{
  session=await sign(auth,locketKey);auth.reset();$('login').hidden=true;$('shell').hidden=false
  names.set(session.localId,'Bạn');openTab('camera')
  const ttl=Math.max(1,Math.min(3300,Number(session.expiresIn||3600)-60))*1000
  expires=Date.now()+ttl
  setTimeout(signOut,ttl)
 }catch(err){out.textContent=explain(err)}finally{b.disabled=false}
}
const base='https://firestore.googleapis.com/v1/projects/locket-4252a/databases/'
const esc=encodeURIComponent
async function page(path,order,cursor,db='(default)'){
 const q=new URLSearchParams({pageSize:'80'})
 if(order)q.set('orderBy',order+' desc')
 if(cursor)q.set('pageToken',cursor)
 const data=await request(base+db+'/documents/'+path+'?'+q,session.idToken)
 return {items:(data.documents||[]).map(decode),next:data.nextPageToken}
}
const label=id=>names.get(id)||'Bạn · '+String(id||'').slice(-5)
const lookup=new Map()
let profiles=true
function profile(id){
 if(!id||names.has(id)||!profiles)return Promise.resolve(label(id))
 if(!lookup.has(id))lookup.set(id,request('https://api.locketcamera.com/fetchUserV2',session.idToken,{data:{user_uid:id}}).then(r=>{
  const p=r.result?.data||r.result||r.data||r
  const n=[p.first_name||p.firstName,p.last_name||p.lastName].filter(Boolean).join(' ')||p.username
  if(n)names.set(id,n)
  return label(id)
 }).catch(()=>{profiles=false;return label(id)}))
 return lookup.get(id)
}
let queue=Promise.resolve()
function row(ids,preview,date,action){
 const button=el(action?'button':'div',null,'row'),avatar=el('b','♥'),info=el('div'),title=el('strong',ids.map(label).join(', ')||'Hội thoại Locket')
 info.append(title,el('p',preview));button.append(avatar,info,el('time',stamp(date)))
 if(action)button.onclick=action
 view.append(button)
 queue=queue.then(async()=>{if(!button.isConnected)return;const titleText=(await Promise.all(ids.map(profile))).join(', ');if(titleText){title.textContent=titleText;avatar.textContent=titleText[0].toUpperCase()}})
}
function photo(m){
 const src=media(m.thumbnail_url||m.thumbnailUrl||m.image_url||m.imageUrl),video=media(m.video_url||m.videoUrl)
 if(!src&&!video)return
 const b=el('button',null,'tile'),img=el(src?'img':'video')
 img.loading='lazy';img.alt='Kỷ niệm';img.src=src||video
 b.append(img,el('span',video?'▶':''))
 b.onclick=()=>{
  const area=$('preview').querySelector('article'),full=el(video?'video':'img')
  full.src=video||src;full.controls=true
  area.replaceChildren(full,el('h3',m.caption||''),el('p',label(m.user)+' · '+stamp(m.date)))
  $('preview').showModal()
 }
 view.append(b)
}
function render(d){
 const me=session.localId
 if(tab==='calendar'){entries.push(d.moment||d);return}
 if(tab==='photos')return photo(d.moment||d)
 if(tab==='friends')return row([d.user||d.id],'Bạn Locket',null)
 if(thread){
  const b=el('div',d.body||'Tin nhắn đa phương tiện','line'+(d.sender===me?' mine':''))
  if(d.sender!==me)b.prepend(el('strong',label(d.sender)+'\n'))
  const src=media(d.thumbnail_url)
  if(src){const img=el('img');img.src=src;img.width=145;b.append(img)}
  b.append(el('div',(d.reactions||[]).map(x=>x.emoji).filter(Boolean).join('')),el('time',stamp(d.created_at)));view.append(b)
 }else{
  const ids=(d.members||[]).filter(x=>x!==me)
  row(ids,d.latest_message?.body||'Mở hội thoại',d.last_updated||d.latest_message?.created_at,()=>openTab('chat',{id:d.id,ids}))
 }
}
async function load(more=false){
 if(busy)return
 const seq=run;busy=true;status.textContent='Đang tải…';$('more').hidden=true
 const user=esc(session.localId)
 try{
 const result=await (['photos','calendar'].includes(tab)?page('history/'+user+'/entries','date',next,'locket'):tab==='friends'?page('users/'+user+'/friends',null,next):thread?page('conversations/'+esc(thread.id)+'/messages','created_at',next):page('users/'+user+'/conversations','last_updated',next))
 if(seq!==run)return
 for(const d of result.items)if(!seen.has(d.id)){render(d);seen.add(d.id)}
 if(tab==='calendar')drawMonth()
 next=result.next
 status.textContent=seen.size?(thread?'Mới nhất ở trên · ':'')+(tab==='calendar'?entries.length:view.childElementCount)+' mục'+(next?' · Còn trang tiếp theo':''):'Locket chưa trả về dữ liệu.'
 $('more').hidden=!next
 }catch(e){if(seq===run){status.textContent=explain(e);$('more').hidden=!more}}finally{if(seq===run)busy=false}
}
function openTab(t,detail=null){
 if(t!=='camera')stopCamera()
 $('studio').hidden=t!=='camera'
 $('refresh').hidden=t==='camera'
 $('more').hidden=true
 status.textContent=''
 entries=[]
 $('month').hidden=t!=='calendar'
 $('people').hidden=!!detail||!['chat','friends'].includes(t)
 $('chats').classList.toggle('active',t==='chat')
 $('friends').classList.toggle('active',t==='friends')
 $('shell').dataset.tab=t
 tab=t;thread=detail;next=null;seen.clear();run++;busy=false;view.replaceChildren()
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===(tab==='friends'?'chat':tab)))
 $('heading').textContent=thread?thread.ids.map(label).join(', ')||'Trò chuyện':{camera:'Chụp ảnh',calendar:'Kỷ niệm',photos:'♥ Locket',chat:'Tin nhắn',friends:'Bạn bè'}[tab]
 $('refresh').textContent=thread?'← Hội thoại':'↻ Làm mới'
 view.className=['calendar','photos'].includes(tab)?'grid c'+prefs.columns:''
 if(t!=='camera')load()
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>openTab(b.dataset.tab))
let expires=0,entries=[],month=new Date(),selected=0
function signOut(){
 session=null;run++;stopCamera();clearDraft();names.clear();lookup.clear()
 $('shell').hidden=true
 document.querySelectorAll('dialog').forEach(d=>d.close())
 view.replaceChildren()
 location.replace(location.href)
}
$('exit').onclick=signOut
window.addEventListener('pageshow',e=>{if(e.persisted)signOut()})
document.addEventListener('visibilitychange',()=>{if(session&&Date.now()>=expires)signOut()})
$('chats').onclick=()=>openTab('chat')
$('friends').onclick=()=>openTab('friends')
function drawMonth(){
 const y=month.getFullYear(),m=month.getMonth(),days=$('days'),groups=new Map()
 $('period').textContent='Tháng '+(m+1)+' · '+y
 days.replaceChildren();view.replaceChildren()
 for(const name of ['T2','T3','T4','T5','T6','T7','CN'])days.append(el('small',name))
 for(const item of entries){
  const d=new Date(item.date<1e11?item.date*1000:item.date)
  if(d.getFullYear()!==y||d.getMonth()!==m)continue
  if(!groups.has(d.getDate()))groups.set(d.getDate(),[])
  groups.get(d.getDate()).push(item)
 }
 for(let i=0;i<(new Date(y,m,1).getDay()+6)%7;i++)days.append(el('span'))
 for(let i=1;i<=new Date(y,m+1,0).getDate();i++){
  const b=el('button',i),items=groups.get(i)||[],src=media(items[0]?.thumbnail_url||items[0]?.thumbnailUrl)
  if(src){const img=el('img');img.src=src;img.alt='Ngày '+i;b.replaceChildren(img)}
  b.disabled=!items.length;b.classList.toggle('active',i===selected)
  b.onclick=()=>{selected=selected===i?0:i;drawMonth()}
  days.append(b)
 }
 for(const [day,items] of groups)if(!selected||day===selected)items.forEach(photo)
}
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{
 month=new Date(month.getFullYear(),month.getMonth()+delta,1);selected=0;drawMonth()
}
$('more').onclick=()=>load(true)
$('refresh').onclick=()=>openTab(tab)
$('prefs').onclick=()=>$('settings').showModal()
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.parentElement.close())
$('preview').onclose=()=>$('preview').querySelector('article').replaceChildren()
function apply(p){
 prefs={theme:p.theme==='night'?'night':'plum',columns:[3,4,5].includes(+p.columns)?+p.columns:4}
 document.body.className=prefs.theme;$('theme').value=prefs.theme;$('columns').value=prefs.columns
 if(['calendar','photos'].includes(tab))view.className='grid c'+prefs.columns
 localStorage.setItem('sona-settings',JSON.stringify(prefs))
}
try{apply(JSON.parse(localStorage.getItem('sona-settings'))||prefs)}catch{}
const read=()=>({theme:$('theme').value,columns:Number($('columns').value)})
$('apply').onclick=()=>{apply(read());$('settings').close()}
$('cloud').onsubmit=async e=>{
 e.preventDefault();const form=e.target,out=form.querySelector('output'),save=e.submitter.value==='save'
 out.textContent='Đang kết nối…'
 try{
 const u=await sign(form,appKey),url='https://firestore.googleapis.com/v1/projects/database-f972e/databases/(default)/documents/sona_preferences/'+esc(u.localId)
 const p=read()
 const d=await request(url,u.idToken,save?{fields:{theme:{stringValue:p.theme},columns:{integerValue:String(p.columns)}}}:null,save?'PATCH':'GET')
 apply(decode(d));out.textContent=save?'Đã lưu trên Firebase.':'Đã áp dụng cài đặt.'
 }catch(err){out.textContent=explain(err)}
}

import {upload,publish,matches} from './publish.js'
const video=document.querySelector('#studio video'),canvas=document.querySelector('#studio canvas')
const feedback=$('feedback'),ctx=canvas.getContext('2d')
let generation=0,facing='user',pending=null,sending=false
function stopCamera(){
 generation++
 video.srcObject?.getTracks().forEach(t=>t.stop())
 video.srcObject=null
 video.hidden=$('snap').hidden=$('flip').hidden=true
 $('start').hidden=!canvas.hidden
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()})
window.addEventListener('pagehide',stopCamera)
async function startCamera(){
 stopCamera()
 const seq=generation
 feedback.textContent='Đang mở camera…'
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1440},height:{ideal:1080}}})
  if(seq!==generation){stream.getTracks().forEach(t=>t.stop());return}
  video.srcObject=stream
  video.classList.toggle('mirror',(stream.getVideoTracks()[0].getSettings().facingMode||facing)==='user')
  video.hidden=false
  await video.play()
  if(seq!==generation)return
  $('snap').hidden=$('flip').hidden=false
  $('start').hidden=true
  feedback.textContent=''
 }catch{
  if(seq!==generation)return
  stopCamera()
  feedback.textContent='Không mở được camera. Hãy cấp quyền camera trong Safari hoặc Chrome, hoặc bấm Chọn ảnh.'
 }
}
$('start').onclick=startCamera
$('flip').onclick=()=>{facing=facing==='user'?'environment':'user';startCamera()}
function crop(source,w,h,mirror){
 const side=Math.min(w,h)
 if(!side)return
 const size=Math.min(side,1080)
 canvas.width=canvas.height=size
 if(mirror){ctx.translate(size,0);ctx.scale(-1,1)}
 ctx.drawImage(source,(w-side)/2,(h-side)/2,side,side,0,0,size,size)
 canvas.hidden=$('draft').hidden=$('reset').hidden=false
 stopCamera()
 feedback.textContent=''
}
$('snap').onclick=()=>crop(video,video.videoWidth,video.videoHeight,video.classList.contains('mirror'))
$('pick').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 stopCamera()
 const seq=generation,img=new Image()
 img.src=URL.createObjectURL(file)
 try{
  await img.decode()
  if(seq===generation)crop(img,img.naturalWidth,img.naturalHeight,false)
 }catch{feedback.textContent='Không đọc được ảnh. Hãy chọn JPEG, PNG hoặc WebP.'}
 finally{URL.revokeObjectURL(img.src)}
}
function clearDraft(){
 pending=null
 canvas.hidden=$('draft').hidden=$('reset').hidden=$('check').hidden=$('done').hidden=true
 canvas.width=1
 $('caption').value=''
 $('start').hidden=false
 feedback.textContent=''
}
$('reset').onclick=()=>{clearDraft();startCamera()}
async function webp(){
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.9))
 if(blob?.type==='image/webp')return blob
 const [{default:init},{defaultOptions}]=await Promise.all([import('./codec/webp_enc.js'),import('./codec/meta.js')])
 const encoder=await init(),size=canvas.width
 const bytes=encoder.encode(ctx.getImageData(0,0,size,size).data,size,size,{...defaultOptions,quality:90})
 if(!bytes?.length)throw Error('Không chuyển được ảnh sang WebP.')
 return new Blob([bytes],{type:'image/webp'})
}
function lock(value){
 sending=value
 for(const id of ['pick','reset','caption','send','check','done'])$(id).disabled=value||!!pending&&!['check','done'].includes(id)
}
function complete(){
 clearDraft()
 lock(false)
 feedback.textContent='Đã đăng lên Locket.'
}
$('done').onclick=()=>{clearDraft();lock(false)}
async function verify(){
 feedback.textContent='Đang kiểm tra Kỷ niệm…'
 for(const delay of [0,1200,3000]){
  await new Promise(resolve=>setTimeout(resolve,delay))
  try{
   const recent=await page('history/'+esc(session.localId)+'/entries','date',null,'locket')
   if(matches(recent.items,pending,session.localId))return complete()
  }catch{break}
 }
 feedback.textContent='Chưa xác nhận được bài đăng. Kiểm tra Locket trên điện thoại để tránh gửi trùng.'
 $('check').hidden=$('done').hidden=false
}
$('check').onclick=async()=>{lock(true);try{await verify()}finally{lock(false)}}
$('send').onclick=async()=>{
 if(sending||pending||canvas.hidden||!confirm('Đăng ảnh này cho tất cả bạn bè trên Locket?'))return
 generation++
 lock(true)
 try{
  feedback.textContent='Đang tải ảnh lên Firebase…'
  pending=await upload(await webp(),session)
  feedback.textContent='Đang đăng lên Locket…'
  if(await publish(pending,$('caption').value.trim(),session.idToken).catch(()=>false))complete()
  else await verify()
 }catch(e){feedback.textContent=explain(e)}
 finally{lock(false)}
}
