package io.github.outlandishdal.familyplanner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Opens the planner when the TV starts, if that was switched on (installer, or "--ez boot true"). */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (!MainActivity.openOnBoot(c)) return;
        Intent a = new Intent(c, MainActivity.class);
        a.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(a); } catch (Exception e) { /* not allowed on this TV: opens from its tile instead */ }
    }
}
