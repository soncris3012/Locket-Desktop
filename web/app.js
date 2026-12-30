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
 return {localId:res.localId,idToken:res.idToken,expiresIn:res.expiresIn,refreshToken:res.refreshToken}
}
auth.onsubmit=async e=>{
 e.preventDefault();const b=auth.querySelector('button'),out=auth.querySelector('output');b.disabled=true;out.textContent='Đang xác thực…'
 try{
  const remember=$('keepSession').checked
  const user=await sign(auth,locketKey)
  auth.reset()
  await startSession(user,remember)
 }catch(err){out.textContent=explain(err)}finally{b.disabled=false}
}
const base='https://firestore.googleapis.com/v1/projects/locket-4252a/databases/'
const esc=encodeURIComponent
async function page(path,order,cursor,db='(default)',size=80){
 const q=new URLSearchParams({pageSize:String(size)})
 if(order)q.set('orderBy',order+' desc')
 if(cursor)q.set('pageToken',cursor)
 const data=await request(base+db+'/documents/'+path+'?'+q,session.idToken)
 return {items:(data.documents||[]).map(decode),next:data.nextPageToken}
}
const label=id=>names.get(id)||'Bạn · '+String(id||'').slice(-5)
let myHandle
const lookup=new Map(),avatars=new Map()
function face(id){
 const icon=el('b',label(id)[0],'face')
 if(avatars.has(id)){const img=el('img');img.src=avatars.get(id);img.alt='';icon.replaceChildren(img)}
 return icon
}

