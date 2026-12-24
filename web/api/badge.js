import {releases} from '../lib/downloads.js'
export default async function handler(req,res){
 const mac=req.query.os==='mac',android=req.query.os==='android'
 const g=await releases().catch(()=>null)
 const value=g?(android?g.android:mac?g.mac:g.win):'…'
 res.setHeader('Content-Type','image/svg+xml')
 res.setHeader('Cache-Control','public, max-age=300')
 res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="147" height="23"><rect width="147" height="23" rx="5" fill="#422c54"/><g fill="white" font-family="Verdana,sans-serif" font-size="12"><text x="9" y="16">↓ ${android?'Android':mac?'macOS':'Windows'}</text><text x="136" y="16" text-anchor="end" fill="#ffdb68">${value}</text></g></svg>`)
}
