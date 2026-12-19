'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  StaffPortalApi,
  type BlueprintItem,
  type CatalogInstitutionItem,
  type ExamCategoryItem,
} from '../lib/staff-portal-api';
import { ConsoleBadge, ConsoleButton, EmptyState, ErrorState, LoadingRows } from './console-ui';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function RecurringSchedulesPanel({
  token,
  categories,
  blueprints,
  institutions,
}: {
  token: string;
  categories: ExamCategoryItem[];
  blueprints: BlueprintItem[];
  institutions: CatalogInstitutionItem[];
}) {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [calendar, setCalendar] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug || 'daily_live');
  const [blueprintCode, setBlueprintCode] = useState(blueprints[0]?.code || '');
  const [institutionCode, setInstitutionCode] = useState('');
  const [titleTemplate, setTitleTemplate] = useState('Daily Live Mock — {date}');
  const [cadence, setCadence] = useState<'daily' | 'weekly'>('daily');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([5]);
  const [windowStart, setWindowStart] = useState('21:00');
  const [windowEnd, setWindowEnd] = useState('22:00');
  const [durationMin, setDurationMin] = useState(30);
  const [generateDaysAhead, setGenerateDaysAhead] = useState(7);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!blueprintCode && blueprints[0]) setBlueprintCode(blueprints[0].code);
  }, [blueprintCode, blueprints]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, cRes] = await Promise.all([
        StaffPortalApi.listExamSchedules(token),
        StaffPortalApi.getExamCalendar(token),
      ]);
      setSchedules(sRes.schedules || []);
      setCalendar(cRes.exams || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load recurring exam schedules.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blueprintCode) {
      setError('Select an active blueprint first.');
      return;
    }
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      await StaffPortalApi.createExamSchedule(token, {
        categorySlug,
        institutionCode: institutionCode || null,
        titleTemplate: titleTemplate.trim(),
        cadence,
        daysOfWeek: cadence === 'weekly' ? daysOfWeek : null,
        windowStart,
        windowEnd,
        durationMin,
        blueprintCode,
        generateDaysAhead,
        isActive: true,
      });
      setNotice('Recurring schedule rule created. Click "Generate now" to materialize upcoming exams.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to create schedule rule.');
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePause = async (rule: any) => {
    setBusyId(rule.id);
    setError(null);
    setNotice(null);
    try {
      const nextPaused = Boolean(rule.is_active);
      await StaffPortalApi.pauseExamSchedule(token, rule.id, nextPaused);
      setNotice(nextPaused ? 'Schedule paused.' : 'Schedule resumed.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to update schedule status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerate = async (rule: any) => {
    setBusyId(rule.id);
    setError(null);
    setNotice(null);
    try {
      const out = await StaffPortalApi.generateFromSchedule(token, rule.id);
      setNotice(`Generated ${out.created?.length ?? 0} exam(s), skipped ${out.skipped?.length ?? 0}.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to generate exams from schedule.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleDay = (d: number) => {
    setDaysOfWeek((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-5">
        <div>
          <h2 className="font-display text-base font-bold text-[#1A1715]">New Recurring Schedule Rule</h2>
          <p className="mt-0.5 text-xs text-[#5C5650]">
            Automatically materialize daily or weekly exams in Asia/Dhaka time (+06:00). Use <code className="rounded bg-[#F7F5F2] px-1">{'{date}'}</code> in the title.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-semibold text-[#5C5650]">
            Title Template
            <input
              required
              value={titleTemplate}
              onChange={(e) => setTitleTemplate(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Category
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Blueprint
            <select
              value={blueprintCode}
              onChange={(e) => setBlueprintCode(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            >
              {blueprints.map((b) => (
                <option key={b.code} value={b.code}>{b.name} ({b.code})</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            University (optional)
            <select
              value={institutionCode}
              onChange={(e) => setInstitutionCode(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            >
              <option value="">All / General</option>
              {institutions.map((i) => (
                <option key={i.code} value={i.code}>{i.name} ({i.code})</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs font-semibold text-[#5C5650]">
            Cadence
            <select
              value={cadence}
              onChange={(e) => setCadence(e.target.value as 'daily' | 'weekly')}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Window Start (Dhaka)
            <input
              type="time"
              value={windowStart}
              onChange={(e) => setWindowStart(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Window End (Dhaka)
            <input
              type="time"
              value={windowEnd}
              onChange={(e) => setWindowEnd(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Duration (min)
            <input
              type="number"
              min={5}
              max={300}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value) || 30)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#5C5650]">
            Days Ahead
            <input
              type="number"
              min={1}
              max={30}
              value={generateDaysAhead}
              onChange={(e) => setGenerateDaysAhead(Number(e.target.value) || 7)}
              className="mt-1 h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
          </label>
        </div>

        {cadence === 'weekly' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[#5C5650]">Days:</span>
            {WEEKDAYS.map((label, idx) => {
              const active = daysOfWeek.includes(idx);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  className={`min-h-9 rounded-lg px-2.5 text-xs font-bold ${
                    active ? 'bg-[#542747] text-white' : 'border border-[#E2DED8] bg-[#F7F5F2] text-[#5C5650]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <ConsoleButton type="submit" loading={creating} loadingLabel="Saving rule…">
          Create recurring schedule
        </ConsoleButton>
      </form>

      {loading ? (
        <LoadingRows count={4} />
      ) : error ? (
        <ErrorState title="Schedules didn't load" description={error} onRetry={() => void loadAll()} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#1A1715]">Active &amp; Paused Rules ({schedules.length})</h3>
            {schedules.length === 0 ? (
              <EmptyState title="No recurring rules yet" description="Create a daily or weekly rule above to automate your exam calendar." />
            ) : (
              schedules.map((r) => (
                <div key={r.id} className="space-y-2.5 rounded-2xl border border-[#E2DED8] bg-white p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#1A1715]">{r.title_template}</div>
                      <div className="mt-0.5 text-[11px] text-[#5C5650]">
                        {r.cadence} · {String(r.window_start).slice(0, 5)}–{String(r.window_end).slice(0, 5)} Dhaka · {r.duration_min} min · blueprint <code className="font-mono">{r.blueprint_code}</code>
                      </div>
                    </div>
                    <ConsoleBadge tone={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Active' : 'Paused'}</ConsoleBadge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#5C5650]">
                      Exams made: <strong>{r.exams_made ?? 0}</strong>
                      {r.next_opens_at ? ` · Next: ${new Date(r.next_opens_at).toLocaleString()}` : ''}
                    </span>
                    <div className="flex gap-2">
                      <ConsoleButton variant="primary" loading={busyId === r.id} onClick={() => void handleGenerate(r)}>
                        Generate now
                      </ConsoleButton>
                      <ConsoleButton variant="secondary" loading={busyId === r.id} onClick={() => void handleTogglePause(r)}>
                        {r.is_active ? 'Pause' : 'Resume'}
                      </ConsoleButton>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#1A1715]">Next 14 Days Exam Calendar ({calendar.length})</h3>
            {calendar.length === 0 ? (
              <EmptyState title="Calendar is empty" description="Generate exams from a recurring rule or publish a one-off exam." />
            ) : (
              <ul className="divide-y divide-[#E2DED8] overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
                {calendar.map((ex) => (
                  <li key={ex.id} className="flex items-center justify-between gap-3 p-3.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[#1A1715]">{ex.title}</div>
                      <div className="mt-0.5 text-[11px] text-[#5C5650]">
                        {new Date(ex.opens_at).toLocaleString()} · {ex.category_slug}
                        {ex.institution_code ? ` · ${ex.institution_code}` : ''}
                      </div>
                    </div>
                    <ConsoleBadge tone={ex.status === 'live' ? 'success' : ex.status === 'scheduled' ? 'info' : 'neutral'}>
                      {ex.status}
                    </ConsoleBadge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
