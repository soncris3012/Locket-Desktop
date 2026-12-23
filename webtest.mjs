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
