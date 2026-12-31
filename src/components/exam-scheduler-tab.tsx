'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import {
  StaffPortalApi,
  type BlueprintItem,
  type CatalogInstitutionItem,
  type ExamCategoryItem,
  type ManagementExamItem,
} from '../lib/staff-portal-api';
import type { CurriculumSubject } from '../lib/paper-plan';
import { ExamBuilder } from './exam-builder';
import { RecurringSchedulesPanel } from './recurring-schedules-panel';

interface ExamSchedulerTabProps {
  token: string;
}

export const ExamSchedulerTab: React.FC<ExamSchedulerTabProps> = ({ token }) => {
  const [subView, setSubView] = useState<'builder' | 'recurring'>('builder');
  const [exams, setExams] = useState<ManagementExamItem[]>([]);
  const [categories, setCategories] = useState<ExamCategoryItem[]>([]);
  const [institutions, setInstitutions] = useState<CatalogInstitutionItem[]>([]);
  const [blueprints, setBlueprints] = useState<BlueprintItem[]>([]);
  const [curriculum, setCurriculum] = useState<CurriculumSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [examState, setExamState] = useState<LoadState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [exRes, catRes, instRes, bpRes, covRes] = await Promise.allSettled([
      StaffPortalApi.listManagementExams(token, 50),
      StaffPortalApi.listExamCategories(token),
      StaffPortalApi.listCatalogInstitutions(token),
      StaffPortalApi.listBlueprints(token),
      StaffPortalApi.getCurriculum(token),
    ]);

    if (exRes.status === 'fulfilled') setExams(exRes.value.exams);
    setExamState(exRes.status === 'fulfilled' ? 'ready' : afterFailure);
    if (catRes.status === 'fulfilled') setCategories(catRes.value.categories);
    if (instRes.status === 'fulfilled') setInstitutions(instRes.value.institutions);
    if (bpRes.status === 'fulfilled') setBlueprints(bpRes.value.items);
    if (covRes.status === 'fulfilled') setCurriculum(covRes.value.subjects ?? []);

    const failed = [
      exRes.status === 'rejected' && 'exams',
      catRes.status === 'rejected' && 'categories',
      instRes.status === 'rejected' && 'universities',
      bpRes.status === 'rejected' && 'blueprints',
      covRes.status === 'rejected' && 'topics',
    ].filter(Boolean);
    if (failed.length) setError(`Unable to load ${failed.join(', ')}.`);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePublish = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await StaffPortalApi.publishManagementExam(token, id);
      setNotice(`Published exam with ${res.items} locked questions.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish exam.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Exam scheduler</h1>
          <p className="text-xs text-[#5C5650]">
            Make a model test, or a test on one paper, subject, chapter or topic. Suggestions fill in the rest.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('builder')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold ${
              subView === 'builder' ? 'bg-[#542747] text-white' : 'border border-[#E2DED8] bg-white text-[#1A1715] hover:bg-[#F7F5F2]'
            }`}
          >
            One-off Exam Builder
          </button>
          <button
            type="button"
            onClick={() => setSubView('recurring')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold ${
              subView === 'recurring' ? 'bg-[#FF7A36] text-white' : 'border border-[#E2DED8] bg-white text-[#1A1715] hover:bg-[#F7F5F2]'
            }`}
          >
            Recurring Schedules &amp; Calendar
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="min-h-11 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-bold text-[#1A1715] hover:bg-[#F7F5F2] disabled:opacity-50"
          >
            {loading ? 'Loading…' : 'Refresh Exams'}
          </button>
        </div>
      </header>

      {subView === 'recurring' ? (
        <RecurringSchedulesPanel
          token={token}
          categories={categories}
          blueprints={blueprints}
          institutions={institutions}
        />
      ) : (
        <>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-2 text-xs font-semibold text-[#115E59]">
          {notice}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ExamBuilder
          token={token}
          categories={categories}
          institutions={institutions}
          blueprints={blueprints}
          curriculum={curriculum}
          onSaved={async (text) => { setNotice(text); await loadAll(); }}
        />

        <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
          <header className="border-b border-[#E2DED8] px-5 py-3.5">
            <h2 className="font-display text-sm font-bold text-[#1A1715]">Scheduled &amp; draft exams ({shown(examState, exams.length)})</h2>
            <p className="text-[11px] text-[#5C5650]">Publish drafts once questions are ready</p>
          </header>
          <ul className="max-h-[42rem] divide-y divide-[#E2DED8] overflow-y-auto">
            {exams.length === 0 && (
              <li className="p-6 text-center text-xs text-[#7A736B]">{emptyMessage(examState, 'exams', 'No exams scheduled yet.')}</li>
            )}
            {exams.map((ex) => (
              <li key={ex.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#1A1715]">{ex.title}</div>
                    <div className="truncate font-mono text-[10px] text-[#7A736B]">
                      {ex.slug} · {ex.institution_code || 'General'}
                      {ex.blueprint_code ? ` · ${ex.blueprint_code}` : ''}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      ex.status === 'live'
                        ? 'bg-[#EFFCF9] text-[#115E59]'
                        : ex.status === 'scheduled'
                          ? 'bg-[#FFF4ED] text-[#C2410C]'
                          : 'bg-[#F7F5F2] text-[#5C5650]'
                    }`}
                  >
                    {ex.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C5650]">
                  <span>
                    {Math.round(ex.duration_sec / 60)} min · {ex.question_count ?? '—'} questions ·{' '}
                    {new Date(ex.opens_at).toLocaleDateString()}
                  </span>
                  {ex.status === 'draft' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePublish(ex.id)}
                      className="rounded-lg bg-[#2E1426] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#542747] disabled:opacity-50"
                    >
                      Publish Now
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
        </>
      )}
    </div>
  );
};
