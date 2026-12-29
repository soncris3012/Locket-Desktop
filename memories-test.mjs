import assert from 'node:assert/strict'
import {selectPhotos,stats,day,zip} from './web/memories.js'
const set=['2025-02-28','2024-02-29','2025-03-01','2025-03-01','2025-03-02','2023-03-01'].map(date=>({date}))
assert.deepEqual(stats(selectPhotos(set,'wrap','2025','')),[4,3,2])
assert.deepEqual(stats(selectPhotos(set,'wrap','2025-03','')),[3,2,2])
assert.deepEqual(stats(selectPhotos(set,'then','','2025-03-01')),[1,1,1])
assert.deepEqual(selectPhotos(set,'then','','2028-02-29'),[set[1]])
assert.deepEqual(selectPhotos(set,'then','','2025-01-01'),[])
assert.deepEqual(stats([]),[0,0,0])
assert.equal(day(new Date(2025,0,1)),'2025-01-01')
const data=await zip([['a.jpg',new Uint8Array([1,2,3])],['b.jpg',new Uint8Array([4,5])]]).arrayBuffer()
assert.equal(new DataView(data).getUint32(0,true),0x04034b50)
assert.equal(new DataView(data).getUint16(data.byteLength-12,true),2)
console.log('PASS month/year, distinct days, anniversary, leap day, empty album and ZIP')
