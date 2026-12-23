export function payload(ids,me,text,token){
 if(ids.length!==1||!ids[0]||ids[0]===me||!text.trim())throw Error('Chọn hội thoại cá nhân và nhập nội dung.')
 return {data:{receiver_uid:ids[0],msg:text.trim(),moment_uid:null,from_memory:false,
 intensity:{value:'0','@type':'type.googleapis.com/google.protobuf.Int64Value'},client_token:token}}
}
export function accepted(reply,id){
 const root=reply?.result??reply,d=root?.data??root
 return ![reply,root,d].some(x=>x?.error||x?.success===false||Number(x?.status)>=400)
 && (d?.conversation_uid===id||(!d?.conversation_uid&&!!d?.msg_id))
}
