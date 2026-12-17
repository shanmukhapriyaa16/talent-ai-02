import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Mail,
  Video,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client.ts';
import type { InterviewItem, JobRole, ResumeAnalysis } from '../types.ts';

interface HrInterviewCalendarProps {
  token: string;
  interviews: InterviewItem[];
  resumes: ResumeAnalysis[];
  jobs: JobRole[];
  emailConfigured: boolean;
  prefillCandidate?: { userId: number; resumeId: number; jobRoleId: number | null } | null;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const INTERVIEW_STATUSES = ['Scheduled', 'Completed', 'Rescheduled', 'Cancelled'] as const;

export const HrInterviewCalendar: React.FC<HrInterviewCalendarProps> = ({
  token,
  interviews,
  resumes,
  jobs,
  emailConfigured,
  prefillCandidate,
  onClearPrefill,
  onRefresh,
  onNotify,
}) => {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);

  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  // Deduplicate candidates by userId (picking highest-score or latest resume)
  const uniqueCandidates = useMemo(() => {
    const map = new Map<number, ResumeAnalysis>();
    for (const r of resumes) {
      const prev = map.get(r.userId);
      if (!prev || r.overallScore > prev.overallScore) {
        map.set(r.userId, r);
      }
    }
    return Array.from(map.values());
  }, [resumes]);

  const [showForm, setShowForm] = useState<boolean>(Boolean(prefillCandidate));
  const [userId, setUserId] = useState<number>(
    prefillCandidate?.userId ?? uniqueCandidates[0]?.userId ?? 0
  );
  const [jobRoleId, setJobRoleId] = useState<string>(
    prefillCandidate?.jobRoleId ? String(prefillCandidate.jobRoleId) : ''
  );
  const [scheduledDate, setScheduledDate] = useState<string>(todayIso);
  const [scheduledTime, setScheduledTime] = useState<string>('10:30');
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [interviewType, setInterviewType] = useState<'Video' | 'Phone' | 'Onsite'>('Video');
  const [interviewerName, setInterviewerName] = useState<string>('HR Engineering Panel');
  const [meetingLink, setMeetingLink] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  React.useEffect(() => {
    if (prefillCandidate) {
      setUserId(prefillCandidate.userId);
      setJobRoleId(prefillCandidate.jobRoleId ? String(prefillCandidate.jobRoleId) : '');
      setShowForm(true);
    }
  }, [prefillCandidate]);

