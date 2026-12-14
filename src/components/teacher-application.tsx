'use client';

import React, { useState } from 'react';
import { StaffApi, type EducatorRoleRecord } from '../lib/staff-api';

interface TeacherApplicationProps {
  token: string;
  email: string;
  record: EducatorRoleRecord | null;
  onUpdated: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const TeacherApplication: React.FC<TeacherApplicationProps> = ({
  token,
  email,
  record,
  onUpdated,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(record?.display_name || '');
  const [institution, setInstitution] = useState(record?.institution || '');
  const [subjectsRaw, setSubjectsRaw] = useState(record?.subjects.join(', ') || 'Physics, Higher Math');
  const [bn, setBn] = useState(record ? record.languages.includes('bn') : true);
  const [en, setEn] = useState(record ? record.languages.includes('en') : true);
  const [bio, setBio] = useState(record?.bio || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canApply = !record || record.status === 'rejected';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const subjects = subjectsRaw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
      const languages: Array<'bn' | 'en'> = [];
      if (bn) languages.push('bn');
      if (en) languages.push('en');
      if (languages.length === 0) throw new Error('Select at least one teaching language.');
      await StaffApi.applyAsTeacher(token, {
        displayName: displayName.trim(),
        institution: institution.trim() || undefined,
        subjects,
        languages,
        bio: bio.trim() || undefined,
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit teacher application.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 text-slate-100">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#FF7A36]">Prep404 Staff Portal</span>
          <h1 className="font-display text-2xl font-extrabold text-white">Teacher &amp; Setter verification</h1>
          <p className="text-xs text-slate-400">Signed in as {email}</p>
        </div>
        <button type="button" onClick={() => void onSignOut()} className="min-h-10 rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-300 hover:bg-white/5">
          Sign out
        </button>
      </div>

      {record && record.status === 'pending' && (
        <section className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-6">
          <h2 className="text-base font-bold text-amber-200">Application pending review</h2>
          <p className="text-sm text-slate-200">
            Your faculty application for <strong>{record.display_name}</strong> is waiting for Prep404 admin approval.
            Once approved, you will unlock class management and Question Setter authoring here.
          </p>
          <button type="button" onClick={() => void onUpdated()} className="min-h-10 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white">
            Refresh approval status
          </button>
        </section>
      )}

      {record && record.status === 'suspended' && (
        <section className="space-y-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6">
          <h2 className="text-base font-bold text-rose-200">Teacher access suspended</h2>
          <p className="text-sm text-slate-200">{record.decision_reason || 'Contact Prep404 support for review details.'}</p>
        </section>
      )}

      {canApply && (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-white/10 bg-[#1F2937] p-6">
          {record?.status === 'rejected' && (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              Previous application was not approved: {record.decision_reason || 'Update your profile and resubmit.'}
            </div>
          )}

          <div>
            <h2 className="text-base font-bold text-white">Apply as a Teacher &amp; Question Setter</h2>
            <p className="text-xs text-slate-400">Approved teachers run private classes, assign drills/exams, and author reviewed bank questions.</p>
          </div>

          <label className="block text-xs font-semibold text-slate-300">
            Display Name
            <input required minLength={2} maxLength={80} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Mahmudul Hasan (Physics)" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
          </label>

          <label className="block text-xs font-semibold text-slate-300">
            School / College / Coaching
            <input maxLength={120} value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Notre Dame College / Udvash / Private Batch" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
          </label>

          <label className="block text-xs font-semibold text-slate-300">
            Subjects (comma-separated)
            <input value={subjectsRaw} onChange={(e) => setSubjectsRaw(e.target.value)} placeholder="Physics, Higher Math, Chemistry" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
          </label>

          <fieldset className="space-y-1">
            <legend className="text-xs font-semibold text-slate-300">Instruction Languages</legend>
            <div className="flex gap-4 pt-1 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={bn} onChange={(e) => setBn(e.target.checked)} /> বাংলা</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={en} onChange={(e) => setEn(e.target.checked)} /> English</label>
            </div>
          </fieldset>

          <label className="block text-xs font-semibold text-slate-300">
            Teaching Background
            <textarea rows={3} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Briefly describe your classes and subject specialization..." className="mt-1 w-full rounded-xl border border-white/10 bg-[#111827] p-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
          </label>

          {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}

          <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white hover:bg-[#e66c2d] disabled:opacity-60">
            {busy ? 'Submitting…' : 'Submit Faculty Application'}
          </button>
        </form>
      )}
    </main>
  );
};
