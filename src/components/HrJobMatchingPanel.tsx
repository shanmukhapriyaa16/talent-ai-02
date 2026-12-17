import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, CalendarPlus, Check, Sparkles, Target, Users } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client.ts';
import type { JobMatchCandidate, JobRole } from '../types.ts';

interface HrJobMatchingPanelProps {
  token: string;
  jobs: JobRole[];
  onOpenCandidateByResumeId: (resumeId: number) => void;
  onQuickShortlist: (resumeId: number) => Promise<void>;
  onScheduleForCandidate: (userId: number, resumeId: number, jobRoleId: number) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const HrJobMatchingPanel: React.FC<HrJobMatchingPanelProps> = ({
  token,
  jobs,
  onOpenCandidateByResumeId,
  onQuickShortlist,
  onScheduleForCandidate,
  onNotify,
}) => {
  const [selectedJobId, setSelectedJobId] = useState<number | null>(jobs[0]?.id ?? null);
  const [candidates, setCandidates] = useState<JobMatchCandidate[]>([]);
  const [activeJob, setActiveJob] = useState<{
    id: number;
    title: string;
    department: string;
    location: string;
    employmentType: string;
    requiredSkills: string[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (jobs.length > 0 && (!selectedJobId || !jobs.some((j) => j.id === selectedJobId))) {
      setSelectedJobId(jobs[0].id);
    }
  }, [jobs, selectedJobId]);

  const loadMatches = useCallback(async () => {
    if (!selectedJobId) return;
    setLoading(true);
    try {
      const data = await apiRequest<{
        job: {
          id: number;
          title: string;
          department: string;
          location: string;
          employmentType: string;
          requiredSkills: string[];
        };
        candidates: JobMatchCandidate[];
      }>(`/api/hr/jobs/${selectedJobId}/candidates`, {}, token);
      setActiveJob(data.job);
      setCandidates(data.candidates);
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Unable to compute job matches.');
    } finally {
      setLoading(false);
    }
  }, [selectedJobId, token, onNotify]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                Interactive Job Matching &amp; Candidate Ranking
              </h2>
              <p className="text-xs text-slate-500">
                Rank all verified candidates against any open requisition with live skill-gap detection
              </p>
            </div>
          </div>

          {jobs.length > 0 && (
            <div className="sm:w-72">
              <select
                value={selectedJobId ?? ''}
                onChange={(e) => setSelectedJobId(Number(e.target.value))}
                aria-label="Select job role to rank candidates"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-violet-600 focus:bg-white"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({j.department})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Role Buttons Strip */}
        {jobs.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {jobs.map((j) => {
              const selected = j.id === selectedJobId;
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => setSelectedJobId(j.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'border-violet-700 bg-violet-700 text-white shadow-2xs'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>{j.title}</span>
                </button>
              );
            })}
          </div>
        )}

        {activeJob && (
          <div className="mt-5 rounded-xl border border-violet-100 bg-violet-50/50 p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold text-violet-800">
                  {activeJob.department} · {activeJob.location} · {activeJob.employmentType}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Required Benchmark Skills ({activeJob.requiredSkills.length})
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                {candidates.length} ranked candidate{candidates.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {activeJob.requiredSkills.map((s) => (
                <span
                  key={s}
                  className="rounded-md border border-violet-200 bg-white px-2 py-0.5 text-[11px] font-medium text-violet-950"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Candidate Ranking Results */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        {loading ? (
          <div className="space-y-3">
            <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        ) : candidates.length === 0 ? (
          <div className="py-12 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 font-display text-base font-bold text-slate-900">
              No candidates available to rank
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Candidates will appear ranked here automatically once they upload a resume.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {candidates.map((c, idx) => (
              <div
                key={c.userId}
                className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5 transition-colors hover:border-violet-200 hover:bg-white"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-violet-800 font-mono text-sm font-bold text-white tabular-nums">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCandidateByResumeId(c.resumeId)}
                          className="font-display text-base font-bold text-slate-950 hover:text-violet-700 cursor-pointer text-left"
                        >
                          {c.candidateName}
                        </button>
                        <span className="text-xs text-slate-500">{c.email}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Resume: <span className="font-medium">{c.fileName}</span> · AI Score{' '}
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {c.resumeScore}/100
                        </span>{' '}
                        · Stage:{' '}
                        <span className="font-semibold text-violet-800">
                          {c.applicationStatus || c.candidateStatus}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-700">
                        Role Match
                      </p>
                      <p className="font-mono text-xl font-bold text-violet-950 tabular-nums">
                        {c.matchScore}%
                      </p>
                    </div>

                    {c.candidateStatus !== 'Shortlisted' && c.candidateStatus !== 'Interview' && c.candidateStatus !== 'Hired' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onQuickShortlist(c.resumeId);
                          await loadMatches();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Shortlist</span>
                      </button>
                    )}

                    {activeJob && (
                      <button
                        type="button"
                        onClick={() => onScheduleForCandidate(c.userId, c.resumeId, activeJob.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        <span>Schedule Interview</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Matched vs Missing Required Skills */}
                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3.5 md:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-800 mb-1.5">
                      Matched Skills ({c.matchedSkills.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {c.matchedSkills.length > 0 ? (
                        c.matchedSkills.map((sk) => (
                          <span
                            key={sk}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900"
                          >
                            ✓ {sk}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">No required skills matched</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 mb-1.5">
                      <Sparkles className="h-3 w-3" />
                      <span>Missing Skills / Gap ({c.missingRequiredSkills.length})</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {c.missingRequiredSkills.length > 0 ? (
                        c.missingRequiredSkills.map((sk) => (
                          <span
                            key={sk}
                            className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                          >
                            Missing: {sk}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">
                          100% required skills covered
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
