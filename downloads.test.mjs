import assert from 'node:assert/strict'
import {downloads} from './web/lib/downloads.js'
const blobs=[]
const store={list:async()=>({blobs}),put:async pathname=>blobs.push({pathname})}
global.fetch=async()=>({ok:true,json:async()=>[{tag_name:'v1',assets:[{name:'Sona.exe',download_count:5},{name:'Sona.dmg',download_count:8},{name:'Sona.apk',download_count:4},{name:'SHA256SUMS',download_count:20}]}]})
const data=await downloads(store)
assert.equal(data.mac,8)
assert.equal(data.win,5)
assert.equal(data.android,4)
assert.equal(data.history[0].total,17)
await downloads(store)
assert.equal(blobs.length,1)