function profile(id){
 if(!id||(names.has(id)&&id!==session?.localId)||!session)return Promise.resolve(label(id))
 if(!lookup.has(id))lookup.set(id,request('https://api.locketcamera.com/fetchUserV2',session.idToken,{data:{user_uid:id}}).then(r=>{
  const raw=r.result?.data||r.result||r.data||r,p=raw.user||raw.profile||raw
  if(id===session?.localId)myHandle=p.username
  const n=[p.first_name||p.firstName,p.last_name||p.lastName].filter(Boolean).join(' ')||p.display_name||p.displayName||p.username
  const pic=media(p.profile_picture_url||p.profilePictureUrl||p.photo_url||p.profile_pic_url)
  if(pic)avatars.set(id,pic)
  if(n&&session&&id!==session.localId)names.set(id,n)
  return label(id)
 }).catch(()=>{lookup.delete(id);return label(id)}))
 return lookup.get(id)
}
let queue=Promise.resolve()
function row(ids,preview,date,action){
 const button=el(action?'button':'div',null,'row'),avatar=el('b','♥'),info=el('div'),title=el('strong',ids.map(label).join(', ')||'Hội thoại Locket')
 info.append(title,el('p',preview));button.append(avatar,info,el('time',stamp(date)))
 if(action)button.onclick=action
 view.append(button)
 queue=queue.then(async()=>{if(!button.isConnected)return;const titleText=(await Promise.all(ids.map(profile))).join(', ');if(titleText){title.textContent=titleText;avatar.replaceWith(face(ids[0]))}})
}
async function playMoment(player){
 try{
  await player.play()
 }catch(error){
  if(!player.isConnected||document.hidden||error.name==='AbortError')return
  if(error.name==='NotAllowedError'&&!player.muted){
   player.muted=true
   try{await player.play();return}catch{}
  }
  if(player.isConnected)player.retryControl.hidden=false
 }
}
function photo(m,before=null){
 const src=media(m.thumbnail_url||m.thumbnailUrl||m.image_url||m.imageUrl),video=media(m.video_url||m.videoUrl)
 if((!src&&!video)||(tab==='photos'&&clipsOnly&&!video))return
 const b=el('button',null,'tile'),img=el(src?'img':'video')
 img.loading='lazy';img.alt='Kỷ niệm';img.src=src||video
 if(src){b.momentPreview={src,date:m.date,user:m.user,caption:m.caption||''};trackMoment(b.momentPreview)}
 b.append(img,el('span',video?'▶':''))
 b.onclick=()=>{
  const inline=tab==='photos'
  const area=inline?$('focusPost'):$('preview').querySelector('article'),full=el(video?'video':'img')
  if(video){
   full.controls=true;full.playsInline=true
   if(src)full.poster=src
   const retry=el('button','Video chưa phát được · Thử lại')
   retry.hidden=true
   full.onerror=()=>{retry.hidden=false}
   retry.onclick=()=>{
    retry.hidden=true;full.load()
    full.play().catch(()=>{if(full.isConnected)retry.hidden=false})
   }
   full.onplaying=()=>{retry.hidden=true}
   full.retryControl=retry
  }
  full.src=video||src
  const author=el('div',null,'author'),who=el('strong',names.get(m.user)||'Đang tải tên…')
  author.append(face(m.user),who,el('time',stamp(m.date)))
  if(m.user){
   const link=el('button','Xem ảnh ›')
   link.onclick=()=>{if(!inline)$('preview').close();selectAuthor(m.user)}
   author.append(link)
  }
  if(inline)area.querySelector('video')?.pause()
  area.replaceChildren(full,el('h3',m.caption||''),author)
  profile(m.user).then(n=>{
   who.textContent=n
   author.firstChild.replaceWith(face(m.user))
  })
  if(video)full.after(full.retryControl)
  if(m.user===session.localId)addViewers(area,m)
  if(inline)showPost(b,m,full,author)
  else $('preview').showModal()
  if(video&&!document.hidden)playMoment(full)
 }
 view.insertBefore(b,before)
}
function render(d){
 const me=session.localId
 if(tab==='calendar'){entries.push(moment(d));return}
 if(tab==='photos')return photo(moment(d))
 if(tab==='friends'){
  const id=friendID(d)
  return row([id],'Xem ảnh và video ›',null,()=>selectAuthor(id))
 }
 if(thread){
  const mine=d.sender===me,wrap=el('div',null,'msg'+(mine?' own':'')),stack=el('div',null,'stack')
  const m=d.moment||d,src=media(m.thumbnail_url||m.thumbnailUrl||d.thumbnail_url)
  if(src){
   const card=el('div',null,'shot'),img=el('img');img.src=src;img.alt='Ảnh Locket'
   card.append(img);if(m.caption)card.append(el('span',m.caption));stack.append(card)
  }
  if(d.body||!src)stack.append(el('div',d.body||'Tin nhắn đa phương tiện','bubble'))
  const icons=(d.reactions||[]).map(x=>x.emoji).filter(Boolean).join('')
  if(icons)stack.append(el('span',icons,'react'))
  if(!mine)wrap.append(face(d.sender))
  wrap.append(stack);wrap.title=stamp(d.created_at)
  wrap.dataset.time=d.created_at||0
  if(d.created_at)stack.append(el("time",stamp(d.created_at)))
  view.prepend(wrap)
 }else{
  const ids=(d.members||[]).filter(x=>x!==me)
  row(ids,d.latest_message?.body||'Mở hội thoại',d.last_updated||d.latest_message?.created_at,()=>openTab('chat',{id:d.id,ids}))
 }
}
const manualMore=$('more')
const gridEnd=el('div',null,'gridEnd')
gridEnd.hidden=true
gridEnd.setAttribute('role','status')
view.after(gridEnd)
const historyPages=new Set()
function loadNearEnd(){
 if(tab!=='photos'||selectedTile||busy||!next||gridEnd.hidden||gridEnd.textContent)return
 if(gridEnd.getBoundingClientRect().top<=window.innerHeight+480)load(true)
}
const observer=window.IntersectionObserver && new window.IntersectionObserver(entries=>{
 if(entries.some(entry=>entry.isIntersecting))loadNearEnd()
},{rootMargin:'0px 0px 480px 0px'})
if(!observer){
 window.addEventListener('scroll',loadNearEnd,{passive:true})
 window.addEventListener('resize',loadNearEnd)
}
function trackHistoryPage(cursor,following){
 historyPages.add(cursor)
 if(following&&historyPages.has(following)){
  next=null
  throw Error('Lịch sử bị lặp. Hãy làm mới bảng tin.')
 }
}
async function load(more=false){
 if(busy)return
 const seq=run;busy=true;status.textContent='Đang tải…';manualMore.hidden=true
 if(tab==='photos'){
  observer?.disconnect()
  gridEnd.hidden=false
  gridEnd.textContent='Đang tải ảnh…'
 }
 const user=esc(session.localId)
 try{
 if(tab==='photos'&&(authorId||clipsOnly)){
  const before=view.childElementCount,visited=new Set()
  do{
   visited.add(next)
   const batch=await page('history/'+user+'/entries','date',next,'locket')
   if(seq!==run)return
   for(const d of batch.items){
    const m=moment(d)
    if(!seen.has(d.id)){seen.add(d.id);if(!authorId||m.user===authorId)photo(m)}
   }
   trackHistoryPage(next,batch.next)
   next=batch.next
   status.textContent='Đang tìm ảnh · '+view.childElementCount+' mục'
  }while(next&&view.childElementCount-before<12&&visited.size<8)
  const n=view.childElementCount
  status.textContent=(n?n+' ảnh và video':next?'Chưa thấy ảnh trong các trang đã tải':'Không có ảnh được chia sẻ trong lịch sử')
  gridEnd.textContent=''
  return
 }
 const result=await (['photos','calendar'].includes(tab)?page('history/'+user+'/entries','date',next,'locket'):tab==='friends'?page('users/'+user+'/friends',null,next):thread?page('conversations/'+esc(thread.id)+'/messages','created_at',next):page('users/'+user+'/conversations','last_updated',next))
 if(seq!==run)return
 const offset=view.scrollHeight-view.scrollTop
 for(const d of result.items)if(!seen.has(d.id)){render(d);seen.add(d.id)}
 if(thread){
  view.scrollTop=more?view.scrollHeight-offset:view.scrollHeight
  status.textContent=seen.size?'':'Chưa có tin nhắn.'
  next=result.next;manualMore.hidden=!next;return
 }
 if(tab==='calendar')drawMonth()
 if(tab==='photos'){trackHistoryPage(next,result.next);gridEnd.textContent=''}
 next=result.next
 status.textContent=seen.size?(tab==='calendar'?entries.length:view.childElementCount)+' mục'+(next?' · Còn trang tiếp theo':''):'Locket chưa trả về dữ liệu.'
 manualMore.hidden=tab==='photos'||!next
 }catch(e){
  if(seq===run){
   status.textContent=explain(e)
   if(tab==='photos'){
    const retry=el('button',next?'Thử lại':'Làm mới')
    retry.onclick=()=>next?load(true):openTab('photos')
    gridEnd.replaceChildren(el('span',explain(e)),retry)
    status.textContent=''
   }else manualMore.hidden=!more
  }
 }finally{
  if(seq===run){
   busy=false
   if(tab==='photos'&&!gridEnd.textContent){
    gridEnd.hidden=!next
    if(next){
     if(observer)observer.observe(gridEnd)
     else if(window.requestAnimationFrame)window.requestAnimationFrame(loadNearEnd)
    }
   }
  }
 }
}
function openTab(t,detail=null){
 observer?.disconnect()
 historyPages.clear()
 gridEnd.hidden=true
 gridEnd.replaceChildren()
 leavePost(false)
 $('dock').hidden=t!=='photos'
 if(t==='photos'){
  $('accountMenu').replaceChildren(face(session.localId))
  profile(session.localId).then(()=>{if(session)$('accountMenu').replaceChildren(face(session.localId))})
 }
 closeChooser()
 $('filterBar').hidden=t!=='photos'
 if(t==='photos')showAuthor()
 if(t!=='camera')stopCamera()
 $('studio').hidden=t!=='camera'
 $('refresh').hidden=t==='camera'
 manualMore.hidden=true
 status.textContent=''
 entries=[]
 $('month').hidden=t!=='calendar'
 $('people').hidden=!!detail||!['chat','friends'].includes(t)
 $('chats').classList.toggle('active',t==='chat')
 $('friends').classList.toggle('active',t==='friends')
 if(t==='photos')manualMore.remove()
 else if(!manualMore.isConnected)$('dock').before(manualMore)
 $('shell').dataset.tab=t
 tab=t;thread=detail;next=null;seen.clear();run++;busy=false;view.replaceChildren()
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===(tab==='friends'?'chat':tab)))
 $('heading').textContent=thread?thread.ids.map(label).join(', ')||'Trò chuyện':{camera:'Chụp ảnh',calendar:'Kỷ niệm',photos:'♥ Locket',chat:'Tin nhắn',friends:'Bạn bè'}[tab]
 $('refresh').textContent=thread?'← Hội thoại':'↻ Làm mới'
 view.className=['calendar','photos'].includes(tab)?'grid c'+prefs.columns:''
 setupThread()
 if(t!=='camera')return load()
 return autoCamera()
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>openTab(b.dataset.tab))
let expires=0,entries=[],month=new Date(),selected=0
function resetPage(){
 clearTimeout(renewTimer)
 session=null;run++;stopCamera();clearDraft();names.clear();lookup.clear()
 $('shell').hidden=true
 document.querySelectorAll('dialog').forEach(d=>d.close())
 view.replaceChildren()
 window.location.replace(window.location.href)
}
async function signOut(){
 const old=active
 active=null
 if(old&&old===marker()){
  localStorage.removeItem(sessionKey)
  try{await storeTicket(old,null)}catch{}
 }
 resetPage()
}
$('exit').onclick=signOut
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
 for(const [day,items] of groups)if(!selected||day===selected)items.forEach(item=>photo(item))
}
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{
 month=new Date(month.getFullYear(),month.getMonth()+delta,1);selected=0;drawMonth()
}
manualMore.onclick=()=>load(true)
$('refresh').onclick=()=>openTab(tab)
$('prefs').onclick=()=>$('settings').showModal()
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.parentElement.close())
$('preview').onclose=()=>{
 const article=$('preview').querySelector('article'),video=article.querySelector('video')
 if(video){video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
 article.replaceChildren()
}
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

import {upload,publish,matches} from './publish.js?v=125'
import {QUICK_FILTERS,COLOR_PRESETS,ALL_FILTERS,PHOTOBOOTH_TEMPLATES,CAPTION_STYLES,SPOTIFY_SONGS,TREND_CAPTIONS,TAG_PALETTES,applyFilterToCanvas,composeStudio} from './studio.js?v=125'
import {computeStreak,parseRollcallResponse,buildWeeklyDumps} from './rollcall.js?v=125'
const video=document.querySelector('#studio video'),canvas=document.querySelector('#studio canvas')
const feedback=$('feedback'),ctx=canvas.getContext('2d')
let generation=0,facing='user',pending=null,sending=false
let activeFilter=QUICK_FILTERS[0],captureMode={type:'single'},capturedShots=[],captionStyle=CAPTION_STYLES[0]
let flashOn=false,micEnabled=true,timerOn=false,zoomed=false,videoMode=false,privateOnly=false
const selectedRecipients=new Set()
let mediaRecorder=null,recordedChunks=[],recInterval=null,recStarted=0
const clipPreview=$('clipPreview')
let clipFile=null
function updateFilterPreview(){
 video.style.filter=activeFilter.css==='none'?'':activeFilter.css
 const s=zoomed?1.5:1
 video.style.transform=(video.classList.contains('mirror')?'scaleX(-1) ':'')+(zoomed?`scale(${s})`:'')
 $('filterName').textContent=activeFilter.name
 $('filterToggle').style.color=activeFilter.id==='original'?'#fff':activeFilter.accent
 $('snap').style.outlineColor=videoMode?'#ef4444':(activeFilter.id==='original'?'':activeFilter.accent)
 Array.from($('filterRail').children).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===activeFilter.id)))
}
function updateModeBadge(){
 const badge=$('modeBadge')
 if(captureMode.type==='single'){badge.hidden=true;$('effectsBtn').style.color='#fff';return}
 const need=captureMode.type==='dual'?2:captureMode.template.slots
 const title=captureMode.type==='dual'?(captureMode.topLeft?'Chụp Kép (Góc Trái)':'Chụp Kép'):captureMode.template.name
 $('modeBadgeText').textContent=`${title} · ${capturedShots.length}/${need}`
 badge.hidden=false;$('effectsBtn').style.color='#ffda40'
}
function applyCaptionStyle(){
 const pill=$('captionPill'),prefix=$('captionPrefix'),input=$('caption')
 const bg=captionStyle.bgColors
 pill.style.background=bg.length>=2?`linear-gradient(90deg,${bg[0]},${bg[1]})`:'#0007'
 input.style.color=captionStyle.textColor||'#fff'
 prefix.style.color=captionStyle.textColor||'#fff'
 prefix.textContent=input.value?captionStyle.prefix:''
 Array.from($('styleDots').children).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===captionStyle.id)))
}
function composedCaption(){
 const t=$('caption').value.trim()
 if(!t)return ''
 return captionStyle.prefix&&!t.startsWith(captionStyle.prefix)?captionStyle.prefix+t:t
}
function renderRecipients(){
 const bar=$('recipientBar')
 bar.replaceChildren()
 const addTile=(labelText,active,iconNode,onClick)=>{
  const b=el('button');b.type='button';b.setAttribute('aria-pressed',String(active))
  const av=el('div',null,'rAvatar');av.append(iconNode)
  b.append(av,el('span',labelText))
  b.onclick=onClick;bar.append(b)
 }
 addTile('Riêng tư',privateOnly,el('b','🔒'),()=>{privateOnly=true;selectedRecipients.clear();renderRecipients()})
 addTile('Tất cả',!privateOnly&&!selectedRecipients.size,el('b','👥'),()=>{privateOnly=false;selectedRecipients.clear();renderRecipients()})
 for(const uid of contacts){
  const name=label(uid),on=!privateOnly&&selectedRecipients.has(uid)
  addTile(name,on,face(uid),()=>{
   privateOnly=false
   if(selectedRecipients.has(uid))selectedRecipients.delete(uid)
   else selectedRecipients.add(uid)
   renderRecipients()
  })
 }
 $('send').textContent=privateOnly?'⬇':'➤'
 $('send').title=privateOnly?'Lưu ảnh về máy':'Gửi lên Locket'
}
function enterPostMode(){
 $('sendBar').hidden=$('captionPill').hidden=$('draft').hidden=false
 $('camOverlay').hidden=$('captureSwitch').hidden=$('liveActions').hidden=$('historyPill').hidden=true
 $('saveLocal').hidden=false
 applyCaptionStyle();renderRecipients()
 if(!contacts.size)getPeople().then(()=>{if(!$('draft').hidden)renderRecipients()})
}
function exitPostMode(){
 $('sendBar').hidden=$('captionPill').hidden=$('draft').hidden=true
 $('camOverlay').hidden=$('captureSwitch').hidden=$('liveActions').hidden=$('historyPill').hidden=false
 $('historyBadge').textContent=String(view.childElementCount||0)
 updateModeBadge()
}
function discardClip(){
 if(clipPreview.src){
  clipPreview.pause()
  URL.revokeObjectURL(clipPreview.src)
  clipPreview.removeAttribute('src')
  clipPreview.load()
 }
 clipPreview.hidden=true
 clipFile=null
}
function stopRecording(){
 clearInterval(recInterval);recInterval=null
 $('recBadge').hidden=true;$('snap').classList.remove('recording')
 if(mediaRecorder&&mediaRecorder.state!=='inactive')mediaRecorder.stop()
}
function stopCamera(){
 stopRecording()
 if(!clipPreview.hidden)clipPreview.pause()
 generation++
 video.srcObject?.getTracks().forEach(t=>t.stop())
 video.srcObject=null
 video.hidden=$('snap').hidden=$('flip').hidden=true
 $('start').hidden=!canvas.hidden
}
async function autoCamera(){
 if(tab!=='camera'||!session||document.hidden||!canvas.hidden||pending||sending||video.srcObject)return
 $('historyBadge').textContent=String(view.childElementCount||0)
 const seq=generation
 try{
  const permission=await navigator.permissions.query({name:'camera'})
  if(permission.state!=='granted')return
 }catch{
  try{
   const devices=await navigator.mediaDevices.enumerateDevices()
   if(!devices.some(d=>d.kind==='videoinput'&&d.label))return
  }catch{return}
 }
 if(seq===generation&&tab==='camera'&&session&&!document.hidden&&canvas.hidden&&!pending&&!sending&&!video.srcObject)return startCamera()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  stopCamera()
  document.querySelectorAll('#focusPost video,#preview video').forEach(player=>player.pause())
 }else autoCamera()
})
window.addEventListener('pagehide',stopCamera)
async function startCamera(){
 stopCamera()
 $('start').hidden=true
 const seq=generation
 feedback.textContent='Đang mở camera…'
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:videoMode&&micEnabled,video:{facingMode:{ideal:facing},width:{ideal:1440},height:{ideal:1080}}})
  if(seq!==generation){stream.getTracks().forEach(t=>t.stop());return}
  video.srcObject=stream
  video.classList.toggle('mirror',(stream.getVideoTracks()[0].getSettings().facingMode||facing)==='user')
  video.hidden=false
  updateFilterPreview()
  await video.play()
  if(seq!==generation)return
  booth.hidden=record.hidden=$('snap').hidden=$('flip').hidden=false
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
function captureFilteredCanvas(source,w,h,mirror,applyZoom=false){
 const baseSide=Math.min(w,h)
 const side=applyZoom&&zoomed?baseSide*0.65:baseSide
 const size=Math.min(Math.round(side),1080)||1080
 const tmp=document.createElement('canvas')
 tmp.width=tmp.height=size
 const tctx=tmp.getContext('2d')
 if(activeFilter.css&&activeFilter.css!=='none')tctx.filter=activeFilter.css
 if(mirror){tctx.translate(size,0);tctx.scale(-1,1)}
 tctx.drawImage(source,(w-side)/2,(h-side)/2,side,side,0,0,size,size)
 tctx.setTransform(1,0,0,1,0,0);tctx.filter='none'
 applyFilterToCanvas(tmp,activeFilter)
 return tmp
}
function crop(source,w,h,mirror,applyZoom=false){
 if(!Math.min(w,h))return
 const shot=captureFilteredCanvas(source,w,h,mirror,applyZoom)
 if(captureMode.type==='single'){
  canvas.width=canvas.height=shot.width
  ctx.drawImage(shot,0,0)
  canvas.hidden=false
  stopCamera();enterPostMode()
  feedback.textContent=''
  return
 }
 capturedShots.push(shot)
 const need=captureMode.type==='dual'?2:captureMode.template.slots
 updateModeBadge()
 if(capturedShots.length>=need){
  composeStudio(captureMode,capturedShots,canvas)
  capturedShots=[]
  canvas.hidden=false
  stopCamera();enterPostMode()
  feedback.textContent=''
 }
}
async function startVideoRecording(){
 const stream=video.srcObject
 if(!stream||!window.MediaRecorder){feedback.textContent='Trình duyệt chưa hỗ trợ quay video trực tiếp.';return}
 const mp4Types=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm']
 const mime=mp4Types.find(t=>MediaRecorder.isTypeSupported(t))||''
 recordedChunks=[]
 try{
  mediaRecorder=new MediaRecorder(stream,mime?{mimeType:mime}:{videoBitsPerSecond:2000000})
 }catch{feedback.textContent='Không khởi tạo được trình quay video.';return}
 mediaRecorder.ondataavailable=e=>{if(e.data?.size)recordedChunks.push(e.data)}
 mediaRecorder.onstop=async()=>{
  clearInterval(recInterval);recInterval=null
  $('recBadge').hidden=true;$('snap').classList.remove('recording')
  const type=mediaRecorder?.mimeType||mime||'video/mp4'
  const blob=new Blob(recordedChunks,{type})
  if(!blob.size||blob.size>10000000){feedback.textContent='Video vượt quá 10 MB hoặc trống.';return}
  const url=URL.createObjectURL(blob)
  clipPreview.src=url;clipPreview.hidden=false
  try{
   await new Promise((res,rej)=>{clipPreview.onloadeddata=res;clipPreview.onerror=rej})
   const shot=captureFilteredCanvas(clipPreview,clipPreview.videoWidth||720,clipPreview.videoHeight||720,false,false)
   canvas.width=canvas.height=shot.width;ctx.drawImage(shot,0,0);canvas.hidden=false
   clipFile=new File([blob],'sona-video.mp4',{type:'video/mp4'})
   stopCamera();enterPostMode()
   feedback.textContent='Video có tiếng · '+(clipPreview.duration||0).toFixed(1)+' giây'
  }catch{feedback.textContent='Không xem trước được video vừa quay.'}
 }
 mediaRecorder.start(200)
 recStarted=Date.now()
 $('recBadge').hidden=false;$('snap').classList.add('recording')
 recInterval=setInterval(()=>{
  const s=Math.min(30,(Date.now()-recStarted)/1000)
  $('recBadge').querySelector('span').textContent=s.toFixed(1)+'s / 30s'
  if(s>=29.9)stopRecording()
 },100)
}
$('snap').onclick=async()=>{
 if(videoMode){
  if(mediaRecorder&&mediaRecorder.state==='recording')stopRecording()
  else startVideoRecording()
  return
 }
 if(timerOn){
  const c=$('studioCount');c.hidden=false
  for(const n of [3,2,1]){c.textContent=String(n);await new Promise(r=>setTimeout(r,1000))}
  c.hidden=true
 }
 if(flashOn){$('studioFlash').hidden=false;await new Promise(r=>setTimeout(r,150));$('studioFlash').hidden=true}
 crop(video,video.videoWidth,video.videoHeight,video.classList.contains('mirror'),true)
}
$('pick').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 await acceptFile(file,false)
}
async function acceptFile(file,recorded,sound=false){
 stopCamera()
 clearDraft()
 if(file.type.startsWith('video/')||/\.mp4$/i.test(file.name)){
  if(!/\.mp4$/i.test(file.name)||!file.size||file.size>10000000){
   feedback.textContent='Chọn video MP4 tối đa 10 MB.';return
  }
  const seq=generation
  feedback.textContent='Đang chuẩn bị video…'
  $('start').hidden=true
  try{
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Không đọc được video.')),15000)
    clipPreview.onloadeddata=()=>{clearTimeout(timer);resolve()}
    clipPreview.onerror=()=>{clearTimeout(timer);reject(Error('Không phát được MP4 này. Hãy thử H.264.'))}
    clipPreview.preload='auto'
    clipPreview.src=URL.createObjectURL(file)
   })
   if(seq!==generation)return
   if(!(clipPreview.duration>0&&(clipPreview.duration<=30 || (recorded && clipPreview.duration===Infinity))&&clipPreview.videoWidth))throw Error('Chọn video MP4 tối đa 30 giây.')
   captureMode={type:'single'};capturedShots=[]
   crop(clipPreview,clipPreview.videoWidth,clipPreview.videoHeight,false)
   clipFile=file.slice(0,file.size,'video/mp4')
   clipPreview.hidden=false
   feedback.textContent=recorded?(sound?'MP4 · Micro bật':'MP4 · Video không thu âm'):'MP4 · '+clipPreview.duration.toFixed(1)+' giây · Gửi tệp gốc kèm âm thanh và siêu dữ liệu nếu có.'
  }catch(err){if(seq===generation){clearDraft();feedback.textContent=explain(err)}}
  return
 }
 const seq=generation,img=new Image()
 img.src=URL.createObjectURL(file)
 try{
  await img.decode()
  if(seq===generation)crop(img,img.naturalWidth,img.naturalHeight,false)
 }catch{feedback.textContent='Không đọc được ảnh. Hãy chọn JPEG, PNG hoặc WebP.'}
 finally{URL.revokeObjectURL(img.src)}
}
function clearDraft(){
 discardClip()
 pending=null;capturedShots=[];privateOnly=false;selectedRecipients.clear();captionStyle=CAPTION_STYLES[0]
 canvas.hidden=$('check').hidden=$('done').hidden=true
 canvas.width=1
 $('caption').value=''
 $('start').hidden=false
 feedback.textContent=''
 exitPostMode()
}
$('reset').onclick=()=>{clearDraft();startCamera()}
$('historyPill').onclick=()=>openTab('photos')
$('flashBtn').onclick=()=>{flashOn=!flashOn;$('flashBtn').setAttribute('aria-pressed',String(flashOn))}
$('micBtn').onclick=()=>{micEnabled=!micEnabled;$('micBtn').setAttribute('aria-pressed',String(micEnabled));if(videoMode&&video.srcObject)startCamera()}
$('timerBtn').onclick=()=>{timerOn=!timerOn;$('timerBtn').setAttribute('aria-pressed',String(timerOn));$('timerBtn').textContent=timerOn?'3s':'⏱'}
$('zoomBtn').onclick=()=>{zoomed=!zoomed;$('zoomBtn').textContent=zoomed?'2×':'⤢';updateFilterPreview()}
$('filterToggle').onclick=()=>{$('camQuickBar').hidden=true;$('filterTray').hidden=false}
$('closeFilters').onclick=()=>{$('filterTray').hidden=true;$('camQuickBar').hidden=false}
$('cancelMode').onclick=()=>{captureMode={type:'single'};capturedShots=[];updateModeBadge()}
$('photoModeBtn').onclick=()=>{videoMode=false;$('photoModeBtn').classList.add('active');$('videoModeBtn').classList.remove('active');$('snap').classList.remove('videoMode');updateFilterPreview();if(video.srcObject)startCamera()}
$('videoModeBtn').onclick=()=>{videoMode=true;captureMode={type:'single'};capturedShots=[];updateModeBadge();$('videoModeBtn').classList.add('active');$('photoModeBtn').classList.remove('active');$('snap').classList.add('videoMode');updateFilterPreview();if(video.srcObject)startCamera()}
$('caption').oninput=applyCaptionStyle
function downloadCanvas(){
 if(clipFile){
  const a=el('a');a.href=URL.createObjectURL(clipFile);a.download='Sona-'+Date.now()+'.mp4';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000);return
 }
 canvas.toBlob(blob=>{
  if(!blob)return
  const a=el('a');a.href=URL.createObjectURL(blob);a.download='Sona-'+Date.now()+'.jpg';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 },'image/jpeg',0.93)
}
$('saveLocal').onclick=downloadCanvas
// Build filter rail & style dots
QUICK_FILTERS.forEach(f=>{
 const b=el('button',f.icon);b.type='button';b.dataset.id=f.id;b.title=f.name
 b.onclick=()=>{activeFilter=f;updateFilterPreview()}
 $('filterRail').append(b)
})
CAPTION_STYLES.forEach(st=>{
 const b=el('button');b.type='button';b.dataset.id=st.id;b.title=st.title
 b.onclick=()=>{captionStyle=st;applyCaptionStyle()}
 $('styleDots').append(b)
})
// Build Effects & Photobooth Sheet
function openEffectsSheet(){
 const body=$('effectsBody');body.replaceChildren()
 const dualSec=el('div',null,'studioSection');dualSec.append(el('h3','📷 Chụp Kép (Ảnh Lồng Ảnh)'))
 const dualRow=el('div',null,'boothRow')
 for(const [name,topLeft] of [['Chụp Kép',false],['Chụp Kép (Góc Trái)',true]]){
  const card=el('button',null,'boothCard');card.type='button'
  card.setAttribute('aria-pressed',String(captureMode.type==='dual'&&captureMode.topLeft===topLeft))
  const th=el('div','🖼','boothThumb');th.style.background='linear-gradient(135deg,#38bdf8,#2563eb)'
  card.append(th,el('span',name))
  card.onclick=()=>{captureMode={type:'dual',topLeft};capturedShots=[];videoMode=false;$('photoModeBtn').click();updateModeBadge();$('effectsDialog').close()}
  dualRow.append(card)
 }
 dualSec.append(dualRow);body.append(dualSec)
 for(const slots of [4,3,2,1]){
  const sec=el('div',null,'studioSection');sec.append(el('h3',`📸 Photobooth ${slots} Ảnh`))
  const row=el('div',null,'boothRow')
  PHOTOBOOTH_TEMPLATES.filter(t=>t.slots===slots).forEach(t=>{
   const card=el('button',null,'boothCard');card.type='button'
   card.setAttribute('aria-pressed',String(captureMode.type==='photobooth'&&captureMode.template.id===t.id))
   const th=el('div',t.badge,'boothThumb');th.style.background=`linear-gradient(135deg,${t.bg[0]},${t.bg[1]})`;th.style.borderColor=t.border
   card.append(th,el('span',t.name))
   card.onclick=()=>{captureMode={type:'photobooth',template:t};capturedShots=[];videoMode=false;$('photoModeBtn').click();updateModeBadge();$('effectsDialog').close()}
   row.append(card)
  })
  sec.append(row);body.append(sec)
 }
 const colSec=el('div',null,'studioSection');colSec.append(el('h3','🎨 Bộ Lọc Màu Meitu & Xingtu'))
 const grid=el('div',null,'presetGrid')
 COLOR_PRESETS.forEach(f=>{
  const b=el('button',f.name,'presetCard');b.type='button'
  b.setAttribute('aria-pressed',String(activeFilter.id===f.id))
  b.onclick=()=>{activeFilter=f;updateFilterPreview();$('effectsDialog').close()}
  grid.append(b)
 })
 colSec.append(grid);body.append(colSec)
 $('effectsDialog').showModal()
}
$('effectsBtn').onclick=$('moreEffects').onclick=openEffectsSheet
// Build Rich Caption Studio Sheet
$('captionStudioBtn').onclick=()=>{
 const body=$('captionBody');body.replaceChildren()
 const addChip=(wrap,labelText,bg,dark,onClick)=>{
  const b=el('button',labelText,'capChip');b.type='button'
  b.style.background=bg.length>=2?`linear-gradient(90deg,${bg[0]},${bg[1]})`:'#333'
  if(dark)b.style.color='#111'
  b.onclick=()=>{onClick();applyCaptionStyle();$('captionDialog').close()}
  wrap.append(b)
 }
 const s1=el('div',null,'studioSection');s1.append(el('h3','✨ Tính năng Locket'))
 const w1=el('div',null,'chipWrap')
 const now=new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})
 addChip(w1,'Aa Văn bản',['#2c2c2e','#2c2c2e'],false,()=>{captionStyle=CAPTION_STYLES[0]})
 addChip(w1,'⏰ '+now,['#2b2d42','#1b1d2e'],false,()=>{captionStyle={id:'time',title:'Giờ',textColor:'#FFFFFF',bgColors:['#2B2D42','#1B1D2E'],prefix:'⏰ '};$('caption').value=now})
 addChip(w1,'📍 Vị trí',['#2d3748','#1a202c'],false,()=>{captionStyle={id:'loc',title:'Vị trí',textColor:'#FFFFFF',bgColors:['#2D3748','#1A202C'],prefix:'📍 '};if(!$('caption').value)$('caption').value='Hà Nội, VN'})
 addChip(w1,'☀️ Thời tiết',['#00b4d8','#0077b6'],false,()=>{captionStyle=CAPTION_STYLES[2];$('caption').value='24°C · Trời quang'})
 addChip(w1,'🎵 Đang phát',['#1db954','#126e34'],false,()=>{captionStyle=CAPTION_STYLES[3];if(!$('caption').value)$('caption').value='Đang nghe nhạc…'})
 addChip(w1,'🎨 Màu sắc',['#ff5d8f','#9d4edd'],false,()=>{captionStyle=CAPTION_STYLES[1]})
 addChip(w1,'LIVE Tin nóng',['#e50914','#a4060e'],false,()=>{captionStyle=CAPTION_STYLES[4];if(!$('caption').value)$('caption').value='Tin nóng hôm nay!'})
 const myStreak=computeStreak(momentList,session?.localId).current
 addChip(w1,`🔥 Streak${myStreak>0?' ('+myStreak+')':''}`,['#ffd166','#f77f00'],true,()=>{captionStyle=CAPTION_STYLES[5];$('caption').value=myStreak>0?`Chuỗi ${myStreak} ngày liên tiếp`:'Bắt đầu chuỗi hôm nay!'})
 addChip(w1,'❝ Trích dẫn',['#f8f9fa','#e2e8f0'],true,()=>{captionStyle=CAPTION_STYLES[6]})
 s1.append(w1);body.append(s1)
 const s2=el('div',null,'studioSection');s2.append(el('h3','🎵 Nhạc Spotify'))
 const w2=el('div',null,'chipWrap')
 SPOTIFY_SONGS.forEach(song=>addChip(w2,'🎧 '+song.title,song.bg,false,()=>{
  captionStyle={id:'song',title:'Nhạc',textColor:'#FFFFFF',bgColors:song.bg,prefix:'🎵 '};$('caption').value=song.title
 }))
 s2.append(w2);body.append(s2)
 if(contacts.size){
  const s3=el('div',null,'studioSection');s3.append(el('h3','🏷️ Tag Bạn Bè'))
  const w3=el('div',null,'chipWrap')
  Array.from(contacts).slice(0,16).forEach((uid,idx)=>{
   const name=label(uid),cols=TAG_PALETTES[idx%TAG_PALETTES.length]
   addChip(w3,'🏷️ @'+name,cols,false,()=>{
    const cur=$('caption').value.trim();$('caption').value=cur?cur+' @'+name:'@'+name
    captionStyle={id:'tag',title:'Tag',textColor:'#FFFFFF',bgColors:cols,prefix:''}
   })
  })
  s3.append(w3);body.append(s3)
 }
 const s4=el('div',null,'studioSection');s4.append(el('h3','💬 Câu Nói Trend'))
 const w4=el('div',null,'chipWrap')
 TREND_CAPTIONS.forEach((line,idx)=>addChip(w4,line,TAG_PALETTES[(idx+2)%TAG_PALETTES.length],false,()=>{
  captionStyle={id:'trend',title:'Trend',textColor:'#FFFFFF',bgColors:TAG_PALETTES[(idx+2)%TAG_PALETTES.length],prefix:''};$('caption').value=line
 }))
 s4.append(w4);body.append(s4)
 $('captionDialog').showModal()
}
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
 for(const id of ['pick','reset','caption','send','check','done','captionStudioBtn'])$(id).disabled=value||!!pending&&!['check','done'].includes(id)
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
function addCaption(text){
 const input=$('caption')
 input.value=[input.value,text].filter(Boolean).join(' ').slice(0,120)
}
$('stampTime').onclick=()=>addCaption(new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}))
$('stampDay').onclick=()=>addCaption(new Date().toLocaleDateString('vi-VN'))
$('stampHeart').onclick=()=>addCaption('♡')
$('privateSave').onclick=async()=>{
 if(sending||pending||canvas.hidden)return
 const movie=clipFile
 try{
  const blob=movie||await webp(), link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=movie?'Sona.mp4':'Sona.webp'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  feedback.textContent='Đã yêu cầu tải tệp về máy. Chưa đăng lên Locket.'
 }catch(e){feedback.textContent=e.message}
}
$('send').onclick=async()=>{
 if(privateOnly){downloadCanvas();feedback.textContent='Đã lưu ảnh về máy.';return}
 const recips=[...selectedRecipients]
 const targetText=recips.length?`${recips.length} người bạn đã chọn`:'tất cả bạn bè trên Locket'
 if(sending||pending||canvas.hidden||!confirm(clipFile?`Đăng video gốc, gồm cả âm thanh nếu có, cho ${targetText}?`:`Đăng ảnh này cho ${targetText}?`))return
 generation++
 lock(true)
 try{
  const owner=session.localId,clip=clipFile
  if(clip)clipPreview.pause()
  const cover=await webp()
  if(session?.localId!==owner)return
  feedback.textContent=clip?'Đang tải video…':'Đang tải ảnh lên Firebase…'
  const movie=clip?await upload(clip,session):{}
  if(session?.localId!==owner)return
  const thumbnail=await upload(cover,session)
  if(session?.localId!==owner)return
  pending={...thumbnail,...movie}
  feedback.textContent='Đang đăng lên Locket…'
  if(await publish(pending,composedCaption(),session.idToken,{recipients:recips,textColor:captionStyle.textColor,bgColors:captionStyle.bgColors}).catch(()=>false)&&!clip)complete()
  else await verify()
 }catch(e){feedback.textContent=explain(e)}
 finally{lock(false)}
}