  React.useEffect(() => {
    if (!userId && uniqueCandidates.length > 0) {
      setUserId(uniqueCandidates[0].userId);
    }
  }, [userId, uniqueCandidates]);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const interviewsByDate = useMemo(() => {
    const map = new Map<string, InterviewItem[]>();
    for (const iv of interviews) {
      const list = map.get(iv.scheduledDate) ?? [];
      list.push(iv);
      map.set(iv.scheduledDate, list);
    }
    return map;
  }, [interviews]);

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      onNotify('error', 'Select a candidate with an uploaded resume first.');
      return;
    }
    setSubmitting(true);
    try {
      const matchedResume = uniqueCandidates.find((c) => c.userId === userId);
      const res = await apiRequest<{ interview: InterviewItem; emailSent: boolean }>(
        '/api/hr/interviews',
        {
          method: 'POST',
          body: JSON.stringify({
            userId,
            resumeId:
              prefillCandidate && prefillCandidate.userId === userId
                ? prefillCandidate.resumeId
                : matchedResume?.id,
            jobRoleId: jobRoleId ? Number(jobRoleId) : null,
            scheduledDate,
            scheduledTime,
            durationMinutes,
            interviewType,
            meetingLink,
            interviewerName,
            notes,
          }),
        },
        token
      );
      setSelectedDate(scheduledDate);
      setMeetingLink('');
      setNotes('');
      setShowForm(false);
      onClearPrefill();
      await onRefresh();
      onNotify(
        'success',
        `Interview scheduled for ${res.interview.candidateName} on ${scheduledDate}${
          res.emailSent ? ' (Email invitation sent)' : ''
        }.`
      );
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to schedule interview.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: number, status: string) => {
    try {
      const res = await apiRequest<{ interview: InterviewItem; emailSent: boolean }>(
        `/api/hr/interviews/${id}`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
        token
      );
      await onRefresh();
      onNotify(
        'success',
        `Interview marked ${status}${res.emailSent ? ' (Candidate emailed)' : ''}.`
      );
    } catch (err) {
      onNotify('error', err instanceof ApiError ? err.message : 'Failed to update interview.');
    }
  };

  const monthLabel = viewMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const dayCells: (number | null)[] = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const selectedDayInterviews = interviewsByDate.get(selectedDate) ?? [];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                Interview Scheduling &amp; Calendar
              </h2>
              <p className="text-xs text-slate-500">
                Schedule candidate interviews, manage interview status, and inspect monthly availability
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <Mail className="h-3.5 w-3.5 text-violet-700" />
              <span>
                Email: {emailConfigured ? 'SMTP Active' : 'In-App Only (SMTP Unconfigured)'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-700 to-indigo-800 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>{showForm ? 'Close Form' : 'Schedule Interview'}</span>
            </button>
          </div>
        </div>

        {/* Scheduling Form */}
        {showForm && (
          <form
            onSubmit={handleScheduleSubmit}
            className="mt-6 rounded-2xl border border-violet-200 bg-violet-50/40 p-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Candidate
                </label>
                <select
                  required
                  value={userId}
                  onChange={(e) => setUserId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-violet-600"
                >
                  {uniqueCandidates.length === 0 && <option value={0}>No candidates yet</option>}
                  {uniqueCandidates.map((c) => (
                    <option key={c.userId} value={c.userId}>
                      {c.extractedName} ({c.overallScore}/100)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Target Job Role (Optional)
                </label>
                <select
                  value={jobRoleId}
                  onChange={(e) => setJobRoleId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-violet-600"
                >
                  <option value="">General Engineering Assessment</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={String(j.id)}>
                      {j.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-violet-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  required
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-violet-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Format
                </label>
                <select
                  value={interviewType}
                  onChange={(e) =>
                    setInterviewType(e.target.value as 'Video' | 'Phone' | 'Onsite')
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-violet-600"
                >
                  <option value="Video">Video Interview</option>
                  <option value="Phone">Phone Screen</option>
                  <option value="Onsite">Onsite Panel</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Duration
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-violet-600"
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                  <option value={90}>90 minutes</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Interviewer / Panel
                </label>
                <input
                  type="text"
                  value={interviewerName}
                  onChange={(e) => setInterviewerName(e.target.value)}
                  placeholder="HR Engineering Panel"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Meeting Link (Optional)
                </label>
                <input
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-600"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Interview agenda or technical focus areas..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs outline-none focus:border-violet-600"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  onClearPrefill();
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uniqueCandidates.length === 0}
                className="rounded-xl bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Scheduling...' : 'Confirm Interview'}
              </button>
            </div>
          </form>
        )}

        {/* Monthly Calendar + Selected Date Agenda */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 lg:col-span-7">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-sm font-bold text-slate-950">{monthLabel}</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewMonth(new Date(year, month - 1, 1))}
                  aria-label="Previous month"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                    setSelectedDate(todayIso);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setViewMonth(new Date(year, month + 1, 1))}
                  aria-label="Next month"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {dayCells.map((day, idx) => {
                if (day === null) {
                  return <div key={`empty-${idx}`} className="h-14 rounded-xl bg-transparent" />;
                }
                const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(
                  2,
                  '0'
                )}`;
                const dayEvents = interviewsByDate.get(iso) ?? [];
                const isSelected = selectedDate === iso;
                const isToday = iso === todayIso;

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate(iso)}
                    className={`flex h-14 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-violet-700 bg-violet-700 text-white'
                        : isToday
                        ? 'border-violet-300 bg-violet-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-violet-300'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold tabular-nums">{day}</span>
                    {dayEvents.length > 0 && (
                      <span
                        className={`w-full truncate rounded px-1 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-violet-100 text-violet-900'
                        }`}
                      >
                        {dayEvents.length} int.
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">
                  Selected Date Agenda
                </p>
                <p className="font-mono text-base font-bold text-slate-950 tabular-nums">
                  {selectedDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScheduledDate(selectedDate);
                  setShowForm(true);
                }}
                className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 cursor-pointer"
              >
                + Add on Date
              </button>
            </div>

            {selectedDayInterviews.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No interviews scheduled on {selectedDate}.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {selectedDayInterviews.map((iv) => (
                  <div
                    key={iv.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-slate-950">
                          {iv.candidateName}
                        </p>
                        <p className="text-xs text-violet-700 font-medium">{iv.jobTitle}</p>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                        {iv.scheduledTime}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {iv.interviewType} · {iv.durationMinutes} min · {iv.interviewerName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Scheduled Interviews Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-bold text-slate-950">
            All Scheduled Interviews ({interviews.length})
          </h3>
        </div>

        {interviews.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No interviews have been scheduled yet. Use the Schedule Interview button above to book a session.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Candidate</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Date &amp; Time</th>
                  <th className="py-2.5 px-4">Format</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 pl-4 text-right">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {interviews.map((iv) => {
                  const safeLink = /^https?:\/\//i.test(iv.meetingLink) ? iv.meetingLink : '';
                  return (
                    <tr key={iv.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{iv.candidateName}</p>
                        <p className="text-[11px] text-slate-500">{iv.candidateEmail}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{iv.jobTitle}</p>
                        <p className="text-[11px] text-slate-500">{iv.interviewerName}</p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-violet-700" />
                          {iv.scheduledDate} · {iv.scheduledTime}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-slate-700">
                          <Video className="h-3 w-3 text-violet-700" />
                          {iv.interviewType} ({iv.durationMinutes}m)
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={iv.status}
                          onChange={(e) => handleStatusChange(iv.id, e.target.value)}
                          aria-label={`Status for ${iv.candidateName} interview`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 outline-none focus:border-violet-600"
                        >
                          {INTERVIEW_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pl-4 text-right">
                        {safeLink ? (
                          <a
                            href={safeLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-violet-700 font-semibold hover:underline"
                          >
                            <span>Join</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
