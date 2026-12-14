package io.github.marcelom1.ordens;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.content.SharedPreferences;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import android.widget.PopupMenu;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.graphics.Bitmap;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Navegador do Emissor Nacional (NFS-e) dentro do app.
 * Fase 1: a pessoa entra com o gov.br e usa o site normalmente; o botão "Capturar" registra a estrutura
 * de cada tela (campos e rótulos, nunca senhas) para depois programarmos o preenchimento automático.
 */
public class EmissorActivity extends AppCompatActivity {

    private WebView web;
    private Button btEnviar;
    private ProgressBar barra;
    private TextView titulo;
    private LinearLayout aviso;
    private SwipeRefreshLayout puxar;
    /** false quando o dedo começou dentro de uma área do site que está rolada (aí puxar rola, não recarrega). */
    private volatile boolean noTopo = true;

    /** Único método exposto ao site: avisa se o toque começou numa área rolada. */
    public class Toque {
        @JavascriptInterface public void topo(boolean v) { noTopo = v; }
    }
    private static final String JS_TOQUE =
        "(function(){if(window.__ordensToque)return;window.__ordensToque=1;" +
        "document.addEventListener('touchstart',function(e){var el=e.target,t=true;" +
        "while(el&&el.nodeType===1){if(el.scrollTop>0){t=false;break;}el=el.parentElement;}" +
        "try{OrdensToque.topo(t);}catch(x){}},{passive:true,capture:true});})();";
    private TextView avisoTexto;
    private final ArrayList<String> logs = new ArrayList<>();
    private String uaPadrao;
    private SharedPreferences prefs;
    private static final String INICIO = "https://www.nfse.gov.br/EmissorNacional/";

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private Button botao(String texto) {
        Button b = new Button(this);
        b.setText(texto);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setBackgroundColor(Color.TRANSPARENT);
        b.setPadding(dp(10), 0, dp(10), 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        return b;
    }

    private static boolean pastaSeparada = false;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        // Roda em processo próprio (":emissor") com dados de navegador SEPARADOS do app principal:
        // cookies/armazenamento do gov.br nunca se misturam com o login Google do app,
        // e "Sair do gov.br" pode apagar tudo daqui sem deslogar o app.
        if (Build.VERSION.SDK_INT >= 28 && !pastaSeparada) {
            try { WebView.setDataDirectorySuffix("emissor"); } catch (Exception ignorado) { }
            pastaSeparada = true;
        }
        int roxo = Color.parseColor("#7A3E65");

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setBackgroundColor(roxo);

        LinearLayout topo = new LinearLayout(this);
        topo.setOrientation(LinearLayout.HORIZONTAL);
        topo.setGravity(Gravity.CENTER_VERTICAL);
        topo.setMinimumHeight(dp(52));

        Button voltar = botao("‹ App");
        voltar.setOnClickListener(v -> finish());
        titulo = new TextView(this);
        titulo.setText("Emissor Nacional");
        titulo.setTextColor(Color.WHITE);
        titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        titulo.setSingleLine(true);
        titulo.setEllipsize(android.text.TextUtils.TruncateAt.END);
        Button recarregar = botao("⟳");
        recarregar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        recarregar.setOnClickListener(v -> recarregar());
        Button capturar = botao("📋 Capturar");
        capturar.setOnClickListener(v -> capturar());
        btEnviar = botao("Enviar (0)");
        btEnviar.setOnClickListener(v -> enviar());
        btEnviar.setOnLongClickListener(v -> { limpar(); return true; });
        Button mais = botao("⋮");
        mais.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        mais.setOnClickListener(this::menu);

        topo.addView(voltar, new LinearLayout.LayoutParams(-2, -1));
        topo.addView(titulo, new LinearLayout.LayoutParams(0, -2, 1f));
        topo.addView(recarregar, new LinearLayout.LayoutParams(-2, -1));
        topo.addView(capturar, new LinearLayout.LayoutParams(-2, -1));
        topo.addView(btEnviar, new LinearLayout.LayoutParams(-2, -1));
        topo.addView(mais, new LinearLayout.LayoutParams(-2, -1));

        barra = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        barra.setMax(100);

        // Aviso quando o site dá erro (fora do ar, 403, sem internet...)
        aviso = new LinearLayout(this);
        aviso.setOrientation(LinearLayout.HORIZONTAL);
        aviso.setGravity(Gravity.CENTER_VERTICAL);
        aviso.setBackgroundColor(Color.parseColor("#FFF3CD"));
        aviso.setPadding(dp(12), dp(6), dp(6), dp(6));
        avisoTexto = new TextView(this);
        avisoTexto.setTextColor(Color.parseColor("#5C4400"));
        avisoTexto.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        Button deNovo = botao("Tentar de novo");
        deNovo.setTextColor(Color.parseColor("#7A3E65"));
        deNovo.setOnClickListener(v -> recarregar());
        Button inicio = botao("Início");
        inicio.setTextColor(Color.parseColor("#7A3E65"));
        inicio.setOnClickListener(v -> { aviso.setVisibility(View.GONE); web.loadUrl(INICIO); });
        aviso.addView(avisoTexto, new LinearLayout.LayoutParams(0, -2, 1f));
        aviso.addView(deNovo, new LinearLayout.LayoutParams(-2, -2));
        aviso.addView(inicio, new LinearLayout.LayoutParams(-2, -2));
        aviso.setVisibility(View.GONE);

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);