import {payload,accepted} from './chat.js'
const input=$('message'),form=$('compose'),delivery=$('delivery')
const drafts=new Map(),inflight=new Set(),notes=new Map()
function updateSend(){
 $('submitChat').disabled=!input.value.trim()||inflight.has(thread?.id)
 input.disabled=inflight.has(thread?.id)
 for(const button of form.querySelectorAll('[type=button]'))button.disabled=input.disabled
}
function setupThread(){
 const current=thread
 $('shell').classList.toggle('conversation',!!current)
 form.hidden=current?.ids.length!==1
 manualMore.textContent=current?'Tin cũ hơn':'Tải thêm'
 if(!current){$('refresh').removeAttribute('aria-label');return}
 $('refresh').textContent='‹'
 $('refresh').setAttribute('aria-label','Quay lại')
 const header=()=>{
  if(thread===current)$('heading').replaceChildren(face(current.ids[0]),el('span',current.ids.map(label).join(', ')||'Trò chuyện'))
 }
 header()
 if(current.ids.length===1)profile(current.ids[0]).then(header)
 input.value=drafts.get(current.id)||''
 delivery.textContent=notes.get(current.id)||''
 updateSend()
}
input.oninput=()=>{drafts.set(thread.id,input.value);updateSend()}
for(const button of form.querySelectorAll('[type=button]'))button.onclick=()=>{
 input.setRangeText(button.textContent,input.selectionStart,input.selectionEnd,'end')
 input.oninput();input.focus()
}
let syncing=false
async function syncChat(current,force=false){
 if(!current||busy||current!==thread||(!force&&syncing))return
 syncing=true
 try{
  const {items}=await page('conversations/'+esc(current.id)+'/messages','created_at',null)
  if(thread!==current)return
  const bottom=view.scrollHeight-view.scrollTop-view.clientHeight<80
  for(const d of items.reverse())if(!seen.has(d.id)){
   render(d);view.append(view.firstElementChild);seen.add(d.id)
  }
  if(bottom||force)view.scrollTop=view.scrollHeight
  if(items.length)status.textContent=''
 }catch{if(current===thread)status.textContent='Chưa tải được tin mới.'}
 finally{syncing=false}
}
setInterval(()=>{if(!document.hidden&&thread)syncChat(thread)},12000)
form.onsubmit=async e=>{
 e.preventDefault()
 const current=thread,id=current?.id
 if(!current||form.hidden||inflight.has(id)||!input.value.trim())return
 const body=payload(current.ids,session.localId,input.value,crypto.randomUUID().toUpperCase())
 inflight.add(id);updateSend();delivery.textContent='Đang gửi…'
 let note='Chưa xác nhận. Kiểm tra trên điện thoại trước khi gửi lại.'
 try{
  const result=await request('https://api.locketcamera.com/sendChatMessageV2',session.idToken,body)
  if(accepted(result,id)){drafts.delete(id);note='Locket đã nhận tin.'}
 }catch(err){if(/403|hết hạn|quá nhiều/.test(err.message))note=err.message}
 finally{
  notes.set(id,note);inflight.delete(id)
  if(thread?.id===id){
   input.value=drafts.get(id)||'';delivery.textContent=note;updateSend();input.focus()
   await syncChat(thread,true)
  }
 }
}

