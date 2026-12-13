package io.github.marcelom1.ordens;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Atualização do próprio app: baixa o APK novo publicado no GitHub (Releases) e abre o instalador do Android.
 * Só aceita downloads do GitHub. Quem confirma a instalação é sempre a pessoa, na tela do Android.
 */
@CapacitorPlugin(name = "Atualizador")
public class AtualizadorPlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        try {
            PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            long codigo = Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
            r.put("versionCode", codigo);
            r.put("versionName", p.versionName);
        } catch (Exception e) {
            r.put("versionCode", 0);
        }
        r.put("podeInstalar", Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    @PluginMethod
    public void abrirPermissao(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void instalar(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://github.com/marcelom1/os-app/releases/")) {
            call.reject("Endereço de atualização não permitido.");
            return;
        }
        new Thread(() -> {
            try {
                File pasta = new File(getContext().getCacheDir(), "atualizacao");
                pasta.mkdirs();
                File apk = new File(pasta, "Ordens.apk");
                baixar(url, apk);
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "erro ao baixar" : e.getMessage());
            }
        }).start();
    }

    private void baixar(String endereco, File destino) throws Exception {
        // O GitHub redireciona o download para outro servidor: segue até 5 redirecionamentos
        HttpURLConnection c = null;
        for (int i = 0; i < 5; i++) {
            c = (HttpURLConnection) new URL(endereco).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            int s = c.getResponseCode();
            if (s >= 300 && s < 400) {
                endereco = c.getHeaderField("Location");
                c.disconnect();
                continue;
            }
            if (s != 200) throw new Exception("HTTP " + s);
            break;
        }
        long total = c.getContentLengthLong();
        long lido = 0;
        int ultimo = -1;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(destino)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                lido += n;
                if (total > 0) {
                    int pct = (int) (lido * 100 / total);
                    if (pct != ultimo) {
                        ultimo = pct;
                        getBridge().triggerWindowJSEvent("atualizacaoProgresso", "{ \"pct\": " + pct + " }");
                    }
                }
            }
        } finally {
            c.disconnect();
        }
    }
}
