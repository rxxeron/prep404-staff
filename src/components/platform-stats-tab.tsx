'use client';

import { afterFailure, emptyMessage, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import {
  StaffPortalApi,
  type ContentStatsSummary,
  type PlatformStatsSummary,
  type TargetSummaryItem,
  type TopicCoverageResponse,
} from '../lib/staff-portal-api';

interface PlatformStatsTabProps {
  token: string;
}

export const PlatformStatsTab: React.FC<PlatformStatsTabProps> = ({ token }) => {
  const [platform, setPlatform] = useState<PlatformStatsSummary | null>(null);
  const [content, setContent] = useState<ContentStatsSummary | null>(null);
  const [coverage, setCoverage] = useState<TopicCoverageResponse | null>(null);
  const [targets, setTargets] = useState<TargetSummaryItem[]>([]);
  const [targetState, setTargetState] = useState<LoadState>('loading');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [platRes, contentRes, covRes, targetRes] = await Promise.allSettled([
      StaffPortalApi.getManagementStats(token),
      StaffPortalApi.getContentStats(token),
      StaffPortalApi.getTopicCoverage(token),
      StaffPortalApi.getTargetsSummary(token),
    ]);

    if (platRes.status === 'fulfilled') setPlatform(platRes.value);
    if (contentRes.status === 'fulfilled') setContent(contentRes.value);
    if (covRes.status === 'fulfilled') setCoverage(covRes.value);
    if (targetRes.status === 'fulfilled') {
      const list = targetRes.value.items ?? targetRes.value.summary ?? [];
      setTargets(Array.isArray(list) ? list : []);
    }

    setTargetState(targetRes.status === 'fulfilled' ? 'ready' : afterFailure);

    const failed = [
      platRes.status === 'rejected' && 'learner stats',
      contentRes.status === 'rejected' && 'question bank stats',
      covRes.status === 'rejected' && 'topic coverage',
      targetRes.status === 'rejected' && 'university targets',
    ].filter(Boolean);
    if (failed.length) setError(`Unable to load ${failed.join(', ')}.`);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // once the first load has finished, a section with no data is one that failed: show it with dashes
  const settled = targetState !== 'loading';
  const lowestTopics = coverage ? coverage.topics.slice(0, 12) : [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Platform stats &amp; bank readiness</h1>
          <p className="text-xs text-[#5C5650]">
            Live learner growth, approved question inventory, low-coverage syllabus topics, and university target demand.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="min-h-10 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-bold text-[#1A1715] hover:bg-[#F7F5F2] disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh Stats'}
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      {(platform || settled) && (
        <section className="space-y-2">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#5C5650]">Learners &amp; engagement</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Registered learners', platform?.learners, 'Verified accounts'],
              ['New last 7 days', platform?.new_7d, 'Recent signups'],
              ['Onboarded profiles', platform?.onboarded, 'Targets selected'],
              ['Guest sessions', platform?.guests, 'Anonymous previews'],
              ['Open support', platform?.open_support, 'Pending learner tickets'],
              ['Suspended', platform?.suspended, 'Flagged accounts'],
            ].map(([label, val, sub]) => (
              <div key={String(label)} className="rounded-2xl border border-[#E2DED8] bg-white px-4 py-3.5">
                <dt className="text-xs text-[#7A736B]">{label}</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold text-[#1A1715]">{val == null ? '—' : Number(val).toLocaleString()}</dd>
                <div className="mt-0.5 text-[11px] text-[#5C5650]">{sub}</div>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(content || settled) && (
        <section className="space-y-2">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#5C5650]">Question bank &amp; exam inventory</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ['Live approved MCQs', content?.live_questions, 'Ready for exams'],
              ['Total bank questions', content?.total_questions, 'Including drafts'],
              ['Pending review', content?.in_review, 'Awaiting moderation'],
              ['Active / scheduled exams', content?.active_exams, 'Open or upcoming'],
              ['Draft exams', content?.draft_exams, 'Awaiting publish'],
            ].map(([label, val, sub]) => (
              <div key={String(label)} className="rounded-2xl border border-[#E2DED8] bg-white px-4 py-3.5">
                <dt className="text-xs text-[#7A736B]">{label}</dt>
                <dd className="mt-1 font-display text-2xl font-extrabold text-[#542747]">{val == null ? '—' : Number(val).toLocaleString()}</dd>
                <div className="mt-0.5 text-[11px] text-[#5C5650]">{sub}</div>
              </div>
            ))}
          </dl>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {(content || settled) && (
          <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
            <header className="border-b border-[#E2DED8] px-5 py-3.5">
              <h2 className="font-display text-sm font-bold text-[#1A1715]">Subject bank breakdown</h2>
              <p className="text-[11px] text-[#5C5650]">Live approved vs total authored questions per subject</p>
            </header>
            <div className="divide-y divide-[#E2DED8]">
              {!content?.subjects.length && <p className="p-5 text-xs text-[#7A736B]">{emptyMessage(content ? 'ready' : 'failed', 'subjects', 'No subjects found.')}</p>}
              {content?.subjects.map((sub) => {
                const ratio = sub.total > 0 ? Math.round((sub.live / sub.total) * 100) : 0;
                return (
                  <div key={sub.code} className="space-y-1.5 px-5 py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1A1715]">
                        {sub.name} <span className="font-mono text-[10px] text-[#7A736B]">({sub.code})</span>
                      </span>
                      <span className="font-semibold text-[#5C5650]">
                        {sub.live} live / {sub.total} total ({ratio}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F1ECE6]">
                      <div className="h-full rounded-full bg-[#FF7A36]" style={{ width: `${Math.min(100, ratio)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
          <header className="border-b border-[#E2DED8] px-5 py-3.5">
            <h2 className="font-display text-sm font-bold text-[#1A1715]">University target demand</h2>
            <p className="text-[11px] text-[#5C5650]">Students preparing for each institution</p>
          </header>
          <div className="divide-y divide-[#E2DED8]">
            {targets.length === 0 && (
              <p className="p-5 text-xs text-[#7A736B]">{emptyMessage(targetState, 'university targets', 'No learner target metrics returned for this role yet.')}</p>
            )}
            {targets.map((row) => (
              <div key={row.institution_code} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <span className="font-bold text-[#1A1715]">{row.institution_code}</span>
                  <span className="ml-2 rounded-md bg-[#F7F5F2] px-2 py-0.5 text-[10px] capitalize text-[#5C5650]">
                    {row.institution_kind.replaceAll('_', ' ')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-[#542747]">{row.learners} learners</span>
                  <span className="ml-2 text-[11px] text-[#7A736B]">({row.first_choice} first-choice)</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {(coverage || settled) && (
        <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DED8] px-5 py-3.5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#1A1715]">Lowest-coverage syllabus topics</h2>
              <p className="text-[11px] text-[#5C5650]">
                {coverage ? `${coverage.emptyTopics} topics currently have 0 approved MCQs` : emptyMessage('failed', 'topic coverage', '')}
              </p>
            </div>
          </header>
          <div className="grid divide-y divide-[#E2DED8] sm:grid-cols-2 sm:divide-y-0">
            {lowestTopics.map((topic) => (
              <div key={topic.topic_id} className="flex items-center justify-between gap-3 border-b border-[#E2DED8] px-5 py-3 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-[#1A1715]">{topic.topic_name}</div>
                  <div className="truncate text-[11px] text-[#5C5650]">
                    {topic.subject_name || topic.subject_code} · {topic.chapter_name || topic.chapter_code}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    topic.approved === 0
                      ? 'bg-rose-50 text-rose-700'
                      : topic.approved < 5
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-[#EFFCF9] text-[#115E59]'
                  }`}
                >
                  {topic.approved} approved
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
