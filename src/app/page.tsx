'use client';

import { useCallback, useEffect, useState } from 'react';
import { QuestionSetterTab } from '../components/question-setter-tab';
import { StaffLogin } from '../components/staff-login';
import { TeacherApplication } from '../components/teacher-application';
import { TeacherClassesTab } from '../components/teacher-classes-tab';
import { extractSetterRole, StaffApi, type EducatorRoleRecord } from '../lib/staff-api';
import { getSupabaseBrowserClient } from '../lib/supabase-client';

export default function StaffHomePage() {
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [setterRole, setSetterRole] = useState<string | null>(null);
  const [teacherRecord, setTeacherRecord] = useState<EducatorRoleRecord | null>(null);
  const [activeTab, setActiveTab] = useState<'classes' | 'setter'>('classes');
  const [error, setError] = useState<string | null>(null);

  const syncSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setToken(null);
        setSetterRole(null);
        setTeacherRecord(null);
        return;
      }
      setToken(session.access_token);
      setEmail(session.user.email || '');
      const sr = extractSetterRole(session);
      setSetterRole(sr);
      const { roles } = await StaffApi.getMyEducatorRoles(session.access_token);
      const tr = roles.find((r) => r.role === 'teacher') ?? null;
      setTeacherRecord(tr);
      if (tr?.status !== 'approved' && sr) setActiveTab('setter');
      else setActiveTab('classes');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Staff portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void syncSession();
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setToken(session?.access_token ?? null);
      });
      return () => subscription.unsubscribe();
    } catch {
      return undefined;
    }
  }, [syncSession]);

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
    setToken(null);
    setSetterRole(null);
    setTeacherRecord(null);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] text-slate-300">
        <div className="text-sm">Loading Prep404 Staff Portal…</div>
      </main>
    );
  }

  if (error && !token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] p-4 text-rose-200">
        <p role="alert">{error}</p>
      </main>
    );
  }

  if (!token) return <StaffLogin onSignedIn={syncSession} />;

  const isTeacher = teacherRecord?.status === 'approved';
  const canAuthor = Boolean(setterRole);

  if (!isTeacher && !canAuthor) {
    return (
      <TeacherApplication
        token={token}
        email={email}
        record={teacherRecord}
        onUpdated={syncSession}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <header className="border-b border-white/10 bg-[#111827]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#FF7A36] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">Staff Portal</span>
              <span className="text-xs text-slate-400">staff.prep404.app</span>
            </div>
            <h1 className="mt-1 font-display text-xl font-extrabold text-white">
              {teacherRecord?.display_name || email}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isTeacher && (
              <button
                type="button"
                onClick={() => setActiveTab('classes')}
                className={`min-h-10 rounded-xl px-4 text-xs font-bold ${activeTab === 'classes' ? 'bg-[#FF7A36] text-white' : 'border border-white/10 bg-[#1F2937] text-slate-300'}`}
              >
                Classes &amp; Assignments
              </button>
            )}
            {canAuthor && (
              <button
                type="button"
                onClick={() => setActiveTab('setter')}
                className={`min-h-10 rounded-xl px-4 text-xs font-bold ${activeTab === 'setter' ? 'bg-[#FF7A36] text-white' : 'border border-white/10 bg-[#1F2937] text-slate-300'}`}
              >
                Question Setter Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-10 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-300 hover:bg-white/5"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {activeTab === 'classes' && isTeacher ? (
          <TeacherClassesTab token={token} />
        ) : canAuthor ? (
          <QuestionSetterTab token={token} />
        ) : null}
      </main>
    </div>
  );
}
