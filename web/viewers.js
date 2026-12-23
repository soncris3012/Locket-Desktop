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
  const raw=item.viewed_at??item.date??item.created_at
  const n=Number(raw?._seconds??raw?.seconds??raw)||0
  const t=n<1e11?n*1000:n
  result.set(id,Math.max(t,result.get(id)||0))
 }
 if(list.length&&!result.size)throw Error('Không đọc được danh sách người xem.')
 return [...result].sort((a,b)=>b[1]-a[1])
}