import {moment,ownID,activity} from './viewers.js'
function addViewers(area,m){
 const button=el('button','✦ Hoạt động','viewButton'),stack=el('span',null,'activityFaces')
 const sheet=el('dialog',null,'activitySheet'),list=el('section',null,'viewerList')
 const close=el('button','×'),reload=el('button','↻'),bar=el('div',null,'activityBar')
 close.setAttribute('aria-label','Đóng');reload.setAttribute('aria-label','Làm mới')
 const heading=el('strong','Hoạt động')
 bar.append(reload,heading,close)
 sheet.append(bar,list);button.append(stack);area.append(button,sheet)
 close.onclick=()=>sheet.close()
 sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()}
 list.setAttribute('aria-live','polite')
 let started=false
 async function refresh(){
  if(!button.isConnected||reload.disabled)return
  started=true
  const id=ownID(m,session?.localId)
  if(!id){list.textContent='Ảnh thiếu mã bài đăng Locket.';return}
  reload.disabled=true
  heading.textContent='Hoạt động'
  list.textContent='Đang tải hoạt động…'
  let rows,note=''
  try{
   const reply=await request('https://api.locketcamera.com/getMomentViews',session.idToken,{data:{moment_uid:id}})
   rows=activity(m,reply)
  }catch(e){rows=activity(m,null);note=explain(e)}
  reload.disabled=false
  if(!button.isConnected||!session)return
  list.replaceChildren();stack.replaceChildren()
  if(!note)heading.textContent=rows.filter(row=>row.viewed).length+' người đã xem'
  if(note||!rows.length)list.append(el('p',note||'Chưa có hoạt động'))
  const tasks=rows.map(({id:uid,last,observed,count,emoji,viewed},i)=>{
   const item=el('div',null,'viewer'),name=el('span',label(uid)),details=el('div',null,'viewDetails')
   const when=last?'Lần cuối · '+stamp(last):observed?'Ghi nhận · '+stamp(observed):''
   details.append(name,el('small',viewed?'Đã xem ✨':'Đã thả cảm xúc'))
   if(viewed)details.append(el('time', [count?count+' lượt xem':'Chưa rõ số lượt',when||'Chưa rõ thời gian'].join(' · ')))
   item.append(face(uid),details,el('b',emoji.join(''),'activityEmoji'));list.append(item)
   const thumb=face(uid)
   if(i<5)stack.append(thumb)
   return async()=>{
    if(!item.isConnected||!session)return
    name.textContent=await profile(uid)
    item.firstChild.replaceWith(face(uid));thumb.replaceWith(face(uid))
   }
  })
  await Promise.all(Array.from({length:3},async()=>{while(tasks.length&&button.isConnected)await tasks.shift()()}))
 }
 button.onclick=()=>{sheet.showModal();refresh()}
 reload.onclick=refresh
 setTimeout(()=>{if(!started)refresh()},320)
}

