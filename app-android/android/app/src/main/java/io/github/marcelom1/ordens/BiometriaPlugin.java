package io.github.marcelom1.ordens;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Liga/desliga o bloqueio do app com biometria (digital, rosto ou PIN do celular). */
@CapacitorPlugin(name = "Biometria")
public class BiometriaPlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("disponivel", MainActivity.disponivel(getContext()));
        r.put("ativo", MainActivity.prefs(getContext()).getBoolean("ativo", true));
        call.resolve(r);
    }

    /** Para mudar, pede a biometria antes (assim ninguém desliga com o celular emprestado). */
    @PluginMethod
    public void definir(PluginCall call) {
        boolean ativo = call.getBoolean("ativo", true);
        MainActivity a = (MainActivity) getActivity();
        a.runOnUiThread(() -> a.autenticar(ativo ? "Ligar o bloqueio" : "Desligar o bloqueio", () -> {
            MainActivity.prefs(getContext()).edit().putBoolean("ativo", ativo).apply();
            a.aplicarPrivacidadeRecentes();
            JSObject r = new JSObject();
            r.put("ativo", ativo);
            call.resolve(r);
        }, () -> call.reject("cancelado")));
    }
}
