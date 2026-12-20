'use client';

import { emptyMessage, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import {
  StaffPortalApi,
  type PassageItem,
  type PassageKind,
  type QuestionSetInput,
  type QuestionSetSummary,
  type QuestionSourceKind,
} from '../lib/staff-portal-api';

const SOURCE_LABEL: Record<QuestionSourceKind, string> = {
  model_test: 'Model test',
  past_paper: 'Past paper',
  book: 'Book',
  original: 'Original',
};

const STATUS_STYLE: Record<QuestionSetSummary['status'], string> = {
  draft: 'border-amber-300 bg-amber-50 text-amber-800',
  ready: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  retired: 'border-[#E6E0D8] bg-[#FAF8F5] text-[#6B635B]',
};

const inputCls =
  'h-11 w-full rounded-xl border border-[#E6E0D8] bg-white px-3 text-sm text-[#1A1715] placeholder:text-[#9A9188] focus:border-[#FF7A36] focus:outline-none focus:ring-2 focus:ring-[#FF7A36]/20';
const labelCls = 'mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#6B635B]';
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

interface SectionDraft {
  code: string;
  title: string;
  subjectCode: string;
  questionIds: string;
}

interface SetDraft {
  code: string;
  title: string;
  institutionCode: string;
  sourceKind: QuestionSourceKind;
  examYear: string;
  session: '' | 'spring' | 'summer' | 'fall';
  edition: string;
  blueprintCode: string;
  status: QuestionSetSummary['status'];
  sections: SectionDraft[];
}

const emptySet = (): SetDraft => ({
  code: '',
  title: '',
  institutionCode: 'BRACU',
  sourceKind: 'model_test',
  examYear: '',
  session: '',
  edition: '',
  blueprintCode: '',
  status: 'draft',
  sections: [{ code: 'english_language', title: 'Section A : English Language', subjectCode: 'english', questionIds: '' }],
});

export function QuestionSetsTab({ token }: { token: string }) {
  const [sets, setSets] = useState<QuestionSetSummary[]>([]);
  const [passages, setPassages] = useState<PassageItem[]>([]);
  const [instFilter, setInstFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<'' | QuestionSourceKind>('');
  const [draft, setDraft] = useState<SetDraft | null>(null);
  const [examFor, setExamFor] = useState<QuestionSetSummary | null>(null);
  const [exam, setExam] = useState({ slug: '', categorySlug: 'weekly_mock', durationMin: '60' });
  const [passageOpen, setPassageOpen] = useState(false);
  const [passage, setPassage] = useState({
    kind: 'cloze' as PassageKind,
    title: '',
    instructions: '',
    body: '',
    wordBox: '',
    subjectCode: 'english',
  });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [listState, setListState] = useState<LoadState>('loading');
  const listReqRef = React.useRef(0);
  // a save can finish after the filter changed, so it reloads through the latest callback
  const loadRef = React.useRef<() => Promise<void>>(async () => {});

  const load = useCallback(async () => {
    const reqId = ++listReqRef.current;
    setLoading(true);
    setError(null);
    try {
      const [setsRes, passagesRes] = await Promise.all([
        StaffPortalApi.listQuestionSets(token, {
          institution: instFilter.trim() || undefined,
          sourceKind: kindFilter || undefined,
        }),
        StaffPortalApi.listPassages(token),
      ]);
      if (listReqRef.current !== reqId) return;
      setSets(setsRes.items || []);
      setListState('ready');
      setPassages(passagesRes.items || []);
    } catch (err: any) {
      if (listReqRef.current !== reqId) return;
      setSets([]);
      setListState('failed');
      setError(err?.message || 'Unable to load model tests & passages');
    } finally {
      if (listReqRef.current === reqId) setLoading(false);
    }
  }, [token, instFilter, kindFilter]);

  useEffect(() => {
    loadRef.current = load;
    void load();
  }, [load]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await fn());
    } catch (err: any) {
      setError(err?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const saveSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const body: QuestionSetInput = {
      title: draft.title.trim(),
      institutionCode: draft.institutionCode.trim().toUpperCase(),
      sourceKind: draft.sourceKind,
      examYear: draft.examYear ? Number(draft.examYear) : null,
      session: draft.session || null,
      edition: draft.edition.trim() || null,
      blueprintCode: draft.blueprintCode.trim() || null,
      status: draft.status,
      sections: draft.sections.map((s) => ({
        code: s.code.trim(),
        title: s.title.trim(),
        subjectCode: s.subjectCode.trim() || null,
        questionIds: s.questionIds.match(UUID_RE) ?? [],
      })),
    };
    const empty = body.sections.find((s) => s.questionIds.length === 0);
    if (empty) {
      setError(`Section "${empty.title || empty.code}" has no valid question UUIDs`);
      return;
    }
    void run(async () => {
      const r = await StaffPortalApi.saveQuestionSet(token, draft.code.trim(), body);
      setDraft(null);
      await loadRef.current();
      return `Saved set "${r.code}" with ${r.questionCount} questions.`;
    });
  };

  const makeExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examFor) return;
    void run(async () => {
      const r = await StaffPortalApi.createExamFromSet(token, examFor.code, {
        slug: exam.slug.trim(),
        categorySlug: exam.categorySlug.trim(),
        durationSec: Math.round(Number(exam.durationMin) * 60),
      });
      setExamFor(null);
      return `Draft exam "${exam.slug}" created (${r.itemCount} approved questions). Publish it from Exam Scheduler.`;
    });
  };

  const savePassage = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await StaffPortalApi.createPassage(token, {
        kind: passage.kind,
        title: passage.title.trim() || undefined,
        instructions: passage.instructions.trim() || undefined,
        body: passage.body.trim(),
        wordBox: passage.wordBox
          .split(/[,\n]/)
          .map((w) => w.trim())
          .filter(Boolean),
        subjectCode: passage.subjectCode.trim() || undefined,
      });
      setPassageOpen(false);
      setPassage({ kind: 'cloze', title: '', instructions: '', body: '', wordBox: '', subjectCode: 'english' });
      await loadRef.current();
      return `Passage saved (${r.id}). Use this ID on each linked question.`;
    });
  };

  const editSection = (i: number, patch: Partial<SectionDraft>) =>
    setDraft((d) => d && { ...d, sections: d.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const openEditSet = (s: QuestionSetSummary) => {
    setDraft({
      code: s.code,
      title: s.title,
      institutionCode: s.institution_code,
      sourceKind: s.source_kind,
      examYear: s.exam_year ? String(s.exam_year) : '',
      session: s.session || '',
      edition: s.edition || '',
      blueprintCode: s.blueprint_code || '',
      status: s.status,
      sections:
        Array.isArray(s.sections) && s.sections.length > 0
          ? s.sections.map((sec) => ({
              code: sec.code,
              title: sec.title,
              subjectCode: sec.subjectCode || '',
              questionIds: (sec.questionIds || []).join('\n'),
            }))
          : [{ code: 'section_a', title: 'Section A', subjectCode: '', questionIds: '' }],
    });
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#1A1715]">Model Tests &amp; Past Papers</h1>
          <p className="mt-1 text-sm text-[#6B635B]">
            Assemble printed past papers and model tests section by section, attach shared reading/cloze passages, and turn ready sets into draft exams in one click.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPassageOpen((v) => !v)}
            className="min-h-11 rounded-xl border border-[#E6E0D8] bg-white px-4 text-xs font-bold text-[#1A1715] hover:bg-[#FAF8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {passageOpen ? 'Close passage form' : '+ New passage'}
          </button>
          <button
            type="button"
            onClick={() => setDraft(emptySet())}
            className="min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            + New set
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 break-all">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <input
          aria-label="Institution code"
          placeholder="Institution (e.g. BRACU, DU)"
          value={instFilter}
          onChange={(e) => setInstFilter(e.target.value.toUpperCase())}
          className={`${inputCls} max-w-[220px]`}
        />
        <select
          aria-label="Source kind"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as '' | QuestionSourceKind)}
          className={`${inputCls} max-w-[200px]`}
        >
          <option value="">All sources</option>
          {Object.entries(SOURCE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#EBE6DE] bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#EBE6DE] bg-[#FAF8F5] text-[11px] uppercase tracking-wide text-[#6B635B]">
            <tr>
              <th className="px-4 py-3">Set</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Questions</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#6B635B]">
                  Loading question sets…
                </td>
              </tr>
            )}
            {!loading && sets.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#6B635B]">
                  {emptyMessage(listState, 'model tests and past papers', 'No model tests or past papers yet. Click “+ New set” to create one.')}
                </td>
              </tr>
            )}
            {!loading &&
              sets.map((s) => {
                const allApproved = s.question_count > 0 && s.approved_count === s.question_count;
                return (
                  <tr key={s.code} className="border-t border-[#F1EDE7]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1A1715]">{s.title}</div>
                      <div className="text-xs text-[#6B635B]">
                        {s.code} · {s.institution_code}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#3B3632]">
                      {SOURCE_LABEL[s.source_kind]}
                      {s.exam_year ? ` · ${s.exam_year}` : ''}
                      {s.session ? ` ${s.session}` : ''}
                      {s.edition ? <div className="text-xs text-[#6B635B]">{s.edition}</div> : null}
                    </td>
                    <td className="px-4 py-3">
                      <span className={allApproved ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                        {s.approved_count}/{s.question_count}
                      </span>{' '}
                      <span className="text-xs text-[#6B635B]">approved</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[s.status]}`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditSet(s)}
                          className="min-h-11 rounded-xl border border-[#E6E0D8] px-3 text-xs font-bold text-[#3B3632] hover:bg-[#FAF8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={s.status !== 'ready' || !allApproved}
                          title={
                            s.status !== 'ready'
                              ? 'Mark the set ready first'
                              : !allApproved
                                ? 'Every question must be approved first'
                                : undefined
                          }
                          onClick={() => {
                            setExamFor(s);
                            setExam({ slug: s.code, categorySlug: 'weekly_mock', durationMin: '60' });
                          }}
                          className="min-h-11 rounded-xl bg-[#FF7A36]/15 px-3.5 text-xs font-bold text-[#C85315] hover:bg-[#FF7A36]/25 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Make exam
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {draft && (
        <form onSubmit={saveSet} className="space-y-4 rounded-2xl border border-[#EBE6DE] bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#1A1715]">Question Set Editor</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Code</label>
              <input
                required
                pattern="[a-z0-9][a-z0-9_\-]{1,62}"
                placeholder="bracu-mt-01"
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value.toLowerCase() })}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Title</label>
              <input
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="BRAC University Admission Model Test 01"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Institution</label>
              <input
                required
                value={draft.institutionCode}
                onChange={(e) => setDraft({ ...draft, institutionCode: e.target.value.toUpperCase() })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Source</label>
              <select
                value={draft.sourceKind}
                onChange={(e) => setDraft({ ...draft, sourceKind: e.target.value as QuestionSourceKind })}
                className={inputCls}
              >
                {Object.entries(SOURCE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as QuestionSetSummary['status'] })}
                className={inputCls}
              >
                <option value="draft">Draft</option>
                <option value="ready">Ready</option>
                <option value="retired">Retired</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Year</label>
              <input
                type="number"
                min={1990}
                max={2100}
                value={draft.examYear}
                onChange={(e) => setDraft({ ...draft, examYear: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Semester</label>
              <select
                value={draft.session}
                onChange={(e) => setDraft({ ...draft, session: e.target.value as '' | 'spring' | 'summer' | 'fall' })}
                className={inputCls}
              >
                <option value="">—</option>
                <option value="spring">Spring</option>
                <option value="summer">Summer</option>
                <option value="fall">Fall</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Edition</label>
              <input
                value={draft.edition}
                onChange={(e) => setDraft({ ...draft, edition: e.target.value })}
                placeholder="7th Edition, 2025"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-3">
              <label className={labelCls}>Blueprint code (optional)</label>
              <input
                value={draft.blueprintCode}
                onChange={(e) => setDraft({ ...draft, blueprintCode: e.target.value })}
                placeholder="bracu-gen"
                className={inputCls}
              />
            </div>
          </div>

          <div className="space-y-3">
            {draft.sections.map((s, i) => (
              <div key={i} className="rounded-xl border border-[#EBE6DE] bg-[#FAF8F5] p-3.5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className={labelCls}>Section code</label>
                    <input
                      required
                      pattern="[a-z0-9_]{1,40}"
                      value={s.code}
                      onChange={(e) => editSection(i, { code: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Title</label>
                    <input
                      required
                      value={s.title}
                      onChange={(e) => editSection(i, { title: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Subject code</label>
                    <input
                      value={s.subjectCode}
                      onChange={(e) => editSection(i, { subjectCode: e.target.value })}
                      placeholder="english, math, physics"
                      className={inputCls}
                    />
                  </div>
                </div>
                <label className={`${labelCls} mt-3`}>
                  Question UUIDs in printed order ({(s.questionIds.match(UUID_RE) ?? []).length} found)
                </label>
                <textarea
                  rows={3}
                  value={s.questionIds}
                  onChange={(e) => editSection(i, { questionIds: e.target.value })}
                  placeholder="Paste question UUIDs from the bank, one per line or comma-separated"
                  className={`${inputCls} h-auto py-2 font-mono text-xs`}
                />
                {draft.sections.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, j) => j !== i) })}
                    className="mt-2 min-h-11 rounded-lg px-2 text-xs font-semibold text-rose-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  >
                    Remove section
                  </button>
                )}
              </div>
            ))}
            {draft.sections.length < 12 && (
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    sections: [...draft.sections, { code: '', title: '', subjectCode: '', questionIds: '' }],
                  })
                }
                className="min-h-11 rounded-lg px-2 text-xs font-bold text-[#C85315] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                + Add section
              </button>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="min-h-11 rounded-xl border border-[#E6E0D8] px-4 text-xs font-bold text-[#3B3632] hover:bg-[#FAF8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {busy ? 'Saving…' : 'Save set'}
            </button>
          </div>
        </form>
      )}

      {examFor && (
        <form onSubmit={makeExam} className="space-y-4 rounded-2xl border border-[#EBE6DE] bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#1A1715]">Create Draft Exam from {examFor.title}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Exam slug</label>
              <input
                required
                pattern="[a-z0-9\-]{3,80}"
                value={exam.slug}
                onChange={(e) => setExam({ ...exam, slug: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Category slug</label>
              <input
                required
                value={exam.categorySlug}
                onChange={(e) => setExam({ ...exam, categorySlug: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Duration (minutes)</label>
              <input
                required
                type="number"
                min={5}
                max={300}
                value={exam.durationMin}
                onChange={(e) => setExam({ ...exam, durationMin: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <p className="text-xs text-[#6B635B]">
            Creates a draft exam with the set&apos;s sections and approved question versions pinned. Publish it from Exam Scheduler.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setExamFor(null)}
              className="min-h-11 rounded-xl border border-[#E6E0D8] px-4 text-xs font-bold text-[#3B3632] hover:bg-[#FAF8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {busy ? 'Creating…' : 'Create draft exam'}
            </button>
          </div>
        </form>
      )}

      {passageOpen && (
        <form onSubmit={savePassage} className="space-y-4 rounded-2xl border border-[#EBE6DE] bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#1A1715]">New Shared Passage</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Kind</label>
              <select
                value={passage.kind}
                onChange={(e) => setPassage({ ...passage, kind: e.target.value as PassageKind })}
                className={inputCls}
              >
                <option value="cloze">Cloze test</option>
                <option value="reading">Reading comprehension</option>
                <option value="word_box">Word box</option>
                <option value="data_table">Data table</option>
                <option value="figure">Figure</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Subject code</label>
              <input
                value={passage.subjectCode}
                onChange={(e) => setPassage({ ...passage, subjectCode: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Title</label>
              <input
                value={passage.title}
                onChange={(e) => setPassage({ ...passage, title: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Instructions</label>
            <input
              value={passage.instructions}
              onChange={(e) => setPassage({ ...passage, instructions: e.target.value })}
              placeholder="Fill in the blanks with the most suitable word from the box"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Passage text (write blanks as (1) ____)</label>
            <textarea
              required
              rows={5}
              value={passage.body}
              onChange={(e) => setPassage({ ...passage, body: e.target.value })}
              className={`${inputCls} h-auto py-2`}
            />
          </div>
          {(passage.kind === 'cloze' || passage.kind === 'word_box') && (
            <div>
              <label className={labelCls}>Word box (comma or newline separated)</label>
              <textarea
                rows={2}
                value={passage.wordBox}
                onChange={(e) => setPassage({ ...passage, wordBox: e.target.value })}
                className={`${inputCls} h-auto py-2`}
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPassageOpen(false)}
              className="min-h-11 rounded-xl border border-[#E6E0D8] px-4 text-xs font-bold text-[#3B3632] hover:bg-[#FAF8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {busy ? 'Saving…' : 'Save passage'}
            </button>
          </div>
        </form>
      )}

      {passages.length > 0 && (
        <div className="rounded-2xl border border-[#EBE6DE] bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#1A1715]">Recent Shared Passages ({passages.length})</h2>
          <div className="mt-3 divide-y divide-[#F1EDE7]">
            {passages.slice(0, 10).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#1A1715]">
                    {p.title || `${p.kind} passage`} {p.subject_code ? `· ${p.subject_code}` : ''}
                  </div>
                  <div className="truncate max-w-xl text-[#6B635B]">{p.body}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(p.id);
                    setCopiedId(p.id);
                    setTimeout(() => setCopiedId((curr) => (curr === p.id ? null : curr)), 2000);
                  }}
                  className="min-h-11 rounded-xl border border-[#E6E0D8] px-3 text-xs font-semibold text-[#3B3632] hover:bg-[#FAF8F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  {copiedId === p.id ? 'Copied ID' : 'Copy ID'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
