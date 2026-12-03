import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './src/theme';
import { defaultServerUrl, mobileApi } from './src/services/api';
import type {
  ChatMessage,
  GapBookmark,
  HealthInfo,
  Paper,
  ResearchReport,
  ScholarlyResult,
  Workspace,
} from './src/types';

type Tab = 'discover' | 'corpus' | 'copilot' | 'saved' | 'settings';

const STORAGE_URL_KEY = 'gappulse_server_url';

export default function App() {
  const [tab, setTab] = useState<Tab>('discover');
  const [serverUrl, setServerUrl] = useState(defaultServerUrl());
  const [urlInput, setUrlInput] = useState(defaultServerUrl());
  const [workspaceId, setWorkspaceId] = useState('default');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [bookmarks, setBookmarks] = useState<GapBookmark[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [report, setReport] = useState<ResearchReport | null>(null);

  // Discover state
  const [topic, setTopic] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [stageText, setStageText] = useState<string | null>(null);

  // Corpus & Scholarly state
  const [uploading, setUploading] = useState(false);
  const [scholarlyQuery, setScholarlyQuery] = useState('');
  const [scholarlyHits, setScholarlyHits] = useState<ScholarlyResult[]>([]);
  const [searching, setSearching] = useState(false);

  // Copilot state
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_URL_KEY).then((saved) => {
      if (saved) {
        setServerUrl(saved);
        setUrlInput(saved);
      }
    });
  }, []);

  const refreshAll = useCallback(
    async (base = serverUrl, wsId = workspaceId) => {
      try {
        const [h, wsList, pList, bList, cList, repList] = await Promise.all([
          mobileApi.health(base, wsId),
          mobileApi.workspaces(base),
          mobileApi.papers(base, wsId),
          mobileApi.bookmarks(base, wsId),
          mobileApi.chatList(base, wsId),
          mobileApi.reports(base, wsId),
        ]);
        setHealth(h);
        setWorkspaces(wsList);
        setPapers(pList);
        setBookmarks(bList);
        setChat(cList);
        if (repList.length > 0 && !report) {
          const full = await mobileApi.getReport(base, repList[0].report_id);
          setReport(full);
        }
      } catch {
        setHealth(null);
      }
    },
    [serverUrl, workspaceId, report],
  );

  useEffect(() => {
    refreshAll(serverUrl, workspaceId);
  }, [serverUrl, workspaceId]);

  // Live WebSocket sync with Web & Backend
  useEffect(() => {
    let ws: WebSocket | null = null;
    let disposed = false;
    const wsBase = serverUrl.replace(/^http/i, 'ws').replace(/\/+$/, '');
    const wsEndpoint = `${wsBase}/ws/workspace/${encodeURIComponent(workspaceId)}`;

    const connect = () => {
      try {
        ws = new WebSocket(wsEndpoint);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (!disposed) setTimeout(connect, 3500);
        };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.event === 'analysis.stage') {
              setStageText(`${msg.payload.title} (${msg.payload.progress || 0}%)`);
            } else if (
              msg.event === 'paper.indexed' ||
              msg.event === 'paper.deleted' ||
              msg.event === 'analysis.complete' ||
              msg.event === 'gap.bookmarked' ||
              msg.event === 'gap.updated' ||
              msg.event === 'chat.message'
            ) {
              refreshAll(serverUrl, workspaceId);
            }
          } catch {
            // ignore malformed
          }
        };
      } catch {
        setWsConnected(false);
      }
    };
    connect();
    return () => {
      disposed = true;
      ws?.close();
    };
  }, [serverUrl, workspaceId, refreshAll]);

  const handleAnalyze = async () => {
    if (topic.trim().length < 5) {
      Alert.alert('Topic too short', 'Please enter at least 5 characters.');
      return;
    }
    setAnalyzing(true);
    setStageText('Running Hybrid Retrieval & 6-Stage Agents...');
    try {
      const res = await mobileApi.analyze(serverUrl, workspaceId, topic.trim());
      setReport(res);
      setStageText(null);
      refreshAll(serverUrl, workspaceId);
    } catch (e: any) {
      Alert.alert('Analysis Failed', e.message);
      setStageText(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const handlePickPdf = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      setUploading(true);
      const uploaded = await mobileApi.uploadPdf(serverUrl, workspaceId, {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });
      Alert.alert('Indexed', `${uploaded.title} (${uploaded.chunks} chunks)`);
      refreshAll(serverUrl, workspaceId);
    } catch (e: any) {
      Alert.alert('Upload Failed', e.message);
    } finally {
      setUploading(false);
    }
  };

  const handleScholarlySearch = async () => {
    if (scholarlyQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await mobileApi.scholarlySearch(serverUrl, scholarlyQuery.trim());
      setScholarlyHits(res.results);
    } catch (e: any) {
      Alert.alert('Search Error', e.message);
    } finally {
      setSearching(false);
    }
  };

  const handleImportScholarly = async (item: ScholarlyResult) => {
    try {
      const res = await mobileApi.scholarlyIngest(serverUrl, item, workspaceId);
      Alert.alert('Imported', `${res.title}\nMode: ${res.full_pdf ? 'Full PDF' : 'Abstract'}`);
      refreshAll(serverUrl, workspaceId);
    } catch (e: any) {
      Alert.alert('Import Error', e.message);
    }
  };

  const handleShareReport = async () => {
    if (!report) return;
    const summary = report.candidate_gaps
      .map((g, i) => `${i + 1}. ${g.title} (${g.confidence})\nRQ: ${g.possible_research_question}`)
      .join('\n\n');
    await Share.share({
      title: `Research Gaps: ${report.topic}`,
      message: `GapPulse AI Report: ${report.topic}\n\n${report.synthesis}\n\nCandidate Gaps:\n${summary}`,
    });
  };

  const handleSendChat = async () => {
    if (chatInput.trim().length < 2 || chatBusy) return;
    const q = chatInput.trim();
    setChatInput('');
    setChatBusy(true);
    try {
      const res = await mobileApi.chatSend(serverUrl, workspaceId, q);
      setChat((prev) => [...prev, res.user_message, res.assistant_message]);
    } catch (e: any) {
      Alert.alert('Chat Error', e.message);
    } finally {
      setChatBusy(false);
    }
  };

  const saveServerUrl = async () => {
    const clean = urlInput.trim().replace(/\/+$/, '');
    if (!clean) return;
    await AsyncStorage.setItem(STORAGE_URL_KEY, clean);
    setServerUrl(clean);
    Alert.alert('Server Updated', `Connected target set to ${clean}`);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        <StatusBar style="light" />

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logoBadge}>
              <Text style={styles.logoText}>GP</Text>
            </View>
            <View>
              <Text style={styles.brandTitle}>GapPulse AI</Text>
              <Text style={styles.brandSub}>Mobile Research Companion</Text>
            </View>
          </View>
          <View style={[styles.syncPill, wsConnected ? styles.syncOn : styles.syncOff]}>
            <View style={[styles.dot, { backgroundColor: wsConnected ? colors.emerald : colors.amber }]} />
            <Text style={styles.syncText}>{wsConnected ? 'LIVE' : health ? 'HTTP' : 'OFFLINE'}</Text>
          </View>
        </View>

        {/* Body */}
        <View style={styles.body}>
          {tab === 'discover' && (
            <ScrollView contentContainerStyle={styles.scrollPad}>
              {/* KPI Strip */}
              <View style={styles.kpiRow}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiVal}>{papers.length}</Text>
                  <Text style={styles.kpiLbl}>Papers</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiVal}>{health?.indexed_chunks ?? 0}</Text>
                  <Text style={styles.kpiLbl}>Chunks</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiVal}>{bookmarks.length}</Text>
                  <Text style={styles.kpiLbl}>Saved</Text>
                </View>
              </View>

              {/* Topic Runner */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Real-Time Gap Discovery</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  numberOfLines={3}
                  placeholder="Enter research topic or question..."
                  placeholderTextColor={colors.muted}
                  value={topic}
                  onChangeText={setTopic}
                />
                {stageText && (
                  <View style={styles.stageBanner}>
                    <ActivityIndicator size="small" color={colors.emerald} />
                    <Text style={styles.stageLabel}>{stageText}</Text>
                  </View>
                )}
                <TouchableOpacity
                  style={[styles.primaryBtn, analyzing && { opacity: 0.5 }]}
                  onPress={handleAnalyze}
                  disabled={analyzing}
                >
                  <Ionicons name="sparkles" size={16} color="#06090f" />
                  <Text style={styles.primaryBtnTxt}>{analyzing ? 'Analyzing Corpus...' : 'Find Research Gaps'}</Text>
                </TouchableOpacity>
                {papers.length === 0 && (
                  <TouchableOpacity
                    style={[styles.secBtn, { marginTop: 10, justifyContent: 'center', borderColor: colors.emerald }]}
                    onPress={async () => {
                      try {
                        const res = await mobileApi.demoSeed(serverUrl, workspaceId);
                        Alert.alert('Demo Corpus Loaded', `Indexed ${res.seeded_count} curated papers.`);
                        if (!topic.trim()) setTopic('Explainable federated vision transformers under domain shift');
                        refreshAll(serverUrl, workspaceId);
                      } catch (e: any) {
                        Alert.alert('Error', e.message);
                      }
                    }}
                  >
                    <Ionicons name="flash-outline" size={15} color={colors.emerald} />
                    <Text style={[styles.secBtnTxt, { color: colors.emerald }]}>1-Tap Load 4 Demo Papers</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Report View */}
              {report && (
                <View style={{ gap: 12 }}>
                  <View style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.badgeMono}>{report.mode.toUpperCase()} · {report.duration_ms}ms</Text>
                      <TouchableOpacity onPress={handleShareReport} style={styles.shareBtn}>
                        <Ionicons name="share-outline" size={16} color={colors.cyan} />
                        <Text style={{ color: colors.cyan, fontSize: 12, fontWeight: '600' }}>Share</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={[styles.cardTitle, { marginTop: 6 }]}>{report.topic}</Text>
                    <Text style={styles.bodyTxt}>{report.synthesis}</Text>
                  </View>

                  {report.candidate_gaps.map((g, idx) => (
                    <View key={idx} style={styles.card}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.badgeMono}>GAP #{idx + 1}</Text>
                        <Text style={styles.confBadge}>{g.confidence}</Text>
                      </View>
                      <Text style={[styles.cardTitle, { marginTop: 6 }]}>{g.title}</Text>
                      <Text style={styles.scoreLine}>
                        Novelty {g.novelty_score} · Feasibility {g.feasibility_score} · Impact {g.impact_score}
                      </Text>
                      <Text style={styles.bodyTxt}>{g.description}</Text>
                      <View style={styles.rqBox}>
                        <Text style={styles.rqTitle}>Research Question</Text>
                        <Text style={styles.bodyTxt}>{g.possible_research_question}</Text>
                      </View>
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={styles.secBtn}
                          onPress={async () => {
                            try {
                              const nov = await mobileApi.noveltyCheck(serverUrl, g.title, g.possible_research_question);
                              Alert.alert(
                                'Live Novelty Check',
                                `${nov.saturation_status}\nRecent (2023+) matches: ${nov.recent_matches_count}/${nov.total_matches_checked}`,
                              );
                            } catch (e: any) {
                              Alert.alert('Error', e.message);
                            }
                          }}
                        >
                          <Ionicons name="globe-outline" size={14} color={colors.cyan} />
                          <Text style={styles.secBtnTxt}>Novelty Check</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secBtn}
                          onPress={async () => {
                            try {
                              await mobileApi.saveBookmark(serverUrl, {
                                workspace_id: workspaceId,
                                report_id: report.report_id,
                                gap_index: idx,
                                title: g.title,
                                description: g.description,
                                research_question: g.possible_research_question,
                                confidence: g.confidence,
                                novelty_score: g.novelty_score,
                                feasibility_score: g.feasibility_score,
                                impact_score: g.impact_score,
                                status: 'candidate',
                              });
                              Alert.alert('Saved', 'Gap bookmarked to workspace.');
                              refreshAll(serverUrl, workspaceId);
                            } catch (e: any) {
                              Alert.alert('Error', e.message);
                            }
                          }}
                        >
                          <Ionicons name="bookmark-outline" size={14} color={colors.amber} />
                          <Text style={[styles.secBtnTxt, { color: colors.amber }]}>Bookmark</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          )}

          {tab === 'corpus' && (
            <ScrollView contentContainerStyle={styles.scrollPad}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Upload PDF Paper</Text>
                <TouchableOpacity style={styles.uploadZone} onPress={handlePickPdf} disabled={uploading}>
                  {uploading ? (
                    <ActivityIndicator color={colors.emerald} />
                  ) : (
                    <Ionicons name="cloud-upload-outline" size={28} color={colors.emerald} />
                  )}
                  <Text style={styles.uploadTxt}>{uploading ? 'Indexing PDF...' : 'Tap to pick PDF from device'}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Search arXiv & OpenAlex</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="e.g. federated learning healthcare"
                    placeholderTextColor={colors.muted}
                    value={scholarlyQuery}
                    onChangeText={setScholarlyQuery}
                  />
                  <TouchableOpacity style={styles.searchBtn} onPress={handleScholarlySearch} disabled={searching}>
                    {searching ? (
                      <ActivityIndicator size="small" color="#06090f" />
                    ) : (
                      <Ionicons name="search" size={18} color="#06090f" />
                    )}
                  </TouchableOpacity>
                </View>
                {scholarlyHits.map((hit) => (
                  <View key={hit.id} style={styles.hitItem}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.hitTitle} numberOfLines={2}>{hit.title}</Text>
                      <Text style={styles.hitMeta}>{hit.year || 'N/A'} · {hit.source.toUpperCase()} · {hit.authors}</Text>
                    </View>
                    <TouchableOpacity style={styles.importBtn} onPress={() => handleImportScholarly(hit)}>
                      <Text style={styles.importBtnTxt}>Import</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Indexed Papers ({papers.length})</Text>
                {papers.map((p) => (
                  <View key={p.paper_id} style={styles.hitItem}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.hitTitle}>{p.title}</Text>
                      <Text style={styles.hitMeta}>{p.pages} pages · {p.chunks} chunks · {p.source_type}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={async () => {
                        await mobileApi.deletePaper(serverUrl, p.paper_id);
                        refreshAll(serverUrl, workspaceId);
                      }}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.rose} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </ScrollView>
          )}

          {tab === 'copilot' && (
            <View style={{ flex: 1 }}>
              <FlatList
                data={chat}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.scrollPad}
                ListEmptyComponent={
                  <Text style={[styles.bodyTxt, { textAlign: 'center', marginTop: 40 }]}>
                    Ask grounded questions across your {papers.length} workspace papers.
                  </Text>
                }
                renderItem={({ item }) => (
                  <View style={[styles.bubble, item.role === 'user' ? styles.userBubble : styles.botBubble]}>
                    <Text style={[styles.bubbleTxt, item.role === 'user' && { color: '#06090f', fontWeight: '600' }]}>
                      {item.content}
                    </Text>
                    {item.citations?.slice(0, 3).map((c) => (
                      <Text key={c.evidence_id} style={styles.citLine}>
                        [{c.evidence_id}] {c.paper_title} (p.{c.page})
                      </Text>
                    ))}
                  </View>
                )}
              />
              <View style={styles.chatBar}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Ask your literature corpus..."
                  placeholderTextColor={colors.muted}
                  value={chatInput}
                  onChangeText={setChatInput}
                />
                <TouchableOpacity style={styles.searchBtn} onPress={handleSendChat} disabled={chatBusy}>
                  {chatBusy ? (
                    <ActivityIndicator size="small" color="#06090f" />
                  ) : (
                    <Ionicons name="send" size={16} color="#06090f" />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {tab === 'saved' && (
            <ScrollView contentContainerStyle={styles.scrollPad}>
              <Text style={[styles.cardTitle, { marginBottom: 10 }]}>Saved Research Gaps ({bookmarks.length})</Text>
              {bookmarks.map((b) => (
                <View key={b.id} style={[styles.card, { marginBottom: 10 }]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.badgeMono}>{b.status.toUpperCase()}</Text>
                    <Text style={styles.scoreLine}>N:{b.novelty_score} · F:{b.feasibility_score}</Text>
                  </View>
                  <Text style={[styles.cardTitle, { marginTop: 6 }]}>{b.title}</Text>
                  <View style={styles.actionRow}>
                    {(['candidate', 'validated', 'in_progress'] as const).map((st) => (
                      <TouchableOpacity
                        key={st}
                        style={[styles.secBtn, b.status === st && { borderColor: colors.emerald }]}
                        onPress={async () => {
                          await mobileApi.updateBookmark(serverUrl, b.id, st);
                          refreshAll(serverUrl, workspaceId);
                        }}
                      >
                        <Text style={styles.secBtnTxt}>{st.replace('_', ' ')}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
          )}

          {tab === 'settings' && (
            <ScrollView contentContainerStyle={styles.scrollPad}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Backend Server Connection</Text>
                <Text style={styles.bodyTxt}>
                  Paste the URL from Web App → &quot;Pair Mobile App&quot; QR modal (e.g. http://192.168.x.x:8000).
                </Text>
                <TextInput
                  style={[styles.input, { marginTop: 10 }]}
                  value={urlInput}
                  onChangeText={setUrlInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 10 }]} onPress={saveServerUrl}>
                  <Text style={styles.primaryBtnTxt}>Connect & Save URL</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Active Workspace</Text>
                {workspaces.map((w) => (
                  <TouchableOpacity
                    key={w.id}
                    style={[styles.hitItem, workspaceId === w.id && { borderColor: colors.emerald, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10 }]}
                    onPress={() => {
                      setWorkspaceId(w.id);
                      setReport(null);
                    }}
                  >
                    <View>
                      <Text style={styles.hitTitle}>{w.name}</Text>
                      <Text style={styles.hitMeta}>{w.domain} · {w.paper_count} papers</Text>
                    </View>
                    {workspaceId === w.id && <Ionicons name="checkmark-circle" size={18} color={colors.emerald} />}
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          )}
        </View>

        {/* Bottom Tab Bar */}
        <View style={styles.tabBar}>
          {(
            [
              { id: 'discover', label: 'Discover', icon: 'sparkles-outline' },
              { id: 'corpus', label: 'Corpus', icon: 'library-outline' },
              { id: 'copilot', label: 'Copilot', icon: 'chatbubble-ellipses-outline' },
              { id: 'saved', label: 'Saved', icon: 'bookmark-outline' },
              { id: 'settings', label: 'Connect', icon: 'settings-outline' },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <TouchableOpacity key={t.id} style={styles.tabItem} onPress={() => setTab(t.id)}>
                <Ionicons name={t.icon as any} size={20} color={active ? colors.emerald : colors.muted} />
                <Text style={[styles.tabLbl, active && { color: colors.emerald, fontWeight: '700' }]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: '#06090f', fontWeight: '800', fontSize: 13 },
  brandTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  brandSub: { color: colors.muted, fontSize: 11 },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  syncOn: { borderColor: 'rgba(16,185,129,0.4)', backgroundColor: 'rgba(16,185,129,0.12)' },
  syncOff: { borderColor: 'rgba(245,158,11,0.4)', backgroundColor: 'rgba(245,158,11,0.12)' },
  dot: { width: 7, height: 7, borderRadius: 99 },
  syncText: { color: colors.text, fontSize: 10, fontWeight: '700' },
  body: { flex: 1 },
  scrollPad: { padding: 16, gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kpiVal: { color: colors.emerald, fontSize: 20, fontWeight: '800' },
  kpiLbl: { color: colors.muted, fontSize: 11, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  bodyTxt: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  textArea: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    padding: 12,
    marginTop: 10,
    minHeight: 78,
    textAlignVertical: 'top',
    fontSize: 13,
  },
  input: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  primaryBtn: {
    marginTop: 12,
    backgroundColor: colors.emerald,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnTxt: { color: '#06090f', fontWeight: '800', fontSize: 13 },
  stageBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(16,185,129,0.1)',
  },
  stageLabel: { color: colors.emerald, fontSize: 12, fontWeight: '600', flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badgeMono: { color: colors.emerald, fontSize: 11, fontWeight: '700' },
  confBadge: {
    color: colors.amber,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(245,158,11,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  scoreLine: { color: colors.cyan, fontSize: 11, fontWeight: '600', marginTop: 4 },
  rqBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
  },
  rqTitle: { color: colors.emerald, fontSize: 11, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  secBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secBtnTxt: { color: colors.cyan, fontSize: 12, fontWeight: '600' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  uploadZone: {
    marginTop: 12,
    height: 110,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  uploadTxt: { color: colors.emerald, fontSize: 13, fontWeight: '600' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  searchBtn: {
    backgroundColor: colors.emerald,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  hitTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
  hitMeta: { color: colors.muted, fontSize: 11, marginTop: 2 },
  importBtn: {
    backgroundColor: 'rgba(16,185,129,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  importBtnTxt: { color: colors.emerald, fontSize: 12, fontWeight: '700' },
  bubble: { borderRadius: 14, padding: 12, marginBottom: 10, maxWidth: '88%' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.emerald },
  botBubble: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bubbleTxt: { color: colors.text, fontSize: 13, lineHeight: 19 },
  citLine: { color: colors.cyan, fontSize: 11, marginTop: 6 },
  chatBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3 },
  tabLbl: { color: colors.muted, fontSize: 10, fontWeight: '500' },
});
