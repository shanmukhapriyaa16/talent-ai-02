import React from 'react';
import { ArrowLeft, BellRing, Briefcase, FileCheck2 } from 'lucide-react';
import { TalentAILogo } from './TalentAILogo.tsx';
import { VisualFrame } from './VisualFrame.tsx';
import type { AppRoute } from '../types.ts';

interface MountainAuthShellProps {
  onNavigate: (route: AppRoute) => void;
  portalLabel: string;
  switchPortalLabel: string;
  switchPortalTarget: AppRoute;
  children: React.ReactNode;
}

export const MountainAuthShell: React.FC<MountainAuthShellProps> = ({
  onNavigate,
  portalLabel,
  switchPortalLabel,
  switchPortalTarget,
  children,
}) => {
  return (
    <div className="min-h-screen w-full bg-white flex flex-col lg:flex-row">
      {/* LEFT SIDE — 45% Scenic Mountain Visual Panel */}
      <aside className="relative w-full lg:w-[45%] min-h-[380px] lg:min-h-screen overflow-hidden flex flex-col justify-between p-7 sm:p-10 shrink-0">
        {/* Full-bleed Mountain Background Image */}
        <VisualFrame
          src="/src/assets/images/mountain_peak_backdrop_1797490911775.jpg"
          alt="Scenic violet, pink, and royal-blue twilight mountain landscape"
          fallbackTitle="Reach Your Career Peak with TalentAI"
          fallbackSubtitle="AI-powered resume intelligence and talent matching"
          darkFallback
          className="absolute inset-0 h-full w-full"
          imgClassName="h-full w-full object-cover object-center"
        />

        {/* Atmospheric Scrims for Logo & Tagline Legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-indigo-950/60 via-violet-950/15 to-slate-950/85"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-pink-400/20 blur-3xl"
        />

        {/* Top-Left TalentAI Logo */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="rounded-xl transition-opacity hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <TalentAILogo variant="dark" size="md" />
          </button>

          <span className="text-xs font-medium text-violet-100/90 tracking-wide">
            {portalLabel}
          </span>
        </div>

        {/* Floating Glassmorphism Cards over Mountain Landscape */}
        <div className="relative z-10 my-8 hidden sm:flex flex-col gap-3.5 max-w-sm">
          <div className="animate-float-slow self-start flex items-center gap-3.5 rounded-2xl border border-white/25 bg-white/15 px-4 py-3 text-white shadow-xl shadow-indigo-950/25 backdrop-blur-md transition-transform duration-300 hover:scale-[1.02]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/80 to-violet-600/80 text-white shadow-inner shrink-0">
              <Briefcase className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight tabular-nums">
                46 Applications Submitted
              </p>
              <p className="text-[11px] text-violet-100/85">Active role pipelines matched</p>
            </div>
          </div>

          <div className="animate-float-delayed self-end flex items-center gap-3.5 rounded-2xl border border-white/25 bg-white/15 px-4 py-3 text-white shadow-xl shadow-indigo-950/25 backdrop-blur-md transition-transform duration-300 hover:scale-[1.02]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/80 to-pink-500/80 text-white shadow-inner shrink-0">
              <FileCheck2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight tabular-nums">
                12 Resumes Reviewed
              </p>
              <p className="text-[11px] text-violet-100/85">24-skill NLP evaluation complete</p>
            </div>
          </div>

          <div className="animate-float-gentle self-start ml-6 flex items-center gap-3.5 rounded-2xl border border-white/25 bg-white/15 px-4 py-3 text-white shadow-xl shadow-indigo-950/25 backdrop-blur-md transition-transform duration-300 hover:scale-[1.02]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/80 to-blue-600/80 text-white shadow-inner shrink-0">
              <BellRing className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight">
                New Job Alerts
              </p>
              <p className="text-[11px] text-violet-100/85">Personalized match notifications</p>
            </div>
          </div>
        </div>

        {/* Bottom Tagline */}
        <div className="relative z-10 max-w-md">
          <h2
            className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl leading-snug"
            style={{ textWrap: 'balance' }}
          >
            Reach Your Career Peak with TalentAI
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-violet-100/85 leading-relaxed">
            AI-powered resume intelligence, 4-dimension scoring, and transparent hiring analytics.
          </p>
        </div>
      </aside>

      {/* RIGHT SIDE — 55% Clean White Authentication Panel */}
      <main className="w-full lg:w-[55%] bg-white flex flex-col justify-between px-6 py-7 sm:px-12 lg:px-16">
        {/* Top Portal & Home Navigation */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(switchPortalTarget)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {switchPortalLabel}
          </button>
        </div>

        {/* Centered Auth Form Container */}
        <div className="mx-auto my-auto w-full max-w-md py-8">{children}</div>

        {/* Quiet Footer Line */}
        <div className="flex items-center justify-between text-xs text-slate-400 pt-4 border-t border-slate-100">
          <span>&copy; {new Date().getFullYear()} TalentAI</span>
          <span>Encrypted Role-Isolated Access</span>
        </div>
      </main>
    </div>
  );
};
