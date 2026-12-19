import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import type {
  MemoryCategory,
  MemoryItem,
  UserPersonaFile,
} from '../types';
import {
  estimatePersonaFootprintBytes,
  MAX_ACTIVE_MEMORIES,
  MAX_PERSONA_BYTES,
} from '../services/anbuAgent';
import { normalizeUserPersona } from '../services/localWorkspace';

const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  preference: 'Preference',
  goal: 'Goal',
  health: 'Health',
  taste: 'Taste',
  context: 'Context',
  boundary: 'Boundary',
  coping: 'Coping',
};

const MEMORY_CATEGORIES: MemoryCategory[] = [
  'preference',
  'goal',
  'health',
  'taste',
  'context',
  'boundary',
  'coping',
];

export interface WhatAnbuKnowsSectionProps {
  persona?: UserPersonaFile | null;
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onReplaceUserPersona?: (next: UserPersonaFile) => Promise<void> | void;
  onAddMemory?: (
    text: string,
    category: MemoryCategory
  ) => Promise<{ ok: boolean; reason?: string; item?: MemoryItem }>;
  onUpdateMemory?: (
    id: string,
    text: string,
    category: MemoryCategory
  ) => Promise<void>;
  onDeleteMemory?: (id: string) => Promise<void>;
}

interface EditableListProps {
  label: string;
  items: string[];
  placeholder: string;
  maxItems: number;
  maxLen: number;
  onSave: (next: string[]) => void;
}

const EditableListBlock: React.FC<EditableListProps> = ({
  label,
  items,
  placeholder,
  maxItems,
  maxLen,
  onSave,
}) => {
  const [draft, setDraft] = useState('');
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editVal, setEditVal] = useState('');

  const handleAdd = () => {
    const clean = draft.replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (!clean || items.length >= maxItems) return;
    if (items.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setDraft('');
      return;
    }
    onSave([...items, clean]);
    setDraft('');
  };

  const handleCommitEdit = (idx: number) => {
    const clean = editVal.replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (!clean) {
      setEditingIdx(null);
      return;
    }
    const next = items.map((x, i) => (i === idx ? clean : x));
    onSave(next);
    setEditingIdx(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-sanctuary-subtle">
          {label}
        </p>
        <span className="text-[11px] tabular-nums text-sanctuary-muted">
          {items.length}/{maxItems}
        </span>
      </div>

      {items.length > 0 && (
        <ul className="divide-y divide-sanctuary-divider/70">
          {items.map((item, idx) => (
            <li
              key={`${label}-${idx}`}
              className="py-1.5 flex items-center justify-between gap-2"
            >
              {editingIdx === idx ? (
                <div className="flex-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={editVal}
                    maxLength={maxLen}
                    onChange={(e) => setEditVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCommitEdit(idx);
                      } else if (e.key === 'Escape') {
                        setEditingIdx(null);
                      }
                    }}
                    autoFocus
                    className="flex-1 min-h-[38px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-2.5 text-sm text-sanctuary-deep focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/30"
                  />
                  <button
                    type="button"
                    onClick={() => handleCommitEdit(idx)}
                    aria-label="Save item"
                    className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-sanctuary-pine hover:bg-sanctuary-tint cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingIdx(null)}
                    aria-label="Cancel edit"
                    className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-sanctuary-muted hover:bg-sanctuary-tint cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-sm text-sanctuary-deep break-words min-w-0">
                    {item}
                  </span>
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIdx(idx);
                        setEditVal(item);
                      }}
                      aria-label={`Edit ${item}`}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-sanctuary-subtle hover:text-sanctuary-deep hover:bg-sanctuary-tint cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSave(items.filter((_, i) => i !== idx))}
                      aria-label={`Delete ${item}`}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-sanctuary-subtle hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {items.length < maxItems && (
        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={draft}
            maxLength={maxLen}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder={placeholder}
            className="flex-1 min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep placeholder:text-sanctuary-muted focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/30"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!draft.trim()}
            className="min-h-[40px] px-3 inline-flex items-center gap-1 rounded-lg border border-sanctuary-mist bg-sanctuary-paper hover:bg-sanctuary-tint text-xs font-semibold text-sanctuary-deep disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>
      )}
    </div>
  );
};

