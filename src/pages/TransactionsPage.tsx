import { useState, useEffect } from 'react';
import { firestoreApi } from '../lib/firestore';
import { Trash2, TrendingUp, TrendingDown, Filter, Settings2, Pencil, X } from 'lucide-react';
import Toast from '../components/Toast';
import CategoryManagerModal from '../components/CategoryManagerModal';

interface Category {
  id: string;
  name: string;
  type: string;
}

interface Transaction {
  id: string;
  transaction_date: string;
  description: string;
  amount: number;
  type?: string;
  categories?: Category | null;
}

interface ToastState {
  show: boolean;
  message: string;
  type: 'success' | 'error' | 'warning';
  onUndo?: () => void;
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [allCategoryList, setAllCategoryList] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showClearMenu, setShowClearMenu] = useState(false);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [showClearRangeModal, setShowClearRangeModal] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'success' });
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'warning', onUndo?: () => void) => {
    setToast({ show: true, message, type, onUndo });
  };

  useEffect(() => {
    loadTransactions();
  }, []);

  const loadTransactions = async () => {
    try {
      setLoading(true);
      const [data, cats] = await Promise.all([
        firestoreApi.getTransactions(),
        firestoreApi.getCategories()
      ]);
      setTransactions(data as Transaction[]);
      setAllCategoryList(cats.sort((a, b) => a.name.localeCompare(b.name)));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChange = async (transactionId: string, categoryId: string) => {
    const resolvedId = categoryId === '__none__' ? null : categoryId;
    const prevTransaction = transactions.find(t => t.id === transactionId);
    const prevCategory = prevTransaction?.categories || null;
    const prevCategoryId = prevCategory?.id || null;

    try {
      await firestoreApi.updateTransactionCategory(transactionId, resolvedId);
      const selectedCat = resolvedId ? allCategoryList.find(c => c.id === resolvedId) || null : null;
      setTransactions(prev => prev.map(t =>
        t.id === transactionId ? { ...t, categories: selectedCat } : t
      ));
      setEditingCategoryId(null);

      const undoFn = async () => {
        await firestoreApi.updateTransactionCategory(transactionId, prevCategoryId);
        setTransactions(prev => prev.map(t =>
          t.id === transactionId ? { ...t, categories: prevCategory } : t
        ));
      };

      showToast('Category updated', 'success', undoFn);
    } catch (err) {
      showToast('Failed to update category', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this transaction?')) return;

    try {
      await firestoreApi.deleteTransaction(id);
      setTransactions(transactions.filter(t => t.id !== id));
      showToast('Transaction deleted successfully', 'success');
    } catch (err) {
      showToast('Unable to delete transaction. Please try again.', 'error');
    }
  };

  const handleClearAll = async () => {
    if (confirmText !== 'delete') {
      showToast('Please type "delete" to confirm', 'warning');
      return;
    }

    try {
      setDeleting(true);
      const result = await firestoreApi.deleteAllTransactions();
      setTransactions([]);
      setShowClearAllModal(false);
      setConfirmText('');

      localStorage.removeItem('uploadHistory');

      showToast(`Successfully deleted ${result.deleted} transaction${result.deleted !== 1 ? 's' : ''}`, 'success');
    } catch (err) {
      showToast('Unable to delete transactions. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleClearByRange = async () => {
    if (!startDate || !endDate) {
      showToast('Please select both start and end dates', 'warning');
      return;
    }

    if (startDate > endDate) {
      showToast('Start date must be before end date', 'warning');
      return;
    }

    try {
      setDeleting(true);
      const result = await firestoreApi.deleteTransactionsByDateRange(startDate, endDate);

      setTransactions(transactions.filter(t =>
        t.transaction_date < startDate || t.transaction_date > endDate
      ));

      setShowClearRangeModal(false);
      setStartDate('');
      setEndDate('');
      showToast(`Successfully deleted ${result.deleted} transaction${result.deleted !== 1 ? 's' : ''}`, 'success');
    } catch (err) {
      showToast('Unable to delete transactions. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const [year, month, day] = dateString.split('-');
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day)).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatMonthYear = (dateString: string) => {
    const [year, month] = dateString.split('-');
    return new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long'
    });
  };

  const allCategories = Array.from(
    new Map(
      transactions
        .filter(t => t.categories)
        .map(t => [t.categories!.name, t.categories!])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name));

  const filteredTransactions = transactions.filter(transaction => {
    if (filterStartDate && transaction.transaction_date < filterStartDate) return false;
    if (filterEndDate && transaction.transaction_date > filterEndDate) return false;
    if (filterCategory) {
      if (filterCategory === '__uncategorized__') {
        if (transaction.categories) return false;
      } else {
        if (!transaction.categories || transaction.categories.name !== filterCategory) return false;
      }
    }
    return true;
  });

  const groupedTransactions = filteredTransactions.reduce((groups, transaction) => {
    const monthKey = transaction.transaction_date.substring(0, 7);
    if (!groups[monthKey]) {
      groups[monthKey] = [];
    }
    groups[monthKey].push(transaction);
    return groups;
  }, {} as Record<string, Transaction[]>);

  const sortedMonths = Object.keys(groupedTransactions).sort((a, b) => b.localeCompare(a));

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
          Your Transactions
        </h2>

        {!loading && !error && transactions.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowCategoryManager(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-800/60 text-cyan-300 border border-slate-700/50 rounded-xl hover:bg-slate-700/60 hover:border-cyan-700/50 transition-all duration-200 text-sm font-medium"
            >
              <Settings2 className="w-4 h-4" />
              Customize Categories
            </button>
          <div className="relative">
            <button
              onClick={() => setShowClearMenu(!showClearMenu)}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl hover:shadow-lg hover:shadow-red-500/50 transition-all duration-300"
            >
              <Filter className="w-4 h-4" />
              Clear Transactions
            </button>

            {showClearMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-slate-800/95 backdrop-blur-sm rounded-xl shadow-2xl border border-slate-700/50 py-1 z-10">
                <button
                  onClick={() => {
                    setShowClearAllModal(true);
                    setShowClearMenu(false);
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-slate-700/50 hover:text-white transition-colors"
                >
                  Clear All Transactions
                </button>
                <button
                  onClick={() => {
                    setShowClearRangeModal(true);
                    setShowClearMenu(false);
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-slate-700/50 hover:text-white transition-colors"
                >
                  Clear by Date Range
                </button>
              </div>
            )}
          </div>
          </div>
        )}
      </div>

      {!loading && !error && transactions.length > 0 && (
        <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl p-6 mb-6">
          <div className="flex items-center gap-4">
            <Filter className="w-5 h-5 text-cyan-400" />
            <div className="flex items-center gap-4 flex-1">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-300">From:</label>
                <input
                  type="date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  className="px-3 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-300">To:</label>
                <input
                  type="date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  className="px-3 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-300">Category:</label>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="px-3 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 min-w-[160px]"
                >
                  <option value="">All Categories</option>
                  {allCategories.map(cat => (
                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
                  <option value="__uncategorized__">Uncategorized</option>
                </select>
              </div>
              {(filterStartDate || filterEndDate || filterCategory) && (
                <button
                  onClick={() => {
                    setFilterStartDate('');
                    setFilterEndDate('');
                    setFilterCategory('');
                  }}
                  className="px-3 py-2 text-sm text-slate-400 hover:text-cyan-400 transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl overflow-hidden">
        {loading && (
          <div className="p-8 text-center text-cyan-400">
            Loading transactions...
          </div>
        )}

        {error && (
          <div className="p-8 text-center text-red-400">
            Error loading transactions: {error}
          </div>
        )}

        {!loading && !error && transactions.length === 0 && (
          <div className="p-8 text-center text-slate-400">
            No transactions yet. Upload a CSV file to get started!
          </div>
        )}

        {!loading && !error && transactions.length > 0 && (
          <div className="space-y-6">
            {sortedMonths.map((monthKey) => (
              <div key={monthKey} className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl overflow-hidden">
                <div className="bg-gradient-to-r from-blue-900/50 to-cyan-900/50 px-6 py-4 border-b border-slate-800/50">
                  <h3 className="text-xl font-semibold text-cyan-300">
                    {formatMonthYear(monthKey)}
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-slate-800/30 border-b border-slate-700/50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Description
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Category
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Type
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Amount
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/30">
                      {groupedTransactions[monthKey].map((transaction) => (
                        <tr key={transaction.id} className="hover:bg-slate-800/20 transition-colors">
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-300">
                            {formatDate(transaction.transaction_date)}
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-200">
                            {transaction.description}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            {editingCategoryId === transaction.id ? (
                              <div className="flex items-center gap-1.5">
                                <select
                                  autoFocus
                                  defaultValue={transaction.categories?.id || '__none__'}
                                  className="px-2 py-1 bg-slate-800 border border-cyan-600/50 text-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500/50 max-w-[160px]"
                                  onChange={e => handleCategoryChange(transaction.id, e.target.value)}
                                >
                                  <option value="__none__">Uncategorized</option>
                                  {allCategoryList.map(cat => (
                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                  ))}
                                </select>
                                <button
                                  onClick={() => setEditingCategoryId(null)}
                                  className="text-slate-500 hover:text-slate-300 transition-colors"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 group/cat">
                                {transaction.categories ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-900/30 text-blue-300 border border-blue-700/30">
                                    {transaction.categories.name}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 text-xs">Uncategorized</span>
                                )}
                                <button
                                  onClick={() => setEditingCategoryId(transaction.id)}
                                  className="text-slate-600 hover:text-cyan-400 transition-colors opacity-0 group-hover/cat:opacity-100"
                                  title="Change category"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              transaction.type === 'income'
                                ? 'bg-green-900/30 text-green-300 border border-green-700/30'
                                : 'bg-red-900/30 text-red-300 border border-red-700/30'
                            }`}>
                              {transaction.type === 'income' ? (
                                <>
                                  <TrendingUp className="w-3 h-3" />
                                  Income
                                </>
                              ) : (
                                <>
                                  <TrendingDown className="w-3 h-3" />
                                  Expense
                                </>
                              )}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-right">
                            <span className={
                              transaction.type === 'income'
                                ? 'text-green-400'
                                : 'text-red-400'
                            }>
                              {transaction.type === 'income' ? '+' : '-'}
                              {formatCurrency(transaction.amount)}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                            <button
                              onClick={() => handleDelete(transaction.id)}
                              className="text-red-400 hover:text-red-300 transition-colors"
                              title="Delete transaction"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && transactions.length > 0 && (
          <div className="px-6 py-4 bg-slate-800/30 border-t border-slate-700/50">
            <p className="text-sm text-slate-400">
              Showing {filteredTransactions.length} of {transactions.length} transaction{transactions.length !== 1 ? 's' : ''}
            </p>
          </div>
        )}
      </div>

      {showClearAllModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-900/95 border border-slate-700/50 rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4">
            <h3 className="text-xl font-bold text-cyan-300 mb-4">Clear All Transactions</h3>
            <div className="mb-6">
              <p className="text-slate-300 mb-4">
                This will permanently delete all {transactions.length} transaction{transactions.length !== 1 ? 's' : ''}. This action cannot be undone.
              </p>
              <p className="text-slate-200 font-medium mb-2">
                Type <span className="font-mono bg-slate-800 px-2 py-1 rounded text-cyan-400">delete</span> to confirm:
              </p>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/50"
                placeholder="Type delete here"
                disabled={deleting}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowClearAllModal(false);
                  setConfirmText('');
                }}
                className="flex-1 px-4 py-2 bg-slate-700/50 text-slate-300 rounded-xl hover:bg-slate-700 transition-colors"
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                onClick={handleClearAll}
                disabled={confirmText !== 'delete' || deleting}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl hover:shadow-lg hover:shadow-red-500/50 transition-all disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed"
              >
                {deleting ? 'Deleting...' : 'Delete All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearRangeModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-900/95 border border-slate-700/50 rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4">
            <h3 className="text-xl font-bold text-cyan-300 mb-4">Clear Transactions by Date Range</h3>
            <div className="mb-6">
              <p className="text-slate-300 mb-4">
                Delete all transactions within a specific date range. This action cannot be undone.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/50"
                    disabled={deleting}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700/50 text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/50"
                    disabled={deleting}
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowClearRangeModal(false);
                  setStartDate('');
                  setEndDate('');
                }}
                className="flex-1 px-4 py-2 bg-slate-700/50 text-slate-300 rounded-xl hover:bg-slate-700 transition-colors"
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                onClick={handleClearByRange}
                disabled={!startDate || !endDate || deleting}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl hover:shadow-lg hover:shadow-red-500/50 transition-all disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed"
              >
                {deleting ? 'Deleting...' : 'Delete Range'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
          onUndo={toast.onUndo}
        />
      )}

      {showCategoryManager && (
        <CategoryManagerModal
          onClose={() => setShowCategoryManager(false)}
          onChanged={(undo) => {
            loadTransactions();
            if (undo) {
              showToast(undo.message, 'success', async () => {
                await undo.fn();
                loadTransactions();
              });
            }
          }}
        />
      )}
    </div>
  );
}
