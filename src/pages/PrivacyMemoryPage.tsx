import React, { useState } from 'react';
import {
  Brain,
  Download,
  Trash2,
  Edit3,
  Check,
  X,
  Plus,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { MemoryCategory, MemoryItem, SivamDatabase } from '../types';
import { hasUserPersonaContent } from '../services/localWorkspace';
import { formatIstDate } from '../utils/istTime';

export interface PrivacyMemoryPageProps {
  db: SivamDatabase;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onAddMemory: (text: string, category: MemoryCategory) => Promise<void>;
  onUpdateMemory: (id: string, text: string, category: MemoryCategory) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onForgetAllMemories: () => Promise<void>;
  onExportAllData: () => void;
  onDeleteAllData: () => Promise<void>;
}

const MEMORY_CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: 'preference', label: 'Preference' },
  { id: 'goal', label: 'Goal' },
  { id: 'health', label: 'Health' },
  { id: 'taste', label: 'Taste' },
  { id: 'context', label: 'Life Context' },
  { id: 'boundary', label: 'Boundary' },
  { id: 'coping', label: 'Helpful Coping' },
];

export const PrivacyMemoryPage: React.FC<PrivacyMemoryPageProps> = ({
  db,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onForgetAllMemories,
  onExportAllData,
  onDeleteAllData,
}) => {
  const [newNote, setNewNote] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('preference');

  const [confirmForgetAll, setConfirmForgetAll] = useState(false);
  const [forgetBusy, setForgetBusy] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const hasMemoriesOrPersona =
    db.memories.length > 0 || hasUserPersonaContent(db.userPersona);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newNote.trim();
    if (!cleaned) return;
    setAdding(true);
    try {
      await onAddMemory(cleaned, newCategory);
      setNewNote('');
      setStatusMessage('Memory note saved.');
      window.setTimeout(() => setStatusMessage(null), 2500);
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditText(item.text);
    setEditCategory(item.category);
  };

  const saveEdit = async () => {
    if (!editingId || !editText.trim()) return;
    await onUpdateMemory(editingId, editText.trim(), editCategory);
    setEditingId(null);
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 lg:p-8 bg-sanctuary-paper text-sanctuary-ink">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-sanctuary-ink">
            Memory &amp; Privacy Controls
          </h1>
          <p className="mt-1 text-sm text-sanctuary-muted">
            You are always in charge of what ANBU'DEN remembers and what stays stored in your private account.
          </p>
        </header>

        {statusMessage && (
          <div className="rounded-xl bg-sanctuary-dew border border-sanctuary-border px-4 py-2.5 text-xs font-semibold text-sanctuary-pine">
            {statusMessage}
          </div>
        )}

        {/* Master Memory Toggle */}
        <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sanctuary-dew flex items-center justify-center shrink-0">
              <Brain className="w-5 h-5 text-sanctuary-pine" />
            </div>
            <div>
              <h2 className="text-base font-bold text-sanctuary-ink">Companion Memory</h2>
              <p className="text-xs sm:text-sm text-sanctuary-muted mt-0.5 max-w-xl">
                {db.settings.memoryEnabled
                  ? "Enabled — ANBU'DEN can gently keep preferences, boundaries, and coping notes you choose to share."
                  : "Disabled — ANBU'DEN will not read saved memories or store new ones during conversation."}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={db.settings.memoryEnabled}
            onClick={() => onToggleMemoryEnabled(!db.settings.memoryEnabled)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition cursor-pointer shrink-0 ${
              db.settings.memoryEnabled
                ? 'bg-sanctuary-deep text-sanctuary-dew'
                : 'border border-sanctuary-border bg-sanctuary-paper text-sanctuary-muted'
            }`}
          >
            <span>{db.settings.memoryEnabled ? 'Memory On' : 'Memory Off'}</span>
          </button>
        </section>

        {/* Editable Memory List */}
        <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-sanctuary-ink">
                What Anbu Remembers ({db.memories.length})
              </h2>
              <p className="text-xs text-sanctuary-muted mt-0.5">
                View, add, edit, or forget any item at any time.
              </p>
            </div>

            {hasMemoriesOrPersona && (
              <div>
                {confirmForgetAll ? (
                  <div className="inline-flex items-center gap-2">
                    <span className="text-xs text-crisis-red font-medium">Forget all memories &amp; profile?</span>
                    <button
                      type="button"
                      disabled={forgetBusy}
                      onClick={async () => {
                        setForgetBusy(true);
                        try {
                          await onForgetAllMemories();
                          setConfirmForgetAll(false);
                          setStatusMessage('All saved memories and personal profile have been forgotten.');
                        } catch {
                          setStatusMessage('Could not clear memories. Please try again.');
                        } finally {
                          setForgetBusy(false);
                        }
                      }}
                      className="rounded-lg bg-crisis-red text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {forgetBusy ? 'Forgetting…' : 'Yes, forget all'}
                    </button>
                    <button
                      type="button"
                      disabled={forgetBusy}
                      onClick={() => setConfirmForgetAll(false)}
                      className="rounded-lg border border-sanctuary-border px-2.5 py-1.5 text-xs text-sanctuary-muted cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmForgetAll(true)}
                    className="rounded-xl border border-sanctuary-border px-3 py-1.5 text-xs font-semibold text-sanctuary-muted hover:text-crisis-red hover:border-red-200 transition cursor-pointer"
                  >
                    Forget all memories
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Add New Memory Form */}
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              className="sm:col-span-3 rounded-xl border border-sanctuary-border bg-sanctuary-paper/60 px-3 py-2 text-xs font-medium text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              maxLength={240}
              placeholder="e.g., Prefer listening first before advice; evening walks help me unwind..."
              className="sm:col-span-7 rounded-xl border border-sanctuary-border bg-sanctuary-paper/60 px-3.5 py-2 text-xs text-sanctuary-ink focus:outline-none focus:ring-2 focus:ring-sanctuary-sage/40"
            />
            <button
              type="submit"
              disabled={adding || !newNote.trim()}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-3 py-2 text-xs font-semibold hover:bg-sanctuary-surface transition disabled:opacity-45 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          {db.memories.length === 0 ? (
            <div className="rounded-2xl bg-sanctuary-paper/70 border border-sanctuary-border/80 p-6 text-center text-xs text-sanctuary-muted">
              No saved memories yet. Add a preference or boundary above, or tell Anbu in conversation whenever you want something remembered.
            </div>
          ) : (
            <div className="space-y-2.5">
              {db.memories.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-sanctuary-paper/55 border border-sanctuary-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex flex-col sm:flex-row gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                          className="rounded-lg border border-sanctuary-border bg-white px-2.5 py-1.5 text-xs text-sanctuary-ink"
                        >
                          {MEMORY_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          maxLength={240}
                          className="flex-1 rounded-lg border border-sanctuary-border bg-white px-3 py-1.5 text-xs text-sanctuary-ink"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="rounded-lg bg-sanctuary-deep text-sanctuary-dew px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-sanctuary-border bg-white px-2.5 py-1.5 text-xs text-sanctuary-muted cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <p className="text-sm text-sanctuary-ink">{item.text}</p>
                          <p className="text-[11px] text-sanctuary-muted mt-0.5 tabular-nums">
                            {MEMORY_CATEGORIES.find((c) => c.id === item.category)?.label || item.category} · Updated{' '}
                            {formatIstDate(item.updatedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            aria-label="Edit memory"
                            className="rounded-lg p-1.5 text-sanctuary-muted hover:text-sanctuary-ink hover:bg-white transition cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMemory(item.id)}
                            aria-label="Forget memory"
                            className="rounded-lg p-1.5 text-sanctuary-muted hover:text-crisis-red hover:bg-red-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Data Ownership: Export & Delete All */}
        <section className="rounded-3xl bg-white border border-sanctuary-border p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sanctuary-dew flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-sanctuary-pine" />
            </div>
            <div>
              <h2 className="text-base font-bold text-sanctuary-ink">Your Data, Your Controls</h2>
              <p className="text-xs sm:text-sm text-sanctuary-muted mt-0.5">
                All mood check-ins, private journal entries, completed practices, memories, and chat history are isolated strictly to your signed-in account.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-sanctuary-paper/60 border border-sanctuary-border p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-sanctuary-ink">Export all my data</h3>
                <p className="text-xs text-sanctuary-muted mt-1">
                  Download a portable JSON copy of your journals, mood check-ins, practices, memories, and chat messages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onExportAllData();
                  setStatusMessage('JSON export downloaded.');
                  window.setTimeout(() => setStatusMessage(null), 2600);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sanctuary-deep text-sanctuary-dew px-4 py-2.5 text-xs font-semibold hover:bg-sanctuary-surface transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download JSON export</span>
              </button>
            </div>

            <div className="rounded-2xl bg-red-50/55 border border-red-200/80 p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-red-950">Delete all stored entries</h3>
                <p className="text-xs text-red-900/80 mt-1">
                  Permanently erase your journals, mood history, practices, memories, and conversation transcript from your account.
                </p>
              </div>

              {confirmDeleteAll ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={async () => {
                      setDeleteBusy(true);
                      try {
                        await onDeleteAllData();
                        setConfirmDeleteAll(false);
                        setStatusMessage('All stored entries have been permanently deleted.');
                      } finally {
                        setDeleteBusy(false);
                      }
                    }}
                    className="rounded-xl bg-crisis-red text-white px-4 py-2 text-xs font-bold hover:opacity-95 transition disabled:opacity-60 cursor-pointer"
                  >
                    {deleteBusy ? 'Deleting...' : 'Confirm permanent delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="rounded-xl border border-sanctuary-border bg-white px-3 py-2 text-xs font-semibold text-sanctuary-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 bg-white text-crisis-red px-4 py-2.5 text-xs font-semibold hover:bg-red-50 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete all my data</span>
                </button>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-start gap-2 text-xs text-sanctuary-muted">
            <ShieldCheck className="w-4 h-4 text-sanctuary-sage shrink-0 mt-0.5" />
            <p>
              Adults-only MVP (18+). Disclosure accepted{' '}
              {db.profile.disclosureAcceptedAt
                ? `on ${formatIstDate(db.profile.disclosureAcceptedAt)}`
                : 'during onboarding'}
              .
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
