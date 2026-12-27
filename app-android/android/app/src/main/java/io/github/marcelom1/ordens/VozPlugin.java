package io.github.marcelom1.ordens;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

/**
 * Janela de voz do próprio celular. Quem usa o microfone é ela, então o app não pede essa permissão.
 * Não mexe no bloqueio por biometria: se a pessoa demorar mais que o tempo normal, a capa aparece por cima
 * e a tela continua como estava.
 */
@CapacitorPlugin(name = "Voz")
public class VozPlugin extends Plugin {

    @PluginMethod
    public void ouvir(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Pode falar");
        try {
            startActivityForResult(call, i, "resultado");
        } catch (ActivityNotFoundException e) {
            call.reject("Este celular não tem reconhecimento de voz.", "SEM_VOZ");
        }
    }

    /** Devolve o texto falado; vazio se a pessoa fechou a janela sem falar. */
    @ActivityCallback
    private void resultado(PluginCall call, ActivityResult res) {
        if (call == null) return;
        Intent dados = res.getData();
        ArrayList<String> ditos = res.getResultCode() == Activity.RESULT_OK && dados != null
            ? dados.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
        JSObject r = new JSObject();
        r.put("texto", ditos == null || ditos.isEmpty() ? "" : ditos.get(0));
        call.resolve(r);
    }
}
