const imageStorage='https://firebasestorage.googleapis.com/v0/b/locket-img/o'
const options={method:'POST',credentials:'omit',cache:'no-store',redirect:'error'}
export async function upload(blob,{localId,idToken}){
 const movie=blob.type==='video/mp4'
 if(!movie&&(blob.type!=='image/webp'||!blob.size))throw Error('Ảnh WebP trống hoặc sai định dạng.')
 if(movie&&(!blob.size||blob.size>10000000))throw Error('Video MP4 tối đa 10 MB.')
 const mime=movie?'video/mp4':'image/webp'
 const storage=movie?'https://firebasestorage.googleapis.com/v0/b/locket-video/o':imageStorage
 const name='users/'+localId+'/moments/'+(movie?'videos/':'thumbnails/')+crypto.randomUUID().replaceAll('-','').slice(0,20)+(movie?'.mp4':'.webp')
 const boundary=crypto.randomUUID()
 const start='--'+boundary+'\r\nContent-Type: '
 const body=new Blob([start+'application/json; charset=utf-8\r\n\r\n',JSON.stringify({name,contentType:mime}),'\r\n'+start+mime+'\r\n\r\n',blob,'\r\n--'+boundary+'--'])
 const path=encodeURIComponent(name)
 const r=await fetch(storage+'?name='+path,{...options,signal:AbortSignal.timeout(45000),body,headers:{
  Authorization:'Firebase '+idToken,'Content-Type':'multipart/related; boundary='+boundary,'X-Goog-Upload-Protocol':'multipart'
 }})
 if(!r.ok)throw Error('Firebase từ chối tải tệp ('+r.status+').')
 const info=await r.json(),key=info.downloadTokens?.split(',')[0]
 if(info.name!==name||!key||(!movie&&!info.md5Hash))throw Error('Firebase chưa xác nhận tệp.')
 if(movie)return {video_url:storage+'/'+path+'?alt=media&token='+encodeURIComponent(key),is_video:true}
 const md5=Array.from(atob(info.md5Hash),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')
 if(md5.length!==32)throw Error('Mã kiểm tra ảnh không hợp lệ.')
 return {thumbnail_url:storage+'/'+path+'?alt=media&token='+encodeURIComponent(key),md5}
}
export async function publish(image,text,token,opts={}){
 const {recipients=[],textColor='#FFFFFFE6',bgColors=[]}=opts
 const overlays=text?[{overlay_id:'caption:standard',overlay_type:'caption',alt_text:text,data:{type:'standard',text,text_color:textColor,max_lines:4,background:{material_blur:'regular',colors:bgColors}}}]:[]
 const r=await fetch('https://api.locketcamera.com/postMomentV2',{...options,signal:AbortSignal.timeout(30000),
 headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({data:{...image,analytics:{},recipients,overlays}})})
 if(!r.ok)return false
 const reply=await r.json(),root=reply?.result??reply
 const parts=[reply,root,root?.data].filter(Boolean)
 return !parts.some(p=>p.error||p.success===false||Number(p.status)>=400)&&parts.some(p=>p.success===true||p.status===200||p.status==='success'||p.moment_uid)
}
export function matches(items,image,uid){
 const filename=url=>decodeURIComponent(new URL(url).pathname).split('/').pop()
 return items.some(d=>{
  if(!d||typeof d!=='object')return false
  const m=d.moment||d
  const owner=m.user?.uid??m.user??d.user?.uid??d.user
  if(owner&&owner!==uid)return false
  try{
   if(image.video_url&&(owner!==uid||filename(m.video_url||m.videoUrl)!==filename(image.video_url)))return false
   return filename(m.thumbnail_url||m.thumbnailUrl)===filename(image.thumbnail_url)}catch{return false}
 })
}