        raiz.addView(topo, new LinearLayout.LayoutParams(-1, -2));
        raiz.addView(barra, new LinearLayout.LayoutParams(-1, dp(3)));
        raiz.addView(aviso, new LinearLayout.LayoutParams(-1, -2));
        // Puxar para baixo (no topo da página) recarrega
        puxar = new SwipeRefreshLayout(this);
        puxar.addView(web, new ViewGroup.LayoutParams(-1, -1));
        puxar.setColorSchemeColors(roxo);
        puxar.setDistanceToTriggerSync(dp(140));          // precisa puxar bem, para não recarregar sem querer
        puxar.setOnChildScrollUpCallback((pai, filho) -> web.getScrollY() > 0 || !noTopo);
        web.addJavascriptInterface(new Toque(), "OrdensToque");
        puxar.setOnRefreshListener(this::recarregar);
        raiz.addView(puxar, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(raiz);

        // Android 15+: o app desenha atrás das barras do sistema; deixa espaço para elas e para o teclado
        ViewCompat.setOnApplyWindowInsetsListener(raiz, (v, ins) -> {
            Insets s = ins.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            v.setPadding(s.left, s.top, s.right, s.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);
        ws.setJavaScriptCanOpenWindowsAutomatically(true);
        prefs = getSharedPreferences("emissor", MODE_PRIVATE);
        uaPadrao = ws.getUserAgentString();
        aplicarModo();
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap icone) {
                aviso.setVisibility(View.GONE);
            }
            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse resp) {
                if (req.isForMainFrame() && resp.getStatusCode() >= 400)
                    mostrarErro("⚠️ O site deu erro (" + resp.getStatusCode() + "). Pode estar fora do ar.");
            }
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError erro) {
                if (req.isForMainFrame())
                    mostrarErro("⚠️ Não consegui abrir a página. Verifique a internet ou se o site está fora do ar.");
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                puxar.setRefreshing(false);
                view.evaluateJavascript(JS_TOQUE, null);
                if (view.getTitle() != null && !view.getTitle().isEmpty()) titulo.setText(view.getTitle());
                CookieManager.getInstance().flush();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                // guarda os avisos/erros do site para diagnosticar problemas (vão junto na captura)
                if (logs.size() >= 150) logs.remove(0);
                logs.add(m.messageLevel() + " " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return false;
            }
            @Override
            public void onProgressChanged(WebView view, int p) {
                barra.setProgress(p);
                barra.setVisibility(p < 100 ? View.VISIBLE : View.INVISIBLE);
            }
        });
        web.setDownloadListener((url, ua, disposicao, mime, tamanho) -> baixar(url, ua, disposicao, mime));

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web.canGoBack()) web.goBack();
                else finish();
            }
        });

        atualizarContagem();
        String url = getIntent().getStringExtra("url");
        web.loadUrl(url != null ? url : INICIO);
    }

    private void mostrarErro(String msg) {
        puxar.setRefreshing(false);
        avisoTexto.setText(msg);
        aviso.setVisibility(View.VISIBLE);
    }

    private void recarregar() {
        aviso.setVisibility(View.GONE);
        String u = web.getUrl();
        // página de erro sem endereço (ex.: falha antes de carregar) → volta ao início
        if (u == null || u.isEmpty() || u.startsWith("about:") || u.startsWith("data:")) web.loadUrl(INICIO);
        else web.reload();
    }

    // ---------- Menu ⋮ ----------
    private void menu(View ancora) {
        PopupMenu m = new PopupMenu(this, ancora);
        m.getMenu().add(0, 1, 0, "Recarregar página");
        m.getMenu().add(0, 2, 1, "Versão de computador").setCheckable(true).setChecked(prefs.getBoolean("desktop", false));
        m.getMenu().add(0, 3, 2, "Sair do gov.br (apagar login)");
        m.setOnMenuItemClickListener(item -> {
            switch (item.getItemId()) {
                case 1: recarregar(); break;
                case 2:
                    prefs.edit().putBoolean("desktop", !prefs.getBoolean("desktop", false)).apply();
                    aplicarModo();
                    web.reload();
                    break;
                case 3: sair(); break;
            }
            return true;
        });
        m.show();
    }

    /** Versão de computador: finge ser um navegador de PC, o site mostra o menu completo em vez do ☰. */
    private void aplicarModo() {
        WebSettings ws = web.getSettings();
        if (prefs.getBoolean("desktop", false)) {
            String ua = uaPadrao.replaceAll("\\(Linux; Android[^)]*\\)", "(X11; Linux x86_64)")
                                .replace(" Mobile", "").replace("; wv", "");
            ws.setUserAgentString(ua);
        } else {
            ws.setUserAgentString(null);
        }
    }

    private void sair() {
        new AlertDialog.Builder(this)
            .setMessage("Sair do gov.br neste app? Vai precisar entrar de novo na próxima vez.")
            .setPositiveButton("Sair", (d, w) -> {
                CookieManager cm = CookieManager.getInstance();
                cm.removeAllCookies(ok -> {
                    cm.flush();
                    WebStorage.getInstance().deleteAllData();
                    web.clearCache(true);
                    web.clearHistory();
                    web.loadUrl(INICIO);
                    Toast.makeText(this, "Saiu do gov.br", Toast.LENGTH_SHORT).show();
                });
            })
            .setNegativeButton("Cancelar", null)
            .show();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();   // mantém o login do gov.br entre as aberturas
    }

    // ---------- Captura da estrutura das telas ----------
    private File arquivoCapturas() {
        File d = new File(getCacheDir(), "emissor");
        d.mkdirs();
        return new File(d, "capturas-emissor.json");
    }

    private JSONArray lerCapturas() {
        try {
            File f = arquivoCapturas();
            if (!f.exists()) return new JSONArray();
            return new JSONArray(new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private void atualizarContagem() {
        btEnviar.setText("Enviar (" + lerCapturas().length() + ")");
    }

    private String lerAsset(String nome) throws Exception {
        try (InputStream in = getAssets().open(nome)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    private void capturar() {
        String js;
        try {
            js = lerAsset("emissor-captura.js");
        } catch (Exception e) {
            Toast.makeText(this, "Erro: " + e.getMessage(), Toast.LENGTH_LONG).show();
            return;
        }
        web.evaluateJavascript(js, valor -> {
            try {
                Object v = new JSONTokener(valor).nextValue();     // vem como texto JSON entre aspas
                JSONObject tela = new JSONObject(v.toString());
                tela.put("console", new JSONArray(logs));
                JSONArray todas = lerCapturas();
                todas.put(tela);
                try (FileOutputStream out = new FileOutputStream(arquivoCapturas())) {
                    out.write(todas.toString().getBytes(StandardCharsets.UTF_8));
                }
                atualizarContagem();
                Toast.makeText(this, "Tela " + todas.length() + " capturada ✔", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Não consegui capturar: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        });
    }

    private void enviar() {
        if (lerCapturas().length() == 0) {
            Toast.makeText(this, "Nenhuma tela capturada ainda. Toque em 📋 Capturar em cada etapa.", Toast.LENGTH_LONG).show();
            return;
        }
        Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", arquivoCapturas());
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("application/json");
        i.putExtra(Intent.EXTRA_STREAM, uri);
        i.putExtra(Intent.EXTRA_SUBJECT, "Capturas do Emissor Nacional");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(i, "Enviar capturas"));
    }

    private void limpar() {
        new AlertDialog.Builder(this)
            .setMessage("Apagar as " + lerCapturas().length() + " telas capturadas?")
            .setPositiveButton("Apagar", (d, w) -> { arquivoCapturas().delete(); atualizarContagem(); })
            .setNegativeButton("Cancelar", null)
            .show();
    }

    // ---------- Downloads (ex.: PDF da nota) ----------
    private void baixar(String url, String ua, String disposicao, String mime) {
        if (url.startsWith("blob:") || url.startsWith("data:")) {
            Toast.makeText(this, "Este download ainda não funciona aqui dentro. Baixe pelo navegador.", Toast.LENGTH_LONG).show();
            return;
        }
        try {
            String nome = URLUtil.guessFileName(url, disposicao, mime);
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
            r.addRequestHeader("User-Agent", ua);
            r.setMimeType(mime);
            r.setTitle(nome);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nome);
            ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
            Toast.makeText(this, "Baixando " + nome + "…", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "Não consegui baixar: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }
}
