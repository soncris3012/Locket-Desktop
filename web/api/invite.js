export function recipient(html){
 const ids=new Set()
 for(const [tag] of html.matchAll(/<meta\s[^>]{1,4096}>/gi)){
  if(!/\sproperty=["']og:image["']/i.test(tag))continue
  const id=tag.match(/\scontent=["']https:\/\/firebasestorage\.googleapis\.com(?::443)?\/v0\/b\/locket-img\/o\/users%2F([a-zA-Z0-9_-]{1,128})%2Fpublic%2Finvite_link_previews%2F[^"'<>]+["']/i)?.[1]
  if(id)ids.add(id)
 }
 return ids.size===1?[...ids][0]:null
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return res.status(400).json({})
 const code=req.body?.code
 if(typeof code!=='string'||!/^[a-zA-Z0-9_-]{5,100}$/.test(code))return res.status(400).json({})
 try{
  const url='https://locket.camera/links/'+code
  const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6500),headers:{'User-Agent':'Sona/1.0 (link preview)',Accept:'text/html'}})
  if(r.status>=300&&r.status<400){
   const target=new URL(r.headers.get('location'),url)
   if(target.origin!=='https://locket.camera'||!target.pathname.startsWith('/invites/'))throw Error()
   const image=target.searchParams.get('social_img')||''
   if(/[<>"']/.test(image))throw Error()
   const uid=recipient('<meta property="og:image" content="'+image+'">')
   if(!uid||!target.pathname.startsWith('/invites/'+uid))throw Error()
   return res.json({uid})
  }
  if(!r.ok)throw Error()
  const uid=recipient(await r.text())
  return uid?res.json({uid}):res.status(404).json({})
 }catch{return res.status(502).json({})}
}
