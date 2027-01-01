import assert from 'node:assert/strict'
import {decode,media} from './web/data.js'
const item=decode({name:'users/uid/conversations/test',fields:{members:{arrayValue:{values:[{stringValue:'a'},{stringValue:'b'}]}},latest_message:{mapValue:{fields:{body:{stringValue:'Xin chào'},created_at:{timestampValue:'2026-12-23T04:15:11.000Z'}}}}}})
assert.equal(item.id,'test')
assert.deepEqual(item.members,['a','b'])
assert.equal(item.latest_message.body,'Xin chào')
assert.equal(item.latest_message.created_at,Date.parse('2026-12-23T04:15:11.000Z'))
assert.equal(media('https://cdn.locketcamera.com/a'),'https://cdn.locketcamera.com/a')
assert.equal(media('https://invalid.example/a'),undefined)
console.log('PASS web thread, fields, media')
import init from './web/codec/webp_enc.js'
import {defaultOptions} from './web/codec/meta.js'
import {readFileSync} from 'node:fs'
import {matches,publish,upload} from './web/publish.js'
const codec=await init({wasmBinary:readFileSync(new URL('./web/codec/webp_enc.wasm',import.meta.url))})
const bytes=codec.encode(new Uint8ClampedArray(16*16*4),16,16,defaultOptions)
assert.equal(Buffer.from(bytes).toString('ascii',8,12),'WEBP')
const blob=new Blob([bytes],{type:'image/webp'})
const session={localId:'test',idToken:'example'}
globalThis.fetch=async(url,opts)=>{
 const name=new URL(url).searchParams.get('name')
 assert.match(name,/^users\/test\/moments\/thumbnails\/\w{20}\.webp$/)
 assert.equal(opts.headers.Authorization,'Firebase example')
 assert.ok(Buffer.from(await opts.body.arrayBuffer()).includes(Buffer.from(bytes)))
 return Response.json({name,md5Hash:Buffer.alloc(16).toString('base64'),downloadTokens:'demo'})
}
const image=await upload(blob,session)
assert.ok(matches([{moment:{thumbnail_url:image.thumbnail_url,user:'test'}}],image,'test'))
assert.ok(!matches([{thumbnail_url:image.thumbnail_url,user:'other'}],image,'test'))
globalThis.fetch=async(url,opts)=>{
 const {data}=JSON.parse(opts.body)
 assert.equal(data.overlays[0].data.text,'Ảnh thử')
 assert.deepEqual(data.recipients,[])
 assert.equal(opts.headers.Authorization,'Bearer example')
 return Response.json({result:{status:200}})
}
assert.ok(await publish(image,'Ảnh thử','example'))
globalThis.fetch=async()=>new Response('',{status:403})
assert.equal(await publish(image,'','example'),false)
await assert.rejects(upload(blob,session),/403/)
console.log('PASS WebP, mock upload, post, history and 403')
import {payload,accepted} from './web/chat.js'
assert.throws(()=>payload(['b','c'],'a','hey','token'))
assert.throws(()=>payload(['a'],'a','hey','token'))
assert.throws(()=>payload(['b'],'a','  ','token'))
assert.equal(payload(['b'],'a',' Chào 💛 ','token').data.msg,'Chào 💛')
assert.equal(accepted({result:{data:{conversation_uid:'t'}}},'t'),true)
assert.equal(accepted({result:{data:{conversation_uid:'u'}}},'t'),false)
assert.equal(accepted({error:'fail'},'t'),false)
console.log('PASS chat recipients, text and response checks')
import {moment,ownID,viewers} from './web/viewers.js'
const mine=moment({id:'entry',moment:{canonical_uid:'photo',user:{uid:'me'}}})
assert.equal(ownID(mine,'me'),'photo')
assert.equal(ownID(mine,'other'),null)
assert.deepEqual(viewers({result:{data:{moment_views:['a',{viewer_uid:'a',viewed_at:{_seconds:3}},{user:{uid:'b'}}]}}}),[{id:'a',observed:3000,last:0,count:null},{id:'b',observed:0,last:0,count:null}])
assert.deepEqual(viewers({views:[]}),[])
assert.throws(()=>viewers({views_count:3,views:[]}))
assert.throws(()=>viewers({error:'denied'}))
console.log('PASS own photos, viewer list, duplicates and missing permissions')
const [person]=viewers({views_count:99,views:[{uid:'x',view_count:4,last_viewed_at:'2026-12-23T09:00:00Z'},{uid:'x',view_count:4,last_viewed_at:{seconds:100}}]})
assert.equal(person.count,4)
assert.equal(person.last,Date.parse('2026-12-23T09:00:00Z'))
assert.deepEqual(viewers({count:7,views:[{uid:'x',created_at:123},'x']}),[{id:'x',last:0,observed:0,count:null}])
console.log('PASS per-viewer totals, timestamps and duplicate records')
import {activity} from './web/viewers.js'
const acts=activity(moment({moment:{canonical_uid:'x'},reactions:[
 {user:'a',emoji:'🔥',moment_uid:'other'},{user_uid:'b',emoji:'😍'},{sender_uid:'c',emoji:'💛'}
]}),{result:{data:{moment_views:['a',{viewer_uid:'b',reaction:'😍'},'b']}}})
assert.deepEqual(acts.map(v=>[v.id,v.viewed,v.emoji]),[['b',true,['😍']],['c',false,['💛']],['a',true,[]]])
assert.throws(()=>activity({},{error:'denied'}))
assert.deepEqual(activity({reactions:{a:['🔥','💛']}},null)[0].emoji,['🔥','💛'])
console.log('PASS activity by uid and moment')
const clip=new Blob(['clip'],{type:'video/mp4'})
globalThis.fetch=async(url,opts)=>{
 assert.equal(new URL(url).pathname,'/v0/b/locket-video/o')
 const name=new URL(url).searchParams.get('name')
 assert.match(name,/^users\/test\/moments\/videos\/\w{20}\.mp4$/)
 assert.match(await opts.body.text(),/video\/mp4/)
 return Response.json({name,downloadTokens:'demo'})
}
const movie=await upload(clip,session)
const combined={...image,...movie}
assert.equal(matches([{...image,user:'test'}],combined,'test'),false)
assert.equal(matches([{...combined,user:'test'}],combined,'test'),true)
globalThis.fetch=async(url,opts)=>{
 const {data}=JSON.parse(opts.body)
 assert.equal(data.video_url,movie.video_url)
 assert.equal(data.thumbnail_url,image.thumbnail_url)
 assert.equal(data.is_video,true)
 return Response.json({result:{status:200}})
}
assert.ok(await publish(combined,'Test',session.idToken))
globalThis.fetch=async()=>new Response('',{status:403})
await assert.rejects(upload(clip,session),/403/)
console.log('PASS MP4, cover, history confirmation and 403')

