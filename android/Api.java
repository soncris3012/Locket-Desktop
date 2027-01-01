package com.soncris3012.sona;

import android.content.*;
import android.net.Uri;
import android.security.keystore.*;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.security.*;
import java.util.UUID;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

final class Api {
    static final String KEY="AIzaSyDixfofTUIgNtoCssNL6e_y-b35yQc89hs", CLOUD="https://api.locketcamera.com/";
    static final String ALIAS="sona.session.v1";
    final SharedPreferences prefs;
    volatile boolean closed;
    String uid,token;
    long until;
    Api(Context context){prefs=context.getSharedPreferences("session",0);}
    static JSONObject obj(Object... args)throws Exception {
        JSONObject o=new JSONObject();
        for(int i=0;i<args.length;i+=2)o.put((String)args[i],args[i+1]);
        return o;
    }
    static byte[] read(InputStream in,int limit)throws IOException{
        try(InputStream stream=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384]; int n;
            while((n=stream.read(buf))!=-1){
                if(out.size()+n>limit)throw new IOException("size");
                out.write(buf,0,n);
            }
            return out.toByteArray();
        }
    }
    static byte[] http(String url,String auth,String type,byte[] body)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        try {
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(12000);c.setReadTimeout(30000);
            if(auth!=null)c.setRequestProperty("Authorization",auth);
            if(body!=null){
                c.setRequestMethod("POST");c.setDoOutput(true);
                c.setRequestProperty("Content-Type",type);
                if(type.startsWith("multipart"))c.setRequestProperty("X-Goog-Upload-Protocol","multipart");
                c.setFixedLengthStreamingMode(body.length);
                try(OutputStream stream=c.getOutputStream()){stream.write(body);}
            }
            int code=c.getResponseCode();
            if(code<200||code>=300)throw new IOException("HTTP "+code);
            return read(c.getInputStream(),20000000);
        }finally{c.disconnect();}
    }
    static JSONObject json(String url,String token,JSONObject data)throws Exception{
        return new JSONObject(new String(http(url,token==null?null:"Bearer "+token,"application/json",data==null?null:data.toString().getBytes("UTF-8")),"UTF-8"));
    }
    static SecretKey key()throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
        return gen.generateKey();
    }
    void login(String email,String pass)throws Exception{
        JSONObject r=json("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+KEY,null,obj("email",email,"password",pass,"returnSecureToken",true));
        save(r.getString("localId"),r.getString("idToken"),r.getString("refreshToken"));
    }
    void save(String id,String access,String refresh)throws Exception{
        if(closed)throw new IOException();
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
        synchronized(prefs){
        if(closed)throw new IOException();
        prefs.edit().putString("iv",Base64.encodeToString(c.getIV(),2)).putString("session",Base64.encodeToString(c.doFinal(refresh.getBytes("UTF-8")),2)).apply();
        uid=id;token=access;until=System.currentTimeMillis()+3000000;
        }
    }
    synchronized String access()throws Exception{
        if(closed)throw new IOException();
        if(token!=null&&System.currentTimeMillis()<until)return token;
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),2)));
        String refresh=new String(c.doFinal(Base64.decode(prefs.getString("session",""),2)),"UTF-8");
        byte[] fields=("grant_type=refresh_token&refresh_token="+Uri.encode(refresh)).getBytes("UTF-8");
        JSONObject r=new JSONObject(new String(http("https://securetoken.googleapis.com/v1/token?key="+KEY,null,"application/x-www-form-urlencoded",fields),"UTF-8"));
        save(r.getString("user_id"),r.getString("id_token"),r.getString("refresh_token"));
        return token;
    }
    void logout(){synchronized(prefs){closed=true;prefs.edit().clear().apply();token=null;}}
    JSONObject call(String method,JSONObject payload)throws Exception{
        JSONObject r=json(CLOUD+method,access(),obj("data",payload));
        for(String field:new String[]{"result","data"}){
            check(r);if(r.optJSONObject(field)!=null)r=r.getJSONObject(field);
        }
        check(r);return r;
    }
    static void check(JSONObject r)throws IOException{
        if(r.has("error")&&!r.isNull("error")||!r.optBoolean("success",true)||r.optInt("status")>=400)throw new IOException();
    }
    static JSONObject decode(JSONObject fields)throws Exception{
        JSONObject result=new JSONObject();
        if(fields!=null)for(java.util.Iterator<String> it=fields.keys();it.hasNext();){
            String k=it.next();result.put(k,value(fields.getJSONObject(k)));
        }
        return result;
    }
    static Object value(JSONObject v)throws Exception{
        if(v.has("mapValue"))return decode(v.getJSONObject("mapValue").optJSONObject("fields"));
        if(v.has("arrayValue")){
            JSONArray a=v.getJSONObject("arrayValue").optJSONArray("values"),out=new JSONArray();
            if(a!=null)for(int i=0;i<a.length();i++)out.put(value(a.getJSONObject(i)));
            return out;
        }
        if(v.has("referenceValue"))return Uri.parse(v.getString("referenceValue")).getLastPathSegment();
        return v.length()==0?null:v.opt(v.keys().next());
    }
    JSONObject page(String path,String order,String next)throws Exception{
        String url="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/"+(path.startsWith("history/")?"locket":"(default)")+"/documents/"+path+"?pageSize=60"+(order.isEmpty()?"":"&orderBy="+Uri.encode(order+" desc"));
        if(!next.isEmpty())url+="&pageToken="+Uri.encode(next);
        return json(url,access(),null);
    }
    JSONObject upload(byte[] bytes,boolean movie)throws Exception{
        String base="https://firebasestorage.googleapis.com/v0/b/locket-"+(movie?"video":"img")+"/o";
        String boundary=UUID.randomUUID().toString(),mime=movie?"video/mp4":"image/webp";
        String name="users/"+uid+"/moments/"+(movie?"videos/":"thumbnails/")+boundary.replace("-","").substring(0,20)+(movie?".mp4":".webp");
        String start="--"+boundary+"\r\nContent-Type: ";
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        out.write((start+"application/json; charset=utf-8\r\n\r\n"+obj("name",name,"contentType",mime)+"\r\n"+start+mime+"\r\n\r\n").getBytes("UTF-8"));
        out.write(bytes);out.write(("\r\n--"+boundary+"--").getBytes("UTF-8"));
        JSONObject info=new JSONObject(new String(http(base+"?name="+Uri.encode(name),"Firebase "+access(),"multipart/related; boundary="+boundary,out.toByteArray()),"UTF-8"));
        String key=info.getString("downloadTokens").split(",")[0];
        if(!name.equals(info.getString("name"))||key.isEmpty())throw new IOException();
        String url=base+"/"+Uri.encode(name)+"?alt=media&token="+Uri.encode(key);
        if(movie)return obj("video_url",url,"is_video",true);
        StringBuilder hash=new StringBuilder();
        for(byte b:Base64.decode(info.getString("md5Hash"),0))hash.append(String.format("%02x",b&255));
        return obj("thumbnail_url",url,"md5",hash.toString());
    }
}
