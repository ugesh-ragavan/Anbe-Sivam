import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Brain,
  Check,
  Edit3,
  Feather,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  JournalEntry,
  LifePillar,
  MemoryCategory,
  MemoryItem,
  MoodEmotion,
  ResilienceReceipt,
  SivamDatabase,
} from '../types';
import { JOURNAL_PROMPTS, MOOD_EMOTIONS } from '../data/exercises';
import { requestJournalFollowUps, requestWeaveDailyStory } from '../services/sivamBrain';
import { evaluateCrisisSafety } from '../services/crisisController';
import { DEFAULT_CORE_PILLARS, getTodayIsoDate, normalizePillarId } from '../services/anbuAgent';

export interface JournalPageProps {
  db: SivamDatabase;
  onCreateEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<JournalEntry>;
  onUpdateEntry: (entry: JournalEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onAddReceipt: (input: { title: string; context: string; pillar: string }) => void;
  onDeleteReceipt: (id: string) => void;
  onSaveMemory: (text: string, category: MemoryCategory) => Promise<{ ok: boolean; reason?: string }>;
  onUpdateMemory: (id: string, text: string, category: MemoryCategory) => Promise<void>;
  onTogglePinMemory: (id: string) => void;
  onDeleteMemory: (id: string) => Promise<void>;
  onTriggerCrisis: (sourceText: string, reason?: string | null) => void;
}

type JournalTab = 'story' | 'sanctuary' | 'receipts' | 'memory';

export const JournalPage: React.FC<JournalPageProps> = ({
  db,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
  onAddReceipt,
  onDeleteReceipt,
  onSaveMemory,
  onUpdateMemory,
  onTogglePinMemory,
  onDeleteMemory,
  onTriggerCrisis,
}) => {
  const [activeTab, setActiveTab] = useState<JournalTab>('story');

  const pillars: LifePillar[] = useMemo(
    () => (db.pillars && db.pillars.length > 0 ? db.pillars : DEFAULT_CORE_PILLARS),
    [db.pillars]
  );
  const activePillars = useMemo(() => pillars.filter((p) => !p.archived), [pillars]);
  const pillarNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of pillars) map[p.id] = p.name;
    return map;
  }, [pillars]);

  // --- Tab 1: Living Story Timeline ---
  const [weavingStory, setWeavingStory] = useState(false);
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null);
  const [storyEditTitle, setStoryEditTitle] = useState('');
  const [storyEditBody, setStoryEditBody] = useState('');
  const [appendStoryId, setAppendStoryId] = useState<string | null>(null);
  const [appendNoteText, setAppendNoteText] = useState('');

  // --- Tab 2: Freeform Sanctuary ---
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [moodEmotion, setMoodEmotion] = useState<MoodEmotion | ''>('');
  const [moodIntensity, setMoodIntensity] = useState<number>(5);
  const [selectedPillars, setSelectedPillars] = useState<string[]>([]);
  const [followUpQuestions, setFollowUpQuestions] = useState<string[]>([]);
  const [reflectionLine, setReflectionLine] = useState<string>('');
  const [askingFollowUp, setAskingFollowUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDictating, setIsDictating] = useState(false);

  // --- Tab 3: Receipts of Resilience Vault ---
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptPillarFilter, setReceiptPillarFilter] = useState('all');
  const [newReceiptTitle, setNewReceiptTitle] = useState('');
  const [newReceiptContext, setNewReceiptContext] = useState('');
  const [newReceiptPillar, setNewReceiptPillar] = useState('mind');

  // --- Tab 4: Core Memory Ledger ---
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState<MemoryCategory>('preference');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editMemoryText, setEditMemoryText] = useState('');
  const [editMemoryCat, setEditMemoryCat] = useState<MemoryCategory>('preference');
  const [memoryNotice, setMemoryNotice] = useState<string | null>(null);

  const storyEntries = useMemo(
    () => db.journalEntries.filter((e) => e.entryType === 'auto_story'),
    [db.journalEntries]
  );

  const sanctuaryEntries = useMemo(() => {
    const base = db.journalEntries.filter((e) => e.entryType !== 'auto_story');
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.content.toLowerCase().includes(q) ||
        (e.moodEmotion && e.moodEmotion.toLowerCase().includes(q))
    );
  }, [db.journalEntries, searchQuery]);

  const filteredReceipts = useMemo(() => {
    const list: ResilienceReceipt[] = db.resilienceReceipts || [];
    const q = receiptSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (receiptPillarFilter !== 'all' && normalizePillarId(r.pillar) !== receiptPillarFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.context.toLowerCase().includes(q) ||
        (pillarNameById[normalizePillarId(r.pillar)] || r.pillar).toLowerCase().includes(q)
      );
    });
  }, [db.resilienceReceipts, receiptSearch, receiptPillarFilter, pillarNameById]);

  const sortedMemories = useMemo(
    () => [...db.memories].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))),
    [db.memories]
  );

  // --- Living Story Handlers ---
  const handleWeaveTodayStory = async () => {
    setWeavingStory(true);
    try {
      const completedTasks = (db.rhythmTasks || [])
        .filter((t) => t.completed)
        .slice(0, 6)
        .map((t) => t.title);
      const latestMood = db.moodCheckIns[0]
        ? `${db.moodCheckIns[0].emotion} (${db.moodCheckIns[0].intensity}/10)`
        : 'reflective';
      const woven = await requestWeaveDailyStory({
        userName: db.profile.name || 'Friend',
        messages: db.messages
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .slice(-14)
          .map((m) => ({ role: m.role, text: m.text })),
        completedTasks,
        moodSummary: latestMood,
        pillars: activePillars.map((p) => ({ id: p.id, name: p.name })),
        language: db.settings.conversationMode || db.settings.speechLanguage || 'auto',
      });

      await onCreateEntry({
        title: woven.title,
        content: woven.story,
        moodEmotion: woven.dominantMood,
        moodIntensity: db.moodCheckIns[0]?.intensity ?? null,
        followUpQuestions: [],
        entryType: 'auto_story',
        linkedPillars: woven.linkedPillars,
      });
    } finally {
      setWeavingStory(false);
    }
  };

  const handleSaveStoryEdit = async (entry: JournalEntry) => {
    await onUpdateEntry({
      ...entry,
      title: storyEditTitle.trim() || entry.title,
      content: storyEditBody.trim() || entry.content,
      updatedAt: new Date().toISOString(),
    });
    setEditingStoryId(null);
  };

  const handleAppendNoteToStory = async (entry: JournalEntry) => {
    const note = appendNoteText.trim();
    if (!note) return;
    await onUpdateEntry({
      ...entry,
      content: `${entry.content.trimEnd()}\n\nPersonal note: ${note}`,
      updatedAt: new Date().toISOString(),
    });
    setAppendStoryId(null);
    setAppendNoteText('');
  };

  // --- Freeform Sanctuary Handlers ---
  const resetComposer = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setMoodEmotion('');
    setMoodIntensity(5);
    setSelectedPillars([]);
    setFollowUpQuestions([]);
    setReflectionLine('');
    setErrorMsg(null);
  };

  const handleVoiceDictateSanctuary = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec || isDictating) return;
    const rec = new Rec();
    rec.lang = db.settings.micLanguage || 'en-IN';
    rec.interimResults = false;
    setIsDictating(true);
    rec.onresult = (e) => {
      const spoken = e.results[0]?.[0]?.transcript?.trim();
      if (spoken) {
        setContent((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setIsDictating(false);
    rec.onend = () => setIsDictating(false);
    try {
      rec.start();
    } catch {
      setIsDictating(false);
    }
  };

  const handleAskAnbuReflect = async () => {
    const trimmed = content.trim();
    if (trimmed.length < 10) {
      setErrorMsg('Write a sentence or two first if you want Anbu to read and reflect.');
      return;
    }
    setErrorMsg(null);
    const safety = evaluateCrisisSafety(trimmed);
    if (safety.triggered) {
      onTriggerCrisis(trimmed, safety.matchedReason);
      return;
    }
    setAskingFollowUp(true);
    try {
      const res = await requestJournalFollowUps({
        entryText: trimmed,
        moodEmotion: moodEmotion || null,
        language: db.settings.speechLanguage,
      });
      if (res.crisisTriggered) {
        onTriggerCrisis(trimmed, 'Possible distress or immediate danger detected');
        return;
      }
      setReflectionLine(res.reflection);
      setFollowUpQuestions(res.questions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reflect right now.');
    } finally {
      setAskingFollowUp(false);
    }
  };

  const handleSavePrivateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContent = content.trim();
    if (!trimmedContent) {
      setErrorMsg('Write a few words before saving your private sanctuary entry.');
      return;
    }
    setErrorMsg(null);
    const safety = evaluateCrisisSafety(`${title} ${trimmedContent}`);
    if (safety.triggered) {
      onTriggerCrisis(trimmedContent, safety.matchedReason);
      return;
    }

    setSaving(true);
    try {
      const finalTitle =
        title.trim() ||
        `Sanctuary Note · ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

      if (editingId) {
        const existing = db.journalEntries.find((j) => j.id === editingId);
        if (existing) {
          await onUpdateEntry({
            ...existing,
            title: finalTitle,
            content: trimmedContent,
            moodEmotion: moodEmotion || null,
            moodIntensity: moodEmotion ? moodIntensity : null,
            linkedPillars: selectedPillars,
            followUpQuestions,
            aiReflection: reflectionLine || existing.aiReflection,
            updatedAt: new Date().toISOString(),
          });
        }
      } else {
        await onCreateEntry({
          title: finalTitle,
          content: trimmedContent,
          moodEmotion: moodEmotion || null,
          moodIntensity: moodEmotion ? moodIntensity : null,
          linkedPillars: selectedPillars,
          followUpQuestions,
          aiReflection: reflectionLine || undefined,
          entryType: 'freeform',
        });
      }
      resetComposer();
    } finally {
      setSaving(false);
    }
  };

  const handleStartEditSanctuary = (entry: JournalEntry) => {
    setActiveTab('sanctuary');
    setEditingId(entry.id);
    setTitle(entry.title);
    setContent(entry.content);
    setMoodEmotion(entry.moodEmotion || '');
    setMoodIntensity(entry.moodIntensity || 5);
    setSelectedPillars(entry.linkedPillars || []);
    setFollowUpQuestions(entry.followUpQuestions || []);
    setReflectionLine(entry.aiReflection || '');
    setErrorMsg(null);
  };

  // --- Receipts Handler ---
  const handleAddManualReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReceiptTitle.trim()) return;
    onAddReceipt({
      title: newReceiptTitle.trim(),
      context:
        newReceiptContext.trim() ||
        `Logged personally on ${getTodayIsoDate(0)} as proof of resilience.`,
      pillar: newReceiptPillar,
    });
    setNewReceiptTitle('');
    setNewReceiptContext('');
  };

  // --- Core Memory Ledger Handlers ---
  const handleAddMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryText.trim()) return;
    const res = await onSaveMemory(newMemoryText.trim(), newMemoryCategory);
    if (res.ok) {
      setNewMemoryText('');
      setMemoryNotice('Saved to Anbu’s active context.');
    } else {
      setMemoryNotice(res.reason || 'Could not add memory right now.');
    }
    window.setTimeout(() => setMemoryNotice(null), 2600);
  };

  const handleSaveMemoryEdit = async (id: string) => {
    if (!editMemoryText.trim()) return;
    await onUpdateMemory(id, editMemoryText.trim(), editMemoryCat);
    setEditingMemoryId(null);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#477C83]">
            Living Reflections · Resilience Vault · Transparent Memory
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#234653] mt-1">
            Journal & Story
          </h1>
          <p className="text-sm text-[#58747D] mt-1 max-w-2xl">
            Auto-woven daily chapters, a silent private sanctuary, your factual Receipts of Resilience, and full control over what Anbu remembers.
          </p>
        </div>
      </div>

      {/* 4-Section Tab Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'story', label: 'Living Story', count: storyEntries.length, icon: <BookOpen className="w-3.5 h-3.5" /> },
            { id: 'sanctuary', label: 'Freeform Sanctuary', count: sanctuaryEntries.length, icon: <Feather className="w-3.5 h-3.5" /> },
            { id: 'receipts', label: 'Receipts of Resilience', count: (db.resilienceReceipts || []).length, icon: <Award className="w-3.5 h-3.5" /> },
            { id: 'memory', label: 'What SIVAM Remembers', count: db.memories.length, icon: <Brain className="w-3.5 h-3.5" /> },
          ] as Array<{ id: JournalTab; label: string; count: number; icon: React.ReactNode }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 shrink-0 rounded-full px-4 py-2 text-xs font-semibold border transition ${
                active
                  ? 'bg-[#234653] text-[#F8F4EC] border-[#234653] shadow-sm'
                  : 'bg-[#F8F4EC] text-[#234653] border-[#B9D0CE] hover:bg-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-white/15 text-[#F8F4EC]' : 'bg-[#E9DCC8]/80 text-[#234653]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: AUTO-WOVEN LIVING STORY TIMELINE ================= */}
      {activeTab === 'story' && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-[#B9D0CE]/85 bg-gradient-to-br from-[#F8F4EC] via-[#F2F7F6] to-[#E9DCC8]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#234653]">
                Auto-Woven Daily Reflections
              </h2>
              <p className="text-sm text-[#58747D] mt-1 max-w-xl">
                Anbu weaves a warm 3-sentence daily chapter from your conversations, completed steps, and mood—tagged by your Life Pillars and always editable by you.
              </p>
            </div>
            <button
              type="button"
              onClick={handleWeaveTodayStory}
              disabled={weavingStory}
              className="inline-flex items-center gap-2 shrink-0 rounded-full bg-[#234653] hover:bg-[#1B3741] disabled:opacity-60 text-[#F8F4EC] px-5 py-2.5 text-xs font-semibold shadow-sm transition"
            >
              {weavingStory ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#B9D0CE]" />
              )}
              {weavingStory ? 'Weaving today’s chapter...' : 'Weave Today’s Story with Anbu'}
            </button>
          </div>

          {storyEntries.length === 0 ? (
            <div className="rounded-3xl border border-[#B9D0CE]/75 bg-[#F8F4EC] p-8 text-center space-y-2">
              <p className="font-serif text-xl font-semibold text-[#234653]">
                Your living story starts whenever you’re ready
              </p>
              <p className="text-xs text-[#58747D] max-w-md mx-auto">
                Chat with Anbu on the home screen or tap “Weave Today’s Story with Anbu” above to generate your first 3-sentence daily chapter.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {storyEntries.map((entry) => {
                const isEditing = editingStoryId === entry.id;
                const isAppending = appendStoryId === entry.id;
                return (
                  <article
                    key={entry.id}
                    className="rounded-3xl border border-[#B9D0CE]/80 bg-[#F8F4EC] p-5 sm:p-6 space-y-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#477C83]">
                          {new Date(entry.createdAt).toLocaleDateString('en-US', {
                            weekday: 'long',
                            month: 'short',
                            day: 'numeric',
                          })}
                          {entry.moodEmotion ? ` · Mood: ${entry.moodEmotion}` : ''}
                        </p>
                        {!isEditing && (
                          <h3 className="font-serif text-2xl font-semibold text-[#234653] mt-0.5">
                            {entry.title}
                          </h3>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStoryId(entry.id);
                            setStoryEditTitle(entry.title);
                            setStoryEditBody(entry.content);
                          }}
                          className="p-1.5 rounded-full text-[#58747D] hover:bg-[#E9DCC8]/60 hover:text-[#234653]"
                          title="Edit story"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          className="p-1.5 rounded-full text-[#58747D] hover:bg-red-50 hover:text-[#B85D43]"
                          title="Delete story"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={storyEditTitle}
                          onChange={(e) => setStoryEditTitle(e.target.value)}
                          className="w-full rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 text-sm font-semibold text-[#234653]"
                        />
                        <textarea
                          rows={4}
                          value={storyEditBody}
                          onChange={(e) => setStoryEditBody(e.target.value)}
                          className="w-full rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 text-sm text-[#234653] leading-relaxed"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingStoryId(null)}
                            className="px-3 py-1.5 text-xs font-semibold text-[#58747D]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveStoryEdit(entry)}
                            className="rounded-full bg-[#234653] text-[#F8F4EC] px-4 py-1.5 text-xs font-semibold"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-[#2C4D57] whitespace-pre-wrap leading-relaxed">
                        {entry.content}
                      </p>
                    )}

                    {/* Linked Pillars & Append Note */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE6E5]">
                      <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-[#477C83] font-semibold">
                        {(entry.linkedPillars || []).map((pid) => (
                          <span
                            key={pid}
                            className="rounded-md bg-[#477C83]/10 px-2 py-0.5"
                          >
                            {pillarNameById[normalizePillarId(pid)] || pid}
                          </span>
                        ))}
                      </div>

                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setAppendStoryId(isAppending ? null : entry.id);
                            setAppendNoteText('');
                          }}
                          className="text-xs font-semibold text-[#477C83] hover:text-[#234653]"
                        >
                          {isAppending ? 'Close note' : '+ Append personal note'}
                        </button>
                      )}
                    </div>

                    {isAppending && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={appendNoteText}
                          onChange={(e) => setAppendNoteText(e.target.value)}
                          placeholder="Add a line in your own voice..."
                          className="flex-1 rounded-xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs text-[#234653]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAppendNoteToStory(entry)}
                          className="rounded-full bg-[#477C83] text-white px-3.5 py-2 text-xs font-semibold"
                        >
                          Append
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: FREEFORM SANCTUARY ================= */}
      {activeTab === 'sanctuary' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePrivateEntry}
            className="rounded-3xl border border-[#B9D0CE]/80 bg-[#F8F4EC] p-5 sm:p-7 space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#477C83]" />
                <p className="text-xs font-semibold text-[#234653]">
                  Complete Silence Default · Stored privately without unsolicited advice
                </p>
              </div>
              <button
                type="button"
                onClick={handleVoiceDictateSanctuary}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  isDictating
                    ? 'border-[#C9826B] bg-[#C9826B]/15 text-[#9F553E]'
                    : 'border-[#B9D0CE] bg-white text-[#234653] hover:bg-[#E9DCC8]/40'
                }`}
              >
                {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {isDictating ? 'Listening...' : 'Voice Dictate'}
              </button>
            </div>

            {/* Gentle Prompt Starters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {JOURNAL_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTitle(item.category);
                    setContent((prev) => (prev ? `${prev}\n\n${item.prompt}\n` : `${item.prompt}\n`));
                  }}
                  className="shrink-0 rounded-xl border border-[#B9D0CE] bg-white/80 hover:bg-[#E9DCC8]/50 px-3 py-1.5 text-xs font-medium text-[#234653] transition"
                >
                  {item.category}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#58747D] mb-1">
                  Title (optional)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="e.g., Unfiltered thoughts tonight..."
                  className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653] focus:outline-none focus:border-[#477C83]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#58747D] mb-1">
                  Mood tag
                </label>
                <select
                  value={moodEmotion}
                  onChange={(e) => setMoodEmotion(e.target.value as MoodEmotion | '')}
                  className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
                >
                  <option value="">None</option>
                  {MOOD_EMOTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#58747D] mb-1">
                  Intensity {moodEmotion ? `(${moodIntensity}/10)` : ''}
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  disabled={!moodEmotion}
                  value={moodIntensity}
                  onChange={(e) => setMoodIntensity(Number(e.target.value))}
                  className="w-full mt-2 accent-[#477C83] disabled:opacity-35"
                />
              </div>
            </div>

            {/* Optional Pillar Tags */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#58747D] mr-1">
                Tag Pillars:
              </span>
              {activePillars.map((p) => {
                const chosen = selectedPillars.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setSelectedPillars((prev) =>
                        prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                      )
                    }
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                      chosen
                        ? 'bg-[#477C83] text-white border-[#477C83]'
                        : 'bg-white text-[#44616A] border-[#B9D0CE]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={6000}
              placeholder="Let it all out without editing yourself. By default, Anbu stays completely silent and stores this privately—only reflecting if you explicitly ask below."
              className="w-full rounded-2xl border border-[#B9D0CE] bg-white px-4 py-3 text-sm leading-relaxed text-[#234653] focus:outline-none focus:border-[#477C83] resize-y"
            />

            {errorMsg && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                {errorMsg}
              </div>
            )}

            {(reflectionLine || followUpQuestions.length > 0) && (
              <div className="rounded-2xl bg-[#EFF6F5] border border-[#B9D0CE] p-4 space-y-2.5">
                {reflectionLine && (
                  <p className="text-sm text-[#234653] font-medium leading-relaxed">
                    {reflectionLine}
                  </p>
                )}
                {followUpQuestions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#58747D]">
                      Gentle follow-up questions (tap to explore):
                    </p>
                    {followUpQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setContent((prev) => `${prev.trimEnd()}\n\nQ: ${q}\nA: `)
                        }
                        className="w-full text-left rounded-xl bg-white hover:bg-[#F8F4EC] border border-[#B9D0CE] px-3.5 py-2 text-xs sm:text-sm text-[#234653] transition"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={askingFollowUp || content.trim().length < 10}
                onClick={handleAskAnbuReflect}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#477C83]/45 bg-white hover:bg-[#EFF6F5] px-4 py-2 text-xs font-semibold text-[#234653] transition disabled:opacity-45"
              >
                {askingFollowUp ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#477C83]" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#477C83]" />
                )}
                <span>
                  {askingFollowUp ? 'Anbu is reading gently...' : 'Ask Anbu to Read & Reflect'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetComposer}
                    className="rounded-full px-4 py-2 text-xs font-semibold text-[#58747D]"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving || !content.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#234653] hover:bg-[#1B3741] text-[#F8F4EC] px-5 py-2 text-xs font-semibold transition disabled:opacity-45"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : editingId ? 'Update Entry' : 'Private Save (Silent)'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Saved Sanctuary Entries */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-semibold text-[#234653]">
                Private Entries ({sanctuaryEntries.length})
              </h2>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#6B848B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search private entries..."
                  className="w-full rounded-full border border-[#B9D0CE] bg-white pl-9 pr-3 py-2 text-xs text-[#234653]"
                />
              </div>
            </div>

            {sanctuaryEntries.length === 0 ? (
              <div className="rounded-3xl border border-[#B9D0CE]/70 bg-[#F8F4EC] p-8 text-center text-xs text-[#58747D]">
                No private sanctuary notes yet. Write freely above whenever you need a quiet space.
              </div>
            ) : (
              <div className="space-y-3">
                {sanctuaryEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="rounded-3xl border border-[#B9D0CE]/75 bg-white p-5 space-y-2.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[#234653]">{entry.title}</h3>
                        <p className="text-xs text-[#58747D] mt-0.5">
                          {new Date(entry.createdAt).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {entry.moodEmotion &&
                            ` · Feeling ${entry.moodEmotion}${
                              entry.moodIntensity ? ` (${entry.moodIntensity}/10)` : ''
                            }`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditSanctuary(entry)}
                          className="p-1.5 rounded-full text-[#58747D] hover:bg-[#F8F4EC]"
                          aria-label="Edit entry"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === entry.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteEntry(entry.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-full bg-[#B85D43] text-white px-2.5 py-1 text-[11px] font-semibold"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-1 text-[#58747D]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="p-1.5 rounded-full text-[#58747D] hover:text-[#B85D43]"
                            aria-label="Delete entry"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[#2E4D57] whitespace-pre-wrap leading-relaxed">
                      {entry.content}
                    </p>

                    {entry.aiReflection && (
                      <p className="text-xs italic text-[#477C83] bg-[#EFF6F5] rounded-xl px-3 py-2">
                        Anbu’s reflection: {entry.aiReflection}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= TAB 3: RECEIPTS OF RESILIENCE VAULT ================= */}
      {activeTab === 'receipts' && (
        <div className="space-y-5">
          {/* Add Receipt Form */}
          <form
            onSubmit={handleAddManualReceipt}
            className="rounded-3xl border border-[#DFCEB5] bg-[#FBF7F0] p-5 space-y-3 shadow-sm"
          >
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#234653]">
                Log a Receipt of Resilience
              </h2>
              <p className="text-xs text-[#58747D] mt-0.5">
                Every win stored here—auto-captured or logged by you—is actively referenced by Anbu when self-doubt hits.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={newReceiptTitle}
                onChange={(e) => setNewReceiptTitle(e.target.value)}
                placeholder="What did you overcome, finish, or handle?"
                className="md:col-span-5 rounded-2xl border border-[#DFCEB5] bg-white px-3.5 py-2 text-sm text-[#234653]"
              />
              <input
                type="text"
                value={newReceiptContext}
                onChange={(e) => setNewReceiptContext(e.target.value)}
                placeholder="Short context (why it mattered)"
                className="md:col-span-4 rounded-2xl border border-[#DFCEB5] bg-white px-3.5 py-2 text-sm text-[#234653]"
              />
              <select
                value={newReceiptPillar}
                onChange={(e) => setNewReceiptPillar(e.target.value)}
                className="md:col-span-3 rounded-2xl border border-[#DFCEB5] bg-white px-3 py-2 text-xs font-semibold text-[#234653]"
              >
                {activePillars.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!newReceiptTitle.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#234653] hover:bg-[#1A3640] disabled:opacity-50 text-[#F8F4EC] px-4 py-2 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Receipt to Vault
              </button>
            </div>
          </form>

          {/* Search & Pillar Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setReceiptPillarFilter('all')}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  receiptPillarFilter === 'all'
                    ? 'bg-[#234653] text-[#F8F4EC]'
                    : 'bg-[#F8F4EC] border border-[#B9D0CE] text-[#234653]'
                }`}
              >
                All Pillars
              </button>
              {activePillars.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setReceiptPillarFilter(p.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    receiptPillarFilter === p.id
                      ? 'bg-[#477C83] text-white'
                      : 'bg-[#F8F4EC] border border-[#B9D0CE] text-[#234653]'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-[#6B848B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Search receipts..."
                className="w-full rounded-full border border-[#B9D0CE] bg-white pl-9 pr-3 py-1.5 text-xs text-[#234653]"
              />
            </div>
          </div>

          {filteredReceipts.length === 0 ? (
            <div className="rounded-3xl border border-[#B9D0CE]/70 bg-[#F8F4EC] p-8 text-center text-xs text-[#58747D]">
              No matching receipts yet. Complete rhythm milestones, share wins in chat, or log one above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReceipts.map((r) => (
                <div
                  key={r.id}
                  className="rounded-3xl border border-[#DFCEB5] bg-white p-5 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Award className="w-5 h-5 text-[#C9826B] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-bold text-[#234653]">{r.title}</h3>
                        <p className="text-xs text-[#4C6871] mt-1 leading-relaxed">{r.context}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteReceipt(r.id)}
                      className="p-1 text-[#95AAB0] hover:text-[#B85D43]"
                      aria-label="Delete receipt"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#668087] pt-2 border-t border-[#F0EAE0]">
                    <span className="font-semibold text-[#477C83]">
                      {pillarNameById[normalizePillarId(r.pillar)] || r.pillar}
                    </span>
                    <span>
                      {r.date} · {r.source === 'chat' ? 'Captured from chat' : r.source === 'task' ? 'Rhythm milestone' : 'Logged by you'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: CORE MEMORY LEDGER ================= */}
      {activeTab === 'memory' && (
        <div className="space-y-5">
          <div className="rounded-3xl border border-[#B9D0CE]/80 bg-[#F8F4EC] p-5 sm:p-6 space-y-4 shadow-sm">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#234653]">
                What SIVAM Remembers About You
              </h2>
              <p className="text-xs text-[#58747D] mt-1">
                Complete transparency: every fact Anbu uses in conversation lives right here. Add, edit, pin key anchors to the top, or forget anything instantly.
              </p>
            </div>

            <form onSubmit={handleAddMemorySubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newMemoryText}
                onChange={(e) => setNewMemoryText(e.target.value)}
                placeholder="e.g., Prefers gentle Tamil comfort when stressed, or working on a portfolio transition"
                className="flex-1 rounded-2xl border border-[#B9D0CE] bg-white px-3.5 py-2.5 text-sm text-[#234653]"
              />
              <select
                value={newMemoryCategory}
                onChange={(e) => setNewMemoryCategory(e.target.value as MemoryCategory)}
                className="rounded-2xl border border-[#B9D0CE] bg-white px-3 py-2 text-xs font-semibold text-[#234653]"
              >
                <option value="preference">Preference</option>
                <option value="context">Life Context</option>
                <option value="coping">What Helps</option>
                <option value="boundary">Boundary</option>
              </select>
              <button
                type="submit"
                disabled={!newMemoryText.trim()}
                className="rounded-full bg-[#234653] hover:bg-[#1A3640] disabled:opacity-50 text-[#F8F4EC] px-4 py-2 text-xs font-semibold"
              >
                Add Memory
              </button>
            </form>

            {memoryNotice && (
              <p className="text-xs font-semibold text-[#477C83]">{memoryNotice}</p>
            )}
          </div>

          {sortedMemories.length === 0 ? (
            <div className="rounded-3xl border border-[#B9D0CE]/70 bg-white p-8 text-center text-xs text-[#58747D]">
              Anbu hasn’t stored any personal memories yet. Add one above or share preferences in chat.
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedMemories.map((item: MemoryItem) => {
                const isEditing = editingMemoryId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      item.pinned
                        ? 'border-[#477C83] bg-[#EFF6F5]'
                        : 'border-[#B9D0CE]/75 bg-white'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex-1 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={editMemoryText}
                          onChange={(e) => setEditMemoryText(e.target.value)}
                          className="flex-1 rounded-xl border border-[#B9D0CE] bg-white px-3 py-1.5 text-sm text-[#234653]"
                        />
                        <select
                          value={editMemoryCat}
                          onChange={(e) => setEditMemoryCat(e.target.value as MemoryCategory)}
                          className="rounded-xl border border-[#B9D0CE] bg-white px-2.5 py-1.5 text-xs text-[#234653]"
                        >
                          <option value="preference">Preference</option>
                          <option value="context">Life Context</option>
                          <option value="coping">What Helps</option>
                          <option value="boundary">Boundary</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleSaveMemoryEdit(item.id)}
                          className="rounded-full bg-[#234653] text-white px-3.5 py-1.5 text-xs font-semibold"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMemoryId(null)}
                          className="px-2 py-1 text-xs text-[#58747D]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#477C83] bg-[#477C83]/10 px-2 py-0.5 rounded-md">
                              {item.category}
                            </span>
                            {item.pinned && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#234653]">
                                · Pinned Core Anchor
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[#234653]">{item.text}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onTogglePinMemory(item.id)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                              item.pinned
                                ? 'border-[#477C83] bg-[#477C83] text-white'
                                : 'border-[#B9D0CE] bg-[#F8F4EC] text-[#234653] hover:bg-white'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                            {item.pinned ? 'Pinned' : 'Pin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemoryId(item.id);
                              setEditMemoryText(item.text);
                              setEditMemoryCat(item.category);
                            }}
                            className="p-1.5 rounded-full text-[#58747D] hover:bg-[#F8F4EC]"
                            title="Edit memory"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMemory(item.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5D3CC] bg-white hover:bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-[#9E5641]"
                          >
                            <Trash2 className="w-3 h-3" />
                            Forget
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
