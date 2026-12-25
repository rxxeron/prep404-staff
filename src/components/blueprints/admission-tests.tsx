'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { SubjectItem } from '../../lib/staff-api';
import { StaffPortalApi, type CatalogInstitutionItem } from '../../lib/staff-portal-api';
import { KIND_NAMES, draftOfTest, emptySection, emptyTest, payloadOfTest, problemOfTest, sumOf, type AdmissionTest, type SectionDraft, type SectionKind, type TestDraft } from '../../lib/admission-tests';
import { ConfirmDialog, ConsoleBadge, ConsoleButton } from '../console-ui';
import { Choice, Field } from './fields';

const figure = (n: number | null | undefined) => (n == null ? '–' : String(n));
const LINK = 'min-h-10 text-sm font-bold text-[#C2410C] hover:underline';

/** The real admission tests of one university. In the app a learner chooses one of these, and practice follows it. */
export function AdmissionTests({ token, university, subjects, round = 0 }: { token: string; university: CatalogInstitutionItem; subjects: SubjectItem[]; /** goes up when the page is reloaded */ round?: number }) {
  const [tests, setTests] = useState<AdmissionTest[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);              // the code of the test being edited, '' for a new one
  const [removing, setRemoving] = useState<AdmissionTest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setTests((await StaffPortalApi.listAdmissionTests(token)).exams); setError(null); return true; }
    catch (err) { setError(err instanceof Error ? err.message : 'The admission tests could not be loaded.'); return false; }
  }, [token]);
  useEffect(() => { void load(); }, [load, round]);

  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      await work();
      if (!(await load())) { setError('It is saved, but the page could not show the new values. Reload the page before you change more.'); return false; }
      setNotice(what); return true;
    } catch (err) { setError(err instanceof Error ? err.message : 'It could not be saved.'); return false; }
    finally { setBusy(false); }
  };

  const mine = (tests ?? []).filter((t) => t.institutionCode === university.code);
  const programs = (university.programs ?? []).filter((p) => p.isActive);
  const nameOf = (id: string) => programs.find((p) => `${university.code}_${p.slug}` === id)?.name ?? id;
  const without = programs.filter((p) => !mine.some((t) => t.programs.includes(`${university.code}_${p.slug}`)));
  const editor = (start: TestDraft, isNew: boolean) => (
    <TestEditor key={isNew ? 'new' : start.code} start={start} isNew={isNew} university={university} subjects={subjects} others={mine.filter((t) => t.code !== start.code)} takenCodes={isNew ? (tests ?? []).map((t) => t.code) : []} busy={busy}
      onCancel={() => setOpen(null)} onSave={async (d) => { if (await run(`Saved ${d.name.trim()}.`, () => StaffPortalApi.saveAdmissionTest(token, d.code.trim(), payloadOfTest(d, university.code)))) setOpen(null); }} />
  );

  return (
    <section aria-label="Admission tests" className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-4 sm:p-5">
      <div>
        <h3 className="font-display text-base font-bold text-[#1A1715]">Admission tests</h3>
        <p className="mt-0.5 text-sm text-[#5C5650]">How each test really looks. A learner picks one of these in the app, and practice shows its subjects.</p>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error} {tests === null && <button type="button" onClick={() => void load()} className="font-bold underline">Try again</button>}</p>}
      {notice && <p role="status" className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-3 text-sm font-semibold text-[#115E59]">{notice}</p>}
      {tests === null && !error && <p className="text-sm text-[#5C5650]">Loading…</p>}
      {tests !== null && (
        <>
          {without.length > 0 && <p className="text-sm text-[#C2410C]">No test yet for: {without.map((p) => p.name).join(', ')}.</p>}
          {mine.map((t) => (open === t.code ? <React.Fragment key={t.code}>{editor(draftOfTest(t), false)}</React.Fragment> : (
            <article key={t.code} aria-label={t.name} className="rounded-xl bg-[#FAF8F5] p-4">
              <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-56">
                  <h4 className="font-bold text-[#1A1715]">{t.name}</h4>
                  <p className="text-xs text-[#7A736B]">Code {t.code} · {t.programs.map(nameOf).join(', ')}</p>
                  {!t.confirmed && <ConsoleBadge className="mt-1">Not certain</ConsoleBadge>}
                </div>
                <div className="flex gap-2">
                  <ConsoleButton variant="secondary" aria-label={`Edit test ${t.name}`} disabled={busy} onClick={() => { setNotice(null); setError(null); setOpen(t.code); }}>Edit</ConsoleButton>
                  <ConsoleButton variant="secondary" aria-label={`Remove test ${t.name}`} disabled={busy} onClick={() => setRemoving(t)}>Remove</ConsoleButton>
                </div>
              </div>
              <TestTable test={t} subjects={subjects} />
            </article>
          )))}
          {!mine.length && open !== '' && <p className="text-sm text-[#5C5650]">No admission test yet.</p>}
          {open === '' ? editor(emptyTest(), true) : <button type="button" disabled={busy} onClick={() => { setNotice(null); setError(null); setOpen(''); }} className={LINK}>+ Add an admission test</button>}
        </>
      )}
      {removing && (
        <ConfirmDialog open title={`Remove ${removing.name}?`} danger description="Learners can no longer choose it, and its programs have no test until you give them another one." confirmLabel="Remove" busy={busy}
          onCancel={() => setRemoving(null)} onConfirm={async () => { await run(`Removed ${removing.name}.`, () => StaffPortalApi.deleteAdmissionTest(token, removing.code)); setRemoving(null); }} />
      )}
    </section>
  );
}

