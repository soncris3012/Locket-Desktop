const url='https://api.github.com/repos/soncris3012/Locket-Desktop/releases'
let cache,expires=0
export async function releases(){
 if(cache && Date.now()<expires)return cache
 const versions=[]
 for(let page=1;;page++){
  const res=await fetch(url+'?per_page=100&page='+page,{headers:{'User-Agent':'Sona-dashboard'},signal:AbortSignal.timeout(5500)})
  if(!res.ok)throw Error('GitHub')
  const data=await res.json()
  for(const r of data){
   if(r.draft)continue
   const count=name=>r.assets.find(a=>a.name===name)?.download_count??0
   versions.push({version:r.tag_name,mac:count('Sona.dmg'),win:count('Sona.exe'),android:count('Sona.apk')})
  }
  if(data.length<100)break
 }
 const mac=versions.reduce((n,v)=>n+v.mac,0),win=versions.reduce((n,v)=>n+v.win,0)
 expires=Date.now()+300000
 return cache={versions,mac,win,android:versions.reduce((n,v)=>n+v.android,0),at:Date.now()}
}
export async function downloads({list,put}){
 const stats=await releases()
 const date=new Date(stats.at+7*3600000).toISOString().slice(0,10)
 const prefix='downloads-v1/'
 const history=[]
 let cursor
 do{
  const page=await list({prefix,cursor,limit:1000})
  for(const b of page.blobs){
   const [day,n]=b.pathname.slice(prefix.length).split('_')
   history.push({day,total:Number(n)})
  }
  cursor=page.cursor
 }while(cursor)
 if(!history.some(h=>h.day===date)){
  const total=stats.mac+stats.win+stats.android
  await put(prefix+date+'_'+total,'1',{access:'private',addRandomSuffix:false,allowOverwrite:true})
  history.push({day:date,total})
 }
 return {...stats,history:history.sort((a,b)=>a.day.localeCompare(b.day)).slice(-14)}
}
