import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, ShieldCheck, User } from 'lucide-react';
import { MountainAuthShell } from '../components/MountainAuthShell.tsx';
import { apiRequest, ApiError } from '../api/client.ts';
import type { AppRoute, AuthUser } from '../types.ts';

interface HrAuthPageProps {
  onNavigate: (route: AppRoute) => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

export const HrAuthPage: React.FC<HrAuthPageProps> = ({ onNavigate, onAuthSuccess }) => {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ configured: boolean }>('/api/auth/hr/status')
      .then((res) => setConfigured(res.configured))
      .catch(() => setConfigured(true));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    try {
      const endpoint = configured === false ? '/api/auth/hr/setup' : '/api/auth/hr/login';
      const body =
        configured === false
          ? JSON.stringify({ fullName: cleanName, email: cleanEmail, password })
          : JSON.stringify({ email: cleanEmail, password });

      const res = await apiRequest<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body,
      });
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && configured === false) {
        setConfigured(true);
      }
      setError(err instanceof ApiError ? err.message : 'Unable to authenticate HR account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MountainAuthShell
      onNavigate={onNavigate}
      portalLabel="HR Admin Portal"
      switchPortalLabel="Candidate Login"
      switchPortalTarget="candidate-login"
    >
      <div>
        {/* Separate Candidate / HR quick portal indicator */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onNavigate('candidate-login')}
            className="rounded-lg py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            Candidate Access
          </button>
          <button
            type="button"
            className="rounded-lg bg-white py-2 text-xs font-semibold text-blue-700 shadow-xs cursor-default"
          >
            HR Admin Access
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 mb-2">
          <ShieldCheck className="h-4 w-4" />
          <span>HR Administration Portal</span>
        </div>

        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950">
          {configured === false ? 'Initialize HR Admin' : 'Welcome Back'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {configured === false
            ? 'Claim your primary HR Administrator credentials for TalentAI'
            : 'Continue your journey with TalentAI — HR Analytics'}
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

      {configured === null ? (
        <div className="mt-6 space-y-4 py-4">
          <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-11 w-full rounded-xl bg-blue-100 animate-pulse" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {configured === false && (
            <div>
              <label
                htmlFor="hr-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Administrator Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="hr-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="HR Administrator"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="hr-email"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              HR Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="hr-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hr@company.com"
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="hr-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {configured === false ? 'Create Admin Password' : 'Password'}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="hr-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={configured === false ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={configured === false ? 'Minimum 8 characters' : 'Enter HR password'}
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

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-700/25 transition-all duration-200 hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? 'Authenticating...'
              : configured === false
              ? 'Claim HR Admin & Sign In'
              : 'Sign In to HR Dashboard'}
          </button>
        </form>
      )}

      <div className="mt-6 text-center text-sm text-slate-600">
        <p>
          Applying for a role?{' '}
          <button
            type="button"
            onClick={() => onNavigate('candidate-login')}
            className="font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
          >
            Switch to Candidate Login
          </button>
        </p>
      </div>
    </MountainAuthShell>
  );
};
