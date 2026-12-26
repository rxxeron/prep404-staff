'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { ConfirmDialog } from './console-ui';
import React, { useCallback, useEffect, useState } from 'react';
import {
  BENEFIT_FEATURE_OPTIONS,
  StaffPortalApi,
  type BatchItem,
  type CohortItem,
  type CohortMemberItem,
  type PlanItem,
} from '../lib/staff-portal-api';

interface CohortsPlansTabProps {
  token: string;
}

const toBatchCode = (text: string) => text.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
const toPlanCode = (text: string) => text.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
const toCohortCode = (text: string) => text.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');

function toLocalDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultOffsetDateTime(offsetDays = 0): string {
  return toLocalDateTime(new Date(Date.now() + offsetDays * 86_400_000).toISOString());
}

export const CohortsPlansTab: React.FC<CohortsPlansTabProps> = ({ token }) => {
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [cohorts, setCohorts] = useState<CohortItem[]>([]);
  const [selectedCohort, setSelectedCohort] = useState<string>('');
  const [members, setMembers] = useState<CohortMemberItem[]>([]);
  const [memberState, setMemberState] = useState<LoadState>('loading');
  const [loading, setLoading] = useState(true);
  const [batchState, setBatchState] = useState<LoadState>('loading');
  const [planState, setPlanState] = useState<LoadState>('loading');
  const [cohortState, setCohortState] = useState<LoadState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Batch form
  const [batchCode, setBatchCode] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchYear, setBatchYear] = useState('2027');
  const [batchKind, setBatchKind] = useState<BatchItem['kind']>('hsc');

  // Plan form
  const [planCode, setPlanCode] = useState('');
  const [planName, setPlanName] = useState('');
  const [planBatch, setPlanBatch] = useState('');
  const [planPriceBdt, setPlanPriceBdt] = useState('490');
  const [planPeriodDays, setPlanPeriodDays] = useState('30');
  const [planOpens, setPlanOpens] = useState('');
  const [planCloses, setPlanCloses] = useState('');
  const [planFeatures, setPlanFeatures] = useState<string[]>(['ai_tutor', 'unlimited_mocks']);
  const [planBenefitNotes, setPlanBenefitNotes] = useState('');
  const [planIsActive, setPlanIsActive] = useState(true);

  // Cohort form
  const [cohortCode, setCohortCode] = useState('');
  const [cohortName, setCohortName] = useState('');
  const [cohortDesc, setCohortDesc] = useState('');
  const [cohortBatch, setCohortBatch] = useState('');
  const [cohortPlan, setCohortPlan] = useState('');
  const [cohortRegOpens, setCohortRegOpens] = useState(() => defaultOffsetDateTime(0));
  const [cohortRegCloses, setCohortRegCloses] = useState(() => defaultOffsetDateTime(14));
  const [cohortStarts, setCohortStarts] = useState(() => defaultOffsetDateTime(0));
  const [cohortEnds, setCohortEnds] = useState(() => defaultOffsetDateTime(90));
  const [cohortMaxSeats, setCohortMaxSeats] = useState('');
  const [cohortFeatures, setCohortFeatures] = useState<string[]>(['ai_tutor', 'unlimited_mocks']);
  const [allowFreeSelfEnroll, setAllowFreeSelfEnroll] = useState(false);
  const [autoGrantOnPlan, setAutoGrantOnPlan] = useState(true);

  // Put users for benefits form
  const [assignInputs, setAssignInputs] = useState('');
  const [assignHscBatch, setAssignHscBatch] = useState('');
  const [assignInstCode, setAssignInstCode] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignUseCustomFeatures, setAssignUseCustomFeatures] = useState(false);
  const [assignCustomFeatures, setAssignCustomFeatures] = useState<string[]>(['ai_tutor']);

  /** Saving a code that already exists replaces it, so only a code opened with Edit saves without a question. */
  const [editingPlanCode, setEditingPlanCode] = useState<string | null>(null);
  const [pending, setPending] = useState<{ title: string; description: string; confirmLabel: string; run: () => Promise<void> } | null>(null);
  const askFirst = (state: LoadState, code: string, existing: { name: string } | undefined, kind: string, detail: string, run: () => Promise<void>) => {
    if (!existing && state === 'ready') return void run();
    if (!existing) {
      setPending({
        title: `Save without checking “${code}”?`,
        description: `The ${kind} list did not load. If this code is already in use, saving replaces that ${kind}.`,
        confirmLabel: `Save ${kind}`,
        run,
      });
      return;
    }
    setPending({
      title: `Replace the ${kind} “${existing.name}”?`,
      description: `This code is already in use. ${detail}`,
      confirmLabel: `Replace ${kind}`,
      run,
    });
  };

  const membersReqSeq = React.useRef(0);
  const loadAllSeq = React.useRef(0);

  const loadMembers = useCallback(
    async (code: string) => {
      const reqId = ++membersReqSeq.current;
      setMembers([]);
      setMemberState('loading');
      if (!code) return;
      try {
        const res = await StaffPortalApi.listCohortMembers(token, code);
        if (membersReqSeq.current !== reqId) return;
        setMembers(res.members);
        setMemberState('ready');
      } catch (err) {
        if (membersReqSeq.current !== reqId) return;
        setMembers([]);
        setMemberState('failed');
        setError(err instanceof Error ? err.message : `Unable to load members for ${code}.`);
      }
    },
    [token],
  );

  const loadAll = useCallback(async () => {
    const reqId = ++loadAllSeq.current;
    setLoading(true);
    setError(null);
    const [bRes, pRes, cRes] = await Promise.allSettled([
      StaffPortalApi.listBatches(token),
      StaffPortalApi.listPlans(token),
      StaffPortalApi.listCohorts(token),
    ]);
    if (loadAllSeq.current !== reqId) return;
    const failures: string[] = [];
    setBatchState(bRes.status === 'fulfilled' ? 'ready' : afterFailure);
    setPlanState(pRes.status === 'fulfilled' ? 'ready' : afterFailure);
    setCohortState(cRes.status === 'fulfilled' ? 'ready' : afterFailure);
    if (bRes.status === 'fulfilled') setBatches(bRes.value.batches);
    else failures.push('batches');
    if (pRes.status === 'fulfilled') setPlans(pRes.value.plans);
    else failures.push('plans');
    if (cRes.status === 'fulfilled') {
      setCohorts(cRes.value.cohorts);
      setSelectedCohort((prev) => {
        const target = prev && cRes.value.cohorts.some((c) => c.code === prev) ? prev : cRes.value.cohorts[0]?.code ?? '';
        if (target) void loadMembers(target);
        else setMembers([]);
        return target;
      });
    } else failures.push('cohorts');
    if (failures.length) {
      setError(`Unable to load ${failures.join(', ')}.`);
    }
    setLoading(false);
  }, [token, loadMembers]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleFeature = (list: string[], setList: (next: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((f) => f !== id) : [...list, id]);
  };

  const submitBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const code = toBatchCode(batchCode);
    askFirst(batchState, code, batches.find((b) => b.code === code), 'batch', 'Its name, year and type will change.', handleSaveBatch);
  };

  const handleSaveBatch = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = toBatchCode(batchCode);
      await StaffPortalApi.upsertBatch(token, code, {
        name: batchName.trim(),
        targetYear: batchYear ? Number(batchYear) : null,
        kind: batchKind,
        isActive: true,
      });
      setBatchCode('');
      setBatchName('');
      setNotice(`Saved batch ${code}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save batch.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRemoveBatch = (batch: BatchItem) => {
    setPending({
      title: `Remove batch ${batch.code}?`,
      description: `Remove "${batch.name}" (${batch.code}). If plans or cohorts still link to it, it will be deactivated instead of deleted.`,
      confirmLabel: 'Remove batch',
      run: async () => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
          const res = await StaffPortalApi.deleteBatch(token, batch.code);
          setNotice(
            res.deactivated
              ? `Deactivated batch ${batch.code} (still linked to existing plans or cohorts).`
              : `Removed batch ${batch.code}.`,
          );
          await loadAll();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to remove batch.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const submitPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = toPlanCode(planCode);
    if (code === editingPlanCode) return void handleSavePlan();
    const existing = plans.find((p) => p.code === code);
    askFirst(planState, code, existing, 'plan', `Its price goes from ৳${Number(existing?.price_paisa ?? 0) / 100} to ৳${Number(planPriceBdt || 0)}, and its other details change too.`, handleSavePlan);
  };

  const handleSavePlan = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = toPlanCode(planCode);
      await StaffPortalApi.upsertPlan(token, code, {
        name: planName.trim(),
        batchCode: planBatch || null,
        pricePaisa: Math.max(0, Math.round(Number(planPriceBdt || 0) * 100)),
        periodDays: Math.max(1, Number(planPeriodDays || 30)),
        features: planFeatures,
        registrationOpensAt: planOpens ? new Date(planOpens).toISOString() : null,
        registrationClosesAt: planCloses ? new Date(planCloses).toISOString() : null,
        benefitNotes: planBenefitNotes.trim() || null,
        isActive: planIsActive,
      });
      setNotice(`Saved plan ${code}.`);
      setEditingPlanCode(code);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save plan.');
    } finally {
      setBusy(false);
    }
  };

  const submitCohort = (e: React.FormEvent) => {
    e.preventDefault();
    const code = toCohortCode(cohortCode);
    askFirst(cohortState, code, cohorts.find((c) => c.code === code), 'cohort', 'Its dates, seats and benefits will change for everyone in it.', handleSaveCohort);
  };

  const handleSaveCohort = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = toCohortCode(cohortCode);
      await StaffPortalApi.upsertCohort(token, code, {
        name: cohortName.trim(),
        description: cohortDesc.trim() || null,
        batchCode: cohortBatch || null,
        planCode: cohortPlan || null,
        features: cohortFeatures,
        registrationOpensAt: new Date(cohortRegOpens).toISOString(),
        registrationClosesAt: new Date(cohortRegCloses).toISOString(),
        startsAt: new Date(cohortStarts).toISOString(),
        endsAt: new Date(cohortEnds).toISOString(),
        maxSeats: cohortMaxSeats ? Number(cohortMaxSeats) : null,
        allowFreeSelfEnroll,
        autoGrantOnPlan,
        isActive: true,
      });
      setNotice(`Saved cohort ${code} with registration schedule & benefits.`);
      await loadAll();
      setSelectedCohort(code);
      await loadMembers(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save cohort.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCohort) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const tokens = assignInputs
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const directUuids = tokens.filter((t) => uuidRe.test(t));
      const emails = tokens.filter((t) => t.includes('@'));

      let resolvedIds = [...directUuids];
      let unmatched: string[] = [];
      if (emails.length > 0 || assignHscBatch.trim() || assignInstCode.trim()) {
        const res = await StaffPortalApi.resolveLearners(token, {
          ...(emails.length ? { emails } : {}),
          ...(assignHscBatch.trim() ? { hscBatch: Number(assignHscBatch.trim()) } : {}),
          ...(assignInstCode.trim() ? { institutionCode: assignInstCode.trim().toUpperCase() } : {}),
        });
        resolvedIds = [...new Set([...resolvedIds, ...res.userIds])];
        unmatched = res.unmatchedEmails;
      }

      if (resolvedIds.length === 0) {
        throw new Error(
          unmatched.length
            ? `No matching active accounts found for: ${unmatched.join(', ')}`
            : 'Enter learner emails, UUIDs, an HSC batch year, or a university code.',
        );
      }

      const assigned = await StaffPortalApi.assignCohortMembers(token, selectedCohort, {
        userIds: resolvedIds,
        customFeatures: assignUseCustomFeatures ? assignCustomFeatures : null,
        notes: assignNotes.trim() || undefined,
      });
      setAssignInputs('');
      setNotice(
        `Placed ${assigned.assigned} user(s) into ${selectedCohort} with benefits unlocked immediately.` +
          (unmatched.length ? ` Unmatched emails: ${unmatched.join(', ')}` : ''),
      );
      await loadMembers(selectedCohort);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign users to cohort.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (cohortCode: string, userId: string) => {
    if (!cohortCode) return;
    setBusy(true);
    setError(null);
    try {
      await StaffPortalApi.revokeCohortMember(token, cohortCode, userId);
      setNotice(`Revoked cohort benefits for ${userId.slice(0, 8)}…`);
      await loadMembers(cohortCode);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke member.');
    } finally {
      setBusy(false);
    }
  };

  const activeCohortObj = cohorts.find((c) => c.code === selectedCohort) ?? null;

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ''}
        description={pending?.description ?? ''}
        confirmLabel={pending?.confirmLabel ?? ''}
        danger
        busy={busy}
        onConfirm={() => void pending?.run().finally(() => setPending(null))}
        onCancel={() => setPending(null)}
      />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Batches, plans &amp; cohorts</h1>
          <p className="text-xs text-[#5C5650]">
            Define student batches, plan prices &amp; registration deadlines, open/close cohort windows, and place users into benefit groups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="min-h-10 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-bold text-[#1A1715] hover:bg-[#F7F5F2] disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Reload Cohorts & Plans'}
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-2 text-xs font-semibold text-[#115E59]">
          {notice}
        </p>
      )}

      {/* Batches & Plans */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#1A1715]">1. Academic Batches ({shown(batchState, batches.length)})</h2>
            <p className="text-xs text-[#5C5650]">Add, edit, or remove SSC, HSC, and admission batches</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {batches.map((b) => (
              <div
                key={b.code}
                className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                  b.is_active === false
                    ? 'border-[#E2DED8]/60 bg-[#F8F5F2]/50 opacity-65'
                    : 'border-[#E2DED8] bg-[#F8F5F2]'
                }`}
              >
                <div>
                  <div className="font-bold text-[#1A1715]">
                    {b.name} <span className="font-mono text-[10px] text-[#C2410C]">({b.code})</span>
                    <span className="ml-1.5 rounded bg-[#E2DED8]/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#5C5650]">
                      {b.kind.replace('_', ' ')}
                    </span>
                    {b.is_active === false && (
                      <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        Inactive
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#5C5650]">
                    {b.cohort_count ?? 0} cohorts · {b.active_learners ?? 0} enrolled
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setBatchCode(b.code);
                      setBatchName(b.name);
                      setBatchYear(b.target_year ? String(b.target_year) : '');
                      setBatchKind(b.kind);
                    }}
                    className="rounded-lg border border-[#E2DED8] bg-white px-2 py-1 text-[11px] font-semibold text-[#1A1715] hover:bg-[#F7F5F2] disabled:opacity-50"
                  >
                    {b.is_active === false ? 'Restore' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => confirmRemoveBatch(b)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={submitBatch} className="grid gap-2 border-t border-[#E2DED8] pt-3 sm:grid-cols-2">
            <input
              required
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. SSC_2027 / HSC_2028)"
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 font-mono text-xs text-[#1A1715]"
            />
            <input
              required
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="SSC 2027 / HSC 2028"
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
            <input
              type="number"
              min={2020}
              max={2040}
              value={batchYear}
              onChange={(e) => setBatchYear(e.target.value)}
              placeholder="Year (2027)"
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
            <select
              value={batchKind}
              onChange={(e) => setBatchKind(e.target.value as BatchItem['kind'])}
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
            >
              <option value="ssc">SSC</option>
              <option value="hsc">HSC</option>
              <option value="admission">Public / Engg Admission</option>
              <option value="private_university">Private University</option>
              <option value="custom">Custom Program</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="min-h-10 sm:col-span-2 rounded-xl bg-[#2E1426] px-4 text-xs font-bold text-white hover:bg-[#542747] disabled:opacity-50"
            >
              Save Batch
            </button>
          </form>
        </section>

        <section className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#1A1715]">2. Subscription Plans ({shown(planState, plans.length)})</h2>
            <p className="text-xs text-[#5C5650]">Set pricing, duration, unlocked benefits &amp; registration deadlines</p>
          </div>
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {plans.map((p) => (
              <div key={p.code} className="flex items-center justify-between gap-2 rounded-xl border border-[#E2DED8] bg-[#F8F5F2] px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-[#1A1715]">
                    {p.name} · ৳{Math.round(Number(p.price_paisa) / 100)} / {p.period_days}d
                  </div>
                  <div className="truncate text-[11px] text-[#5C5650]">
                    {p.features.join(', ')} {p.registration_status && p.registration_status !== 'always_open' ? `· Reg: ${p.registration_status}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlanCode(p.code);
                    setEditingPlanCode(p.code);
                    setPlanName(p.name);
                    setPlanBatch(p.batch_code || '');
                    setPlanPriceBdt(String(Number(p.price_paisa) / 100));
                    setPlanPeriodDays(String(p.period_days));
                    setPlanFeatures(p.features);
                    setPlanOpens(toLocalDateTime(p.registration_opens_at));
                    setPlanCloses(toLocalDateTime(p.registration_closes_at));
                    setPlanBenefitNotes(p.benefit_notes || '');
                    setPlanIsActive(p.is_active !== false);
                  }}
                  className="shrink-0 rounded-lg border border-[#E2DED8] bg-white px-2.5 py-1 text-[11px] font-bold text-[#542747]"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={submitPlan} className="space-y-2.5 border-t border-[#E2DED8] pt-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value.toLowerCase())}
                placeholder="code (e.g. eng_sprint_27)"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 font-mono text-xs text-[#1A1715]"
              />
              <input
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Engineering Sprint 2027"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="0.01"
                min={0}
                value={planPriceBdt}
                onChange={(e) => setPlanPriceBdt(e.target.value)}
                placeholder="Price (BDT)"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              />
              <input
                type="number"
                min={1}
                value={planPeriodDays}
                onChange={(e) => setPlanPeriodDays(e.target.value)}
                placeholder="Period days"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              />
              <select
                value={planBatch}
                onChange={(e) => setPlanBatch(e.target.value)}
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-semibold text-[#5C5650]">
                Registration Opens (optional)
                <input
                  type="datetime-local"
                  value={planOpens}
                  onChange={(e) => setPlanOpens(e.target.value)}
                  className="mt-0.5 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#5C5650]">
                Registration Deadline (optional)
                <input
                  type="datetime-local"
                  value={planCloses}
                  onChange={(e) => setPlanCloses(e.target.value)}
                  className="mt-0.5 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BENEFIT_FEATURE_OPTIONS.map((f) => {
                const on = planFeatures.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFeature(planFeatures, setPlanFeatures, f.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      on ? 'border-[#FF7A36] bg-[#FFF4ED] text-[#C2410C]' : 'border-[#E2DED8] bg-white text-[#5C5650]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-xs text-[#1A1715]">
              <input
                type="checkbox"
                checked={planIsActive}
                onChange={(e) => setPlanIsActive(e.target.checked)}
              />
              Plan active for learners
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-10 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50"
            >
              Save Plan
            </button>
          </form>
        </section>
      </div>

      {/* Cohorts & User Benefits Assignment */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)]">
        <form onSubmit={submitCohort} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#1A1715]">3. Cohort &amp; Registration Window</h2>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={cohortCode}
              onChange={(e) => setCohortCode(e.target.value.toLowerCase())}
              placeholder="eng-2027-alpha"
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 font-mono text-xs text-[#1A1715]"
            />
            <input
              required
              value={cohortName}
              onChange={(e) => setCohortName(e.target.value)}
              placeholder="ENG 2027 Alpha Cohort"
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={cohortBatch}
              onChange={(e) => setCohortBatch(e.target.value)}
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
            >
              <option value="">No batch link</option>
              {batches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code}
                </option>
              ))}
            </select>
            <select
              value={cohortPlan}
              onChange={(e) => setCohortPlan(e.target.value)}
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
            >
              <option value="">No plan link</option>
              {plans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={cohortMaxSeats}
              onChange={(e) => setCohortMaxSeats(e.target.value)}
              placeholder="Max seats (blank = ∞)"
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-[#5C5650]">
              Registration Opens *
              <input
                type="datetime-local"
                required
                value={cohortRegOpens}
                onChange={(e) => setCohortRegOpens(e.target.value)}
                className="mt-0.5 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            <label className="text-[11px] font-semibold text-[#5C5650]">
              Registration Deadline *
              <input
                type="datetime-local"
                required
                value={cohortRegCloses}
                onChange={(e) => setCohortRegCloses(e.target.value)}
                className="mt-0.5 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            <label className="text-[11px] font-semibold text-[#5C5650]">
              Benefit Access Starts *
              <input
                type="datetime-local"
                required
                value={cohortStarts}
                onChange={(e) => setCohortStarts(e.target.value)}
                className="mt-0.5 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
            <label className="text-[11px] font-semibold text-[#5C5650]">
              Benefit Access Ends *
              <input
                type="datetime-local"
                required
                value={cohortEnds}
                onChange={(e) => setCohortEnds(e.target.value)}
                className="mt-0.5 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              />
            </label>
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase text-[#5C5650]">Cohort Benefits Included</div>
            <div className="flex flex-wrap gap-1.5">
              {BENEFIT_FEATURE_OPTIONS.map((f) => {
                const on = cohortFeatures.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFeature(cohortFeatures, setCohortFeatures, f.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      on ? 'border-[#0F766E] bg-[#EFFCF9] text-[#115E59]' : 'border-[#E2DED8] bg-white text-[#5C5650]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[#1A1715]">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={allowFreeSelfEnroll}
                onChange={(e) => setAllowFreeSelfEnroll(e.target.checked)}
              />
              Allow open self-registration
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={autoGrantOnPlan} onChange={(e) => setAutoGrantOnPlan(e.target.checked)} />
              Auto-enroll when plan is paid
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-10 w-full rounded-xl bg-[#2E1426] px-4 text-xs font-bold text-white hover:bg-[#542747] disabled:opacity-50"
          >
            Save Cohort &amp; Schedule
          </button>
        </form>

        <section className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#1A1715]">4. Put Users Into Cohort Benefits</h2>
              <p className="text-xs text-[#5C5650]">
                Select a cohort and assign learners by email, UUID, HSC batch, or target university.
              </p>
            </div>
            <select
              value={selectedCohort}
              onChange={(e) => {
                setSelectedCohort(e.target.value);
                void loadMembers(e.target.value);
              }}
              className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs font-bold text-[#1A1715]"
            >
              {cohorts.length === 0 && <option value="">{emptyMessage(cohortState, 'cohorts', 'No cohorts created yet')}</option>}
              {cohorts.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.registration_status} · {c.active_members}
                  {c.max_seats ? `/${c.max_seats}` : ''} active)
                </option>
              ))}
            </select>
          </div>

          {activeCohortObj && (
            <div className="rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#1A1715]">
                  {activeCohortObj.name}{' '}
                  <span className="font-mono text-[11px] text-[#C2410C]">({activeCohortObj.code})</span>
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#542747]">
                  Reg: {activeCohortObj.registration_status}
                </span>
              </div>
              <div className="text-[11px] text-[#5C5650]">
                Window: {new Date(activeCohortObj.registration_opens_at).toLocaleString()} →{' '}
                {new Date(activeCohortObj.registration_closes_at).toLocaleString()}
              </div>
              <div className="text-[11px] text-[#115E59] font-semibold">
                Benefits unlocked: {activeCohortObj.effective_features.join(', ') || 'none'}
              </div>
            </div>
          )}

          <form onSubmit={handleAssignUsers} className="space-y-2.5 border-t border-[#E2DED8] pt-3">
            <textarea
              rows={2}
              value={assignInputs}
              onChange={(e) => setAssignInputs(e.target.value)}
              placeholder="Paste learner emails or UUIDs (comma/newline separated)..."
              className="w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-2.5 text-xs text-[#1A1715]"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                value={assignHscBatch}
                onChange={(e) => setAssignHscBatch(e.target.value)}
                placeholder="Or HSC Batch (2027)"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              />
              <input
                value={assignInstCode}
                onChange={(e) => setAssignInstCode(e.target.value.toUpperCase())}
                placeholder="Or Target Uni (NSU)"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 font-mono text-xs uppercase text-[#1A1715]"
              />
              <input
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="Benefit grant note"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1A1715]">
                <input
                  type="checkbox"
                  checked={assignUseCustomFeatures}
                  onChange={(e) => setAssignUseCustomFeatures(e.target.checked)}
                />
                Override benefits for this assignment (otherwise inherits cohort + plan features)
              </label>
              {assignUseCustomFeatures && (
                <div className="flex flex-wrap gap-1.5">
                  {BENEFIT_FEATURE_OPTIONS.map((f) => {
                    const on = assignCustomFeatures.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => toggleFeature(assignCustomFeatures, setAssignCustomFeatures, f.id)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          on ? 'border-[#FF7A36] bg-[#FFF4ED] text-[#C2410C]' : 'border-[#E2DED8] bg-white text-[#5C5650]'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || !selectedCohort}
              className="min-h-10 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50"
            >
              Put Users Into Cohort &amp; Unlock Benefits
            </button>
          </form>

          <div className="max-h-52 divide-y divide-[#E2DED8] overflow-y-auto border-t border-[#E2DED8] pt-2">
            {members.length === 0 && (
              <p className="py-4 text-center text-xs text-[#7A736B]">{selectedCohort
                  ? emptyMessage(memberState, 'members', 'No members assigned to this cohort yet.')
                  : emptyMessage(cohortState, 'cohorts', 'No cohort selected.')}</p>
            )}
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11px] font-bold text-[#1A1715]">{m.user_id}</div>
                  <div className="text-[11px] text-[#5C5650]">
                    {m.status} · {m.source.replaceAll('_', ' ')} · ends {new Date(m.benefit_ends_at).toLocaleDateString()}
                  </div>
                </div>
                {m.status === 'active' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPending({
                      title: 'Remove this student’s benefits?',
                      description: 'They lose the paid features from this cohort right away.',
                      confirmLabel: 'Remove benefits',
                      run: () => handleRevoke(m.cohort_code || selectedCohort, m.user_id),
                    })}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
