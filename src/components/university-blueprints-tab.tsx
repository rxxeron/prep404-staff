'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import { StaffApi, type SubjectItem } from '../lib/staff-api';
import { StaffPortalApi, type BlueprintItem, type CatalogInstitutionItem } from '../lib/staff-portal-api';
import { payloadOf } from '../lib/patterns';
import { AdmissionDates } from './blueprints/admission-dates';
import { AdmissionTests } from './blueprints/admission-tests';
import { Choice, Field } from './blueprints/fields';
import { UnitsAndPatterns } from './blueprints/units-and-patterns';
import { ConsoleButton } from './console-ui';

const KINDS: { value: CatalogInstitutionItem['kind']; label: string }[] = [
  { value: 'private_university', label: 'Private university' },
  { value: 'public_university', label: 'Public university' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'medical', label: 'Medical' },
  { value: 'college', label: 'College' },
  { value: 'school', label: 'School' },
];
/** The patterns that belong to no university, such as the daily exam. */
const EVERYBODY = '*';
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export const UniversityBlueprintsTab: React.FC<{ token: string }> = ({ token }) => {
  const [universities, setUniversities] = useState<CatalogInstitutionItem[]>([]);
  const [blueprints, setBlueprints] = useState<BlueprintItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [chosen, setChosen] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [listState, setListState] = useState<LoadState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The code of a new pattern or unit that was saved while the page could not be read again: its form is still open, and it may save again. */
  const [unread, setUnread] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  const load = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const [inst, bp, subj] = await Promise.all([StaffPortalApi.listCatalogInstitutions(token), StaffPortalApi.listBlueprints(token), StaffApi.listSubjects()]);
      setUniversities(inst.institutions);
      setBlueprints(bp.items);
      setSubjects(subj.subjects);
      setListState('ready');
      setChosen((was) => (was === EVERYBODY || inst.institutions.some((i) => i.code === was) ? was : inst.institutions[0]?.code ?? ''));
      return true;
    } catch (err) {
      setListState(afterFailure);
      setError(err instanceof Error ? err.message : 'The universities could not be loaded.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  /** Saves, says so, and shows what the server now has. False when it was refused or could not be read back: the form stays open with what was typed. */
  const save = async (what: string, work: () => Promise<unknown>, code: string | null = null): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      // the page still has the old values: closing the form now would let the next edit write them back
      if (!(await load())) { if (code !== null) setUnread(code); setError('It is saved, but the page could not show the new values. Press Reload before you change more.'); return false; }
      setNotice(what);
      setUnread((was) => (was === code ? null : was)); // another save says nothing about the form that is still open
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'It could not be saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const university = universities.find((u) => u.code === chosen) ?? null;
  const patternsOf = (code: string | null) => blueprints.filter((b) => (b.institution_code ?? null) === code);
  const q = search.trim().toLowerCase();
  const found = universities.filter((u) => !q || u.name.toLowerCase().includes(q) || u.code.toLowerCase().includes(q));
  const choose = (code: string) => { setChosen(code); setNotice(null); setError(null); setUnread(null); };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">University exams &amp; blueprints</h1>
          <p className="mt-1 text-sm text-[#5C5650]">Each university, its units, and how many questions and marks every exam has.</p>
        </div>
        <ConsoleButton variant="secondary" onClick={() => { setRound((n) => n + 1); void load(); }} disabled={loading}>{loading ? 'Loading…' : 'Reload'}</ConsoleButton>
      </header>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-3 text-sm font-semibold text-[#115E59]">{notice}</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2.6fr)]">
        <div className="space-y-4">
          <div className="lg:hidden">
            <Choice label="University" value={chosen} onChange={(e) => choose(e.target.value)}>
              {universities.map((u) => <option key={u.code} value={u.code}>{u.name} ({u.code})</option>)}
              <option value={EVERYBODY}>For all universities</option>
            </Choice>
          </div>
          <section className="hidden overflow-hidden rounded-2xl border border-[#E2DED8] bg-white lg:block">
            <div className="border-b border-[#E2DED8] p-4">
              <Field label={`Universities (${shown(listState, found.length)})`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or code" />
            </div>
            <ul className="max-h-[32rem] divide-y divide-[#F0EDE8] overflow-y-auto">
              {found.length === 0 && <li className="p-6 text-center text-sm text-[#7A736B]">{emptyMessage(listState, 'universities', 'No universities match this filter.')}</li>}
              {[...found.map((u) => ({ code: u.code, name: u.name, about: `${count(u.units.length, 'unit')} · ${count(patternsOf(u.code).length, 'pattern')}` })),
                ...(q || !['ready', 'stale'].includes(listState) ? [] : [{ code: EVERYBODY, name: 'For all universities', about: count(patternsOf(null).length, 'pattern') }])].map((u) => (
                <li key={u.code}>
                  <button type="button" aria-pressed={chosen === u.code} onClick={() => choose(u.code)} className={`w-full px-4 py-3 text-left ${chosen === u.code ? 'bg-[#FFF4ED]' : 'hover:bg-[#F7F5F2]'}`}>
                    <span className="block text-sm font-bold text-[#1A1715]">{u.name}</span>
                    <span className="mt-0.5 block text-xs text-[#5C5650]">{u.code === EVERYBODY ? '' : `${u.code} · `}{u.about}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <UniversityForm key={chosen} university={university} busy={busy} onSave={(code, payload) => save(`Saved ${payload.name}.`, () => StaffPortalApi.upsertCatalogInstitution(token, code, payload)).then((ok) => { if (ok) setChosen(code); return ok; })} />
        </div>

        <div className="space-y-5">
          {chosen === EVERYBODY ? (
            <>
              <h2 className="font-display text-lg font-extrabold text-[#1A1715]">For all universities</h2>
              <UnitsAndPatterns token={token} unread={unread} onForm={() => setUnread(null)} key={EVERYBODY} university={null} blueprints={patternsOf(null)} allCodes={blueprints.map((b) => b.code)} subjects={subjects} busy={busy}
                onSaveUnit={async () => false} onSavePattern={(d) => save(`Saved ${d.name}.`, () => StaffPortalApi.upsertBlueprint(token, d.code.trim(), payloadOf(d, null)), d.code.trim())} />
            </>
          ) : university ? (
            <>
              <h2 className="font-display text-lg font-extrabold text-[#1A1715]">{university.name} ({university.code})</h2>
              {university.kind !== 'college' && university.kind !== 'school' && <AdmissionTests key={`tests-${university.code}`} token={token} university={university} subjects={subjects} round={round} />}
              <UnitsAndPatterns token={token} unread={unread} onForm={() => setUnread(null)} key={university.code} university={university} blueprints={patternsOf(university.code)} allCodes={blueprints.map((b) => b.code)} subjects={subjects} busy={busy}
                onSaveUnit={(unit, d) => save(`Saved ${d.name}.`, () => StaffPortalApi.upsertCatalogUnit(token, university.code, d.code.trim(), {
                  name: d.name.trim(), examFormat: unit?.examFormat ?? {}, examDate: d.examDate || undefined, examDateSource: d.examDateSource.trim() || undefined, isActive: d.isActive }), d.code.trim())}
                onSavePattern={(d) => save(`Saved ${d.name}.`, () => StaffPortalApi.upsertBlueprint(token, d.code.trim(), payloadOf(d, university.code)), d.code.trim())} />
              <AdmissionDates key={`dates-${university.code}`} university={university} busy={busy}
                onSave={(p) => save(`Saved ${p.label}.`, () => StaffPortalApi.upsertCatalogCycle(token, university.code, p))}
                onDelete={async (label) => { await save(`Deleted ${label}.`, () => StaffPortalApi.deleteCatalogCycle(token, university.code, label)); }} />
            </>
          ) : (
            <p className="rounded-2xl border border-[#E2DED8] bg-white p-10 text-center text-sm text-[#7A736B]">{emptyMessage(listState, 'universities', 'Choose a university.')}</p>
          )}
        </div>
      </div>
    </div>
  );
};

/** Changes the chosen university's own details, or adds a new one. */
function UniversityForm({ university, busy, onSave }: {
  university: CatalogInstitutionItem | null; busy: boolean;
  onSave: (code: string, payload: { name: string; kind: CatalogInstitutionItem['kind']; website?: string; admissionUrl?: string; campus?: string; isActive?: boolean }) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<'closed' | 'edit' | 'new'>('closed');
  const [d, setDraft] = useState({ code: '', name: '', kind: 'private_university' as CatalogInstitutionItem['kind'], website: '' });
  const start = (next: 'edit' | 'new') => {
    setDraft(next === 'edit' && university ? { code: university.code, name: university.name, kind: university.kind, website: university.website ?? '' } : { code: '', name: '', kind: 'private_university', website: '' });
    setMode(next);
  };
  if (mode === 'closed') {
    return (
      <div className="flex flex-wrap gap-2">
        {university && <ConsoleButton variant="secondary" disabled={busy} onClick={() => start('edit')}>Edit {university.code}</ConsoleButton>}
        <ConsoleButton variant="secondary" disabled={busy} onClick={() => start('new')}>+ Add a university</ConsoleButton>
      </div>
    );
  }
  const kept = mode === 'edit' && university ? { admissionUrl: university.admission_url ?? undefined, campus: university.campus ?? undefined, isActive: university.is_active } : {};
  return (
    <form
      aria-label={mode === 'edit' ? `Edit ${d.code}` : 'New university'}
      onSubmit={async (e) => { e.preventDefault(); if (await onSave(d.code.trim().toUpperCase(), { ...kept, name: d.name.trim(), kind: d.kind, website: d.website.trim() || undefined })) setMode('closed'); }}
      className="space-y-4 rounded-2xl border-2 border-[#FF7A36] bg-[#FFFBF8] p-4"
    >
      <Field label="Code" required minLength={2} maxLength={12} disabled={mode === 'edit'} value={d.code} onChange={(e) => setDraft({ ...d, code: e.target.value.toUpperCase() })} />
      <Field label="Name" required minLength={3} value={d.name} onChange={(e) => setDraft({ ...d, name: e.target.value })} />
      <Choice label="Type" value={d.kind} onChange={(e) => setDraft({ ...d, kind: e.target.value as CatalogInstitutionItem['kind'] })}>
        {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
      </Choice>
      <Field label="Website" type="url" value={d.website} placeholder="https://" onChange={(e) => setDraft({ ...d, website: e.target.value })} />
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={busy}>{mode === 'edit' ? 'Save changes' : 'Add university'}</ConsoleButton>
        <ConsoleButton variant="secondary" disabled={busy} onClick={() => setMode('closed')}>Cancel</ConsoleButton>
      </div>
    </form>
  );
}
