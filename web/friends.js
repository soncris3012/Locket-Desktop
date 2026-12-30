const collections={incoming:'incoming_friend_requests',outgoing:'outgoing_friend_requests',friends:'friends'}
export function inviteLink(raw){
 const code=typeof raw==='string'&&raw.trim().match(/^(?:https:\/\/)?locket\.camera\/links\/([A-Za-z0-9_-]{5,100})\/?(?:[?#][^\s]*)?$/i)
 if(code)return 'https://locket.camera/links/'+code[1]
 const match=typeof raw==='string'&&raw.trim().match(/^(?:(?:https:\/\/)?locket\.cam\/|@)?([a-z0-9_][a-z0-9_.-]{0,62})\/?$/i)
 return match?'https://locket.cam/'+match[1]:''
}
const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id)
export async function members(api,owner,kind){
 if(!valid(owner)||!Object.hasOwn(collections,kind))throw Error('Phiên không hợp lệ.')
 const ids=new Set(),visited=new Set()
 let cursor
 do{
  if(api.current()!==owner||visited.has(cursor))throw Error('Phiên thay đổi hoặc trang bị lặp.')
  visited.add(cursor)
  const batch=await api.read('users/'+owner+'/'+collections[kind],cursor)
  if(api.current()!==owner)throw Error('Phiên đã hết hạn.')
  for(const doc of batch.items){
   const id=kind==='friends'?(doc.user?.uid||doc.user||doc.id):doc.id
   if(!valid(id))throw Error('Không đọc được mã hồ sơ.')
   if(id!==owner)ids.add(id)
  }
  cursor=batch.next
 }while(cursor)
 return ids
}
export async function change(api,owner,kind,id,action){
 if(!valid(id)||id===owner||!Object.hasOwn(collections,kind))throw Error('Hồ sơ không hợp lệ.')
 const data={user_uid:id}
 let method
 if(action==='accept'&&kind==='incoming')method='acceptFriendRequest'
 else if(action==='remove'&&kind==='friends')method='removeFriend'
 else if(action==='delete'&&kind!=='friends'){method='deleteFriendRequest';data.direction=kind}
 else throw Error('Thao tác không hợp lệ.')
 if(!(await members(api,owner,kind)).has(id)||api.current()!==owner)throw Error('Danh sách đã thay đổi. Hãy tải lại.')
 const reply=await api.send(method,data)
 const result=reply?.result??reply
 if(!reply||[reply,result,result?.data].some(x=>x?.error||x?.success===false||Number(x?.status)>=400))
  throw Error('Locket chưa xác nhận thay đổi.')
 const after=await members(api,owner,kind)
 if(after.has(id))throw Error('Đang chờ đồng bộ. Hãy tải lại để kiểm tra.')
 if(action==='accept'&&!(await members(api,owner,'friends')).has(id))
  throw Error('Chưa xác nhận hai bạn đã kết bạn. Hãy tải lại.')
 return after
}
export async function resend(api,owner,id){
 if(!valid(id)||id===owner||!(await members(api,owner,'outgoing')).has(id)||api.current()!==owner)throw Error('Lời mời đã thay đổi.')
 const reply=await api.send('sendFriendRequest',{user_uid:id,source:'inviteCardPopup'})
 const result=reply?.result??reply
 if([reply,result,result?.data].some(r=>r?.error||r?.success===false||Number(r?.status)>=400))throw Error('Locket từ chối.')
 return (result?.success===true||result?.data?.success===true)&&
  (await members(api,owner,'outgoing')).has(id)
}
export function mountFriends(api){
 const box=document.createElement('dialog')
 box.id='friendPanel';box.setAttribute('aria-labelledby','fTitle')
 const svg=d=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
 const lens=svg('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>')
 const cross=svg('<path d="m6 6 12 12M6 18 18 6"/>')
 const refresh=svg('<path d="M13 2l4 4-4 4M17 6h-5a8 8 0 1 0 8 8"/>')
 const share=svg('<path d="M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3"/>')
 box.innerHTML=`
 <div class="cap"><button id="fClose" aria-label="Đóng"></button>
 <h2 id="fTitle">❤️‍🔥 <span>Bạn bè</span></h2>
 <div class="prompt">Thêm <b>người thương</b> ❤️</div>
 <button id="newFriend">${lens} Thêm bạn mới</button>
 <div id="query" hidden><label>${lens}<input id="target" aria-label="Tìm hoặc thêm bạn" placeholder="Tìm tên hoặc dán link" autocomplete="off" enterkeyhint="search"></label><button id="cancelFind">Hủy</button></div></div>
 <div id="results" hidden>
 <div id="candidate" role="status"></div>
 <a id="openInvite" target="_blank" rel="noopener noreferrer" hidden>Mở hồ sơ trên Locket ↗</a>
 <div id="matches"></div>
 <div id="sharing"><h3>${share} Chia sẻ link Locket của bạn</h3>
 <div id="hint" role="status"></div>
 <div id="qrView" hidden><canvas aria-label="Mã QR kết bạn"></canvas><button id="hideQR">Đóng mã QR</button></div>
 <div id="channels"></div>
 <div class="myLink"><input readonly id="mine" aria-label="Liên kết của bạn"><button id="copyMine">Sao chép</button></div></div></div>
 <div id="overview"><div id="incoming"></div>
 <div class="divider"><button id="moreFriends" aria-expanded="false">Xem thêm</button></div>
 <div id="friendsList" hidden></div><div id="outgoing"></div>
 <output role="status"></output><button id="fReload">${refresh} Làm mới</button></div>`
 document.body.append(box)
 const q=s=>box.querySelector(s),out=q('output')
 const sections={incoming:q('#incoming'),outgoing:q('#outgoing'),friends:q('#friendsList')}
 let version=0,changing=false,owner,people=[],opening=0
 const active=v=>v===version&&box.open&&api.current()===owner
 const make=(tag,cls,txt='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=txt;return el}
 function show(kind,ids,v){
  const list=sections[kind]
  list.replaceChildren()
  if(kind==='friends')q('#fTitle span').textContent=ids.size+' bạn bè'
  if(kind==='incoming'&&!ids.size)return
  const title=make('h3','')
  title.innerHTML=kind==='outgoing'?'<i>✓</i> Lời mời đã gửi':kind==='incoming'?'Lời mời đã nhận':'Bạn bè'
  list.append(title)
  if(!ids.size){list.append(make('p','','Chưa có '+(kind==='friends'?'bạn bè.':'lời mời đã gửi.')));return}
  const jobs=[]
  for(const id of ids){
   const entry=make('div','person'),label=make('span','personName','Bạn · '+id.slice(-5))
   entry.append(api.face(id),label);list.append(entry)
   if(kind==='friends')people.push({id,label})
   function action(title,op,icon){
    const b=make('button',op)
    b.innerHTML=icon;b.title=title;b.setAttribute('aria-label',title)
    entry.append(b)
    b.onclick=async()=>{
     if(changing||!active(v))return
     if(!confirm(title+' · '+label.textContent+' ('+id.slice(-5)+')?'))return
     changing=true;b.disabled=true
     try{
      if(op==='refresh'){
       const ok=await resend(api,owner,id)
       if(active(v)){
        b.disabled=false
        alert(ok?'Locket đã xác nhận yêu cầu gửi lại.':'Lời mời vẫn đang chờ. Locket chưa xác nhận gửi lại.')
       }
       return
      }
      await change(api,owner,kind,id,op)
      if(active(v)){api.invalidate();load()}
     }catch{
      if(active(v)){b.disabled=false;alert(op==='refresh'?'Không thể xác nhận gửi lại. Sona chưa thu hồi lời mời cũ.':'Chưa xác nhận được thay đổi. Hãy làm mới danh sách.')}
     }finally{changing=false}
    }
   }
   if(kind==='incoming')action('Chấp nhận','accept','✓')
   if(kind==='outgoing')action('Gửi lại lời mời','refresh',refresh)
   action(kind==='incoming'?'Từ chối':kind==='outgoing'?'Thu hồi':'Hủy kết bạn',kind==='friends'?'remove':'delete',cross)
   jobs.push(async()=>{
    const name=await api.profile(id)
    if(active(v)){label.textContent=name;entry.firstChild.replaceWith(api.face(id));if(kind==='friends'&&field.value)filter()}
   })
  }
  for(let i=0;i<3;i++)void (async()=>{while(active(v)&&jobs.length)await jobs.shift()()})()
 }
 async function load(){
  const v=++version
  people=[];out.textContent='Đang tải…'
  await Promise.all(Object.keys(sections).map(async kind=>{
   try{
    const ids=await members(api,owner,kind)
    if(active(v))show(kind,ids,v)
   }catch{if(active(v)){
    sections[kind].textContent='Chưa tải được '+({incoming:'lời mời đã nhận',outgoing:'lời mời đã gửi',friends:'danh sách bạn bè'})[kind]+'.'
    if(kind==='friends')q('#fTitle span').textContent='Bạn bè'
   }}
  }))
  if(active(v)){out.textContent='';filter()}
 }
 function expand(on){
  q('#friendsList').hidden=!on
  q('#moreFriends').textContent=on?'Thu gọn':'Xem thêm'
  q('#moreFriends').setAttribute('aria-expanded',String(on))
 }
 q('#moreFriends').onclick=()=>expand(q('#friendsList').hidden)
 q('#fReload').onclick=()=>{if(!changing)load()}
 q('#fClose').onclick=()=>box.close()
 box.oncancel=e=>{if(!q('#results').hidden){e.preventDefault();search(false)}}
 box.onclick=e=>{if(e.target===box&&e.clientY<box.getBoundingClientRect().top)box.close()}
 function filter(){
  const term=field.value.trim().toLocaleLowerCase('vi')
  const matches=q('#matches');matches.replaceChildren()
  if(!term)return
  for(const {id,label} of people)if(label.textContent.toLocaleLowerCase('vi').includes(term)){
   const row=make('div','person')
   row.append(api.face(id),label.cloneNode(true),make('small','','Bạn bè'));matches.append(row)
  }
 }
 function search(on){
  box.scrollTop=0
  q('#newFriend').hidden=on;q('#overview').hidden=on
  q('#query').hidden=q('#results').hidden=!on
  q('#qrView').hidden=true
  field.value='';reset();filter();q('#sharing').hidden=false
  if(on)field.focus()
  else q('#newFriend').focus()
 }
 q('#newFriend').onclick=()=>search(true)
 q('#cancelFind').onclick=()=>search(false)
 const card=q('#candidate'),field=q('#target'),link=q('#openInvite')
 let generation=0,timer,sending=false
 function reset(){
  clearTimeout(timer);generation++;card.replaceChildren();link.hidden=true;link.removeAttribute('href')
 }
 async function relation(user,id){
  for(const key of ['friends','outgoing','incoming']){
   if((await members(api,user,key)).has(id))return key
  }
  return ''
 }
 const states={friends:'Hai bạn đã là bạn bè.',outgoing:'Đã gửi lời mời. Đang chờ phản hồi.',incoming:'Người này đã mời bạn. Xem mục Đã nhận.'}
 async function find(code,seq,user){
  const live=()=>seq===generation&&box.open&&api.current()===user
  try{
   const r=await fetch('/api/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code}),credentials:'omit',signal:AbortSignal.timeout(10000)})
   if(!live())return
   if(!r.ok)throw Error()
   const {uid}=await r.json()
   if(!live()||!valid(uid))throw Error()
   if(uid===user){card.textContent='Đây là liên kết của bạn.';link.hidden=true;return}
   const name=await api.identify(uid)
   if(!live()||!name)throw Error()
   const title=document.createElement('strong'),note=document.createElement('span'),send=document.createElement('button')
   title.className='grow';title.textContent=name
   note.textContent='Đang kiểm tra…'
   card.replaceChildren(api.face(uid),title,note)
   const state=await relation(user,uid)
   if(!live())return
   if(state){note.textContent=states[state];return}
   note.textContent=''
   send.className='yes';send.textContent='Gửi lời mời kết bạn';card.append(send)
   send.onclick=async()=>{
    if(!live()||sending||changing||!confirm('Gửi lời mời kết bạn đến '+name+'?'))return
    sending=true;send.disabled=true;note.textContent='Đang kiểm tra…'
    try{
     const status=await relation(user,uid)
     if(!live())return
     if(status){send.remove();note.textContent=states[status];return}
     note.textContent='Đang gửi…'
     await api.send('sendFriendRequest',{user_uid:uid,source:'inviteCardPopup'})
     const after=await relation(user,uid)
     if(!after)throw Error()
     if(live()){send.remove();note.textContent=states[after];load(after)}
    }catch(e){
     if(live()){
      send.remove()
      note.textContent=/401|403/.test(e.message)?'Locket từ chối yêu cầu. Hãy mở hồ sơ trên Locket để gửi.':'Chưa xác nhận được lời mời. Kiểm tra mục Đã gửi trước khi thử lại.'
     }
    }finally{sending=false}
   }
  }catch{if(live())card.textContent='Chưa xác minh được hồ sơ hoặc trạng thái bạn bè. Hãy mở link trên Locket.'}
 }
 box.onclose=()=>{version++;opening++;people=[];for(const l of Object.values(sections))l.replaceChildren();q('#fTitle span').textContent='Bạn bè';filter();field.value='';reset();q('#mine').value=''}
 field.oninput=()=>{
  reset();filter();q('#sharing').hidden=!!field.value.trim()
  const url=inviteLink(field.value)
  if(!url){card.textContent=field.value.trim()&&!q('#matches').childElementCount?'Kiểm tra link Locket hoặc tên tài khoản.':'';return}
  if(url.toLowerCase()===q('#mine').value.toLowerCase()){card.textContent='Đây là liên kết của bạn.';return}
  link.href=url;link.hidden=false
  if(url.startsWith('https://locket.camera/links/')){
   card.textContent='Đang tìm hồ sơ…'
   timer=setTimeout(find,350,url.split('/').pop(),generation,owner)
  }else card.textContent='Mở hồ sơ rồi nhấn Thêm trong Locket.'
 }
 const mine=q('#mine'),hint=q('#hint')
 async function copy(){
  try{await navigator.clipboard.writeText(mine.value);hint.textContent='Đã sao chép liên kết.';return true}
  catch{mine.focus();mine.select();hint.textContent='Hãy sao chép liên kết đã chọn.';return false}
 }
 q('#copyMine').onclick=copy
 q('#hideQR').onclick=()=>q('#qrView').hidden=true
 const chat='<path fill="currentColor" stroke="none" d="M12 2C2 2 0 13 5 18v4l4-2C24 24 27 2 12 2Z"/><path stroke="white" d="m6 14 5-5 3 3 4-3-5 6-3-3Z"/>'
 const icons=[
 ['Messenger','mess',chat,'https://www.messenger.com/'],
 ['Instagram DMs','insta',chat.replace('fill="currentColor" stroke="none"','').replace('stroke="white"','stroke-width="1"'),'https://www.instagram.com/direct/inbox/'],
 ['Instagram Story','insta','<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".5"/>','https://www.instagram.com/'],
 ['Tin nhắn','sms','<path fill="white" d="M12 4C3 4 0 13 6 17l-1 3 5-2C23 21 26 4 12 4Z"/>'],
 ['Mã QR','qr','<path d="M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zm10 0h2v2h-2zm6 0v2m-4 3h4"/>'],
 ['WhatsApp','wa','<path d="M4 16a9 9 0 1 1 4 4l-5 1zM9 8q0 6 7 8l1-2-2-1-1 1-4-4 1-1-1-2z"/>'],
 ['Telegram','tg','<path fill="white" stroke="none" d="M2 11 22 3l-4 18-8-6 8-8-11 7Z"/>'],
 ['Ứng dụng khác','other','<path d="m9 15 6-6M8 10l-3 3a4 4 0 0 0 6 6l3-3m-4-8 3-3a4 4 0 0 1 6 6l-3 3"/>']
 ]
 for(const [name,key,path,dest] of icons){
  const b=make('button','channel')
  b.innerHTML=`<i class="${key}">${svg(path)}</i><span>${name}</span>${svg('<path d="m9 5 7 7-7 7"/>')}`
  q('#channels').append(b)
  b.onclick=async()=>{
   const url=mine.value,u=encodeURIComponent(url)
   if(!url)return
   if(dest){
    if(!confirm('Sao chép link và mở '+name+'? Bạn tự dán link vào '+(name==='Instagram Story'?'nhãn liên kết trong Story.':'tin nhắn.')))return
    if(await copy())window.open(dest,'_blank','noopener,noreferrer')
   }else if(key==='qr'){
    try{
     const {default:qr}=await import('./friend-qr.js')
     if(mine.value!==url)return
     const code=qr(0,'M');code.addData(url);code.make()
     const n=code.getModuleCount(),canvas=q('canvas'),ctx=canvas.getContext('2d')
     canvas.width=canvas.height=(n+8)*8;ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
     ctx.fillStyle='black'
     for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(code.isDark(i,j))ctx.fillRect((j+4)*8,(i+4)*8,8,8)
     q('#qrView').hidden=false;q('#qrView').scrollIntoView({block:'center'})
    }catch{hint.textContent='Chưa tạo được mã QR. Hãy sao chép link.'}
   }else if(key==='other'){
    if(!navigator.share)return copy()
    try{await navigator.share({title:'Kết bạn Locket',url})}catch(e){if(e.name!=='AbortError')await copy()}
   }else if(key==='sms')location.href='sms:'+(/iPhone|iPad/.test(navigator.userAgent)?'&':'?')+'body='+u
   else window.open(key==='wa'?'https://wa.me/?text='+u:'https://t.me/share/url?url='+u,'_blank','noopener,noreferrer')
  }
 }
 function setLink(url){
  mine.value=url
  for(const b of box.querySelectorAll('.channel,#copyMine'))b.disabled=!url
 }
 async function open(){
  if(!api.current()||box.open)return
  document.getElementById('settings').close()
  const seq=++opening
  owner=api.current();box.showModal();search(false);expand(false)
  setLink('');hint.textContent='Đang lấy liên kết…'
  load()
  const url=inviteLink(await api.me())
  if(seq!==opening||!box.open||owner!==api.current())return
  setLink(url)
  hint.textContent=url?'':'Chưa có tên người dùng. Hãy sao chép link từ Locket.'
 }
 for(const id of ['invites','manageFriends'])document.getElementById(id).onclick=open
}
