'use client';

import React, { useState } from 'react';
import type { SubjectItem } from '../../lib/staff-api';
import type { CatalogUnitItem } from '../../lib/staff-portal-api';
import { problemOf, rowMarks, showMarks, totalsOf, type PatternDraft } from '../../lib/patterns';
import { ConsoleButton } from '../console-ui';
import { CELL, Choice, Field } from './fields';

/** Adds or changes one pattern. The table works out the marks while you type. */
export function PatternEditor({ start, isNew, unitLocked = false, units, subjects, takenCodes, busy, onSave, onCancel }: {
  start: PatternDraft; isNew: boolean;
  /** Its milestones have unsaved changes, and moving it to another unit would lose them. */
  unitLocked?: boolean; units: CatalogUnitItem[]; subjects: SubjectItem[]; takenCodes: string[]; busy: boolean;
  onSave: (draft: PatternDraft) => void; onCancel: () => void;
}) {
  const [d, setDraft] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<PatternDraft>) => { setProblem(null); setDraft((x) => ({ ...x, ...change })); };
  const row = (i: number, change: Partial<PatternDraft['rows'][number]>) => set({ rows: d.rows.map((r, k) => (k === i ? { ...r, ...change } : r)) });
  const part = (i: number, change: Partial<PatternDraft['parts'][number]>) => set({ parts: d.parts.map((r, k) => (k === i ? { ...r, ...change } : r)) });
  const total = totalsOf(d);
  const id = isNew ? 'new' : d.code;

  return (
    <form
      aria-label={isNew ? 'New exam pattern' : `Edit ${start.name}`}
      onSubmit={(e) => { e.preventDefault(); const p = problemOf(d, takenCodes); if (p) setProblem(p); else onSave(d); }}
      className="space-y-5 rounded-2xl border-2 border-[#FF7A36] bg-[#FFFBF8] p-4 sm:p-5"
    >
      <h4 className="font-display text-base font-bold text-[#1A1715]">{isNew ? 'New exam pattern' : `Edit ${start.name}`}</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} />
        <Field label="Code" value={d.code} disabled={!isNew} onChange={(e) => set({ code: e.target.value.toLowerCase() })} maxLength={63}
          hint={isNew ? 'Small letters, digits and dashes, like nsu-seps. It cannot be changed later.' : 'Exams use this code, so it stays.'} />
        {units.length > 0 && (
          <div>
            <Choice label="Unit" value={d.unitCode} disabled={unitLocked} onChange={(e) => set({ unitCode: e.target.value })}>
              {units.map((u) => <option key={u.code} value={u.code}>{u.name} ({u.code})</option>)}
            </Choice>
            {unitLocked && <p className="mt-1 text-xs leading-relaxed text-[#7A736B]">Its milestones have changes that are not saved. Save them first, then you can move the pattern.</p>}
          </div>
        )}
        <Field label="Semester" value={d.semester} onChange={(e) => set({ semester: e.target.value })} maxLength={40} hint="Only if the pattern is for one intake, like Spring 2027." />
        <Field label="Description" className="sm:col-span-2" value={d.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} />
      </div>

      <div>
        <h5 className="text-sm font-bold text-[#1A1715]">Questions and marks</h5>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4rem_2rem] items-center gap-2 text-xs font-semibold text-[#5C5650] sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_4.5rem_2rem]">
          <span className="hidden sm:block">Subject</span><span>Questions</span><span>Marks each</span><span className="text-right">Marks</span><span><span className="sr-only">Remove</span></span>
          {d.rows.map((r, i) => {
            const name = subjects.find((s) => s.code === r.subjectCode)?.name ?? `row ${i + 1}`;
            return (
              <React.Fragment key={`${id}-${i}`}>
                <select aria-label={`Subject in row ${i + 1}`} value={r.subjectCode} onChange={(e) => row(i, { subjectCode: e.target.value })} className={`${CELL} col-span-full mt-2 sm:col-span-1 sm:mt-0`}>
                  <option value="">Choose…</option>
                  {subjects.map((s) => <option key={s.code} value={s.code} disabled={s.code !== r.subjectCode && d.rows.some((x) => x.subjectCode === s.code)}>{s.name}</option>)}
                </select>
                <input aria-label={`Questions in ${name}`} inputMode="numeric" value={r.count} onChange={(e) => row(i, { count: e.target.value })} className={CELL} />
                <input aria-label={`Marks for each question in ${name}`} inputMode="decimal" value={r.marksEach} onChange={(e) => row(i, { marksEach: e.target.value })} className={CELL} />
                <span className="text-right text-sm font-normal tabular-nums text-[#1A1715]">{showMarks(rowMarks(r))}</span>
                <button type="button" aria-label={`Remove ${name}`} disabled={d.rows.length === 1} onClick={() => set({ rows: d.rows.filter((_, k) => k !== i) })}
                  className="h-10 rounded-lg text-lg text-rose-700 hover:bg-rose-50 disabled:opacity-30">×</button>
              </React.Fragment>
            );
          })}
          {d.parts.map((p, i) => (
            <React.Fragment key={`part-${i}`}>
              <input aria-label={`Name of written part ${i + 1}`} value={p.type} placeholder="Essay, drawing…" onChange={(e) => part(i, { type: e.target.value })} className={`${CELL} col-span-full mt-2 sm:col-span-1 sm:mt-0`} />
              <input aria-label={`Questions in written part ${i + 1}`} inputMode="numeric" value={p.count} onChange={(e) => part(i, { count: e.target.value })} className={CELL} />
              <span className="text-sm font-normal text-[#7A736B]">in all</span>
              <input aria-label={`Marks of written part ${i + 1}`} inputMode="decimal" value={p.marks} onChange={(e) => part(i, { marks: e.target.value })} className={CELL} />
              <button type="button" aria-label={`Remove written part ${i + 1}`} onClick={() => set({ parts: d.parts.filter((_, k) => k !== i) })}
                className="h-10 rounded-lg text-lg text-rose-700 hover:bg-rose-50">×</button>
            </React.Fragment>
          ))}
          <span className="col-span-full mt-2 border-t border-[#E2DED8] pt-3 text-sm font-bold text-[#1A1715] sm:col-span-1 sm:mt-0">Whole paper</span>
          <span className="px-2 text-sm font-bold tabular-nums text-[#1A1715] sm:border-t sm:border-[#E2DED8] sm:pt-3">{total.questions}</span>
          <span className="sm:border-t sm:border-[#E2DED8] sm:pt-3">&nbsp;</span>
          <span className="text-right text-sm font-bold tabular-nums text-[#1A1715] sm:border-t sm:border-[#E2DED8] sm:pt-3">{showMarks(total.marks)}</span>
          <span className="sm:border-t sm:border-[#E2DED8] sm:pt-3">&nbsp;</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          <button type="button" onClick={() => set({ rows: [...d.rows, { subjectCode: '', count: '', marksEach: d.rows.at(-1)?.marksEach ?? '' }] })} className="min-h-10 text-sm font-bold text-[#C2410C] hover:underline">+ Add a subject</button>
          <button type="button" onClick={() => set({ parts: [...d.parts, { type: '', count: '1', marks: '' }] })} className="min-h-10 text-sm font-bold text-[#C2410C] hover:underline">+ Add a written part</button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Time in minutes" inputMode="numeric" value={d.minutes} onChange={(e) => set({ minutes: e.target.value })} />
        <Field label="Marks off for a wrong answer" inputMode="decimal" value={d.negative} onChange={(e) => set({ negative: e.target.value })} hint="0 for none. Empty if the university doesn’t say." />
        <Choice label="Calculator" value={d.calculator == null ? '' : d.calculator ? 'yes' : 'no'} onChange={(e) => set({ calculator: e.target.value === '' ? null : e.target.value === 'yes' })}>
          <option value="">The university doesn’t say</option><option value="yes">Allowed</option><option value="no">Not allowed</option>
        </Choice>
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm text-[#1A1715]"><input type="checkbox" checked={d.isActive} onChange={(e) => set({ isActive: e.target.checked })} />Learners can see and use this pattern</label>

      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={busy}>{isNew ? 'Add pattern' : 'Save changes'}</ConsoleButton>
        <ConsoleButton variant="secondary" disabled={busy} onClick={onCancel}>Cancel</ConsoleButton>
      </div>
    </form>
  );
}
