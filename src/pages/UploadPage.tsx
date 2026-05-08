import { useState, useEffect } from 'react';
import { firestoreApi } from '../lib/firestore';
import { parseCSV, ValidationError } from '../lib/csvParser';
import { Upload, AlertCircle, CheckCircle } from 'lucide-react';
import Toast from '../components/Toast';
import VersionHistory from '../components/VersionHistory';

interface UploadHistory {
  filename: string;
  timestamp: number;
  count: number;
}

interface ToastState {
  show: boolean;
  message: string;
  type: 'success' | 'error' | 'warning';
}

export default function UploadPage() {
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [uploadStats, setUploadStats] = useState<{ success: number; failed: number } | null>(null);
  const [uploadHistory, setUploadHistory] = useState<UploadHistory[]>([]);
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'success' });
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [refreshHistory, setRefreshHistory] = useState(0);

  const showToast = (message: string, type: 'success' | 'error' | 'warning') => {
    setToast({ show: true, message, type });
  };

  const handleUndo = () => {
    showToast('Upload undone successfully', 'success');
    setRefreshHistory(prev => prev + 1);
  };

  useEffect(() => {
    const history = localStorage.getItem('uploadHistory');
    if (history) {
      setUploadHistory(JSON.parse(history));
    }
  }, []);

  const processFile = async (file: File) => {
    setUploading(true);
    setMessage(null);
    setValidationErrors([]);
    setUploadStats(null);

    try {
      const text = await file.text();
      const { transactions, errors } = parseCSV(text);

      if (errors.length > 0) {
        setValidationErrors(errors);
        setMessage({
          type: 'error',
          text: `Found ${errors.length} validation error(s). Please review and fix them.`
        });
        return;
      }

      if (transactions.length === 0) {
        setMessage({ type: 'error', text: 'No valid transactions found in the file' });
        return;
      }

      const results = await firestoreApi.bulkCreateTransactions(transactions, undefined, file.name);

      setUploadStats({ success: results.success, failed: results.failed });

      if (results.failed === 0) {
        setMessage({
          type: 'success',
          text: `Successfully uploaded ${results.success} transaction${results.success !== 1 ? 's' : ''}!`
        });

        showToast(`${results.success} transaction${results.success !== 1 ? 's' : ''} imported successfully!`, 'success');

        const newHistory: UploadHistory = {
          filename: file.name,
          timestamp: Date.now(),
          count: results.success
        };

        const updatedHistory = [newHistory, ...uploadHistory.slice(0, 9)];
        setUploadHistory(updatedHistory);
        localStorage.setItem('uploadHistory', JSON.stringify(updatedHistory));
        setRefreshHistory(prev => prev + 1);
      } else {
        setMessage({
          type: 'error',
          text: `Uploaded ${results.success} transaction${results.success !== 1 ? 's' : ''}, but ${results.failed} failed. Review errors below.`
        });
        setValidationErrors(results.errors.map(e => ({
          row: e.index,
          field: 'transaction',
          message: e.error
        })));
        showToast('Some transactions could not be imported', 'warning');
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Unable to process the file. Please check the format and try again.' });
      showToast('Upload failed. Please try again.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isDuplicate = uploadHistory.some(
      item => item.filename === file.name && Date.now() - item.timestamp < 3600000
    );

    if (isDuplicate) {
      setPendingFile(file);
      setShowDuplicateModal(true);
      event.target.value = '';
      return;
    }

    await processFile(file);
    event.target.value = '';
  };

  const confirmDuplicateUpload = async () => {
    if (pendingFile) {
      setShowDuplicateModal(false);
      await processFile(pendingFile);
      setPendingFile(null);
    }
  };

  const cancelDuplicateUpload = () => {
    setShowDuplicateModal(false);
    setPendingFile(null);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent mb-6">
        Upload Transactions
      </h2>

      <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl p-8">
        <h3 className="font-semibold text-cyan-300 text-lg mb-4">Upload CSV File</h3>
        <p className="text-sm text-slate-300 mb-6">
          Upload transaction CSV files exported from your bank. The app automatically detects the format.
        </p>

        <label
          htmlFor="file-upload"
          className="flex flex-col items-center justify-center w-full h-64 border-2 border-cyan-700/30 border-dashed rounded-2xl cursor-pointer bg-slate-800/30 hover:bg-slate-800/50 hover:border-cyan-500/50 transition-all duration-300"
        >
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <Upload className="w-12 h-12 text-cyan-400 mb-3" />
            <p className="mb-2 text-sm text-slate-300">
              <span className="font-semibold">Click to upload</span> or drag and drop
            </p>
            <p className="text-xs text-slate-400">CSV files only</p>
          </div>
          <input
            id="file-upload"
            type="file"
            accept=".csv"
            className="hidden"
            onChange={handleFileUpload}
            disabled={uploading}
          />
        </label>

        {uploading && (
          <div className="mt-4 text-center text-cyan-400">
            Uploading transactions...
          </div>
        )}

        {message && (
          <div
            className={`mt-4 p-4 rounded-xl flex items-start gap-3 border ${
              message.type === 'success'
                ? 'bg-green-900/20 border-green-700/30 text-green-300'
                : 'bg-red-900/20 border-red-700/30 text-red-300'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {uploadStats && (
          <div className="mt-4 p-4 bg-slate-800/30 border border-slate-700/30 rounded-xl">
            <h4 className="font-semibold text-cyan-300 mb-2">Upload Summary</h4>
            <div className="flex gap-6 text-sm">
              <div>
                <span className="text-slate-400">Successful: </span>
                <span className="font-semibold text-green-400">{uploadStats.success}</span>
              </div>
              <div>
                <span className="text-slate-400">Failed: </span>
                <span className="font-semibold text-red-400">{uploadStats.failed}</span>
              </div>
            </div>
          </div>
        )}

        {validationErrors.length > 0 && (
          <div className="mt-4 p-4 bg-red-900/20 border border-red-700/30 rounded-xl">
            <h4 className="font-semibold text-red-300 mb-2">Validation Errors</h4>
            <div className="max-h-60 overflow-y-auto">
              <ul className="space-y-1 text-sm text-red-300">
                {validationErrors.map((error, idx) => (
                  <li key={idx}>
                    <span className="font-medium">Row {error.row}</span>
                    {error.field !== 'headers' && error.field !== 'file' && (
                      <span className="text-red-400"> ({error.field})</span>
                    )}
                    : {error.message}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6">
        <VersionHistory key={refreshHistory} onUndo={handleUndo} />
      </div>

      <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/50 rounded-2xl shadow-2xl p-8 mt-6">
        <h3 className="font-semibold text-cyan-300 text-lg mb-4">CSV Format Support</h3>
        <div className="space-y-4 text-sm text-slate-300">
          <p className="text-slate-200">
            LedgerIQ accepts any bank transaction CSV file that contains the required information. Simply download your transaction history from your bank and upload it here.
          </p>

          <div className="p-4 bg-blue-900/20 border border-blue-700/30 rounded-xl">
            <h4 className="font-semibold text-blue-300 mb-2">Required Columns</h4>
            <p className="text-blue-200 mb-2">Your CSV must include these fields (column names can vary):</p>
            <ul className="list-disc list-inside space-y-1 ml-2 text-blue-200">
              <li><strong>Date</strong> - Transaction date (any common format)</li>
              <li><strong>Description</strong> - Transaction details or merchant name</li>
              <li><strong>Amount</strong> - Either a single Amount column, or separate Debit/Credit columns</li>
              <li><strong>Category</strong> - Transaction category (will be created automatically if missing)</li>
            </ul>
          </div>

          <div className="p-4 bg-slate-800/30 border border-slate-700/30 rounded-xl">
            <h4 className="font-semibold text-cyan-300 mb-2">Pre-configured Bank Formats</h4>
            <p className="text-slate-300 mb-2">
              While any CSV with the required fields will work, we're already familiar with formats from:
            </p>
            <div className="grid md:grid-cols-3 gap-3 mt-3">
              <div className="flex items-center gap-2 text-slate-200">
                <div className="w-2 h-2 bg-green-500 rounded-full shadow-lg shadow-green-500/50"></div>
                <span className="font-medium">Capital One</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <div className="w-2 h-2 bg-green-500 rounded-full shadow-lg shadow-green-500/50"></div>
                <span className="font-medium">PNC Bank</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <div className="w-2 h-2 bg-green-500 rounded-full shadow-lg shadow-green-500/50"></div>
                <span className="font-medium">Discover</span>
              </div>
            </div>
          </div>

          <div className="p-4 bg-green-900/20 border border-green-700/30 rounded-xl">
            <h4 className="font-semibold text-green-300 mb-2">Smart Processing</h4>
            <ul className="list-disc list-inside space-y-1 ml-2 text-green-200">
              <li>Automatic date format detection and conversion</li>
              <li>Handles quoted fields and special characters</li>
              <li>Auto-detects income vs. expense from debit/credit columns or +/- signs</li>
              <li>Cleans currency symbols ($, commas, etc.)</li>
              <li>Creates categories automatically if they don't exist</li>
              <li>Flexible column name matching (works with most banks)</li>
            </ul>
          </div>
        </div>
      </div>

      {showDuplicateModal && pendingFile && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-900/95 border border-slate-700/50 rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4">
            <h3 className="text-xl font-bold text-cyan-300 mb-4">Duplicate File Detected</h3>
            <p className="text-slate-300 mb-4">
              You recently uploaded <span className="font-semibold text-cyan-400">"{pendingFile.name}"</span>. Uploading it again will create duplicate transactions.
            </p>
            <p className="text-slate-200 mb-6">
              Are you sure you want to continue?
            </p>
            <div className="flex gap-3">
              <button
                onClick={cancelDuplicateUpload}
                className="flex-1 px-4 py-2 bg-slate-700/50 text-slate-300 rounded-xl hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDuplicateUpload}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white rounded-xl hover:shadow-lg hover:shadow-blue-500/50 transition-all"
              >
                Continue Upload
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
        />
      )}
    </div>
  );
}
