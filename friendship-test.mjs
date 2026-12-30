import assert from 'node:assert/strict'
import {inviteLink,members,change} from './web/friends.js'
import {decode} from './web/data.js'
for (const raw of ['@sona_test','sona_test','https://locket.cam/sona_test/','locket.cam/sona_test'])assert.equal(inviteLink(raw),'https://locket.cam/sona_test')
for(const raw of ['https://locket.cam.example.org/test','https://locket.cam/@x','https://locket.cam/../p','javascript:alert(1)','http://locket.cam/name','',null])assert.equal(inviteLink(raw),'')
const fixture=()=>({
 async wait(){},user:'me',sent:[],incoming_friend_requests:['one','two','two'],outgoing_friend_requests:['three'],friends:['four'],
 current(){return this.user},
 async read(path,cursor){
  assert.match(path,/^users\/me\/(incoming_friend_requests|outgoing_friend_requests|friends)$/)
  const ids=this[path.split('/').pop()],i=Number(cursor||0)
  return {items:ids.slice(i,i+1).map(id=>decode({name:path+'/'+id,fields:{}})),next:i+1<ids.length?String(i+1):null}
 },
 async send(method,data){
  const uid=data.user_uid;this.sent.push([method,data])
  const key=method==='removeFriend'?'friends':(data.direction||'incoming')+'_friend_requests'
  this[key]=this[key].filter(id=>id!==uid)
  if(method==='acceptFriendRequest')this.friends.push(uid)
  return {result:{data:{user_uid:uid}}}
 }
})
const api=fixture()
assert.deepEqual([...await members(api,'me','incoming')],['one','two'])
await change(api,'me','incoming','two','accept')
await change(api,'me','outgoing','three','delete')
await change(api,'me','incoming','one','delete')
await change(api,'me','friends','four','remove')
assert.deepEqual(api.friends,['two'])
assert.deepEqual(api.sent,[['acceptFriendRequest',{user_uid:'two'}],['deleteFriendRequest',{user_uid:'three',direction:'outgoing'}],['deleteFriendRequest',{user_uid:'one',direction:'incoming'}],['removeFriend',{user_uid:'four'}]])
for(const args of [['incoming','two','accept'],['friends','two','delete'],['outgoing','three','accept'],['incoming','me','delete']])await assert.rejects(change(api,'me',...args))
assert.equal(api.sent.length,4)
for(const send of [async()=>({result:{error:'denied'}}),async()=>({result:{success:true}}),async()=>{throw Error('403')},async function(){this.incoming_friend_requests=[];return {result:{}}}]){
 const a=fixture();a.send=send
 await assert.rejects(change(a,'me','incoming','one','accept'))
}
await assert.rejects(members({...fixture(),read:async()=>({items:[],next:'loop'})},'me','incoming'))
await assert.rejects(members(fixture(),'others','friends'))
console.log('PASS invite URLs, paginated Firestore fixtures, accept, decline, cancel, unfriend, stale requests, denial and missing confirmation')
import {recipient} from './web/api/invite.js'
assert.equal(inviteLink('locket.camera/links/Example_ID?ref=a'),'https://locket.camera/links/Example_ID')
for(const raw of ['https://locket.camera.bad/links/Example','locket.camera/links/../Example','locket.camera/links/Example/foo'])assert.equal(inviteLink(raw),'')
const tag='<meta property="og:image" content="https://firebasestorage.googleapis.com:443/v0/b/locket-img/o/users%2Fabc123%2Fpublic%2Finvite_link_previews%2Fphoto.webp"/>'
assert.equal(recipient(tag),'abc123')
assert.equal(recipient(tag+tag.replace('abc123','def456')),null)
assert.equal(recipient(tag.replace('googleapis.com','example.org')),null)
import {resend} from './web/friends.js'
const retry=fixture()
retry.send=async(method,payload)=>{retry.sent.push([method,payload]);return {result:{success:true}}}
assert.equal(await resend(retry,'me','three'),true)
assert.equal(retry.sent.length,1);assert.equal(retry.sent[0][0],'sendFriendRequest');assert.equal(retry.sent[0][1].user_uid,'three')
await assert.rejects(resend(retry,'me','one'))
retry.send=async()=>({result:{}})
assert.equal(await resend(retry,'me','three'),false)
retry.send=async()=>({result:{error:'denied'}})
await assert.rejects(resend(retry,'me','three'))
import {sendInvitation,friendStatus} from './web/friends.js'
assert.equal(friendStatus('outgoing_request'),'outgoing')
assert.equal(friendStatus('outgoing-follow-request'),'')
for(const scenario of ['late','instant','blocked','unknown','lost','error','profile','changed','stale']){
 const a=fixture()
 let writes=0,checks=0
 a.wait=async()=>{
  if(++checks===2&&scenario==='late')a.outgoing_friend_requests.push('peer')
  if(scenario==='changed')a.user='another'
 }
 a.status=async()=>scenario==='profile'&&writes?'outgoing':''
 a.send=async(method,data)=>{
  writes++;assert.equal(method,'sendFriendRequest');assert.equal(data.user_uid,'peer')
  if(scenario==='instant')a.friends.push('peer')
  if(scenario==='blocked')throw Error('403')
  if(scenario==='lost'){a.outgoing_friend_requests.push('peer');throw TypeError('Network')}
  if(scenario==='error')return {result:{success:false,error:'denied'}}
  return {result:{success:true}}
 }
 const result=sendInvitation(a,'me','peer',()=>scenario!=='stale')
 if(['blocked','unknown','error','changed','stale'].includes(scenario))await assert.rejects(result)
 else assert.equal(await result,scenario==='instant'?'friends':'outgoing')
 assert.equal(writes,scenario==='stale'?0:1)
}
for(const [id,state] of [['one','incoming'],['three','outgoing'],['four','friends']]){
 const a=fixture()
 assert.equal(await sendInvitation(a,'me',id),state)
 assert.equal(a.sent.length,0)
}
console.log('PASS delayed sync, lost replies, refusal, session change, duplicate prevention and status checks')
