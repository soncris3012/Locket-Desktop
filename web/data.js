export function unpack(x){
 if(!x)return null
 if(x.arrayValue)return (x.arrayValue.values||[]).map(unpack)
 if(x.mapValue)return fields(x.mapValue.fields)
 if(x.referenceValue)return x.referenceValue.split('/').pop()
 if(x.timestampValue!=null){const t=Date.parse(x.timestampValue);return Number.isFinite(t)?t:null}
 if(x.integerValue!=null){
  const n=Number(x.integerValue)
  return Number.isFinite(n)?n:null
 }
 return x.stringValue??x.booleanValue??x.doubleValue??null
}
export function fields(f={}){return Object.fromEntries(Object.entries(f).map(([k,v])=>[k,unpack(v)]))}
export const decode=d=>({...fields(d.fields),id:d.name.split('/').pop()})
export function media(raw){
 try{let u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['firebasestorage.googleapis.com','cdn.locketcamera.com','storage.googleapis.com'].includes(u.host))return u.href}catch{}
}
export function stamp(n){
 if(!n)return ''
 const time=new Date(typeof n==='number'&&n<1e11?n*1000:n)
 return isNaN(time)?'':time.toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})
}