let authorId='',contactsLoaded=false,fetchingFriends=false
const friendID=d=>d.user?.uid||d.user||d.id
const contacts=new Set()
let friendRevision=0
const filterButton=$('authorFilter'),chooser=$('chooser'),search=$('personSearch')
function closeChooser(){
 chooser.hidden=true
 filterButton.setAttribute('aria-expanded','false')
}
function showAuthor(){
 const id=authorId
 filterButton.textContent=id?(id===session.localId?'Ảnh của tôi':label(id)):'Mọi người'
 if(id&&id!==session.localId)profile(id).then(n=>{if(id===authorId)filterButton.textContent=n})
}
function selectAuthor(id){
 clipsOnly=false;$('clips').setAttribute('aria-pressed','false')
 authorId=id
 openTab('photos')
 document.documentElement.scrollTop=0
}
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('đ','d')
function drawPeople(){
 const area=$('options'),query=fold(search.value.trim())
 area.replaceChildren()
 for(const id of new Set(['',session.localId,...contacts])){
  const title=!id?'Mọi người':id===session.localId?'Ảnh của tôi':label(id)
  if(!fold(title).includes(query))continue
  const b=el('button')
  b.append(id?face(id):el('b','♥','face'),el('span',title),el('span',id===authorId?'✓':'›'))
  b.setAttribute('aria-pressed',String(id===authorId))
  b.onclick=()=>selectAuthor(id)
  area.append(b)
 }
 if(!area.childElementCount)area.append(el('p','Không tìm thấy tên phù hợp.'))
}
async function getPeople(){
 if(fetchingFriends||contactsLoaded)return
 const revision=friendRevision
 fetchingFriends=true
 const out=$('contactsStatus')
 out.textContent='Đang tải bạn bè…'
 try{
  const visited=new Set()
  let cursor
  do{
   visited.add(cursor)
   const batch=await page('users/'+esc(session.localId)+'/friends',null,cursor)
   if(!session||revision!==friendRevision)return
   for(const d of batch.items){
    const id=friendID(d)
    if(typeof id==='string'&&id&&id!==session.localId)contacts.add(id)
   }
   cursor=batch.next
   if(cursor&&visited.has(cursor))throw Error('Danh sách bạn bè bị lặp.')
  }while(cursor)
  drawPeople()
  const jobs=[...contacts]
  await Promise.all(Array.from({length:4},async()=>{
   while(jobs.length&&session){
    const id=jobs.shift()
    await profile(id)
    if(!chooser.hidden)drawPeople()
   }
  }))
  if(revision!==friendRevision)return
  contactsLoaded=[...contacts].every(id=>names.has(id))
  out.textContent=contactsLoaded?'':'Một số hồ sơ chưa có tên. Mở lại để thử lại.'
 }catch(e){out.textContent=explain(e)}
 finally{fetchingFriends=false}
}
filterButton.onclick=()=>{
 if(!chooser.hidden)return closeChooser()
 search.value=''
 chooser.hidden=false
 filterButton.setAttribute('aria-expanded','true')
 drawPeople()
 getPeople()
}
search.oninput=drawPeople
document.addEventListener('click',e=>{if(!$('filterBar').contains(e.target))closeChooser()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!chooser.hidden){closeChooser();filterButton.focus()}})

