import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  GraduationCap,
  Home,
  LogOut,
  Mail,
  Menu,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react';
import { TalentAILogo } from '../components/TalentAILogo.tsx';
import {
  AiResumeScoreCard,
  DimensionRadarChart,
} from '../components/ScoreCharts.tsx';
import { NotificationCenter } from '../components/NotificationCenter.tsx';
import { ActivityTimeline } from '../components/ActivityTimeline.tsx';
import { SessionsModal } from '../components/SessionsModal.tsx';
import { HrJobMatchingPanel } from '../components/HrJobMatchingPanel.tsx';
import { HrResumeCompareView } from '../components/HrResumeCompareView.tsx';
import { HrInterviewCalendar } from '../components/HrInterviewCalendar.tsx';
import { ToastNotice } from '../components/ToastNotice.tsx';
import { apiRequest, ApiError } from '../api/client.ts';
import {
  ALL_24_TECHNICAL_SKILLS,
  PIPELINE_STAGES,
  type ActivityLogItem,
  type AppRoute,
  type AuthUser,
  type CandidateProfile,
  type HrAnalytics,
  type HrApplication,
  type InterviewItem,
  type JobRole,
  type ResumeAnalysis,
} from '../types.ts';

interface HrDashboardProps {
  user: AuthUser;
  token: string;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

type HrTab =
  | 'analytics'
  | 'matching'
  | 'pipeline'
  | 'candidates'
  | 'compare'
  | 'interviews'
  | 'jobs';

export const HrDashboard: React.FC<HrDashboardProps> = ({
  user,
  token,
  onNavigate,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<HrTab>('analytics');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [analytics, setAnalytics] = useState<HrAnalytics | null>(null);
  const [resumes, setResumes] = useState<ResumeAnalysis[]>([]);
  const [allResumes, setAllResumes] = useState<ResumeAnalysis[]>([]);
  const [applications, setApplications] = useState<HrApplication[]>([]);
  const [jobs, setJobs] = useState<JobRole[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notifRefresh, setNotifRefresh] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Advanced Search, Sorting & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [fileTypeFilter, setFileTypeFilter] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState('score_desc');

  // Compare, Interview Prefill & Security Modal
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [interviewPrefill, setInterviewPrefill] = useState<{
    userId: number;
    resumeId: number;
    jobRoleId: number | null;
  } | null>(null);
  const [showSessionsModal, setShowSessionsModal] = useState(false);

  // Detail Drawer State
  const [selectedResume, setSelectedResume] = useState<ResumeAnalysis | null>(null);
  const [drawerProfile, setDrawerProfile] = useState<CandidateProfile | null>(null);
  const [drawerTimeline, setDrawerTimeline] = useState<ActivityLogItem[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // New Job Role Form
  const [showJobForm, setShowJobForm] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [jobSkills, setJobSkills] = useState<string[]>(['Python', 'SQL', 'React']);
  const [creatingJob, setCreatingJob] = useState(false);

  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (skillFilter !== 'All') params.set('skill', skillFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (fileTypeFilter !== 'all') params.set('fileType', fileTypeFilter);
      if (minScore > 0) params.set('minScore', String(minScore));
      params.set('sortBy', sortBy);

      const [analyticsRes, resumesRes, allResumesRes, appsRes, jobsRes, interviewsRes] =
        await Promise.all([
          apiRequest<HrAnalytics>('/api/hr/analytics', {}, token),
          apiRequest<{ resumes: ResumeAnalysis[] }>(`/api/hr/resumes?${params.toString()}`, {}, token),
          apiRequest<{ resumes: ResumeAnalysis[] }>('/api/hr/resumes?sortBy=score_desc', {}, token),
          apiRequest<{ applications: HrApplication[] }>('/api/hr/applications', {}, token),
          apiRequest<{ jobs: JobRole[] }>('/api/jobs', {}, token),
          apiRequest<{ interviews: InterviewItem[]; emailConfigured: boolean }>(
            '/api/hr/interviews',
            {},
            token
          ),
        ]);

      setAnalytics(analyticsRes);
      setResumes(resumesRes.resumes);
      setAllResumes(allResumesRes.resumes);
      setApplications(appsRes.applications);
      setJobs(jobsRes.jobs);
      setInterviews(interviewsRes.interviews);
      setEmailConfigured(interviewsRes.emailConfigured);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      showToast('error', err instanceof ApiError ? err.message : 'Unable to load HR analytics.');
    } finally {
      setLoading(false);
    }
  }, [token, searchQuery, skillFilter, statusFilter, fileTypeFilter, minScore, sortBy, showToast, onLogout]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCandidateProfileDrawer = async (resume: ResumeAnalysis) => {
    setSelectedResume(resume);
    setDrawerProfile(null);
    setDrawerTimeline([]);
    setDrawerLoading(true);
    try {
      const data = await apiRequest<{
        profile: CandidateProfile;
        timeline: ActivityLogItem[];
      }>(`/api/hr/candidates/${resume.userId}/profile`, {}, token);
      setDrawerProfile(data.profile);
      setDrawerTimeline(data.timeline);
    } catch {
      // Non-blocking; resume scorecard still shows
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleResumeStatusChange = async (resumeId: number, nextStatus: string) => {
    try {
      const res = await apiRequest<{ updated: boolean; status: string; emailSent?: boolean }>(
        `/api/hr/resumes/${resumeId}/status`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) },
        token
      );
      if (selectedResume?.id === resumeId) {
        setSelectedResume((prev) => (prev ? { ...prev, candidateStatus: nextStatus } : null));
      }
      await loadData();
      setNotifRefresh((n) => n + 1);
      showToast(
        'success',
        `Candidate status moved to ${nextStatus}${res.emailSent ? ' (Email sent)' : ''}.`
      );
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to update status.');
    }
  };

  const handleApplicationStatusChange = async (applicationId: number, nextStatus: string) => {
    try {
      const res = await apiRequest<{ updated: boolean; status: string; emailSent?: boolean }>(
        `/api/hr/applications/${applicationId}/status`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) },
        token
      );
      await loadData();
      setNotifRefresh((n) => n + 1);
      showToast(
        'success',
        `Application moved to ${nextStatus}${res.emailSent ? ' (Email sent)' : ''}.`
      );
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to update application.');
    }
  };

