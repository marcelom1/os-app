package io.github.marcelom1.ordens;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Bloqueia de novo se o app ficou em segundo plano por mais que isso. */
    private static final long TEMPO_BLOQUEIO_MS = 60_000;
    private static final int AUTENTICADORES =
        BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    /** Voltando de uma tela do próprio app (ex.: Emissor): não pede biometria de novo. */
    static volatile boolean voltarSemBloqueio = false;

    private long saiuEm = 0;
    private boolean bloqueado = false, autenticando = false, pedirAuto = false;
    private View capa;
    private OnBackPressedCallback voltarBloqueado;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AtualizadorPlugin.class);
        registerPlugin(EmissorPlugin.class);
        registerPlugin(BiometriaPlugin.class);
        registerPlugin(VozPlugin.class);
        registerPlugin(CopiadoPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        criarCapa();
        voltarBloqueado = new OnBackPressedCallback(false) {
            @Override public void handleOnBackPressed() { moveTaskToBack(true); }
        };
        getOnBackPressedDispatcher().addCallback(this, voltarBloqueado);
        aplicarPrivacidadeRecentes();
        if (bloqueioAtivo()) bloquear();
    }

    @Override
    public void onStart() {
        super.onStart();
        if (autenticando) return;
        if (voltarSemBloqueio) { voltarSemBloqueio = false; saiuEm = 0; return; }
        if (saiuEm > 0 && SystemClock.elapsedRealtime() - saiuEm > TEMPO_BLOQUEIO_MS && bloqueioAtivo()) bloquear();
        saiuEm = 0;
    }

    @Override
    public void onResume() {
        super.onResume();
        if (bloqueado && pedirAuto && !autenticando) { pedirAuto = false; pedirDesbloqueio(); }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (!autenticando && !bloqueado) saiuEm = SystemClock.elapsedRealtime();
    }

    // ---------- Preferência ----------
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("seguranca", MODE_PRIVATE); }

    static boolean disponivel(Context c) {
        return BiometricManager.from(c).canAuthenticate(AUTENTICADORES) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    /** Ligado por padrão; só bloqueia se o celular tiver digital/rosto/PIN configurado. */
    boolean bloqueioAtivo() { return prefs(this).getBoolean("ativo", true) && disponivel(this); }

    void aplicarPrivacidadeRecentes() {
        // Esconde o conteúdo na tela de apps recentes (Android 13+)
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!bloqueioAtivo());
    }

    // ---------- Tela de bloqueio ----------
    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private void criarCapa() {
        FrameLayout f = new FrameLayout(this);
        f.setBackgroundColor(Color.parseColor("#7A3E65"));
        f.setClickable(true);       // não deixa tocar no app por trás
        f.setFocusable(true);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        TextView cad = new TextView(this);
        cad.setText("🔒");
        cad.setTextSize(TypedValue.COMPLEX_UNIT_SP, 56);
        cad.setGravity(Gravity.CENTER);
        TextView nome = new TextView(this);
        nome.setText("Ordens de Serviço");
        nome.setTextColor(Color.WHITE);
        nome.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        nome.setGravity(Gravity.CENTER);
        nome.setPadding(0, dp(12), 0, dp(28));
        Button b = new Button(this);
        b.setText("Desbloquear");
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setTextColor(Color.parseColor("#7A3E65"));
        b.setBackgroundColor(Color.WHITE);
        b.setPadding(dp(28), dp(10), dp(28), dp(10));
        b.setOnClickListener(v -> pedirDesbloqueio());
        col.addView(cad);
        col.addView(nome);
        col.addView(b, new LinearLayout.LayoutParams(-2, -2));
        f.addView(col, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));
        f.setVisibility(View.GONE);
        addContentView(f, new ViewGroup.LayoutParams(-1, -1));
        capa = f;
    }

    private void bloquear() {
        bloqueado = true;
        pedirAuto = true;
        capa.setVisibility(View.VISIBLE);
        capa.bringToFront();
        voltarBloqueado.setEnabled(true);
    }

    private void desbloquear() {
        bloqueado = false;
        capa.setVisibility(View.GONE);
        voltarBloqueado.setEnabled(false);
    }

    private void pedirDesbloqueio() {
        autenticar("Desbloquear Ordens", this::desbloquear, null);
    }

    /** Mostra a digital/rosto (ou PIN do celular). Chamar na thread principal. */
    void autenticar(String titulo, Runnable ok, Runnable falhou) {
        if (autenticando) return;
        autenticando = true;
        BiometricPrompt p = new BiometricPrompt(this, ContextCompat.getMainExecutor(this),
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                    autenticando = false;
                    ok.run();
                }
                @Override
                public void onAuthenticationError(int codigo, CharSequence msg) {
                    autenticando = false;
                    if (falhou != null) falhou.run();
                }
            });
        p.authenticate(new BiometricPrompt.PromptInfo.Builder()
            .setTitle(titulo)
            .setSubtitle("Use a digital, o rosto ou o PIN do celular")
            .setAllowedAuthenticators(AUTENTICADORES)
            .build());
    }
}
