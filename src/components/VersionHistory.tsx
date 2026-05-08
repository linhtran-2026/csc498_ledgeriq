import { useState, useEffect } from 'react';
import { History, Trash2, AlertCircle } from 'lucide-react';
import { firestoreApi } from '../lib/firestore';

interface UploadBatch {
  batchId: string;
  count: number;
  dateRange: string;
  timestamp: number;
  filename?: string | null;
}

interface VersionHistoryProps {
  onUndo: () => void;
}

export default function VersionHistory({ onUndo }: VersionHistoryProps) {
  const [batches, setBatches] = useState<UploadBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingBatch, setDeletingBatch] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<UploadBatch | null>(null);

  const loadBatches = async () => {
    try {
      const data = await firestoreApi.getUploadBatches();
      setBatches(data);
    } catch (error) {
      console.error('Failed to load upload history:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBatches();
  }, []);

  const handleUndoClick = (batch: UploadBatch) => {
    setSelectedBatch(batch);
    setShowConfirmModal(true);
  };

  const confirmUndo = async () => {
    if (!selectedBatch) return;

    try {
      setDeletingBatch(selectedBatch.batchId);
      await firestoreApi.deleteTransactionsByBatchId(selectedBatch.batchId);
      setBatches(batches.filter(b => b.batchId !== selectedBatch.batchId));
      setShowConfirmModal(false);
      setSelectedBatch(null);
      onUndo();
    } catch (error) {
      console.error('Failed to undo upload:', error);
    } finally {
      setDeletingBatch(null);
    }
  };

  const cancelUndo = () => {
    setShowConfirmModal(false);
    setSelectedBatch(null);
  };

  if (loading) {
    return (
      <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl p-8">
        <div className="flex items-center gap-2 mb-4">
          <History className="w-5 h-5 text-cyan-400" />
          <h3 className="font-semibold text-cyan-300 text-lg">Upload History</h3>
        </div>
        <p className="text-sm text-slate-400">Loading...</p>
      </div>
    );
  }

  if (batches.length === 0) {
    return null;
  }

  return (
    <>
      <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl p-8">
        <div className="flex items-center gap-2 mb-4">
          <History className="w-5 h-5 text-cyan-400" />
          <h3 className="font-semibold text-cyan-300 text-lg">Upload History</h3>
        </div>
        <p className="text-sm text-slate-300 mb-4">
          View your recent uploads and undo them to remove all transactions from a specific file.
        </p>
        <div className="space-y-2">
          {batches.map((batch) => (
            <div
              key={batch.batchId}
              className="flex items-center justify-between py-3 px-4 bg-slate-800/30 border border-slate-700/30 rounded-xl hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-200 mb-0.5">
                  {batch.filename || 'Unknown file'}
                </p>
                <p className="text-xs text-slate-400">
                  {batch.count} transaction{batch.count !== 1 ? 's' : ''}
                </p>
                <p className="text-xs text-slate-500">
                  {new Date(batch.timestamp).toLocaleString()} • {batch.dateRange}
                </p>
              </div>
              <button
                onClick={() => handleUndoClick(batch)}
                disabled={deletingBatch === batch.batchId}
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-red-400 hover:bg-red-900/20 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" />
                {deletingBatch === batch.batchId ? 'Removing...' : 'Undo'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {showConfirmModal && selectedBatch && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-900/95 border border-slate-700/50 rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4">
            <div className="flex items-start gap-3 mb-4">
              <AlertCircle className="w-6 h-6 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xl font-bold text-cyan-300 mb-2">Undo Upload?</h3>
                <p className="text-slate-300 mb-2">
                  This will permanently delete <span className="font-semibold text-cyan-400">{selectedBatch.count} transaction{selectedBatch.count !== 1 ? 's' : ''}</span> from this upload.
                </p>
                <p className="text-sm text-slate-400">
                  Uploaded on {new Date(selectedBatch.timestamp).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={cancelUndo}
                className="flex-1 px-4 py-2 bg-slate-700/50 text-slate-300 rounded-xl hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmUndo}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl hover:shadow-lg hover:shadow-red-500/50 transition-all"
              >
                Delete Transactions
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