  const toggleCompareId = (resumeId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(resumeId)) {
        return prev.filter((id) => id !== resumeId);
      }
      if (prev.length >= 3) {
        showToast('error', 'Select up to 3 resumes for side-by-side comparison.');
        return prev;
      }
      return [...prev, resumeId];
    });
  };

  const handleDownloadBlob = async (urlPath: string, filename: string, kind: 'csv' | 'pdf') => {
    if (kind === 'csv') setExportingCsv(true);
    else setExportingPdf(true);

    try {
      const response = await fetch(urlPath, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Export failed.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `${filename} downloaded.`);
    } catch {
      showToast('error', `Failed to generate ${kind.toUpperCase()} export.`);
    } finally {
      if (kind === 'csv') setExportingCsv(false);
      else setExportingPdf(false);
    }
  };

  const handleCreateJobRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingJob(true);
    try {
      await apiRequest(
        '/api/jobs',
        {
          method: 'POST',
          body: JSON.stringify({
            title: jobTitle,
            department: jobDept,
            location: jobLocation,
            description: jobDesc,
            requiredSkills: jobSkills,
          }),
        },
        token
      );
      setJobTitle('');
      setJobDept('');
      setJobLocation('');
      setJobDesc('');
      setShowJobForm(false);
      await loadData();
      showToast('success', 'New open job requisition created.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to create role.');
    } finally {
      setCreatingJob(false);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSkillFilter('All');
    setStatusFilter('All');
    setFileTypeFilter('all');
    setMinScore(0);
    setSortBy('score_desc');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    skillFilter !== 'All' ||
    statusFilter !== 'All' ||
    fileTypeFilter !== 'all' ||
    minScore > 0;

  const maxBucketCount = Math.max(
    1,
    ...(analytics?.scoreDistribution.map((b) => b.count) ?? [1])
  );
  const maxSkillCount = Math.max(1, ...(analytics?.topSkills.map((s) => s.count) ?? [1]));

  const navItems: { id: HrTab; label: string; icon: React.ReactNode }[] = [
    { id: 'analytics', label: 'Executive Overview', icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
    { id: 'matching', label: 'Job Matching', icon: <Target className="h-4 w-4 shrink-0" /> },
    { id: 'pipeline', label: 'Recruitment Pipeline', icon: <GitBranch className="h-4 w-4 shrink-0" /> },
    { id: 'candidates', label: 'Candidate Directory', icon: <Users className="h-4 w-4 shrink-0" /> },
    { id: 'compare', label: 'Compare Resumes', icon: <Columns3 className="h-4 w-4 shrink-0" /> },
    { id: 'interviews', label: 'Interviews & Calendar', icon: <Calendar className="h-4 w-4 shrink-0" /> },
    { id: 'jobs', label: 'Open Roles', icon: <Briefcase className="h-4 w-4 shrink-0" /> },
  ];

  const renderSidebarNav = (mobile = false) => (
    <div className="flex h-full flex-col justify-between bg-slate-950 text-slate-200 p-4">
      <div>
        <div className="flex items-center justify-between gap-2 px-1 py-1">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="cursor-pointer overflow-hidden"
          >
            <TalentAILogo
              variant="dark"
              size="md"
              showText={mobile || !sidebarCollapsed}
            />
          </button>
          {mobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {(mobile || !sidebarCollapsed) && (
          <p className="mt-6 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            HR Administration
          </p>
        )}

        <nav className="mt-3 space-y-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  sidebarCollapsed && !mobile ? 'justify-center' : ''
                } ${
                  active
                    ? 'bg-gradient-to-r from-violet-700 to-indigo-700 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icon}
                {(mobile || !sidebarCollapsed) && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          <button
            type="button"
            title="Public Home"
            onClick={() => onNavigate('home')}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer ${
              sidebarCollapsed && !mobile ? 'justify-center' : ''
            }`}
          >
            <Home className="h-4 w-4 shrink-0" />
            {(mobile || !sidebarCollapsed) && <span className="truncate">Public Home</span>}
          </button>
        </nav>
      </div>

      <div className="border-t border-slate-800 pt-4">
        {(mobile || !sidebarCollapsed) && (
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
        )}
        <button
          type="button"
          title="Sign Out"
          onClick={onLogout}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {(mobile || !sidebarCollapsed) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block sticky top-0 h-screen shrink-0 border-r border-slate-800 transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full shadow-2xl">
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4 px-5 sm:px-8 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 truncate">
                  HR Admin Workspace / {navItems.find((n) => n.id === activeTab)?.label}
                </p>
                <h1 className="font-display text-lg font-bold text-slate-950 truncate">
                  Talent Pipeline Intelligence
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  handleDownloadBlob('/api/hr/report.pdf', 'talentai-recruitment-report.pdf', 'pdf')
                }
                disabled={exportingPdf}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {exportingPdf ? 'Generating PDF...' : 'PDF Report'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleDownloadBlob('/api/hr/export.csv', 'talentai-candidates-export.csv', 'csv')
                }
                disabled={exportingCsv || resumes.length === 0}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl bg-gradient-to-r from-slate-900 to-violet-800 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {exportingCsv ? 'Exporting...' : 'Export CSV'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowSessionsModal(true)}
                aria-label="HR security and active sessions"
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-violet-700" />
                <span className="hidden md:inline">Security</span>
              </button>

              <NotificationCenter token={token} refreshTrigger={notifRefresh} />
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* KPI Strip (100% SQLite Live Counts) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Candidates</p>
              <p className="mt-2 font-mono text-3xl font-bold text-slate-950 tabular-nums">
                {analytics?.totalCandidates ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">Verified candidate accounts</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Resumes</p>
              <p className="mt-2 font-mono text-3xl font-bold text-violet-700 tabular-nums">
                {analytics?.totalResumes ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">Analyzed in SQLite</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Average Talent Score</p>
              <p className="mt-2 font-mono text-3xl font-bold text-indigo-900 tabular-nums">
                {analytics?.averageTalentScore ?? 0}
                <span className="text-base font-normal text-slate-400">/100</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">Cohort mean score</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Shortlisted, Interview &amp; Hired</p>
              <p className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                {(analytics?.statusCounts?.Shortlisted ?? 0) +
                  (analytics?.statusCounts?.Interview ?? 0) +
                  (analytics?.statusCounts?.Hired ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Advancing pipeline stages</p>
            </div>
          </div>

          {/* TAB 1: EXECUTIVE OVERVIEW + TOP 5 LEADERBOARD + CHARTS */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              {/* Top 5 Candidate Leaderboard */}
              <div className="rounded-2xl border border-violet-200/80 bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-6 text-white">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-violet-300">
                      <Award className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold">
                        Top 5 Candidate Leaderboard
                      </h2>
                      <p className="text-xs text-slate-300">
                        Ranked strictly by actual job matching &amp; AI resume scores from SQLite
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-violet-200">
                    Top {analytics?.leaderboard?.length ?? 0} of {analytics?.totalCandidates ?? 0}
                  </span>
                </div>

                {loading ? (
                  <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-28 rounded-xl bg-white/5 animate-pulse" />
                    ))}
                  </div>
                ) : (analytics?.leaderboard?.length ?? 0) === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-300">
                    No analyzed candidate resumes in the database yet. Candidates will appear here as
                    soon as resumes are uploaded.
                  </div>
                ) : (
                  <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
                    {analytics!.leaderboard.map((entry) => {
                      const matchingResume = resumes.find((r) => r.id === entry.resumeId);
                      return (
                        <button
                          key={entry.userId}
                          type="button"
                          onClick={() => matchingResume && openCandidateProfileDrawer(matchingResume)}
                          className="flex flex-col justify-between rounded-xl border border-white/15 bg-white/10 p-4 text-left backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/15 cursor-pointer"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-bold text-violet-200">
                                #{entry.rank}
                              </span>
                              <span className="font-mono text-lg font-bold text-white tabular-nums">
                                {entry.score}
                                <span className="text-xs font-normal text-slate-300">%</span>
                              </span>
                            </div>
                            <p className="mt-2 truncate font-display text-sm font-bold text-white">
                              {entry.candidateName}
                            </p>
                            <p className="truncate text-[11px] text-slate-300">{entry.matchedRole}</p>
                          </div>

                          <div className="mt-3 border-t border-white/10 pt-2.5 flex items-center justify-between text-[11px] text-violet-200">
                            <span>{entry.skillsCount}/24 skills</span>
                            <span>{entry.status}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3 Analytics Charts */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Score Distribution
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Resume talent score tiers (0–100)
                  </p>

                  <div className="mt-6 flex h-48 items-end justify-between gap-4 border-b border-slate-100 pb-3">
                    {(analytics?.scoreDistribution ?? []).map((bucket) => {
                      const heightPct = Math.round((bucket.count / maxBucketCount) * 100);
                      return (
                        <div key={bucket.label} className="flex flex-1 flex-col items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                            {bucket.count}
                          </span>
                          <div className="flex h-32 w-full items-end justify-center">
                            <div
                              className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-indigo-900 to-violet-600 transition-all duration-500"
                              style={{ height: `${Math.max(bucket.count > 0 ? 14 : 4, heightPct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">{bucket.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Top Technical Skills
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Most detected competencies across uploaded resumes
                  </p>

                  <div className="mt-5 space-y-3">
                    {(analytics?.topSkills ?? []).slice(0, 6).map((item) => (
                      <div key={item.skill}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{item.skill}</span>
                          <span className="font-mono font-semibold text-slate-600 tabular-nums">
                            {item.count}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-violet-700 transition-all duration-500"
                            style={{
                              width: `${
                                item.count > 0
                                  ? Math.max(8, Math.round((item.count / maxSkillCount) * 100))
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
                  <h3 className="font-display text-base font-bold text-slate-950">
                    Cohort Dimension Averages
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Mean Impact, Brevity, Style &amp; Soft Skills
                  </p>
                  <div className="mt-2">
                    <DimensionRadarChart
                      impact={Math.round(analytics?.averageDimensions.impact ?? 0)}
                      brevity={Math.round(analytics?.averageDimensions.brevity ?? 0)}
                      style={Math.round(analytics?.averageDimensions.style ?? 0)}
                      softSkills={Math.round(analytics?.averageDimensions.softSkills ?? 0)}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INTERACTIVE HR RECRUITMENT PIPELINE */}
          {activeTab === 'pipeline' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950">
                      Interactive Recruitment Pipeline
                    </h2>
                    <p className="text-xs text-slate-500">
                      Track and move candidates across hiring stages; status updates notify
                      candidates immediately
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {resumes.length} resumes · {applications.length} job applications
                  </span>
                </div>

                {/* 5-Stage Visual Kanban Columns */}
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
                  {PIPELINE_STAGES.map((stage) => {
                    const stageResumes = resumes.filter((r) => r.candidateStatus === stage);
                    return (
                      <div
                        key={stage}
                        className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                          <h3 className="font-display text-sm font-bold text-slate-900">{stage}</h3>
                          <span className="font-mono text-xs font-semibold text-violet-700 tabular-nums">
                            {stageResumes.length}
                          </span>
                        </div>

                        <div className="mt-3 space-y-2.5 flex-1">
                          {stageResumes.length === 0 ? (
                            <p className="py-6 text-center text-[11px] text-slate-400">
                              No candidates in {stage}
                            </p>
                          ) : (
                            stageResumes.map((r) => (
                              <div
                                key={r.id}
                                className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openCandidateProfileDrawer(r)}
                                    className="text-left min-w-0 flex-1 cursor-pointer"
                                  >
                                    <p className="truncate text-xs font-bold text-slate-950 hover:text-violet-700">
                                      {r.extractedName}
                                    </p>
                                    <p className="truncate text-[11px] text-slate-500">
                                      {r.fileName}
                                    </p>
                                  </button>
                                  <span className="font-mono text-xs font-bold text-violet-700 tabular-nums shrink-0">
                                    {r.overallScore}
                                  </span>
                                </div>

                                <div className="mt-2.5 pt-2 border-t border-slate-100">
                                  <select
                                    value={r.candidateStatus}
                                    onChange={(e) =>
                                      handleResumeStatusChange(r.id, e.target.value)
                                    }
                                    aria-label={`Move ${r.extractedName} stage`}
                                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 outline-none focus:border-violet-600"
                                  >
                                    {PIPELINE_STAGES.map((opt) => (
                                      <option key={opt} value={opt}>
                                        Move to: {opt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Job Applications Table */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="font-display text-base font-bold text-slate-950">
                  Role Applications Tracking
                </h3>
                {applications.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No job role applications submitted yet. Candidates can apply to Open Roles from
                    their dashboard.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-4">Candidate</th>
                          <th className="py-2.5 px-4">Applied Role</th>
                          <th className="py-2.5 px-4 text-right">Match Score</th>
                          <th className="py-2.5 pl-4">Application Stage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {applications.map((app) => (
                          <tr key={app.id} className="hover:bg-slate-50">
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-slate-900">{app.candidateName}</p>
                              <p className="text-xs text-slate-500">{app.candidateEmail}</p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-800">{app.jobTitle}</p>
                              <p className="text-xs text-slate-500">{app.department}</p>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-violet-700 tabular-nums">
                              {app.matchScore}%
                            </td>
                            <td className="py-3 pl-4">
                              <select
                                value={app.status}
                                onChange={(e) =>
                                  handleApplicationStatusChange(app.id, e.target.value)
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 outline-none focus:border-violet-600"
                              >
                                {PIPELINE_STAGES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ADVANCED SEARCH, SORTING, FILTERING & DIRECTORY */}
          {activeTab === 'candidates' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950">
                      Candidate Resume Directory
                    </h2>
                    <p className="text-xs text-slate-500">
                      Advanced search, multi-attribute filtering, sorting, and profile inspection
                    </p>
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Filters</span>
                    </button>
                  )}
                </div>

                {/* Search + Filter Controls */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="relative lg:col-span-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, email, skill, file..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-violet-600 focus:bg-white"
                    />
                  </div>

                  <select
                    value={skillFilter}
                    onChange={(e) => setSkillFilter(e.target.value)}
                    aria-label="Filter by skill"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-violet-600"
                  >
                    <option value="All">All 24 Skills</option>
                    {ALL_24_TECHNICAL_SKILLS.map((skill) => (
                      <option key={skill} value={skill}>
                        {skill}
                      </option>
                    ))}
                  </select>

                  <select
                    value={fileTypeFilter}
                    onChange={(e) => setFileTypeFilter(e.target.value)}
                    aria-label="Filter by file format"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-violet-600"
                  >
                    <option value="all">All Formats</option>
                    <option value="pdf">PDF Only</option>
                    <option value="docx">DOCX Only</option>
                    <option value="txt">TXT Only</option>
                  </select>

                  <select
                    value={minScore}
                    onChange={(e) => setMinScore(Number(e.target.value))}
                    aria-label="Filter by minimum score"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-violet-600"
                  >
                    <option value={0}>Any Score</option>
                    <option value={50}>Score 50+</option>
                    <option value={65}>Score 65+</option>
                    <option value={80}>Score 80+</option>
                  </select>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort candidates"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-violet-600"
                  >
                    <option value="score_desc">Sort: Highest Score</option>
                    <option value="score_asc">Sort: Lowest Score</option>
                    <option value="newest">Sort: Newest First</option>
                    <option value="oldest">Sort: Oldest First</option>
                    <option value="skills_desc">Sort: Most Skills</option>
                    <option value="name_asc">Sort: Name (A–Z)</option>
                  </select>
                </div>

                {/* Stage Filter Tabs */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {['All', ...PIPELINE_STAGES].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        statusFilter === st
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="space-y-3 py-6">
                  <div className="h-12 w-full rounded-lg bg-slate-100 animate-pulse" />
                  <div className="h-12 w-full rounded-lg bg-slate-100 animate-pulse" />
                  <div className="h-12 w-full rounded-lg bg-slate-100 animate-pulse" />
                </div>
              ) : resumes.length === 0 ? (
                <div className="py-12 text-center">
                  <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 font-display text-base font-semibold text-slate-900">
                    No candidate resumes match your filters
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Adjust your search criteria or wait for candidates to upload new resumes.
                  </p>
                </div>
              ) : (
                <>
                  {compareIds.length >= 2 && (
                    <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5">
                      <p className="text-xs font-semibold text-violet-900">
                        {compareIds.length} resumes selected for side-by-side comparison
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('compare')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800 cursor-pointer"
                      >
                        <Columns3 className="h-3.5 w-3.5" />
                        <span>Compare Now</span>
                      </button>
                    </div>
                  )}

                  <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-3 pr-3 w-10">Cmp</th>
                        <th className="py-3 pr-4">Candidate</th>
                        <th className="py-3 px-4">Resume</th>
                        <th className="py-3 px-4">Matched Skills</th>
                        <th className="py-3 px-4 text-right">Score</th>
                        <th className="py-3 px-4">Stage</th>
                        <th className="py-3 pl-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resumes.map((item) => (
                        <tr key={item.id} className="hover:bg-violet-50/40 transition-colors">
                          <td className="py-3 pr-3">
                            <input
                              type="checkbox"
                              checked={compareIds.includes(item.id)}
                              onChange={() => toggleCompareId(item.id)}
                              aria-label={`Select ${item.extractedName} for comparison`}
                              className="h-4 w-4 rounded border-slate-300 accent-violet-700 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-slate-900">{item.extractedName}</p>
                            <p className="text-xs text-slate-500">{item.accountEmail}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="max-w-[180px] truncate text-xs font-medium text-slate-800">
                              {item.fileName}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {item.fileType.toUpperCase()} · {item.wordCount} words
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="max-w-[220px] truncate text-xs text-slate-700">
                              {item.technicalSkills.length > 0
                                ? `${item.technicalSkills.slice(0, 3).join(' · ')} (${item.technicalSkills.length}/24)`
                                : '0/24 matched'}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-violet-800 tabular-nums">
                            {item.overallScore}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={item.candidateStatus}
                              onChange={(e) => handleResumeStatusChange(item.id, e.target.value)}
                              aria-label={`Stage for ${item.extractedName}`}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 outline-none focus:border-violet-600"
                            >
                              {PIPELINE_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 pl-4 text-right">
                            <button
                              type="button"
                              onClick={() => openCandidateProfileDrawer(item)}
                              className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Full Profile
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>
          )}

          {/* TAB: JOB-WISE CANDIDATE MATCHING */}
          {activeTab === 'matching' && (
            <HrJobMatchingPanel
              token={token}
              jobs={jobs}
              onOpenCandidateByResumeId={(resumeId) => {
                const found = allResumes.find((r) => r.id === resumeId);
                if (found) openCandidateProfileDrawer(found);
              }}
              onQuickShortlist={(resumeId) => handleResumeStatusChange(resumeId, 'Shortlisted')}
              onScheduleForCandidate={(candUserId, resumeId, jobRoleId) => {
                setInterviewPrefill({ userId: candUserId, resumeId, jobRoleId });
                setActiveTab('interviews');
              }}
              onNotify={showToast}
            />
          )}

          {/* TAB: SIDE-BY-SIDE RESUME COMPARISON */}
          {activeTab === 'compare' && (
            <HrResumeCompareView
              token={token}
              allResumes={allResumes}
              selectedIds={compareIds}
              onChangeSelectedIds={setCompareIds}
              onNotify={showToast}
            />
          )}

          {/* TAB: INTERVIEWS & CALENDAR */}
          {activeTab === 'interviews' && (
            <HrInterviewCalendar
              token={token}
              interviews={interviews}
              resumes={allResumes}
              jobs={jobs}
              emailConfigured={emailConfigured}
              prefillCandidate={interviewPrefill}
              onClearPrefill={() => setInterviewPrefill(null)}
              onRefresh={loadData}
              onNotify={showToast}
            />
          )}

          {/* TAB 4: OPEN ROLES MANAGEMENT */}
          {activeTab === 'jobs' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950">
                      Open Job Requisitions
                    </h2>
                    <p className="text-xs text-slate-500">
                      Manage active roles that candidates can match against and apply to
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowJobForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{showJobForm ? 'Cancel' : 'Post Open Role'}</span>
                  </button>
                </div>

                {showJobForm && (
                  <form
                    onSubmit={handleCreateJobRole}
                    className="mt-6 rounded-2xl border border-violet-200 bg-violet-50/40 p-5 space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={jobTitle}
                        onChange={(e) => setJobTitle(e.target.value)}
                        placeholder="Role Title (e.g. Senior React Engineer)"
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                      />
                      <input
                        type="text"
                        required
                        value={jobDept}
                        onChange={(e) => setJobDept(e.target.value)}
                        placeholder="Department"
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                      />
                      <input
                        type="text"
                        required
                        value={jobLocation}
                        onChange={(e) => setJobLocation(e.target.value)}
                        placeholder="Location (e.g. Remote)"
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={jobDesc}
                      onChange={(e) => setJobDesc(e.target.value)}
                      placeholder="Brief role summary..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                    />
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">
                        Required Technical Skills ({jobSkills.length} selected)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_24_TECHNICAL_SKILLS.map((skill) => {
                          const selected = jobSkills.includes(skill);
                          return (
                            <button
                              key={skill}
                              type="button"
                              onClick={() =>
                                setJobSkills((prev) =>
                                  prev.includes(skill)
                                    ? prev.filter((s) => s !== skill)
                                    : [...prev, skill]
                                )
                              }
                              className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                                selected
                                  ? 'border-violet-600 bg-violet-700 text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {skill}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingJob}
                      className="rounded-xl bg-slate-950 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      {creatingJob ? 'Publishing...' : 'Publish Job Role'}
                    </button>
                  </form>
                )}

                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-violet-700">
                            {job.department} · {job.location}
                          </p>
                          <h3 className="mt-1 font-display text-base font-bold text-slate-950">
                            {job.title}
                          </h3>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                          {job.applicationCount} applicants
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">{job.description}</p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {job.requiredSkills.map((sk) => (
                          <span
                            key={sk}
                            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Candidate Full Profile Drawer */}
      {selectedResume && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-white p-7 shadow-2xl space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <p className="text-xs font-semibold text-violet-700">
                  Candidate Profile &amp; AI Resume Details · {selectedResume.fileName}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
                  {selectedResume.extractedName}
                </h2>
                {drawerProfile?.headline && (
                  <p className="text-sm font-medium text-slate-700 mt-0.5">
                    {drawerProfile.headline}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {selectedResume.extractedEmail}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selectedResume.extractedPhone}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setInterviewPrefill({
                      userId: selectedResume.userId,
                      resumeId: selectedResume.id,
                      jobRoleId: null,
                    });
                    setSelectedResume(null);
                    setActiveTab('interviews');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-3 py-2 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Schedule</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadBlob(
                      `/api/resumes/${selectedResume.id}/report.pdf`,
                      `talentai-scorecard-${selectedResume.id}.pdf`,
                      'pdf'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedResume(null)}
                  aria-label="Close candidate profile"
                  className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <AiResumeScoreCard
              overallScore={selectedResume.overallScore}
              impactScore={selectedResume.impactScore}
              brevityScore={selectedResume.brevityScore}
              styleScore={selectedResume.styleScore}
              softSkillsScore={selectedResume.softSkillsScore}
              skillsMatchedCount={selectedResume.technicalSkills.length}
              wordCount={selectedResume.wordCount}
            />

            {/* Education & Experience from Candidate Profile */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <GraduationCap className="h-4 w-4 text-violet-700" />
                  <span>Education</span>
                </div>
                {drawerLoading ? (
                  <div className="mt-3 h-12 rounded-lg bg-slate-200/70 animate-pulse" />
                ) : (drawerProfile?.education?.length ?? 0) > 0 ? (
                  <ul className="mt-3 space-y-2.5 text-xs">
                    {drawerProfile!.education.map((ed, i) => (
                      <li key={i} className="border-b border-slate-200/60 pb-2 last:border-0">
                        <p className="font-semibold text-slate-900">{ed.degree}</p>
                        <p className="text-slate-500">
                          {ed.institution} {ed.year ? `· ${ed.year}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No education entries recorded.</p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Briefcase className="h-4 w-4 text-violet-700" />
                  <span>Experience</span>
                </div>
                {drawerLoading ? (
                  <div className="mt-3 h-12 rounded-lg bg-slate-200/70 animate-pulse" />
                ) : (drawerProfile?.experience?.length ?? 0) > 0 ? (
                  <ul className="mt-3 space-y-2.5 text-xs">
                    {drawerProfile!.experience.map((ex, i) => (
                      <li key={i} className="border-b border-slate-200/60 pb-2 last:border-0">
                        <p className="font-semibold text-slate-900">{ex.role}</p>
                        <p className="text-slate-500">
                          {ex.organization} {ex.duration ? `· ${ex.duration}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No experience entries recorded.</p>
                )}
              </div>
            </div>

            {/* Matched Skills & Domain Missing Skills */}
            <div>
              <h3 className="font-display text-sm font-bold text-slate-950">
                Matched Technical Skills ({selectedResume.technicalSkills.length}/24)
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {selectedResume.technicalSkills.length > 0 ? (
                  selectedResume.technicalSkills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-900"
                    >
                      {skill}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">None of the 24 benchmark skills detected.</p>
                )}
              </div>

              {selectedResume.skillGap && selectedResume.skillGap.length > 0 && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Sparkles className="h-3.5 w-3.5 text-violet-700" />
                    <span>Domain Skill Gaps ({selectedResume.missingSkills.length} missing)</span>
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {selectedResume.skillGap.map((cat) => (
                      <div key={cat.category} className="rounded-lg border border-slate-200 bg-white p-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-800">{cat.category}</span>
                          <span className="font-mono font-bold text-violet-700 tabular-nums">
                            {cat.coveragePct}%
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 truncate">
                          {cat.missingSkills.length > 0
                            ? `Missing: ${cat.missingSkills.join(', ')}`
                            : 'Complete coverage'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Candidate Activity Timeline */}
            <div className="border-t border-slate-100 pt-5">
              <h3 className="font-display text-sm font-bold text-slate-950 mb-4">
                Candidate Activity Timeline
              </h3>
              <ActivityTimeline
                items={drawerTimeline}
                loading={drawerLoading}
                emptyMessage="No activity events logged for this candidate yet."
              />
            </div>
          </div>
        </div>
      )}

      {showSessionsModal && (
        <SessionsModal
          token={token}
          isHr={true}
          onClose={() => setShowSessionsModal(false)}
          onSelfRevoked={onLogout}
          onNotify={showToast}
        />
      )}

      {toast && (
        <ToastNotice
          type={toast.type}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
};
