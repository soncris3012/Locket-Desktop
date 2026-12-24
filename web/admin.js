const q=s=>document.querySelector(s),fmt=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'medium'})
let key='',rows=[],now=0,loading=false
const day=t=>Math.floor((t+7*3600000)/86400000)
const online=r=>now-r.last<180000
function render(){
 const tbody=q('#devices')
 tbody.replaceChildren()
 q('#active').textContent=rows.filter(online).length
 q('#today').textContent=rows.filter(r=>day(r.last)===day(now)).length
 q('#week').textContent=rows.length
 for(const r of rows){
  if(q('select').selectedIndex&&!online(r))continue
  if(!Object.values(r).join(' ').toLowerCase().includes(q('[type=search]').value.toLowerCase()))continue
  const tr=tbody.insertRow(),title=tr.insertCell(),id=document.createElement('small')
  title.textContent=(online(r)?'● ':'○ ')+r.device
  if(online(r))title.className='on'
  id.textContent=r.id;title.append(id)
  for(const value of [r.os,r.browser,r.location,fmt.format(r.start),fmt.format(r.last)])tr.insertCell().textContent=value
 }
 q('#empty').hidden=!!tbody.rows.length
}
async function refresh(){
 if(!key||loading)return
 loading=true;q('output').textContent=''
 try{
  const response=await fetch('/api/presence?action=list',{method:'POST',headers:{Authorization:'Bearer '+key,'X-Sona':'1'},cache:'no-store',redirect:'error'})
  if(response.status===403){key='';q('output').textContent='Khóa quản trị không hợp lệ.';return}
  if(!response.ok)throw Error()
  const result=await response.json()
  if(!key)return
  if(!q('#gate').hidden)setTimeout(()=>location.reload(),900000)
  q('#gate').hidden=true;q('section').hidden=q('#exitAdmin').hidden=false
  rows=result.rows;now=result.now
  q('#updated').textContent='Cập nhật lúc '+fmt.format(now)+' · Tự làm mới mỗi phút'
  render();showDownloads(result.github)
 }catch{q('output').textContent='Chưa cập nhật được dữ liệu. Hãy thử lại.'}
 finally{loading=false}
}
q('#gate').onsubmit=e=>{e.preventDefault();if(loading)return;key=q('#secret').value.trim();q('#secret').value='';refresh()}
q('#exitAdmin').onclick=()=>location.reload()
q('#update').onclick=refresh
q('select').onchange=q('[type=search]').oninput=render
setInterval(()=>{if(!document.hidden)refresh()},60000)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
function showDownloads(g){
 q('#ghData').hidden=!g
 q('#ghStatus').textContent=g?'GitHub · '+fmt.format(g.at):'Chưa lấy được số liệu GitHub. Thử làm mới sau.'
 if(!g)return
 q('#sum').textContent=g.mac+g.win+g.android
 q('#mac').textContent=g.mac
 q('#win').textContent=g.win
 q('#android').textContent=g.android
 const table=q('#versions'),chart=q('#trend')
 table.replaceChildren();chart.replaceChildren()
 for(const v of g.versions){
  const row=table.insertRow()
  for(const val of [v.version,v.mac,v.win,v.android,v.mac+v.win+v.android])row.insertCell().textContent=val
 }
 const max=Math.max(1,...g.history.map(h=>h.total))
 for(const h of g.history){
  const line=document.createElement('div'),bar=document.createElement('progress')
  bar.max=max;bar.value=h.total;bar.setAttribute('aria-label',h.day)
  line.append(h.day.slice(5).split('-').reverse().join('/'),bar,String(h.total))
  chart.append(line)
 }
}
