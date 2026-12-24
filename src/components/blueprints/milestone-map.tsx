'use client';

import React, { useState } from 'react';
import { StaffPortalApi } from '../../lib/staff-portal-api';
import { addMilestone, mapProblem, moveTopic, topicNames, type Milestone, type MilestoneMapItem } from '../../lib/milestones';
import { ConfirmDialog, ConsoleBadge, ConsoleButton } from '../console-ui';
import { Field } from './fields';

type Names = ReturnType<typeof topicNames>;
const say = (err: unknown, otherwise: string) => (err instanceof Error ? err.message : otherwise);

/** The milestones of one exam: the server proposes them, staff arrange and approve them. Learners see only an approved map. */
export function MilestoneMap({ token, code, name, onUnsaved }: { token: string; code: string; name: string; /** true while there are changes nobody saved */ onUnsaved?: (on: boolean) => void }) {
  const [map, setMap] = useState<MilestoneMapItem | null>(null);
  const [list, setList] = useState<Milestone[]>([]);
  const [names, setNames] = useState<Names>(new Map());
  const [all, setAll] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const show = (m: MilestoneMapItem) => { setMap(m); setList(m.milestones); setChanged(m.draft); onUnsaved?.(false); };
  const load = async () => {
    setOpen(true); setBusy(true); setProblem(null); setNotice(null);
    try {
      const [m, tree] = await Promise.all([StaffPortalApi.getMilestoneMap(token, code), StaffPortalApi.getCurriculumTree()]);
      show(m); setNames(topicNames(tree)); setAll(m.milestones.flatMap((x) => x.topicIds));
    } catch (err) { setMap(null); setProblem(say(err, 'The milestones could not be loaded.')); } finally { setBusy(false); }
  };
  const change = (next: Milestone[]) => { setList(next); setChanged(true); setProblem(null); setNotice(null); onUnsaved?.(true); };
  const title = (i: number, lang: 'en' | 'bn', value: string) => change(list.map((m, k) => (k === i ? { ...m, title: { ...m.title, [lang]: value } } : m)));
  const save = async () => {
    const wrong = mapProblem(list); if (wrong) { setProblem(wrong); return; }
    setBusy(true); setProblem(null);
    try {
      const milestones = list.map((m) => ({ ...m, title: { en: m.title.en.trim(), bn: m.title.bn.trim() } }));
      const { version } = await StaffPortalApi.saveMilestoneMap(token, code, { version: map!.version, milestones });
      setMap({ ...map!, version, milestones, draft: false }); setList(milestones); setChanged(false); onUnsaved?.(false); setNotice('Saved. Learners get it once it is approved.');
    } catch (err) { setProblem(say(err, 'It could not be saved.')); } finally { setBusy(false); }
  };
  const approve = async () => {
    setAsking(false); setBusy(true); setProblem(null);
    try { const { approvedVersion } = await StaffPortalApi.approveMilestoneMap(token, code, map!.version); setMap({ ...map!, approvedVersion }); setNotice('Approved. Learners preparing for this exam have these milestones now.'); }
    catch (err) { setProblem(say(err, 'It could not be approved.')); } finally { setBusy(false); }
  };

  if (!open) return <button type="button" onClick={() => void load()} aria-label={`Milestones of ${name}`} className="mt-3 min-h-10 text-sm font-bold text-[#C2410C] hover:underline">Milestones</button>;
  const placed = new Set(list.flatMap((m) => m.topicIds)); const loose = all.filter((t) => !placed.has(t));
  const live = !!map && map.approvedVersion === map.version && !changed;
  const topic = (id: number, at: string) => {
    const t = names.get(id);
    return (
      <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
        <span className="min-w-0 text-sm text-[#1A1715]">{t?.name ?? `Topic ${id}`}<span className="block text-xs text-[#7A736B]">{t ? `${t.subject} · ${t.chapter}` : ''}</span></span>
        <select aria-label={`Milestone of ${t?.name ?? id}`} value={at} disabled={busy} onChange={(e) => change(moveTopic(list, id, e.target.value))} className="h-10 max-w-48 rounded-lg border border-[#E2DED8] bg-white px-2 text-sm">
          <option value="">In no milestone</option>
          {list.map((m, i) => <option key={m.id} value={m.id}>{i + 1}. {m.title.en || 'No name yet'}</option>)}
        </select>
      </li>
    );
  };
  return (
    <section aria-label={`Milestones of ${name}`} className="mt-4 space-y-4 rounded-xl border border-[#E2DED8] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-bold text-[#1A1715]">Milestones</h5>
        {map && <ConsoleBadge>{live ? 'Learners have this' : map.approvedVersion ? 'Changed since it was approved' : 'Not approved yet'}</ConsoleBadge>}
      </div>
      {busy && !map && <p className="text-sm text-[#5C5650]">Loading…</p>}
      {map && (
        <>
          <p className="text-sm text-[#5C5650]">{map.draft ? 'This is a proposal made from the subjects of this exam. Check the groups and the names, then save.' : 'A learner proves every topic of a milestone, then takes its check.'}</p>
          {list.map((m, i) => (
            <fieldset key={m.id} className="rounded-xl bg-[#FAF8F5] p-3">
              <legend className="sr-only">Milestone {i + 1}</legend>
              <div className="flex flex-wrap items-end gap-3">
                <Field label={`${i + 1}. Name in English`} className="min-w-40 flex-1" value={m.title.en} disabled={busy} maxLength={120} onChange={(e) => title(i, 'en', e.target.value)} />
                <Field label="Name in Bangla" className="min-w-40 flex-1" lang="bn" value={m.title.bn} disabled={busy} maxLength={120} onChange={(e) => title(i, 'bn', e.target.value)} />
                <button type="button" disabled={busy || m.topicIds.length > 0} title={m.topicIds.length ? 'Move its topics first' : undefined} aria-label={`Remove milestone ${i + 1}`} onClick={() => change(list.filter((_, k) => k !== i))} className="h-10 px-2 text-sm font-bold text-rose-700 disabled:opacity-30">Remove</button>
              </div>
              <ul className="mt-2 divide-y divide-[#EFEBE5]">{m.topicIds.map((t) => topic(t, m.id))}</ul>
            </fieldset>
          ))}
          {loose.length > 0 && <div><h6 className="text-sm font-bold text-[#1A1715]">In no milestone ({loose.length})</h6><p className="text-xs text-[#7A736B]">Learners are not asked to prove these.</p><ul className="divide-y divide-[#EFEBE5]">{loose.map((t) => topic(t, ''))}</ul></div>}
          <button type="button" disabled={busy || list.length >= 12} onClick={() => change(addMilestone(list))} className="min-h-10 text-sm font-bold text-[#C2410C] hover:underline">+ Add a milestone</button>
        </>
      )}
      {problem && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{problem}</p>}
      {notice && <p role="status" className="text-sm font-semibold text-[#115E59]">{notice}</p>}
      <div className="flex flex-wrap gap-2">
        {map ? <ConsoleButton disabled={busy || !changed} onClick={() => void save()}>Save</ConsoleButton> : !busy && <ConsoleButton onClick={() => void load()}>Try again</ConsoleButton>}
        {map && !map.draft && <ConsoleButton variant="secondary" disabled={busy || changed || live} onClick={() => setAsking(true)}>Approve for learners</ConsoleButton>}
        <ConsoleButton variant="secondary" disabled={busy} onClick={() => setOpen(false)}>{changed && !map?.draft ? 'Close without saving' : 'Close'}</ConsoleButton>
      </div>
      <ConfirmDialog open={asking} title={`Approve the milestones of ${name}?`} description="Every learner preparing for this exam gets them at once. Checks they already passed stay." confirmLabel="Approve" onConfirm={() => void approve()} onCancel={() => setAsking(false)} />
    </section>
  );
}
