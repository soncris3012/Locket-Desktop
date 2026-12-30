const collections={incoming:'incoming_friend_requests',outgoing:'outgoing_friend_requests',friends:'friends'}
export function inviteLink(raw){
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
export function mountFriends(api){
 const box=document.createElement('dialog')
 box.id='friendPanel';box.setAttribute('aria-labelledby','fTitle')
 box.innerHTML=`<div class="fline"><h2 class="grow" id="fTitle">Kết bạn Locket</h2><button id="fClose">Đóng</button></div>
 <details open><summary>Chia sẻ hồ sơ và mở lời mời</summary>
 <div class="fline"><input class="grow" readonly id="mine" aria-label="Liên kết của bạn"><button id="copyMine">Sao chép</button><button id="shareMine">Chia sẻ</button></div>
 <p id="hint"></p><label>Link bạn nhận được hoặc @username<input id="target" autocomplete="off" placeholder="locket.cam/tenban"></label>
 <a id="openInvite" target="_blank" rel="noopener noreferrer" hidden>Mở hồ sơ trên Locket ↗</a>
 <p>Mở liên kết rồi nhấn Thêm trong Locket. Người kia cần chấp nhận lời mời.</p></details>
 <div class="fline"><button data-kind="incoming">Đã nhận</button><button data-kind="outgoing">Đã gửi</button><button data-kind="friends">Bạn bè</button><button id="fReload" aria-label="Làm mới">↻</button></div>
 <output role="status"></output><section></section>`
 document.body.append(box)
 const q=s=>box.querySelector(s),list=q('section'),out=q('output'),tabs=[...box.querySelectorAll('[data-kind]')]
 let kind='incoming',version=0,changing=false,owner
 const active=v=>v===version&&box.open&&api.current()===owner
 function show(ids,v){
  list.replaceChildren()
  if(!ids.size){list.textContent=kind==='friends'?'Chưa có bạn bè.':'Không có lời mời đang chờ.';return}
  const jobs=[]
  for(const id of ids){
   const entry=document.createElement('div')
   entry.className='entry fline'
   const label=document.createElement('strong'),controls=document.createElement('div')
   label.className='grow';label.textContent='Bạn · '+id.slice(-5);controls.className='fline'
   entry.append(api.face(id),label,controls);list.append(entry)
   const add=(title,action)=>{
    const b=document.createElement('button');b.textContent=title
    if(action==='accept')b.className='yes'
    controls.append(b)
    b.onclick=async()=>{
     if(changing||!active(v))return
     const warning=action==='remove'?' Hai bạn sẽ không còn nhắn tin hay xem ảnh của nhau.':''
     if(!confirm(title+' · '+label.textContent+' ('+id.slice(-5)+')?'+warning))return
     changing=true;box.querySelectorAll('button').forEach(x=>x.disabled=true)
     out.textContent='Đang kiểm tra với Locket…'
     try{
      const after=await change(api,owner,kind,id,action)
      api.invalidate()
      if(active(v)){show(after,++version);out.textContent=action==='accept'?'Đã kết bạn.':action==='remove'?'Đã hủy kết bạn.':'Lời mời không còn trong danh sách.'}
     }catch{
      if(active(v)){list.replaceChildren();out.textContent='Chưa xác nhận được thay đổi. Nhấn ↻ để kiểm tra trước khi thử lại.'}
     }finally{
      changing=false;box.querySelectorAll('button').forEach(x=>x.disabled=false)
      q('#copyMine').disabled=q('#shareMine').disabled=!q('#mine').value
     }
    }
   }
   if(kind==='incoming')add('Chấp nhận','accept')
   add(kind==='incoming'?'Từ chối':kind==='outgoing'?'Thu hồi':'Hủy kết bạn',kind==='friends'?'remove':'delete')
   jobs.push(async()=>{const name=await api.profile(id);if(active(v)&&entry.isConnected){label.textContent=name;entry.firstChild.replaceWith(api.face(id))}})
  }
  for(let i=0;i<3;i++)void (async()=>{while(active(v)&&jobs.length)await jobs.shift()()})()
 }
 async function load(next){
  if(changing)return
  kind=next
  const v=++version
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(kind===b.dataset.kind)))
  list.replaceChildren();out.textContent='Đang đồng bộ…'
  try{
   const ids=await members(api,owner,kind)
   if(active(v)){out.textContent=ids.size+' '+(kind==='friends'?'người bạn':'lời mời');show(ids,v);if(kind==='friends')api.invalidate()}
  }catch{if(active(v))out.textContent='Chưa tải được danh sách từ Locket. Hãy kiểm tra kết nối hoặc quyền truy cập và nhấn ↻.'}
 }
 tabs.forEach(b=>b.onclick=()=>load(b.dataset.kind))
 q('#fReload').onclick=()=>load(kind)
 q('#fClose').onclick=()=>box.close()
 box.oncancel=e=>{if(changing)e.preventDefault()}
 box.onclose=()=>{version++;list.replaceChildren();q('#target').value='';q('#openInvite').hidden=true;q('#mine').value=''}
 q('#target').oninput=e=>{
  const url=inviteLink(e.target.value),a=q('#openInvite')
  a.hidden=!url||url.toLowerCase()===q('#mine').value.toLowerCase()
  if(a.hidden)a.removeAttribute('href');else a.href=url
  q('#hint').textContent=e.target.value&&a.hidden?'Kiểm tra tên tài khoản hoặc link locket.cam của người khác.':''
 }
 q('#copyMine').onclick=async()=>{
  try{await navigator.clipboard.writeText(q('#mine').value);q('#hint').textContent='Đã sao chép liên kết.'}
  catch{q('#mine').select();q('#hint').textContent='Hãy sao chép đường dẫn đã chọn.'}
 }
 q('#shareMine').hidden=!navigator.share
 q('#shareMine').onclick=async()=>{
  try{await navigator.share({title:'Kết bạn Locket',url:q('#mine').value})}
  catch(e){if(e.name!=='AbortError')q('#hint').textContent='Hãy dùng nút Sao chép.'}
 }
 async function open(){
  if(!api.current()||box.open)return
  document.getElementById('settings').close()
  owner=api.current();box.showModal()
  q('#mine').value='';q('#hint').textContent='Đang lấy liên kết…'
  q('#copyMine').disabled=q('#shareMine').disabled=true
  load('incoming')
  const url=inviteLink(await api.me())
  if(!box.open||owner!==api.current())return
  q('#mine').value=url
  q('#copyMine').disabled=q('#shareMine').disabled=!url||changing
  q('#hint').textContent=url?'':'Chưa có tên người dùng. Hãy sao chép link từ mục Bạn bè trong Locket.'
 }
 for(const id of ['invites','manageFriends'])document.getElementById(id).onclick=open
}
