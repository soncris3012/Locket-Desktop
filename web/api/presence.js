import {downloads} from '../lib/downloads.js'
import {list,put,del} from '@vercel/blob'
import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from 'node:crypto'
const hash=s=>createHash('sha256').update(s).digest()
const key=()=>hash('presence:'+process.env.CRON_SECRET)
function seal(row){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv)
 return Buffer.concat([iv,cipher.update(JSON.stringify(row)),cipher.final(),cipher.getAuthTag()]).toString('base64url')
}
function read(ticket){
 try{
  const b=Buffer.from(ticket,'base64url'),d=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12))
  d.setAuthTag(b.subarray(-16))
  return JSON.parse(Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString())
 }catch{return null}
}
function describe(h){
 const ua=h['user-agent']||''
 const device=/iPad/.test(ua)?'iPad':/iPhone/.test(ua)?'iPhone':/Android/.test(ua)?'Android':/Macintosh/.test(ua)?'Mac':/Windows/.test(ua)?'PC':'Thiết bị khác'
 const os=ua.match(/(?:Windows NT|Android|Mac OS X|CPU (?:iPhone )?OS) [\d._]+/)?.[0]?.replaceAll('_','.').replace(/CPU (iPhone )?OS/,'iOS')||(/Linux/.test(ua)?'Linux':'—')
 const browser=['Edg','OPR','Firefox','FxiOS','CriOS','Chrome','Safari'].find(b=>ua.includes(b+'/'))||'Khác'
 let city=''
 try{city=decodeURIComponent(h['x-vercel-ip-city']||'').slice(0,60)}catch{}
 const location=[city,h['x-vercel-ip-country']?.slice(0,2)].filter(Boolean).join(', ')||'Chưa rõ'
 return {device,os,browser:({Edg:'Edge',OPR:'Opera',FxiOS:'Firefox',CriOS:'Chrome'})[browser]||browser,location}
}
const prefix='visit/'
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const h=req.headers,now=Date.now(),deny=()=>res.status(403).json({error:'denied'})
 if(!process.env.CRON_SECRET||!process.env.SONA_ADMIN_HASH)return res.status(503).end()
 const cron=req.method==='GET'&&h.authorization==='Bearer '+process.env.CRON_SECRET
 try{
  if(!cron){
   if(req.method!=='POST'||h.origin!=='https://sona-moments.vercel.app'||h['x-sona']!=='1')return deny()
   if(req.query.action==='visit'){
    if(req.body?.consent!==true)return deny()
    let ticket=h.cookie?.match(/(?:^|; )__Host-sonaVisit=([\w-]+)/)?.[1]
    const old=read(ticket)
    if(!old||now-old.start>=86400000){
     ticket=seal({...describe(h),start:now,id:randomBytes(4).toString('hex')})
    }
    await put(prefix+ticket,'1',{access:'private',addRandomSuffix:false,allowOverwrite:true})
    res.setHeader('Set-Cookie','__Host-sonaVisit='+ticket+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400')
    return res.status(204).end()
   }
   if(req.query.action==='forget'){
    const ticket=h.cookie?.match(/(?:^|; )__Host-sonaVisit=([\w-]+)/)?.[1]
    if(read(ticket))await del(prefix+ticket)
    res.setHeader('Set-Cookie','__Host-sonaVisit=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
    return res.status(204).end()
   }
   if(req.query.action!=='list'||!timingSafeEqual(hash((h.authorization||'').replace(/^Bearer /,'')),Buffer.from(process.env.SONA_ADMIN_HASH,'hex')))return deny()
  }
  const rows=[],cutoff=now-7*86400000
  let cursor
  do{
   const page=await list({prefix,cursor,limit:500})
   const expired=[]
   for(const blob of page.blobs){
    const last=+new Date(blob.uploadedAt)
    if(last<cutoff){if(cron)expired.push(blob.url);continue}
    if(!cron){
     const data=read(blob.pathname.slice(prefix.length))
     if(data)rows.push({...data,last})
    }
   }
   if(expired.length)await del(expired)
   cursor=page.cursor
  }while(cursor)
  const github=await downloads({list,put}).catch(()=>null)
  if(cron&&!github)return res.status(503).end()
  return res.json({now,github,rows:rows.sort((a,b)=>b.last-a.last)})
 }catch{return res.status(503).json({error:'unavailable'})}
}
