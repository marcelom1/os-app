package io.github.marcelom1.ordens;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lê o texto copiado, para o botão "Colar e ativar" da chave da IA (o WebView não deixa a página ler sozinha). */
@CapacitorPlugin(name = "Copiado")
public class CopiadoPlugin extends Plugin {

    @PluginMethod
    public void ler(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ClipboardManager c = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData d = c == null ? null : c.getPrimaryClip();
            CharSequence t = d == null || d.getItemCount() == 0 ? null : d.getItemAt(0).coerceToText(getContext());
            JSObject r = new JSObject();
            r.put("texto", t == null ? "" : t.toString());
            call.resolve(r);
        });
    }
}
