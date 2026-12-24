'use client';

import React, { useState } from 'react';
import { validateUniversityCycleSourceUrl, type AdmissionCycleItem, type CatalogInstitutionItem, type QuestionTypeSpec } from '../../lib/staff-portal-api';
import { ConfirmDialog, ConsoleButton } from '../console-ui';
import { partName, partProblem } from '../../lib/patterns';
import { CELL, Field } from './fields';

export interface CyclePayload {
  label: string; semester?: string; applicationsOpen?: string; applicationsClose?: string; examDate?: string; applicationFeePaisa?: number;
  sourceUrl: string; requirements: Record<string, unknown>; questionTypes: QuestionTypeSpec[];
}
interface Draft {
  label: string; semester: string; open: string; close: string; exam: string; fee: string; source: string; ssc: string; hsc: string; both: string; notes: string;
  parts: { type: string; count: string; marks: string; notes?: string }[]; otherRules: Record<string, unknown>;
}
const day = (v?: string | null) => (v ? String(v).slice(0, 10) : '');
const str = (v: unknown) => (v == null || v === '' ? '' : String(v));
const show = (v?: string | null) => (v ? new Date(`${day(v)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'not announced');

function draftOf(c: AdmissionCycleItem | null, website: string | null): Draft {
  const { minSscGpa, minHscGpa, minCombinedGpa, notes, ...otherRules } = (c?.requirements ?? {}) as Record<string, unknown>;
  return {
    label: c?.label ?? '', semester: c?.semester ?? '', open: day(c?.applicationsOpen), close: day(c?.applicationsClose), exam: day(c?.examDate),
    fee: c?.applicationFeePaisa != null ? String(c.applicationFeePaisa / 100) : '', source: c?.sourceUrl ?? website ?? '', ssc: str(minSscGpa), hsc: str(minHscGpa), both: str(minCombinedGpa), notes: str(notes),
    parts: (c?.questionTypes ?? []).map((q) => ({ type: q.type, count: str(q.count), marks: str(q.marks), ...(q.notes ? { notes: q.notes } : {}) })), otherRules,
  };
}
/** A row nobody typed in is left out; everything else has to be right. */
const filled = (p: Draft['parts'][number]) => !!(p.type.trim() || p.count.trim() || p.marks.trim());
function payloadOf(d: Draft): CyclePayload {
  const n = (v: string) => (v.trim() === '' ? undefined : Number(v));
  const rules = { minSscGpa: n(d.ssc), minHscGpa: n(d.hsc), minCombinedGpa: n(d.both), notes: d.notes.trim() || undefined };
  return {
    label: d.label.trim(), semester: d.semester.trim() || undefined, applicationsOpen: d.open || undefined, applicationsClose: d.close || undefined, examDate: d.exam || undefined,
    applicationFeePaisa: n(d.fee) == null ? undefined : Math.round(n(d.fee)! * 100), sourceUrl: d.source.trim(),
    requirements: { ...d.otherRules, ...Object.fromEntries(Object.entries(rules).filter(([, v]) => v !== undefined)) },
    questionTypes: d.parts.filter(filled).map((p) => ({ type: p.type.trim(), count: Number(p.count), ...(p.marks.trim() ? { marks: Number(p.marks) } : {}), ...(p.notes ? { notes: p.notes } : {}) })),
  };
}
function problemOf(d: Draft): string | null {
  if (d.label.trim().length < 3) return 'Give this admission a name, like Spring 2027.';
  if (!validateUniversityCycleSourceUrl(d.source)) return 'Add the university’s own page with these dates. The address ends in .edu, .edu.bd or .ac.bd.';
  if (d.open && d.close && d.close < d.open) return 'Applications cannot close before they open.';
  if ([d.fee, d.ssc, d.hsc, d.both].some((v) => v.trim() && !(Number.isFinite(Number(v)) && Number(v) >= 0))) return 'The fee and the GPAs must be numbers.';
  for (const p of d.parts.filter(filled)) { if (!p.type.trim()) return 'Name every part of the test, or remove it.'; const wrong = partProblem(p); if (wrong) return wrong; }
  return null;
}

function CycleForm({ start, isNew, busy, onSave, onCancel }: { start: Draft; isNew: boolean; busy: boolean; onSave: (p: CyclePayload) => void; onCancel: () => void }) {
  const [d, setDraft] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<Draft>) => { setProblem(null); setDraft((x) => ({ ...x, ...change })); };
  const part = (i: number, change: Partial<Draft['parts'][number]>) => set({ parts: d.parts.map((p, k) => (k === i ? { ...p, ...change } : p)) });
  const text = (key: keyof Omit<Draft, 'parts' | 'otherRules'>) => ({ value: d[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value }) });
  return (
    <form
      aria-label={isNew ? 'New admission' : `Edit ${start.label}`}
      onSubmit={(e) => { e.preventDefault(); const p = problemOf(d); if (p) setProblem(p); else onSave(payloadOf(d)); }}
      className="space-y-4 rounded-2xl border-2 border-[#FF7A36] bg-[#FFFBF8] p-4 sm:p-5"
    >
      <h4 className="font-display text-base font-bold text-[#1A1715]">{isNew ? 'New admission' : `Edit ${start.label}`}</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" {...text('label')} disabled={!isNew} placeholder="Spring 2027" />
        <Field label="Semester" {...text('semester')} placeholder="Spring 2027" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Applications open" type="date" {...text('open')} />
        <Field label="Applications close" type="date" {...text('close')} />
        <Field label="Exam date" type="date" {...text('exam')} />
      </div>
      <Field label="Official page with these dates" type="url" {...text('source')} hint="Learners see it next to the dates." />
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Fee in taka" inputMode="numeric" {...text('fee')} />
        <Field label="Lowest SSC GPA" inputMode="decimal" {...text('ssc')} />
        <Field label="Lowest HSC GPA" inputMode="decimal" {...text('hsc')} />
        <Field label="Lowest SSC + HSC" inputMode="decimal" {...text('both')} />
      </div>
      <Field label="Other rules" {...text('notes')} />
      <div>
        <h5 className="text-sm font-bold text-[#1A1715]">Parts of the test</h5>
        {d.parts.length > 0 && (
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_5rem_5rem_2rem] items-center gap-2 text-xs font-semibold text-[#5C5650]">
            <span>Part</span><span>Questions</span><span>Marks</span><span><span className="sr-only">Remove</span></span>
            {d.parts.map((p, i) => (
              <React.Fragment key={i}>
                <input aria-label={`Name of part ${i + 1}`} value={p.type} onChange={(e) => part(i, { type: e.target.value })} className={CELL} />
                <input aria-label={`Questions in part ${i + 1}`} inputMode="numeric" value={p.count} onChange={(e) => part(i, { count: e.target.value })} className={CELL} />
                <input aria-label={`Marks of part ${i + 1}`} inputMode="decimal" value={p.marks} onChange={(e) => part(i, { marks: e.target.value })} className={CELL} />
                <button type="button" aria-label={`Remove part ${i + 1}`} onClick={() => set({ parts: d.parts.filter((_, k) => k !== i) })} className="h-10 rounded-lg text-lg text-rose-700 hover:bg-rose-50">×</button>
              </React.Fragment>
            ))}
          </div>
        )}
        <button type="button" onClick={() => set({ parts: [...d.parts, { type: '', count: '', marks: '' }] })} className="mt-1 min-h-10 text-sm font-bold text-[#C2410C] hover:underline">+ Add a part</button>
      </div>
      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={busy}>{isNew ? 'Add admission' : 'Save changes'}</ConsoleButton>
        <ConsoleButton variant="secondary" disabled={busy} onClick={onCancel}>Cancel</ConsoleButton>
      </div>
    </form>
  );
}

/** When a university takes applications, its rules, and the page that says so. */
export function AdmissionDates({ university, busy, onSave, onDelete }: {
  university: CatalogInstitutionItem; busy: boolean; onSave: (p: CyclePayload) => Promise<boolean>; onDelete: (label: string) => Promise<void>;
}) {
  const [open, setOpen] = useState<string | null>(null);              // a cycle's label, or '' for a new one
  const [removing, setRemoving] = useState<string | null>(null);
  const form = (c: AdmissionCycleItem | null) => (
    <CycleForm key={c?.label ?? 'new'} start={draftOf(c, university.website)} isNew={!c} busy={busy} onCancel={() => setOpen(null)} onSave={async (p) => { if (await onSave(p)) setOpen(null); }} />
  );
  return (
    <section aria-label="Admission dates" className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-4 sm:p-5">
      <h3 className="font-display text-base font-bold text-[#1A1715]">Admission dates and rules</h3>
      {university.cycles.map((c) => (open === c.label ? form(c) : (
        <div key={c.label} className="rounded-xl bg-[#FAF8F5] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 text-sm leading-relaxed text-[#5C5650]">
              <h4 className="font-bold text-[#1A1715]">{c.label}</h4>
              <p>Applications {show(c.applicationsOpen)} to {show(c.applicationsClose)} · Exam {show(c.examDate)}</p>
              {!!c.questionTypes?.length && <p>{c.questionTypes.map((q) => `${partName(q.type)}: ${q.count} questions${q.marks ? `, ${q.marks} marks` : ''}`).join(' · ')}</p>}
            </div>
            <div className="flex shrink-0 gap-2">
              <ConsoleButton variant="secondary" aria-label={`Edit ${c.label}`} disabled={busy} onClick={() => setOpen(c.label)}>Edit</ConsoleButton>
              <ConsoleButton variant="danger" aria-label={`Delete ${c.label}`} disabled={busy} onClick={() => setRemoving(c.label)}>Delete</ConsoleButton>
            </div>
          </div>
        </div>
      )))}
      {!university.cycles.length && open === null && <p className="text-sm text-[#5C5650]">Nothing announced yet. Learners who chose {university.code} see “not announced”.</p>}
      {open === '' ? form(null) : (
        <button type="button" disabled={busy} onClick={() => setOpen('')} className="min-h-10 text-sm font-bold text-[#C2410C] hover:underline">+ Add an admission</button>
      )}
      <ConfirmDialog
        open={removing !== null} danger busy={busy} title={`Delete “${removing}”?`} confirmLabel="Delete" cancelLabel="Go back"
        description={`Its dates and rules disappear for every learner who chose ${university.code}. This cannot be undone.`}
        onCancel={() => setRemoving(null)} onConfirm={async () => { await onDelete(removing!); setRemoving(null); }}
      />
    </section>
  );
}
