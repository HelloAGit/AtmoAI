package com.helloagit.atmoai;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import com.google.android.gms.tasks.Task;
import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.FirebaseFirestoreSettings;
import com.google.firebase.firestore.ListenerRegistration;
import com.google.firebase.firestore.MemoryCacheSettings;
import com.google.firebase.firestore.Query;
import com.google.firebase.firestore.QueryDocumentSnapshot;
import java.util.HashMap;
import java.util.Map;

/** Native Firebase starter. Photo analysis and hybrid inference remain in development. */
public final class MainActivity extends Activity {
    private FirebaseAuth auth;
    private FirebaseFirestore db;
    private LinearLayout layout;
    private LinearLayout history;
    private TextView status;
    private ListenerRegistration subscription;
    private final FirebaseAuth.AuthStateListener authListener = ignored -> render();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FirebaseApp.initializeApp(this);
        auth = FirebaseAuth.getInstance();
        db = FirebaseFirestore.getInstance();
        // Private observations aren't persisted to a shared device's disk cache.
        db.setFirestoreSettings(new FirebaseFirestoreSettings.Builder()
            .setLocalCacheSettings(MemoryCacheSettings.newBuilder().build()).build());
        render();
    }
    @Override protected void onStart() { super.onStart(); auth.addAuthStateListener(authListener); }
    @Override protected void onStop() {
        auth.removeAuthStateListener(authListener);
        if (subscription != null) { subscription.remove(); subscription = null; }
        super.onStop();
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private TextView text(String value, int size) {
        TextView view = new TextView(this); view.setText(value); view.setTextSize(size);
        view.setPadding(0, dp(8), 0, dp(8)); layout.addView(view); return view;
    }
    private EditText input(String label, int type, int max) {
        text(label, 16);
        EditText field = new EditText(this); field.setContentDescription(label);
        field.setInputType(type); field.setSingleLine(true);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)});
        layout.addView(field); return field;
    }
    private Button button(String label, View.OnClickListener action) {
        Button b = new Button(this); b.setText(label); b.setOnClickListener(action);
        layout.addView(b); return b;
    }
    private void render() {
        if (isFinishing() || isDestroyed()) return;
        if (subscription != null) { subscription.remove(); subscription = null; }
        ScrollView scroll = new ScrollView(this);
        layout = new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(dp(24),dp(24),dp(24),dp(24));
        scroll.addView(layout); setContentView(scroll);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom()); return insets;
        });
        text("AtmoAI", 30);
        text("Private atmospheric observation notes", 18);
        status = text("",16); status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        if (auth.getCurrentUser() == null) {
            EditText email = input("Email",InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,254);
            EditText password = input("Password",InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD,128);
            password.setSaveEnabled(false);
            button("Sign in", v -> {
                if (email.getText().toString().trim().isEmpty() || password.length() == 0) {status.setText("Enter your email and password.");return;}
                run(auth.signInWithEmailAndPassword(email.getText().toString().trim(),password.getText().toString()),"Signed in.");
                password.setText("");
            });
            button("Create account", v -> {
                if (email.getText().toString().trim().isEmpty() || password.length() < 6) {status.setText("Enter an email and a password of at least six characters.");return;}
                run(auth.createUserWithEmailAndPassword(email.getText().toString().trim(),password.getText().toString()),"Account created.");
                password.setText("");
            });
            button("Send password-reset email", v -> {
                if (email.getText().toString().trim().isEmpty()) {status.setText("Enter your email address first.");return;}
                run(auth.sendPasswordResetEmail(email.getText().toString().trim()),"If this address has an account, a password-reset email will arrive shortly.");
            });
            text("Firebase handles your password. Sign-in persists on this device until you sign out.",16);
        } else {
            String uid = auth.getCurrentUser().getUid();
            text("Signed in: " + auth.getCurrentUser().getEmail(),16);
            button("Sign out",v -> { auth.signOut(); render(); });
            text("Save a manual observation",22);
            text("These are your own notes, not image-analysis or sensor measurements. Saving sends the entered fields to your private Firestore account. No photograph or GPS is collected.",16);
            EditText title = input("Observation title",InputType.TYPE_CLASS_TEXT,120);
            EditText cover = input("Cloud cover estimate (%) — optional",InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL,8);
            EditText temperature = input("Temperature (°C) — optional",InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL | InputType.TYPE_NUMBER_FLAG_SIGNED,8);
            button("Save note to Firestore",v -> {
                try {
                    if (title.getText().toString().trim().isEmpty()) throw new IllegalArgumentException("Enter a title.");
                    Map<String,Object> note = new HashMap<>();
                    note.put("ownerUid",uid); note.put("title",title.getText().toString().trim());
                    note.put("createdAt",FieldValue.serverTimestamp());
                    note.put("cloudCoverPct",optionalNumber(cover,0,100));
                    note.put("temperatureC",optionalNumber(temperature,-100,70));
                    note.put("scattering","User-entered note; not image analysis");
                    run(db.collection("users").document(uid).collection("observations").add(note),"Note saved.");
                } catch (IllegalArgumentException e) { status.setText(e.getMessage()); }
            });
            text("Saved observations (latest 50)",22);
            history = new LinearLayout(this); history.setOrientation(LinearLayout.VERTICAL);layout.addView(history);
            subscription = db.collection("users").document(uid).collection("observations")
                .orderBy("createdAt", Query.Direction.DESCENDING).limit(50)
                .addSnapshotListener((snapshot,error) -> {
                    if (auth.getCurrentUser() == null || !uid.equals(auth.getCurrentUser().getUid())) return;
                    history.removeAllViews();
                    if (error != null) {status.setText("Unable to load history. Check your connection and access.");return;}
                    if (snapshot == null || snapshot.isEmpty()) {
                        TextView empty = new TextView(this);empty.setText("No saved observations yet.");history.addView(empty);return;
                    }
                    for (QueryDocumentSnapshot doc : snapshot) {
                        TextView row = new TextView(this);row.setTextSize(16);row.setPadding(0,dp(12),0,dp(6));
                        row.setText(doc.getString("title")+"\nCloud cover: "+value(doc.get("cloudCoverPct"))+"% · Temperature: "+value(doc.get("temperatureC"))+" °C\n"+value(doc.get("scattering")));
                        history.addView(row);
                        Button delete = new Button(this);delete.setText("Delete " + doc.getString("title"));
                        delete.setOnClickListener(v -> run(doc.getReference().delete(),"Note deleted."));history.addView(delete);
                    }
                });
        }
        button("Open AtmoAI web studio", v -> startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://atmo-ai.web.app"))));
        text("This native starter provides accounts and notes. Native photo analysis, on-device AI and cloud AI are not implemented.",16);
    }
    private String value(Object value) {return value == null ? "Unavailable" : String.valueOf(value);}
    private Double optionalNumber(EditText field,double min,double max) {
        String raw = field.getText().toString().trim();if (raw.isEmpty()) return null;
        try {
            double value=Double.parseDouble(raw);
            if (!Double.isFinite(value) || value < min || value > max) throw new NumberFormatException();return value;
        } catch (NumberFormatException e) {throw new IllegalArgumentException("Enter a number between "+min+" and "+max+".");}
    }
    private void setBusy(boolean busy) {
        for(int i=0;i<layout.getChildCount();i++) {
            View child=layout.getChildAt(i);if(child instanceof Button)child.setEnabled(!busy);
        }
    }
    private void run(Task<?> task,String success) {
        setBusy(true);status.setText("Working…");
        task.addOnCompleteListener(this,result -> {
            setBusy(false);
            status.setText(result.isSuccessful()?success:"Request failed. Check your credentials, password policy, connection or permissions and try again.");
        });
    }
}
