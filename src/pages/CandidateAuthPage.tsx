import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, User } from 'lucide-react';
import { MountainAuthShell } from '../components/MountainAuthShell.tsx';
import { apiRequest, ApiError } from '../api/client.ts';
import type { AppRoute, AuthUser } from '../types.ts';

interface CandidateAuthPageProps {
  onNavigate: (route: AppRoute) => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export const CandidateAuthPage: React.FC<CandidateAuthPageProps> = ({
  onNavigate,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password states
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [verificationCode, setVerificationCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setSuccessMsg(null);
    setResetStep('request');
    setPreviewCode(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: AuthUser }>(
          '/api/auth/candidate/login',
          {
            method: 'POST',
            body: JSON.stringify({ email: cleanEmail, password }),
          }
        );
        onAuthSuccess(res.token, res.user);
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: AuthUser }>(
          '/api/auth/candidate/register',
          {
            method: 'POST',
            body: JSON.stringify({ fullName: cleanName, email: cleanEmail, password }),
          }
        );
        onAuthSuccess(res.token, res.user);
      } else if (mode === 'forgot') {
        if (resetStep === 'request') {
          const res = await apiRequest<{ message: string; verificationCode: string }>(
            '/api/auth/candidate/forgot-password',
            {
              method: 'POST',
              body: JSON.stringify({ email: cleanEmail }),
            }
          );
          setPreviewCode(res.verificationCode);
          setSuccessMsg(res.message);
          setResetStep('confirm');
        } else {
          const res = await apiRequest<{ message: string }>(
            '/api/auth/candidate/reset-password',
            {
              method: 'POST',
              body: JSON.stringify({
                email: cleanEmail,
                code: verificationCode.trim(),
                newPassword,
              }),
            }
          );
          setSuccessMsg(res.message);
          setPassword('');
          setVerificationCode('');
          setNewPassword('');
          setPreviewCode(null);
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to process authentication request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MountainAuthShell
      onNavigate={onNavigate}
      portalLabel="Candidate Portal"
      switchPortalLabel="HR Admin Login"
      switchPortalTarget="hr-login"
    >
      <div>
        {/* Separate Candidate / HR quick portal indicator */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            className="rounded-lg bg-white py-2 text-xs font-semibold text-blue-700 shadow-xs cursor-default"
          >
            Candidate Access
          </button>
          <button
            type="button"
            onClick={() => onNavigate('hr-login')}
            className="rounded-lg py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            HR Admin Access
          </button>
        </div>

        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950">
          {mode === 'login'
            ? 'Welcome Back'
            : mode === 'register'
            ? 'Create Account'
            : 'Reset Password'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {mode === 'login'
            ? 'Continue your journey with TalentAI'
            : mode === 'register'
            ? 'Start your journey with TalentAI resume analytics'
            : 'Recover access to your Candidate Portal account'}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
          <div>
            <p>{successMsg}</p>
            {previewCode && (
              <p className="mt-1 font-mono text-xs font-semibold text-emerald-800">
                Verification code: {previewCode}
              </p>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {mode === 'register' && (
          <div>
            <label
              htmlFor="cand-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Full Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="cand-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="cand-email"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="cand-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="candidate@example.com"
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        {mode !== 'forgot' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="cand-pass"
                className="block text-xs font-semibold text-slate-700"
              >
                Password
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  Forgot Password?
                </button>
              )}
            </div>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="cand-pass"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-11 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        {mode === 'forgot' && resetStep === 'confirm' && (
          <>
            <div>
              <label
                htmlFor="reset-code"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                6-Digit Verification Code
              </label>
              <input
                id="reset-code"
                type="text"
                required
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
            <div>
              <label
                htmlFor="reset-new-pass"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="reset-new-pass"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 pr-11 py-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-700/25 transition-all duration-200 hover:brightness-110 disabled:opacity-60 cursor-pointer"
        >
          {loading
            ? 'Please wait...'
            : mode === 'login'
            ? 'Sign In'
            : mode === 'register'
            ? 'Sign Up'
            : resetStep === 'request'
            ? 'Send Verification Code'
            : 'Reset Password'}
        </button>
      </form>

      <div className="mt-6 text-center text-sm text-slate-600">
        {mode === 'login' && (
          <p>
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Sign Up
            </button>
          </p>
        )}
        {mode === 'register' && (
          <p>
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Sign In
            </button>
          </p>
        )}
        {mode === 'forgot' && (
          <p>
            Remembered your password?{' '}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Back to Sign In
            </button>
          </p>
        )}
      </div>
    </MountainAuthShell>
  );
};
