'use client';

import React, { useEffect, useState } from 'react';
import {
  StaffApi,
  type AiBlueprintGenerationResponse,
  type AiCrossCheckResponse,
  type AiGeneratedQuestion,
  type AiUniversityBlueprint,
} from '../lib/staff-api';

interface StaffAiCopilotPanelProps {
  token: string;
  currentStem: string;
  currentOptions: string[];
  currentCorrectIdx: number;
  currentExplanation: string;
  currentSubjectName?: string;
  onLoadDraft: (q: AiGeneratedQuestion) => void;
}

export const StaffAiCopilotPanel: React.FC<StaffAiCopilotPanelProps> = ({
  token,
  currentStem,
  currentOptions,
  currentCorrectIdx,
  currentExplanation,
  currentSubjectName,
  onLoadDraft,
}) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'blueprint' | 'variants' | 'crosscheck'>('blueprint');

  const [blueprints, setBlueprints] = useState<AiUniversityBlueprint[]>([]);
  const [universityCode, setUniversityCode] = useState('BUET');
  const [totalQuestions, setTotalQuestions] = useState(4);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [language, setLanguage] = useState<'mixed' | 'bn' | 'en'>('mixed');

  const [genBusy, setGenBusy] = useState(false);
  const [genResult, setGenResult] = useState<AiBlueprintGenerationResponse | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const [qaBusy, setQaBusy] = useState(false);
  const [qaResult, setQaResult] = useState<AiCrossCheckResponse | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);

  const [varCount, setVarCount] = useState(3);
  const [varBusy, setVarBusy] = useState(false);
  const [varResults, setVarResults] = useState<Array<{ stem: string; explanation: string; options: Array<{ body: string; isCorrect: boolean }> }>>([]);
  const [varError, setVarError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || blueprints.length > 0) return;
    StaffApi.listAiBlueprints()
      .then((res) => {
        setBlueprints(res.blueprints);
        if (res.blueprints[0] && !res.blueprints.some((b) => b.code === universityCode)) {
          setUniversityCode(res.blueprints[0].code);
        }
      })
      .catch(() => {
        setBlueprints([]);
      });
  }, [open, blueprints.length, universityCode]);

  const handleGenerate = async () => {
    setGenBusy(true);
    setGenError(null);
    try {
      const res = await StaffApi.generateBlueprintQuestions(token, {
        universityCode,
        totalQuestions,
        difficulty,
        language,
      });
      setGenResult(res);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate AI blueprint questions.');
    } finally {
      setGenBusy(false);
    }
  };

  const handleCrossCheck = async () => {
    setQaError(null);
    setQaResult(null);
    if (currentStem.trim().length < 5) {
      setQaError('Enter a question stem in the setter form before running Blind QA.');
      return;
    }
    if (currentOptions.some((o) => !o.trim())) {
      setQaError('Fill all 4 answer options in the setter form before running Blind QA.');
      return;
    }
    setQaBusy(true);
    try {
      const res = await StaffApi.crosscheckQuestion(token, {
        stem: currentStem.trim(),
        options: currentOptions.map((o) => o.trim()),
        claimedCorrectIndex: currentCorrectIdx,
        explanation: currentExplanation.trim() || undefined,
        subjectName: currentSubjectName,
      });
      setQaResult(res);
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Unable to cross-check question with AI.');
    } finally {
      setQaBusy(false);
    }
  };

  const handleGenerateVariants = async () => {
    setVarError(null);
    if (currentStem.trim().length < 5) {
      setVarError('Type a seed question stem in the setter form first, then generate variants.');
      return;
    }
    setVarBusy(true);
    try {
      const res = await StaffApi.generateQuestionVariants(token, {
        seedStem: currentStem.trim(),
        seedOptions: currentOptions.filter((o) => o.trim().length > 0),
        subjectName: currentSubjectName,
        difficulty,
        count: varCount,
        language,
      });
      setVarResults(res.variants || []);
    } catch (err) {
      setVarError(err instanceof Error ? err.message : 'Unable to generate question variants.');
    } finally {
      setVarBusy(false);
    }
  };

  const statusTone =
    qaResult?.status === 'pass'
      ? 'border-[#99F6E4] bg-[#EFFCF9] text-[#115E59]'
      : qaResult?.status === 'conflict'
        ? 'border-rose-200 bg-rose-50 text-rose-800'
        : 'border-amber-200 bg-amber-50 text-amber-800';

  return (
    <section className="rounded-2xl border border-[#E2DED8] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#542747] text-xs font-bold text-white">
            AI
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-[#1A1715]">Prep404 AI Question Co-Pilot</h2>
            <p className="text-[11px] text-[#5C5650]">
              Generate university-blueprint MCQs (7-day no-repeat) or run Blind QA on your draft before review.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-10 rounded-xl border border-[#542747]/30 bg-[#542747]/5 px-3.5 text-xs font-bold text-[#542747] hover:bg-[#542747]/10"
        >
          {open ? 'Hide AI Co-Pilot' : '✨ Open AI Co-Pilot'}
        </button>
      </div>

      {open && (
        <div className="space-y-4 border-t border-[#E2DED8] p-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode('blueprint')}
              className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
                mode === 'blueprint'
                  ? 'bg-[#542747] text-white'
                  : 'border border-[#E2DED8] bg-[#F7F5F2] text-[#5C5650] hover:text-[#1A1715]'
              }`}
            >
              University Blueprint Generator
            </button>
            <button
              type="button"
              onClick={() => setMode('variants')}
              className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
                mode === 'variants'
                  ? 'bg-[#FF7A36] text-white'
                  : 'border border-[#E2DED8] bg-[#F7F5F2] text-[#5C5650] hover:text-[#1A1715]'
              }`}
            >
              Question Variants (from seed)
            </button>
            <button
              type="button"
              onClick={() => setMode('crosscheck')}
              className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
                mode === 'crosscheck'
                  ? 'bg-[#0F766E] text-white'
                  : 'border border-[#E2DED8] bg-[#F7F5F2] text-[#5C5650] hover:text-[#1A1715]'
              }`}
            >
              Blind QA Cross-Check
            </button>
          </div>

          {mode === 'variants' ? (
            <div className="space-y-3">
              <p className="text-xs text-[#5C5650]">
                Generate 1–5 fresh isomorphic variants modelled on the question currently typed in your Setter Form (different numbers/context, same concept).
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#5C5650]">
                  <span>Variants:</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={varCount}
                    onChange={(e) => setVarCount(Math.max(1, Math.min(5, Number(e.target.value) || 3)))}
                    className="h-10 w-16 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2.5 text-xs text-[#1A1715]"
                  />
                </label>
                <button
                  type="button"
                  disabled={varBusy}
                  onClick={() => void handleGenerateVariants()}
                  className="min-h-10 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50"
                >
                  {varBusy ? 'Generating variants…' : '✨ Generate Variants from Form'}
                </button>
              </div>
              {varError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {varError}
                </p>
              )}
              {varResults.length > 0 && (
                <ul className="space-y-2.5">
                  {varResults.map((v, idx) => (
                    <li key={idx} className="rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-3.5 text-xs">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-bold text-[#542747]">Variant #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onLoadDraft({
                              id: `variant-${idx}`,
                              universityCode: 'VARIANT',
                              subject: currentSubjectName || 'General',
                              topic: null,
                              marksPerQuestion: 1,
                              negativeMark: 0.25,
                              stem: v.stem,
                              explanation: v.explanation,
                              options: v.options,
                            })
                          }
                          className="min-h-9 rounded-lg bg-[#FF7A36] px-3 text-[11px] font-bold text-white hover:bg-[#E85D14]"
                        >
                          Load into Setter Form →
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap font-medium text-[#1A1715]">{v.stem}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : mode === 'blueprint' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block text-xs font-semibold text-[#5C5650]">
                  University Blueprint
                  <select
                    value={universityCode}
                    onChange={(e) => setUniversityCode(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  >
                    {(blueprints.length
                      ? blueprints
                      : [
                          { code: 'BUET', name: 'BUET Engineering', negativeMark: 0.25, subjects: [] },
                          { code: 'DU_KA', name: 'DU Ka Unit', negativeMark: 0.25, subjects: [] },
                          { code: 'MEDICAL', name: 'MBBS Medical', negativeMark: 0.25, subjects: [] },
                        ]
                    ).map((bp) => (
                      <option key={bp.code} value={bp.code}>
                        {bp.name} ({bp.code})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#5C5650]">
                  Questions (1–15)
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={totalQuestions}
                    onChange={(e) => setTotalQuestions(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#5C5650]">
                  Difficulty
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#5C5650]">
                  Language
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'mixed' | 'bn' | 'en')}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  >
                    <option value="mixed">Mixed (BN / EN)</option>
                    <option value="bn">Bangla</option>
                    <option value="en">English</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={genBusy}
                  onClick={() => void handleGenerate()}
                  className="min-h-10 rounded-xl bg-[#542747] px-4 text-xs font-bold text-white hover:bg-[#3F1C35] disabled:opacity-50"
                >
                  {genBusy ? 'Generating from blueprint…' : '✨ Generate Blueprint MCQs'}
                </button>
                <span className="text-[11px] text-[#5C5650]">
                  Automatically weighted by subject marking distribution with 7-day no-repeat deduplication.
                </span>
              </div>

              {genError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {genError}
                </p>
              )}

              {genResult && (
                <div className="space-y-3 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#1A1715]">
                      {genResult.universityName} · {genResult.questions.length} generated (skipped {genResult.skippedRepeats} repeats)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {genResult.subjectAllocation.map((a) => (
                        <span key={a.subject} className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#542747]">
                          {a.subject}: {a.count} ({a.weightPercent}%)
                        </span>
                      ))}
                    </div>
                  </div>

                  <ul className="space-y-2.5">
                    {genResult.questions.map((q) => (
                      <li key={q.id} className="rounded-xl border border-[#E2DED8] bg-white p-3.5 text-xs">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#542747]">
                            {q.subject}
                            {q.topic ? ` · ${q.topic}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => onLoadDraft(q)}
                            className="min-h-9 rounded-lg bg-[#FF7A36] px-3 text-[11px] font-bold text-white hover:bg-[#E85D14]"
                          >
                            Load into Setter Form →
                          </button>
                        </div>
                        <p className="whitespace-pre-wrap font-medium text-[#1A1715]">{q.stem}</p>
                        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                          {q.options.map((o, idx) => (
                            <div
                              key={idx}
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                o.isCorrect
                                  ? 'border-[#0F766E] bg-[#EFFCF9] font-semibold text-[#115E59]'
                                  : 'border-[#E2DED8] bg-[#F7F5F2] text-[#5C5650]'
                              }`}
                            >
                              {String.fromCharCode(65 + idx)}. {o.body}
                            </div>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-[#5C5650]">
                Prep404 AI independently solves the question currently typed in your Setter Form from first principles—without seeing your selected answer key—to flag calculation mistakes, ambiguous distractors, or KaTeX issues.
              </p>

              <button
                type="button"
                disabled={qaBusy}
                onClick={() => void handleCrossCheck()}
                className="min-h-10 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white hover:bg-[#0D5F59] disabled:opacity-50"
              >
                {qaBusy ? 'Running Blind QA…' : '✓ Run Blind QA on Current Form'}
              </button>

              {qaError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {qaError}
                </p>
              )}

              {qaResult && (
                <div className={`space-y-2 rounded-xl border p-4 text-xs ${statusTone}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold uppercase tracking-wider">
                      Blind QA Verdict: {qaResult.status} ({Math.round(qaResult.confidence * 100)}% confidence)
                    </span>
                    <span>
                      Your Key: {String.fromCharCode(65 + qaResult.claimedCorrectIndex)} · AI Derived:{' '}
                      {qaResult.aiDerivedIndex !== null ? String.fromCharCode(65 + qaResult.aiDerivedIndex) : 'Unclear'}
                    </span>
                  </div>
                  {qaResult.issues.length > 0 && (
                    <ul className="list-disc pl-5">
                      {qaResult.issues.map((issue, idx) => (
                        <li key={idx}>{issue}</li>
                      ))}
                    </ul>
                  )}
                  {qaResult.suggestedFix && (
                    <p className="font-medium">
                      <span className="font-bold">Suggested fix:</span> {qaResult.suggestedFix}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
