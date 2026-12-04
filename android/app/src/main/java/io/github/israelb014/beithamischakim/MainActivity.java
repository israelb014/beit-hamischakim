package io.github.israelb014.beithamischakim;

import android.os.Bundle;
import android.view.KeyEvent;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        // Safety net, registered BEFORE the Capacitor App plugin's own callback (which is added during
        // super.onCreate and therefore runs first). If that plugin ever fails to load, "Back" still never
        // closes the app: it is forwarded to the game as a "backbutton" event instead.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                try { bridge.triggerJSEvent("backbutton", "document"); } catch (Exception ignored) {}
            }
        });
        super.onCreate(savedInstanceState);
        // TV: sounds must work even if nobody ever touched the screen (remote / gamepad only)
        try { this.bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false); } catch (Exception ignored) {}
    }

    // Some remotes send ESCAPE instead of BACK; Android would otherwise ignore it.
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_ESCAPE) {
            if (event.getAction() == KeyEvent.ACTION_UP) getOnBackPressedDispatcher().onBackPressed();
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
