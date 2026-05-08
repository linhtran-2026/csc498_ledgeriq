import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Merge, Check, Pencil, AlertCircle, Receipt } from 'lucide-react';
import { firestoreApi } from '../lib/firestore';

interface TxSample {
  description: string;
  amount: number;
  type: string;
  date: string;
}

interface TooltipState {
  categoryId: string;
  top: number;
  left: number;
}

function CategoryTooltip({ categoryId, top, left }: { categoryId: string; top: number; left: number }) {
  const [samples, setSamples] = useState<TxSample[] | null>(null);
  const [loading, setLoading] = useState(false);
  const fetchedFor = useRef<string | null>(null);

  useEffect(() => {
    if (fetchedFor.current === categoryId) return;
    fetchedFor.current = categoryId;
    setLoading(true);
    firestoreApi.getTransactionSamplesForCategory(categoryId)
      .then(setSamples)
      .catch(() => setSamples([]))
      .finally(() => setLoading(false));
  }, [categoryId]);

  return createPortal(
    <div
      className="fixed z-[9999] w-64 pointer-events-none"
      style={{ top, left, transform: 'translateY(-50%)' }}
    >
      <div className="bg-slate-800 border border-slate-600/60 rounded-xl shadow-2xl p-3 text-xs">
        <div className="flex items-center gap-1.5 mb-2 text-slate-400 font-medium">
          <Receipt className="w-3 h-3" />
          Example transactions
        </div>
        {loading ? (
          <p className="text-slate-500 italic">Loading...</p>
        ) : !samples || samples.length === 0 ? (
          <p className="text-slate-500 italic">No transactions yet</p>
        ) : (
          <div className="space-y-2">
            {samples.map((s, i) => (
              <div key={i} className="flex items-start justify-between gap-2">
                <p className="text-slate-300 truncate flex-1">{s.description}</p>
                <p className={`shrink-0 font-semibold ${s.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {s.type === 'income' ? '+' : '-'}${s.amount.toFixed(2)}
                </p>
              </div>
            ))}
          </div>
        )}
        <div className="absolute top-1/2 -translate-y-1/2 -right-1.5 w-2.5 h-2.5 bg-slate-800 border-r border-t border-slate-600/60 rotate-45" />
      </div>
    </div>,
    document.body
  );
}

interface Category {
  id: string;
  name: string;
  type: string;
}

interface UndoInfo {
  message: string;
  fn: () => Promise<void>;
}

interface Props {
  onClose: () => void;
  onChanged: (undo?: UndoInfo) => void;
}

type Mode = 'list' | 'merge' | 'create' | 'rename';

export default function CategoryManagerModal({ onClose, onChanged }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('list');

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mergeTargetName, setMergeTargetName] = useState('');
  const [mergeTargetType, setMergeTargetType] = useState('expense');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryType, setNewCategoryType] = useState('expense');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const handleMouseEnter = useCallback((e: React.MouseEvent<HTMLLIElement>, categoryId: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({ categoryId, top: rect.top + rect.height / 2, left: rect.left - 8 - 256 });
  }, []);

  const handleMouseLeave = useCallback(() => setTooltip(null), []);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const data = await firestoreApi.getCategories();
      setCategories(data.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleStartMerge = () => {
    if (selected.size < 2) {
      setError('Select at least 2 categories to merge.');
      return;
    }
    setError(null);
    const first = categories.find(c => selected.has(c.id));
    setMergeTargetName(first?.name || '');
    setMergeTargetType(first?.type || 'expense');
    setMode('merge');
  };

  const handleMerge = async () => {
    if (!mergeTargetName.trim()) {
      setError('Enter a name for the merged category.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const result = await firestoreApi.mergeCategories(Array.from(selected), mergeTargetName.trim(), mergeTargetType);
      await loadCategories();
      setSelected(new Set());
      setMode('list');

      const { previousMappings, deletedCategories } = result;
      const undoInfo: UndoInfo = {
        message: `Merged into "${mergeTargetName.trim()}"`,
        fn: async () => {
          await firestoreApi.restoreCategoryMappings(previousMappings, deletedCategories);
        }
      };
      onChanged(undoInfo);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!newCategoryName.trim()) {
      setError('Enter a category name.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      await firestoreApi.createCategory(newCategoryName.trim(), newCategoryType);
      onChanged();
      await loadCategories();
      setNewCategoryName('');
      setMode('list');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRenameUndo = async (
    categoryId: string,
    previousName: string,
    previousMappings: Array<{ transactionId: string; categoryId: string | null }>,
    previousType: string
  ) => {
    await firestoreApi.restoreCategoryMappings(
      previousMappings,
      [{ id: categoryId, name: previousName, type: previousType }]
    );
    await loadCategories();
  };

  const handleRename = async (id: string) => {
    if (!renameValue.trim()) {
      setError('Enter a new name.');
      return;
    }
    const newName = renameValue.trim();
    try {
      setSaving(true);
      setError(null);
      const result = await firestoreApi.renameCategoryForUser(id, newName);
      await loadCategories();
      setRenamingId(null);
      setRenameValue('');

      const { previousMappings, previousCategory } = result;
      const undoInfo: UndoInfo = {
        message: `Renamed to "${newName}"`,
        fn: async () => {
          await handleRenameUndo(
            previousCategory.id,
            previousCategory.name,
            previousMappings,
            previousCategory.type
          );
        }
      };
      onChanged(undoInfo);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const selectedCategories = categories.filter(c => selected.has(c.id));

  return (
    <>
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl w-full max-w-xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50 shrink-0">
          <h2 className="text-xl font-bold text-cyan-300">Manage Categories</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'list' && (
          <>
            <div className="px-6 py-3 border-b border-slate-800/50 shrink-0 flex items-center gap-3">
              <p className="text-sm text-slate-400 flex-1">
                {selected.size === 0
                  ? 'Select categories to merge them into one, or rename individual categories.'
                  : `${selected.size} selected`}
              </p>
              <button
                onClick={() => { setMode('create'); setError(null); }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 text-cyan-400 border border-cyan-700/40 rounded-lg text-sm hover:bg-slate-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
              {selected.size >= 2 && (
                <button
                  onClick={handleStartMerge}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-900/40 text-blue-300 border border-blue-700/40 rounded-lg text-sm hover:bg-blue-900/60 transition-colors"
                >
                  <Merge className="w-3.5 h-3.5" />
                  Merge
                </button>
              )}
            </div>

            <div className="overflow-y-auto flex-1 px-4 py-3">
              {loading ? (
                <p className="text-center text-cyan-400 py-8 text-sm">Loading categories...</p>
              ) : categories.length === 0 ? (
                <p className="text-center text-slate-500 py-8 text-sm">No categories found.</p>
              ) : (
                <ul className="space-y-1.5">
                  {categories.map(cat => {
                    const hasDuplicate = categories.some(c => c.id !== cat.id && c.name === cat.name);
                    return (
                    <li
                      key={cat.id}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-all cursor-pointer group ${
                        selected.has(cat.id)
                          ? 'bg-blue-900/30 border-blue-600/50'
                          : 'bg-slate-800/40 border-slate-700/30 hover:border-slate-600/50'
                      }`}
                      onClick={() => {
                        if (renamingId !== cat.id) toggleSelect(cat.id);
                      }}
                      onMouseEnter={e => handleMouseEnter(e, cat.id)}
                      onMouseLeave={handleMouseLeave}
                    >
                      <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        selected.has(cat.id)
                          ? 'bg-blue-600 border-blue-600'
                          : 'border-slate-600'
                      }`}>
                        {selected.has(cat.id) && <Check className="w-3 h-3 text-white" />}
                      </div>

                      {renamingId === cat.id ? (
                        <input
                          autoFocus
                          value={renameValue}
                          onChange={e => setRenameValue(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleRename(cat.id);
                            if (e.key === 'Escape') { setRenamingId(null); setRenameValue(''); }
                          }}
                          onClick={e => e.stopPropagation()}
                          className="flex-1 bg-slate-700/60 border border-slate-600/50 text-slate-200 text-sm px-2 py-1 rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                        />
                      ) : (
                        <span className="flex-1 text-sm text-slate-200">
                          {cat.name}
                          {hasDuplicate && (
                            <span className={`ml-1.5 text-xs font-normal opacity-50 ${cat.type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
                              ({cat.type})
                            </span>
                          )}
                        </span>
                      )}

                      <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                        cat.type === 'income'
                          ? 'bg-green-900/30 text-green-400 border border-green-700/30'
                          : 'bg-red-900/30 text-red-400 border border-red-700/30'
                      }`}>
                        {cat.type}
                      </span>

                      {renamingId === cat.id ? (
                        <button
                          onClick={e => { e.stopPropagation(); handleRename(cat.id); }}
                          disabled={saving}
                          className="text-cyan-400 hover:text-cyan-300 transition-colors"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            setRenamingId(cat.id);
                            setRenameValue(cat.name);
                            setError(null);
                          }}
                          className="text-slate-500 hover:text-cyan-400 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  );})}
                </ul>
              )}
            </div>
          </>
        )}

        {mode === 'merge' && (
          <div className="px-6 py-5 flex-1 overflow-y-auto">
            <p className="text-sm text-slate-300 mb-4">
              The following categories will be merged. All transactions currently using any of these labels will be reassigned to the new category name.
            </p>
            <div className="flex flex-wrap gap-2 mb-5">
              {selectedCategories.map(c => (
                <span key={c.id} className="px-2.5 py-1 bg-blue-900/30 text-blue-300 border border-blue-700/30 rounded-full text-xs">
                  {c.name}
                </span>
              ))}
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">New Category Name</label>
                <input
                  autoFocus
                  type="text"
                  value={mergeTargetName}
                  onChange={e => setMergeTargetName(e.target.value)}
                  placeholder="e.g. Food & Dining"
                  className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Type</label>
                <select
                  value={mergeTargetType}
                  onChange={e => setMergeTargetType(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {mode === 'create' && (
          <div className="px-6 py-5 flex-1">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Category Name</label>
                <input
                  autoFocus
                  type="text"
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
                  placeholder="e.g. Subscriptions"
                  className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Type</label>
                <select
                  value={newCategoryType}
                  onChange={e => setNewCategoryType(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mx-6 mb-2 flex items-center gap-2 text-sm text-red-400 bg-red-900/20 border border-red-700/30 px-3 py-2 rounded-xl shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="px-6 py-4 border-t border-slate-700/50 flex gap-3 shrink-0">
          {mode === 'list' && (
            <>
              {selected.size > 0 && (
                <button
                  onClick={() => setSelected(new Set())}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors"
                >
                  Deselect All
                </button>
              )}
              <button
                onClick={onClose}
                className="ml-auto px-5 py-2 bg-slate-700/50 text-slate-300 rounded-xl text-sm hover:bg-slate-700 transition-colors"
              >
                Done
              </button>
            </>
          )}
          {mode === 'merge' && (
            <>
              <button
                onClick={() => { setMode('list'); setError(null); }}
                className="flex-1 px-4 py-2 bg-slate-700/50 text-slate-300 rounded-xl text-sm hover:bg-slate-700 transition-colors"
                disabled={saving}
              >
                Back
              </button>
              <button
                onClick={handleMerge}
                disabled={saving || !mergeTargetName.trim()}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-xl text-sm hover:shadow-lg hover:shadow-blue-500/30 transition-all disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed"
              >
                {saving ? 'Merging...' : 'Merge Categories'}
              </button>
            </>
          )}
          {mode === 'create' && (
            <>
              <button
                onClick={() => { setMode('list'); setError(null); setNewCategoryName(''); }}
                className="flex-1 px-4 py-2 bg-slate-700/50 text-slate-300 rounded-xl text-sm hover:bg-slate-700 transition-colors"
                disabled={saving}
              >
                Back
              </button>
              <button
                onClick={handleCreate}
                disabled={saving || !newCategoryName.trim()}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-xl text-sm hover:shadow-lg hover:shadow-blue-500/30 transition-all disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed"
              >
                {saving ? 'Creating...' : 'Create Category'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
    {tooltip && (
      <CategoryTooltip categoryId={tooltip.categoryId} top={tooltip.top} left={tooltip.left} />
    )}
    </>
  );
}
