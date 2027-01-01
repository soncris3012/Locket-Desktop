package com.soncris3012.sona;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.LruCache;
import android.view.*;
import android.widget.*;
import android.text.InputType;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import static com.soncris3012.sona.Api.obj;

public final class MainActivity extends Activity {
    final ExecutorService io=Executors.newFixedThreadPool(4), images=Executors.newFixedThreadPool(5);
    final LruCache<String,Bitmap> cache=new LruCache<String,Bitmap>(24000000){
        protected int sizeOf(String k,Bitmap b){return b.getAllocationByteCount();}
    };
    final Map<String,String> names=new HashMap<>();
    final ArrayList<JSONObject> rows=new ArrayList<>();
    Api api;
    LinearLayout root,body;
    TextView status;
    GridView grid;
    VideoView video;
    volatile int epoch; int mode=-1,position,requestEpoch;
    boolean loading,writing;
    String cursor="",chat="",peer="";
    BaseAdapter adapter;
    static final int GOLD=0xffffdb68,DARK=0xff18131e,PANEL=0xff322839;
    int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
    LinearLayout box(boolean horizontal){
        LinearLayout b=new LinearLayout(this);b.setOrientation(horizontal?0:1);b.setGravity(Gravity.CENTER);return b;
    }
    void bg(View v,int color,int radius){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));v.setBackground(d);
    }
    TextView text(String label,int size){
        TextView t=new TextView(this);t.setText(label);t.setTextSize(size);t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);t.setPadding(dp(6),dp(9),dp(6),dp(9));return t;
    }
    TextView button(String title,Runnable action){
        TextView t=text(title,15);t.setTypeface(Typeface.DEFAULT_BOLD);t.setMinHeight(dp(48));t.setPadding(dp(12),dp(10),dp(12),dp(10));
        bg(t,PANEL,24);t.setOnClickListener(v->action.run());return t;
    }
    EditText input(String hint){
        EditText e=new EditText(this);e.setSingleLine();e.setHint(hint);e.setTextColor(Color.WHITE);e.setHintTextColor(0xffc3bacc);
        e.setPadding(dp(16),dp(14),dp(16),dp(14));bg(e,PANEL,18);return e;
    }
    void flex(LinearLayout b,View v){
        b.addView(v,b.getOrientation()==0?new LinearLayout.LayoutParams(0,-2,1):new LinearLayout.LayoutParams(-1,0,1));
    }
    void toast(String message){Toast.makeText(this,message,Toast.LENGTH_LONG).show();}
    void stop(){if(video!=null){video.stopPlayback();video=null;}}
    final Handler timer=new Handler(Looper.getMainLooper());
    final Runnable sync=new Runnable(){public void run(){
        timer.postDelayed(this,5000);
        if(mode==0&&!loading&&grid!=null)load(true);
    }};
    protected void onResume(){super.onResume();timer.post(sync);}
    protected void onPause(){timer.removeCallbacks(sync);super.onPause();if(video!=null)video.pause();}
    protected void onDestroy(){epoch++;stop();io.shutdownNow();images.shutdownNow();super.onDestroy();}
    public void onCreate(Bundle state){
        super.onCreate(state);api=new Api(this);root=box(false);root.setBackgroundColor(DARK);
        root.setOnApplyWindowInsetsListener((v,w)->{
            int pad=dp(10);
            v.setPadding(pad+w.getSystemWindowInsetLeft(),w.getSystemWindowInsetTop()+pad,pad+w.getSystemWindowInsetRight(),w.getSystemWindowInsetBottom()+pad);return w;
        });
        setContentView(root);
        if(api.prefs.contains("session")){
            screen(-1,"Sona");status.setText("Đang kết nối…");
            job(()->{api.access();return true;},x->open(0),e->login());
        }else login();
    }
    interface Work<T>{T run()throws Exception;}
    interface Result<T>{void apply(T data);}
    <T> void job(Work<T> work,Result<T> success,Result<Exception> fail){
        int n=epoch;
        io.execute(()->{try{T data=work.run();runOnUiThread(()->{if(n==epoch)success.apply(data);});}
        catch(Exception e){runOnUiThread(()->{if(n==epoch)fail.apply(e);});}});
    }
    void screen(int id,String title){
        stop();epoch++;friendPending=false;mode=id;root.removeAllViews();skin(root,settings().getInt("style",0));
        if(id>=0){
            LinearLayout bar=box(true);
            bar.addView(button(id==2||id==3?"‹":"↻",()->{if(mode==2||mode==3)back();else open(mode);}));
            TextView head=text(title,19);head.setTypeface(Typeface.DEFAULT_BOLD);head.setSingleLine();flex(bar,head);
            if(id==0){
                bar.addView(button("🔥",this::showStreak));
                bar.addView(button("🎞",this::showRollcall));
                bar.addView(button("▶ Phim",this::reel));
            }
            bar.addView(button("•••",()->new AlertDialog.Builder(this).setTitle("Sona").setItems(new String[]{"Giao diện và biểu tượng","Kết bạn và lời mời","Studio · Tổng kết, kỷ niệm và xuất album ↗","Đăng xuất"},(d,i)->{
                if(i==0){looks();return;}
                if(i==1){friendHub();return;}
                if(i==2){memories();return;}
                if(writing)return;
                api.logout();api=new Api(this);cache.evictAll();rows.clear();names.clear();chat=peer="";grid=null;adapter=null;login();
            }).show()));root.addView(bar,-1,-2);
        }
        status=text("",13);status.setTextColor(0xffd3bedc);status.setPadding(0,0,0,0);root.addView(status,-1,-2);
        body=box(false);flex(root,body);
        if(id>=0&&id<2){
            LinearLayout nav=box(true);
            flex(nav,button("Ảnh",()->open(0)));flex(nav,button("＋ Đăng",this::choose));flex(nav,button("Tin nhắn",()->open(1)));
            ((TextView)nav.getChildAt(id==0?0:2)).setTextColor(GOLD);root.addView(nav,-1,-2);
        }
    }
    void memories(){
        try{
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://sona-moments.vercel.app/memories.html")));
        }catch(ActivityNotFoundException e){toast("Cần trình duyệt để mở Sona Studio.");}
    }
    static String inviteURL(String raw){
        String handle=raw.trim().replaceFirst("(?i)^(?:(?:https://)?locket[.]cam/|@)","").replaceFirst("/$","");
        return handle.matches("[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}")?"https://locket.cam/"+handle:"";
    }
    void friendHub(){
        LinearLayout panel=box(false);
        panel.setPadding(dp(12),dp(8),dp(12),dp(8));
        TextView share=button("Chia sẻ liên kết của tôi",()->{});
        panel.addView(share,-1,-2);
        Api client=api;
        share.setOnClickListener(v->{
            share.setEnabled(false);
            job(()->{
                JSONObject p=client.call("fetchUserV2",obj("user_uid",client.uid));
                if(p.optJSONObject("user")!=null)p=p.optJSONObject("user");
                else if(p.optJSONObject("profile")!=null)p=p.optJSONObject("profile");
                return inviteURL(p.optString("username",""));
            },url->{
                share.setEnabled(true);
                if(url.isEmpty()){toast("Chưa có tên người dùng Locket.");return;}
                if(share.isAttachedToWindow())startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,url),"Kết bạn trên Locket"));
            },e->{share.setEnabled(true);toast("Chưa tải được liên kết.");});
        });
        EditText link=input("locket.cam/tenban hoặc @tenban");
        panel.addView(link,-1,-2);
        panel.addView(button("Mở hồ sơ trong Locket ↗",()->{
            String url=inviteURL(link.getText().toString());
            if(url.isEmpty()){toast("Liên kết không hợp lệ.");return;}
            try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
            catch(ActivityNotFoundException e){toast("Cần Locket hoặc trình duyệt.");}
        }),-1,-2);
        panel.addView(button("Lời mời đã nhận",()->friendList(0)),-1,-2);
        panel.addView(button("Lời mời đã gửi",()->friendList(1)),-1,-2);
        panel.addView(button("Quản lý bạn bè",()->friendList(2)),-1,-2);
        ScrollView scroll=new ScrollView(this);scroll.addView(panel);
        new AlertDialog.Builder(this).setTitle("Kết bạn Locket").setView(scroll).setNegativeButton("Đóng",null).show();
    }
    static Set<String> friendIDs(Api client,int kind)throws Exception{
        String group=new String[]{"incoming_friend_requests","outgoing_friend_requests","friends"}[kind];
        String cursor="";
        Set<String> ids=new LinkedHashSet<>(),seen=new HashSet<>();
        do{
            if(!seen.add(cursor))throw new IOException();
            JSONObject r=client.page("users/"+Uri.encode(client.uid)+"/"+group,"",cursor);
            Api.check(r);
            JSONArray docs=r.optJSONArray("documents");
            if(docs!=null)for(int i=0;i<docs.length();i++){
                JSONObject doc=docs.getJSONObject(i);
                String path=doc.getString("name"),id=path.substring(path.lastIndexOf('/')+1);
                if(kind==2){
                    JSONObject fields=doc.optJSONObject("fields");
                    JSONObject user=fields==null?null:fields.optJSONObject("user");
                    if(user!=null)id=user.optString("stringValue",id);
                }
                if(!id.matches("[A-Za-z0-9_-]{1,128}"))throw new IOException();
                if(!id.equals(client.uid))ids.add(id);
            }
            cursor=r.optString("nextPageToken","");
        }while(!cursor.isEmpty());
        return ids;
    }
    void friendList(int kind){
        Api client=api;
        LinearLayout list=box(false);
        ScrollView scroll=new ScrollView(this);scroll.addView(list);
        String title=new String[]{"Đã nhận","Đã gửi","Bạn bè"}[kind];
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(title).setView(scroll)
            .setNeutralButton("Tải lại",(d,i)->friendList(kind)).setNegativeButton("Đóng",null).show();
        list.addView(text("Đang tải…",15));
        job(()->friendIDs(client,kind),ids->{
            if(!dialog.isShowing())return;
            list.removeAllViews();dialog.setTitle(title+" · "+ids.size());
            if(ids.isEmpty())list.addView(text("Danh sách trống",15));
            for(String id:ids){
                TextView label=text("",16);name(label,id);list.addView(label,-1,-2);
                LinearLayout controls=box(true);list.addView(controls,-1,-2);
                if(kind==0)flex(controls,button("Chấp nhận",()->confirmFriend(dialog,kind,id,label,true)));
                flex(controls,button(kind==2?"Hủy kết bạn":kind==1?"Thu hồi":"Từ chối",()->confirmFriend(dialog,kind,id,label,false)));
            }
        },e->{list.removeAllViews();list.addView(text("Chưa tải được danh sách từ Locket.",15));});
    }
    boolean friendPending;
    void confirmFriend(AlertDialog list,int kind,String id,TextView label,boolean accept){
        String title=accept?"Chấp nhận":kind==0?"Từ chối":kind==1?"Thu hồi":"Hủy kết bạn";
        String suffix=id.substring(Math.max(0,id.length()-5));
        new AlertDialog.Builder(this).setTitle(title+"?").setMessage(label.getText()+" · "+suffix+
            (kind==2?"\nHai bạn sẽ không còn xem ảnh và nhắn tin với nhau.":""))
            .setNegativeButton("Quay lại",null).setPositiveButton(title,(d,i)->{
                if(friendPending||!list.isShowing())return;
                friendPending=true;list.dismiss();
                Api client=api;
                toast("Đang kiểm tra với Locket…");
                job(()->{
                    if(!friendIDs(client,kind).contains(id))throw new IOException();
                    JSONObject payload=obj("user_uid",id);
                    if(!accept&&kind!=2)payload.put("direction",kind==0?"incoming":"outgoing");
                    client.call(accept?"acceptFriendRequest":kind==2?"removeFriend":"deleteFriendRequest",payload);
                    if(friendIDs(client,kind).contains(id)||accept&&!friendIDs(client,2).contains(id))throw new IOException();
                    return true;
                },ok->{friendPending=false;toast("Đã cập nhật.");friendList(kind);},
                e->{friendPending=false;toast("Chưa xác nhận thay đổi. Hãy tải lại để kiểm tra.");});
            }).show();
    }
    void login(){
        screen(-1,"");ScrollView scroll=new ScrollView(this);LinearLayout form=box(false);form.setPadding(dp(14),dp(20),dp(14),dp(20));
        scroll.addView(form);body.addView(scroll,-1,-2);
        TextView logo=text("♥  Sona",38);logo.setTextColor(GOLD);logo.setTypeface(Typeface.DEFAULT_BOLD);form.addView(logo);
        form.addView(button("Thử Sona Studio trên web ↗",this::memories),-1,-2);
        form.addView(text("Kết nối tài khoản Locket",21));
        EditText mail=input("Email"),pw=input("Mật khẩu");mail.setInputType(33);pw.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        pw.setSaveEnabled(false);form.addView(mail,-1,-2);form.addView(new Space(this),1,dp(10));form.addView(pw,-1,-2);
        form.addView(text("Sona là ứng dụng độc lập. Đăng nhập qua Firebase của Locket.",13));
        TextView go=button("Đăng nhập",()->{});bg(go,GOLD,24);go.setTextColor(DARK);form.addView(go,-1,-2);
        go.setOnClickListener(v->{
            String email=mail.getText().toString().trim(),password=pw.getText().toString();
            if(email.isEmpty()||password.isEmpty()){toast("Nhập email và mật khẩu.");return;}
            pw.setText("");go.setEnabled(false);status.setText("Đang đăng nhập…");
            job(()->{api.login(email,password);return true;},x->open(0),e->{go.setEnabled(true);status.setText("Đăng nhập thất bại. Kiểm tra tài khoản và kết nối.");});
        });
    }
    void back(){
        if(writing)return;
        if(mode==2){screen(0,"♥  Sona");body.addView(grid,-1,-1);loading=false;if(position>=rows.size()-6&&!cursor.isEmpty())load();}
        else if(mode==3)open(1);else if(mode==1)open(0);else finish();
    }
    public void onBackPressed(){back();}
    static String first(JSONObject o,String... keys){
        if(o!=null)for(String k:keys)if(!o.isNull(k)&&!o.optString(k).isEmpty())return o.optString(k);
        return "";
    }
    static String uid(JSONObject m){
        JSONObject u=m.optJSONObject("user");return u==null?first(m,"user"):first(u,"uid");
    }
    static String media(String raw){
        try{
            java.net.URI u=new java.net.URI(raw);
            if("https".equals(u.getScheme())&&u.getUserInfo()==null&&u.getPort()==-1&&
               Arrays.asList("firebasestorage.googleapis.com","cdn.locketcamera.com","storage.googleapis.com").contains(u.getHost()))return raw;
        }catch(Exception ignored){}
        return "";
    }
    static String thumb(JSONObject m){return media(first(m,"thumbnail_url","thumbnailUrl","image_url"));}
    static String movie(JSONObject m){return media(first(m,"video_url","videoUrl"));}
    static Bitmap decode(byte[] data,int size)throws Exception{
        BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(data,0,data.length,opt);opt.inSampleSize=1;
        while(Math.max(opt.outWidth,opt.outHeight)/opt.inSampleSize>size*1.5)opt.inSampleSize*=2;
        opt.inJustDecodeBounds=false;Bitmap bmp=BitmapFactory.decodeByteArray(data,0,data.length,opt);
        if(bmp==null)throw new IOException();return bmp;
    }
    void image(ImageView v,String url,int size){
        String key=size+":"+url;v.setTag(key);v.setImageBitmap(cache.get(key));
        if(url.isEmpty()||v.getDrawable()!=null)return;
        int n=epoch;
        images.execute(()->{
            try{
                if(n!=epoch)return;
                Bitmap b=decode(Api.http(url,null,null,null),size);
                runOnUiThread(()->{if(n==epoch){cache.put(key,b);if(key.equals(v.getTag()))v.setImageBitmap(b);}});
            }catch(Exception ignored){runOnUiThread(()->{if(n==epoch&&key.equals(v.getTag()))v.setImageResource(android.R.drawable.ic_menu_report_image);});}
        });
    }
    void name(TextView t,String id){
        t.setTag(id);t.setText(id.equals(api.uid)?"Bạn":names.getOrDefault(id,"Bạn Locket"));
        if(id.isEmpty()||names.containsKey(id)||id.equals(api.uid))return;
        Api session=api;
        job(()->{
            JSONObject p=session.call("fetchUserV2",obj("user_uid",id));
            if(p.optJSONObject("user")!=null)p=p.optJSONObject("user");
            else if(p.optJSONObject("profile")!=null)p=p.optJSONObject("profile");
            String full=(first(p,"first_name","firstName")+" "+first(p,"last_name","lastName")).trim();
            return full.isEmpty()?first(p,"display_name","username"):full;
        },label->{if(!label.isEmpty()){names.put(id,label);if(id.equals(t.getTag()))t.setText(label);}},e->{});
    }
    String recipient(JSONObject d){
        JSONArray members=d.optJSONArray("members");if(members==null||members.length()!=2)return "";
        String a=members.optString(0),b=members.optString(1);return a.equals(api.uid)?b:b.equals(api.uid)?a:"";
    }
    void open(int id){
        if(writing)return;
        screen(id,id==0?"♥  Sona":id==1?"Tin nhắn":names.getOrDefault(peer,"Trò chuyện"));
        cursor="";loading=false;rows.clear();grid=new GridView(this);
        grid.setNumColumns(id==0?3:1);grid.setHorizontalSpacing(dp(3));grid.setVerticalSpacing(dp(4));
        adapter=new BaseAdapter(){
            public int getCount(){return rows.size();}
            public Object getItem(int i){return rows.get(i);}
            public long getItemId(int i){return i;}
            public View getView(int i,View old,ViewGroup parent){
                JSONObject d=rows.get(i);
                if(id==0){
                    FrameLayout cell=(FrameLayout)old;
                    if(cell==null){
                        cell=new FrameLayout(MainActivity.this);bg(cell,PANEL,Math.max(1,grid.getColumnWidth()/6/dp(1)));cell.setClipToOutline(true);
                        ImageView photo=new ImageView(MainActivity.this);photo.setScaleType(ImageView.ScaleType.CENTER_CROP);cell.addView(photo,-1,-1);
                        TextView play=text("▶",16);play.setShadowLayer(5,1,1,Color.BLACK);cell.addView(play,new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.START));
                    }
                    cell.setLayoutParams(new AbsListView.LayoutParams(-1,Math.max(1,grid.getColumnWidth())));
                    cell.getChildAt(1).setVisibility(movie(d).isEmpty()?View.GONE:View.VISIBLE);
                    image((ImageView)cell.getChildAt(0),thumb(d),420);return cell;
                }
                LinearLayout item=box(false);item.setPadding(dp(12),dp(5),dp(12),dp(5));bg(item,PANEL,16);
                if(id==1){
                    TextView title=text("",17);title.setTypeface(Typeface.DEFAULT_BOLD);title.setGravity(Gravity.START);name(title,recipient(d));item.addView(title,-1,-2);
                    TextView snippet=text(first(d.optJSONObject("latest_message"),"body"),14);snippet.setSingleLine();snippet.setGravity(Gravity.START);item.addView(snippet,-1,-2);
                }else{
                    boolean me=api.uid.equals(first(d,"sender"));if(me)bg(item,0xff493254,16);
                    JSONObject moment=d.optJSONObject("moment");String url=thumb(moment==null?d:moment);
                    if(!url.isEmpty()){ImageView shot=new ImageView(MainActivity.this);item.addView(shot,-1,dp(190));image(shot,url,480);}
                    TextView msg=text(first(d,"body"),16);msg.setGravity(me?Gravity.END:Gravity.START);item.addView(msg,-1,-2);
                }
                return item;
            }
        };
        grid.setAdapter(adapter);flex(body,grid);
        grid.setOnItemClickListener((p,v,i,l)->{
            if(id==0){position=i;body.removeView(grid);detail();}
            if(id==1){JSONObject d=rows.get(i);chat=first(d,"id");peer=recipient(d);open(3);}
        });
        if(id==3){
            grid.setStackFromBottom(true);
            if(!peer.isEmpty()){
                LinearLayout composer=box(true);EditText message=input("Tin nhắn…");flex(composer,message);
                composer.addView(button("Gửi",()->send(message)));body.addView(composer,-1,-2);
            }
            body.addView(button("Tin cũ hơn",this::load));
        }else grid.setOnScrollListener(new AbsListView.OnScrollListener(){
            public void onScrollStateChanged(AbsListView v,int s){}
            public void onScroll(AbsListView v,int first,int count,int total){
                if(mode==id&&grid==v&&total>0&&first+count>=total-6&&!cursor.isEmpty())load();
            }
        });
        load();
    }
    void load(){load(false);}
    void load(boolean recent){
        if(loading||(!recent&&!rows.isEmpty()&&cursor.isEmpty()))return;
        loading=true;if(!recent)status.setText("Đang tải…");int id=mode;
        String path=id==0?"history/"+Uri.encode(api.uid)+"/entries":id==1?"users/"+Uri.encode(api.uid)+"/conversations":"conversations/"+Uri.encode(chat)+"/messages";
        String next=recent?"":cursor;Api session=api;
        job(()->{
            JSONObject page=session.page(path,id==0?"date":id==1?"last_updated":"created_at",next);
            JSONArray docs=page.optJSONArray("documents"),data=new JSONArray();
            if(docs!=null)for(int i=0;i<docs.length();i++){
                JSONObject doc=docs.getJSONObject(i),d=Api.decode(doc.optJSONObject("fields"));
                d.put("id",Uri.parse(doc.getString("name")).getLastPathSegment());
                if(id==0){
                    JSONObject m=d.optJSONObject("moment");if(m==null)m=d;
                    if(thumb(m).isEmpty()&&movie(m).isEmpty())continue;
                    if(uid(m).isEmpty())m.put("user",uid(d));
                    if(first(m,"canonical_uid","moment_uid").isEmpty())m.put("canonical_uid",first(d,"canonical_uid","moment_uid","id"));
                    if(!m.has("date"))m.put("date",d.opt("date"));
                    data.put(m);
                }else data.put(d);
            }
            return obj("data",data,"cursor",page.optString("nextPageToken"));
        },page->{
            JSONArray a=page.optJSONArray("data");int old=rows.size(),index=grid.getFirstVisiblePosition();
            if(id==0){
                Set<String> known=new HashSet<>();
                for(JSONObject row:rows)known.add(first(row,"canonical_uid","moment_uid","id"));
                int added=0;
                for(int i=0;i<a.length();i++){
                    JSONObject row=a.optJSONObject(i);
                    if(known.add(first(row,"canonical_uid","moment_uid","id"))){
                        rows.add(recent?added:rows.size(),row);added++;
                    }
                }
                if(recent){
                    loading=false;
                    if(added>0){
                        int top=grid.getChildCount()>0?grid.getChildAt(0).getTop():0;
                        adapter.notifyDataSetChanged();status.setText("");
                        if(index>0)grid.setSelectionFromTop(index+added,top);
                        if(old==0)cursor=page.optString("cursor");
                    }
                    return;
                }
            }else for(int i=0;i<a.length();i++)rows.add(id==3?0:rows.size(),a.optJSONObject(i));
            cursor=page.optString("cursor");if(cursor.equals(next))cursor="";
            adapter.notifyDataSetChanged();loading=false;
            if(id==3)grid.setSelection(old==0?rows.size()-1:index+a.length());
            status.setText(rows.isEmpty()?"Chưa có dữ liệu":"");
            if(rows.isEmpty()&&!cursor.isEmpty())load();
        },e->{loading=false;if(!recent)status.setText("Không tải được. Nhấn ↻ để thử lại.");});
    }
    float startY,startX;
    public boolean dispatchTouchEvent(MotionEvent e){
        if(mode==2){
            if(e.getActionMasked()==MotionEvent.ACTION_DOWN){startX=e.getX();startY=e.getY();}
            float dy=startY-e.getY();
            if(e.getActionMasked()==MotionEvent.ACTION_UP&&Math.abs(dy)>Math.max(dp(65),Math.abs(startX-e.getX()))){
                int to=position+(dy>0?1:-1);
                if(to>=0&&to<rows.size()){
                    e.setAction(MotionEvent.ACTION_CANCEL);super.dispatchTouchEvent(e);
                    position=to;detail();body.setTranslationY(Math.signum(dy)*dp(70));body.animate().translationY(0).setDuration(235).start();return true;
                }
            }
        }
        return super.dispatchTouchEvent(e);
    }
    static java.time.LocalDate photoDay(JSONObject m){
        String raw=m.optString("date","");
        try{
            long ms=raw.contains("T")?java.time.Instant.parse(raw).toEpochMilli():Long.parseLong(raw);
            if(ms<=0)return null;
            return java.time.Instant.ofEpochMilli(ms<100000000000L?ms*1000:ms)
                .atZone(java.time.ZoneId.systemDefault()).toLocalDate();
        }catch(RuntimeException ignored){return null;}
    }
    void reel(){
        java.time.LocalDate today=java.time.LocalDate.now();
        ArrayList<JSONObject> recent=new ArrayList<>(),month=new ArrayList<>(),year=new ArrayList<>(),past=new ArrayList<>();
        for(JSONObject m:rows){
            if(thumb(m).isEmpty())continue;
            recent.add(m);
            java.time.LocalDate d=photoDay(m);
            if(d==null||d.isAfter(today))continue;
            if(d.getYear()==today.getYear()){
                year.add(m);
                if(d.getMonthValue()==today.getMonthValue())month.add(m);
            }else if(d.getMonthValue()==today.getMonthValue()&&d.getDayOfMonth()==today.getDayOfMonth())past.add(m);
        }
        String[] labels={"Gần đây · "+recent.size(),"Tháng này · "+month.size(),"Năm nay · "+year.size(),"Ngày này năm xưa · "+past.size(),"Studio trên web · Ghép và xuất ảnh ↗"};
        new AlertDialog.Builder(this).setTitle("Ảnh đã tải · Phát tối đa 60 ảnh")
            .setItems(labels,(dlg,i)->{
                if(i==4){memories();return;}
                playAlbum(i==0?recent:i==1?month:i==2?year:past);
            }).show();
    }
    void playAlbum(java.util.List<JSONObject> album){
        ArrayList<JSONObject> list=new ArrayList<>(album.subList(0,Math.min(album.size(),60)));
        if(list.isEmpty()){toast("Chưa có ảnh để trình chiếu");return;}
        Collections.reverse(list);
        Dialog dialog=new Dialog(this,android.R.style.Theme_Material_NoActionBar);
        LinearLayout panel=box(false);panel.setBackgroundColor(0xff151315);
        TextView close=button("Đóng",dialog::dismiss);panel.addView(close);
        ImageView frame=new ImageView(this);frame.setScaleType(ImageView.ScaleType.CENTER_CROP);
        bg(frame,PANEL,48);frame.setClipToOutline(true);
        int side=Math.min(getResources().getDisplayMetrics().widthPixels,Math.max(dp(100),getResources().getDisplayMetrics().heightPixels-dp(260)));
        panel.addView(frame,side,side);
        TextView date=text("",17);panel.addView(date);
        LinearLayout controls=box(true);panel.addView(controls);
        class Player implements Runnable{
            int index=0;
            boolean paused=false;
            TextView toggle=button("Ⅱ",()->{
                if(index==list.size()-1){index=0;paused=false;}else paused=!paused;
                render();
            });
            void render(){
                frame.removeCallbacks(this);
                JSONObject m=list.get(index);
                image(frame,thumb(m),420);
                String raw=m.optString("date","");
                String label="";
                try{
                    long ms=raw.contains("T")?java.time.Instant.parse(raw).toEpochMilli():Long.parseLong(raw);
                    label=android.text.format.DateFormat.format("dd/MM/yyyy",ms<100000000000L?ms*1000:ms).toString();
                }catch(Exception ignored){}
                date.setText(label+"   ·   "+(index+1)+" / "+list.size());
                toggle.setText(index==list.size()-1?"↻":paused?"▶":"Ⅱ");
                if(!paused&&index<list.size()-1)frame.postDelayed(this,2000);
            }
            public void run(){
                if(dialog.isShowing()&&!paused&&index+1<list.size()){index++;render();}
            }
        }
        Player player=new Player();
        controls.addView(button("‹",()->{if(player.index>0){player.index--;player.render();}}));
        controls.addView(player.toggle);
        controls.addView(button("›",()->{if(player.index+1<list.size()){player.index++;player.render();}}));
        dialog.setContentView(panel);
        dialog.setOnDismissListener(d->frame.removeCallbacks(player));
        dialog.show();player.render();
    }
    void detail(){
        screen(2,"Khoảnh khắc");
        JSONObject m=rows.get(position);String src=movie(m);
        if(src.isEmpty()){
            ImageView full=new ImageView(this);full.setScaleType(ImageView.ScaleType.FIT_CENTER);
            flex(body,full);image(full,thumb(m),1440);
            if(full.getDrawable()==null)full.setImageBitmap(cache.get("420:"+thumb(m)));
            full.setOnTouchListener(new View.OnTouchListener(){
                float startY,startX;
                public boolean onTouch(View v,MotionEvent e){
                    if(e.getAction()==MotionEvent.ACTION_DOWN){startY=e.getY();startX=e.getX();}
                    if(e.getAction()==MotionEvent.ACTION_UP){
                        float dy=startY-e.getY();
                        int dest=position+(dy>0?1:-1);
                        if(Math.abs(dy)>dp(54)&&Math.abs(dy)>Math.abs(startX-e.getX())&&dest>=0&&dest<rows.size()){
                            position=dest;detail();
                            body.setTranslationY(Math.signum(dy)*dp(48));
                            body.animate().translationY(0).setDuration(210).start();
                        }
                    }
                    return true;
                }
            });
        }else{
            video=new VideoView(this);MediaController controls=new MediaController(this);video.setMediaController(controls);
            video.setOnErrorListener((p,w,x)->{toast("Không phát được video.");return true;});
            flex(body,video);video.setVideoURI(Uri.parse(src));video.start();
        }
        String caption=first(m,"caption");
        if(!caption.isEmpty()){TextView label=text(caption,16);label.setMaxLines(3);body.addView(label);}
        LinearLayout nav=box(true);TextView who=text("",17);name(who,uid(m));
        nav.addView(button("‹ Trước",()->{if(position>0){position--;detail();}}));flex(nav,who);
        nav.addView(button("Sau ›",()->{if(position+1<rows.size()){position++;detail();}else toast("Quay về lưới để tải thêm ảnh.");}));
        body.addView(nav,-1,-2);
        if(uid(m).equals(api.uid))body.addView(button("✦  Hoạt động",()->activity(m)));
    }
    void showStreak(){
        Studio.StreakInfo mine=Studio.computeStreak(rows,api.uid);
        ScrollView wrap=new ScrollView(this);LinearLayout panel=box(false);panel.setPadding(dp(14),dp(10),dp(14),dp(10));skin(panel,settings().getInt("style",0));wrap.addView(panel);
        panel.addView(text(mine.current>0?"🔥 "+mine.current+" ngày liên tiếp":"🕯️ Chưa có chuỗi",24));
        panel.addView(text(mine.postedToday?"Đã giữ chuỗi hôm nay ✓":mine.atRisk?"Chưa đăng hôm nay — chụp ngay để giữ chuỗi!":"Chụp ảnh hôm nay để bắt đầu chuỗi mới",14));
        String[] dayNames={"T2","T3","T4","T5","T6","T7","CN"};
        LinearLayout week=box(true);
        for(int i=0;i<7;i++){
            TextView d=text(dayNames[i]+"\n"+(mine.weekDays[i]?"🔥":"·"),13);
            flex(week,d);
        }
        panel.addView(week,-1,-2);
        panel.addView(text("🏆 Kỷ lục: "+mine.best+" ngày  ·  Tổng: "+mine.totalDays+" ngày đăng",13));
        panel.addView(text("🔥 Chuỗi của bạn bè",17));
        int shown=0;
        for(Map.Entry<String,String> en:names.entrySet()){
            if(en.getKey().equals(api.uid))continue;
            Studio.StreakInfo fs=Studio.computeStreak(rows,en.getKey());
            if(fs.current>0){
                panel.addView(text(en.getValue()+"  ·  🔥 "+fs.current+" ngày",15));
                shown++;
            }
        }
        if(shown==0)panel.addView(text("Chưa có bạn bè giữ chuỗi trong lịch sử đã tải.",13));
        AlertDialog.Builder dlg=new AlertDialog.Builder(this).setTitle("Chuỗi Streak").setView(wrap).setNegativeButton("Đóng",null);
        if(!mine.postedToday)dlg.setPositiveButton("📷 Chụp giữ chuỗi",(d,i)->choose());
        dlg.show();
    }
    void showRollcall(){
        ScrollView wrap=new ScrollView(this);LinearLayout panel=box(false);panel.setPadding(dp(14),dp(10),dp(14),dp(10));skin(panel,settings().getInt("style",0));wrap.addView(panel);
        long cutoff=System.currentTimeMillis()-7L*86400000L;
        LinkedHashMap<String,ArrayList<JSONObject>> dumps=new LinkedHashMap<>();
        for(JSONObject m:rows){
            long ms=Studio.parseMillis(m.optString("date",""));
            String u=uid(m);
            if(ms>=cutoff&&!u.isEmpty()&&!thumb(m).isEmpty()){
                if(!dumps.containsKey(u))dumps.put(u,new ArrayList<>());
                dumps.get(u).add(m);
            }
        }
        TextView liveStatus=text("Đang đồng bộ Rollcall từ Locket…",13);panel.addView(liveStatus);
        panel.addView(text("📸 Photo Dump 7 ngày qua ("+dumps.size()+" người)",17));
        if(dumps.isEmpty())panel.addView(text("Chưa có khoảnh khắc nào trong 7 ngày qua.",14));
        for(Map.Entry<String,ArrayList<JSONObject>> en:dumps.entrySet()){
            String author=en.getKey();ArrayList<JSONObject> list=en.getValue();
            LinearLayout card=box(false);card.setPadding(dp(10),dp(8),dp(10),dp(8));bg(card,PANEL,18);
            TextView title=text((author.equals(api.uid)?"Bạn":names.getOrDefault(author,"Bạn Locket"))+"  ·  "+list.size()+" ảnh",15);
            title.setGravity(Gravity.START);card.addView(title,-1,-2);
            HorizontalScrollView hs=new HorizontalScrollView(this);hs.setHorizontalScrollBarEnabled(false);
            LinearLayout strip=box(true);hs.addView(strip);
            for(int i=0;i<Math.min(list.size(),10);i++){
                ImageView iv=new ImageView(this);iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                bg(iv,DARK,14);iv.setClipToOutline(true);
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(dp(92),dp(92));lp.setMargins(0,0,dp(6),0);
                strip.addView(iv,lp);image(iv,thumb(list.get(i)),360);
            }
            card.addView(hs,-1,-2);panel.addView(card,-1,-2);panel.addView(new Space(this),1,dp(8));
        }
        job(()->{
            for(String ep:new String[]{"getRollcallPosts","getRollcallHistory"}){
                try{
                    JSONObject res=api.call(ep,obj());
                    JSONArray posts=res.optJSONArray("posts");if(posts==null)posts=res.optJSONArray("rollcall_posts");
                    if(posts!=null&&posts.length()>0)return posts.length();
                }catch(Exception ignored){}
            }
            return 0;
        },count->liveStatus.setText(count>0?"✦ Có "+count+" bài Rollcall trực tiếp từ Locket":"Tổng hợp Photo Dump 7 ngày qua"),e->liveStatus.setText("Tổng hợp Photo Dump 7 ngày qua"));
        new AlertDialog.Builder(this).setTitle("🎞 Rollcall tuần này").setView(wrap).setNegativeButton("Đóng",null)
            .setPositiveButton("Đăng Photo Dump 4 ảnh",(d,i)->{pendingBooth=Studio.BOOTHS[0];pendingDual=false;multiShots.clear();promptNextShot();}).show();
    }
    static final class ViewStats {
        long count,last,observed;
        static Object field(JSONObject o,String... keys){
            for(String k:keys)if(!o.isNull(k))return o.opt(k);
            return null;
        }
        static long time(Object value){
            if(value instanceof JSONObject)value=field((JSONObject)value,"_seconds","seconds");
            if(value==null)return 0;
            String raw=value.toString();
            try{
                double n=Double.parseDouble(raw);
                double ms=n<1e11?n*1000:n;
                return ms>0&&ms<=8640000000000000L?(long)ms:0;
            }catch(NumberFormatException ignored){
                try{return Math.max(0,java.time.Instant.parse(raw).toEpochMilli());}
                catch(java.time.DateTimeException|ArithmeticException invalid){return 0;}
            }
        }
        void merge(JSONObject v){
            last=Math.max(last,time(field(v,"last_viewed_at","lastViewedAt")));
            observed=Math.max(observed,time(field(v,"viewed_at","viewedAt")));
            Object n=field(v,"view_count","views_count","viewCount");
            if(n instanceof JSONObject)n=((JSONObject)n).opt("value");
            try{count=Math.max(count,Long.parseLong(String.valueOf(n)));}
            catch(NumberFormatException ignored){}
        }
        String summary(){
            String views=count>0?count+" lượt xem":"Chưa rõ số lượt";
            long at=last>0?last:observed;
            if(at==0)return views+" · Chưa rõ thời gian";
            String stamp=new java.text.SimpleDateFormat("dd/MM/yyyy HH:mm",Locale.getDefault()).format(new Date(at));
            return views+"\n"+(last>0?"Lần cuối":"Ghi nhận")+" · "+stamp;
        }
    }
    static LinkedHashMap<String,ViewStats> viewerRows(JSONObject r)throws IOException{
        JSONArray a=r.optJSONArray("moment_views");
        if(a==null)a=r.optJSONArray("viewers");
        if(a==null)a=r.optJSONArray("views");
        if(a==null||a.length()==0&&r.optInt("views_count",r.optInt("count"))>0)throw new IOException();
        LinkedHashMap<String,ViewStats> rows=new LinkedHashMap<>();
        for(int i=0;i<a.length();i++){
            Object raw=a.opt(i);
            JSONObject v=a.optJSONObject(i);
            String id=raw instanceof String?(String)raw:first(v,"viewer_uid","user_uid","uid");
            if(id.isEmpty()&&v!=null)id=uid(v);
            if(id.trim().isEmpty()||id.contains("/"))continue;
            ViewStats stats=rows.computeIfAbsent(id,key->new ViewStats());
            if(v!=null)stats.merge(v);
        }
        if(a.length()>0&&rows.isEmpty())throw new IOException();
        return rows;
    }
    void activity(JSONObject m){
        String key=first(m,"canonical_uid","moment_uid","id");
        if(!api.uid.equals(uid(m))||key.isEmpty()||key.contains("/"))return;
        status.setText("Đang tải…");
        job(()->viewerRows(api.call("getMomentViews",obj("moment_uid",key))),rows->{
            status.setText("");
            ScrollView scroll=new ScrollView(this);
            LinearLayout list=box(false);scroll.addView(list);
            if(rows.isEmpty())list.addView(text("Chưa có lượt xem",15));
            for(Map.Entry<String,ViewStats> entry:rows.entrySet()){
                TextView title=text("",16);name(title,entry.getKey());list.addView(title,-1,-2);
                TextView details=text(entry.getValue().summary(),14);
                details.setTextColor(0xffd3bedc);list.addView(details,-1,-2);
            }
            new AlertDialog.Builder(this).setTitle(rows.size()+" người đã xem").setView(scroll)
                .setNeutralButton("Làm mới",(dialog,which)->activity(m)).setPositiveButton("Đóng",null).show();
        },e->status.setText("Chưa lấy được danh sách người xem."));
    }
    void send(EditText input){
        String message=input.getText().toString().trim();if(message.isEmpty()||peer.isEmpty()||writing)return;
        String target=peer,conversation=chat;writing=true;input.setEnabled(false);status.setText("Đang gửi…");
        job(()->{
            JSONObject r=api.call("sendChatMessageV2",obj("receiver_uid",target,"msg",message,"moment_uid",JSONObject.NULL,"from_memory",false,
                "intensity",obj("value","0","@type","type.googleapis.com/google.protobuf.Int64Value"),"client_token",UUID.randomUUID().toString()));
            if(!conversation.equals(r.optString("conversation_uid"))&&(!first(r,"conversation_uid").isEmpty()||first(r,"msg_id").isEmpty()))throw new IOException();
            return true;
        },x->{writing=false;open(3);},e->{writing=false;input.setEnabled(true);status.setText("Chưa xác nhận gửi. Kiểm tra hội thoại trước khi thử lại.");});
    }
    Uri capture;
    SharedPreferences settings(){return getSharedPreferences("appearance",MODE_PRIVATE);}
    void skin(View target,int i){
        int[][] colors={{0xff573570,0xff310e40},{0xff296168,0xff703552},{0xff934968,0xff63253f},{0xff656b72,0xff35576b},{0xff242424,0xff171717},{0xff196d70,0xff1d4375},{0xff338ca6,0xff409475},{0xff706a5f,0xff735820},{0xff74432f,0xff753943},{0xff792441,0xff74312c},{0xff252425,0xff433717}};
        target.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,colors[i]));
    }
    void looks(){
        SharedPreferences prefs=settings();
        int[] selected={prefs.getInt("style",0),prefs.getInt("icon",0)};
        LinearLayout panel=box(false);skin(panel,selected[0]);
        panel.addView(text("Giao diện camera",19));
        HorizontalScrollView strip=new HorizontalScrollView(this);
        LinearLayout themes=box(true);strip.addView(themes);panel.addView(strip);
        String[] labels={"Tím","Cực quang","Hồng","Băng","Than chì","Đại dương","Bạc hà","Sâm panh","San hô","Mâm xôi","Đen vàng"};
        int[] accents={0xffdf82ff,0xffefacff,0xffff84ca,0xff96dfff,0xffffffff,0xff009aff,0xff87ff66,0xffffce4b,0xffff5269,0xffff2b60,0xffffda75};
        TextView[] tags=new TextView[labels.length];
        TextView save=text("Lưu",17);save.setTextColor(Color.BLACK);
        bg(save,accents[selected[0]],24);
        strip.setHorizontalScrollBarEnabled(false);
        for(int i=0;i<labels.length;i++){
            int n=i;
            LinearLayout card=box(false);skin(card,n);
            card.addView(text("●    ▬    ●",12));
            ImageView pic=new ImageView(this);pic.setScaleType(ImageView.ScaleType.CENTER_CROP);
            String src=(mode==0||mode==2)&&!rows.isEmpty()?thumb(rows.get(i%rows.size())):"";
            if(src.isEmpty())pic.setImageResource(getResources().getIdentifier("sona","drawable",getPackageName()));
            else image(pic,src,420);
            bg(pic,0x22000000,20);pic.setClipToOutline(true);card.addView(pic,-1,dp(120));
            tags[i]=text(labels[i]+(i==selected[0]?" ✓":""),14);card.addView(tags[i]);
            card.setOnClickListener(v->{
                selected[0]=n;skin(panel,n);bg(save,accents[n],24);
                for(int j=0;j<labels.length;j++)tags[j].setText(labels[j]+(j==n?" ✓":""));
                strip.smoothScrollTo(v.getLeft()+(v.getWidth()-strip.getWidth())/2,0);
            });
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(dp(120),-2);
            lp.setMargins(dp(6),0,dp(6),0);themes.addView(card,lp);
        }
        strip.post(()->strip.scrollTo(themes.getChildAt(selected[0]).getLeft()+(dp(120)-strip.getWidth())/2,0));
        panel.addView(text("Biểu tượng ứng dụng",19));
        ScrollView scroll=new ScrollView(this);LinearLayout list=box(false);scroll.addView(list);flex(panel,scroll);
        TextView[] marks=new TextView[36];
        for(int row=0;row<9;row++){
            LinearLayout line=box(true);list.addView(line);
            for(int j=0;j<4;j++){
                int n=row*4+j;
                LinearLayout cell=box(false);flex(line,cell);
                ImageView image=new ImageView(this);
                image.setImageResource(getResources().getIdentifier(n==0?"sona":"look"+(n-1),"drawable",getPackageName()));
                image.setPadding(dp(5),dp(4),dp(5),0);cell.addView(image,-1,dp(66));
                marks[n]=text(n==selected[1]?"🟡":"○",16);cell.addView(marks[n]);
                cell.setContentDescription(n==0?"Mặc định":"Biểu tượng "+n);
                cell.setOnClickListener(v->{marks[selected[1]].setText("○");selected[1]=n;marks[n].setText("🟡");});
            }
        }
        panel.addView(save,-1,dp(48));
        AlertDialog picker=new AlertDialog.Builder(this).setView(panel).setNegativeButton("Hủy",null).show();
        save.setOnClickListener(v->{
            int old=prefs.getInt("icon",0);
            if(old!=selected[1]){
                android.content.pm.PackageManager pm=getPackageManager();
                pm.setComponentEnabledSetting(new ComponentName(this,getPackageName()+".Launcher"+selected[1]),1,1);
                pm.setComponentEnabledSetting(new ComponentName(this,getPackageName()+".Launcher"+old),2,1);
            }
            prefs.edit().putInt("icon",selected[1]).putInt("style",selected[0]).apply();
            skin(root,selected[0]);picker.dismiss();
        });
    }
    Studio.Booth pendingBooth;
    boolean pendingDual, pendingDualLeft;
    final ArrayList<Bitmap> multiShots=new ArrayList<>();
    void choose(){
        if(writing)return;
        pendingBooth=null;pendingDual=false;multiShots.clear();
        new AlertDialog.Builder(this).setTitle("Khoảnh khắc mới").setItems(new String[]{
            "📷 Chụp ảnh",
            "🎥 Quay video có tiếng (≤10s)",
            "🖼 Chọn ảnh hoặc MP4 từ thư viện",
            "📸 Photobooth (1–4 ảnh)",
            "🪞 Chụp Kép (Ảnh Lồng Ảnh)"
        },(d,i)->{
            if(i==0)launchCapture(true);
            else if(i==1){
                Intent v=new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
                v.putExtra(MediaStore.EXTRA_DURATION_LIMIT,10);
                requestEpoch=epoch;
                try{startActivityForResult(v,52);}catch(ActivityNotFoundException e){toast("Thiết bị không hỗ trợ quay video.");}
            }else if(i==2)launchCapture(false);
            else if(i==3){
                String[] labels=new String[Studio.BOOTHS.length];
                for(int k=0;k<Studio.BOOTHS.length;k++)labels[k]=Studio.BOOTHS[k].badge+" "+Studio.BOOTHS[k].name;
                new AlertDialog.Builder(this).setTitle("Chọn khung Photobooth").setItems(labels,(dd,idx)->{
                    pendingBooth=Studio.BOOTHS[idx];multiShots.clear();promptNextShot();
                }).show();
            }else if(i==4){
                new AlertDialog.Builder(this).setTitle("Chụp Kép (Ảnh Lồng Ảnh)").setItems(new String[]{"Chụp Kép (Góc Phải)","Chụp Kép (Góc Trái)"},(dd,idx)->{
                    pendingDual=true;pendingDualLeft=idx==1;multiShots.clear();promptNextShot();
                }).show();
            }
        }).show();
    }
    void promptNextShot(){
        int need=pendingDual?2:(pendingBooth!=null?pendingBooth.slots:1);
        new AlertDialog.Builder(this).setTitle("Ảnh "+(multiShots.size()+1)+" / "+need)
            .setItems(new String[]{"Chụp bằng camera","Chọn từ thư viện"},(d,i)->launchCapture(i==0))
            .setNegativeButton("Hủy",(d,i)->{pendingBooth=null;pendingDual=false;multiShots.clear();}).show();
    }
    void launchCapture(boolean camera){
        Intent intent=camera?new Intent(MediaStore.ACTION_IMAGE_CAPTURE):new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","video/mp4"});
        if(camera){
            capture=Uri.parse("content://com.soncris3012.sona.capture/"+UUID.randomUUID()+".jpg");
            intent.putExtra(MediaStore.EXTRA_OUTPUT,capture);
            intent.setClipData(ClipData.newRawUri("Sona",capture));
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        requestEpoch=epoch;
        try{startActivityForResult(intent,camera?50:51);}catch(ActivityNotFoundException e){toast("Thiết bị không hỗ trợ thao tác này.");}
    }
    static class Draft {Bitmap bitmap,filtered;byte[] clip;Uri uri;}
    protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri picked=code==50?capture:data==null?null:data.getData();
        if(code==50&&picked!=null){
            revokeUriPermission(picked,Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            capture=null;
        }
        if(result!=RESULT_OK||picked==null||requestEpoch!=epoch||mode<0){
            if(code==50&&picked!=null)CaptureProvider.file(this,picked).delete();
            return;
        }
        status.setText("Đang chuẩn bị…");
        job(()->{
            Draft draft=new Draft();
            try{
                Uri u=picked;if(u==null||!"content".equals(u.getScheme()))throw new IOException();
                String type=getContentResolver().getType(u);
                if(code==52||"video/mp4".equals(type)||(type!=null&&type.startsWith("video/"))){
                    draft.uri=u;
                    draft.clip=Api.read(getContentResolver().openInputStream(u),10000000);
                    MediaMetadataRetriever r=new MediaMetadataRetriever();
                    try{
                        r.setDataSource(this,u);
                        long duration=Long.parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
                        if(duration<=0||duration>11000)throw new IOException();
                        draft.bitmap=r.getScaledFrameAtTime(0,MediaMetadataRetriever.OPTION_CLOSEST_SYNC,1080,1080);
                    }finally{r.release();}
                }else if(type!=null&&type.startsWith("image/")){
                    byte[] source=Api.read(getContentResolver().openInputStream(u),20000000);
                    draft.bitmap=decode(source,1600);
                    int angle=new android.media.ExifInterface(new ByteArrayInputStream(source)).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION,1);
                    Matrix rotation=new Matrix();rotation.postRotate(angle==6?90:angle==8?270:angle==3?180:0);
                    draft.bitmap=Bitmap.createBitmap(draft.bitmap,0,0,draft.bitmap.getWidth(),draft.bitmap.getHeight(),rotation,true);
                }
            }finally{if(code==50)CaptureProvider.file(this,picked).delete();}
            Bitmap b=draft.bitmap;if(b==null)throw new IOException();
            int edge=Math.min(b.getWidth(),b.getHeight());
            draft.bitmap=Bitmap.createBitmap(b,(b.getWidth()-edge)/2,(b.getHeight()-edge)/2,edge,edge);
            draft.filtered=draft.bitmap;
            return draft;
        },draft->{
            status.setText("");
            if(draft.clip==null&&(pendingDual||pendingBooth!=null)){
                multiShots.add(draft.bitmap);
                int need=pendingDual?2:pendingBooth.slots;
                if(multiShots.size()<need){promptNextShot();return;}
                Bitmap[] arr=multiShots.toArray(new Bitmap[0]);
                draft.bitmap=pendingDual?Studio.composeDual(arr[0],arr[1],pendingDualLeft):Studio.composeBooth(pendingBooth,arr);
                draft.filtered=draft.bitmap;
                pendingBooth=null;pendingDual=false;multiShots.clear();
            }
            preview(draft);
        },e->status.setText("Chọn ảnh ≤ 20 MB hoặc MP4 ≤ 10 giây, 10 MB."));
    }
    void preview(Draft draft){
        ScrollView wrap=new ScrollView(this);
        LinearLayout form=box(false);form.setPadding(dp(14),dp(10),dp(14),dp(10));skin(form,settings().getInt("style",0));
        wrap.addView(form);
        Studio.CaptionStyle[] capStyle={Studio.CAPTION_STYLES[0]};
        final Set<String> recipients=new LinkedHashSet<>();
        EditText caption=input("Thêm một tin nhắn");
        caption.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(120)});
        VideoView clip=new VideoView(this);
        ImageView image=new ImageView(this);
        if(draft.clip!=null){
            clip.setVideoURI(draft.uri);clip.setMediaController(new MediaController(this));form.addView(clip,-1,dp(240));clip.start();
        }else{
            image.setScaleType(ImageView.ScaleType.CENTER_CROP);image.setImageBitmap(draft.filtered);
            bg(image,PANEL,24);image.setClipToOutline(true);form.addView(image,dp(250),dp(250));
            // Quick Filter & Color Filter Strip (DIGICAM, POINT & SHOOT, NOIR, DISPOSABLE, FISHEYE, Meitu/Xingtu)
            HorizontalScrollView fScroll=new HorizontalScrollView(this);fScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout fRow=box(true);fScroll.addView(fRow);
            for(Studio.Filter f:Studio.QUICK_FILTERS){
                TextView chip=button(f.name,()->{draft.filtered=Studio.applyFilter(draft.bitmap,f);image.setImageBitmap(draft.filtered);});
                chip.setTextSize(12);fRow.addView(chip);
            }
            fRow.addView(button("✨ Bộ lọc AI",()->{
                String[] fn=new String[Studio.COLOR_PRESETS.length];
                for(int i=0;i<Studio.COLOR_PRESETS.length;i++)fn[i]=Studio.COLOR_PRESETS[i].name;
                new AlertDialog.Builder(this).setTitle("Bộ lọc màu Meitu & Xingtu").setItems(fn,(dd,idx)->{
                    draft.filtered=Studio.applyFilter(draft.bitmap,Studio.COLOR_PRESETS[idx]);image.setImageBitmap(draft.filtered);
                }).show();
            }));
            form.addView(fScroll,-1,-2);
        }
        LinearLayout capRow=box(true);flex(capRow,caption);
        capRow.addView(button("Aa+",()->openCaptionStudio(caption,capStyle)));
        form.addView(capRow,-1,-2);
        // Recipient Selector Bar ("Tất cả" + Friends)
        HorizontalScrollView rScroll=new HorizontalScrollView(this);rScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout rRow=box(true);rScroll.addView(rRow);
        Runnable[] refreshRecip=new Runnable[1];
        refreshRecip[0]=()->{
            rRow.removeAllViews();
            TextView allBtn=button(recipients.isEmpty()?"✓ Tất cả":"Tất cả",()->{recipients.clear();refreshRecip[0].run();});
            if(recipients.isEmpty())allBtn.setTextColor(GOLD);
            rRow.addView(allBtn);
            for(Map.Entry<String,String> en:names.entrySet()){
                String fid=en.getKey(),fname=en.getValue();
                if(fid.equals(api.uid))continue;
                boolean on=recipients.contains(fid);
                TextView fb=button((on?"✓ ":"")+fname,()->{if(on)recipients.remove(fid);else recipients.add(fid);refreshRecip[0].run();});
                if(on)fb.setTextColor(GOLD);
                rRow.addView(fb);
            }
        };
        refreshRecip[0].run();
        form.addView(rScroll,-1,-2);
        new AlertDialog.Builder(this).setTitle("Gửi đến...").setView(wrap).setNegativeButton("Hủy",null)
            .setPositiveButton("➤ Gửi",(d,i)->{
                String raw=caption.getText().toString().trim();
                String finalText=raw.isEmpty()?"":(!capStyle[0].prefix.isEmpty()&&!raw.startsWith(capStyle[0].prefix)?capStyle[0].prefix+raw:raw);
                publish(draft,finalText,new ArrayList<>(recipients),capStyle[0].textColor,capStyle[0].bgColors);
            })
            .setOnDismissListener(d->clip.stopPlayback()).show();
    }
    void openCaptionStudio(EditText caption,Studio.CaptionStyle[] capStyle){
        ArrayList<String> items=new ArrayList<>();
        ArrayList<Runnable> actions=new ArrayList<>();
        for(Studio.CaptionStyle st:Studio.CAPTION_STYLES){
            items.add(st.title);
            actions.add(()->capStyle[0]=st);
        }
        for(String[] song:Studio.SPOTIFY_SONGS){
            items.add("🎧 "+song[0]);
            actions.add(()->{capStyle[0]=new Studio.CaptionStyle("Nhạc","#FFFFFF",new String[]{song[1],song[2]},"🎵 ");caption.setText(song[0]);});
        }
        for(String line:Studio.TREND_CAPTIONS){
            items.add("💬 "+line);
            actions.add(()->{capStyle[0]=Studio.CAPTION_STYLES[1];caption.setText(line);});
        }
        for(Map.Entry<String,String> en:names.entrySet()){
            if(en.getKey().equals(api.uid))continue;
            String tag="@"+en.getValue();
            items.add("🏷️ Tag "+tag);
            actions.add(()->{
                String cur=caption.getText().toString().trim();
                caption.setText(cur.isEmpty()?tag:cur+" "+tag);
                capStyle[0]=Studio.CAPTION_STYLES[1];
            });
        }
        new AlertDialog.Builder(this).setTitle("Chú thích động").setItems(items.toArray(new String[0]),(d,i)->actions.get(i).run()).show();
    }
    void publish(Draft draft,String caption,List<String> recipients,String textColor,String[] bgColors){
        if(writing)return;
        writing=true;status.setText("Đang đăng…");
        job(()->{
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            Bitmap src=draft.filtered!=null?draft.filtered:draft.bitmap;
            if(!src.compress(Bitmap.CompressFormat.WEBP,85,out))throw new IOException();
            JSONObject payload=api.upload(out.toByteArray(),false);
            if(draft.clip!=null)payload.put("video_url",api.upload(draft.clip,true).getString("video_url")).put("is_video",true);
            JSONArray overlays=new JSONArray(),cols=new JSONArray(),recips=new JSONArray();
            if(bgColors!=null)for(String c:bgColors)cols.put(c);
            if(recipients!=null)for(String r:recipients)recips.put(r);
            if(!caption.isEmpty())overlays.put(obj("overlay_id","caption:standard","overlay_type","caption","alt_text",caption,"data",obj("type","standard","text",caption,"text_color",textColor==null?"#FFFFFFE6":textColor,"max_lines",4,"background",obj("material_blur","regular","colors",cols))));
            api.call("postMomentV2",payload.put("analytics",obj()).put("recipients",recips).put("overlays",overlays));
            for(int pass=0;pass<3;pass++){
                Thread.sleep(1000L*(pass+1));
                JSONArray docs=api.page("history/"+Uri.encode(api.uid)+"/entries","date","").optJSONArray("documents");
                if(docs!=null)for(int i=0;i<docs.length();i++){
                    JSONObject d=Api.decode(docs.getJSONObject(i).optJSONObject("fields")),m=d.optJSONObject("moment");if(m==null)m=d;
                    if(api.uid.equals(uid(m).isEmpty()?uid(d):uid(m))&&same(thumb(m),thumb(payload))&&(draft.clip==null||same(movie(m),movie(payload))))return true;
                }
            }
            throw new IOException();
        },x->{writing=false;open(0);toast("Đã đăng lên Locket.");},e->{writing=false;status.setText("Chưa xác nhận được. Kiểm tra lịch sử trước khi đăng lại.");});
    }
    static boolean same(String a,String b){
        return !a.isEmpty()&&!b.isEmpty()&&Objects.equals(Uri.parse(a).getLastPathSegment(),Uri.parse(b).getLastPathSegment());
    }
}
