export function moment(d){
 const m=d.moment||d
 return {...m,user:m.user?.uid??m.user??d.user?.uid??d.user,
   canonical_uid:m.canonical_uid||d.canonical_uid||m.moment_uid||d.moment_uid||m.id||d.id}
}
export function ownID(m,me){
 return me&&m.user===me&&typeof m.canonical_uid==='string'&&!m.canonical_uid.includes('/')?m.canonical_uid:null
}
export function viewers(reply){
 const root=reply?.result??reply,data=root?.data??root
 const list=data?.moment_views??data?.viewers??data?.views
 const count=data?.views_count??data?.count
 if([reply,root,data].some(x=>x?.error||x?.success===false||Number(x?.status)>=400))throw Error('Locket chưa cấp quyền xem danh sách này.')
 if(!Array.isArray(list)||(!list.length&&Number(count)>0)){
  if(Number.isInteger(count)&&count>0)throw Error('Locket trả về '+count+' lượt xem nhưng chưa cung cấp danh sách.')
  throw Error('Locket chưa cung cấp danh sách người xem cho tài khoản này.')
 }
 const result=new Map()
 for(const item of list){
  const id=typeof item==='string'?item:item?.uid||item?.user_uid||item?.viewer_uid||item?.user?.uid||item?.user
  if(typeof id!=='string'||!id)continue
  const row=result.get(id)??{id,last:0,observed:0,count:null}
  row.last=Math.max(row.last,asTime(item.last_viewed_at??item.lastViewedAt))
  row.observed=Math.max(row.observed,asTime(item.viewed_at??item.viewedAt))
  const total=item.view_count??item.views_count??item.viewCount
  const n=Number(total?.value??total)
  if(Number.isSafeInteger(n)&&n>0)row.count=Math.max(row.count||0,n)
  result.set(id,row)
 }
 if(list.length&&!result.size)throw Error('Không đọc được danh sách người xem.')
 return [...result.values()].sort((a,b)=>(b.last||b.observed)-(a.last||a.observed))
}
function asTime(raw){
 const value=raw?._seconds??raw?.seconds??raw
 const n=Number(value)
 const t=Number.isFinite(n)?(n<1e11?n*1000:n):typeof value==='string'?Date.parse(value):0
 return t>0&&Number.isFinite(new Date(t).getTime())?t:0
}