let clipsOnly=false,gridY=0,selectedTile=null
const focusPost=$('focusPost')
function leavePost(restore=true){
 if(!selectedTile)return
 const video=focusPost.querySelector('video')
 if(video){video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
 selectedTile=null
 notice.hidden=true
 focusPost.hidden=true;focusPost.replaceChildren()
 $('shell').classList.remove('single')
 if(restore){window.scrollTo(0,gridY);if(!observer)loadNearEnd()}
}
function relativeDate(value){
 const t=value<1e11?value*1000:value
 if(!Number.isFinite(t))return stamp(value)
 const minutes=Math.max(0,Math.floor((Date.now()-t)/60000))
 return minutes<1?'Vừa xong':minutes<60?minutes+'p':minutes<1440?Math.floor(minutes/60)+'g':minutes<10080?Math.floor(minutes/1440)+' ngày':stamp(value)
}
function showPost(tile,m,full,author){
 if(!selectedTile){
  gridY=window.scrollY
  if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
   focusPost.animate?.([{opacity:0,transform:'scale(.95)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'})
 }
 selectedTile=tile
 if(tile===view.firstElementChild)notice.hidden=true
 focusPost.hidden=false;$('shell').classList.add('single')
 const frame=el('div',null,'momentFrame'),caption=focusPost.querySelector('h3')
 full.before(frame);frame.append(full,caption)
 const time=author.querySelector('time')
 time.title=time.textContent;time.textContent=relativeDate(m.date)
 const link=author.querySelector('button')
 if(link){link.hidden=true;author.onclick=()=>link.onclick();author.tabIndex=0;author.onkeydown=e=>{if(e.key==='Enter')link.onclick()}}
 if(m.user&&m.user!==session.localId)replyBar(m)
 $('sharePost').onclick=async()=>{
  try{
   const r=await fetch(full.src,{credentials:'omit',referrerPolicy:'no-referrer'})
   if(!r.ok)throw Error()
   const blob=await r.blob()
   const ext={'video/mp4':'mp4','image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/quicktime':'mov'}[blob.type.split(';')[0]]
   if(!ext)throw Error()
   const file=new File([blob],'Sona.'+ext,{type:blob.type})
   if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]})
   else{const a=el('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  }catch(e){if(e.name!=='AbortError')alert('Không tải được tệp để chia sẻ. Hãy dùng menu lưu của trình duyệt.')}
 }
 window.scrollTo(0,0)
}
function replyBar(m){
 const form=el('form',null,'replyBar'),field=el('input'),note=el('output'),send=el('button','↑')
 field.placeholder='Tin nhắn…';field.required=true;field.setAttribute('aria-label','Trả lời ảnh')
 const moreEmoji=el('button','☺'),tray=el('div',null,'emojiTray')
 moreEmoji.type='button';moreEmoji.setAttribute('aria-label','Thêm cảm xúc')
 tray.hidden=true
 function syncReply(){
  moreEmoji.hidden=!!field.value
  send.hidden=!field.value
  if(field.value)tray.hidden=true
  moreEmoji.setAttribute('aria-expanded',String(!tray.hidden))
 }
 moreEmoji.onclick=()=>{tray.hidden=!tray.hidden;syncReply()}
 field.oninput=syncReply
 for(const emoji of ['😂','🥰','😭','❤️','🔥','😮','🫶','✨','😘','🤣','🤍','👍']){
  const pick=el('button',emoji);pick.type='button'
  pick.onclick=()=>{field.value+=emoji;syncReply();field.focus()}
  tray.append(pick)
 }
 form.append(field)
 for(const emoji of ['🥹','💛','😍']){
  const b=el('button',emoji);b.type='button';b.onclick=()=>{field.value+=emoji;syncReply();field.focus()};form.append(b)
 }
 send.setAttribute('aria-label','Gửi trả lời');form.append(moreEmoji,send);syncReply()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(send.disabled||!field.value.trim())return
  const body=payload([m.user],session.localId,field.value,crypto.randomUUID().toUpperCase())
  body.data.moment_uid=m.canonical_uid
  for(const c of form.elements)c.disabled=true
  note.textContent='Đang gửi…'
  try{
   const r=await request('https://api.locketcamera.com/sendChatMessageV2',session.idToken,body)
   const d=r.result?.data||r.result||r.data||r
   if(!(d.conversation_uid||d.msg_id)||!accepted(r,d.conversation_uid))throw Error()
   field.value='';syncReply();note.textContent='Đã gửi'
  }catch{note.textContent='Chưa xác nhận. Kiểm tra trên điện thoại trước khi gửi lại.'}
  finally{for(const c of form.elements)c.disabled=false}
 }
 focusPost.append(note,tray,form)
}
$('news').onclick=()=>openTab('photos')
$('accountMenu').onclick=()=>$('settings').showModal()
$('logoutMenu').onclick=signOut
const reel=el('dialog'),screenImage=el('img'),dateLabel=el('time'),controls=el('div')
reel.id='momentReel'
reel.setAttribute('aria-label','Trình chiếu ảnh gần đây')
const closeReel=el('button','×'),previous=el('button','‹'),play=el('button','Ⅱ'),following=el('button','›')
for(const [button,label] of [[closeReel,'Đóng'],[previous,'Ảnh trước'],[following,'Ảnh sau']])button.setAttribute('aria-label',label)
controls.append(previous,play,following)
const stage=el('div')
stage.append(screenImage)
screenImage.alt='Ảnh kỷ niệm'
reel.append(closeReel,stage,dateLabel,el('small','♥  SONA'),controls)
document.body.append(reel)
let slides=[],slide=0,paused=false,reelTimer
function scheduleSlide(){
 clearTimeout(reelTimer)
 const last=slide===slides.length-1
 previous.disabled=slide===0
 following.disabled=last
 play.textContent=last?'↻':paused?'▶':'Ⅱ'
 play.setAttribute('aria-label',last?'Xem lại':paused?'Tiếp tục':'Tạm dừng')
 if(!last&&!paused&&!document.hidden&&reel.open)reelTimer=setTimeout(()=>displaySlide(slide+1),2000)
}
function displaySlide(index){
 if(!slides[index]||!reel.open)return
 slide=index
 const {src,date,user}=slides[index]
 screenImage.src=src
 stage.replaceChildren(screenImage,face(user))
 const when=new Date(date<1e11?date*1000:date)
 dateLabel.textContent=date&&!isNaN(when)?when.toLocaleDateString('vi-VN',{dateStyle:'medium'}):(slide+1)+' / '+slides.length
 if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  stage.animate?.([{opacity:.55,transform:'scale(.985)'},{opacity:1,transform:'none'}],{duration:200})
 scheduleSlide()
}
$('reel').onclick=()=>{
 slides=Array.from(view.querySelectorAll('.tile img')).slice(0,60).map(img=>img.parentNode.momentPreview).filter(Boolean).reverse()
 if(!slides.length){alert('Chưa có ảnh để trình chiếu');return}
 paused=false
 reel.showModal()
 displaySlide(0)
}
previous.onclick=()=>displaySlide(slide-1)
following.onclick=()=>displaySlide(slide+1)
play.onclick=()=>{
 if(slide===slides.length-1){paused=false;displaySlide(0)}
 else{paused=!paused;scheduleSlide()}
}
closeReel.onclick=()=>reel.close()
reel.onclose=()=>{clearTimeout(reelTimer);slides=[];screenImage.removeAttribute('src');stage.replaceChildren()}
reel.onkeydown=e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();displaySlide(slide+(e.key==='ArrowLeft'?-1:1))}
}
document.addEventListener('visibilitychange',()=>{if(reel.open)scheduleSlide()})

$('backGrid').onclick=()=>leavePost()
$('memories').onclick=()=>openTab('calendar')
$('shutter').onclick=()=>openTab('camera')
$('inbox').onclick=()=>openTab('chat')
$('clips').onclick=()=>{clipsOnly=!clipsOnly;$('clips').setAttribute('aria-pressed',String(clipsOnly));openTab('photos')}
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||!selectedTile||!chooser.hidden||$('settings').open||e.target.closest('input,video'))return
 if(e.key==='Escape')leavePost()
 if(['ArrowRight','ArrowDown'].includes(e.key)){e.preventDefault();stepFeed(1)}
 if(['ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();stepFeed(-1)}
})

function feedEnabled(target){
 if(!session||!chooser.hidden||document.querySelector('dialog[open]')||
    target.closest?.('input,textarea,select,.viewerList,.replyBar'))return false
 if(tab==='camera')return !capture&&canvas.hidden&&!pending&&!sending
 const draft=focusPost.querySelector('input')
 return tab==='photos'&&!!selectedTile&&!draft?.value&&!draft?.disabled
}
async function stepFeed(direction){
 if(!feedEnabled(document.body))return
 if(tab==='camera'){
  if(direction<0)return
  const ready=openTab('photos'),seq=run
  await ready
  if(seq===run&&!selectedTile)view.querySelector('.tile')?.click()
  return
 }
 const current=selectedTile,seq=run
 if(direction<0&&!current.previousElementSibling){openTab('camera');return}
 if(direction>0&&!current.nextElementSibling&&next&&!busy)await load(true)
 if(seq!==run||selectedTile!==current||!feedEnabled(document.body))return
 const dest=direction>0?current.nextElementSibling:current.previousElementSibling
 if(!dest)return
 dest.click()
 if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  focusPost.animate?.([{transform:'translateY('+direction*45+'px)',opacity:0.4},{transform:'none',opacity:1}],{duration:270,easing:'cubic-bezier(.2,.8,.2,1)'})
}
let lastWheel=-Infinity,wheelSum=0,wheelUsed=false
document.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX)||!feedEnabled(e.target))return
 if(tab==='camera'&&e.deltaY<0)return
 e.preventDefault()
 if(e.timeStamp-lastWheel>200){wheelUsed=false;wheelSum=0}
 lastWheel=e.timeStamp
 if(wheelUsed)return
 if(wheelSum*e.deltaY<0)wheelSum=0
 wheelSum+=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?window.innerHeight:1)
 if(Math.abs(wheelSum)>=32){wheelUsed=true;stepFeed(Math.sign(wheelSum))}
},{passive:false})
let touchStart
document.addEventListener('touchstart',e=>{
 touchStart=e.touches.length===1&&feedEnabled(e.target)?e.touches[0]:null
},{passive:true})
document.addEventListener('touchcancel',()=>{touchStart=null})
document.addEventListener('touchend',e=>{
 if(!touchStart)return
 const dx=touchStart.clientX-e.changedTouches[0].clientX,dy=touchStart.clientY-e.changedTouches[0].clientY
 touchStart=null
 if(Math.abs(dy)>55&&Math.abs(dy)>Math.abs(dx)*1.25)stepFeed(Math.sign(dy))
 else if(selectedTile&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.25)stepFeed(Math.sign(dx))
})

