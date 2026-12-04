package com.resqnow1.app;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Build;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * ResQNow-Thozhan's ears and voice (src/lib/voice/speech.ts): the phone's own speech recogniser,
 * in Tamil or Indian English, and its own text-to-speech. Audio processing and connectivity
 * depend on the installed Android recognition service.
 */
@CapacitorPlugin(
    name = "VoiceThozhan",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class VoiceThozhanPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private volatile String requestedSession;
    private String activeSession;
    private TextToSpeech tts;
    private boolean ttsReady;
    private final Map<String, PluginCall> speaking = new HashMap<>();
    private int utterances = 0;
    private final AtomicInteger speechGeneration = new AtomicInteger();

    @PluginMethod
    public void available(PluginCall call) {
        JSObject result = new JSObject();
        result.put("listen", SpeechRecognizer.isRecognitionAvailable(getContext()));
        result.put("speak", true);
        call.resolve(result);
    }

    @PluginMethod
    public void listen(PluginCall call) {
        requestedSession = call.getString("sessionId", "legacy");
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "afterMicrophonePermission");
            return;
        }
        startListening(call);
    }

    @PermissionCallback
    private void afterMicrophonePermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) startListening(call);
        else call.reject("Microphone permission was not given", "permission");
    }

    private void startListening(PluginCall call) {
        String lang = call.getString("lang", "ta-IN");
        getActivity().runOnUiThread(() -> {
            String session = call.getString("sessionId", "legacy");
            if (!session.equals(requestedSession)) { call.resolve(); return; }
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("Speech recognition is not available on this phone", "unavailable");
                return;
            }
            if (recognizer != null) recognizer.destroy();
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            activeSession = session;
            recognizer.setRecognitionListener(new Listener(recognizer, session));
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            // Up to five guesses: on a noisy road the right words are often not the first one (engine.bestReading picks).
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
            if (Build.VERSION.SDK_INT >= 33) {
                JSArray phrases = call.getArray("phrases");
                if (phrases != null) {
                    ArrayList<String> hints = new ArrayList<>();
                    for (int i = 0; i < Math.min(phrases.length(), 32); i++) {
                        String phrase = phrases.optString(i, "").trim();
                        if (!phrase.isEmpty() && phrase.length() <= 60) hints.add(phrase);
                    }
                    intent.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, hints);
                }
            }
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
            try {
                recognizer.startListening(intent);
                call.resolve();
            } catch (SecurityException error) {
                recognizer.destroy(); recognizer = null; activeSession = null;
                call.reject("Microphone permission is unavailable", "permission");
            } catch (RuntimeException error) {
                recognizer.destroy(); recognizer = null; activeSession = null;
                call.reject("Speech recognition could not start", "unavailable");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String session = call.getString("sessionId", "legacy");
            if (session.equals(requestedSession)) requestedSession = null;
            if (recognizer != null && session.equals(activeSession)) {
                if (Boolean.TRUE.equals(call.getBoolean("discard", false))) {
                    recognizer.cancel();
                    recognizer.destroy();
                    recognizer = null;
                    activeSession = null;
                } else recognizer.stopListening();
            }
            call.resolve();
        });
    }

    private class Listener implements RecognitionListener {
        private final SpeechRecognizer owner;
        private final String session;
        Listener(SpeechRecognizer owner, String session) { this.owner = owner; this.session = session; }
        private void send(String event, JSObject data) {
            if (recognizer != owner) return;
            data.put("sessionId", session);
            notifyListeners(event, data);
        }
        @Override public void onReadyForSpeech(Bundle params) { send("ready", new JSObject()); }
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float rmsdB) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int eventType, Bundle params) {}

        @Override
        public void onPartialResults(Bundle results) {
            JSObject data = new JSObject();
            data.put("text", firstResult(results));
            send("partial", data);
        }

        @Override
        public void onResults(Bundle results) {
            JSObject data = new JSObject();
            data.put("text", firstResult(results));
            data.put("alternatives", allResults(results));
            float[] scores = results == null ? null : results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
            if (scores != null && scores.length > 0 && scores[0] >= 0) data.put("confidence", (double) scores[0]);
            send("final", data);
            finish();
        }

        @Override
        public void onError(int error) {
            JSObject data = new JSObject();
            data.put("error", VoiceErrors.name(error));
            send("error", data);
            finish();
        }
        private void finish() {
            if (recognizer != owner) return;
            send("end", new JSObject());
            recognizer = null;
            activeSession = null;
            owner.destroy();
        }
    }

    /** Every guess the recogniser made, best first, up to five. */
    private static JSArray allResults(Bundle results) {
        JSArray all = new JSArray();
        ArrayList<String> matches = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null) return all;
        for (int i = 0; i < Math.min(matches.size(), 5); i++) {
            String match = matches.get(i);
            if (match != null && !match.trim().isEmpty()) all.put(match.trim());
        }
        return all;
    }

    private static String firstResult(Bundle results) {
        if (results == null) return "";
        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return matches == null || matches.isEmpty() || matches.get(0) == null ? "" : matches.get(0);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        final int generation = speechGeneration.incrementAndGet();
        String text = call.getString("text", "");
        String lang = call.getString("lang", "en-IN");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        call.setKeepAlive(true);
        withVoice(() -> {
            if (generation != speechGeneration.get() || tts == null) { release(call); return; }
            Locale locale = Locale.forLanguageTag(lang);
            int set = tts.setLanguage(locale);
            if (set == TextToSpeech.LANG_MISSING_DATA || set == TextToSpeech.LANG_NOT_SUPPORTED) {
                // No voice for this language on the phone: the words are already on screen.
                release(call);
                return;
            }
            Voice voice = bestVoice(lang);
            if (voice != null) tts.setVoice(voice);
            // A touch slower than the default reads Tamil more clearly.
            tts.setSpeechRate(0.95f);
            String id = "thozhan-" + (++utterances);
            speaking.put(id, call);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
        }, () -> release(call));
    }

    @PluginMethod
    public void silence(PluginCall call) {
        speechGeneration.incrementAndGet();
        if (tts != null) tts.stop();
        for (PluginCall pending : speaking.values()) release(pending);
        speaking.clear();
        call.resolve();
    }

    private void withVoice(Runnable ready, Runnable unavailable) {
        if (tts != null && ttsReady) {
            ready.run();
            return;
        }
        if (tts != null) {
            unavailable.run();
            return;
        }
        tts = new TextToSpeech(getContext(), (status) -> {
            if (tts == null) { unavailable.run(); return; }
            ttsReady = status == TextToSpeech.SUCCESS;
            if (!ttsReady) {
                unavailable.run();
                return;
            }
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String utteranceId) {}
                @Override public void onDone(String utteranceId) { release(speaking.remove(utteranceId)); }
                @Override public void onError(String utteranceId) { release(speaking.remove(utteranceId)); }
                @Override public void onStop(String utteranceId, boolean interrupted) { release(speaking.remove(utteranceId)); }
            });
            ready.run();
        });
    }

    /** The phone's clearest installed voice for the language (VoicePick), or null to keep the engine's own choice. */
    private Voice bestVoice(String lang) {
        try {
            Set<Voice> all = tts.getVoices();
            if (all == null) return null;
            List<Voice> voices = new ArrayList<>(all);
            List<VoicePick.Option> options = new ArrayList<>();
            for (Voice voice : voices) {
                Set<String> features = voice.getFeatures();
                boolean installed = features == null || !features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
                options.add(new VoicePick.Option(voice.getLocale().toLanguageTag(), voice.getQuality(), voice.isNetworkConnectionRequired(), installed));
            }
            int best = VoicePick.best(options, lang);
            return best < 0 ? null : voices.get(best);
        } catch (RuntimeException error) {
            // Some speech engines fail to list their voices; the default voice still speaks.
            return null;
        }
    }

    private void release(PluginCall call) {
        if (call == null) return;
        call.setKeepAlive(false);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        speechGeneration.incrementAndGet();
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.handleOnDestroy();
    }
}
