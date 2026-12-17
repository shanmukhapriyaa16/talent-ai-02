import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Briefcase,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  Video,
  X,
} from 'lucide-react';
import { TalentAILogo } from '../components/TalentAILogo.tsx';
import { AiResumeScoreCard } from '../components/ScoreCharts.tsx';
import { NotificationCenter } from '../components/NotificationCenter.tsx';
import { ActivityTimeline } from '../components/ActivityTimeline.tsx';
import { SessionsModal } from '../components/SessionsModal.tsx';
import { ToastNotice } from '../components/ToastNotice.tsx';
import { apiRequest, ApiError } from '../api/client.ts';
import {
  ALL_24_TECHNICAL_SKILLS,
  PIPELINE_STAGES,
  type ActivityLogItem,
  type AppRoute,
  type AuthUser,
  type CandidateApplication,
  type CandidateProfile,
  type EducationItem,
  type ExperienceItem,
  type InterviewItem,
  type JobRole,
  type ResumeAnalysis,
} from '../types.ts';

interface CandidateDashboardProps {
  user: AuthUser;
  token: string;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

type CandidateTab = 'overview' | 'profile' | 'jobs' | 'interviews' | 'timeline';
type TimelineFilter = 'all' | 'uploads' | 'applications' | 'interviews' | 'status' | 'profile';

export const CandidateDashboard: React.FC<CandidateDashboardProps> = ({
  user,
  token,
  onNavigate,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<CandidateTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [resumes, setResumes] = useState<ResumeAnalysis[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [jobs, setJobs] = useState<JobRole[]>([]);
  const [applications, setApplications] = useState<CandidateApplication[]>([]);
  const [interviews, setInterviews] = useState<InterviewItem[]>([]);
  const [timeline, setTimeline] = useState<ActivityLogItem[]>([]);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [showSessionsModal, setShowSessionsModal] = useState(false);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [applyingJobId, setApplyingJobId] = useState<number | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [notifRefresh, setNotifRefresh] = useState(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Editable Profile Form State
  const [headline, setHeadline] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [summary, setSummary] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [education, setEducation] = useState<EducationItem[]>([]);
  const [experience, setExperience] = useState<ExperienceItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const syncProfileForm = (p: CandidateProfile) => {
    setHeadline(p.headline || '');
    setLocation(p.location || '');
    setPhone(p.phone || '');
    setSummary(p.summary || '');
    setLinkedinUrl(p.linkedinUrl || '');
    setGithubUrl(p.githubUrl || '');
    setEducation(Array.isArray(p.education) ? p.education : []);
    setExperience(Array.isArray(p.experience) ? p.experience : []);
  };

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [resumesRes, profileRes, jobsRes, appsRes, interviewsRes, timelineRes] = await Promise.all([
        apiRequest<{ resumes: ResumeAnalysis[] }>('/api/resumes/my', {}, token),
        apiRequest<{ profile: CandidateProfile }>('/api/candidate/profile', {}, token),
        apiRequest<{ jobs: JobRole[] }>('/api/jobs', {}, token),
        apiRequest<{ applications: CandidateApplication[] }>('/api/candidate/applications', {}, token),
        apiRequest<{ interviews: InterviewItem[] }>('/api/candidate/interviews', {}, token),
        apiRequest<{ timeline: ActivityLogItem[] }>('/api/candidate/timeline', {}, token),
      ]);

      setResumes(resumesRes.resumes);
      if (resumesRes.resumes.length > 0) {
        setSelectedId((prev) =>
          prev && resumesRes.resumes.some((r) => r.id === prev) ? prev : resumesRes.resumes[0].id
        );
      } else {
        setSelectedId(null);
      }
      setProfile(profileRes.profile);
      syncProfileForm(profileRes.profile);
      setJobs(jobsRes.jobs);
      setApplications(appsRes.applications);
      setInterviews(interviewsRes.interviews);
      setTimeline(timelineRes.timeline);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      showToast('error', err instanceof ApiError ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [token, onLogout]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx') && !lower.endsWith('.txt')) {
      showToast('error', 'Unsupported format. Please upload a PDF, DOCX, or TXT resume.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('error', 'File exceeds the 10 MB upload limit.');
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);
    setUploading(true);
    try {
      const res = await apiRequest<{ resume: ResumeAnalysis }>(
        '/api/resumes/upload',
        { method: 'POST', body: formData },
        token
      );
      setSelectedId(res.resume.id);
      await loadAllData();
      setNotifRefresh((n) => n + 1);
      showToast(
        'success',
        `Analyzed ${res.resume.fileName} — Overall Score ${res.resume.overallScore}/100.`
      );
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Resume upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteResume = async (id: number) => {
    try {
      await apiRequest(`/api/resumes/${id}`, { method: 'DELETE' }, token);
      await loadAllData();
      showToast('success', 'Resume removed from your history.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to delete resume.');
    }
  };

  const handleDownloadScorecardPdf = async (resumeId: number) => {
    setDownloadingPdf(true);
    try {
      const response = await fetch(`/api/resumes/${resumeId}/report.pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Download failed.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `talentai-scorecard-${resumeId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', 'AI Resume Scorecard PDF downloaded.');
    } catch {
      showToast('error', 'Failed to download scorecard PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ profile: CandidateProfile }>(
        '/api/candidate/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            headline,
            location,
            phone,
            summary,
            linkedinUrl,
            githubUrl,
            education: education.filter((ed) => ed.degree.trim() || ed.institution.trim()),
            experience: experience.filter((ex) => ex.role.trim() || ex.organization.trim()),
          }),
        },
        token
      );
      setProfile(res.profile);
      syncProfileForm(res.profile);
      const tl = await apiRequest<{ timeline: ActivityLogItem[] }>('/api/candidate/timeline', {}, token);
      setTimeline(tl.timeline);
      showToast('success', 'Candidate profile saved to database.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleApplyToJob = async (jobRoleId: number) => {
    setApplyingJobId(jobRoleId);
    try {
      const res = await apiRequest<{
        application: { jobTitle: string; matchScore: number };
      }>(
        '/api/candidate/applications',
        {
          method: 'POST',
          body: JSON.stringify({ jobRoleId, resumeId: activeResume?.id }),
        },
        token
      );
      await loadAllData();
      setNotifRefresh((n) => n + 1);
      showToast(
        'success',
        `Applied to ${res.application.jobTitle} (${res.application.matchScore}% match).`
      );
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Unable to submit application.');
    } finally {
      setApplyingJobId(null);
    }
  };

  const activeResume = resumes.find((r) => r.id === selectedId) ?? resumes[0] ?? null;

  const navItems: { id: CandidateTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview & AI Score', icon: <LayoutDashboard className="h-4 w-4 shrink-0" /> },
    { id: 'profile', label: 'My Profile', icon: <User className="h-4 w-4 shrink-0" /> },
    { id: 'jobs', label: 'Job Matching', icon: <Briefcase className="h-4 w-4 shrink-0" /> },
    { id: 'interviews', label: 'Interviews', icon: <Calendar className="h-4 w-4 shrink-0" /> },
    { id: 'timeline', label: 'Activity Timeline', icon: <Activity className="h-4 w-4 shrink-0" /> },
  ];

  const filteredTimeline = timeline.filter((item) => {
    switch (timelineFilter) {
      case 'uploads':
        return item.event_type === 'resume_uploaded' || item.event_type === 'resume_deleted';
      case 'applications':
        return item.event_type === 'job_applied';
      case 'interviews':
        return item.event_type === 'interview_scheduled' || item.event_type === 'interview_updated';
      case 'status':
        return item.event_type === 'status_changed';
      case 'profile':
        return item.event_type === 'profile_updated';
      case 'all':
      default:
        return true;
    }
  });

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
            Candidate Portal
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
                {(mobile || !sidebarCollapsed) && (
                  <span className="truncate">{item.label}</span>
                )}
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
          className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer`}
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

      {/* Main Content Area */}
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
                  Candidate Workspace / {navItems.find((n) => n.id === activeTab)?.label}
                </p>
                <h1 className="font-display text-lg font-bold text-slate-950 truncate">
                  Welcome, {user.fullName}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {activeResume && (
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => handleDownloadScorecardPdf(activeResume.id)}
                  className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{downloadingPdf ? 'Generating...' : 'Scorecard PDF'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSessionsModal(true)}
                aria-label="Session security"
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-violet-700" />
                <span className="hidden md:inline">Sessions</span>
              </button>
              <NotificationCenter token={token} refreshTrigger={notifRefresh} />
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* TAB 1: OVERVIEW & AI SCORE */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="flex flex-col justify-between rounded-2xl border border-violet-200/80 bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-900 p-7 text-white lg:col-span-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-violet-200">
                      AI Career Intelligence
                    </p>
                    <h2 className="mt-2 font-display text-2xl font-bold tracking-tight">
                      Hello, {user.fullName.split(' ')[0]}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      Upload resumes in PDF, DOCX, or TXT to unlock your AI Resume Score Card,
                      24-skill benchmark coverage, and tailored role matches.
                    </p>
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
                    <div>
                      <p className="font-mono text-2xl font-bold tabular-nums">{resumes.length}</p>
                      <p className="text-[11px] text-slate-300">Resumes</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-bold tabular-nums text-violet-200">
                        {activeResume ? `${activeResume.overallScore}` : '—'}
                      </p>
                      <p className="text-[11px] text-slate-300">Latest Score</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-bold tabular-nums text-emerald-300">
                        {applications.length}
                      </p>
                      <p className="text-[11px] text-slate-300">Applications</p>
                    </div>
                  </div>
                </div>

                {/* Upload Card */}
                <div className="rounded-2xl border border-slate-200 bg-white p-7 lg:col-span-7">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-950">
                        Upload &amp; Analyze Resume
                      </h2>
                      <p className="text-xs text-slate-500">
                        Supports selectable PDF, Microsoft Word (.docx), and plain text (.txt) up to 10 MB
                      </p>
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleFileUpload(e.dataTransfer.files?.[0]);
                    }}
                    className={`mt-5 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                      dragActive
                        ? 'border-violet-600 bg-violet-50'
                        : 'border-slate-200 bg-slate-50/70 hover:border-violet-300'
                    }`}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                      <UploadCloud className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-900">
                      {uploading
                        ? 'Extracting text and running NLP scoring...'
                        : 'Drag and drop your resume here'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Instant entity extraction, 24-skill scan, and profile enrichment
                    </p>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                      className="hidden"
                    />

                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {uploading ? 'Analyzing Resume...' : 'Choose Resume File'}
                    </button>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="h-96 rounded-2xl border border-slate-200 bg-white animate-pulse lg:col-span-8" />
                  <div className="h-96 rounded-2xl border border-slate-200 bg-white animate-pulse lg:col-span-4" />
                </div>
              ) : !activeResume ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
                    <FileText className="h-7 w-7" />
                  </div>
                  <h2 className="mt-4 font-display text-xl font-bold text-slate-950">
                    No resumes analyzed yet
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                    Upload your first PDF, DOCX, or TXT resume above to unlock your AI Resume Score
                    Card, matched skills matrix, and tailored improvement checklist.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left 8 Cols */}
                  <div className="space-y-6 lg:col-span-8">
                    {/* Extracted Contact Bar */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-6">
                      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            {activeResume.fileName} · {activeResume.fileType.toUpperCase()} · Status:{' '}
                            <span className="font-semibold text-violet-700">
                              {activeResume.candidateStatus}
                            </span>
                          </p>
                          <h2 className="mt-1 font-display text-xl font-bold text-slate-950">
                            {activeResume.extractedName}
                          </h2>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingPdf}
                          onClick={() => handleDownloadScorecardPdf(activeResume.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5 text-violet-700" />
                          <span>Download PDF Scorecard</span>
                        </button>
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                            <User className="h-3.5 w-3.5 text-violet-700" />
                            <span>Extracted Name</span>
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                            {activeResume.extractedName}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                            <Mail className="h-3.5 w-3.5 text-violet-700" />
                            <span>Extracted Email</span>
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                            {activeResume.extractedEmail}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                            <Phone className="h-3.5 w-3.5 text-violet-700" />
                            <span>Extracted Phone</span>
                          </div>
                          <p className="mt-1 truncate font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {activeResume.extractedPhone}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* AI Resume Score Card with Animated Circular Progress Rings */}
                    <AiResumeScoreCard
                      overallScore={activeResume.overallScore}
                      impactScore={activeResume.impactScore}
                      brevityScore={activeResume.brevityScore}
                      styleScore={activeResume.styleScore}
                      softSkillsScore={activeResume.softSkillsScore}
                      skillsMatchedCount={activeResume.technicalSkills.length}
                      wordCount={activeResume.wordCount}
                    />

                    {/* 24 Technical Skills Matrix */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-6">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <div>
                          <h3 className="font-display text-lg font-bold text-slate-950">
                            Technical Skills Benchmark (24 Skills)
                          </h3>
                          <p className="text-xs text-slate-500">
                            Matched {activeResume.technicalSkills.length} of 24 core industry competencies
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-violet-700 tabular-nums">
                          {activeResume.technicalSkills.length} / 24 Matched
                        </span>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
                        {ALL_24_TECHNICAL_SKILLS.map((skill) => {
                          const matched = activeResume.technicalSkills.includes(skill);
                          return (
                            <div
                              key={skill}
                              className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium ${
                                matched
                                  ? 'border-violet-300 bg-violet-50 text-violet-950'
                                  : 'border-slate-200 bg-slate-50/50 text-slate-400'
                              }`}
                            >
                              <span className="truncate">{skill}</span>
                              {matched && <Check className="h-3.5 w-3.5 text-violet-700 shrink-0 ml-1" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Missing Skills & Category Skill Gap Analysis */}
                    {activeResume.skillGap && activeResume.skillGap.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center border-b border-slate-100 pb-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                              <Sparkles className="h-4 w-4" />
                            </div>
                            <div>
                              <h3 className="font-display text-lg font-bold text-slate-950">
                                Skill Gap Analysis by Domain
                              </h3>
                              <p className="text-xs text-slate-500">
                                Domain coverage and high-value missing competencies from your parsed resume
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                            {activeResume.missingSkills.length} missing skills identified
                          </span>
                        </div>

                        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                          {activeResume.skillGap.map((cat) => (
                            <div
                              key={cat.category}
                              className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-display font-bold text-slate-900">
                                  {cat.category}
                                </span>
                                <span className="font-mono font-semibold text-violet-800 tabular-nums">
                                  {cat.matchedCount}/{cat.totalCount} ({cat.coveragePct}%)
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-violet-700 to-indigo-700 transition-all duration-500"
                                  style={{ width: `${cat.coveragePct}%` }}
                                />
                              </div>
                              <div className="mt-3">
                                {cat.missingSkills.length === 0 ? (
                                  <p className="text-[11px] font-medium text-emerald-700">
                                    Full coverage achieved across all {cat.category} skills.
                                  </p>
                                ) : (
                                  <div>
                                    <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                                      Missing skills in {cat.category}:
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {cat.missingSkills.map((ms) => (
                                        <span
                                          key={ms}
                                          className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                                        >
                                          + {ms}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Improvement Suggestions */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h3 className="font-display text-lg font-bold text-slate-950">
                        Actionable Improvement Suggestions
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Recommendations derived directly from your parsed resume text
                      </p>
                      <ol className="mt-4 space-y-3">
                        {activeResume.suggestions.map((suggestion, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm text-slate-800"
                          >
                            <span className="font-mono text-xs font-bold text-violet-700 mt-0.5 tabular-nums">
                              0{idx + 1}
                            </span>
                            <span className="leading-relaxed">{suggestion}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  {/* Right 4 Cols: Upload History */}
                  <div className="space-y-6 lg:col-span-4">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-base font-bold text-slate-950">
                          Upload History
                        </h3>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {resumes.length} total
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Select any version to inspect its scorecard
                      </p>

                      <div className="mt-4 space-y-2.5">
                        {resumes.map((item) => {
                          const isSelected = item.id === activeResume.id;
                          return (
                            <div
                              key={item.id}
                              className={`rounded-xl border p-3.5 transition-colors ${
                                isSelected
                                  ? 'border-violet-400 bg-violet-50/70'
                                  : 'border-slate-200 bg-white hover:border-violet-200 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(item.id)}
                                  className="flex-1 text-left cursor-pointer"
                                >
                                  <p className="truncate text-sm font-semibold text-slate-900">
                                    {item.fileName}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    <Clock className="h-3 w-3 shrink-0" />
                                    <span className="tabular-nums">
                                      {new Date(item.createdAt + 'Z').toLocaleDateString()}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono font-semibold text-violet-700 tabular-nums">
                                      {item.overallScore}/100
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.candidateStatus}</span>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteResume(item.id)}
                                  aria-label={`Delete ${item.fileName}`}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: CANDIDATE PROFILE */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-7">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-semibold text-violet-700">Candidate Profile</p>
                    <h2 className="mt-1 font-display text-2xl font-bold text-slate-950">
                      {profile?.fullName || user.fullName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {user.email} · Joined {profile ? new Date(profile.joinedAt + 'Z').toLocaleDateString() : '—'}
                    </p>
                  </div>
                  {profile?.latestResume && (
                    <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-right">
                      <p className="text-[11px] font-medium text-violet-700">Latest Resume Score</p>
                      <p className="font-mono text-xl font-bold text-violet-950 tabular-nums">
                        {profile.latestResume.overallScore}/100
                      </p>
                    </div>
                  )}
                </div>

                <form onSubmit={handleSaveProfile} className="mt-6 space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Professional Headline
                      </label>
                      <input
                        type="text"
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="Full Stack Software Engineer"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Location
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="Bengaluru / Remote"
                          className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm outline-none focus:border-violet-600"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-violet-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Executive Summary
                    </label>
                    <textarea
                      rows={3}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="Summarize your core engineering background and achievements..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        LinkedIn URL
                      </label>
                      <input
                        type="url"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                        placeholder="https://linkedin.com/in/username"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        GitHub URL
                      </label>
                      <input
                        type="url"
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                        placeholder="https://github.com/username"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-600"
                      />
                    </div>
                  </div>

                  {/* Education Entries */}
                  <div className="border-t border-slate-100 pt-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="h-4 w-4 text-violet-700" />
                        <h3 className="font-display text-base font-bold text-slate-950">Education</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEducation((prev) => [
                            ...prev,
                            { degree: '', institution: '', year: '' },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Education</span>
                      </button>
                    </div>

                    <div className="mt-4 space-y-3">
                      {education.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No education entries yet. Upload a resume to auto-extract or add manually.
                        </p>
                      ) : (
                        education.map((ed, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-12"
                          >
                            <input
                              type="text"
                              value={ed.degree}
                              onChange={(e) =>
                                setEducation((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, degree: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Degree (e.g. B.Tech Computer Science)"
                              className="sm:col-span-5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                            />
                            <input
                              type="text"
                              value={ed.institution}
                              onChange={(e) =>
                                setEducation((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, institution: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="University / Institution"
                              className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                            />
                            <input
                              type="text"
                              value={ed.year}
                              onChange={(e) =>
                                setEducation((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, year: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Years (2021–2025)"
                              className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEducation((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove education row"
                              className="sm:col-span-1 flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Experience Entries */}
                  <div className="border-t border-slate-100 pt-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Briefcase className="h-4 w-4 text-violet-700" />
                        <h3 className="font-display text-base font-bold text-slate-950">
                          Work Experience
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExperience((prev) => [
                            ...prev,
                            { role: '', organization: '', duration: '' },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Experience</span>
                      </button>
                    </div>

                    <div className="mt-4 space-y-3">
                      {experience.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No experience entries yet. Upload a resume or add roles manually.
                        </p>
                      ) : (
                        experience.map((ex, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-12"
                          >
                            <input
                              type="text"
                              value={ex.role}
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, role: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Role Title"
                              className="sm:col-span-5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                            />
                            <input
                              type="text"
                              value={ex.organization}
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, organization: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Company / Organization"
                              className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                            />
                            <input
                              type="text"
                              value={ex.duration}
                              onChange={(e) =>
                                setExperience((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, duration: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Duration"
                              className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setExperience((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove experience row"
                              className="sm:col-span-1 flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Verified Technical Skills & Resume Details */}
                  <div className="border-t border-slate-100 pt-6">
                    <h3 className="font-display text-base font-bold text-slate-950">
                      Verified Technical Skills &amp; Resume Details
                    </h3>
                    {profile?.latestResume ? (
                      <div className="mt-3 space-y-3">
                        <p className="text-xs text-slate-600">
                          Active Resume: <span className="font-semibold">{profile.latestResume.fileName}</span>{' '}
                          · {profile.latestResume.wordCount} words · Score{' '}
                          <span className="font-mono font-bold text-violet-700">
                            {profile.latestResume.overallScore}/100
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {profile.latestResume.technicalSkills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-900"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        Upload a resume in the Overview tab to extract verified technical skills.
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      <span>{savingProfile ? 'Saving...' : 'Save Candidate Profile'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: JOB MATCHING & APPLICATIONS */}
          {activeTab === 'jobs' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950">
                      Open Roles &amp; AI Job Matching
                    </h2>
                    <p className="text-xs text-slate-500">
                      Match scores are calculated directly from your latest uploaded resume against
                      required technical skills
                    </p>
                  </div>
                  {!activeResume && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('overview')}
                      className="rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Upload Resume First
                    </button>
                  )}
                </div>

                <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-6"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium text-violet-700">
                              {job.department} · {job.employmentType}
                            </p>
                            <h3 className="mt-1 font-display text-lg font-bold text-slate-950">
                              {job.title}
                            </h3>
                            <p className="text-xs text-slate-500">{job.location}</p>
                          </div>
                          {job.matchScore !== null && (
                            <div className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-center shrink-0">
                              <p className="font-mono text-lg font-bold text-violet-800 tabular-nums">
                                {job.matchScore}%
                              </p>
                              <p className="text-[10px] font-medium text-slate-500">Match</p>
                            </div>
                          )}
                        </div>

                        <p className="mt-3 text-xs leading-relaxed text-slate-600">
                          {job.description}
                        </p>

                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {job.requiredSkills.map((reqSkill) => {
                            const hasIt = job.matchedSkills.includes(reqSkill);
                            return (
                              <span
                                key={reqSkill}
                                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                  hasIt
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                    : 'border-amber-200 bg-amber-50/70 text-amber-900'
                                }`}
                              >
                                {hasIt ? `✓ ${reqSkill}` : `Missing: ${reqSkill}`}
                              </span>
                            );
                          })}
                        </div>
                        {activeResume && job.missingRequiredSkills && job.missingRequiredSkills.length > 0 && (
                          <p className="mt-2.5 text-[11px] text-slate-500">
                            Skill gap for this role:{' '}
                            <span className="font-semibold text-amber-800">
                              {job.missingRequiredSkills.join(', ')}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="mt-5 border-t border-slate-200/70 pt-4 flex items-center justify-between gap-3">
                        {job.application ? (
                          <div className="flex items-center justify-between w-full text-xs">
                            <span className="font-semibold text-emerald-800">
                              Applied · Stage: {job.application.status}
                            </span>
                            <span className="font-mono text-slate-500 tabular-nums">
                              {job.application.matchScore}% match
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!activeResume || applyingJobId === job.id}
                            onClick={() => handleApplyToJob(job.id)}
                            className="w-full rounded-xl bg-gradient-to-r from-slate-900 to-violet-800 px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                          >
                            {applyingJobId === job.id
                              ? 'Submitting Application...'
                              : activeResume
                              ? 'Apply with Active Resume'
                              : 'Upload Resume to Apply'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* My Submitted Applications Status Tracker */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="font-display text-lg font-bold text-slate-950">
                  My Application Pipeline Status
                </h3>
                {applications.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    You have not applied to any open roles yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {applications.map((app) => {
                      const stageIdx = Math.max(
                        0,
                        PIPELINE_STAGES.indexOf(app.status as (typeof PIPELINE_STAGES)[number])
                      );
                      return (
                        <div
                          key={app.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                        >
                          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                              <p className="font-display text-sm font-bold text-slate-950">
                                {app.jobTitle}
                              </p>
                              <p className="text-xs text-slate-500">
                                {app.department} · Resume: {app.fileName} · Match:{' '}
                                <span className="font-mono font-semibold text-violet-700">
                                  {app.matchScore}%
                                </span>
                              </p>
                            </div>
                            <span className="font-mono text-xs font-semibold text-violet-800">
                              Current Stage: {app.status}
                            </span>
                          </div>

                          {/* Visual Stepper */}
                          <div className="mt-4 grid grid-cols-5 gap-2">
                            {PIPELINE_STAGES.map((stage, i) => {
                              const reached = i <= stageIdx;
                              return (
                                <div key={stage} className="text-center">
                                  <div
                                    className={`h-1.5 rounded-full ${
                                      reached ? 'bg-violet-700' : 'bg-slate-200'
                                    }`}
                                  />
                                  <p
                                    className={`mt-1.5 text-[11px] font-medium ${
                                      reached ? 'text-slate-900 font-semibold' : 'text-slate-400'
                                    }`}
                                  >
                                    {stage}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SCHEDULED INTERVIEWS */}
          {activeTab === 'interviews' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-7">
              <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-950">
                    Scheduled Interviews
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upcoming and completed interview sessions scheduled by HR Administration
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-violet-700 tabular-nums">
                  {interviews.length} total session{interviews.length === 1 ? '' : 's'}
                </span>
              </div>

              {loading ? (
                <div className="mt-6 space-y-3">
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                </div>
              ) : interviews.length === 0 ? (
                <div className="py-12 text-center">
                  <Calendar className="mx-auto h-10 w-10 text-slate-300" />
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                    No interviews scheduled yet
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    When an HR administrator schedules a technical or screening interview for your
                    profile, date, time, and meeting details will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {interviews.map((iv) => {
                    const safeLink = /^https?:\/\//i.test(iv.meetingLink) ? iv.meetingLink : '';
                    return (
                      <div
                        key={iv.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-semibold text-violet-700">
                                {iv.interviewType} Interview · {iv.durationMinutes} min
                              </p>
                              <h3 className="mt-1 font-display text-base font-bold text-slate-950">
                                {iv.jobTitle}
                              </h3>
                              <p className="text-xs text-slate-500">
                                Interviewer: {iv.interviewerName}
                              </p>
                            </div>
                            <span
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                iv.status === 'Scheduled' || iv.status === 'Rescheduled'
                                  ? 'border-violet-200 bg-violet-50 text-violet-900'
                                  : iv.status === 'Completed'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {iv.status}
                            </span>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-700">
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                              <Calendar className="h-3.5 w-3.5 text-violet-700" />
                              {iv.scheduledDate}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                              <Clock className="h-3.5 w-3.5 text-violet-700" />
                              {iv.scheduledTime}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Video className="h-3.5 w-3.5 text-violet-700" />
                              {iv.interviewType}
                            </span>
                          </div>

                          {iv.notes && (
                            <p className="mt-3 rounded-xl border border-slate-200/80 bg-white p-3 text-xs text-slate-600">
                              {iv.notes}
                            </p>
                          )}
                        </div>

                        {safeLink && (
                          <div className="mt-4 pt-3 border-t border-slate-200/70">
                            <a
                              href={safeLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Join Meeting Link</span>
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ACTIVITY TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-7">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-950">
                    Candidate Activity Timeline
                  </h2>
                  <p className="text-xs text-slate-500">
                    Complete chronological log of uploads, applications, interviews, profile edits,
                    and HR updates
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Events' },
                      { id: 'uploads', label: 'Resumes' },
                      { id: 'applications', label: 'Applications' },
                      { id: 'interviews', label: 'Interviews' },
                      { id: 'status', label: 'Status' },
                      { id: 'profile', label: 'Profile' },
                    ] as { id: TimelineFilter; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTimelineFilter(f.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        timelineFilter === f.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <ActivityTimeline items={filteredTimeline} loading={loading} />
              </div>
            </div>
          )}
        </main>
      </div>

      {showSessionsModal && (
        <SessionsModal
          token={token}
          isHr={false}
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
