import * as Speech from 'expo-speech';
import { apiRequest, getApiBaseUrl, getStoredToken } from './apiClient';

export type VoiceLanguage = 'en' | 'hi' | 'kn';

export interface VoiceCapabilities {
  stt_configured: boolean;
  stt_provider: string | null;
  llm_configured: boolean;
  llm_provider: string | null;
  fallback_intent_engine: string;
  supported_languages: VoiceLanguage[];
  auto_detect: boolean;
}

export interface VoiceTranscriptionResult {
  ok: boolean;
  text: string;
  language: VoiceLanguage;
  mixed?: boolean;
  provider?: string;
}

export interface VoiceIntentResult {
  action: string;
  params: Record<string, unknown>;
  reply: string;
  language: VoiceLanguage;
  language_label?: string;
  tts_locale: string;
  mixed?: boolean;
  requires_confirmation?: boolean;
  confirm_label?: string | null;
  sage_answer?: string;
  source?: string;
}

export async function getVoiceCapabilities(): Promise<VoiceCapabilities> {
  const res = await apiRequest<{ ok: boolean; capabilities: VoiceCapabilities }>(
    '/api/voice/capabilities'
  );
  return res.capabilities;
}

async function readUriAsBase64(uri: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onerror = () => reject(new Error('Could not read recorded audio file on device.'));
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not encode audio recording.'));
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.readAsDataURL(xhr.response as Blob);
    };
    xhr.responseType = 'blob';
    xhr.open('GET', uri, true);
    xhr.send();
  });
}

export async function transcribeAudioClip(
  audioUri: string
): Promise<VoiceTranscriptionResult> {
  const baseUrl = await getApiBaseUrl();
  const token = await getStoredToken();

  const ext = audioUri.split('.').pop()?.toLowerCase() || 'm4a';
  const mime =
    ext === 'wav' ? 'audio/wav' : ext === 'mp3' ? 'audio/mpeg' : ext === 'webm' ? 'audio/webm' : 'audio/m4a';

  const audioBase64 = await readUriAsBase64(audioUri);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/voice/transcribe`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        audio_base64: audioBase64,
        filename: `speech.${ext}`,
        mime_type: mime,
      }),
    });
  } catch (err) {
    throw new Error(
      `Upload to FoodWise server failed (${baseUrl}): ${err instanceof Error ? err.message : 'Network error'}`
    );
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.ok === false) {
    const errMsg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Voice transcription failed (${response.status}).`;
    const err = new Error(errMsg) as Error & { configured?: boolean };
    err.configured = data.configured !== false;
    throw err;
  }

  return data as unknown as VoiceTranscriptionResult;
}

export async function resolveVoiceCommand(
  text: string,
  history: { role: string; content: string }[],
  currentScreen?: string
): Promise<VoiceIntentResult> {
  const res = await apiRequest<{ ok: boolean; text: string; intent: VoiceIntentResult }>(
    '/api/voice/intent',
    {
      method: 'POST',
      body: {
        text,
        history: history.slice(-6),
        current_screen: currentScreen || 'dashboard',
      },
    }
  );
  return res.intent;
}

let cachedVoices: Speech.Voice[] | null = null;

async function pickBestVoice(locale: string): Promise<string | undefined> {
  try {
    if (!cachedVoices) {
      cachedVoices = await Speech.getAvailableVoicesAsync();
    }
    const targetPrefix = locale.split('-')[0].toLowerCase();
    const exact = cachedVoices.find((v) => v.language.toLowerCase() === locale.toLowerCase());
    if (exact) return exact.identifier;
    const prefix = cachedVoices.find((v) => v.language.toLowerCase().startsWith(targetPrefix));
    return prefix?.identifier;
  } catch {
    return undefined;
  }
}

export async function speakLocalizedReply(
  text: string,
  locale: string,
  onDone?: () => void
): Promise<void> {
  try {
    Speech.stop();
    const voice = await pickBestVoice(locale);
    Speech.speak(text, {
      language: locale || 'en-IN',
      voice,
      rate: 0.96,
      pitch: 1.0,
      onDone,
      onStopped: onDone,
      onError: onDone,
    });
  } catch {
    onDone?.();
  }
}

export function stopSpeaking(): void {
  try {
    Speech.stop();
  } catch {
    // ignore
  }
}
