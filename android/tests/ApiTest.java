package com.soncris3012.sona;
import org.json.*;
import static com.soncris3012.sona.Api.obj;
public class ApiTest {
 public static void main(String[] args)throws Exception{
  JSONObject d=Api.decode(obj("moment",obj("mapValue",obj("fields",obj("thumbnail_url",obj("stringValue","image")))),
       "members",obj("arrayValue",obj("values",new JSONArray().put(obj("stringValue","me")).put(obj("stringValue","friend"))))));
  if(!"image".equals(d.getJSONObject("moment").getString("thumbnail_url"))||d.getJSONArray("members").length()!=2)throw new AssertionError();
  for(JSONObject r:new JSONObject[]{obj("success",false),obj("status",403),obj("error","denied")}){
    try{Api.check(r);throw new AssertionError();}catch(java.io.IOException expected){}
  }
  Api.check(obj("success",true));
  try{Api.read(new java.io.ByteArrayInputStream(new byte[11]),10);throw new AssertionError();}catch(java.io.IOException expected){}
  System.out.println("PASS Firestore, rejection handling, media limit");
 }
}
