'use client';

import React, { useState } from 'react';
import { validateUniversityCycleSourceUrl, type CatalogUnitItem } from '../../lib/staff-portal-api';
import { ConsoleButton } from '../console-ui';
import { Field } from './fields';

export interface UnitDraft { code: string; name: string; examDate: string; examDateSource: string; isActive: boolean }

export const unitDraft = (u: CatalogUnitItem | null): UnitDraft => ({
  code: u?.code ?? '', name: u?.name ?? '', examDate: u?.examDate ? String(u.examDate).slice(0, 10) : '', examDateSource: u?.examDateSource ?? '', isActive: u?.isActive ?? true,
});

/** The first thing to put right, in words, or null. */
export function unitProblem(d: UnitDraft, taken: string[]): string | null {
  const code = d.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,12}$/.test(code)) return 'The code needs 1 to 12 letters or digits, like KA or SEPS.';
  if (taken.includes(code)) return `${code} already exists. Press Edit on it instead.`;
  if (!d.name.trim()) return 'Give the unit a name.';
  if (d.examDate && !validateUniversityCycleSourceUrl(d.examDateSource)) return 'An exam date needs the official page it comes from. The address ends in .edu, .edu.bd or .ac.bd.';
  if (d.examDateSource && !validateUniversityCycleSourceUrl(d.examDateSource)) return 'Use the university’s own page. The address ends in .edu, .edu.bd or .ac.bd.';
  return null;
}

/** Adds or changes one unit (faculty) of a university. */
export function UnitEditor({ unit, university, taken, busy, onSave, onCancel }: {
  unit: CatalogUnitItem | null; university: string; taken: string[]; busy: boolean; onSave: (d: UnitDraft) => void; onCancel: () => void;
}) {
  const [d, setDraft] = useState(() => unitDraft(unit));
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<UnitDraft>) => { setProblem(null); setDraft((x) => ({ ...x, ...change })); };
  return (
    <form
      aria-label={unit ? `Edit unit ${unit.name}` : 'New unit'}
      onSubmit={(e) => { e.preventDefault(); const p = unitProblem(d, unit ? [] : taken); if (p) setProblem(p); else onSave(d); }}
      className="space-y-4 rounded-2xl border-2 border-[#FF7A36] bg-[#FFFBF8] p-4 sm:p-5"
    >
      <h3 className="font-display text-base font-bold text-[#1A1715]">{unit ? `Edit unit ${unit.code}` : `New unit of ${university}`}</h3>
      <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <Field label="Code" value={d.code} disabled={!!unit} maxLength={12} onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
        <Field label="Name" value={d.name} maxLength={160} onChange={(e) => set({ name: e.target.value })} />
        <Field label="Exam date" type="date" value={d.examDate} onChange={(e) => set({ examDate: e.target.value })} />
        <Field label="Official page with this date" type="url" value={d.examDateSource} placeholder="https://admissions.example.ac.bd" onChange={(e) => set({ examDateSource: e.target.value })} hint="Learners see it next to the date." />
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm text-[#1A1715]"><input type="checkbox" checked={d.isActive} onChange={(e) => set({ isActive: e.target.checked })} />Learners can choose this unit as a target</label>
      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={busy}>{unit ? 'Save changes' : 'Add unit'}</ConsoleButton>
        <ConsoleButton variant="secondary" disabled={busy} onClick={onCancel}>Cancel</ConsoleButton>
      </div>
    </form>
  );
}
