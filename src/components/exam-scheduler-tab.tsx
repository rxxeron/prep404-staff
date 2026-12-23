'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import {
  StaffPortalApi,
  type BlueprintItem,
  type CatalogInstitutionItem,
  type ExamCategoryItem,
  type ManagementExamItem,
  type TopicCoverageItem,
} from '../lib/staff-portal-api';
import { RecurringSchedulesPanel } from './recurring-schedules-panel';

interface ExamSchedulerTabProps {
  token: string;
}

function defaultWindowValues(): { opensAt: string; closesAt: string } {
  const start = new Date(Date.now() + 60 * 60 * 1000);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return { opensAt: toLocalInput(start), closesAt: toLocalInput(end) };
}

export const ExamSchedulerTab: React.FC<ExamSchedulerTabProps> = ({ token }) => {
  const [subView, setSubView] = useState<'builder' | 'recurring'>('builder');
  const [exams, setExams] = useState<ManagementExamItem[]>([]);
  const [categories, setCategories] = useState<ExamCategoryItem[]>([]);
  const [institutions, setInstitutions] = useState<CatalogInstitutionItem[]>([]);
  const [blueprints, setBlueprints] = useState<BlueprintItem[]>([]);
  const [topics, setTopics] = useState<TopicCoverageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [examState, setExamState] = useState<LoadState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const initialDates = defaultWindowValues();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [categorySlug, setCategorySlug] = useState('university_mock');
  const [institutionCode, setInstitutionCode] = useState('');
  const [unitCode, setUnitCode] = useState('');
  const [mode, setMode] = useState<'topics' | 'blueprint'>('topics');
  const [blueprintCode, setBlueprintCode] = useState('');
  const [selectedTopicIds, setSelectedTopicIds] = useState<number[]>([]);
  const [topicFilterSubject, setTopicFilterSubject] = useState('all');
  const [topicFilterPaper, setTopicFilterPaper] = useState<'all' | '1' | '2'>('all');
  const [topicSearch, setTopicSearch] = useState('');
  const [questionCount, setQuestionCount] = useState(25);
  const [opensAt, setOpensAt] = useState(initialDates.opensAt);
  const [closesAt, setClosesAt] = useState(initialDates.closesAt);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [marksPerCorrect, setMarksPerCorrect] = useState(1);
  const [negativeMark, setNegativeMark] = useState(0.25);
  const [publishImmediately, setPublishImmediately] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [exRes, catRes, instRes, bpRes, covRes] = await Promise.allSettled([
      StaffPortalApi.listManagementExams(token, 50),
      StaffPortalApi.listExamCategories(token),
      StaffPortalApi.listCatalogInstitutions(token),
      StaffPortalApi.listBlueprints(token),
      StaffPortalApi.getTopicCoverage(token),
    ]);

    if (exRes.status === 'fulfilled') setExams(exRes.value.exams);
    setExamState(exRes.status === 'fulfilled' ? 'ready' : afterFailure);
    if (catRes.status === 'fulfilled') {
      setCategories(catRes.value.categories);
      if (catRes.value.categories[0]) {
        setCategorySlug((prev) =>
          catRes.value.categories.some((c) => c.slug === prev) ? prev : catRes.value.categories[0].slug,
        );
      }
    }
    if (instRes.status === 'fulfilled') setInstitutions(instRes.value.institutions);
    if (bpRes.status === 'fulfilled') {
      setBlueprints(bpRes.value.items);
      if (bpRes.value.items[0] && !blueprintCode) setBlueprintCode(bpRes.value.items[0].code);
    }
    if (covRes.status === 'fulfilled') setTopics(covRes.value.topics);

    const failed = [
      exRes.status === 'rejected' && 'exams',
      catRes.status === 'rejected' && 'categories',
      instRes.status === 'rejected' && 'universities',
      bpRes.status === 'rejected' && 'blueprints',
      covRes.status === 'rejected' && 'topics',
    ].filter(Boolean);
    if (failed.length) setError(`Unable to load ${failed.join(', ')}.`);
    setLoading(false);
  }, [token, blueprintCode]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const subjectOptions = Array.from(
    new Map(topics.map((t) => [t.subject_code, t.subject_name || t.subject_code])).entries(),
  );

  const visibleTopics = topics.filter((t) => {
    if (topicFilterSubject !== 'all' && t.subject_code !== topicFilterSubject) return false;
    if (topicFilterPaper !== 'all' && String(t.paper ?? '') !== topicFilterPaper) return false;
    const q = topicSearch.trim().toLowerCase();
    return (
      !q ||
      t.topic_name.toLowerCase().includes(q) ||
      (t.chapter_name || '').toLowerCase().includes(q) ||
      t.subject_code.toLowerCase().includes(q)
    );
  });

  const chapterGroups = Array.from(
    visibleTopics
      .reduce((map, t) => {
        const key = `${t.subject_code}::${t.paper ?? 0}::${t.chapter_id ?? t.chapter_code}`;
        const existing = map.get(key);
        if (existing) {
          existing.topics.push(t);
        } else {
          map.set(key, {
            key,
            subjectName: t.subject_name || t.subject_code,
            paper: t.paper ?? null,
            chapterName: t.chapter_name || t.chapter_code || 'General',
            topics: [t],
          });
        }
        return map;
      }, new Map<string, { key: string; subjectName: string; paper: number | null; chapterName: string; topics: TopicCoverageItem[] }>())
      .values(),
  );

  const toggleChapterTopics = (chapterTopics: TopicCoverageItem[]) => {
    const ids = chapterTopics.map((t) => t.topic_id);
    const allSelected = ids.every((id) => selectedTopicIds.includes(id));
    setSelectedTopicIds((prev) =>
      allSelected
        ? prev.filter((id) => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids])),
    );
  };

  const selectedApprovedTotal = topics
    .filter((t) => selectedTopicIds.includes(t.topic_id))
    .reduce((sum, t) => sum + Number(t.approved || 0), 0);

  const activeInst = institutions.find((i) => i.code === institutionCode) ?? null;

  const toggleTopic = (topicId: number) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId],
    );
  };

  const handleTitleChange = (next: string) => {
    setTitle(next);
    if (!slug.trim() || slug === title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) {
      setSlug(
        next
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48),
      );
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!opensAt || !closesAt || new Date(closesAt) <= new Date(opensAt)) {
      setError('Exam close time must be after open time.');
      return;
    }

    if (mode === 'topics' && selectedTopicIds.length === 0) {
      setError('Select at least one syllabus topic to curate questions from.');
      return;
    }

    if (mode === 'blueprint' && !blueprintCode) {
      setError('Select a blueprint for blueprint-based scheduling.');
      return;
    }

    setBusy(true);
    try {
      const cleanSlug = (
        slug.trim() ||
        title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
      ).slice(0, 60);

      const created = await StaffPortalApi.createManagementExam(token, {
        slug: cleanSlug,
        title: title.trim(),
        categorySlug,
        institutionCode: institutionCode || undefined,
        unitCode: unitCode || undefined,
        opensAt: new Date(opensAt).toISOString(),
        closesAt: new Date(closesAt).toISOString(),
        durationSec: Math.max(60, Math.round(durationMinutes * 60)),
        marksPerCorrect,
        negativeMark,
        shuffleOptions: true,
        isPublic: true,
        ...(mode === 'blueprint'
          ? { blueprintCode }
          : { topicIds: selectedTopicIds, questionCount }),
      });

      if (publishImmediately) {
        const pub = await StaffPortalApi.publishManagementExam(token, created.id);
        setNotice(`Scheduled and published exam "${title.trim()}" with ${pub.items} questions!`);
      } else {
        setNotice(`Created draft exam "${title.trim()}". Publish when ready.`);
      }

      setTitle('');
      setSlug('');
      setSelectedTopicIds([]);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create scheduled exam.');
    } finally {
      setBusy(false);
    }
  };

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
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Exam scheduler &amp; topic curation</h1>
          <p className="text-xs text-[#5C5650]">
            Curate exact syllabus topics or select an approved university blueprint to schedule and publish live admission exams.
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
        <form onSubmit={handleCreateExam} className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-[#E2DED8] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DED8] pb-3">
            <h2 className="font-display text-base font-bold text-[#1A1715]">Schedule New Exam</h2>
            <div className="inline-flex rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('topics')}
                className={`rounded-lg px-3 py-1.5 ${mode === 'topics' ? 'bg-[#FF7A36] text-white' : 'text-[#5C5650]'}`}
              >
                Curate by Topics
              </button>
              <button
                type="button"
                onClick={() => setMode('blueprint')}
                className={`rounded-lg px-3 py-1.5 ${mode === 'blueprint' ? 'bg-[#FF7A36] text-white' : 'text-[#5C5650]'}`}
              >
                From Blueprint
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#5C5650]">
              Exam Title *
              <input
                required
                minLength={3}
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="NSU Spring 2027 Physics & Math Mock #1"
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              />
            </label>
            <label className="text-xs font-semibold text-[#5C5650]">
              URL Slug *
              <input
                required
                pattern="^[a-z0-9-]+$"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="nsu-spring-27-mock-1"
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 font-mono text-xs text-[#1A1715]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-[#5C5650]">
              Category
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              >
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#5C5650]">
              University (optional)
              <select
                value={institutionCode}
                onChange={(e) => {
                  setInstitutionCode(e.target.value);
                  setUnitCode('');
                }}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              >
                <option value="">General / All Universities</option>
                {institutions.map((i) => (
                  <option key={i.code} value={i.code}>
                    {i.name} ({i.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#5C5650]">
              Unit (optional)
              <select
                value={unitCode}
                disabled={!activeInst}
                onChange={(e) => setUnitCode(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715] disabled:opacity-50"
              >
                <option value="">Any unit</option>
                {(activeInst?.units || []).map((u) => (
                  <option key={u.code} value={u.code}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            <label className="col-span-2 text-xs font-semibold text-[#5C5650]">
              Opens At *
              <input
                type="datetime-local"
                required
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            <label className="col-span-2 text-xs font-semibold text-[#5C5650]">
              Closes At *
              <input
                type="datetime-local"
                required
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            <label className="text-xs font-semibold text-[#5C5650]">
              Duration (min)
              <input
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-[#5C5650]">
              Marks / Correct
              <input
                type="number"
                step="0.25"
                min={0.25}
                value={marksPerCorrect}
                onChange={(e) => setMarksPerCorrect(Number(e.target.value) || 1)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            <label className="text-xs font-semibold text-[#5C5650]">
              Negative Mark
              <input
                type="number"
                step="0.05"
                min={0}
                value={negativeMark}
                onChange={(e) => setNegativeMark(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            {mode === 'topics' && (
              <label className="text-xs font-semibold text-[#5C5650]">
                Questions to Draw
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value) || 10)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                />
              </label>
            )}
          </div>

          {mode === 'blueprint' ? (
            <div className="rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3.5 space-y-2">
              <label className="block text-xs font-bold text-[#1A1715]">
                Select Exam Blueprint
                <select
                  value={blueprintCode}
                  onChange={(e) => setBlueprintCode(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-xs text-[#1A1715]"
                >
                  <option value="">Choose blueprint…</option>
                  {blueprints.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name} ({b.code}){b.semester ? ` · ${b.semester}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#1A1715]">Curate Syllabus Topics</div>
                  <div className="text-[11px] text-[#5C5650]">
                    Selected: <strong>{selectedTopicIds.length}</strong> topic(s) ·{' '}
                    <strong className={selectedApprovedTotal < questionCount ? 'text-amber-800' : 'text-[#115E59]'}>
                      {selectedApprovedTotal} approved questions available
                    </strong>
                  </div>
                </div>
                {selectedTopicIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTopicIds([])}
                    className="text-[11px] font-bold text-rose-700 hover:underline"
                  >
                    Clear topics
                  </button>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={topicFilterSubject}
                  onChange={(e) => {
                    setTopicFilterSubject(e.target.value);
                    setTopicFilterPaper('all');
                  }}
                  className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                >
                  <option value="all">All Subjects</option>
                  {subjectOptions.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  value={topicFilterPaper}
                  onChange={(e) => setTopicFilterPaper(e.target.value as 'all' | '1' | '2')}
                  className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                >
                  <option value="all">All Papers</option>
                  <option value="1">1st Paper</option>
                  <option value="2">2nd Paper</option>
                </select>
                <input
                  value={topicSearch}
                  onChange={(e) => setTopicSearch(e.target.value)}
                  placeholder="Filter topic or chapter..."
                  className="h-9 rounded-xl border border-[#E2DED8] bg-white px-3 text-xs text-[#1A1715]"
                />
              </div>

              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {chapterGroups.map((group) => {
                  const allChecked = group.topics.every((t) => selectedTopicIds.includes(t.topic_id));
                  const chapterApproved = group.topics.reduce((sum, t) => sum + Number(t.approved || 0), 0);
                  return (
                    <div key={group.key} className="rounded-xl border border-[#E2DED8] bg-white p-2.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE8] pb-2">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs font-bold text-[#1A1715]">
                          <input
                            type="checkbox"
                            checked={allChecked}
                            onChange={() => toggleChapterTopics(group.topics)}
                            className="shrink-0 accent-[#542747]"
                          />
                          <span className="min-w-0 truncate">{group.chapterName}</span>
                        </label>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          {topicFilterSubject === 'all' && (
                            <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 font-semibold text-[#5C5650]">
                              {group.subjectName}
                            </span>
                          )}
                          {group.paper && (
                            <span className="rounded-full bg-[#FBF4F8] px-2 py-0.5 font-bold text-[#542747]">
                              {group.paper === 1 ? '1st Paper' : '2nd Paper'}
                            </span>
                          )}
                          <span className="rounded-full bg-[#EFFCF9] px-2 py-0.5 font-bold text-[#115E59]">
                            {chapterApproved} Qs
                          </span>
                        </div>
                      </div>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {group.topics.map((t) => {
                          const checked = selectedTopicIds.includes(t.topic_id);
                          return (
                            <label
                              key={t.topic_id}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                                checked
                                  ? 'border-[#FF7A36] bg-[#FFF4ED] text-[#1A1715]'
                                  : 'border-[#EFECE8] bg-[#FAF9F7] text-[#5C5650] hover:border-[#C4B5C0]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleTopic(t.topic_id)}
                                  className="accent-[#FF7A36]"
                                />
                                <span className="truncate font-semibold text-[#1A1715]">{t.topic_name}</span>
                              </span>
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  t.approved === 0 ? 'bg-rose-50 text-rose-700' : 'bg-[#EFFCF9] text-[#115E59]'
                                }`}
                              >
                                {t.approved}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1A1715]">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
                className="accent-[#FF7A36]"
              />
              Publish immediately (lock live question pool)
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-10 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50"
            >
              {publishImmediately ? 'Schedule & Publish Exam' : 'Save Exam Draft'}
            </button>
          </div>
        </form>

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
