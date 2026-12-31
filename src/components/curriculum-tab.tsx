'use client';

// Subjects, their chapters by HSC paper, and topics: the full list, with a place to add or rename at every level.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { chapterLabel, paperName, sameName, similarNames, type CurriculumSubject } from '../lib/paper-plan';
import { StaffPortalApi, type CurriculumEntry } from '../lib/staff-portal-api';
import { ConsoleBadge, ConsoleButton } from './console-ui';

const FIELD = 'mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715]';
const LABEL = 'block text-xs font-semibold text-[#5C5650]';
type Kind = 'subjects' | 'chapters' | 'topics';
const WORD: Record<Kind, string> = { subjects: 'subject', chapters: 'chapter', topics: 'topic' };

/** One small form for adding and for renaming. It warns while typing when the name, or one like it, is already there. */
function EntryForm({ kind, start, existing, paper, nextNumber, onSave, onCancel }: {
  kind: Kind;
  start?: CurriculumEntry;
  existing: (paper: 1 | 2 | null) => string[];
  paper?: 1 | 2 | null;
  nextNumber?: (paper: 1 | 2 | null) => number;
  onSave: (entry: CurriculumEntry) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(start?.name ?? '');
  const [nameBn, setNameBn] = useState(start?.nameBn ?? '');
  const [inPaper, setInPaper] = useState<1 | 2 | null>(start ? start.paper ?? null : paper ?? null);
  const [number, setNumber] = useState(start ? String(start.chapterNumber ?? '') : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const others = existing(inPaper);
  const twin = others.find((n) => sameName(n, name));
  const like = twin || start ? [] : similarNames(name, others);
  const suggested = start ? undefined : nextNumber?.(inPaper);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        ...(kind === 'subjects' ? {} : { nameBn: nameBn.trim() || null }),
        ...(kind === 'chapters' ? { paper: inPaper, chapterNumber: number ? Number(number) : null } : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to save the ${WORD[kind]}.`);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} onChange={() => setError(null)} aria-label={`${start ? 'Rename' : 'Add'} ${WORD[kind]}`} className="space-y-3 rounded-xl border border-[#FDBA74] bg-[#FFF9F5] p-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          Name in English *
          <input autoFocus required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </label>
        {kind !== 'subjects' && (
          <label className={LABEL}>
            Name in Bangla
            <input lang="bn" minLength={2} maxLength={120} value={nameBn} onChange={(e) => setNameBn(e.target.value)} className={FIELD} />
          </label>
        )}
        {kind === 'chapters' && (
          <>
            <label className={LABEL}>
              HSC paper
              <select value={inPaper ?? ''} onChange={(e) => setInPaper(e.target.value ? (Number(e.target.value) as 1 | 2) : null)} className={FIELD}>
                <option value="">No paper</option>
                <option value="1">1st Paper</option>
                <option value="2">2nd Paper</option>
              </select>
            </label>
            <label className={LABEL}>
              Chapter number
              <span className="flex items-center gap-2">
                <input type="number" min={1} max={99} value={number} onChange={(e) => setNumber(e.target.value)} className={FIELD} />
                {suggested && !number && (
                  <button type="button" onClick={() => setNumber(String(suggested))} className="mt-1 min-h-11 shrink-0 rounded-xl border border-[#E2DED8] bg-white px-3 text-xs font-bold text-[#542747]">
                    Use {suggested}
                  </button>
                )}
              </span>
            </label>
          </>
        )}
      </div>
      {twin && <p role="alert" className="text-xs font-semibold text-rose-700">“{twin}” is already there.</p>}
      {like.length > 0 && <p className="text-xs text-amber-800">Already in the list: {like.join(' · ')}. Add a new one only if it is something else.</p>}
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={busy} disabled={Boolean(twin) || name.trim().length < 2}>{start ? 'Save name' : `Add ${WORD[kind]}`}</ConsoleButton>
        <ConsoleButton variant="secondary" onClick={onCancel}>Cancel</ConsoleButton>
      </div>
    </form>
  );
}

export const CurriculumTab: React.FC<{ token: string; canEdit?: boolean }> = ({ token, canEdit = true }) => {
  const [subjects, setSubjects] = useState<CurriculumSubject[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [paper, setPaper] = useState<'all' | 1 | 2>('all');
  const [search, setSearch] = useState('');
  /** The one form that is open: 'add-subjects', 'add-topics-12', 'edit-chapters-7' … */
  const [form, setForm] = useState<string | null>(null);

  const loads = useRef(0); // only the newest answer counts: a slow older one must not hide what was just added
  const load = useCallback(async () => {
    const mine = ++loads.current;
    try {
      const res = await StaffPortalApi.getCurriculum(token);
      if (mine !== loads.current) return;
      setSubjects(res.subjects);
      setState('ready');
      setError(null);
    } catch (err) {
      if (mine !== loads.current) return;
      setState(afterFailure);
      setError(err instanceof Error ? err.message : 'Unable to load the curriculum.');
    }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const subject = subjects.find((s) => s.id === subjectId) ?? subjects[0] ?? null;
  const forms = useRef(0); // which opening of a form this is: a save that ends late must not close a newer one
  const open = (id: string) => { if (id === form) return; forms.current++; setNotice(null); setForm(id); };
  const close = () => { forms.current++; setForm(null); };
  const add = (kind: Kind, parent: { subjectId?: number; chapterId?: number }) => async (entry: CurriculumEntry) => {
    const mine = forms.current;
    const made = await StaffPortalApi.addToCurriculum(token, kind, { ...entry, ...parent });
    setNotice(`Added the ${WORD[kind]} “${made.name}”.`);
    if (mine === forms.current) {
      if (kind === 'subjects') { setSubjectId(made.id); setPaper('all'); setSearch(''); }
      close();
    }
    await load();
  };
  const rename = (kind: Kind, id: number) => async (entry: CurriculumEntry) => {
    const mine = forms.current;
    const saved = await StaffPortalApi.renameInCurriculum(token, kind, id, entry);
    setNotice(`Saved “${saved.name}”.`);
    if (mine === forms.current) close();
    await load();
  };

  const q = search.trim().toLowerCase();
  const hit = (x: { name: string; nameBn: string | null }) => x.name.toLowerCase().includes(q) || (x.nameBn ?? '').includes(search.trim());
  const papers = ([1, 2] as const).filter((p) => subject?.chapters.some((c) => c.paper === p));
  const chapters = (subject?.chapters ?? [])
    .filter((c) => paper === 'all' || c.paper === paper)
    .map((c) => ({ ...c, all: c.topics, topics: !q || hit(c) ? c.topics : c.topics.filter(hit) }))
    .filter((c) => !q || hit(c) || c.topics.length > 0);
  const chapterNames = (p: 1 | 2 | null, but?: number) => (subject?.chapters ?? []).filter((c) => c.id !== but && c.paper === p).map((c) => c.name);
  const nextNumber = (p: 1 | 2 | null) => Math.max(0, ...(subject?.chapters ?? []).filter((c) => c.paper === p).map((c) => c.chapterNumber ?? 0)) + 1;
  const count = (n: number, word: string) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Subjects, chapters &amp; topics</h1>
          <p className="text-xs text-[#5C5650]">
            {canEdit ? 'Questions and exams are sorted by this list. Learners see additions after about 10 minutes, when they refresh or reopen the app.' : 'Questions and exams are sorted by this list. Ask an admin to add to it.'}
          </p>
        </div>
        {canEdit && <ConsoleButton onClick={() => open('add-subjects')}>Add subject</ConsoleButton>}
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-2 text-xs font-semibold text-[#115E59]">{notice}</p>}
      {form === 'add-subjects' && <EntryForm kind="subjects" existing={() => subjects.map((s) => s.name)} onSave={add('subjects', {})} onCancel={close} />}

      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <section aria-label="Subjects" className="min-w-0 rounded-2xl border border-[#E2DED8] bg-white p-3">
          <h2 className="px-2 pb-2 text-xs font-bold text-[#5C5650]">Subjects ({shown(state, subjects.length)})</h2>
          {subjects.length === 0 && <p className="p-2 text-xs text-[#7A736B]">{emptyMessage(state, 'subjects', 'No subjects yet.')}</p>}
          <ul className="flex gap-1.5 overflow-x-auto lg:flex-col">
            {subjects.map((s) => (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  aria-current={s.id === subject?.id ? 'true' : undefined}
                  onClick={() => { setSubjectId(s.id); setPaper('all'); setSearch(''); close(); }}
                  className={`min-h-11 w-full rounded-xl px-3 py-2 text-left ${s.id === subject?.id ? 'bg-[#542747] text-white' : 'text-[#1A1715] hover:bg-[#F7F5F2]'}`}
                >
                  <span className="block text-xs font-bold">{s.name}</span>
                  <span className={`block text-[11px] ${s.id === subject?.id ? 'text-[#E5DCE2]' : 'text-[#5C5650]'}`}>
                    {count(s.chapters.length, 'chapter')} · {count(s.chapters.reduce((n, c) => n + c.topics.length, 0), 'topic')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {subject && (
          <section aria-label={subject.name} className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#1A1715]">{subject.name}</h2>
              {canEdit && (
                <div className="flex gap-2">
                  <ConsoleButton variant="ghost" onClick={() => open(`edit-subjects-${subject.id}`)}>Rename</ConsoleButton>
                  <ConsoleButton variant="secondary" onClick={() => open('add-chapters')}>Add chapter</ConsoleButton>
                </div>
              )}
            </div>
            {form === `edit-subjects-${subject.id}` && (
              <EntryForm key={subject.id} kind="subjects" start={{ name: subject.name }} existing={() => subjects.filter((s) => s.id !== subject.id).map((s) => s.name)} onSave={rename('subjects', subject.id)} onCancel={close} />
            )}
            {form === 'add-chapters' && (
              <EntryForm kind="chapters" paper={paper === 'all' ? (papers.length ? 1 : null) : paper} existing={(p) => chapterNames(p)} nextNumber={nextNumber} onSave={add('chapters', { subjectId: subject.id })} onCancel={close} />
            )}
            <div className="flex flex-wrap gap-2">
              {papers.length > 0 && (['all', ...papers] as const).map((p) => (
                <button key={p} type="button" aria-pressed={paper === p} onClick={() => setPaper(p)}
                  className={`min-h-11 rounded-xl px-4 text-xs font-bold ${paper === p ? 'bg-[#542747] text-white' : 'border border-[#E2DED8] bg-white text-[#1A1715]'}`}>
                  {p === 'all' ? 'All papers' : paperName(p)}
                </button>
              ))}
              <input aria-label="Find a chapter or topic" placeholder="Find a chapter or topic" value={search} onChange={(e) => setSearch(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-xl border border-[#E2DED8] bg-white px-3 text-sm text-[#1A1715]" />
            </div>
            {chapters.length === 0 && (
              <p className="rounded-2xl border border-[#E2DED8] bg-white p-6 text-center text-xs text-[#7A736B]">{q ? 'No chapter or topic with that name.' : 'No chapters here yet.'}</p>
            )}
            {chapters.map((c) => (
              <article key={c.id} className="rounded-2xl border border-[#E2DED8] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#1A1715]">{chapterLabel(c)}</h3>
                    {c.nameBn && <p lang="bn" className="text-xs text-[#5C5650]">{c.nameBn}</p>}
                    <p className="mt-0.5 text-[11px] text-[#5C5650]">{c.paper ? `${paperName(c.paper)} · ` : ''}{count(c.all.reduce((n, t) => n + t.questions, 0), 'question')}</p>
                  </div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <ConsoleButton variant="ghost" onClick={() => open(`edit-chapters-${c.id}`)} aria-label={`Rename ${c.name}`}>Rename</ConsoleButton>
                      <ConsoleButton variant="secondary" onClick={() => open(`add-topics-${c.id}`)} aria-label={`Add topic to ${c.name}`}>Add topic</ConsoleButton>
                    </div>
                  )}
                </div>
                <div className="mt-3 space-y-2">
                  {form === `edit-chapters-${c.id}` && (
                    <EntryForm kind="chapters" start={{ name: c.name, nameBn: c.nameBn, paper: c.paper as 1 | 2 | null, chapterNumber: c.chapterNumber }} existing={(p) => chapterNames(p, c.id)} onSave={rename('chapters', c.id)} onCancel={close} />
                  )}
                  {form === `add-topics-${c.id}` && <EntryForm kind="topics" existing={() => c.all.map((t) => t.name)} onSave={add('topics', { chapterId: c.id })} onCancel={close} />}
                  {c.all.length === 0 && <p className="text-xs text-amber-800">No topics yet. Questions can only be put into a topic, so add at least one.</p>}
                  <ul className="divide-y divide-[#EFECE8]">
                    {c.topics.map((t) => (
                      <li key={t.id} className="py-2">
                        {form === `edit-topics-${t.id}` ? (
                          <EntryForm kind="topics" start={{ name: t.name, nameBn: t.nameBn }} existing={() => c.all.filter((x) => x.id !== t.id).map((x) => x.name)} onSave={rename('topics', t.id)} onCancel={close} />
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 text-xs text-[#1A1715]">
                              {t.name}{t.nameBn && <span lang="bn" className="ml-2 text-[#5C5650]">{t.nameBn}</span>}
                            </span>
                            <span className="flex items-center gap-1.5">
                              {t.inReview > 0 && <ConsoleBadge tone="warning">{t.inReview} in review</ConsoleBadge>}
                              <ConsoleBadge tone={t.questions ? 'teal' : 'error'}>{t.questions ? count(t.questions, 'question') : 'No questions'}</ConsoleBadge>
                              {canEdit && <ConsoleButton variant="ghost" onClick={() => open(`edit-topics-${t.id}`)} aria-label={`Rename ${t.name}`}>Rename</ConsoleButton>}
                            </span>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
};
