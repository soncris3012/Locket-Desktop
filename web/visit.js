const banner=document.querySelector('#privacy'),control=document.querySelector('#tracking')
const key='sona-visit-consent-v1'
function state(){try{return localStorage.getItem(key)}catch{return 'no'}}
async function ping(){
 if(document.hidden||state()!=='yes')return
 try{
  await fetch('/api/presence?action=visit',{method:'POST',headers:{'X-Sona':'1','Content-Type':'application/json'},body:'{"consent":true}'})
 }catch{}
}
function show(){
 banner.hidden=!!state()
 control.textContent=state()==='yes'?'Dừng chia sẻ và xóa phiên thiết bị này':'Tùy chọn chia sẻ thiết bị'
}
for(const b of banner.querySelectorAll('button'))b.onclick=()=>{
 try{localStorage.setItem(key,b.value)}catch{}
 show();ping()
}
control.onclick=async()=>{
 if(state()==='yes'){
  localStorage.setItem(key,'no')
  show()
  const r=await fetch('/api/presence?action=forget',{method:'POST',headers:{'X-Sona':'1'}}).catch(()=>null)
  if(!r?.ok)control.textContent='Đã dừng chia sẻ. Chưa xóa được phiên.'
 }else{document.querySelector('#settings').close();banner.hidden=false}
}
show();ping()
setInterval(ping,120000)
document.addEventListener('visibilitychange',ping)
