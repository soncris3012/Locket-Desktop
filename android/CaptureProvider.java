package com.soncris3012.sona;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

public final class CaptureProvider extends ContentProvider {
    public boolean onCreate(){return true;}
    static File file(Context c,Uri u){
        if(u==null||!u.getPath().matches("/[0-9a-f-]{36}\\.jpg"))throw new SecurityException();
        return new File(c.getCacheDir(),u.getLastPathSegment());
    }
    public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        return ParcelFileDescriptor.open(file(getContext(),uri),ParcelFileDescriptor.parseMode(mode));
    }
    public String getType(Uri uri){return "image/jpeg";}
    public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
        File f=file(getContext(),uri);
        MatrixCursor c=new MatrixCursor(projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection);
        MatrixCursor.RowBuilder row=c.newRow();
        for(String col:c.getColumnNames())row.add(OpenableColumns.SIZE.equals(col)?f.length():OpenableColumns.DISPLAY_NAME.equals(col)?f.getName():null);
        return c;
    }
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
    public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
