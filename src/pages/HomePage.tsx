import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  FileSearch,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Users,
} from 'lucide-react';
import { TalentAILogo } from '../components/TalentAILogo.tsx';
import { VisualFrame } from '../components/VisualFrame.tsx';
import { apiRequest } from '../api/client.ts';
import type { AppRoute, AuthUser, PlatformStats } from '../types.ts';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  currentUser: AuthUser | null;
}

function useAnimatedCounter(target: number, durationMs = 900): number {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate, currentUser }) => {
  const [stats, setStats] = useState<PlatformStats>({
    totalCandidates: 0,
    totalResumes: 0,
    avgScore: 0,
    skillsTracked: 24,
    dimensionsTracked: 4,
  });

  useEffect(() => {
    apiRequest<PlatformStats>('/api/platform-stats')
      .then((data) => setStats(data))
      .catch(() => {
        // Keep defaults if offline
      });
  }, []);

  const animatedSkills = useAnimatedCounter(stats.skillsTracked, 800);
  const animatedDimensions = useAnimatedCounter(stats.dimensionsTracked, 700);
  const animatedCandidates = useAnimatedCounter(stats.totalCandidates, 900);
  const animatedResumes = useAnimatedCounter(stats.totalResumes, 900);

  const handleCandidatePortal = () => {
    if (currentUser?.role === 'candidate') {
      onNavigate('candidate-dashboard');
    } else {
      onNavigate('candidate-login');
    }
  };

  const handleHrPortal = () => {
    if (currentUser?.role === 'hr_admin') {
      onNavigate('hr-dashboard');
    } else {
      onNavigate('hr-login');
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 rounded-lg"
          >
            <TalentAILogo variant="light" size="md" />
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 hover:text-violet-700 transition-colors"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 hover:text-violet-700 transition-colors"
            >
              Features
            </a>
            <a
              href="#why-talentai"
              className="whitespace-nowrap shrink-0 hover:text-violet-700 transition-colors"
            >
              Why TalentAI
            </a>
            <button
              type="button"
              onClick={handleHrPortal}
              className="whitespace-nowrap shrink-0 hover:text-violet-700 transition-colors cursor-pointer"
            >
              {currentUser?.role === 'hr_admin' ? 'HR Dashboard' : 'HR Admin Login'}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleCandidatePortal}
              className="whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:shadow-md hover:brightness-110 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2"
            >
              {currentUser?.role === 'candidate' ? 'My Dashboard' : 'Candidate Login'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="top"
        className="relative overflow-hidden bg-gradient-to-b from-white via-violet-50/45 to-white pt-12 pb-16 lg:pt-18 lg:pb-24"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 right-0 h-[480px] w-[520px] rounded-full bg-gradient-to-br from-violet-200/45 via-purple-100/40 to-transparent blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-24 -left-24 h-[380px] w-[380px] rounded-full bg-gradient-to-tr from-indigo-100/50 to-transparent blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Copy & Dual Portal CTAs */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-semibold tracking-wide text-violet-700">
                AI Recruitment Intelligence Platform
              </p>

              <h1
                className="mt-4 font-display font-extrabold tracking-tight text-slate-950 leading-[1.08]"
                style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
              >
                Discover Talent.{' '}
                <span className="bg-gradient-to-r from-indigo-950 via-violet-700 to-purple-600 bg-clip-text text-transparent">
                  Unlock Potential.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                TalentAI transforms PDF, DOCX, and TXT resumes into structured hiring intelligence.
                Our regex-driven NLP parser extracts verified contact records, maps 24 technical
                skills, and scores every resume across Impact, Brevity, Style, and Soft Skills.
              </p>

              {/* Two Separate Prominent Portal Buttons */}
              <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={handleCandidatePortal}
                  className="inline-flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-800 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-violet-700/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-700/30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>{currentUser?.role === 'candidate' ? 'Candidate Dashboard' : 'Candidate Login'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleHrPortal}
                  className="inline-flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0 rounded-xl border border-slate-900/15 bg-slate-950 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-950 hover:shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                >
                  <ShieldCheck className="h-4 w-4 text-violet-300" />
                  <span>{currentUser?.role === 'hr_admin' ? 'HR Admin Dashboard' : 'HR Admin Login'}</span>
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
                <span>PDF, DOCX &amp; TXT Extraction</span>
                <span aria-hidden="true">·</span>
                <span>24-Skill Technical Benchmark</span>
                <span aria-hidden="true">·</span>
                <span>Role-Isolated Candidate &amp; HR Portals</span>
              </div>
            </div>

            {/* Hero Illustration */}
            <div className="lg:col-span-6 flex items-stretch">
              <div className="relative w-full rounded-2xl border border-violet-200/70 bg-white/75 p-3 shadow-xl shadow-indigo-950/8 backdrop-blur-md">
                <VisualFrame
                  src="/src/assets/images/hero_ai_recruitment_1797486029565.jpg"
                  alt="AI analyzing resumes and matching candidate technical skills with open roles"
                  fallbackTitle="AI Resume & Talent Matching Engine"
                  fallbackSubtitle="Extracts candidate identity, 24 technical skills, and 4 performance dimensions."
                  className="h-full min-h-[300px] rounded-xl border border-slate-200/60"
                  imgClassName="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Animated Statistics Strip */}
          <div className="mt-14 grid grid-cols-2 gap-4 rounded-2xl border border-violet-100 bg-white/85 p-6 shadow-sm backdrop-blur-md lg:grid-cols-4 lg:gap-8">
            <div className="border-slate-100 lg:border-r lg:pr-6">
              <p className="font-mono text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
                {animatedSkills}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">Technical Skills Indexed</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Languages, Cloud, DevOps &amp; AI frameworks
              </p>
            </div>
            <div className="border-slate-100 lg:border-r lg:pr-6">
              <p className="font-mono text-3xl font-bold tracking-tight text-violet-700 tabular-nums">
                {animatedDimensions}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">Scoring Dimensions</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Impact, Brevity, Style &amp; Soft Skills
              </p>
            </div>
            <div className="border-slate-100 lg:border-r lg:pr-6">
              <p className="font-mono text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
                {animatedCandidates}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">Registered Candidates</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Live accounts active in SQLite store
              </p>
            </div>
            <div>
              <p className="font-mono text-3xl font-bold tracking-tight text-indigo-900 tabular-nums">
                {animatedResumes}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">Resumes Analyzed</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {stats.avgScore > 0
                  ? `Platform mean score ${stats.avgScore}/100`
                  : 'Ready for instant PDF/DOCX parsing'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works — Soft Lavender Section */}
      <section id="how-it-works" className="bg-violet-50/60 py-20 border-y border-violet-100">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-violet-700">Workflow Architecture</p>
            <h2
              className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              From raw resume document to structured hiring decision in three steps
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-violet-200/70 bg-white/90 p-7 shadow-sm transition-transform duration-200 hover:-translate-y-1">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                <UploadCloud className="h-5 w-5" />
              </div>
              <h3 className="mt-5 font-display text-lg font-bold text-slate-950">
                01. Secure Document Upload
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Candidates sign into their private portal and upload resumes in PDF, DOCX, or TXT
                format. Multi-format parsers extract clean full-text without storing raw clutter.
              </p>
            </div>

            <div className="rounded-2xl border border-violet-200/70 bg-white/90 p-7 shadow-sm transition-transform duration-200 hover:-translate-y-1">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-800">
                <FileSearch className="h-5 w-5" />
              </div>
              <h3 className="mt-5 font-display text-lg font-bold text-slate-950">
                02. Regex NLP &amp; Entity Extraction
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Deterministic pattern recognition extracts candidate name, email, phone number,
                and matches competencies against our 24 core engineering skills.
              </p>
            </div>

            <div className="rounded-2xl border border-violet-200/70 bg-white/90 p-7 shadow-sm transition-transform duration-200 hover:-translate-y-1">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
                <BarChart3 className="h-5 w-5" />
              </div>
              <h3 className="mt-5 font-display text-lg font-bold text-slate-950">
                03. Scored Analytics &amp; Coaching
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Candidates receive actionable improvement feedback and dimension charts, while HR
                administrators search, shortlist, and export ranked pipelines via CSV.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Key Features — Asymmetric Bento Grid */}
      <section id="features" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-violet-700">Platform Capabilities</p>
              <h2
                className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Built for precision screening and transparent candidate feedback
              </h2>
            </div>
            <p className="max-w-sm text-sm text-slate-600">
              Every score is computed directly from uploaded resume content—zero fabricated
              benchmarks.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Large Bento Card 1 */}
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-8 text-white lg:col-span-2">
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-violet-300">
                  <Layers className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs text-violet-200">24 BENCHMARK SKILLS</span>
              </div>
              <h3 className="mt-6 font-display text-2xl font-bold tracking-tight">
                Deep Technical Skill &amp; Competency Mapping
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
                Automatically detects proficiency signals across Languages, Frontend, Backend, Cloud
                &amp; DevOps, and AI/ML—revealing exact skill coverage and high-value gaps to close.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  'Python',
                  'TypeScript',
                  'React',
                  'Node.js',
                  'AWS',
                  'Docker',
                  'Kubernetes',
                  'Machine Learning',
                ].map((skill) => (
                  <div
                    key={skill}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-violet-100"
                  >
                    {skill}
                  </div>
                ))}
              </div>
            </div>

            {/* Bento Card 2 */}
            <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-violet-700 shadow-xs">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="mt-6 font-display text-xl font-bold text-slate-950">
                4-Dimension Scoring Engine
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Evaluates Impact metrics, Brevity density, ATS Style structure, and Soft Skills
                leadership signals on a calibrated 0–100 scale.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-violet-700 shrink-0" />
                  <span>Quantified results &amp; action verbs</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-violet-700 shrink-0" />
                  <span>Word count &amp; readability audit</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-violet-700 shrink-0" />
                  <span>Actionable coaching checklist</span>
                </li>
              </ul>
            </div>

            {/* Bento Card 3 */}
            <div className="rounded-2xl border border-slate-200 bg-white p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-800">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-6 font-display text-xl font-bold text-slate-950">
                Role-Isolated Security
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                Dedicated Candidate and HR Admin authentication portals enforce strict server-side
                access boundaries. Candidates inspect only their own resume history.
              </p>
            </div>

            {/* Bento Card 4 */}
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-violet-50 via-white to-indigo-50/70 p-8 lg:col-span-2">
              <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                <div className="max-w-lg">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
                    <Users className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-slate-950">
                    Executive HR Pipeline &amp; One-Click CSV Export
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Filter candidates by minimum talent score, specific technical skill, or hiring
                    stage. Inspect full candidate scorecards and export structured recruitment
                    datasets to CSV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleHrPortal}
                  className="whitespace-nowrap shrink-0 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-950 cursor-pointer"
                >
                  Open HR Portal
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why TalentAI Section with Editorial Recruitment Photograph */}
      <section id="why-talentai" className="bg-slate-50 py-20 border-t border-slate-200/80">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 flex items-stretch">
              <VisualFrame
                src="/src/assets/images/recruitment_team_photo_1797486030979.jpg"
                alt="Modern technology hiring team collaborating on candidate reviews in a sunlit office"
                fallbackTitle="Collaborative Hiring Decisions"
                fallbackSubtitle="Uniting objective NLP resume scoring with human engineering judgment."
                className="w-full min-h-[320px] rounded-2xl border border-slate-200 shadow-md"
                imgClassName="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-semibold text-violet-700">Why TalentAI</p>
              <h2
                className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Consistent evaluation criteria for both applicants and hiring teams
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600">
                Traditional recruiting workflows keep candidates guessing while drowning HR teams in
                unstructured PDFs. TalentAI gives applicants transparent coaching before they apply
                and equips recruiters with searchable, objective candidate intelligence.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="font-display text-base font-bold text-slate-950">For Candidates</p>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Upload versions over time, track score progression, and fix formatting or
                    impact gaps immediately.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="font-display text-base font-bold text-slate-950">For HR Teams</p>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Centralize candidate profiles, track skill coverage trends, and update
                    shortlist statuses in real time.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-300 py-14">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col justify-between gap-10 border-b border-slate-800 pb-10 md:flex-row md:items-start">
            <div className="max-w-sm">
              <TalentAILogo variant="dark" size="md" />
              <p className="mt-4 text-sm leading-relaxed text-slate-400">
                AI-powered resume intelligence and candidate evaluation platform built for modern
                technical recruiting teams.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 text-sm">
              <div>
                <p className="font-semibold text-white">Platform</p>
                <ul className="mt-3 space-y-2 text-slate-400">
                  <li>
                    <a href="#how-it-works" className="hover:text-white transition-colors">
                      How It Works
                    </a>
                  </li>
                  <li>
                    <a href="#features" className="hover:text-white transition-colors">
                      Key Features
                    </a>
                  </li>
                  <li>
                    <a href="#why-talentai" className="hover:text-white transition-colors">
                      Why TalentAI
                    </a>
                  </li>
                </ul>
              </div>
              <div>
                <p className="font-semibold text-white">Portals</p>
                <ul className="mt-3 space-y-2 text-slate-400">
                  <li>
                    <button
                      type="button"
                      onClick={handleCandidatePortal}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Candidate Login
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={handleHrPortal}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      HR Admin Login
                    </button>
                  </li>
                </ul>
              </div>
              <div>
                <p className="font-semibold text-white">Formats</p>
                <ul className="mt-3 space-y-2 text-slate-400">
                  <li>PDF Parsing</li>
                  <li>DOCX Extraction</li>
                  <li>TXT Analysis</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-4 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} TalentAI Recruitment Intelligence. All rights reserved.</p>
            <p>Regex NLP &amp; Role-Isolated Resume Analytics</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
