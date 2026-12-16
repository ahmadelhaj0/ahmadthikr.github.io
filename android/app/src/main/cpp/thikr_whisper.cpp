// الجسر بين الجافا ومحرّك whisper.cpp (التسميع الدقيق بنموذج ترتيل).
#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>
#include <cstring>
#include "whisper.h"

#define TAG "ThikrWhisper"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)

static void log_cb(enum ggml_log_level level, const char * text, void *) {
    if (level >= GGML_LOG_LEVEL_WARN) __android_log_print(ANDROID_LOG_WARN, TAG, "%s", text);
}

extern "C" JNIEXPORT jlong JNICALL
Java_io_github_ahmadelhaj0_thikr_WhisperEngine_nInit(JNIEnv * env, jclass, jstring jpath) {
    whisper_log_set(log_cb, nullptr);
    const char * path = env->GetStringUTFChars(jpath, nullptr);
    whisper_context_params cp = whisper_context_default_params();
    cp.use_gpu = false;
    cp.flash_attn = false;
    whisper_context * ctx = whisper_init_from_file_with_params(path, cp);
    env->ReleaseStringUTFChars(jpath, path);
    LOGI("init: %s", ctx ? "ok" : "FAILED");
    return reinterpret_cast<jlong>(ctx);
}

extern "C" JNIEXPORT void JNICALL
Java_io_github_ahmadelhaj0_thikr_WhisperEngine_nFree(JNIEnv *, jclass, jlong h) {
    if (h) whisper_free(reinterpret_cast<whisper_context *>(h));
}

extern "C" JNIEXPORT jstring JNICALL
Java_io_github_ahmadelhaj0_thikr_WhisperEngine_nSystemInfo(JNIEnv * env, jclass) {
    return env->NewStringUTF(whisper_print_system_info());
}

// بيرجّع النص كـ bytes (UTF-8)، والجافا بتحوّلو لنص — أأمن من NewStringUTF مع العربي.
extern "C" JNIEXPORT jbyteArray JNICALL
Java_io_github_ahmadelhaj0_thikr_WhisperEngine_nTranscribe(JNIEnv * env, jclass, jlong h, jfloatArray jpcm, jint threads, jint audioCtx) {
    auto * ctx = reinterpret_cast<whisper_context *>(h);
    if (!ctx) return nullptr;
    const jsize n = env->GetArrayLength(jpcm);
    // أقلّ شي ثانية وحدة (منكمّل بسكوت)
    std::vector<float> pcm(std::max<jsize>(n, WHISPER_SAMPLE_RATE + WHISPER_SAMPLE_RATE / 10), 0.0f);
    env->GetFloatArrayRegion(jpcm, 0, n, pcm.data());

    whisper_full_params wp = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    wp.n_threads        = threads > 0 ? threads : 4;
    wp.language         = "ar";
    wp.detect_language  = false;
    wp.translate        = false;
    wp.no_context       = true;
    wp.no_timestamps    = true;
    wp.single_segment   = true;
    wp.print_special    = false;
    wp.print_progress   = false;
    wp.print_realtime   = false;
    wp.print_timestamps = false;
    wp.suppress_blank   = true;
    wp.suppress_nst     = true;
    wp.temperature      = 0.0f;
    wp.temperature_inc  = 0.0f;   // بلا محاولات إضافية: أسرع
    wp.audio_ctx        = audioCtx > 0 ? audioCtx : 0;

    if (whisper_full(ctx, wp, pcm.data(), (int) pcm.size()) != 0) return nullptr;

    std::string out;
    const int ns = whisper_full_n_segments(ctx);
    for (int i = 0; i < ns; i++) {
        const char * t = whisper_full_get_segment_text(ctx, i);
        if (t) { if (!out.empty()) out += ' '; out += t; }
    }
    jbyteArray arr = env->NewByteArray((jsize) out.size());
    env->SetByteArrayRegion(arr, 0, (jsize) out.size(), reinterpret_cast<const jbyte *>(out.data()));
    return arr;
}
