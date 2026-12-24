package com.soncris3012.sona;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.IBinder;
import android.widget.Toast;

public final class MainActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("https://sona-moments.vercel.app/#auth"));
        open.addCategory(Intent.CATEGORY_BROWSABLE);
        // Custom Tabs when available. Other browsers handle the HTTPS link normally.
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", (IBinder) null);
        open.putExtras(extras);
        open.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xff211729);
        try {
            startActivity(open);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Cần trình duyệt để mở Sona.", Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
