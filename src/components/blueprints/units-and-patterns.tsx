'use client';

import React, { useState } from 'react';
import type { SubjectItem } from '../../lib/staff-api';
import type { BlueprintItem, CatalogInstitutionItem, CatalogUnitItem } from '../../lib/staff-portal-api';
import { draftOf, emptyDraft, type PatternDraft } from '../../lib/patterns';
import { ConsoleBadge, ConsoleButton } from '../console-ui';
import { MilestoneMap } from './milestone-map';
import { PatternEditor } from './pattern-editor';
import { PatternTable } from './pattern-table';
import { UnitEditor, type UnitDraft } from './unit-editor';

type Open = { kind: 'unit'; code: string | null } | { kind: 'pattern'; code: string | null; unit: string } | null;

/** Every unit of a university with its exam patterns: read them here, and change them where they stand. `university` null: the
 *  patterns that belong to no university. */
export function UnitsAndPatterns({ token, university, blueprints, allCodes, unread = null, onForm, subjects, busy, onSaveUnit, onSavePattern }: {
  token: string; university: CatalogInstitutionItem | null; blueprints: BlueprintItem[]; allCodes: string[]; unread?: string | null;
  /** A form was opened or closed: what `unread` allowed was only for the one before. */
  onForm: () => void; subjects: SubjectItem[]; busy: boolean;
  /** True when it was saved, so the form can close. */
  onSaveUnit: (unit: CatalogUnitItem | null, draft: UnitDraft) => Promise<boolean>;
  onSavePattern: (draft: PatternDraft) => Promise<boolean>;
}) {
  const [open, show] = useState<Open>(null);
  const setOpen = (next: Open) => { onForm(); show(next); };
  const close = () => setOpen(null);
  /** Patterns whose milestones have changes nobody saved yet. */
  const [arranging, setArranging] = useState<ReadonlySet<string>>(new Set());
  const arrange = (code: string, on: boolean) => setArranging((was) => { const next = new Set(was); if (on) next.add(code); else next.delete(code); return next; });
  const nameOf = (code: string) => subjects.find((s) => s.code === code)?.name ?? code.replace(/_/g, ' ');
  const units = university?.units ?? [];

  const editor = (start: PatternDraft, isNew: boolean) => (
    <PatternEditor key={isNew ? `new-${start.unitCode}` : start.code} start={start} isNew={isNew} unitLocked={!isNew && arranging.has(start.code)} units={units} subjects={subjects} takenCodes={isNew ? allCodes.filter((c) => c !== unread) : []} busy={busy}
      onCancel={close} onSave={async (d) => { if (await onSavePattern(d)) close(); }} />
  );
  const patterns = (unit: string, list: BlueprintItem[]) => (
    <div className="space-y-4">
      {list.map((b) => { const editing = open?.kind === 'pattern' && open.code === b.code; return (
        // hidden, not taken away, while its form is open: milestones somebody is arranging would be lost
        <React.Fragment key={b.code}>
        {editing && editor(draftOf(b), false)}
        <div hidden={editing} className="rounded-xl bg-[#FAF8F5] p-4">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="font-bold text-[#1A1715]">{b.name}</h4>
              <p className="text-xs text-[#7A736B]">Code {b.code}{b.semester ? ` · ${b.semester}` : ''}{b.is_active ? '' : ' · hidden from learners'}</p>
            </div>
            <ConsoleButton variant="secondary" aria-label={`Edit pattern ${b.name}`} disabled={busy} onClick={() => setOpen({ kind: 'pattern', code: b.code, unit })}>Edit</ConsoleButton>
          </div>
          <PatternTable blueprint={b} nameOf={nameOf} />
          <MilestoneMap token={token} code={b.code} name={b.name} onUnsaved={(on) => arrange(b.code, on)} />
        </div>
        </React.Fragment>
      ); })}
      {!list.length && open?.kind !== 'pattern' && <p className="text-sm text-[#5C5650]">No exam pattern yet. Without one, no exam can be drawn for this unit.</p>}
      {open?.kind === 'pattern' && open.code === null && open.unit === unit ? editor(emptyDraft(unit), true) : (
        <button type="button" disabled={busy} onClick={() => setOpen({ kind: 'pattern', code: null, unit })} className="min-h-10 text-sm font-bold text-[#C2410C] hover:underline">+ Add an exam pattern</button>
      )}
    </div>
  );

  if (!university) return <section aria-label="Patterns for all universities" className="rounded-2xl border border-[#E2DED8] bg-white p-4 sm:p-5">{patterns('', blueprints)}</section>;
  return (
    <div className="space-y-4">
      {units.map((u) => {
        const mine = blueprints.filter((b) => b.unit_code === u.code);
        const editing = open?.kind === 'unit' && open.code === u.code;
        return (
          <React.Fragment key={u.code}>
          {editing && <UnitEditor unit={u} university={university.name} taken={[]} busy={busy} onCancel={close} onSave={async (d) => { if (await onSaveUnit(u, d)) close(); }} />}
          <section hidden={editing} aria-label={`Unit ${u.name}`} className="rounded-2xl border border-[#E2DED8] bg-white p-4 sm:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#1A1715]">{u.name} <span className="font-mono text-sm font-semibold text-[#7A736B]">{u.code}</span></h3>
                <p className="mt-0.5 text-sm text-[#5C5650]">
                  {u.examDate ? `Exam on ${new Date(`${String(u.examDate).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Exam date not announced'}
                  {u.examDate && u.examDateSource && <> · <a href={u.examDateSource} target="_blank" rel="noreferrer" className="font-semibold text-[#C2410C] underline">official page</a></>}
                </p>
                {!u.isActive && <ConsoleBadge className="mt-1">Hidden from learners</ConsoleBadge>}
              </div>
              <ConsoleButton variant="secondary" aria-label={`Edit unit ${u.name}`} disabled={busy} onClick={() => setOpen({ kind: 'unit', code: u.code })}>Edit unit</ConsoleButton>
            </div>
            {patterns(u.code, mine)}
          </section>
          </React.Fragment>
        );
      })}
      {open?.kind === 'unit' && open.code === null ? (
        <UnitEditor unit={null} university={university.name} taken={units.filter((u) => u.code !== unread).map((u) => u.code.toUpperCase())} busy={busy} onCancel={close} onSave={async (d) => { if (await onSaveUnit(null, d)) close(); }} />
      ) : (
        <ConsoleButton variant="secondary" disabled={busy} onClick={() => setOpen({ kind: 'unit', code: null })}>+ Add a unit to {university.code}</ConsoleButton>
      )}
    </div>
  );
}