// A per-login marker prevents an in-flight renewal from restoring a logged-out account.
const sessionKey='sona.active.v1'
function marker(){try{return localStorage.getItem(sessionKey)}catch{return null}}
let active=marker(),renewTimer,renewing=false,volatileTicket
async function storeTicket(id,value){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('sona-login',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('tickets')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>resolve(req.result)
 })
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('tickets',value===undefined?'readonly':'readwrite')
   const store=tx.objectStore('tickets')
   const req=value===undefined?store.get(id):value===null?store.delete(id):store.put(value,id)
   tx.oncomplete=()=>resolve(req.result)
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
function acceptSession(user){
 const first=!session
 session={idToken:user.idToken,localId:user.localId}
 expires=Date.now()+1000*(Number(user.expiresIn)||3600)
 clearTimeout(renewTimer)
 renewTimer=setTimeout(renew,Math.max(1000,expires-Date.now()-180000))
 if(first){
  clearPrint();$('login').hidden=true;$('shell').hidden=false
  names.set(session.localId,'Bạn');openTab('photos')
 }
}
async function startSession(user,remember){
 const ticket={uid:user.localId,refresh:user.refreshToken}
 active=null;volatileTicket=ticket
 if(remember&&ticket.refresh){
  try{
   const id=crypto.randomUUID()
   await storeTicket(id,ticket)
   localStorage.setItem(sessionKey,id)
   active=id;volatileTicket=null
  }catch{alert('Trình duyệt chặn lưu phiên. Bạn sẽ cần đăng nhập lại khi mở trang.')}
 }
 acceptSession(user)
}
async function renew(){
 if(renewing||(!active&&!volatileTicket))return
 const id=active,previous=session
 const valid=()=>active===id&&session===previous&&(!id||marker()===id)
 renewing=true
 try{
  const ticket=id?await storeTicket(id):volatileTicket
  if(!valid())return
  if(!ticket?.refresh){await signOut();return}
  const response=await fetch('https://securetoken.googleapis.com/v1/token?key='+locketKey,{
   method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
   body:new URLSearchParams({grant_type:'refresh_token',refresh_token:ticket.refresh})
  })
  const result=await response.json()
  if(!valid())return
  if(['INVALID_REFRESH_TOKEN','TOKEN_EXPIRED','USER_DISABLED','USER_NOT_FOUND','INVALID_GRANT'].includes(result.error?.message)){
   await signOut();return
  }
  if(!response.ok||result.user_id!==ticket.uid||!result.id_token)throw Error()
  if(result.refresh_token&&result.refresh_token!==ticket.refresh){
   ticket.refresh=result.refresh_token
   if(id)await storeTicket(id,ticket)
   if(!valid()){if(id)await storeTicket(id,null);return}
  }
  acceptSession({localId:ticket.uid,idToken:result.id_token,expiresIn:result.expires_in})
  if(previous&&status.dataset.retry){delete status.dataset.retry;status.textContent=''}
 }catch{
  if(valid()){
   if(previous)status.dataset.retry='1'
   const output=previous?status:auth.querySelector('output')
   output.textContent='Chưa kết nối được Firebase. Sona sẽ thử lại sau 30 giây.'
   clearTimeout(renewTimer);renewTimer=setTimeout(renew,30000)
  }
 }finally{renewing=false}
}
function resume(){
 if(active!==marker())return resetPage()
 if(!document.hidden&&Date.now()+180000>=expires)renew()
}
window.addEventListener('storage',e=>{if(e.key===sessionKey||e.key===null)resume()})
window.addEventListener('pageshow',e=>{if(e.persisted)resume()})
window.addEventListener('online',resume)
document.addEventListener('visibilitychange',resume)
if(active)renew()

// Keep the head independent of the cursor used by infinite scrolling.
const notice=el('button','↑ Ảnh mới','newMoment')
notice.hidden=true
$('shell').append(notice)
notice.onclick=()=>{
 if(!focusPost.querySelector('input')?.value)view.firstElementChild?.click()
 else focusPost.querySelector('input').focus()
}
let checking=-1,after=0,delay=5000
async function recent(){
 if(!session||document.hidden||!['photos','calendar'].includes(tab)||checking===run||Date.now()<after)return
 const seq=checking=run,path='history/'+esc(session.localId)+'/entries'
 try{
  let cursor=null
  const fresh=new Map(),visited=new Set()
  do{
   visited.add(cursor)
   const batch=await page(path,'date',cursor,'locket',cursor?80:12)
   if(seq!==run)return
   for(const d of batch.items)if(!seen.has(d.id))fresh.set(d.id,d)
   if(!seen.size||batch.items.some(d=>seen.has(d.id)))break
   cursor=batch.next
  }while(cursor&&!visited.has(cursor))
  const before=view.firstElementChild
  for(const d of fresh.values()){
   if(seen.has(d.id))continue
   seen.add(d.id)
   const m=moment(d)
   if(tab==='calendar')continue
   if(!authorId||m.user===authorId)photo(m,before)
  }
  if(tab==='calendar'&&fresh.size){
   entries.unshift(...Array.from(fresh.values(),moment))
   drawMonth()
  }
  if(tab==='photos'&&before!==view.firstElementChild){
   if(selectedTile)notice.hidden=false
   if(!busy)status.textContent=view.childElementCount+' mục'
  }
  delay=5000;after=Date.now()+1000
 }catch{if(seq===run){delay=Math.min(120000,delay*2);after=Date.now()+delay}}
 finally{if(checking===seq)checking=-1}
}
setInterval(recent,5000)
document.addEventListener('visibilitychange',recent)
window.addEventListener('focus',recent)
window.addEventListener('online',()=>{after=0;recent()})

