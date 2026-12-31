'use client';

// Puts an exam together in four steps: its kind, what it covers, the questions, and when it runs. Every field starts with a suggestion
// that follows the choices until staff type their own, and the server checks the paper before anything is saved.
import React, { useEffect, useMemo, useState } from 'react';
import {
  chapterLabel, drawable, emptyScope, EXAM_KINDS, MAX_QUESTIONS, overLimit, paperName, partsOf, shareQuestions, slugOf, suggestCategory, suggestTitle,
  type CurriculumSubject, type ExamKind, type Level, type Scope,
} from '../lib/paper-plan';
import { StaffPortalApi, type BlueprintItem, type CatalogInstitutionItem, type ExamCategoryItem, type ExamCheck } from '../lib/staff-portal-api';
import { ConsoleButton } from './console-ui';

const FIELD = 'mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] disabled:opacity-50';
const LABEL = 'block min-w-0 text-xs font-semibold text-[#5C5650]';
const LEVELS: { id: Level; label: string }[] = [
  { id: 'mixed', label: 'Mixed' }, { id: 'easy', label: 'Easy only' }, { id: 'medium', label: 'Medium only' }, { id: 'hard', label: 'Hard only' },
];

const local = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const inHours = (h: number) => { const d = new Date(Date.now() + h * 3_600_000); d.setMinutes(0, 0, 0); return local(d); };
const toggled = (list: number[], ids: number[]) => (ids.every((i) => list.includes(i)) ? list.filter((i) => !ids.includes(i)) : [...new Set([...list, ...ids])]);
const num = (n: number) => n.toLocaleString('en');

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3 border-t border-[#E2DED8] pt-4 first:border-0 first:pt-0">
      <h3 className="flex items-center gap-2 text-sm font-bold text-[#1A1715]">
        <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[#542747] text-[11px] text-white">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}
function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-11 rounded-xl border px-3.5 py-2 text-left text-xs font-bold ${on ? 'border-[#542747] bg-[#542747] text-white' : 'border-[#E2DED8] bg-white text-[#1A1715] hover:bg-[#F7F5F2]'}`}>
      {children}
    </button>
  );
}

export interface ExamBuilderProps {
  token: string;
  categories: ExamCategoryItem[];
  institutions: CatalogInstitutionItem[];
  blueprints: BlueprintItem[];
  curriculum: CurriculumSubject[];
  onSaved: (notice: string) => void | Promise<void>;
}

export const ExamBuilder: React.FC<ExamBuilderProps> = ({ token, categories, institutions, blueprints, curriculum, onSaved }) => {
  const [kind, setKind] = useState<ExamKind>('model');
  const [source, setSource] = useState<'pattern' | 'own'>('pattern');
  const [pickedBlueprint, setPickedBlueprint] = useState('');
  const [scope, setScope] = useState<Scope>(emptyScope);
  // while picking chapters or topics: which subject and paper the list shows
  const [browse, setBrowse] = useState<{ subjectId: number | null; paper: number | null; search: string }>({ subjectId: null, paper: null, search: '' });
  const [level, setLevel] = useState<Level>('mixed');
  // undefined = not touched: the suggestion stands
  const [own, setOwn] = useState<{ total?: number; title?: string; slug?: string; category?: string; institution?: string; unit?: string; minutes?: string }>({});
  const [ownCounts, setOwnCounts] = useState<Record<string, number>>({});
  const [opensAt, setOpensAt] = useState(() => inHours(24));
  const [closesAt, setClosesAt] = useState(() => inHours(26));
  const [marks, setMarks] = useState('1');
  const [negative, setNegative] = useState('');
  const [check, setCheck] = useState<{ of: string; result: ExamCheck | null; error?: string } | null>(null);
  const [round, setRound] = useState(0); // goes up when an exam is made: the same request then has another answer
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const usesPattern = kind === 'model' && source === 'pattern';
  const patterns = blueprints.filter((b) => b.is_active !== false);
  const blueprint = usesPattern ? patterns.find((b) => b.code === pickedBlueprint) ?? patterns[0] ?? null : null;

  const parts = useMemo(() => (usesPattern ? [] : partsOf(kind, scope, curriculum)), [usesPattern, kind, scope, curriculum]);
  const available = parts.reduce((n, p) => n + p.available, 0);
  const total = own.total ?? Math.min(EXAM_KINDS.find((k) => k.id === kind)!.questions, available);
  const counts = useMemo(() => ({ ...shareQuestions(parts, total), ...Object.fromEntries(Object.entries(ownCounts).filter(([k]) => parts.some((p) => p.key === k))) }), [parts, total, ownCounts]);
  const asked = parts.filter((p) => counts[p.key]! > 0).map((p) => ({ title: p.title, topicIds: p.topicIds, count: counts[p.key]! }));
  const questions = usesPattern ? (blueprint?.sections ?? []).reduce((n, s) => n + s.count, 0) : asked.reduce((n, p) => n + p.count, 0);

  const title = own.title ?? (usesPattern ? (blueprint ? `${blueprint.name} Model Test` : '') : suggestTitle(kind, scope, curriculum));
  const slug = own.slug ?? slugOf(title, opensAt);
  const category = own.category ?? suggestCategory(kind, categories);
  const institution = own.institution ?? blueprint?.institution_code ?? '';
  const unit = own.unit ?? (institution === blueprint?.institution_code ? blueprint?.unit_code ?? '' : '');
  const minutes = own.minutes ?? String(Math.min(300, Math.max(5, questions)));
  const windowOk = Boolean(opensAt && closesAt && new Date(closesAt) > new Date(opensAt));
  const units = institutions.find((i) => i.code === institution)?.units ?? [];

  const missing = usesPattern ? (blueprint ? null : 'Choose a university pattern.')
    : kind === 'model' && !scope.subjectIds.length ? 'Choose the subjects of the model test.'
    : (kind === 'paper' || kind === 'subject') && !scope.subjectIds.length ? 'Choose a subject.'
    : kind === 'paper' && scope.paper === null ? 'Choose the 1st or the 2nd paper.'
    : kind === 'chapter' && !scope.chapterIds.length ? 'Choose at least one chapter.'
    : kind === 'topic' && !scope.topicIds.length ? 'Choose at least one topic.'
    : !available ? 'There are no questions for this choice yet.' : null;
  const problem = missing
    ?? (questions < 1 ? 'Ask at least one question.' : null)
    ?? (questions > MAX_QUESTIONS ? `A paper has at most ${MAX_QUESTIONS} questions; this one has ${questions}.` : null)
    ?? (usesPattern ? null : overLimit(asked))
    ?? (title.trim().length < 3 ? 'Give the exam a title.' : null)
    ?? (!/^[a-z0-9-]{3,80}$/.test(slug) ? 'The page address may only have small English letters, numbers and dashes.' : null)
    ?? (!category ? 'No exam category exists yet. Add one in the admin panel.' : null)
    ?? (!windowOk ? 'The exam must close after it opens.' : null)
    ?? (new Date(closesAt) <= new Date() ? 'The exam would already be over. Choose a later time.' : null)
    ?? (!(Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 300) ? 'The time must be 1 to 300 whole minutes.' : null)
    ?? (!(Number(marks) > 0) ? 'Marks for a right answer must be more than 0.' : null)
    ?? (negative !== '' && !(Number(negative) >= 0) ? 'The negative mark cannot be below 0.' : null);

  // ---------- the server's look at it, shortly after the last change ----------
  const request = problem ? null : JSON.stringify({
    slug, categorySlug: category, institutionCode: institution || undefined, opensAt: new Date(opensAt).toISOString(), closesAt: new Date(closesAt).toISOString(),
    ...(usesPattern ? {} : { parts: asked, level }),
  });
  useEffect(() => {
    if (!request) return;
    let current = true;
    const timer = setTimeout(() => {
      StaffPortalApi.checkExam(token, JSON.parse(request))
        .then((result) => { if (current) setCheck({ of: request, result }); })
        .catch((err) => { if (current) setCheck({ of: request, result: null, error: err instanceof Error ? err.message : 'The check did not work.' }); });
    }, 500);
    return () => { current = false; clearTimeout(timer); };
  }, [request, token, round]);
  const checked = check && check.of === request ? check : null;
  const short = checked?.result?.parts.filter((p) => p.found < p.wanted) ?? [];
  // no saving before the check has answered; one that failed does not stand in the way
  const blocked = !checked || Boolean(checked.result && (!checked.result.slugFree || short.length));

  // ---------- choosing ----------
  const chooseKind = (next: ExamKind) => {
    setKind(next); setScope(emptyScope); setOwnCounts({}); setOwn({}); setError(null);
    setLevel('mixed'); setMarks('1'); setNegative('');
    setBrowse({ subjectId: null, paper: null, search: '' });
  };
  const cover = (next: Partial<Scope>) => { setScope((s) => ({ ...s, ...next })); setOwnCounts({}); };
  const papersOf = (s: CurriculumSubject | undefined) => ([1, 2] as const).filter((p) => s?.chapters.some((c) => c.paper === p));
  const oneSubject = curriculum.find((s) => s.id === scope.subjectIds[0]);
  const shownSubject = curriculum.find((s) => s.id === browse.subjectId) ?? curriculum[0];
  const q = browse.search.trim().toLowerCase();
  const listed = (shownSubject?.chapters ?? [])
    .filter((c) => browse.paper === null || c.paper === browse.paper)
    .filter((c) => !q || `${c.name} ${c.nameBn ?? ''} ${c.topics.map((t) => `${t.name} ${t.nameBn ?? ''}`).join(' ')}`.toLowerCase().includes(q));

  const useWhatIsThere = () => {
    // the answer has the asked parts in their order; two of them may have the same title
    const found = checked!.result!.parts.map((p) => p.found);
    const askedKeys = parts.filter((p) => counts[p.key]! > 0).map((p) => p.key);
    setOwnCounts(Object.fromEntries(parts.map((p) => [p.key, Math.min(counts[p.key]!, found[askedKeys.indexOf(p.key)] ?? 0)])));
  };

  const startOver = () => { chooseKind(kind); setCheck(null); setRound((n) => n + 1); };
  const save = async (publish: boolean) => {
    if (problem || blocked || saving) return;
    setSaving(publish ? 'publish' : 'draft');
    setError(null);
    const name = title.trim();
    let created = false;
    try {
      const { id } = await StaffPortalApi.createManagementExam(token, {
        slug, title: name, categorySlug: category, institutionCode: institution || undefined, unitCode: unit || undefined,
        opensAt: new Date(opensAt).toISOString(), closesAt: new Date(closesAt).toISOString(), durationSec: Number(minutes) * 60,
        marksPerCorrect: Number(marks), ...(negative === '' ? {} : { negativeMark: Number(negative) }),
        shuffleOptions: true, isPublic: true,
        ...(usesPattern ? { blueprintCode: blueprint!.code } : { parts: asked, level }),
      });
      created = true;
      if (publish) await StaffPortalApi.publishManagementExam(token, id);
      startOver();
      await onSaved(publish ? `“${name}” is published with ${questions} questions.` : `“${name}” is saved as a draft. Publish it from the list when it is ready.`);
    } catch (err) {
      const why = err instanceof Error ? err.message : 'Unable to save the exam.';
      if (created) { startOver(); await onSaved(`“${name}” is saved as a draft, but it could not be published: ${why}`); } else setError(why);
    } finally {
      setSaving(null);
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(false); }} aria-label="New exam" className="min-w-0 space-y-5 rounded-2xl border border-[#E2DED8] bg-white p-5">
      <h2 className="font-display text-base font-bold text-[#1A1715]">New exam</h2>

      <Step n={1} title="What kind of exam?">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {EXAM_KINDS.map((k) => (
            <Choice key={k.id} on={kind === k.id} onClick={() => chooseKind(k.id)}>
              {k.label}
              <span className={`block text-[11px] font-medium ${kind === k.id ? 'text-[#E5DCE2]' : 'text-[#5C5650]'}`}>{k.hint}</span>
            </Choice>
          ))}
        </div>
      </Step>

      <Step n={2} title="What does it cover?">
        {kind === 'model' && (
          <div className="flex flex-wrap gap-2">
            <Choice on={source === 'pattern'} onClick={() => { setSource('pattern'); setOwn({}); }}>A university’s pattern</Choice>
            <Choice on={source === 'own'} onClick={() => { setSource('own'); setOwn({}); }}>Choose the subjects</Choice>
          </div>
        )}
        {usesPattern && (
          <>
            <label className={LABEL}>
              Pattern
              <select value={blueprint?.code ?? ''} onChange={(e) => { setPickedBlueprint(e.target.value); setOwn({}); }} className={FIELD}>
                {!patterns.length && <option value="">No patterns yet</option>}
                {patterns.map((b) => <option key={b.code} value={b.code}>{b.name}{b.semester ? ` · ${b.semester}` : ''}</option>)}
              </select>
            </label>
            {blueprint && (
              <p className="text-xs text-[#5C5650]">
                {(blueprint.sections ?? []).map((s) => `${curriculum.find((c) => c.code === s.subjectCode)?.name ?? s.subjectCode} ${s.count}`).join(' · ')}. Every learner gets their own questions.
              </p>
            )}
          </>
        )}
        {!usesPattern && !curriculum.length && <p className="text-xs text-[#7A736B]">The subjects have not loaded.</p>}
        {!usesPattern && (kind === 'model' || kind === 'paper' || kind === 'subject') && (
          <div className="flex flex-wrap gap-2">
            {curriculum.filter((s) => kind !== 'paper' || papersOf(s).length > 0).map((s) => (
              <Choice key={s.id} on={scope.subjectIds.includes(s.id)}
                onClick={() => (kind === 'model' ? cover({ subjectIds: toggled(scope.subjectIds, [s.id]) }) : cover({ subjectIds: [s.id], paper: papersOf(s).length === 1 ? papersOf(s)[0]! : null }))}>
                {s.name}
                <span className={`ml-1.5 font-medium ${scope.subjectIds.includes(s.id) ? 'text-[#E5DCE2]' : 'text-[#5C5650]'}`}>{num(drawable(s.chapters.flatMap((c) => c.topics)))}</span>
              </Choice>
            ))}
          </div>
        )}
        {kind === 'paper' && oneSubject && (
          <div className="flex flex-wrap gap-2">
            {papersOf(oneSubject).map((p) => <Choice key={p} on={scope.paper === p} onClick={() => cover({ paper: p })}>{paperName(p)}</Choice>)}
          </div>
        )}
        {(kind === 'chapter' || kind === 'topic') && curriculum.length > 0 && (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className={LABEL}>
                Subject
                <select value={shownSubject?.id ?? ''} onChange={(e) => setBrowse({ subjectId: Number(e.target.value), paper: null, search: '' })} className={FIELD}>
                  {curriculum.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className={LABEL}>
                Paper
                <select value={browse.paper ?? ''} disabled={!papersOf(shownSubject).length} onChange={(e) => setBrowse((b) => ({ ...b, paper: e.target.value ? Number(e.target.value) : null }))} className={FIELD}>
                  <option value="">All papers</option>
                  {papersOf(shownSubject).map((p) => <option key={p} value={p}>{paperName(p)}</option>)}
                </select>
              </label>
              <label className={LABEL}>
                Find
                <input value={browse.search} placeholder="Chapter or topic" onChange={(e) => setBrowse((b) => ({ ...b, search: e.target.value }))} className={FIELD} />
              </label>
            </div>
            <ul className="max-h-80 space-y-1 overflow-y-auto rounded-xl border border-[#E2DED8] p-2">
              {!listed.length && <li className="p-3 text-xs text-[#7A736B]">Nothing with that name in {shownSubject?.name}.</li>}
              {listed.map((c) => {
                const usable = c.topics.filter((t) => t.drawable > 0).map((t) => t.id);
                const all = kind === 'chapter' ? scope.chapterIds.includes(c.id) : usable.length > 0 && usable.every((t) => scope.topicIds.includes(t));
                return (
                  <li key={c.id}>
                    <label className={`flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-xs font-bold text-[#1A1715] ${usable.length ? 'cursor-pointer hover:bg-[#F7F5F2]' : 'opacity-60'}`}>
                      <input type="checkbox" checked={all} disabled={!usable.length} className="h-4 w-4 accent-[#542747]"
                        onChange={() => cover(kind === 'chapter' ? { chapterIds: toggled(scope.chapterIds, [c.id]) } : { topicIds: toggled(scope.topicIds, usable) })} />
                      <span className="min-w-0 flex-1">{chapterLabel(c)}{c.paper && <span className="font-medium text-[#5C5650]"> · {paperName(c.paper)}</span>}</span>
                      <span className="shrink-0 font-medium text-[#5C5650]">{usable.length ? num(drawable(c.topics)) : 'No questions'}</span>
                    </label>
                    {kind === 'topic' && c.topics.map((t) => (
                      <label key={t.id} className={`ml-6 flex min-h-11 items-center gap-2.5 rounded-lg px-2 text-xs text-[#1A1715] ${t.drawable ? 'cursor-pointer hover:bg-[#F7F5F2]' : 'opacity-60'}`}>
                        <input type="checkbox" checked={scope.topicIds.includes(t.id)} disabled={!t.drawable} onChange={() => cover({ topicIds: toggled(scope.topicIds, [t.id]) })} className="h-4 w-4 accent-[#542747]" />
                        <span className="min-w-0 flex-1">{t.name}</span>
                        <span className="shrink-0 text-[#5C5650]">{t.drawable ? num(t.drawable) : 'No questions'}</span>
                      </label>
                    ))}
                  </li>
                );
              })}
            </ul>
            {(scope.chapterIds.length > 0 || scope.topicIds.length > 0) && (
              <p className="flex flex-wrap items-center gap-2 text-xs text-[#1A1715]">
                Chosen: {parts.map((p) => p.title).join(', ')}
                <button type="button" onClick={() => cover({ chapterIds: [], topicIds: [] })} className="min-h-11 px-2 font-bold text-rose-700">Clear</button>
              </p>
            )}
          </>
        )}
      </Step>

      {!missing && (
        <>
          <Step n={3} title="Questions">
            {usesPattern ? <p className="text-xs text-[#5C5650]">{questions} questions, as the pattern says.</p> : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={LABEL}>
                    Number of questions
                    <input type="number" min={1} max={Math.min(MAX_QUESTIONS, available)} value={questions} className={FIELD}
                      onChange={(e) => { setOwn((o) => ({ ...o, total: Math.max(0, Number(e.target.value) || 0) })); setOwnCounts({}); }} />
                  </label>
                  <label className={LABEL}>
                    Difficulty
                    <select value={level} onChange={(e) => setLevel(e.target.value as Level)} className={FIELD}>
                      {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                    </select>
                  </label>
                </div>
                {parts.length > 1 && (
                  <details open={parts.length <= 8} className="rounded-xl border border-[#E2DED8] p-3">
                    <summary className="min-h-8 cursor-pointer text-xs font-bold text-[#1A1715]">Shared over {parts.length} parts; change any number</summary>
                    <ul className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                      {parts.map((p) => (
                        <li key={p.key}>
                          <label className="flex min-h-11 items-center justify-between gap-2 text-xs text-[#1A1715]">
                            <span className="min-w-0">{p.title}</span>
                            <input type="number" min={0} max={Math.min(MAX_QUESTIONS, p.available)} value={counts[p.key]}
                              onChange={(e) => setOwnCounts((o) => ({ ...counts, ...o, [p.key]: Math.min(p.available, Math.max(0, Math.floor(Number(e.target.value) || 0))) }))}
                              className="h-11 w-20 shrink-0 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-sm" />
                          </label>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </Step>

          <Step n={4} title="Name, time and marks">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>Title<input value={title} maxLength={200} onChange={(e) => setOwn((o) => ({ ...o, title: e.target.value }))} className={FIELD} /></label>
              <label className={LABEL}>Page address<input value={slug} maxLength={80} onChange={(e) => setOwn((o) => ({ ...o, slug: e.target.value.toLowerCase() }))} className={`${FIELD} font-mono`} /></label>
              <label className={LABEL}>
                Category
                <select value={category} onChange={(e) => setOwn((o) => ({ ...o, category: e.target.value }))} className={FIELD}>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </label>
              <label className={LABEL}>
                University
                <select value={institution} onChange={(e) => setOwn((o) => ({ ...o, institution: e.target.value, unit: '' }))} className={FIELD}>
                  <option value="">All universities</option>
                  {institutions.map((i) => <option key={i.code} value={i.code}>{i.name} ({i.code})</option>)}
                </select>
              </label>
              {units.length > 0 && (
                <label className={LABEL}>
                  Unit
                  <select value={unit} onChange={(e) => setOwn((o) => ({ ...o, unit: e.target.value }))} className={FIELD}>
                    <option value="">Any unit</option>
                    {units.map((u) => <option key={u.code} value={u.code}>{u.code} · {u.name}</option>)}
                  </select>
                </label>
              )}
              <label className={LABEL}>
                Time to answer (minutes)
                <input type="number" min={1} max={300} value={minutes} onChange={(e) => setOwn((o) => ({ ...o, minutes: e.target.value }))} className={FIELD} />
              </label>
              <label className={LABEL}>Opens<input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} className={FIELD} /></label>
              <label className={LABEL}>Closes<input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} className={FIELD} /></label>
              <label className={LABEL}>Marks for a right answer<input type="number" step="0.25" min={0.25} value={marks} onChange={(e) => setMarks(e.target.value)} className={FIELD} /></label>
              <label className={LABEL}>
                Taken off for a wrong answer
                <input type="number" step="0.05" min={0} value={negative} placeholder={institution ? 'The university’s own rule' : 'Nothing'} onChange={(e) => setNegative(e.target.value)} className={FIELD} />
              </label>
            </div>
          </Step>
        </>
      )}

      <div aria-live="polite" className="space-y-2 rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3.5 text-xs text-[#1A1715]">
        {problem ? <p>{problem}</p> : (
          <>
            <p className="font-bold">{questions} questions · {minutes} minutes · {num(questions * Number(marks))} marks</p>
            {!checked && <p>Checking the paper…</p>}
            {checked?.error && <p className="text-amber-800">The paper could not be checked ({checked.error}). You can still save it.</p>}
            {checked?.result && !checked.result.slugFree && <p className="font-semibold text-rose-700">Another exam already has this page address. Change it above.</p>}
            {checked?.result?.clash && <p className="text-amber-800">“{checked.result.clash.title}” of the same category is open at that time, so this one cannot be published until one of them moves. A draft can be saved.</p>}
            {short.length > 0 && (
              <div className="space-y-2 text-rose-700">
                <p className="font-semibold">Too few questions: {short.slice(0, 5).map((p) => `${p.title} has ${p.found} of ${p.wanted}`).join('; ')}{short.length > 5 ? `; and ${short.length - 5} more` : ''}.</p>
                <ConsoleButton variant="secondary" onClick={useWhatIsThere}>Use what is there</ConsoleButton>
              </div>
            )}
            {checked?.result && !blocked && !checked.result.clash && <p className="font-semibold text-[#115E59]">Ready to save.</p>}
          </>
        )}
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <ConsoleButton type="submit" loading={saving === 'draft'} disabled={Boolean(problem) || blocked || saving !== null}>Save as draft</ConsoleButton>
        <ConsoleButton variant="secondary" loading={saving === 'publish'} loadingLabel="Publishing…" onClick={() => void save(true)}
          disabled={Boolean(problem) || blocked || saving !== null || Boolean(checked?.result?.clash)}>Save and publish</ConsoleButton>
      </div>
    </form>
  );
};