// Reject empty or malformed chat acknowledgements without losing the draft
assert.equal(accepted({},undefined),false)
assert.equal(accepted({result:{data:{}}},undefined),false)
assert.equal(accepted({msg_id:{}},'t'),false)
assert.equal(accepted({result:{data:{msg_id:'m'}}},'t'),true)
assert.equal(accepted({msg_id:'m',conversation_uid:'wrong'},'t'),false)
assert.equal(accepted({result:{success:false,data:{msg_id:'m'}}},'t'),false)

// Preserve zero-valued Firestore integers and handle invalid timestamps
const values=decode({name:'docs/a',fields:{zero:{integerValue:0},empty:{stringValue:''},off:{booleanValue:false},bad:{timestampValue:'invalid'}}})
assert.deepEqual(values,{id:'a',zero:0,empty:'',off:false,bad:null})

// Keep viewer rows and reactions scoped to the selected moment
const scoped=activity({canonical_uid:'here'},{views:[
  {user_uid:'b',moment_uid:'other',reaction:'💛'},
  {user_uid:'a',moment_uid:'here',reaction:'🔥'}
]})
assert.deepEqual(scoped.map(r=>[r.id,r.emoji]),[['a',['🔥']]])
assert.throws(()=>activity({canonical_uid:'here'},{views:[{user_uid:'x',moment_uid:'other'}]}))

// Do not turn malformed viewer timestamps or boolean counts into activity
for(const invalid of [true,[],{},[1]]){
  const [row]=viewers({views:[{uid:'a',last_viewed_at:invalid,view_count:invalid}]})
  assert.equal(row.last,0)
  assert.equal(row.count,null)
}
assert.equal(viewers({views:[{uid:'a',view_count:{value:'7'}}]})[0].count,7)

// Match history confirmation against nested and outer authors, skipping corrupt records
assert.equal(matches([{user:'other',moment:{...image}}],image,'test'),false)
assert.equal(matches([null,{user:{uid:'test'},moment:{...combined}}],combined,'test'),true)
assert.equal(matches([{user:'test',moment:{...combined,user:'other'}}],combined,'test'),false)

// Retain millisecond ordering when viewers share a timestamp second
const sameSecond=viewers({views:[
  {uid:'earlier',last_viewed_at:{seconds:123,nanoseconds:1000000}},
  {uid:'later',last_viewed_at:{_seconds:123,_nanoseconds:999999999}}
]})
assert.deepEqual(sameSecond.map(v=>v.last),[123999,123001])
assert.equal(sameSecond[0].id,'later')

// Use a newer observed view instead of an older last-view marker
const updatedViews=viewers({views:[
  {uid:'older',lastViewedAt:200},
  {uid:'recent',lastViewedAt:100},
  {uid:'recent',viewedAt:300}
]})
assert.deepEqual(updatedViews[0],{id:'recent',last:0,observed:300000,count:null})

// Stop empty or mislabeled covers before starting an upload
let attempts=0
globalThis.fetch=async()=>{attempts++;throw Error("unexpected request")}
await assert.rejects(upload(new Blob([],{type:'image/webp'}),session),/WebP/)
await assert.rejects(upload(new Blob(['x'],{type:'image/jpeg'}),session),/WebP/)
await assert.rejects(upload(new Blob([],{type:'video/mp4'}),session),/MP4/)
assert.equal(attempts,0)