const looks=el('dialog'),rail=el('div',null,'rail'),icons=el('div',null,'icons')
looks.id='looks'
const closeLooks=el('button','×','close'),saveLooks=el('button','Lưu','saveLooks')
closeLooks.setAttribute('aria-label','Hủy')
closeLooks.onclick=()=>looks.close()
const themes=["Tím","Cực quang","Hồng","Băng", "Than chì","Đại dương","Bạc hà","Sâm panh","San hô","Mâm xôi","Đen vàng"]
const heading=el('h2'),switchLooks=el('button',null,'switchLooks')
function panelIcons(show){
 heading.textContent=show?'Biểu tượng Sona':'Giao diện camera'
 switchLooks.textContent=show?'Giao diện camera':'Biểu tượng Sona'
 icons.hidden=!show
 rail.hidden=show
 if(!show)rail.children[styleIndex].scrollIntoView?.({block:'nearest',inline:'center'})
}
switchLooks.onclick=()=>panelIcons(icons.hidden)
looks.append(closeLooks,heading,rail,icons,switchLooks,saveLooks)
document.body.append(looks)
const brand=document.querySelector('#shell .brand b'),fav=el('link')
fav.rel='icon';document.head.append(fav)
let styleIndex=0,iconIndex=-1
function mark(){
 looks.dataset.look=styleIndex
 Array.from(rail.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===styleIndex))
 Array.from(icons.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===iconIndex+1))
}
function restoreLooks(){
 let data=[]
 try{data=JSON.parse(localStorage.getItem('sona-looks'))||[]}catch{}
 styleIndex=Number.isInteger(data[0])&&data[0]>=0&&data[0]<themes.length?data[0]:0
 iconIndex=Number.isInteger(data[1])&&data[1]>=0&&data[1]<35?data[1]:-1
 $('shell').dataset.look=styleIndex
 if(iconIndex>=0){
  const img=el('img');img.alt='';img.src=fav.href='/looks/look'+iconIndex+'.png'
  brand.replaceChildren(img)
 }else{brand.textContent='♥';fav.removeAttribute('href')}
 mark()
}
themes.forEach((name,i)=>{
 const b=el('button'),img=el('img')
 b.dataset.look=i;img.src='/looks/look'+[24,10,6,7,2,15,8,5,25,26,3][i]+'.png';img.alt=''
 b.append(el('small','●   ▬   ●'),img,el('i'),el('span',name))
 b.onclick=()=>{targetLook=i;styleIndex=i;mark();b.scrollIntoView?.({block:'nearest',inline:'center',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 rail.append(b)
})
for(let i=-1;i<35;i++){
 const b=el('button'),img=el('img')
 b.setAttribute('aria-label',i<0?'Mặc định':'Biểu tượng '+(i+1))
 if(i<0)b.append(el('b','♥'))
 else{img.src='/looks/look'+i+'.png';img.alt='';img.loading='lazy';b.append(img)}
 b.onclick=()=>{iconIndex=i;mark()};icons.append(b)
}
let targetLook=null
for(const event of ['pointerdown','wheel','keydown','scrollend'])rail.addEventListener(event,()=>{targetLook=null},{passive:true})
rail.addEventListener('scroll',()=>{
 if(rail.hidden||!looks.open)return
 const step=rail.children[1].offsetLeft-rail.children[0].offsetLeft
 const i=Math.round(rail.scrollLeft/step)
 if(targetLook!==null&&i!==targetLook)return
 targetLook=null
 if(rail.children[i]&&i!==styleIndex){styleIndex=i;mark()}
},{passive:true})
$('customize').onclick=()=>{
 restoreLooks()
 const pics=Array.from(view.querySelectorAll('.tile img')).filter(img=>img.naturalWidth)
 if(pics.length)rail.querySelectorAll('img').forEach((img,i)=>{
  img.dataset.fallback=img.src
  img.src=pics[i%pics.length].src
 })
 targetLook=null
 looks.showModal()
 panelIcons(false)
}
looks.addEventListener('close',()=>rail.querySelectorAll('img[data-fallback]').forEach(img=>{
 img.src=img.dataset.fallback
 delete img.dataset.fallback
}))
saveLooks.onclick=()=>{
 try{localStorage.setItem('sona-looks',JSON.stringify([styleIndex,iconIndex]))}catch{saveLooks.textContent='Không lưu được trên trình duyệt';return}
 restoreLooks();looks.close();$('settings').close()
}
restoreLooks()

// Guest studio. Keep only four resized canvases in memory, never the source files.
function setupPrint(){
 const canvas=$('printPreview'),ctx=canvas.getContext('2d')
 const input=$('studioFiles'),note=$('printNote'),status=$('printStatus')
 const save=$('savePrint'),reset=$('resetPrint'),slots=$('printSlots')
 const choices=$('papers').querySelectorAll('button')
 const colors={cream:['#fff3dc','#42283a'],ink:['#201d26','#fff3dc'],pink:['#ffd1df','#58263e']}
 const frames=Array(4).fill(null)
 const sample=new Image()
 let paper='cream',busy=false,target=null,generation=0
 function paint(){
  const [bg,fg]=colors[paper]
  ctx.fillStyle=bg
  ctx.fillRect(0,0,1600,1600)
  for(let i=0;i<4;i++){
   const x=48+i%2*764,y=48+Math.floor(i/2)*696
   ctx.save()
   ctx.beginPath();ctx.rect(x,y,740,672);ctx.clip()
   if(frames[i])ctx.drawImage(frames[i],x,y)
   else if(!frames.some(Boolean)&&sample.naturalWidth){
    const zoom=[1,1.6,1.8,1.15][i]
    ctx.filter=['none','hue-rotate(310deg)','sepia(45%)','hue-rotate(35deg)'][i]
    ctx.drawImage(sample,x+370-370*zoom,y+336-390*zoom,740*zoom,740*zoom)
   }else{
    ctx.fillStyle='#95798c44';ctx.fillRect(x,y,740,672)
    ctx.fillStyle=fg;ctx.font='bold 80px sans-serif';ctx.textAlign='center'
    ctx.fillText('0'+(i+1),x+370,y+365)
   }
   ctx.restore()
  }
  ctx.fillStyle=fg;ctx.textAlign='center';ctx.font='bold 60px sans-serif'
  ctx.fillText(note.value.trim()||'Một ngày bên nhau',800,1520,1480)
 }
 function update(message){
  const n=frames.filter(Boolean).length
  input.disabled=busy;reset.disabled=busy||(!n&&!note.value)
  slots.hidden=!n
  slots.querySelectorAll('button').forEach((b,i)=>{
   b.disabled=busy||!frames[i]
   b.setAttribute('aria-label','Thay ảnh '+(i+1))
  })
  save.disabled=busy||n!==4
  status.textContent=message||(n===4?'Đủ 4 ảnh · Chọn số bên dưới để thay từng ảnh':n?n+'/4 ảnh · Chọn thêm '+(4-n)+' ảnh':'Ảnh mẫu · Thử đổi màu khung hoặc viết lời nhắn')
  paint()
 }
 sample.onload=paint;sample.src='memory.svg'
 choices.forEach(button=>button.onclick=()=>{
  paper=button.dataset.paper
  choices.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
  paint()
 })
 note.oninput=()=>{reset.disabled=busy||(!frames.some(Boolean)&&!note.value);paint()}
 slots.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
  target=i;input.multiple=false;input.click()
 })
 function clearTarget(){target=null;input.multiple=true}
 input.oncancel=clearTarget
 // A fresh selection through the main picker always adds photos.
 input.onpointerdown=clearTarget
 input.onkeydown=clearTarget
 input.onchange=async()=>{
  const files=Array.from(input.files),index=target
  input.value='';clearTarget()
  if(!files.length||busy)return
  if(index===null&&frames.every(Boolean)&&files.length!==4){
   update('Để thay một ảnh, chọn số ô bên dưới. Để thay cả bộ, chọn 4 ảnh.');return
  }
  const replace=index===null&&files.length===4
  const pending=replace?Array(4).fill(null):frames.slice()
  const job=generation
  busy=true;update('Đang ghép ảnh trên máy…')
  let skipped=0
  try{
   for(const file of files){
    const i=index??pending.indexOf(null)
    if(i<0||!['image/jpeg','image/png','image/webp'].includes(file.type)){skipped++;continue}
    let image
    try{
     image=await createImageBitmap(file)
     if(job!==generation)return
     const tile=document.createElement('canvas')
     tile.width=740;tile.height=672
     const scale=Math.max(740/image.width,672/image.height)
     const w=image.width*scale,h=image.height*scale
     tile.getContext('2d').drawImage(image,(740-w)/2,(672-h)/2,w,h)
     pending[i]=tile
    }catch{skipped++}finally{image?.close()}
   }
   if(job===generation&&(!replace||!skipped||!frames.some(Boolean)))frames.splice(0,4,...pending)
  }finally{
   busy=false;update(skipped?'Một số ảnh bị bỏ qua. Chọn tối đa 4 ảnh JPG, PNG hoặc WebP.':'')
  }
 }
 reset.onclick=()=>{generation++;frames.fill(null);note.value='';clearTarget();update()}
 save.onclick=()=>{
  if(busy||!frames.every(Boolean))return
  canvas.toBlob(blob=>{
   if(!blob){status.textContent='Chưa thể lưu ảnh. Vui lòng thử lại.';return}
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download='Sona-4-anh.jpg'
   document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  },'image/jpeg',0.94)
 }
 update()
 return reset.onclick
}
const clearPrint=setupPrint()

async function launchMemories(){
 try{
  const {openLab}=await import('./memories.js')
  const photos=session&&tab==='photos'?Array.from(view.querySelectorAll('.tile'),b=>b.momentPreview).filter(Boolean):[]
  if($('settings').open)$('settings').close()
  openLab(photos)
 }catch{alert('Chưa mở được Studio. Hãy tải lại trang.')}
}
$('guestMemories').onclick=launchMemories
$('accountMemories').onclick=launchMemories

import {mountFriends} from './friends.js'
mountFriends({
 current:()=>session?.localId,
 read:(path,cursor)=>page(path,null,cursor),
 send:(endpoint,data)=>request('https://api.locketcamera.com/'+endpoint,session.idToken,{data}),
 me:async()=>{await profile(session.localId);return myHandle},
 profile,face,
 invalidate(){
  friendRevision++;contacts.clear();contactsLoaded=false
  if(tab==='friends')openTab('friends')
 }
})

const momentList=[],momentKeys=new Set()
function trackMoment(m){
 const k=m.src+'|'+m.date
 if(momentKeys.has(k))return
 momentKeys.add(k);momentList.push(m)
 refreshStreakBadge()
}
function refreshStreakBadge(){
 if(!session)return
 const s=computeStreak(momentList,session.localId)
 const btn=$('streakBtn')
 btn.querySelector('b').textContent=String(s.current)
 btn.classList.toggle('safe',s.postedToday)
 btn.classList.toggle('risk',s.atRisk)
 btn.title=`Chuỗi Streak: ${s.current} ngày (Kỷ lục ${s.best})`
}
$('streakBtn').onclick=()=>{
 if(!session)return
 const body=$('streakBody');body.replaceChildren()
 const mine=computeStreak(momentList,session.localId)
 const hero=el('div',null,'streakHero')
 hero.append(
  el('div',mine.current>0?'🔥':'🕯️','flame'),
  el('h3',`${mine.current} ngày liên tiếp`),
  el('p',mine.postedToday?'Đã giữ chuỗi hôm nay ✓':mine.atRisk?'Chưa đăng hôm nay — chụp ngay để giữ chuỗi!':'Chụp ảnh hôm nay để bắt đầu chuỗi mới')
 )
 const week=el('div',null,'streakWeek')
 ;['T2','T3','T4','T5','T6','T7','CN'].forEach((d,i)=>{
  const cell=el('div',null,'streakDay'+(mine.weekDays[i]?' on':''))
  cell.append(el('span',d),el('i',mine.weekDays[i]?'🔥':'·'))
  week.append(cell)
 })
 hero.append(week,el('small',`🏆 Kỷ lục: ${mine.best} ngày  ·  Tổng: ${mine.totalDays} ngày đăng`))
 if(!mine.postedToday){
  const cta=el('button','📷 Chụp giữ chuỗi ngay','streakCta');cta.type='button'
  cta.onclick=()=>{$('streakDialog').close();openTab('camera')}
  hero.append(cta)
 }
 body.append(hero)
 const sec=el('div',null,'studioSection');sec.append(el('h3','🔥 Chuỗi của bạn bè'))
 const ids=[...new Set([...contacts,...momentList.map(m=>m.user)])].filter(id=>id&&id!==session.localId)
 const board=ids.map(id=>({id,info:computeStreak(momentList,id)})).filter(x=>x.info.current>0).sort((a,b)=>b.info.current-a.info.current)
 if(!board.length)sec.append(el('p','Chưa có bạn bè nào giữ chuỗi trong lịch sử đã tải.'))
 else board.slice(0,15).forEach(({id,info})=>{
  const r=el('div',null,'row')
  const infoBox=el('div');infoBox.append(el('strong',label(id)),el('p',info.postedToday?'Đã đăng hôm nay':`Kỷ lục ${info.best} ngày`))
  r.append(face(id),infoBox,el('b',`🔥 ${info.current}`))
  sec.append(r)
 })
 body.append(sec)
 $('streakDialog').showModal()
}
async function renderRollcall(){
 if(!session)return
 const body=$('rollcallBody');body.replaceChildren()
 const wd=new Date().getDay(),daysLeft=wd===0?0:7-wd
 const banner=el('div',null,'rcBanner')
 const bText=el('div');bText.append(el('strong',daysLeft===0?'🎉 Hôm nay là ngày Rollcall!':`Rollcall tuần này · còn ${daysLeft} ngày`),el('p','Photo Dump 7 ngày qua của bạn & bạn bè.'))
 const dumpBtn=el('button','Đăng Dump');dumpBtn.type='button'
 dumpBtn.onclick=()=>{
  $('rollcallDialog').close()
  captureMode={type:'photobooth',template:PHOTOBOOTH_TEMPLATES[0]};capturedShots=[]
  openTab('camera');updateModeBadge()
 }
 banner.append(bText,dumpBtn);body.append(banner)
 const liveBox=el('div');liveBox.append(el('p','Đang đồng bộ Rollcall từ Locket…'))
 body.append(liveBox)
 const dumps=buildWeeklyDumps(momentList)
 const makeCard=post=>{
  const card=el('div',null,'rcCard')
  const head=el('div',null,'rcHead')
  head.append(face(post.author),el('strong',post.author===session.localId?'Bạn':label(post.author)),el('small',`${post.photos.length} ảnh`))
  const strip=el('div',null,'rcStrip')
  post.photos.forEach(p=>{const img=el('img');img.src=p.src;img.loading='lazy';img.alt='Rollcall';strip.append(img)})
  card.append(head,strip)
  if(post.caption)card.append(el('p',post.caption))
  if(post.isLiveAPI){
   const act=el('div',null,'rcActions')
   const msg=el('input');msg.placeholder='Bình luận Rollcall…'
   for(const emoji of ['🔥','💛','😍']){
    const eb=el('button',emoji);eb.type='button'
    eb.onclick=()=>request('https://api.locketcamera.com/postRollcallReaction',session.idToken,{data:{post_uid:post.id,emoji}}).then(()=>{eb.style.opacity='0.5'}).catch(()=>{})
    act.append(eb)
   }
   const sendBtn=el('button','Gửi');sendBtn.type='button'
   sendBtn.onclick=()=>{
    const txt=msg.value.trim();if(!txt)return;msg.value=''
    request('https://api.locketcamera.com/postRollcallComment',session.idToken,{data:{post_uid:post.id,text:txt}}).catch(()=>{})
   }
   act.append(msg,sendBtn);card.append(act)
  }
  return card
 }
 const weekSec=el('div',null,'studioSection');weekSec.append(el('h3',`📸 Photo Dump 7 ngày qua (${dumps.length} người)`))
 if(!dumps.length)weekSec.append(el('p','Chưa có khoảnh khắc nào trong 7 ngày qua.'))
 else dumps.forEach(p=>weekSec.append(makeCard(p)))
 body.append(weekSec)
 // Fetch live Rollcall posts from Locket API
 let live=[]
 for(const ep of ['getRollcallPosts','getRollcallHistory']){
  try{
   const res=await request('https://api.locketcamera.com/'+ep,session.idToken,{data:{}})
   live=parseRollcallResponse(res,media)
   if(live.length)break
  }catch{}
 }
 liveBox.replaceChildren()
 if(live.length){
  const liveSec=el('div',null,'studioSection');liveSec.append(el('h3','✦ Rollcall trực tiếp từ Locket'))
  live.forEach(p=>liveSec.append(makeCard(p)))
  liveBox.append(liveSec)
 }
}
$('rollcallBtn').onclick=()=>{$('rollcallDialog').showModal();renderRollcall()}
