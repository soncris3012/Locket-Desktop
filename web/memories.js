// Dates are calendar days in the user's time zone, including on leap days.
const pad=n=>String(n).padStart(2,'0')
export function day(d){return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')}
export function selectPhotos(items,mode,period,today){
 return items.filter(p=>mode==='then'?p.date.slice(4)===today.slice(4)&&p.date.slice(0,4)<today.slice(0,4):mode!=='wrap'||p.date.startsWith(period))
}
export function stats(items){
 const days=new Map()
 for(const p of items)days.set(p.date,(days.get(p.date)||0)+1)
 return [items.length,days.size,Math.max(0,...days.values())]
}
const utf=new TextEncoder()
function header(n,fields){
 const a=new Uint8Array(n),v=new DataView(a.buffer)
 for(const [i,x,size=2] of fields)size===4?v.setUint32(i,x,true):v.setUint16(i,x,true)
 return a
}
// Small, uncompressed ZIP. Inputs are already JPEGs.
export function zip(files){
 const data=[],dir=[]
 let offset=0,size=0
 for(const [filename,bytes] of files){
  const name=utf.encode(filename)
  let crc=-1
  for(const b of bytes){
   crc^=b
   for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  const common=[[4,20],[12,33],[14,~crc,4],[18,bytes.length,4],[22,bytes.length,4],[26,name.length]]
  data.push(header(30,[[0,0x04034b50,4],...common]),name,bytes)
  dir.push(header(46,[[0,0x02014b50,4],[4,20],...common.map(([i,...r])=>[i+2,...r]),[42,offset,4]]),name)
  size+=46+name.length;offset+=30+bytes.length+name.length
 }
 return new Blob([...data,...dir,header(22,[[0,0x06054b50,4],[8,files.length],[10,files.length],[12,size,4],[16,offset,4]])],{type:'application/zip'})
}
const template=`
<main>
<header><b><i>♥</i> Sona Studio</b><button id="close">Về Sona</button></header>
<nav aria-label="Chế độ">
<button data-mode="guest">Xem thử</button><button data-mode="wrap">Tổng kết</button><button data-mode="then">Ngày này năm xưa</button><button data-mode="booth">Photobooth</button>
</nav>
<div class="row" id="source">
<button class="primary" id="pick">Thêm ảnh từ máy</button>
<input hidden multiple type="file" accept="image/jpeg,image/png,image/webp" id="files">
<button id="feed" hidden>Ảnh đã tải trên Sona</button>
<button id="demo">Ảnh mẫu</button><button id="clear">Xóa bộ ảnh</button>
</div>
<p id="origin"></p>
<div class="layout">
<article>
<canvas id="cover" width="1080" height="1080" aria-label="Ảnh xem trước"></canvas>
<div id="rail" aria-label="Chọn ảnh để chỉnh"></div>
<div class="row" id="correct"><input aria-label="Ngày của ảnh đang chọn" id="date" type="date"><button id="remove">Bỏ ảnh này</button></div>
</article>
<aside>
<h1 id="title"></h1><p id="help"></p>
<div id="range" class="pair"><label>Thời gian<select id="span"><option value="year">Theo năm</option><option value="month">Theo tháng</option></select></label><label>Chọn kỳ<select id="period"></select></label></div>
<div id="stats"></div>
<div id="camera"><button id="start">Bật camera</button>
<div id="cam" hidden><video muted playsinline autoplay></video><div class="row"><button id="snap">Chụp vào ô</button><button id="stop">Tắt camera</button></div></div>
<p>Ảnh thật đầu tiên thay bộ mẫu. Chọn ô để chụp lại. Máy ảnh chỉ bật khi bạn yêu cầu.</p>
<div class="row" id="slots"></div></div>
<div class="pair"><label>Khung<select id="theme"><option value="0">Nắng mật ong</option><option value="1">Đêm sao</option><option value="2">Hoa anh đào</option></select></label>
<label>Bộ lọc<select id="tone"><option>Nguyên bản</option><option>Đen trắng</option><option>Phim ấm</option></select></label></div>
<label>Nhãn dán<select id="badge"><option value="">Không dùng</option><option>💛</option><option>🌷</option><option>✨</option><option>🎂</option><option>🎄</option></select></label>
<label>Lời nhắn<input maxlength="50" id="caption" placeholder="Gửi những ngày mình bên nhau"></label>
<div class="row actions"><button class="primary" id="jpg">Lưu ảnh</button><button id="zip">Tải album ZIP</button><button id="movie">Xuất video</button></div>
<p id="limits"></p><progress hidden id="progress"></progress><button id="cancel" hidden>Hủy xuất</button>
<output role="status" id="msg"></output><a id="download" hidden>Tải lại</a>
</aside></div>
</main>`
const make=(tag='canvas')=>document.createElement(tag)
function square(src){
 const c=make(),x=c.getContext('2d')
 c.width=c.height=720
 const w=src.videoWidth||src.width,h=src.videoHeight||src.height
 if(!w||!h)throw Error('Ảnh chưa sẵn sàng')
 const n=Math.min(w,h)
 x.drawImage(src,(w-n)/2,(h-n)/2,n,n,0,0,720,720)
 return c
}
function samples(){
 return ['#ff9472','#77b6db','#a489de','#f6bf65','#fb8eaa','#80c8ac'].map((color,i)=>{
  const image=make(),x=image.getContext('2d')
  image.width=image.height=720
  const sky=x.createLinearGradient(0,0,0,620)
  sky.addColorStop(0,color);sky.addColorStop(1,'#ffebbb')
  x.fillStyle=sky;x.fillRect(0,0,720,720)
  x.fillStyle='#ffefae';x.beginPath();x.arc(170+i*69,210+55*(i%3),95,0,Math.PI*2);x.fill()
  for(let j=0;j<4;j++){
   x.fillStyle=['#7c627c','#594865','#373253','#23213e'][j]
   x.beginPath();x.moveTo(0,720)
   for(let k=0;k<=720;k+=4)x.lineTo(k,385+j*79+72*Math.sin(i+j+k/163)+25*Math.cos(i+k/70))
   x.lineTo(720,720);x.fill()
  }
  const date=new Date()
  if(i===0){date.setFullYear(date.getFullYear()-1);if(date.getMonth()!==new Date().getMonth())date.setFullYear(new Date().getFullYear()-4,1,29)}
  else date.setDate(Math.max(1,date.getDate()-i+1))
  return {image,date:day(date)}
 })
}
const palettes=[['#ffe7ac','#40252a'],['#292441','#f9edff'],['#ffcedc','#511d38']]
function draw(canvas,photos,options){
 const {theme,tone,badge,caption}=options
 const x=canvas.getContext('2d'),[paper,ink]=palettes[theme]
 x.fillStyle=paper;x.fillRect(0,0,1080,1080)
 const one=photos.length===1&&!options.booth
 for(let i=0;i<(one?1:4);i++){
  const p=photos[i],a=32+516*(i%2),b=32+456*Math.floor(i/2),w=one?1016:500,h=one?896:440
  x.fillStyle=ink+'22';x.fillRect(a,b,w,h)
  if(!p)continue
  x.drawImage(p.image,0,(720-720*h/w)/2,720,720*h/w,a,b,w,h)
  if(tone){
   const pixels=x.getImageData(a,b,w,h),v=pixels.data
   for(let j=0;j<v.length;j+=4){
    if(tone===1)v[j]=v[j+1]=v[j+2]=v[j]*.299+v[j+1]*.587+v[j+2]*.114
    else{v[j]=v[j]*1.05+10;v[j+1]*=.97;v[j+2]*=.83}
   }
   x.putImageData(pixels,a,b)
  }
 }
 x.textAlign='center';x.fillStyle=ink;x.font='bold 46px sans-serif'
 x.fillText(caption,540,1000,980)
 x.font='24px sans-serif';x.fillText(options.footer,540,1048,970)
 if(badge){x.font='112px sans-serif';x.fillText(badge,933,900)}
}
const jpeg=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Không tạo được ảnh.')),'image/jpeg',.92))
const fmt=s=>s.split('-').reverse().join('/')
export function openLab(feed=[],standalone=false){
 if(document.getElementById('albumLab'))return
 const box=make(standalone?'div':'dialog')
 if(!standalone)box.id='albumLab'
 box.setAttribute('aria-label','Sona Studio')
 const root=make('div')
 box.append(root)
 const shadow=root.attachShadow({mode:'open'})
 shadow.innerHTML='<link rel="stylesheet" href="memories.css">'+template
 const $=id=>shadow.getElementById(id),all=q=>[...shadow.querySelectorAll(q)]
 const cover=$('cover'),video=shadow.querySelector('video'),today=day(new Date())
 let items=samples(),sample=true,mode='guest',current=0,slot=0,stream,epoch=0,url,recording,working=false
 const mime=['video/webm;codecs=vp8','video/webm','video/mp4'].find(m=>globalThis.MediaRecorder?.isTypeSupported?.(m))
 const canFilm=!!(mime&&cover.captureStream)
 document.body.append(box)
 if(!standalone)box.showModal()
 const say=t=>{$('msg').textContent=t}
 function forget(){
  if(url)URL.revokeObjectURL(url)
  url=null;$('download').hidden=true;$('download').removeAttribute('href')
 }
 function stop(){
  stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
  $('cam').hidden=true;$('start').hidden=false
 }
 function dispose(){
  epoch++;stop();recording?.();forget();items=[]
  document.removeEventListener('visibilitychange',visibility)
  window.removeEventListener('pagehide',dispose)
  box.remove()
 }
 function visibility(){
  if(document.hidden){stop();if(recording){epoch++;recording();busy(false);say('Đã dừng video khi bạn chuyển màn hình.')}}
 }
 document.addEventListener('visibilitychange',visibility)
 window.addEventListener('pagehide',dispose)
 if(standalone)window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()},{once:false})
 if(!standalone)box.onclose=dispose
 $('close').onclick=()=>{if(standalone)location.assign('https://sona-moments.vercel.app/');else box.close()}
 const modes={
  guest:['Thử với ảnh mẫu','Chọn một ảnh bên dưới để xem, đổi ngày hoặc thêm lời nhắn.'],
  wrap:['Tổng kết của bạn','Thống kê theo tháng hoặc năm. Bìa hiển thị tối đa bốn ảnh gần nhất trong kỳ.'],
  then:['Ngày này năm xưa','Những ảnh trùng ngày '+fmt(today).slice(0,5)+' từ các năm trước trong bộ ảnh này.'],
  booth:['Bốn ô, bốn khoảnh khắc','Dùng bốn ảnh đầu trong bộ. Chọn ô rồi chụp hoặc thay bằng một ảnh từ máy.']
 }
 function subset(){
  if(mode==='booth')return items.slice(0,4)
  return selectPhotos(items,mode,$('period').value,today).sort((a,b)=>b.date.localeCompare(a.date))
 }
 function periods(){
  const old=$('period').value,n=$('span').value==='month'?7:4
  const keys=[...new Set(items.map(p=>p.date.slice(0,n)))].sort().reverse()
  $('period').replaceChildren(...keys.map(k=>new Option(fmt(k),k)))
  if(keys.includes(old))$('period').value=old
 }
 function options(label,footer){
  return {theme:$('theme').value,tone:$('tone').selectedIndex,badge:$('badge').value,caption:$('caption').value.trim()||label,footer,booth:mode==='booth'}
 }
 function paint(){
  const list=subset(),[n,days]=stats(list)
  const selected=items[current]
  const photos=mode==='wrap'?list:mode==='booth'?list:list.includes(selected)?[selected]:list.slice(0,1)
  const title=mode==='wrap'?'Tổng kết '+fmt($('period').value):mode==='booth'?'Bốn khoảnh khắc':fmt(photos[0]?.date||'')
  const footer=mode==='wrap'?n+' ảnh  ·  '+days+' ngày  ·  SONA':'♥  SONA'
  draw(cover,photos,options(title,footer))
  if(!n)draw(cover,[],{...options('','Thêm ảnh hoặc chọn kỳ khác'),caption:'Chưa có ảnh',badge:''})
 }
 function render(){
  forget();say('')
  const booth=mode==='booth',wrap=mode==='wrap'
  const list=subset(),n=list.length
  if(n&&!booth&&!list.includes(items[current]))current=items.indexOf(list[0])
  $('title').textContent=mode==='guest'&&!sample?'Bộ ảnh của bạn':modes[mode][0]
  $('help').textContent=modes[mode][1]
  $('origin').textContent=sample?'Dữ liệu minh họa · Thêm ảnh thật để thay bộ mẫu.':items.length+'/60 ảnh · Ảnh từ máy dùng ngày sửa tệp, có thể đổi bên dưới. Ảnh chỉ được xử lý trong phiên này.'
  $('camera').hidden=!booth;$('range').hidden=!wrap
  $('correct').hidden=!n||!items[current];$('date').value=items[current]?.date||''
  $('rail').replaceChildren()
  for(const p of list){
   const b=make('button'),thumb=make()
   thumb.width=thumb.height=112;thumb.getContext('2d').drawImage(p.image,0,0,112,112)
   b.append(thumb);b.setAttribute('aria-label','Ảnh '+(items.indexOf(p)+1)+' · '+fmt(p.date))
   b.setAttribute('aria-pressed',String(p===items[current]))
   b.onclick=()=>{current=items.indexOf(p);if(booth)slot=current;render();$('rail').children[list.indexOf(p)]?.focus()}
   $('rail').append(b)
  }
  $('slots').replaceChildren()
  for(let i=0;i<4;i++){
   const b=make('button');b.textContent='Ô '+(i+1);b.disabled=sample?i>0:i>items.length
   b.setAttribute('aria-pressed',String(i===slot));b.onclick=()=>{slot=i;current=i;render()}
   $('slots').append(b)
  }
  $('stats').replaceChildren()
  if(wrap||mode==='then')stats(list).forEach((v,i)=>{
   const part=make('small'),num=make('b');num.textContent=v
   part.append(num,['ảnh','ngày có ảnh','ảnh nhiều nhất/ngày'][i]);$('stats').append(part)
  })
  all('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))
  $('jpg').disabled=!n||booth&&n<4
  $('zip').disabled=!n;$('movie').disabled=!canFilm||n<2
  $('limits').textContent=(!n?'Không có ảnh phù hợp. ':booth&&n<4?'Thêm đủ bốn ảnh để lưu khung. ':'')+'ZIP gồm '+n+' ảnh vuông có khung. '+(canFilm?'Video không âm thanh · 2 giây/ảnh · tối đa 30 ảnh.':'Trình duyệt này chưa hỗ trợ xuất video. Dùng ZIP hoặc ảnh.')
  paint()
 }
 function refresh(){periods();render()}
 function busy(on){
  working=on
  for(const e of all('input,select,button:not(#close):not(#cancel)')){
   if(on){e.dataset.lock=String(e.disabled);e.disabled=true}
   else if(e.dataset.lock!==undefined){e.disabled=e.dataset.lock==='true';delete e.dataset.lock}
  }
  $('progress').hidden=$('cancel').hidden=!on
 }
 $('cancel').onclick=()=>{epoch++;recording?.();busy(false);render();say('Đã hủy.')}
 all('nav button').forEach(b=>b.onclick=()=>{
  stop();mode=b.dataset.mode;slot=0;current=0;refresh()
 })
 $('demo').onclick=()=>{if(items.length&&!sample&&!confirm('Thay bộ ảnh hiện tại bằng ảnh mẫu?'))return;items=samples();sample=true;current=slot=0;refresh()}
 $('clear').onclick=()=>{
  if(items.length&&!sample&&!confirm('Xóa bộ ảnh khỏi Studio? Tệp trên máy vẫn được giữ.'))return
  stop();items=[];sample=false;current=slot=0;$('caption').value='';refresh()
 }
 $('span').onchange=refresh;$('period').onchange=render
 $('date').onchange=()=>{
  const d=$('date').value
  if(items[current]&&d&&d<=today)items[current].date=d
  refresh()
 }
 $('date').max=today
 $('remove').onclick=()=>{items.splice(current,1);current=slot=0;refresh()}
 for(const id of ['tone','theme','badge','caption'])$(id).oninput=()=>{forget();paint()}
 $('pick').onclick=()=>$('files').click()
 function insert(p,single){
  if(sample){items=[];sample=false;slot=0}
  if(mode==='booth'&&single){
   current=Math.min(slot,items.length);items[current]=p;slot=current===3?0:current+1
  }else{current=items.length;items.push(p);slot=Math.min(items.length,3)}
 }
 async function load(sources,remote){
  if(!sources.length||working)return
  if(mode==='booth'&&sources.length>1&&items.length&&!sample){say('Chọn một ảnh để thay ô, hoặc xóa bộ ảnh trước khi thêm bộ mới.');return}
  const job=++epoch,single=sources.length===1
  let added=0
  busy(true);$('progress').value=0
  try{
   for(const src of sources.slice(0,mode==='booth'?4:60)){
    if(job!==epoch)return
    if(!sample&&items.length>=60&&!(single&&mode==='booth'))break
    say('Đang đọc ảnh '+(added+1)+'…')
    let bitmap
    try{
     let blob=src,ms=src.lastModified
     if(remote){
      const response=await fetch(src.src,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
      if(!response.ok)continue
      blob=await response.blob();ms=Number(src.date)<1e11?Number(src.date)*1000:src.date
     }
     if(!/^image\/(jpeg|png|webp)$/i.test(blob.type)||blob.size>20000000)continue
     bitmap=await createImageBitmap(blob)
     if(job!==epoch)return
     const d=new Date(ms)
     if(remote&&(!ms||isNaN(d)))continue
     insert({image:square(bitmap),date:!isNaN(d)&&d<=new Date()?day(d):today},single)
     added++
    }catch{}finally{bitmap?.close()}
    if(job!==epoch)return
    $('progress').value=added/sources.length
   }
  }finally{
   if(job===epoch){
    busy(false);refresh()
    say('Đã thêm '+added+'/'+sources.length+' ảnh.'+(added<sources.length?' Hỗ trợ JPG, PNG, WebP tối đa 20 MB/ảnh, 60 ảnh/bộ. Một số ảnh có thể không truy cập được.':''))
   }
  }
 }
 $('files').onchange=()=>{const files=Array.from($('files').files);$('files').value='';load(files,false)}
 $('feed').hidden=!feed.length
 $('feed').onclick=()=>load(feed,true)
 $('start').onclick=async()=>{
  if(working||stream)return
  const job=++epoch
  try{
   const live=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false})
   if(job!==epoch||mode!=='booth'||document.hidden){live.getTracks().forEach(t=>t.stop());return}
   stream=live;video.srcObject=live;$('cam').hidden=false;$('start').hidden=true
   await video.play()
  }catch{stop();say('Không mở được camera. Hãy kiểm tra quyền hoặc chọn ảnh từ máy.')}
 }
 $('stop').onclick=stop
 $('snap').onclick=()=>{
  if(!stream||!video.videoWidth)return say('Đợi camera sẵn sàng.')
  const image=square(video),x=image.getContext('2d')
  x.translate(720,0);x.scale(-1,1);x.drawImage(image,0,0)
  insert({image,date:today},true);refresh();say('Đã chụp ô '+(current+1)+'.')
 }
 function download(blob,name){
  forget();url=URL.createObjectURL(blob)
  const a=$('download');a.href=url;a.download=name;a.hidden=false;a.textContent='Lưu '+name;a.click()
 }
 function film(c,list,job){
  return new Promise((resolve,reject)=>{
   const parts=[],live=c.captureStream(15)
   let timer,rec,i=0
   const release=()=>{clearTimeout(timer);live.getTracks().forEach(t=>t.stop());if(job===epoch)recording=null}
   try{
    rec=new MediaRecorder(live,{mimeType:mime,videoBitsPerSecond:3500000})
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    rec.onerror=()=>{release();reject(Error('Không ghi được video'))}
    rec.onstop=()=>{
     release()
     if(!parts.length||job!==epoch)return reject(Error('Video trống'))
     resolve(new Blob(parts,{type:mime}))
    }
    recording=()=>{clearTimeout(timer);recording=null;if(rec.state!=='inactive')rec.stop()}
    function tick(){
     if(i===list.length||job!==epoch){recording?.();return}
     const p=list[i++]
     draw(c,[p],{...options(fmt(p.date),'SONA · '+i+' / '+list.length),booth:false})
     $('progress').value=i/list.length
     timer=setTimeout(tick,2000)
    }
    rec.start();tick()
   }catch(e){release();reject(e)}
  })
 }
 async function save(type){
  if(working)return
  stop();forget()
  const job=++epoch,list=subset(),c=make()
  c.width=c.height=1080
  busy(true);$('progress').value=0;say('Đang xuất… Hãy giữ màn hình này mở.')
  try{
   let result,ext
   if(type==='jpg'){result=await jpeg(cover);ext='jpg'}
   else if(type==='zip'){
    const files=[]
    for(const [i,p] of list.entries()){
     draw(c,[p],{...options(fmt(p.date),'♥  SONA'),booth:false})
     files.push([p.date+'-'+pad(i+1)+'.jpg',new Uint8Array(await (await jpeg(c)).arrayBuffer())])
     if(job!==epoch)return
     $('progress').value=(i+1)/list.length
    }
    result=zip(files);ext='zip'
   }else{
    result=await film(c,list.slice(0,30),job);ext=mime.includes('mp4')?'mp4':'webm'
   }
   if(job===epoch){download(result,'Sona-'+today+'.'+ext);say('Đã tạo tệp. Nếu tải xuống chưa bắt đầu, nhấn lưu bên dưới.')}
  }catch{if(job===epoch)say('Xuất chưa thành công. Hãy thử ít ảnh hơn hoặc chọn định dạng khác.')}
  finally{if(job===epoch)busy(false)}
 }
 for(const id of ['jpg','zip','movie'])$(id).onclick=()=>save(id)
 refresh()
}
if(typeof document!=='undefined'&&document.querySelector('script[src="memories.js"]'))openLab([],true)
