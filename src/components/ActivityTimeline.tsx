import React from 'react';
import { Briefcase, CalendarCheck2, Clock, FileCheck2, GitCommit, Trash2, UserCog } from 'lucide-react';
import type { ActivityLogItem } from '../types.ts';

interface ActivityTimelineProps {
  items: ActivityLogItem[];
  loading?: boolean;
  emptyMessage?: string;
}

export const ActivityTimeline: React.FC<ActivityTimelineProps> = ({
  items,
  loading = false,
  emptyMessage = 'No activity recorded yet. Upload a resume or apply to a role to begin your timeline.',
}) => {
  const getIcon = (eventType: string) => {
    switch (eventType) {
      case 'resume_uploaded':
        return <FileCheck2 className="h-4 w-4 text-violet-700" />;
      case 'resume_deleted':
        return <Trash2 className="h-4 w-4 text-rose-600" />;
      case 'job_applied':
        return <Briefcase className="h-4 w-4 text-blue-700" />;
      case 'status_changed':
        return <GitCommit className="h-4 w-4 text-emerald-700" />;
      case 'interview_scheduled':
      case 'interview_updated':
        return <CalendarCheck2 className="h-4 w-4 text-violet-700" />;
      case 'profile_updated':
        return <UserCog className="h-4 w-4 text-indigo-700" />;
      default:
        return <Clock className="h-4 w-4 text-slate-600" />;
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
        <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-8 text-center">
        <Clock className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-800">No timeline events yet</p>
        <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <ol className="relative space-y-5 before:absolute before:left-4 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
      {items.map((item) => (
        <li key={item.id} className="relative flex items-start gap-4 pl-1">
          <div className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white shadow-xs shrink-0">
            {getIcon(item.event_type)}
          </div>
          <div className="flex-1 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
              <p className="text-sm font-semibold text-slate-950">{item.title}</p>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {new Date(item.created_at + 'Z').toLocaleString()}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
};