export const WhatAnbuKnowsSection: React.FC<WhatAnbuKnowsSectionProps> = ({
  persona: rawPersona,
  memories,
  memoryEnabled,
  onReplaceUserPersona,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}) => {
  const persona = useMemo(() => normalizeUserPersona(rawPersona), [rawPersona]);
  const bytes = useMemo(() => estimatePersonaFootprintBytes(persona), [persona]);
  const kbText = (bytes / 1024).toFixed(1);
  const maxKbText = (MAX_PERSONA_BYTES / 1024).toFixed(1);

  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(persona.summary);

  const [healthEditing, setHealthEditing] = useState(false);
  const [healthDraft, setHealthDraft] = useState(
    persona.health || { sleepRhythm: '', waterTarget: '', dietaryPrefs: '', energyPatterns: '' }
  );

  const [commStyleEditing, setCommStyleEditing] = useState(false);
  const [commStyleDraft, setCommStyleDraft] = useState(persona.tastes?.commStyle || '');

  const [newMemText, setNewMemText] = useState('');
  const [newMemCat, setNewMemCat] = useState<MemoryCategory>('preference');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editMemText, setEditMemText] = useState('');
  const [editMemCat, setEditMemCat] = useState<MemoryCategory>('preference');
  const [busyMem, setBusyMem] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const flashSaved = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => {
      setSavedToast((prev) => (prev === msg ? null : prev));
    }, 2000);
  };

  const commitPersona = (patch: Partial<UserPersonaFile>, msg = 'Updated') => {
    if (!onReplaceUserPersona) return;
    const next = normalizeUserPersona({
      ...persona,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    void onReplaceUserPersona(next);
    flashSaved(msg);
  };

  const h = persona.health || {
    sleepRhythm: '',
    waterTarget: '',
    dietaryPrefs: '',
    energyPatterns: '',
  };
  const t = persona.tastes || {
    foods: [],
    music: [],
    movies: [],
    hobbies: [],
    commStyle: '',
    petPeeves: [],
  };

  const handleAddMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newMemText.trim();
    if (!clean || !onAddMemory || !memoryEnabled) return;
    setBusyMem(true);
    try {
      const res = await onAddMemory(clean, newMemCat);
      if (res.ok) {
        setNewMemText('');
        flashSaved('Memory saved');
      }
    } finally {
      setBusyMem(false);
    }
  };

  const handleSaveMemoryEdit = async (id: string) => {
    const clean = editMemText.trim();
    if (!clean || !onUpdateMemory) return;
    setBusyMem(true);
    try {
      await onUpdateMemory(id, clean, editMemCat);
      setEditingMemId(null);
      flashSaved('Memory updated');
    } finally {
      setBusyMem(false);
    }
  };

  return (
    <div id="what-anbu-knows" className="pt-5 border-t border-sanctuary-divider space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-sanctuary-deep">
            What Anbu Knows About Me
          </h3>
          <p className="text-xs text-sanctuary-subtle mt-0.5">
            One compact profile cached locally for speed and zero bloat. Edit or remove any detail in one tap.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {savedToast && (
            <span className="text-xs font-semibold text-sanctuary-pine">{savedToast}</span>
          )}
          <span className="text-xs tabular-nums text-sanctuary-muted">
            {kbText} KB / {maxKbText} KB · {memories.length}/{MAX_ACTIVE_MEMORIES} memories
          </span>
        </div>
      </div>

      {/* Snapshot */}
      <div className="space-y-2 pb-4 border-b border-sanctuary-divider/70">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-sanctuary-subtle">
            Snapshot
          </p>
          {!editingSummary && (
            <button
              type="button"
              onClick={() => {
                setSummaryDraft(persona.summary);
                setEditingSummary(true);
              }}
              className="min-h-[34px] px-2 text-xs font-semibold text-sanctuary-pine hover:underline cursor-pointer"
            >
              {persona.summary ? 'Edit' : 'Add'}
            </button>
          )}
        </div>
        {editingSummary ? (
          <div className="space-y-2">
            <textarea
              rows={2}
              maxLength={280}
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              placeholder="A quick 2-line snapshot of who you are right now..."
              className="w-full rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 py-2 text-sm text-sanctuary-deep focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/30"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] tabular-nums text-sanctuary-muted">
                {summaryDraft.length}/280
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSummary(false)}
                  className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-sanctuary-muted hover:bg-sanctuary-tint cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitPersona({ summary: summaryDraft.trim() }, 'Snapshot saved');
                    setEditingSummary(false);
                  }}
                  className="min-h-[38px] px-3.5 rounded-lg bg-sanctuary-deep text-sanctuary-light text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-sanctuary-deep leading-relaxed">
            {persona.summary || 'Not set yet — Anbu learns this gently as you chat.'}
          </p>
        )}
      </div>

      {/* Active Goals */}
      <div className="pb-4 border-b border-sanctuary-divider/70">
        <EditableListBlock
          label="Active Goals"
          items={persona.goals}
          placeholder="Add a goal (e.g., Walk 30 mins daily)"
          maxItems={8}
          maxLen={120}
          onSave={(goals) => commitPersona({ goals }, 'Goals updated')}
        />
      </div>

      {/* Health & Rhythm */}
      <div className="space-y-3 pb-4 border-b border-sanctuary-divider/70">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-sanctuary-subtle">
            Health &amp; Rhythm
          </p>
          {!healthEditing ? (
            <button
              type="button"
              onClick={() => {
                setHealthDraft({ ...h });
                setHealthEditing(true);
              }}
              className="min-h-[34px] px-2 text-xs font-semibold text-sanctuary-pine hover:underline cursor-pointer"
            >
              Edit
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHealthEditing(false)}
                className="min-h-[36px] px-2.5 text-xs font-semibold text-sanctuary-muted hover:bg-sanctuary-tint rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  commitPersona({ health: healthDraft }, 'Health rhythm saved');
                  setHealthEditing(false);
                }}
                className="min-h-[36px] px-3 rounded-lg bg-sanctuary-deep text-sanctuary-light text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          )}
        </div>
        {healthEditing ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-sanctuary-subtle">Sleep rhythm</span>
              <input
                type="text"
                maxLength={120}
                value={healthDraft.sleepRhythm}
                onChange={(e) => setHealthDraft({ ...healthDraft, sleepRhythm: e.target.value })}
                placeholder="e.g., 11:30 PM – 6:30 AM"
                className="w-full min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-sanctuary-subtle">Water target</span>
              <input
                type="text"
                maxLength={80}
                value={healthDraft.waterTarget}
                onChange={(e) => setHealthDraft({ ...healthDraft, waterTarget: e.target.value })}
                placeholder="e.g., 2.5 L daily"
                className="w-full min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-sanctuary-subtle">Dietary preferences</span>
              <input
                type="text"
                maxLength={120}
                value={healthDraft.dietaryPrefs}
                onChange={(e) => setHealthDraft({ ...healthDraft, dietaryPrefs: e.target.value })}
                placeholder="e.g., Home-cooked veg on weekdays"
                className="w-full min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-sanctuary-subtle">Energy patterns</span>
              <input
                type="text"
                maxLength={120}
                value={healthDraft.energyPatterns}
                onChange={(e) => setHealthDraft({ ...healthDraft, energyPatterns: e.target.value })}
                placeholder="e.g., Sharpest in morning, dips at 4 PM"
                className="w-full min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep"
              />
            </label>
          </div>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-[11px] text-sanctuary-subtle">Sleep rhythm</dt>
              <dd className="text-sanctuary-deep">{h.sleepRhythm || '—'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-sanctuary-subtle">Water target</dt>
              <dd className="text-sanctuary-deep tabular-nums">{h.waterTarget || '—'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-sanctuary-subtle">Dietary preferences</dt>
              <dd className="text-sanctuary-deep">{h.dietaryPrefs || '—'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-sanctuary-subtle">Energy patterns</dt>
              <dd className="text-sanctuary-deep">{h.energyPatterns || '—'}</dd>
            </div>
          </dl>
        )}
      </div>

      {/* Tastes */}
      <div className="space-y-5 pb-4 border-b border-sanctuary-divider/70">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-sanctuary-subtle">
            Tastes &amp; Style
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-sanctuary-subtle">Communication style</span>
            {!commStyleEditing && (
              <button
                type="button"
                onClick={() => {
                  setCommStyleDraft(t.commStyle || '');
                  setCommStyleEditing(true);
                }}
                className="min-h-[32px] px-2 text-xs font-semibold text-sanctuary-pine hover:underline cursor-pointer"
              >
                Edit
              </button>
            )}
          </div>
          {commStyleEditing ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={100}
                value={commStyleDraft}
                onChange={(e) => setCommStyleDraft(e.target.value)}
                placeholder="e.g., Warm casual English or Tanglish"
                className="flex-1 min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep"
              />
              <button
                type="button"
                onClick={() => {
                  commitPersona(
                    { tastes: { ...t, commStyle: commStyleDraft.trim() } },
                    'Style saved'
                  );
                  setCommStyleEditing(false);
                }}
                className="min-h-[40px] px-3.5 rounded-lg bg-sanctuary-deep text-sanctuary-light text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setCommStyleEditing(false)}
                className="min-h-[40px] px-2.5 rounded-lg text-xs text-sanctuary-muted hover:bg-sanctuary-tint cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <p className="text-sm text-sanctuary-deep">{t.commStyle || '—'}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <EditableListBlock
            label="Favorite Foods"
            items={t.foods}
            placeholder="e.g., Filter coffee, dosa"
            maxItems={8}
            maxLen={80}
            onSave={(foods) => commitPersona({ tastes: { ...t, foods } }, 'Foods updated')}
          />
          <EditableListBlock
            label="Music"
            items={t.music}
            placeholder="e.g., Ilaiyaraaja melodies"
            maxItems={8}
            maxLen={80}
            onSave={(music) => commitPersona({ tastes: { ...t, music } }, 'Music updated')}
          />
          <EditableListBlock
            label="Movies & Shows"
            items={t.movies}
            placeholder="e.g., Comfort sci-fi dramas"
            maxItems={8}
            maxLen={80}
            onSave={(movies) => commitPersona({ tastes: { ...t, movies } }, 'Movies updated')}
          />
          <EditableListBlock
            label="Hobbies"
            items={t.hobbies}
            placeholder="e.g., Evening walks, photography"
            maxItems={8}
            maxLen={80}
            onSave={(hobbies) => commitPersona({ tastes: { ...t, hobbies } }, 'Hobbies updated')}
          />
        </div>
        <EditableListBlock
          label="Pet Peeves"
          items={t.petPeeves}
          placeholder="e.g., Loud sudden noises"
          maxItems={8}
          maxLen={80}
          onSave={(petPeeves) => commitPersona({ tastes: { ...t, petPeeves } }, 'Pet peeves updated')}
        />
      </div>

      {/* Key People & Recent Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-4 border-b border-sanctuary-divider/70">
        <EditableListBlock
          label="Key People"
          items={persona.keyPeople || []}
          placeholder="e.g., Moni (daughter)"
          maxItems={6}
          maxLen={100}
          onSave={(keyPeople) => commitPersona({ keyPeople }, 'People updated')}
        />
        <EditableListBlock
          label="Recent Highlights"
          items={persona.recentContext || []}
          placeholder="e.g., Preparing for big launch next week"
          maxItems={5}
          maxLen={140}
          onSave={(recentContext) => commitPersona({ recentContext }, 'Highlights updated')}
        />
      </div>

      {/* Deduplicated Micro-Memories */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-sanctuary-subtle">
              Saved Micro-Memories
            </p>
            <p className="text-xs text-sanctuary-muted mt-0.5">
              Deduplicated lasting notes matched dynamically (top 8 sent per reply).
            </p>
          </div>
          <span className="text-[11px] tabular-nums text-sanctuary-muted shrink-0">
            {memories.length}/{MAX_ACTIVE_MEMORIES}
          </span>
        </div>

        {onAddMemory && memoryEnabled && (
          <form onSubmit={(e) => void handleAddMemorySubmit(e)} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={240}
              value={newMemText}
              onChange={(e) => setNewMemText(e.target.value)}
              placeholder="Add a detail Anbu should remember..."
              className="flex-1 min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep placeholder:text-sanctuary-muted focus:outline-none focus:ring-2 focus:ring-sanctuary-pine/30"
            />
            <select
              value={newMemCat}
              onChange={(e) => setNewMemCat(e.target.value as MemoryCategory)}
              aria-label="Memory category"
              className="min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-2.5 text-xs font-medium text-sanctuary-deep"
            >
              {MEMORY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {MEMORY_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!newMemText.trim() || busyMem}
              className="min-h-[40px] px-4 rounded-lg bg-sanctuary-deep text-sanctuary-light text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
            >
              Remember
            </button>
          </form>
        )}

        {memories.length === 0 ? (
          <p className="text-sm text-sanctuary-muted py-2">
            No saved micro-memories yet.
          </p>
        ) : (
          <ul className="divide-y divide-sanctuary-divider/70">
            {memories.map((mem) => (
              <li key={mem.id} className="py-2.5 flex items-start justify-between gap-3">
                {editingMemId === mem.id ? (
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      maxLength={240}
                      value={editMemText}
                      onChange={(e) => setEditMemText(e.target.value)}
                      className="w-full min-h-[40px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-3 text-sm text-sanctuary-deep"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={editMemCat}
                        onChange={(e) => setEditMemCat(e.target.value as MemoryCategory)}
                        className="min-h-[38px] rounded-lg border border-sanctuary-mist bg-sanctuary-paper px-2.5 text-xs text-sanctuary-deep"
                      >
                        {MEMORY_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {MEMORY_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMemId(null)}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-sanctuary-muted hover:bg-sanctuary-tint cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busyMem || !editMemText.trim()}
                          onClick={() => void handleSaveMemoryEdit(mem.id)}
                          className="min-h-[38px] px-3.5 rounded-lg bg-sanctuary-deep text-sanctuary-light text-xs font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-sm text-sanctuary-deep break-words">{mem.text}</p>
                      <p className="text-[11px] text-sanctuary-subtle mt-0.5">
                        {MEMORY_CATEGORY_LABELS[mem.category] || mem.category}
                        {mem.pinned ? ' · Pinned' : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {onUpdateMemory && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemId(mem.id);
                            setEditMemText(mem.text);
                            setEditMemCat(mem.category);
                          }}
                          aria-label="Edit memory"
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-sanctuary-subtle hover:text-sanctuary-deep hover:bg-sanctuary-tint cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteMemory && (
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteMemory(mem.id);
                            flashSaved('Removed');
                          }}
                          aria-label="Delete memory"
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-sanctuary-subtle hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
