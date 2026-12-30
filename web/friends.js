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
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function checkOwner(api,owner,id){
 if(!valid(owner)||api.current()!==owner||!valid(id)||owner===id)throw Error('Phiên hoặc hồ sơ không hợp lệ.')
}
function verifyReply(reply){
 const r=reply?.result??reply
 for(const item of [reply,r,r?.data]){
  const code=String(item?.error?.status??item?.status??'').toUpperCase()
  if(item?.error||item?.success===false||item?.data===null&&item?.message||Number(code)>=400||['ERROR','FAILED','UNAUTHENTICATED','PERMISSION_DENIED','RESOURCE_EXHAUSTED','INVALID_ARGUMENT'].includes(code))
   throw Error('Locket từ chối yêu cầu. '+code)
 }
 return r
}
function failure(error){
 const s=String(error?.message||'')
 if(/Chưa đồng bộ/.test(s))return 'Chưa thấy lời mời trong dữ liệu Locket. Hãy kiểm tra lại trước khi gửi lần nữa.'
 if(/401|403|PERMISSION_DENIED|UNAUTHENTICATED/.test(s))return 'Locket không cấp quyền cho thao tác này. Hãy thử trong ứng dụng Locket.'
 if(/429|RESOURCE_EXHAUSTED/.test(s))return 'Locket giới hạn số lần thử. Vui lòng chờ trước khi thử lại.'
 if(/409/.test(s))return 'Trạng thái đã thay đổi. Hãy kiểm tra lại danh sách.'
 if(/400|INVALID_ARGUMENT|từ chối/.test(s))return 'Locket từ chối yêu cầu. Hãy kiểm tra hồ sơ trong ứng dụng Locket.'
 if(error instanceof TypeError||/Timeout|timed out|50[0234]/i.test(s))return 'Chưa nhận được phản hồi từ Locket. Hãy kiểm tra danh sách trước khi thử lại.'
 return 'Chưa xác nhận được thay đổi. Hãy kiểm tra lại danh sách trên Locket.'
}
export function friendStatus(raw){
 const status=String(raw||'').trim().toLowerCase().replaceAll('_','-')
 return new Map([['friend','friends'],['friends','friends'],['outgoing-request','outgoing'],['incoming-request','incoming']]).get(status)||''
}
export async function relationship(api,owner,id){
 checkOwner(api,owner,id)
 const keys=['friends','outgoing','incoming']
 const lists=await Promise.allSettled(keys.map(k=>members(api,owner,k)))
 checkOwner(api,owner,id)
 const found=keys.find((_,i)=>lists[i].value?.has(id))
 if(found)return found
 if(api.status){
  const state=await api.status(id).catch(()=>null)
  checkOwner(api,owner,id)
  if(keys.includes(state))return state
 }
 const error=lists.find(x=>x.status==='rejected')
 if(error)throw error.reason
 return ''
}
async function confirmState(api,owner,id,read){
 let error
 for(const ms of [0,550,1400,2800]){
  if(ms)await (api.wait||sleep)(ms)
  checkOwner(api,owner,id)
  try{
   const state=await read()
   checkOwner(api,owner,id)
   if(state)return state
  }catch(e){
   if(/401|403|429/.test(e.message))throw e
   error=e
  }
 }
 throw error||Error('Chưa đồng bộ.')
}
function invitation(id){
 return {user_uid:id,source:'inviteCardPopup',platform:'Web',create_ofr_for_temp_users:false,
  get_reengagement_status:false,prompted_reengagement:false,rollcall:false}
}
export async function sendInvitation(api,owner,id,live=()=>true,progress=()=>{}){
 const before=await relationship(api,owner,id)
 if(before)return before
 checkOwner(api,owner,id)
 if(!live())throw Error('Hồ sơ đã thay đổi.')
 progress('Đang gửi…')
 let ambiguous
 try{verifyReply(await api.send('sendFriendRequest',invitation(id)))}
 catch(e){
  if(/401|403|429|400|từ chối/.test(e.message))throw e
  ambiguous=e
 }
 progress('Đang chờ Locket xác nhận…')
 try{return await confirmState(api,owner,id,()=>relationship(api,owner,id))}
 catch(e){throw ambiguous||e}
}
export async function change(api,owner,kind,id,action){
 checkOwner(api,owner,id)
 if(!Object.hasOwn(collections,kind))throw Error('Hồ sơ không hợp lệ.')
 const data={user_uid:id}
 let method
 if(action==='accept'&&kind==='incoming')method='acceptFriendRequest'
 else if(action==='remove'&&kind==='friends')method='removeFriend'
 else if(action==='delete'&&kind!=='friends'){method='deleteFriendRequest';data.direction=kind}
 else throw Error('Thao tác không hợp lệ.')
 if(!(await members(api,owner,kind)).has(id)||api.current()!==owner)throw Error('Danh sách đã thay đổi. Hãy tải lại.')
 verifyReply(await api.send(method,data))
 return confirmState(api,owner,id,async()=>{
  const after=await members(api,owner,kind)
  if(after.has(id))return null
  if(action==='accept'&&!(await members(api,owner,'friends')).has(id))return null
  return after
 })
}
export async function resend(api,owner,id){
 checkOwner(api,owner,id)
 if(!(await members(api,owner,'outgoing')).has(id)||api.current()!==owner)throw Error('Lời mời đã thay đổi.')
 const result=verifyReply(await api.send('sendFriendRequest',invitation(id)))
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
 <details id="phoneInvite" hidden><summary>Mở hồ sơ bằng mã QR</summary><p>Quét bằng điện thoại để kiểm tra và gửi trong Locket. Sau đó quay lại Sona để đồng bộ.</p><canvas aria-label="Mã QR mở hồ sơ người nhận"></canvas></details>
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
     if(changing||sending||!active(v))return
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
      if(active(v))api.invalidate()
     }catch(e){
      if(active(v)){b.disabled=false;alert(failure(e))}
     }finally{changing=false;schedule()}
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
 let lastFriends=null,observed=null,poll,debounce,loading=false,refreshAgain=false
 async function load(){
  if(!box.open||api.current()!==owner)return
  if(loading||changing||sending){refreshAgain=true;return}
  refreshAgain=false
  loading=true
  const seq=opening,user=owner
  out.textContent='Đang đồng bộ…'
  const keys=Object.keys(sections)
  const data=await Promise.allSettled(keys.map(k=>members(api,user,k)))
  if(seq!==opening||!box.open||api.current()!==user)return
  loading=false
  if(changing||sending){refreshAgain=true;return}
  const v=++version
  people=[]
  keys.forEach((kind,i)=>{
   const item=data[i]
   if(item.status==='fulfilled'){
    show(kind,item.value,v)
    if(kind==='friends'){
     const signature=[...item.value].sort().join(',')
     if(signature!==lastFriends)api.invalidate()
     lastFriends=signature
    }
   }else{
    sections[kind].textContent='Chưa tải được '+({incoming:'lời mời đã nhận',outgoing:'lời mời đã gửi',friends:'danh sách bạn bè'})[kind]+'. '+failure(item.reason)
    if(kind==='friends')q('#fTitle span').textContent='Bạn bè'
   }
  })
  filter()
  out.textContent=data.every(item=>item.status==='fulfilled')?'Đã cập nhật lúc '+new Date().toLocaleTimeString('vi-VN'):'Một số danh sách chưa được đồng bộ.'
  if(observed){
   const found=['friends','outgoing','incoming'].find(k=>data[keys.indexOf(k)].value?.has(observed.uid))
   if(found)observed.render(found)
   else if(observed.state&&data.every(item=>item.status==='fulfilled'))observed.check()
  }
  if(refreshAgain){refreshAgain=false;schedule()}
 }
 function schedule(){
  clearTimeout(debounce)
  if(!box.open||document.hidden)return
  debounce=setTimeout(()=>{if(!document.hidden)load()},350)
 }
 window.addEventListener('focus',schedule)
 window.addEventListener('online',schedule)
 document.addEventListener('visibilitychange',schedule)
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
  if(!on&&!q('#results').hidden)schedule()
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
  q('#phoneInvite').open=false;q('#phoneInvite').hidden=true
  observed=null;clearTimeout(timer);generation++;card.replaceChildren();link.hidden=true;link.removeAttribute('href')
 }
 const states={friends:'Hai bạn đã là bạn bè.',outgoing:'Đã gửi lời mời. Đang chờ phản hồi.',incoming:'Người này đã mời bạn. Xem mục Lời mời đã nhận.'}
 async function find(url,seq,user){
  const live=()=>seq===generation&&box.open&&api.current()===user
  try{
   const token=url.split('/').pop()
   let uid
   if(url.startsWith('https://locket.camera/links/')){
    const r=await fetch('/api/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:token}),credentials:'omit',signal:AbortSignal.timeout(10000)})
    if(!live())return
    if(!r.ok)throw Error()
    uid=(await r.json()).uid
   }else uid=await api.username(token)
   if(!live()||!valid(uid))throw Error()
   if(uid===user){card.textContent='Đây là liên kết của bạn.';link.hidden=true;q('#phoneInvite').hidden=true;return}
   const name=await api.identify(uid)
   if(!live()||!name)throw Error()
   const title=make('strong','grow',name),note=make('span',''),send=make('button','yes','Gửi lời mời kết bạn')
   const retry=make('button','retry','Kiểm tra lại')
   card.replaceChildren(api.face(uid),title,note)
   let revision=0
   const render=(state,message='')=>{
    if(!live())return
    revision++
    observed.state=state
    send.remove();retry.remove()
    note.textContent=message||states[state]||''
    if(message)card.append(retry)
    else if(!state){send.disabled=false;card.append(send)}
   }
   async function check(){
    if(!live())return
    const step=++revision
    send.remove();retry.remove()
    note.textContent='Đang kiểm tra…'
    try{
     const state=await relationship(api,user,uid)
     if(step===revision)render(state)
    }catch(e){if(step===revision)render('',failure(e))}
   }
   observed={uid,render,check,state:''}
   retry.onclick=check
   send.onclick=async()=>{
    if(!live()||sending||changing||!confirm('Gửi lời mời kết bạn đến '+name+'?'))return
    revision++;sending=true;send.disabled=true;note.textContent='Đang kiểm tra…'
    try{
     const state=await sendInvitation(api,user,uid,live,msg=>{if(live())note.textContent=msg})
     render(state)
    }catch(e){render('',failure(e))}
    finally{sending=false;schedule()}
   }
   await check()
  }catch(e){
   if(!live())return
   card.textContent='Chưa tìm được hồ sơ. Bạn có thể mở liên kết trên Locket.'
   const retry=make('button','retry','Tìm lại')
   retry.onclick=()=>field.oninput()
   card.append(retry)
  }
 }
 box.onclose=()=>{clearInterval(poll);clearTimeout(debounce);loading=false;refreshAgain=false;version++;opening++;people=[];for(const l of Object.values(sections))l.replaceChildren();q('#fTitle span').textContent='Bạn bè';filter();field.value='';reset();q('#mine').value=''}
 field.oninput=()=>{
  reset();filter();q('#sharing').hidden=!!field.value.trim()
  const url=inviteLink(field.value)
  if(!url){card.textContent=field.value.trim()&&!q('#matches').childElementCount?'Kiểm tra link Locket hoặc tên tài khoản.':'';return}
  if(url.toLowerCase()===q('#mine').value.toLowerCase()){card.textContent='Đây là liên kết của bạn.';return}
  link.href=url;link.hidden=false;q('#phoneInvite').hidden=false
  if(url.startsWith('https://locket.camera/links/')||/^(@|(?:https:\/\/)?locket\.cam\/)/i.test(field.value.trim())){
   card.textContent='Đang tìm hồ sơ…'
   timer=setTimeout(find,350,url,generation,owner)
  }else{
   const lookup=make('button','retry','Tìm @'+url.split('/').pop())
   lookup.onclick=()=>{card.textContent='Đang tìm hồ sơ…';find(url,generation,owner)}
   card.append(lookup)
  }
 }
 async function drawCode(url,canvas){
     const {default:qr}=await import('./friend-qr.js')
     const code=qr(0,'M');code.addData(url);code.make()
     const n=code.getModuleCount(),ctx=canvas.getContext('2d')
     canvas.width=canvas.height=(n+8)*8;ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
     ctx.fillStyle='black'
     for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(code.isDark(i,j))ctx.fillRect((j+4)*8,(i+4)*8,8,8)
 }
 q('#phoneInvite').ontoggle=async()=>{
  const panel=q('#phoneInvite')
  if(!panel.open||link.hidden)return
  const canvas=q('#phoneInvite canvas'),url=link.href
  canvas.hidden=true
  try{
   await drawCode(url,canvas)
   if(link.href===url&&panel.open)canvas.hidden=false
  }catch{panel.open=false;alert('Chưa tạo được mã QR. Hãy mở liên kết trực tiếp.')}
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
     await drawCode(url,q('#qrView canvas'))
     if(mine.value!==url||!box.open)return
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
  poll=setInterval(schedule,30000)
  setLink('');hint.textContent='Đang lấy liên kết…'
  load()
  const url=inviteLink(await api.me())
  if(seq!==opening||!box.open||owner!==api.current())return
  setLink(url)
  hint.textContent=url?'':'Chưa có tên người dùng. Hãy sao chép link từ Locket.'
 }
 for(const id of ['invites','manageFriends'])document.getElementById(id).onclick=open
}
