import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Message = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  citations?: string[];
};

type SourceChunk = {
  text: string;
  source: string;
  section: string;
};

type ApiConfig = {
  ragBaseUrl: string;
  mcpBaseUrl: string;
  userHeader: string;
};

type HealthState = 'checking' | 'healthy' | 'error';

const DEFAULT_CONFIG: ApiConfig = {
  ragBaseUrl: 'http://127.0.0.1:8081',
  mcpBaseUrl: 'http://127.0.0.1:8080',
  userHeader: 'test.user@state.gov',
};

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  role: 'assistant',
  text:
    'Connected to State Policy RAG UI. Ask a policy question and I will call the state-policy-rag-starter backend, show the answer, and surface the supporting policy chunks.',
};

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 1080;

  const [draftConfig, setDraftConfig] = useState<ApiConfig>(DEFAULT_CONFIG);
  const [config, setConfig] = useState<ApiConfig>(DEFAULT_CONFIG);
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [sources, setSources] = useState<SourceChunk[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [ragHealth, setRagHealth] = useState<HealthState>('checking');
  const [mcpHealth, setMcpHealth] = useState<HealthState>('checking');

  useEffect(() => {
    let isActive = true;

    async function runHealthChecks() {
      setRagHealth('checking');
      setMcpHealth('checking');

      const [ragResult, mcpResult] = await Promise.allSettled([
        fetchHealth(`${config.ragBaseUrl}/health`),
        fetchHealth(`${config.mcpBaseUrl}/health`),
      ]);

      if (!isActive) {
        return;
      }

      setRagHealth(ragResult.status === 'fulfilled' ? 'healthy' : 'error');
      setMcpHealth(mcpResult.status === 'fulfilled' ? 'healthy' : 'error');
    }

    runHealthChecks();

    return () => {
      isActive = false;
    };
  }, [config]);

  const statusSummary = useMemo(() => {
    if (ragHealth === 'healthy' && mcpHealth === 'healthy') {
      return 'Starter backend connected';
    }

    if (ragHealth === 'checking' || mcpHealth === 'checking') {
      return 'Checking backend health';
    }

    return 'One or more backend services need attention';
  }, [mcpHealth, ragHealth]);

  async function handleSend() {
    const trimmedQuery = query.trim();

    if (!trimmedQuery || isSending) {
      return;
    }

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmedQuery,
    };

    setQuery('');
    setError(null);
    setIsSending(true);
    setMessages((current) => [...current, userMessage]);

    try {
      const [sourceResult, answerResult] = await Promise.allSettled([
        fetchPolicySources(config, trimmedQuery),
        fetchAnswer(config, trimmedQuery),
      ]);

      if (sourceResult.status === 'fulfilled') {
        setSources(sourceResult.value);
      } else {
        setSources([]);
      }

      if (answerResult.status === 'rejected') {
        throw answerResult.reason;
      }

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: answerResult.value.answer,
        citations: answerResult.value.citations,
      };

      setMessages((current) => [...current, assistantMessage]);

      if (sourceResult.status === 'rejected') {
        setError(
          'The assistant answered, but source retrieval failed. Check the MCP URL and try again.'
        );
      }
    } catch (sendError) {
      const message =
        sendError instanceof Error
          ? sendError.message
          : 'The backend request failed. Check the configured URLs and running services.';

      setError(message);
      setMessages((current) => [
        ...current,
        {
          id: `assistant-error-${Date.now()}`,
          role: 'assistant',
          text: `I could not complete that request. ${message}`,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  function handleApplyConfig() {
    setConfig({
      ragBaseUrl: normalizeUrl(draftConfig.ragBaseUrl),
      mcpBaseUrl: normalizeUrl(draftConfig.mcpBaseUrl),
      userHeader: draftConfig.userHeader.trim() || DEFAULT_CONFIG.userHeader,
    });
    setError(null);
  }

  function handleResetThread() {
    setMessages([WELCOME_MESSAGE]);
    setSources([]);
    setError(null);
    setQuery('');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>STATE POLICY RAG UI</Text>
            <Text style={styles.title}>Policy-grounded assistant for state teams</Text>
            <Text style={styles.subtitle}>
              This client is wired to your local `state-policy-rag-starter` services, with live
              `/ask`, `/search_policies`, and backend health checks.
            </Text>
          </View>

          <View style={styles.statusRow}>
            <StatusPill label="RAG API" value={healthLabel(ragHealth)} tone={healthTone(ragHealth)} />
            <StatusPill
              label="MCP Search"
              value={healthLabel(mcpHealth)}
              tone={healthTone(mcpHealth)}
            />
            <StatusPill label="Backend" value={statusSummary} tone="neutral" wide />
          </View>
        </View>

        <View style={[styles.content, isWide && styles.contentWide]}>
          <View style={[styles.chatPanel, isWide && styles.chatPanelWide]}>
            <View style={styles.chatHeader}>
              <Text style={styles.sectionTitle}>Conversation</Text>
              <Pressable style={styles.secondaryButton} onPress={handleResetThread}>
                <Ionicons name="refresh-outline" size={16} color="#DCEBFF" />
                <Text style={styles.secondaryButtonText}>New thread</Text>
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="warning-outline" size={16} color="#FFD7BA" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <ScrollView contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false}>
              {messages.map((message) => (
                <View
                  key={message.id}
                  style={[
                    styles.messageBubble,
                    message.role === 'user' ? styles.userBubble : styles.assistantBubble,
                  ]}>
                  <Text
                    style={[
                      styles.messageRole,
                      message.role === 'user' ? styles.userRole : styles.assistantRole,
                    ]}>
                    {message.role === 'user' ? 'You' : 'Assistant'}
                  </Text>
                  <Text style={styles.messageText}>{message.text}</Text>

                  {message.citations && message.citations.length > 0 ? (
                    <View style={styles.citationRow}>
                      {message.citations.map((citation) => (
                        <View key={`${message.id}-${citation}`} style={styles.citationChip}>
                          <Ionicons name="document-text-outline" size={14} color="#7FE2D6" />
                          <Text style={styles.citationChipText}>{citation}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}

              {isSending ? (
                <View style={[styles.messageBubble, styles.assistantBubble, styles.loadingBubble]}>
                  <Text style={[styles.messageRole, styles.assistantRole]}>Assistant</Text>
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color="#7FE2D6" size="small" />
                    <Text style={styles.loadingText}>Querying the starter backend...</Text>
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.composer}>
              <TextInput
                placeholder="Ask a policy question..."
                placeholderTextColor="#7793B5"
                style={styles.input}
                value={query}
                editable={!isSending}
                onChangeText={setQuery}
                onSubmitEditing={handleSend}
                returnKeyType="send"
              />
              <Pressable
                style={[styles.primaryButton, isSending && styles.primaryButtonDisabled]}
                onPress={handleSend}
                disabled={isSending}>
                <Ionicons name="arrow-up" size={18} color="#06172F" />
              </Pressable>
            </View>
          </View>

          <View style={[styles.sidePanel, isWide && styles.sidePanelWide]}>
            <View style={styles.sideCard}>
              <Text style={styles.sectionTitle}>API Config</Text>
              <Text style={styles.sideLead}>
                Defaults point to your local `state-policy-rag-starter` services using
                `127.0.0.1`, which is the more reliable local path on this setup. On a physical
                phone, replace these with your computer&apos;s LAN IP.
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>RAG Service URL</Text>
                <TextInput
                  style={styles.sideInput}
                  value={draftConfig.ragBaseUrl}
                  onChangeText={(value) => setDraftConfig((current) => ({ ...current, ragBaseUrl: value }))}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>MCP Service URL</Text>
                <TextInput
                  style={styles.sideInput}
                  value={draftConfig.mcpBaseUrl}
                  onChangeText={(value) => setDraftConfig((current) => ({ ...current, mcpBaseUrl: value }))}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>User Header</Text>
                <TextInput
                  style={styles.sideInput}
                  value={draftConfig.userHeader}
                  onChangeText={(value) => setDraftConfig((current) => ({ ...current, userHeader: value }))}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <Pressable style={styles.applyButton} onPress={handleApplyConfig}>
                <Ionicons name="settings-outline" size={16} color="#06172F" />
                <Text style={styles.applyButtonText}>Apply settings</Text>
              </Pressable>
            </View>

            <View style={styles.sideCard}>
              <Text style={styles.sectionTitle}>Sources</Text>
              <Text style={styles.sideLead}>
                The MCP search results for the latest question appear here so you can inspect the
                evidence before trusting the answer.
              </Text>

              {sources.length > 0 ? (
                sources.map((source, index) => (
                  <View key={`${source.source}-${source.section}-${index}`} style={styles.sourceCard}>
                    <View style={styles.sourceHeader}>
                      <Text style={styles.sourceTitle}>{source.source}</Text>
                      <Text style={styles.sourceSection}>{source.section}</Text>
                    </View>
                    <Text style={styles.sourceExcerpt}>{source.text}</Text>
                  </View>
                ))
              ) : (
                <View style={styles.emptyState}>
                  <Ionicons name="document-text-outline" size={20} color="#7C96B7" />
                  <Text style={styles.emptyStateText}>
                    Ask a question to populate the evidence panel from `/search_policies`.
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

async function fetchHealth(url: string) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Health check failed for ${url}`);
  }

  return response.json();
}

async function fetchPolicySources(config: ApiConfig, query: string) {
  const response = await fetch(`${config.mcpBaseUrl}/search_policies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      user: config.userHeader,
    },
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    throw new Error('Policy search failed.');
  }

  const data = (await response.json()) as { chunks?: SourceChunk[] };
  return data.chunks ?? [];
}

async function fetchAnswer(config: ApiConfig, query: string) {
  const response = await fetch(`${config.ragBaseUrl}/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      user: config.userHeader,
    },
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    throw new Error('The RAG service returned an error.');
  }

  return (await response.json()) as { answer: string; citations?: string[] };
}

function healthLabel(state: HealthState) {
  switch (state) {
    case 'healthy':
      return 'Healthy';
    case 'error':
      return 'Error';
    default:
      return 'Checking';
  }
}

function healthTone(state: HealthState): 'good' | 'warn' | 'neutral' {
  switch (state) {
    case 'healthy':
      return 'good';
    case 'error':
      return 'warn';
    default:
      return 'neutral';
  }
}

function normalizeUrl(url: string) {
  return url.trim().replace(/\/+$/, '');
}

function StatusPill({
  label,
  value,
  tone,
  wide,
}: {
  label: string;
  value: string;
  tone: 'good' | 'warn' | 'neutral';
  wide?: boolean;
}) {
  return (
    <View style={[styles.statusPill, wide && styles.statusPillWide]}>
      <Text style={styles.statusLabel}>{label}</Text>
      <Text
        style={[
          styles.statusValue,
          tone === 'good'
            ? styles.statusGood
            : tone === 'warn'
              ? styles.statusWarn
              : styles.statusNeutral,
        ]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#07111F',
  },
  page: {
    flex: 1,
    backgroundColor: '#07111F',
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  header: {
    gap: 16,
    paddingTop: 12,
    paddingBottom: 18,
  },
  eyebrow: {
    color: '#7FE2D6',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  title: {
    color: '#F6FBFF',
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 36,
    marginBottom: 8,
  },
  subtitle: {
    color: '#B5C8E3',
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 760,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statusPill: {
    backgroundColor: '#102238',
    borderColor: '#173453',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 120,
  },
  statusPillWide: {
    minWidth: 220,
    flexShrink: 1,
  },
  statusLabel: {
    color: '#8EA6C4',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  statusValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusGood: {
    color: '#7FE2D6',
  },
  statusWarn: {
    color: '#FFD7BA',
  },
  statusNeutral: {
    color: '#DCEBFF',
  },
  content: {
    flex: 1,
    gap: 16,
  },
  contentWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  chatPanel: {
    flex: 1.4,
    backgroundColor: '#0C1B2E',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#173453',
    padding: 18,
    minHeight: 520,
  },
  chatPanelWide: {
    minHeight: 640,
  },
  sidePanel: {
    gap: 16,
  },
  sidePanelWide: {
    width: 360,
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#F6FBFF',
    fontSize: 18,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#102238',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1E4063',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  secondaryButtonText: {
    color: '#DCEBFF',
    fontSize: 14,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#332017',
    borderColor: '#62412F',
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: '#FFE6D5',
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
  },
  messages: {
    gap: 12,
    paddingBottom: 24,
  },
  messageBubble: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    maxWidth: '92%',
    borderWidth: 1,
  },
  assistantBubble: {
    backgroundColor: '#102238',
    borderColor: '#173453',
    alignSelf: 'flex-start',
  },
  userBubble: {
    backgroundColor: '#16385A',
    borderColor: '#23537F',
    alignSelf: 'flex-end',
  },
  loadingBubble: {
    minWidth: 260,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: '#DCEBFF',
    fontSize: 14,
  },
  messageRole: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  assistantRole: {
    color: '#7FE2D6',
  },
  userRole: {
    color: '#DCEBFF',
  },
  messageText: {
    color: '#F6FBFF',
    fontSize: 15,
    lineHeight: 23,
  },
  citationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  citationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0A1626',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1B3551',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  citationChipText: {
    color: '#C8D8EE',
    fontSize: 12,
    fontWeight: '600',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 'auto',
    paddingTop: 16,
  },
  input: {
    flex: 1,
    backgroundColor: '#091321',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#173453',
    color: '#F6FBFF',
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  primaryButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#7FE2D6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  sideCard: {
    backgroundColor: '#0C1B2E',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#173453',
    padding: 18,
    gap: 14,
  },
  sideLead: {
    color: '#B5C8E3',
    fontSize: 14,
    lineHeight: 21,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    color: '#DCEBFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sideInput: {
    backgroundColor: '#091321',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#173453',
    color: '#F6FBFF',
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  applyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7FE2D6',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  applyButtonText: {
    color: '#06172F',
    fontSize: 14,
    fontWeight: '700',
  },
  sourceCard: {
    backgroundColor: '#102238',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#173453',
    padding: 14,
    gap: 8,
  },
  sourceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  sourceTitle: {
    color: '#F6FBFF',
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  sourceSection: {
    color: '#7FE2D6',
    fontSize: 13,
    fontWeight: '700',
  },
  sourceExcerpt: {
    color: '#C8D8EE',
    fontSize: 14,
    lineHeight: 21,
  },
  emptyState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#102238',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#173453',
    padding: 14,
  },
  emptyStateText: {
    color: '#C8D8EE',
    fontSize: 14,
    lineHeight: 21,
    flex: 1,
  },
});
