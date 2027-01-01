export function moment(d){
 const m=d.moment||d
 return {...m,reactions:m.reactions??d.reactions,moment_reactions:m.moment_reactions??d.moment_reactions,user:m.user?.uid??m.user??d.user?.uid??d.user,
   canonical_uid:m.canonical_uid||d.canonical_uid||m.moment_uid||d.moment_uid||m.id||d.id}
}
export function ownID(m,me){
 return me&&m.user===me&&typeof m.canonical_uid==='string'&&!m.canonical_uid.includes('/')?m.canonical_uid:null
}
export function viewers(reply,momentId){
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
  const id=typeof item==='string'?item:item?.viewer_uid||item?.user_uid||item?.user?.uid||item?.user||item?.uid
  if(typeof id!=='string'||!id)continue
  if(momentId&&item?.moment_uid&&item.moment_uid!==momentId)continue
  const row=result.get(id)??{id,last:0,observed:0,count:null}
  row.last=Math.max(row.last,asTime(item.last_viewed_at??item.lastViewedAt))
  row.observed=Math.max(row.observed,asTime(item.viewed_at??item.viewedAt))
  const total=item.view_count??item.views_count??item.viewCount
  const raw=total?.value??total
  const n=typeof raw==='number'||typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):NaN
  if(Number.isSafeInteger(n)&&n>0)row.count=Math.max(row.count||0,n)
  result.set(id,row)
 }
 if(list.length&&!result.size)throw Error('Không đọc được danh sách người xem.')
 // An older server summary cannot describe the last view after a newer observation.
 for(const row of result.values())if(row.observed>row.last)row.last=0
 return [...result.values()].sort((a,b)=>(b.last||b.observed)-(a.last||a.observed))
}
function asTime(raw){
 const value=raw?._seconds??raw?.seconds??raw
 if(typeof value!=='string'&&typeof value!=='number')return 0
 const n=Number(value)
 const nanos=raw?._nanoseconds??raw?.nanoseconds
 const extra=Number.isInteger(nanos)&&nanos>=0&&nanos<1e9?Math.floor(nanos/1e6):0
 const t=Number.isFinite(n)?(n<1e11?n*1000+extra:n):Date.parse(value)
 return t>0&&Number.isFinite(new Date(t).getTime())?t:0
}

export function activity(m,reply){
 const root=reply?.result??reply,data=root?.data??root
 const rows=new Map((reply?viewers(reply,m.canonical_uid):[]).map(v=>[v.id,{...v,viewed:true,emoji:[]}]))
 function add(r,fallback){
  if(Array.isArray(r)){for(const v of r)add(v,fallback);return}
  if(!r||r.moment_uid&&r.moment_uid!==m.canonical_uid)return
  const actor=r.user_uid??r.sender_uid??r.user??r.sender??r.uid??fallback
  const id=actor?.uid??actor,emoji=typeof r==='string'?r:r.emoji??r.reaction
  if(typeof id!=='string'||!id||fallback&&id!==fallback||typeof emoji!=='string'||emoji.length>32||
     !/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})[\p{Emoji_Component}\p{Extended_Pictographic}]*$/u.test(emoji))return
  const row=rows.get(id)??{id,viewed:false,emoji:[]}
  if(!row.emoji.includes(emoji))row.emoji.push(emoji)
  rows.set(id,row)
 }
 for(const src of [m,data]){
  if(!src)continue
  for(const group of [src.reactions,src.moment_reactions]){
   if(group&&typeof group==='object'&&!Array.isArray(group)&&!group.emoji){
    for(const [uid,value] of Object.entries(group))add(value,uid)
   }else add(group)
  }
  const list=src.moment_views??src.views??src.viewers
  if(Array.isArray(list))for(const v of list){
   if(v?.moment_uid&&v.moment_uid!==m.canonical_uid)continue
   const uid=v?.viewer_uid||v?.user_uid||v?.user?.uid||v?.user||v?.uid
   if(uid)add(v.reaction??v.reactions??v.emoji,uid)
  }
 }
 return [...rows.values()].sort((a,b)=>Number(!!b.emoji.length)-Number(!!a.emoji.length))
}
