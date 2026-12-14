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
      <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] text-[#5C5650]">
        <div className="text-sm font-medium">Loading Prep404 Staff Portal…</div>
      </main>
    );
  }

  if (error && !token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] p-4 text-rose-700">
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

  const displayTitle = teacherRecord?.display_name || email;
  const initials = displayTitle.slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F5F2] text-[#1A1715] lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col justify-between bg-[#2E1426] p-5 text-white lg:w-60">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF7A36] font-display text-base font-extrabold text-white">4</span>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-white">Prep404 Staff</div>
              <div className="truncate text-[11px] text-[#C4B5C0]">staff.prep404.app</div>
            </div>
          </div>

          <nav aria-label="Staff workspace" className="flex flex-wrap gap-1.5 lg:flex-col">
            {isTeacher && (
              <button
                type="button"
                onClick={() => setActiveTab('classes')}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${activeTab === 'classes' ? 'bg-[#FF7A36] font-bold text-white' : 'text-[#E5DCE2] hover:bg-white/10'}`}
              >
                <span>Classes &amp; Assignments</span>
              </button>
            )}
            {canAuthor && (
              <button
                type="button"
                onClick={() => setActiveTab('setter')}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${activeTab === 'setter' ? 'bg-[#FF7A36] font-bold text-white' : 'text-[#E5DCE2] hover:bg-white/10'}`}
              >
                <span>Question Setter Studio</span>
              </button>
            )}
          </nav>
        </div>

        <div className="mt-6 space-y-2 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#3E1D34] p-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF7A36] text-xs font-bold text-white">{initials}</span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{displayTitle}</div>
              <div className="truncate text-[10px] text-[#C4B5C0]">
                {isTeacher && canAuthor ? 'Teacher · Question Setter' : isTeacher ? 'Approved Teacher' : 'Question Setter'}
              </div>
            </div>
          </div>
          <button type="button" onClick={() => void handleSignOut()} className="w-full rounded-xl border border-white/15 py-2 text-xs font-semibold text-[#E5DCE2] hover:bg-white/10">
            Sign out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-5 py-6 lg:px-8">
        {activeTab === 'classes' && isTeacher ? (
          <TeacherClassesTab token={token} />
        ) : canAuthor ? (
          <QuestionSetterTab token={token} />
        ) : null}
      </main>
    </div>
  );
}
