'use client';

import { afterFailure, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import katex from 'katex';
import { formatBilingualStem, StaffApi, type AiGeneratedQuestion, type BankQuestionItem, type ChapterItem, type SubjectItem } from '../lib/staff-api';
import { StaffAiCopilotPanel } from './staff-ai-copilot-panel';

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
  const [paperFilter, setPaperFilter] = useState<number | 'all'>('all');
  const [chapterId, setChapterId] = useState<number | ''>('');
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
  const [bankState, setBankState] = useState<LoadState>('loading');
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
      setBankState('ready');
      if (!subjectId && subRes.subjects[0]) setSubjectId(subRes.subjects[0].id);
    } catch (err) {
      setBankState(afterFailure);
      setError(err instanceof Error ? err.message : 'Unable to load question authoring workspace.');
    }
  }, [token, subjectId]);

  useEffect(() => {
    void loadBank();
  }, [loadBank]);

  useEffect(() => {
    if (!subjectId) return;
    setPaperFilter('all');
    StaffApi.listSubjectChapters(Number(subjectId))
      .then((res) => {
        setChapters(res.chapters);
        const firstChapter = res.chapters[0];
        setChapterId(firstChapter ? firstChapter.id : '');
        const firstTopic = firstChapter?.topics[0] ?? res.chapters.flatMap((c) => c.topics)[0];
        setTopicId(firstTopic ? firstTopic.id : '');
      })
      .catch(() => {
        setChapters([]);
        setChapterId('');
        setTopicId('');
      });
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
      const texts = options.map((o) => o.replace(/\s+/g, ' ').trim());
      if (new Set(texts).size < texts.length) throw new Error('Two options are the same. Make every option different.');
      if (!explanation.trim()) throw new Error('Add an explanation. Students see it after they answer.');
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

  const availablePapers = Array.from(
    new Set(chapters.map((c) => c.paper).filter((p): p is number => p === 1 || p === 2)),
  ).sort((a, b) => a - b);
  const filteredChapters = chapters.filter((c) => paperFilter === 'all' || c.paper === paperFilter);
  const activeChapter = filteredChapters.find((c) => c.id === Number(chapterId)) ?? filteredChapters[0] ?? null;
  const activeTopics = activeChapter?.topics ?? [];
  const previewStem = formatBilingualStem(stemBn, stemEn);
  const selectedSubject = subjects.find((s) => s.id === Number(subjectId));

  const handlePaperChange = (next: number | 'all') => {
    setPaperFilter(next);
    const matching = chapters.filter((c) => next === 'all' || c.paper === next);
    const firstCh = matching[0];
    setChapterId(firstCh ? firstCh.id : '');
    setTopicId(firstCh?.topics[0]?.id ?? '');
  };

  const handleChapterChange = (nextChapterId: number) => {
    setChapterId(nextChapterId);
    const ch = filteredChapters.find((c) => c.id === nextChapterId);
    setTopicId(ch?.topics[0]?.id ?? '');
  };

  const handleLoadAiDraft = (q: AiGeneratedQuestion) => {
    const hasBangla = /[\u0980-\u09FF]/.test(q.stem);
    if (hasBangla) {
      setStemBn(q.stem);
      setStemEn('');
    } else {
      setStemEn(q.stem);
      setStemBn('');
    }
    const nextOptions = [0, 1, 2, 3].map((idx) => q.options[idx]?.body ?? '');
    const correctIndex = Math.max(0, q.options.findIndex((o) => o.isCorrect));
    setOptions(nextOptions);
    setCorrectIdx(correctIndex);
    setExplanation(q.explanation || '');
    setNotice(`Loaded AI draft (${q.universityCode} · ${q.subject}) into the setter form. Review & submit.`);
    setError(null);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Question setter studio</h1>
          <p className="text-xs text-[#5C5650]">Draft bilingual Bangla &amp; English items with KaTeX math — moderated before exam publish.</p>
        </div>
        <span className="rounded-xl border border-[#FDBA74] bg-[#FFF4ED] px-3.5 py-2 text-xs font-bold text-[#C2410C]">
          Editorial Review Workflow
        </span>
      </header>

      <StaffAiCopilotPanel
        token={token}
        currentStem={previewStem}
        currentOptions={options}
        currentCorrectIdx={correctIdx}
        currentExplanation={explanation}
        currentSubjectName={selectedSubject?.name}
        onLoadDraft={handleLoadAiDraft}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#1A1715]">Author New Question</h2>
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')} className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs font-semibold text-[#1A1715]">
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#5C5650]">
              Subject
              <select value={subjectId} onChange={(e) => setSubjectId(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]">
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            {availablePapers.length > 1 && (
              <label className="block text-xs font-semibold text-[#5C5650]">
                HSC Paper
                <select
                  value={paperFilter}
                  onChange={(e) => handlePaperChange(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                >
                  <option value="all">All Papers</option>
                  {availablePapers.map((p) => (
                    <option key={p} value={p}>{p === 1 ? '1st Paper' : '2nd Paper'}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="block text-xs font-semibold text-[#5C5650]">
              Chapter
              <select
                value={activeChapter?.id ?? ''}
                onChange={(e) => handleChapterChange(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              >
                {filteredChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.paper ? `${c.paper === 1 ? '1st' : '2nd'} Paper · ` : ''}{c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#5C5650]">
              Topic
              <select value={topicId} onChange={(e) => setTopicId(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]">
                {activeTopics.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.approvedQuestions})</option>)}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#5C5650]">
              Stem (Bangla · $LaTeX$)
              <textarea rows={3} value={stemBn} onChange={(e) => setStemBn(e.target.value)} placeholder="বাংলা প্রশ্ন লিখুন..." className="mt-1 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
            </label>
            <label className="block text-xs font-semibold text-[#5C5650]">
              Stem (English · $LaTeX$)
              <textarea rows={3} value={stemEn} onChange={(e) => setStemEn(e.target.value)} placeholder="English question text..." className="mt-1 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
            </label>
          </div>

          {previewStem && (
            <div className="rounded-xl border border-[#FDBA74] bg-[#FFF4ED] p-3.5 text-xs text-[#1A1715]">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">Live KaTeX Preview</div>
              <div className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: renderInlineMath(previewStem) }} />
            </div>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {options.map((opt, idx) => {
              const isCorrect = correctIdx === idx;
              return (
                <div key={idx} className={`flex items-center gap-2 rounded-xl border p-2 ${isCorrect ? 'border-[#0F766E] bg-[#EFFCF9]' : 'border-[#E2DED8] bg-[#F7F5F2]'}`}>
                  <input type="radio" name="correctOption" checked={isCorrect} onChange={() => setCorrectIdx(idx)} aria-label={`Mark option ${String.fromCharCode(65 + idx)} correct`} />
                  <input value={opt} onChange={(e) => setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))} placeholder={`Option ${String.fromCharCode(65 + idx)}`} className="h-8 flex-1 bg-transparent px-1 text-sm text-[#1A1715] outline-none" />
                  {isCorrect && <span className="rounded-md bg-[#0F766E] px-2 py-0.5 text-[10px] font-bold text-white">Key</span>}
                </div>
              );
            })}
          </div>

          <label className="block text-xs font-semibold text-[#5C5650]">
            Explanation (shown after answer)
            <textarea rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Step-by-step explanation..." className="mt-1 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <input value={hint1} onChange={(e) => setHint1(e.target.value)} placeholder="Hint 1 (optional)" className="h-10 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]" />
            <input value={hint2} onChange={(e) => setHint2(e.target.value)} placeholder="Hint 2 (optional)" className="h-10 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]" />
          </div>

          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          {notice && <p className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-3 py-2 text-xs font-semibold text-[#115E59]">{notice}</p>}

          <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50">
            {busy ? 'Submitting…' : 'Send to review →'}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
          <header className="border-b border-[#E2DED8] px-4 py-3 font-display text-xs font-bold uppercase tracking-wider text-[#5C5650]">
            Recent Submissions ({shown(bankState, recentQuestions.length)})
          </header>
          <ul className="max-h-[42rem] divide-y divide-[#E2DED8] overflow-y-auto">
            {recentQuestions.map((q) => (
              <li key={q.id} className="space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#542747]">{q.subject_name} · {q.topic_name}</span>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${q.status === 'approved' ? 'bg-[#EFFCF9] text-[#115E59]' : 'bg-[#FFF4ED] text-[#C2410C]'}`}>{q.status}</span>
                </div>
                <p className="line-clamp-3 text-[#1A1715]">{q.stem}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
