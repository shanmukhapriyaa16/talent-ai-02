import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface ToastNoticeProps {
  type: 'success' | 'error';
  message: string;
  onDismiss: () => void;
}

export const ToastNotice: React.FC<ToastNoticeProps> = ({ type, message, onDismiss }) => {
  const isSuccess = type === 'success';
  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={`fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xl backdrop-blur-md transition-all ${
        isSuccess
          ? 'border-emerald-200 bg-emerald-50/95 text-emerald-950'
          : 'border-red-200 bg-red-50/95 text-red-950'
      }`}
    >
      {isSuccess ? (
        <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
      ) : (
        <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
      )}
      <p className="text-xs sm:text-sm font-medium leading-relaxed">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-2 rounded-lg p-1 text-slate-500 hover:bg-black/5 hover:text-slate-900 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
