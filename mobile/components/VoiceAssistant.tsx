import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { useVoice } from '../hooks/useVoiceContext';
import { useVoiceActionExecutor } from '../hooks/useVoiceActionExecutor';
import {
  getVoiceCapabilities,
  resolveVoiceCommand,
  speakLocalizedReply,
  stopSpeaking,
  transcribeAudioClip,
  VoiceCapabilities,
  VoiceIntentResult,
  VoiceLanguage,
} from '../services/voiceService';
import { VoiceWaveform } from './VoiceWaveform';

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language?: VoiceLanguage;
  languageLabel?: string;
  mixed?: boolean;
  badge?: string;
  pendingIntent?: VoiceIntentResult;
  confirmed?: boolean;
}

const SAMPLE_COMMANDS = [
  'Open my dashboard',
  'मेरा डैशबोर्ड खोलो',
  'ನನ್ನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ',
  'What is expiring soon?',
  '2 लीटर दूध जोड़ो',
  'ಹತ್ತಿರದ ಎನ್‌ಜಿಒ ತೋರಿಸಿ',
];

const LANG_LABEL: Record<VoiceLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
  kn: 'ಕನ್ನಡ',
};

type AssistantState = 'idle' | 'listening' | 'processing' | 'speaking';

export function VoiceAssistant({ currentScreen }: { currentScreen?: string }) {
  const { colors } = useApp();
  const { isOpen, openAssistant, closeAssistant } = useVoice();
  const { executeIntent } = useVoiceActionExecutor();

  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const recorderState = useAudioRecorderState(recorder, 120);

  const [state, setState] = useState<AssistantState>('idle');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [autoDrive, setAutoDrive] = useState(true);
  const [textInput, setTextInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);
  const [detectedLang, setDetectedLang] = useState<VoiceLanguage>('en');
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (state === 'listening') {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.18, duration: 550, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1.0, duration: 550, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
    pulseAnim.setValue(1);
  }, [state, pulseAnim]);

  useEffect(() => {
    if (!isOpen) return;
    getVoiceCapabilities()
      .then(setCapabilities)
      .catch(() => setCapabilities(null));
  }, [isOpen]);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, [messages, state]);

  const appendMessage = useCallback((entry: ChatEntry) => {
    setMessages((prev) => [...prev, entry]);
  }, []);

  const processCommandText = useCallback(
    async (rawText: string, hintLang?: VoiceLanguage, mixedHint?: boolean) => {
      const text = rawText.trim();
      if (!text) return;

      setState('processing');
      setErrorMsg(null);

      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.text,
      }));

      const userMsgId = `u-${Date.now()}`;
      appendMessage({
        id: userMsgId,
        role: 'user',
        text,
        language: hintLang,
        languageLabel: hintLang ? LANG_LABEL[hintLang] : undefined,
        mixed: mixedHint,
      });

      try {
        const intent = await resolveVoiceCommand(text, historyPayload, currentScreen);
        setDetectedLang(intent.language);

        // Update user bubble with auto-detected language badge
        setMessages((prev) =>
          prev.map((m) =>
            m.id === userMsgId
              ? {
                  ...m,
                  language: intent.language,
                  languageLabel: intent.language_label || LANG_LABEL[intent.language],
                  mixed: intent.mixed,
                }
              : m
          )
        );

        let badge: string | undefined;
        let pendingIntent: VoiceIntentResult | undefined;

        if (intent.requires_confirmation) {
          pendingIntent = intent;
          badge = 'Confirmation required';
        } else {
          const execRes = await executeIntent(intent);
          badge = execRes.summary;
        }

        appendMessage({
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: intent.reply,
          language: intent.language,
          languageLabel: intent.language_label || LANG_LABEL[intent.language],
          badge,
          pendingIntent,
        });

        if (ttsEnabled && intent.reply) {
          setState('speaking');
          await speakLocalizedReply(intent.reply, intent.tts_locale, () => {
            setState('idle');
          });
        } else {
          setState('idle');
        }

        const shouldAutoClose =
          autoDrive &&
          !pendingIntent &&
          [
            'NAVIGATE',
            'SEARCH_INVENTORY',
            'FILTER_INVENTORY',
            'ADD_ITEM',
            'GET_NGOS',
            'GET_RECIPES',
            'SET_THEME',
          ].includes(intent.action);

        if (shouldAutoClose) {
          setTimeout(() => {
            closeAssistant();
          }, 900);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not process command.');
        setState('idle');
      }
    },
    [messages, currentScreen, appendMessage, executeIntent, ttsEnabled, autoDrive, closeAssistant]
  );

  const handleConfirmAction = useCallback(
    async (entryId: string, intent: VoiceIntentResult) => {
      setState('processing');
      try {
        const execRes = await executeIntent(intent);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === entryId
              ? { ...m, confirmed: true, pendingIntent: undefined, badge: execRes.summary || 'Done' }
              : m
          )
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
      } finally {
        setState('idle');
      }
    },
    [executeIntent]
  );

  const handleCancelAction = useCallback((entryId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === entryId
          ? { ...m, pendingIntent: undefined, badge: 'Cancelled' }
          : m
      )
    );
  }, []);

  const startRecording = useCallback(async () => {
    setErrorMsg(null);
    stopSpeaking();
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg(
          'Microphone permission was denied. Enable Microphone access in phone Settings, or type your command below.'
        );
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      setState('listening');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not start recording: ${err.message}`
          : 'Could not access microphone.'
      );
      setState('idle');
    }
  }, [recorder]);

  const stopAndProcessRecording = useCallback(async () => {
    setState('processing');
    try {
      await recorder.stop();
      const uri = recorder.uri;
      await setAudioModeAsync({ allowsRecording: false });
      if (!uri) {
        setErrorMsg('No audio captured. Please speak clearly and try again.');
        setState('idle');
        return;
      }

      if (capabilities && !capabilities.stt_configured) {
        setErrorMsg(
          'Live audio transcription needs a free GEMINI_API_KEY (or GROQ_API_KEY / OPENAI_API_KEY) in FoodWise/.env on your PC. Once added and Flask is restarted, voice transcription works automatically in EN / HI / KN!'
        );
        setState('idle');
        return;
      }

      const transcribed = await transcribeAudioClip(uri);
      setDetectedLang(transcribed.language);
      await processCommandText(transcribed.text, transcribed.language, transcribed.mixed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not transcribe voice clip.'
      );
      setState('idle');
    }
  }, [recorder, capabilities, processCommandText]);

  const cancelRecording = useCallback(async () => {
    stopSpeaking();
    if (state === 'listening') {
      try {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false });
      } catch {
        // ignore
      }
    }
    setState('idle');
  }, [state, recorder]);

  const handleClose = useCallback(() => {
    cancelRecording();
    closeAssistant();
  }, [cancelRecording, closeAssistant]);

  const handleSendText = useCallback(() => {
    const t = textInput.trim();
    if (!t || state === 'processing') return;
    setTextInput('');
    processCommandText(t);
  }, [textInput, state, processCommandText]);

  return (
    <>
      {/* Global Floating Microphone Button */}
      <Pressable
        onPress={openAssistant}
        accessibilityLabel="Open multilingual voice assistant"
        style={[
          styles.fab,
          { backgroundColor: colors.obsidian, borderColor: colors.mintGlow },
        ]}
      >
        <Ionicons name="mic" size={24} color={colors.mintGlow} />
      </Pressable>

      {/* Voice Assistant Sheet */}
      <Modal
        visible={isOpen}
        animationType="slide"
        transparent
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.line }]}>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.line }]}>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.title, { color: colors.ink }]}>FoodWise Voice</Text>
                  <View style={[styles.langPill, { backgroundColor: colors.greenSoft }]}>
                    <Text style={{ color: colors.greenDark, fontSize: 11, fontWeight: '800' }}>
                      {LANG_LABEL[detectedLang]} · Auto
                    </Text>
                  </View>
                </View>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  Speak naturally in English, हिन्दी, or ಕನ್ನಡ
                </Text>
              </View>

              <Pressable
                onPress={() => setAutoDrive((v) => !v)}
                accessibilityLabel="Toggle automatic screen navigation"
                style={styles.iconBtn}
              >
                <Ionicons
                  name={autoDrive ? 'flash' : 'flash-outline'}
                  size={19}
                  color={autoDrive ? colors.amber : colors.muted}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  const next = !ttsEnabled;
                  setTtsEnabled(next);
                  if (!next) stopSpeaking();
                }}
                style={styles.iconBtn}
              >
                <Ionicons
                  name={ttsEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
                  size={20}
                  color={ttsEnabled ? colors.green : colors.muted}
                />
              </Pressable>
              {messages.length > 0 ? (
                <Pressable onPress={() => setMessages([])} style={styles.iconBtn}>
                  <Ionicons name="trash-outline" size={18} color={colors.muted} />
                </Pressable>
              ) : null}
              <Pressable onPress={handleClose} style={styles.iconBtn}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>

            {/* Backend STT status hint (honest, never fakes transcription) */}
            {capabilities && !capabilities.stt_configured ? (
              <View style={[styles.warnBox, { backgroundColor: colors.amberSoft }]}>
                <Ionicons name="information-circle-outline" size={16} color={colors.amber} />
                <Text style={{ color: colors.ink, fontSize: 11.5, flex: 1, lineHeight: 16 }}>
                  Audio STT key not set on Flask yet (`GROQ_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY`). You can test EN / HI / KN commands & voice replies right now using the text box or quick chips below!
                </Text>
              </View>
            ) : null}

            {/* Error Banner */}
            {errorMsg ? (
              <View style={[styles.errBox, { backgroundColor: colors.redSoft }]}>
                <Text style={{ color: colors.red, fontSize: 12, flex: 1 }}>{errorMsg}</Text>
                <Pressable onPress={() => setErrorMsg(null)}>
                  <Ionicons name="close" size={16} color={colors.red} />
                </Pressable>
              </View>
            ) : null}

            {/* Conversation */}
            <ScrollView
              ref={scrollRef}
              style={styles.chatArea}
              contentContainerStyle={{ padding: Spacing.md, gap: 10 }}
              showsVerticalScrollIndicator={false}
            >
              {messages.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                    Try saying or tapping:
                  </Text>
                  <View style={styles.sampleWrap}>
                    {SAMPLE_COMMANDS.map((cmd) => (
                      <Pressable
                        key={cmd}
                        onPress={() => processCommandText(cmd)}
                        style={[
                          styles.sampleChip,
                          { backgroundColor: colors.bg, borderColor: colors.line },
                        ]}
                      >
                        <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '600' }}>
                          {cmd}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === 'user';
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.bubble,
                        {
                          alignSelf: isUser ? 'flex-end' : 'flex-start',
                          backgroundColor: isUser ? colors.green : colors.bg,
                          borderColor: isUser ? colors.green : colors.line,
                        },
                      ]}
                    >
                      {m.languageLabel ? (
                        <Text
                          style={[
                            styles.bubbleLang,
                            { color: isUser ? '#d1fae5' : colors.greenDark },
                          ]}
                        >
                          {m.languageLabel}
                          {m.mixed ? ' · Mixed' : ''}
                        </Text>
                      ) : null}
                      <Text style={{ color: isUser ? '#fff' : colors.ink, fontSize: 14, lineHeight: 20 }}>
                        {m.text}
                      </Text>
                      {m.badge ? (
                        <View
                          style={[
                            styles.actionBadge,
                            { backgroundColor: isUser ? 'rgba(255,255,255,0.18)' : colors.greenSoft },
                          ]}
                        >
                          <Text
                            style={{
                              color: isUser ? '#fff' : colors.greenDark,
                              fontSize: 11,
                              fontWeight: '700',
                            }}
                          >
                            {m.badge}
                          </Text>
                        </View>
                      ) : null}

                      {m.pendingIntent ? (
                        <View style={styles.confirmRow}>
                          <Pressable
                            onPress={() => handleCancelAction(m.id)}
                            style={[styles.confirmBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
                          >
                            <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '700' }}>
                              Cancel
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleConfirmAction(m.id, m.pendingIntent!)}
                            style={[styles.confirmBtn, { backgroundColor: colors.red, borderColor: colors.red }]}
                          >
                            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
                              {m.pendingIntent.confirm_label || 'Confirm'}
                            </Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Live Waveform + Mic Controls */}
            <View style={[styles.micDock, { borderTopColor: colors.line, backgroundColor: colors.bg }]}>
              <View style={styles.statusRow}>
                {state === 'processing' ? (
                  <ActivityIndicator size="small" color={colors.green} />
                ) : null}
                <Text style={[styles.statusText, { color: colors.muted }]}>
                  {state === 'listening'
                    ? 'Listening… speak naturally'
                    : state === 'processing'
                    ? 'Understanding your command…'
                    : state === 'speaking'
                    ? 'Speaking response…'
                    : 'Tap mic to speak (auto-detects EN / HI / KN)'}
                </Text>
              </View>

              <VoiceWaveform
                active={state === 'listening' || state === 'speaking'}
                meteringDb={state === 'listening' ? recorderState.metering : null}
                color={state === 'speaking' ? colors.teal : colors.green}
              />

              <View style={styles.controlsRow}>
                {state === 'listening' || state === 'speaking' ? (
                  <Pressable
                    onPress={cancelRecording}
                    style={[styles.secBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
                  >
                    <Ionicons name="close" size={20} color={colors.red} />
                    <Text style={{ color: colors.red, fontWeight: '700', fontSize: 12 }}>Cancel</Text>
                  </Pressable>
                ) : (
                  <View style={{ width: 78 }} />
                )}

                <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                  <Pressable
                    disabled={state === 'processing'}
                    onPress={
                      state === 'listening'
                        ? stopAndProcessRecording
                        : state === 'speaking'
                        ? cancelRecording
                        : startRecording
                    }
                    style={[
                      styles.micBtn,
                      {
                        backgroundColor: state === 'listening' ? colors.red : colors.green,
                        opacity: state === 'processing' ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name={state === 'listening' ? 'stop' : 'mic'}
                      size={28}
                      color="#fff"
                    />
                  </Pressable>
                </Animated.View>

                <View style={{ width: 78, alignItems: 'flex-end' }}>
                  {state === 'listening' ? (
                    <Text style={{ color: colors.red, fontWeight: '800', fontSize: 12 }}>
                      STOP
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Text Input Fallback */}
              <View style={[styles.textBar, { backgroundColor: colors.card, borderColor: colors.line }]}>
                <TextInput
                  value={textInput}
                  onChangeText={setTextInput}
                  placeholder="Or type in English, हिन्दी, ಕನ್ನಡ..."
                  placeholderTextColor={colors.muted}
                  style={[styles.textInput, { color: colors.ink }]}
                  onSubmitEditing={handleSendText}
                />
                <Pressable
                  onPress={handleSendText}
                  disabled={!textInput.trim() || state === 'processing'}
                  style={[
                    styles.sendBtn,
                    { backgroundColor: textInput.trim() ? colors.green : colors.line },
                  ]}
                >
                  <Ionicons name="arrow-up" size={18} color="#fff" />
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 136,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 24,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 999,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 15, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    maxHeight: '86%',
    minHeight: '68%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '800' },
  langPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill },
  sub: { fontSize: 12, marginTop: 2 },
  iconBtn: { padding: 7 },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
  },
  chatArea: { flex: 1 },
  emptyWrap: { paddingVertical: Spacing.md },
  emptyTitle: { fontSize: 13, fontWeight: '700', marginBottom: 10 },
  sampleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sampleChip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubble: {
    maxWidth: '86%',
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  bubbleLang: { fontSize: 10, fontWeight: '800', marginBottom: 3, textTransform: 'uppercase' },
  actionBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    marginTop: 6,
  },
  confirmRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  confirmBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingVertical: 7,
    alignItems: 'center',
  },
  micDock: {
    borderTopWidth: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 2,
  },
  statusText: { fontSize: 12, fontWeight: '600' },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  secBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  micBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  textBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 5,
    gap: 8,
  },
  textInput: { flex: 1, fontSize: 14, paddingVertical: 6 },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
