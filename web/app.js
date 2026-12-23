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
 return res
}
auth.onsubmit=async e=>{
 e.preventDefault();const b=auth.querySelector('button'),out=auth.querySelector('output');b.disabled=true;out.textContent='Đang xác thực…'
 try{
  session=await sign(auth,locketKey);auth.reset();$('login').hidden=true;$('shell').hidden=false
  names.set(session.localId,'Bạn');openTab('chat')
  setTimeout(()=>location.reload(),Math.max(60,Number(session.expiresIn||3600)-30)*1000)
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
 const result=await (tab==='photos'?page('history/'+user+'/entries','date',next,'locket'):tab==='friends'?page('users/'+user+'/friends',null,next):thread?page('conversations/'+esc(thread.id)+'/messages','created_at',next):page('users/'+user+'/conversations','last_updated',next))
 if(seq!==run)return
 for(const d of result.items)if(!seen.has(d.id)){render(d);seen.add(d.id)}
 next=result.next
 status.textContent=seen.size?(thread?'Mới nhất ở trên · ':'')+view.childElementCount+' mục'+(next?' · Còn trang tiếp theo':''):'Locket chưa trả về dữ liệu.'
 $('more').hidden=!next
 }catch(e){if(seq===run){status.textContent=explain(e);$('more').hidden=!more}}finally{if(seq===run)busy=false}
}
function openTab(t,detail=null){
 tab=t;thread=detail;next=null;seen.clear();run++;busy=false;view.replaceChildren()
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab))
 $('heading').textContent=thread?thread.ids.map(label).join(', ')||'Trò chuyện':{photos:'Kỷ niệm',chat:'Tin nhắn',friends:'Bạn bè'}[tab]
 $('refresh').textContent=thread?'← Hội thoại':'↻ Làm mới'
 view.className=tab==='photos'?'grid c'+prefs.columns:''
 load()
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>openTab(b.dataset.tab))
$('exit').onclick=()=>location.reload()
$('more').onclick=()=>load(true)
$('refresh').onclick=()=>openTab(tab)
$('prefs').onclick=()=>$('settings').showModal()
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.parentElement.close())
$('preview').onclose=()=>$('preview').querySelector('article').replaceChildren()
function apply(p){
 prefs={theme:p.theme==='night'?'night':'plum',columns:[3,4,5].includes(+p.columns)?+p.columns:4}
 document.body.className=prefs.theme;$('theme').value=prefs.theme;$('columns').value=prefs.columns
 if(tab==='photos')view.className='grid c'+prefs.columns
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
