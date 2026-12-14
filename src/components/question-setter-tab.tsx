'use client';

import React, { useCallback, useEffect, useState } from 'react';
import katex from 'katex';
import { formatBilingualStem, StaffApi, type BankQuestionItem, type ChapterItem, type SubjectItem } from '../lib/staff-api';

interface QuestionSetterTabProps {
  token: string;
}

function renderInlineMath(text: string): string {
  return text.replace(/\$([^$\n]+)\$/g, (_m, expr: string) => {
    try {
      return katex.renderToString(expr, { throwOnError: false });
    } catch {
      return expr;
    }
  });
}

export const QuestionSetterTab: React.FC<QuestionSetterTabProps> = ({ token }) => {
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [subjectId, setSubjectId] = useState<number | ''>('');
  const [topicId, setTopicId] = useState<number | ''>('');

  const [stemBn, setStemBn] = useState('');
  const [stemEn, setStemEn] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctIdx, setCorrectIdx] = useState(0);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [explanation, setExplanation] = useState('');
  const [hint1, setHint1] = useState('');
  const [hint2, setHint2] = useState('');

  const [recentQuestions, setRecentQuestions] = useState<BankQuestionItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBank = useCallback(async () => {
    try {
      const [subRes, qRes] = await Promise.all([
        StaffApi.listSubjects(),
        StaffApi.listQuestions(token, { limit: 25 }),
      ]);
      setSubjects(subRes.subjects);
      setRecentQuestions(qRes.questions);
      if (!subjectId && subRes.subjects[0]) setSubjectId(subRes.subjects[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load question authoring workspace.');
    }
  }, [token, subjectId]);

  useEffect(() => {
    void loadBank();
  }, [loadBank]);

  useEffect(() => {
    if (!subjectId) return;
    StaffApi.listSubjectChapters(Number(subjectId))
      .then((res) => {
        setChapters(res.chapters);
        const first = res.chapters.flatMap((c) => c.topics)[0];
        if (first) setTopicId(first.id);
      })
      .catch(() => setChapters([]));
  }, [subjectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const stem = formatBilingualStem(stemBn, stemEn);
      if (!stem) throw new Error('Enter Bangla and/or English question text.');
      if (!topicId) throw new Error('Select a chapter topic.');
      if (options.some((o) => !o.trim())) throw new Error('Fill all 4 answer options.');
      const hints = [hint1.trim(), hint2.trim()].filter(Boolean);
      const res = await StaffApi.createQuestion(token, {
        stem,
        explanation: explanation.trim() || undefined,
        topicId: Number(topicId),
        difficulty,
        hints,
        options: options.map((body, idx) => ({ body: body.trim(), isCorrect: idx === correctIdx })),
      });
      setStemBn('');
      setStemEn('');
      setOptions(['', '', '', '']);
      setExplanation('');
      setHint1('');
      setHint2('');
      setNotice(`Question submitted for editorial review (${res.status}).`);
      await loadBank();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setBusy(false);
    }
  };

  const topics = chapters.flatMap((c) => c.topics.map((t) => ({ ...t, chapterName: c.name })));
  const previewStem = formatBilingualStem(stemBn, stemEn);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white">Author New Question</h2>
            <p className="text-xs text-slate-400">Submitted questions enter moderation (`in_review`) before going live in exams.</p>
          </div>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')} className="h-9 rounded-xl border border-white/10 bg-[#111827] px-3 text-xs font-semibold text-white">
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-300">
            Subject
            <select value={subjectId} onChange={(e) => setSubjectId(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-xs text-white">
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-300">
            Topic
            <select value={topicId} onChange={(e) => setTopicId(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-xs text-white">
              {topics.map((t) => <option key={t.id} value={t.id}>{t.chapterName} — {t.name}</option>)}
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-300">
            Bangla Stem (LaTeX with $...$)
            <textarea rows={3} value={stemBn} onChange={(e) => setStemBn(e.target.value)} placeholder="বাংলা প্রশ্ন লিখুন..." className="mt-1 w-full rounded-xl border border-white/10 bg-[#111827] p-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
          </label>
          <label className="block text-xs font-semibold text-slate-300">
            English Stem (LaTeX with $...$)
            <textarea rows={3} value={stemEn} onChange={(e) => setStemEn(e.target.value)} placeholder="English question text..." className="mt-1 w-full rounded-xl border border-white/10 bg-[#111827] p-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
          </label>
        </div>

        {previewStem && (
          <div className="rounded-xl border border-white/[0.07] bg-[#111827] p-3 text-xs text-slate-200">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Live KaTeX Preview</div>
            <div className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: renderInlineMath(previewStem) }} />
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input type="radio" name="correctOption" checked={correctIdx === idx} onChange={() => setCorrectIdx(idx)} aria-label={`Mark option ${String.fromCharCode(65 + idx)} correct`} />
              <input value={opt} onChange={(e) => setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))} placeholder={`Option ${String.fromCharCode(65 + idx)}`} className="h-10 flex-1 rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
            </div>
          ))}
        </div>

        <label className="block text-xs font-semibold text-slate-300">
          Solution / Explanation
          <textarea rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Step-by-step explanation..." className="mt-1 w-full rounded-xl border border-white/10 bg-[#111827] p-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
        </label>

        <div className="grid gap-2 sm:grid-cols-2">
          <input value={hint1} onChange={(e) => setHint1(e.target.value)} placeholder="Hint 1 (optional)" className="h-10 rounded-xl border border-white/10 bg-[#111827] px-3 text-xs text-white" />
          <input value={hint2} onChange={(e) => setHint2(e.target.value)} placeholder="Hint 2 (optional)" className="h-10 rounded-xl border border-white/10 bg-[#111827] px-3 text-xs text-white" />
        </div>

        {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
        {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{notice}</p>}

        <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50">
          {busy ? 'Submitting…' : 'Submit Question for Review'}
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <header className="border-b border-white/[0.07] px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-300">
          Recent Bank Questions ({recentQuestions.length})
        </header>
        <ul className="max-h-[42rem] divide-y divide-white/[0.06] overflow-y-auto">
          {recentQuestions.map((q) => (
            <li key={q.id} className="space-y-1 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#FF7A36]">{q.subject_name} · {q.topic_name}</span>
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-200">{q.status}</span>
              </div>
              <p className="line-clamp-3 text-slate-100">{q.stem}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
