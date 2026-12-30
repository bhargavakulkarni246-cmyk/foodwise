import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';
import { SageMessage, SageReminder } from '../../types/api';
import {
  askSage,
  clearSageHistory,
  dismissSageReminder,
  getAgentStatus,
} from '../../services/foodwiseService';

const QUICK_PROMPTS = [
  'What should I cook tonight?',
  'Which items expire in 5 days?',
  'Nearest NGOs for donation?',
  'How do I store dairy longer?',
];

export default function SageScreen() {
  const { colors, refreshDashboard } = useApp();
  const [reminders, setReminders] = useState<SageReminder[]>([]);
  const [messages, setMessages] = useState<SageMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAgent = useCallback(async () => {
    try {
      const res = await getAgentStatus();
      setReminders(res.agent.reminders || []);
      setMessages(res.agent.history || []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgent();
  }, [loadAgent]);

  const sendQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || sending) return;
    setInput('');
    const tempUser: SageMessage = { id: Date.now(), role: 'user', content: trimmed };
    setMessages((prev) => [...prev, tempUser]);
    setSending(true);
    try {
      const res = await askSage(trimmed);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'agent', content: res.answer },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'agent',
          content: err instanceof Error ? err.message : 'Unable to reach Sage right now.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleDismiss = async (id: number) => {
    await dismissSageReminder(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
    refreshDashboard().catch(() => {});
  };

  const handleClear = async () => {
    await clearSageHistory();
    setMessages([]);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 24 }}>
        {/* Proactive 5-day reminders */}
        {reminders.length > 0 ? (
          <View style={[styles.remBox, { backgroundColor: colors.amberSoft, borderColor: colors.line }]}>
            <Text style={[styles.remTitle, { color: colors.amber }]}>
              ✦ Sage 5-Day Expiry Reminders ({reminders.length})
            </Text>
            {reminders.slice(0, 3).map((r) => (
              <View key={r.id} style={styles.remRow}>
                <Text style={{ color: colors.ink, fontSize: 12, flex: 1 }}>{r.message}</Text>
                <Pressable onPress={() => handleDismiss(r.id)}>
                  <Ionicons name="close" size={16} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* Quick prompts */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
          {QUICK_PROMPTS.map((p) => (
            <Pressable
              key={p}
              onPress={() => sendQuestion(p)}
              style={[styles.promptChip, { backgroundColor: colors.card, borderColor: colors.line }]}
            >
              <Text style={{ color: colors.greenDark, fontSize: 12, fontWeight: '700' }}>{p}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {messages.length > 0 ? (
          <Pressable onPress={handleClear} style={{ alignSelf: 'flex-end', marginBottom: 8 }}>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>Clear chat</Text>
          </Pressable>
        ) : null}

        {loading ? (
          <ActivityIndicator color={colors.green} style={{ marginTop: 24 }} />
        ) : messages.length === 0 ? (
          <View style={[styles.welcomeBox, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.welcomeTitle, { color: colors.ink }]}>Hi, I’m Sage ✦</Text>
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 20 }}>
              Ask me for smart recipes using your expiring ingredients, use-before times, or nearby Bangalore NGOs.
            </Text>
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
                    backgroundColor: isUser ? colors.green : colors.card,
                    borderColor: isUser ? colors.green : colors.line,
                  },
                ]}
              >
                <Text style={{ color: isUser ? '#fff' : colors.ink, fontSize: 14, lineHeight: 20 }}>
                  {m.content}
                </Text>
              </View>
            );
          })
        )}
        {sending ? (
          <ActivityIndicator color={colors.green} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
        ) : null}
      </ScrollView>

      <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.line }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask Sage about recipes, expiry, NGOs..."
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, backgroundColor: colors.bg, borderColor: colors.line }]}
          onSubmitEditing={() => sendQuestion(input)}
        />
        <Pressable
          onPress={() => sendQuestion(input)}
          disabled={sending}
          style={[styles.sendBtn, { backgroundColor: colors.green }]}
        >
          <Ionicons name="send" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  remBox: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.md },
  remTitle: { fontSize: 12, fontWeight: '800', marginBottom: 6 },
  remRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  promptChip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  welcomeBox: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.xl },
  welcomeTitle: { fontSize: 18, fontWeight: '800', marginBottom: 6 },
  bubble: {
    maxWidth: '86%',
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderTopWidth: 1,
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
