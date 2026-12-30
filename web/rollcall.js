// Streak (Chuỗi lửa) & Rollcall (Weekly Photo Dump) helpers for Sona Web

function dayKey(ms){
 const d = new Date(ms)
 return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function normMs(raw){
 const n = Number(raw)
 if(!Number.isFinite(n) || n <= 0) return 0
 return n < 1e11 ? n * 1000 : n
}

export function computeStreak(moments, authorId, now = new Date()){
 const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
 const daySet = new Set()
 const dayTimes = []
 for(const m of moments){
  if(m.user !== authorId) continue
  const ms = normMs(m.date)
  if(!ms) continue
  const d = new Date(ms)
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const k = dayKey(start.getTime())
  if(!daySet.has(k)){ daySet.add(k); dayTimes.push(start.getTime()) }
 }
 const postedToday = daySet.has(dayKey(today.getTime()))
 const yesterday = new Date(today.getTime() - 86400000)
 let current = 0
 let cursor = postedToday ? today : (daySet.has(dayKey(yesterday.getTime())) ? yesterday : null)
 while(cursor && daySet.has(dayKey(cursor.getTime()))){
  current++
  cursor = new Date(cursor.getTime() - 86400000)
 }
 const atRisk = !postedToday && current > 0
 dayTimes.sort((a,b)=>a-b)
 let best = 0, run = 0, prev = null
 for(const t of dayTimes){
  if(prev !== null && Math.round((t - prev) / 86400000) === 1) run++
  else run = 1
  if(run > best) best = run
  prev = t
 }
 // Current week T2..CN
 const wd = today.getDay() // 0=Sun..6=Sat
 const monday = new Date(today.getTime() - ((wd + 6) % 7) * 86400000)
 const weekDays = Array.from({length:7}, (_,i)=> daySet.has(dayKey(monday.getTime() + i * 86400000)))
 return {current, best, postedToday, atRisk, weekDays, totalDays: daySet.size}
}

export function parseRollcallResponse(res, mediaFn){
 const root = res?.result || res || {}
 const data = root.data || root
 const list = data.posts || data.rollcall_posts || data.rollcalls || data.items || (Array.isArray(data) ? data : [])
 if(!Array.isArray(list)) return []
 const out = []
 for(const obj of list){
  const id = obj.uid || obj.id || obj.post_uid || obj.rollcall_uid || crypto.randomUUID()
  const author = obj.user_uid || obj.author_uid || (typeof obj.user === 'string' ? obj.user : obj.user?.uid) || ''
  const caption = obj.caption || obj.title || ''
  const date = normMs(obj.created_at || obj.date || obj.timestamp)
  const rawItems = obj.items || obj.photos || obj.moments || obj.assets || []
  const photos = []
  for(const it of rawItems){
   const src = mediaFn(it.thumbnail_url || it.thumbnailUrl || it.image_url || it.imageUrl || it.url)
   if(src) photos.push({src, date: normMs(it.date || date), caption: it.caption || ''})
  }
  if(!photos.length){
   const single = mediaFn(obj.thumbnail_url || obj.thumbnailUrl || obj.image_url || obj.url)
   if(single) photos.push({src: single, date, caption})
  }
  if(photos.length) out.push({id, author, date: date || photos[0].date, caption, photos, isLiveAPI: true})
 }
 return out
}

export function buildWeeklyDumps(moments, now = Date.now()){
 const cutoff = now - 7 * 86400000
 const map = new Map()
 for(const m of moments){
  const ms = normMs(m.date)
  if(!m.user || !m.src || ms < cutoff) continue
  if(!map.has(m.user)) map.set(m.user, [])
  map.get(m.user).push({src: m.src, date: ms, caption: m.caption || ''})
 }
 return Array.from(map.entries()).map(([author, photos])=>{
  photos.sort((a,b)=>b.date - a.date)
  return {
   id: 'week-' + author,
   author,
   date: photos[0]?.date || 0,
   caption: `${photos.length} khoảnh khắc tuần này`,
   photos: photos.slice(0, 12),
   isLiveAPI: false
  }
 }).sort((a,b)=>b.date - a.date)
}