function TestTable({ test: t, subjects }: { test: AdmissionTest; subjects: SubjectItem[] }) {
  const facts = [t.minutes === null ? 'Time not stated' : `${t.minutes} minutes`, t.timedSections && 'each section has its own time',
    t.negativeMark === null ? null : t.negativeMark === 0 ? 'No negative marking' : `${t.negativeMark} marks off for a wrong answer`, t.calculator === null ? null : t.calculator ? 'Calculator allowed' : 'No calculator'].filter(Boolean);
  const NUMBER = 'px-2 py-2 text-right tabular-nums';
  return (
    <>
      <table className="w-full text-sm">
        <caption className="sr-only">Sections of {t.name}</caption>
        <thead><tr className="border-b border-[#E2DED8] text-left text-xs text-[#5C5650]">
          <th scope="col" className="py-2 pr-2 font-semibold">Section</th><th scope="col" className="px-2 py-2 text-right font-semibold">Questions</th><th scope="col" className="px-2 py-2 text-right font-semibold">Marks</th><th scope="col" className="py-2 pl-2 text-right font-semibold">Minutes</th>
        </tr></thead>
        <tbody>{t.sections.map((s, i) => (
          <tr key={`${s.name}-${i}`} className="border-b border-[#F0EDE8]">
            <th scope="row" className="py-2 pr-2 text-left font-medium text-[#1A1715]">{s.name}
              <span className="block text-xs font-normal text-[#7A736B]">{[KIND_NAMES[s.kind], s.subjects.map((c) => subjects.find((x) => x.code === c)?.name ?? c).join(', '), s.choose && `learner chooses ${s.choose}`, s.estimate && `${s.estimate} questions in our mock`, s.words && `${s.words} words`].filter(Boolean).join(' · ')}</span></th>
            <td className={NUMBER}>{figure(s.questions)}</td><td className={NUMBER}>{figure(s.marks)}</td><td className={NUMBER}>{figure(s.minutes)}</td>
          </tr>
        ))}</tbody>
        <tfoot><tr className="font-bold text-[#1A1715]"><th scope="row" className="py-2 pr-2 text-left">Whole test</th><td className={NUMBER}>{figure(t.questions)}</td><td className={NUMBER}>{figure(t.marks)}</td><td className={NUMBER}>{figure(t.minutes)}</td></tr></tfoot>
      </table>
      <p className="mt-2 text-xs leading-relaxed text-[#5C5650]">{facts.join(' · ')}</p>
      {[t.viva, t.note].filter(Boolean).map((x) => <p key={x} className="mt-1 text-xs leading-relaxed text-[#5C5650]">{x}</p>)}
      {t.openPoints.map((x) => <p key={x} className="mt-1 text-xs text-[#C2410C]">{x}</p>)}
      <p className="mt-1 text-xs text-[#7A736B]">Source: {t.source}{t.sourceUrl && <> · <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#C2410C] underline">open the page</a></>} · checked {t.checkedOn}</p>
    </>
  );
}

/** Ticks for a short list. `why` says why one cannot be ticked. */
function Ticks({ legend, items, chosen, onChange }: { legend: string; items: { code: string; name: string; why?: string }[]; chosen: string[]; onChange: (next: string[]) => void }) {
  return (
    <fieldset>
      <legend className="text-xs font-semibold text-[#3B3632]">{legend}</legend>
      <div className="mt-1 flex flex-wrap gap-x-4">
        {items.map((x) => (
          <label key={x.code} className={`flex min-h-10 items-center gap-2 text-sm ${x.why ? 'text-[#7A736B]' : 'text-[#1A1715]'}`}>
            <input type="checkbox" checked={chosen.includes(x.code)} disabled={Boolean(x.why)} onChange={(e) => onChange(e.target.checked ? [...chosen, x.code] : chosen.filter((c) => c !== x.code))} />
            {x.name}{x.why && <span className="text-xs">({x.why})</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TestEditor({ start, isNew, university, subjects, others, takenCodes, busy, onSave, onCancel }: {
  start: TestDraft; isNew: boolean; university: CatalogInstitutionItem; subjects: SubjectItem[]; others: AdmissionTest[]; takenCodes: string[]; busy: boolean; onSave: (d: TestDraft) => void; onCancel: () => void;
}) {
  const [d, setDraft] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<TestDraft>) => { setProblem(null); setDraft((x) => ({ ...x, ...change })); };
  const section = (i: number, change: Partial<SectionDraft>) => set({ sections: d.sections.map((s, k) => (k === i ? { ...s, ...change } : s)) });
  const move = (i: number, by: number) => { const next = [...d.sections]; const [s] = next.splice(i, 1); next.splice(i + by, 0, s); set({ sections: next }); };
  // a program that was switched off stays in the test it already has
  const programs = (university.programs ?? []).filter((p) => p.isActive || start.programs.includes(p.slug));
  const sum = { questions: sumOf(d.sections, 'questions'), marks: sumOf(d.sections, 'marks'), minutes: sumOf(d.sections, 'minutes') };

  return (
    <form aria-label={isNew ? 'New admission test' : `Edit ${start.name}`} onSubmit={(e) => { e.preventDefault(); const p = problemOfTest(d, takenCodes); if (p) setProblem(p); else onSave(d); }}
      className="rounded-2xl border-2 border-[#FF7A36] bg-[#FFFBF8] p-4 sm:p-5">
      {/* nothing can be typed while it is being saved: it would be lost when the form closes */}
      <fieldset disabled={busy} className="min-w-0 space-y-5">
      <h4 className="font-display text-base font-bold text-[#1A1715]">{isNew ? 'New admission test' : `Edit ${start.name}`}</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" value={d.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} hint="Learners see this, like AUST Engineering." />
        <Field label="Code" value={d.code} disabled={!isNew} maxLength={63} onChange={(e) => set({ code: e.target.value.toLowerCase() })} hint={isNew ? 'Small letters, digits and dashes. It cannot be changed later.' : undefined} />
      </div>
      <Ticks legend="Programs that sit this test" chosen={d.programs} onChange={(next) => set({ programs: next })}
        items={programs.map((p) => ({ code: p.slug, name: p.name, why: others.find((t) => t.programs.includes(`${university.code}_${p.slug}`))?.name }))} />

      <div className="space-y-3">
        <h5 className="text-sm font-bold text-[#1A1715]">Sections</h5>
        <p className="text-xs text-[#7A736B]">Leave a box empty when the university does not say it.</p>
        {d.sections.map((s, i) => { const name = s.name.trim() || `section ${i + 1}`; return (
          <fieldset key={i} aria-label={`Section ${i + 1}`} className="space-y-3 rounded-xl border border-[#E2DED8] bg-white p-3 sm:p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_repeat(3,5rem)]">
              <Field label="Section" className="col-span-2 sm:col-span-1" value={s.name} maxLength={80} onChange={(e) => section(i, { name: e.target.value })} />
              <Choice label="Type" value={s.kind} onChange={(e) => section(i, { kind: e.target.value as SectionKind, ...(e.target.value === 'written' ? {} : { words: '' }), ...(e.target.value === 'drawing' ? { choose: '' } : {}) })}>{Object.entries(KIND_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Choice>
              <Field label="Questions" inputMode="numeric" value={s.questions} onChange={(e) => section(i, { questions: e.target.value })} />
              <Field label="Marks" inputMode="decimal" value={s.marks} onChange={(e) => section(i, { marks: e.target.value })} />
              <Field label="Minutes" inputMode="numeric" value={s.minutes} onChange={(e) => section(i, { minutes: e.target.value })} />
            </div>
            {s.kind !== 'drawing' && <Ticks legend="Subjects" chosen={s.subjects} /* its topics belong to the subjects it had */ onChange={(next) => section(i, { subjects: next, topics: [], ...(Number(s.choose) >= next.length ? { choose: '' } : {}) })} items={subjects} />}
            {(s.kind === 'mcq' || s.kind === 'mixed') && (
              <div className="space-y-1 text-sm text-[#5C5650]">
                {s.topics.length > 0 && <p>Asks only: {s.topics.map((t) => t.replace(/_/g, ' ')).join(', ')}. <button type="button" onClick={() => section(i, { topics: [] })} className="font-bold text-[#C2410C] underline">Ask all topics</button></p>}
                <label className="flex min-h-10 items-center gap-2 text-[#1A1715]"><input type="checkbox" checked={s.reading} onChange={(e) => section(i, { reading: e.target.checked })} />Questions about a text to read</label>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              {(s.kind === 'mcq' || s.kind === 'mixed') && !s.questions.trim() && <Field label="Questions in our mock" className="w-40" inputMode="numeric" value={s.estimate} onChange={(e) => section(i, { estimate: e.target.value })} />}
              {s.subjects.length > 1 && <Field label="Learner chooses" className="w-32" inputMode="numeric" value={s.choose} placeholder="all" onChange={(e) => section(i, { choose: e.target.value })} />}
              {s.kind === 'written' && <Field label="Words" className="w-28" inputMode="numeric" value={s.words} onChange={(e) => section(i, { words: e.target.value })} />}
              {i > 0 && <button type="button" aria-label={`Move ${name} up`} onClick={() => move(i, -1)} className={LINK}>Up</button>}
              {i < d.sections.length - 1 && <button type="button" aria-label={`Move ${name} down`} onClick={() => move(i, 1)} className={LINK}>Down</button>}
              {d.sections.length > 1 && <button type="button" aria-label={`Remove ${name}`} onClick={() => set({ sections: d.sections.filter((_, k) => k !== i) })} className="min-h-10 text-sm font-bold text-rose-700 hover:underline">Remove</button>}
            </div>
          </fieldset>
        ); })}
        {d.sections.length < 12 && <button type="button" onClick={() => set({ sections: [...d.sections, emptySection()] })} className={LINK}>+ Add a section</button>}
        <p className="text-sm font-bold text-[#1A1715]">Whole test: {figure(sum.questions)} questions · {figure(sum.marks)} marks · {d.minutes.trim() || figure(sum.minutes)} minutes</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Time in minutes" inputMode="numeric" value={d.minutes} onChange={(e) => set({ minutes: e.target.value })} hint="For the whole test." />
        <Field label="Marks off for a wrong answer" inputMode="decimal" value={d.negative} onChange={(e) => set({ negative: e.target.value })} hint="0 for none. Empty if the university doesn’t say." />
        <Choice label="Calculator" value={d.calculator == null ? '' : d.calculator ? 'yes' : 'no'} onChange={(e) => set({ calculator: e.target.value === '' ? null : e.target.value === 'yes' })}>
          <option value="">The university doesn’t say</option><option value="yes">Allowed</option><option value="no">Not allowed</option>
        </Choice>
        <Choice label="Language of the paper" value={d.language} onChange={(e) => set({ language: e.target.value as 'en' | 'any' })}><option value="en">English</option><option value="any">English and Bangla</option></Choice>
        <Field label="Viva" className="sm:col-span-3" value={d.viva} maxLength={300} onChange={(e) => set({ viva: e.target.value })} />
        <Field label="Note for learners" className="sm:col-span-3" value={d.note} maxLength={600} onChange={(e) => set({ note: e.target.value })} />
      </div>
      <label className="block text-xs font-semibold text-[#3B3632]">What is not certain
        <textarea value={d.openPoints} rows={2} onChange={(e) => set({ openPoints: e.target.value })} className="mt-1 w-full rounded-xl border border-[#E2DED8] bg-white px-3 py-2 text-sm font-normal text-[#1A1715] outline-none focus:border-[#542747]" />
        <span className="mt-1 block font-normal text-[#7A736B]">One point on each line. Empty means the test is confirmed; anything here shows learners “Not fully confirmed”.</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Source" value={d.source} maxLength={300} onChange={(e) => set({ source: e.target.value })} hint="The circular or book these rules come from." />
        <Field label="Link to the source" type="url" value={d.sourceUrl} placeholder="https://" onChange={(e) => set({ sourceUrl: e.target.value })} />
        <Field label="Checked on" type="date" value={d.checkedOn} onChange={(e) => set({ checkedOn: e.target.value })} />
      </div>
      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={busy}>{isNew ? 'Add test' : 'Save changes'}</ConsoleButton>
        <ConsoleButton variant="secondary" disabled={busy} onClick={onCancel}>Cancel</ConsoleButton>
      </div>
      </fieldset>
    </form>
  );
}
