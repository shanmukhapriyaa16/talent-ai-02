import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Mail, Monitor, ShieldCheck, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client.ts';
import type { UserSessionItem } from '../types.ts';

interface SessionsModalProps {
  token: string;
  isHr?: boolean;
  onClose: () => void;
  onSelfRevoked: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const SessionsModal: React.FC<SessionsModalProps> = ({
  token,
  isHr = false,
  onClose,
  onSelfRevoked,
  onNotify,
}) => {
  const [sessions, setSessions] = useState<UserSessionItem[]>([]);
  const [emailConfigured, setEmailConfigured] = useState<boolean | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [busyJti, setBusyJti] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        sessions: UserSessionItem[];
        emailConfigured?: boolean;
      }>('/api/auth/sessions', {}, token);
      setSessions(data.sessions);
      setEmailConfigured(data.emailConfigured);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Unable to load active sessions.');
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleRevokeSession = async (jti: string) => {
    setBusyJti(jti);
    try {
      const res = await apiRequest<{ revoked: boolean; selfRevoked?: boolean }>(
        `/api/auth/sessions/${encodeURIComponent(jti)}`,
        { method: 'DELETE' },
        token
      );
      if (res.selfRevoked) {
        onSelfRevoked();
        return;
      }
      onNotify('success', 'Session revoked.');
      await loadSessions();
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to revoke session.');
    } finally {
      setBusyJti(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingOthers(true);
    try {
      const res = await apiRequest<{ revokedCount: number }>(
        '/api/auth/sessions/revoke-others',
        { method: 'POST' },
        token
      );
      onNotify(
        'success',
        res.revokedCount > 0
          ? `Signed out ${res.revokedCount} other session${res.revokedCount === 1 ? '' : 's'}.`
          : 'No other active sessions found.'
      );
      await loadSessions();
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Unable to revoke sessions.');
    } finally {
      setRevokingOthers(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                {isHr ? 'HR Security & Session Control' : 'Account Sessions & Security'}
              </h2>
              <p className="text-xs text-slate-500">
                Manage active signed-in tokens stored in SQLite
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security modal"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isHr && emailConfigured !== undefined && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">
                Candidate Email Integration:{' '}
                <span className={emailConfigured ? 'text-emerald-700' : 'text-slate-600'}>
                  {emailConfigured ? 'SMTP Configured' : 'Not Configured (In-App Notifications Only)'}
                </span>
              </p>
              <p className="mt-0.5 text-slate-500">
                {emailConfigured
                  ? 'Candidates automatically receive email notifications for status updates and scheduled interviews.'
                  : 'Configure SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables to enable outbound status emails.'}
              </p>
            </div>
          </div>
        )}

        <div className="mt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Active Sessions ({sessions.length})
            </p>
            {sessions.length > 1 && (
              <button
                type="button"
                disabled={revokingOthers}
                onClick={handleRevokeOthers}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{revokingOthers ? 'Revoking...' : 'Sign Out Other Sessions'}</span>
              </button>
            )}
          </div>

          <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {loading ? (
              <div className="space-y-2">
                <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No active sessions found.</p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.jti}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                    s.isCurrent ? 'border-violet-300 bg-violet-50/50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-2.5">
                    <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {s.isCurrent ? 'Current Session' : 'Additional Session'}
                        <span className="ml-2 font-mono text-[11px] font-normal text-slate-500">
                          {s.ipAddress}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{s.userAgent}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        Started {new Date(s.createdAt + 'Z').toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyJti === s.jti}
                    onClick={() => handleRevokeSession(s.jti)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{s.isCurrent ? 'Sign Out' : 'Revoke'}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
