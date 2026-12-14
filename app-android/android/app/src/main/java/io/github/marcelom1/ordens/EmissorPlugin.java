package io.github.marcelom1.ordens;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Abre o Emissor Nacional (NFS-e) numa tela própria dentro do app. Só aceita o site oficial. */
@CapacitorPlugin(name = "Emissor")
public class EmissorPlugin extends Plugin {

    @PluginMethod
    public void abrir(PluginCall call) {
        String url = call.getString("url", "https://www.nfse.gov.br/EmissorNacional/");
        if (!url.startsWith("https://www.nfse.gov.br/")) {
            call.reject("Endereço não permitido.");
            return;
        }
        Intent i = new Intent(getContext(), EmissorActivity.class);
        i.putExtra("url", url);
        MainActivity.voltarSemBloqueio = true;   // ao voltar do Emissor não pede a biometria de novo
        getActivity().startActivity(i);
        call.resolve();
    }
}
