package studio.flint.mobile;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.*;

/** Scoped storage: publish only complete exports, without broad storage permission. */
final class GalleryExport {
    static boolean supported(String mime) {
        return Build.VERSION.SDK_INT >= 29 && ("video/mp4".equals(mime)
            || "video/webm".equals(mime) || "image/png".equals(mime) || "audio/wav".equals(mime));
    }
    static Uri begin(ContentResolver resolver,String name,String mime) throws IOException {
        if(!supported(mime))throw new IOException("Direct media export unavailable");
        Uri collection;
        String folder;
        if(mime.startsWith("video/")) {
            collection=MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            folder=Environment.DIRECTORY_MOVIES;
        } else if(mime.startsWith("image/")) {
            collection=MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            folder=Environment.DIRECTORY_PICTURES;
        } else {
            collection=MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            folder=Environment.DIRECTORY_MUSIC;
        }
        ContentValues values=new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME,name);
        values.put(MediaStore.MediaColumns.MIME_TYPE,mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH,folder+"/Flint Studio");
        values.put(MediaStore.MediaColumns.IS_PENDING,1);
        Uri uri=resolver.insert(collection,values);
        if(uri==null)throw new IOException("Cannot create media export");
        return uri;
    }
    static void publish(ContentResolver resolver,Uri uri) throws IOException {
        ContentValues values=new ContentValues();
        values.put(MediaStore.MediaColumns.IS_PENDING,0);
        if(resolver.update(uri,values,null,null)!=1)throw new IOException("Cannot publish media export");
    }
    static void discard(ContentResolver resolver,Uri uri) {
        if(uri!=null)try{resolver.delete(uri,null,null);}catch(RuntimeException ignored){}
    }
    static void copy(ContentResolver resolver,File file,String name,String mime) throws IOException {
        Uri uri=begin(resolver,name,mime);
        boolean done=false;
        try {
            try(InputStream in=new FileInputStream(file);OutputStream out=resolver.openOutputStream(uri,"wt")){
                if(out==null)throw new IOException("Cannot open media destination");
                byte[] buffer=new byte[128*1024];int n;
                while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
                out.flush();
            }
            publish(resolver,uri);done=true;
        }finally{if(!done)discard(resolver,uri);}
    }
}
