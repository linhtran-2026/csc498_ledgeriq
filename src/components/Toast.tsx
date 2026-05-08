import { useEffect } from 'react';
import { CheckCircle, XCircle, AlertCircle, X, Undo2 } from 'lucide-react';

interface ToastProps {
  message: string;
  type: 'success' | 'error' | 'warning';
  onClose: () => void;
  duration?: number;
  onUndo?: () => void;
}

export default function Toast({ message, type, onClose, duration = 5000, onUndo }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const icons = {
    success: <CheckCircle className="w-5 h-5 text-green-600" />,
    error: <XCircle className="w-5 h-5 text-red-600" />,
    warning: <AlertCircle className="w-5 h-5 text-amber-600" />
  };

  const styles = {
    success: 'bg-green-50 border-green-200 text-green-800',
    error: 'bg-red-50 border-red-200 text-red-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800'
  };

  const undoBtnStyles = {
    success: 'text-green-700 hover:bg-green-100 border-green-300',
    error: 'text-red-700 hover:bg-red-100 border-red-300',
    warning: 'text-amber-700 hover:bg-amber-100 border-amber-300'
  };

  return (
    <div className="fixed top-4 right-4 z-50 animate-slide-in">
      <div className={`flex items-center gap-3 px-4 py-3 rounded-lg border shadow-lg max-w-md ${styles[type]}`}>
        {icons[type]}
        <p className="flex-1 text-sm font-medium">{message}</p>
        {onUndo && (
          <button
            onClick={() => { onUndo(); onClose(); }}
            className={`flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-semibold transition-colors shrink-0 ${undoBtnStyles[type]}`}
          >
            <Undo2 className="w-3 h-3" />
            Undo
          </button>
        )}
        <button
          onClick={onClose}
          className="text-current opacity-60 hover:opacity-100 transition-opacity"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
