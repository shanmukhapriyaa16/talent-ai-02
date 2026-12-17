import React, { useEffect, useState } from 'react';
import { Columns3, Check, Minus, Users } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client.ts';
import {
  ALL_24_TECHNICAL_SKILLS,
  type ResumeAnalysis,
  type ResumeComparisonItem,
} from '../types.ts';

interface HrResumeCompareViewProps {
  token: string;
  allResumes: ResumeAnalysis[];
  selectedIds: number[];
  onChangeSelectedIds: (ids: number[]) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const HrResumeCompareView: React.FC<HrResumeCompareViewProps> = ({
  token,
  allResumes,
  selectedIds,
  onChangeSelectedIds,
  onNotify,
}) => {
  const [items, setItems] = useState<ResumeComparisonItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Auto-seed initial 2 resumes if user opens tab directly and >=2 resumes exist
  useEffect(() => {
    if (selectedIds.length < 2 && allResumes.length >= 2) {
      onChangeSelectedIds(allResumes.slice(0, 2).map((r) => r.id));
    }
  }, [allResumes, selectedIds.length, onChangeSelectedIds]);

  useEffect(() => {
    if (selectedIds.length < 2) {
      setItems([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    apiRequest<{ items: ResumeComparisonItem[] }>(
      `/api/hr/resumes/compare?ids=${selectedIds.join(',')}`,
      {},
      token
    )
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch((err) => {
        if (!cancelled) {
          onNotify(
            'error',
            err instanceof ApiError ? err.message : 'Unable to compare selected resumes.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedIds, token, onNotify]);

  const toggleResume = (id: number) => {
    if (selectedIds.includes(id)) {
      onChangeSelectedIds(selectedIds.filter((v) => v !== id));
    } else if (selectedIds.length < 3) {
      onChangeSelectedIds([...selectedIds, id]);
    } else {
      onNotify('error', 'You can compare up to 3 resumes side by side.');
    }
  };

  const maxOverall = Math.max(0, ...items.map((i) => i.overallScore));
  const maxImpact = Math.max(0, ...items.map((i) => i.impactScore));
  const maxBrevity = Math.max(0, ...items.map((i) => i.brevityScore));
  const maxStyle = Math.max(0, ...items.map((i) => i.styleScore));
  const maxSoft = Math.max(0, ...items.map((i) => i.softSkillsScore));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
              <Columns3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                Side-by-Side Resume Comparison
              </h2>
              <p className="text-xs text-slate-500">
                Select 2 or 3 candidate resumes to benchmark scores, background, and 24-skill coverage
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold text-violet-700 tabular-nums">
            {selectedIds.length} / 3 Selected
          </span>
        </div>

        {allResumes.length < 2 ? (
          <div className="py-10 text-center">
            <Users className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              At least 2 resumes are needed for comparison
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Once candidates upload 2 or more resumes, you can benchmark them side by side here.
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {allResumes.map((r) => {
              const active = selectedIds.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => toggleResume(r.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-violet-700 bg-violet-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{r.extractedName}</span>
                  <span className="font-mono opacity-80 tabular-nums">({r.overallScore})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl border border-slate-200 bg-white animate-pulse" />
      ) : items.length >= 2 && (
        <>
          {/* Metrics Comparison Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 overflow-x-auto">
            <h3 className="font-display text-base font-bold text-slate-950 mb-4">
              Scorecard &amp; Profile Comparison
            </h3>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="py-3 pr-4 font-semibold text-slate-500 w-44">Evaluation Metric</th>
                  {items.map((item) => (
                    <th key={item.id} className="py-3 px-4">
                      <p className="font-display text-sm font-bold text-slate-950">
                        {item.extractedName}
                      </p>
                      <p className="font-normal text-slate-500 truncate max-w-[200px]">
                        {item.fileName}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 pr-4 font-semibold text-slate-700">Overall AI Score</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-mono text-base font-bold tabular-nums">
                      <span className={item.overallScore === maxOverall ? 'text-violet-700' : 'text-slate-900'}>
                        {item.overallScore}/100
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Impact Score</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-mono font-semibold tabular-nums">
                      <span className={item.impactScore === maxImpact ? 'text-emerald-700' : 'text-slate-800'}>
                        {item.impactScore}/100
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Brevity Score</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-mono font-semibold tabular-nums">
                      <span className={item.brevityScore === maxBrevity ? 'text-emerald-700' : 'text-slate-800'}>
                        {item.brevityScore}/100
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Style &amp; Structure</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-mono font-semibold tabular-nums">
                      <span className={item.styleScore === maxStyle ? 'text-emerald-700' : 'text-slate-800'}>
                        {item.styleScore}/100
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Soft Skills</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-mono font-semibold tabular-nums">
                      <span className={item.softSkillsScore === maxSoft ? 'text-emerald-700' : 'text-slate-800'}>
                        {item.softSkillsScore}/100
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Matched Skills</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-mono font-semibold text-violet-800 tabular-nums">
                      {item.technicalSkills.length} / 24
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Pipeline Stage</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 font-semibold text-slate-800">
                      {item.candidateStatus}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Headline / Role</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 text-slate-700">
                      {item.headline || '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Education Entries</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 text-slate-700">
                      {item.education.length > 0
                        ? item.education.map((e) => e.degree).join('; ')
                        : 'Not listed'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Experience Entries</td>
                  {items.map((item) => (
                    <td key={item.id} className="py-3 px-4 text-slate-700">
                      {item.experience.length > 0
                        ? item.experience.map((e) => `${e.role} (${e.organization})`).join('; ')
                        : 'Not listed'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* 24-Skill Side-by-Side Matrix */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 overflow-x-auto">
            <h3 className="font-display text-base font-bold text-slate-950 mb-4">
              Technical Skills Overlap &amp; Gaps (All 24 Benchmark Skills)
            </h3>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="py-2.5 pr-4 font-semibold text-slate-500 w-44">Technical Skill</th>
                  {items.map((item) => (
                    <th key={item.id} className="py-2.5 px-4 font-semibold text-slate-900">
                      {item.extractedName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ALL_24_TECHNICAL_SKILLS.map((skill) => (
                  <tr key={skill} className="hover:bg-slate-50">
                    <td className="py-2 pr-4 font-medium text-slate-800">{skill}</td>
                    {items.map((item) => {
                      const has = item.technicalSkills.includes(skill);
                      return (
                        <td key={item.id} className="py-2 px-4">
                          {has ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <Check className="h-3.5 w-3.5" />
                              <span>Present</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Minus className="h-3.5 w-3.5" />
                              <span>Missing</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
