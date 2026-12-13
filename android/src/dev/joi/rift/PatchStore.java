package dev.joi.rift;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.*;

final class PatchStore {
    interface Progress { void show(String text, int percent); }
    interface Remote { InputStream open(String path) throws Exception; }
    private static final String REMOTE = "https://raw.githubusercontent.com/sunantongsan/cockro2/main/play/";
    private static final long LIMIT = 32L * 1024 * 1024;
    private final Context ctx;
    private final File root;
    private final SharedPreferences prefs;
    private final JSONObject bundled;
    private volatile File active;
    private int revision;

    PatchStore(Context ctx) throws Exception {
        this.ctx = ctx;
        root = new File(ctx.getFilesDir(), "content");
        if (!root.isDirectory() && !root.mkdirs()) throw new IOException("cache");
        prefs = ctx.getSharedPreferences("desert-patches", Context.MODE_PRIVATE);
        bundled = json(ctx.getAssets().open("patch.json"));
        revision = bundled.getInt("revision");
        int cached = prefs.getInt("revision", 0);
        File folder = new File(root, "r"+cached);
        if (cached > revision && new File(folder,"patch.json").isFile()) {
            JSONObject prior = json(new FileInputStream(new File(folder,"patch.json")));
            if (prior.getInt("minEngine")<=2 && prior.getInt("revision")==cached) {
                active=folder;
                revision=cached;
            }
        }
    }
    int revision(){return revision;}
    static boolean assetPath(String path) {
        return path.matches("(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\\.(?:html|js|css|webp|png|jpg|json|ogg|mp3|woff2)");
    }
    InputStream open(String path) throws IOException {
        if (!assetPath(path)) throw new FileNotFoundException();
        return active==null ? ctx.getAssets().open(path) : new FileInputStream(new File(active,path));
    }
    private static JSONObject json(InputStream source) throws Exception {
        try(InputStream in=source;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[4096];int n;
            while((n=in.read(buf))!=-1){if(out.size()+n>256*1024)throw new IOException("manifest");out.write(buf,0,n);}
            return new JSONObject(out.toString("UTF-8"));
        }
    }
    static InputStream network(String path) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(REMOTE+path+(path.equals("patch.json")?"?check="+System.currentTimeMillis():"")).openConnection();
        c.setConnectTimeout(3000);c.setReadTimeout(5000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
        try {
            if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
            return new FilterInputStream(c.getInputStream()){
                @Override public void close() throws IOException {try{super.close();}finally{c.disconnect();}}
            };
        }catch(Exception e){c.disconnect();throw e;}
    }
    void update(Remote remote, Progress progress) throws Exception {
        JSONObject next=json(remote.open("patch.json"));
        int rev=next.getInt("revision");
        if(rev<=revision)return;
        progress.show("พบแพตช์ใหม่ "+rev,0);
        if(next.getInt("minEngine")>2)throw new IOException("engine");
        JSONArray list=next.getJSONArray("files");
        Set<String> paths=new HashSet<>();long total=0;
        for(int i=0;i<list.length();i++){
            JSONObject f=list.getJSONObject(i);String path=f.getString("path");long n=f.getLong("bytes");
            if(!assetPath(path)||path.equals("patch.json")||!paths.add(path)||n<1||n>LIMIT||!f.getString("sha256").matches("[0-9a-f]{64}"))throw new IOException("invalid file");
            total+=n;if(total>LIMIT)throw new IOException("size");
        }
        if(!paths.containsAll(Arrays.asList("index.html","game.css","game.js","defense.js")))throw new IOException("entry");
        File stage=new File(root,"staging");remove(stage);if(!stage.mkdir())throw new IOException("staging");
        try {
            long done=0;
            for(int i=0;i<list.length();i++){
                JSONObject f=list.getJSONObject(i);String path=f.getString("path");
                File dest=new File(stage,path);File dir=dest.getParentFile();
                if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("folder");
                boolean reused=false;
                try{copy(open(path),dest,f,done,total,progress,false);reused=true;}catch(IOException ignored){}
                if(!reused)copy(remote.open(path+"?revision="+rev),dest,f,done,total,progress,true);
                done+=f.getLong("bytes");
                progress.show("ติดตั้งแพตช์ "+rev+" · "+kb(done)+" / "+kb(total),(int)(done*100/total));
            }
            try(FileOutputStream out=new FileOutputStream(new File(stage,"patch.json"))){out.write(next.toString().getBytes("UTF-8"));out.getFD().sync();}
            File target=new File(root,"r"+rev);remove(target);
            if(!stage.renameTo(target)||!prefs.edit().putInt("revision",rev).commit())throw new IOException("activate");
            File old=active;active=target;revision=rev;if(old!=null)remove(old);
        }finally{remove(stage);}
    }
    private static void copy(InputStream source, File dest, JSONObject f,long done,long total,Progress progress,boolean download) throws Exception {
        long expected=f.getLong("bytes"),seen=0;MessageDigest sha=MessageDigest.getInstance("SHA-256");
        try(InputStream in=source;FileOutputStream out=new FileOutputStream(dest)){
            byte[] buf=new byte[16384];int n;int last=-1;
            while((n=in.read(buf))!=-1){
                seen+=n;if(seen>expected)throw new IOException("size");sha.update(buf,0,n);out.write(buf,0,n);
                int pct=(int)((done+seen)*100/total);
                if(download&&pct!=last){progress.show("กำลังดาวน์โหลดแพตช์ · "+kb(done+seen)+" / "+kb(total),pct);last=pct;}
            }
            if(seen!=expected)throw new IOException("short file");
            StringBuilder hex=new StringBuilder();for(byte b:sha.digest())hex.append(String.format(Locale.US,"%02x",b&255));
            if(!f.getString("sha256").equals(hex.toString()))throw new IOException("checksum");
            out.getFD().sync();
        }
    }
    static String kb(long n){return n<1024*1024?String.format(Locale.US,"%.0f KB",n/1024.0):String.format(Locale.US,"%.1f MB",n/1048576.0);}
    private static void remove(File f){
        if(f==null||!f.exists())return;
        if(f.isDirectory()){File[] children=f.listFiles();if(children!=null)for(File p:children)remove(p);}
        f.delete();
    }
}
