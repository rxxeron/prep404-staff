'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { CohortsPlansTab } from '../components/cohorts-plans-tab';
import { CurriculumTab } from '../components/curriculum-tab';
import { ExamSchedulerTab } from '../components/exam-scheduler-tab';
import { PlatformStatsTab } from '../components/platform-stats-tab';
import { ProfileForm } from '../components/profile-form';
import { QuestionSetsTab } from '../components/question-sets-tab';
import { QuestionSetterTab } from '../components/question-setter-tab';
import { StaffLogin } from '../components/staff-login';
import { TeacherApplication } from '../components/teacher-application';
import { TeacherClassesTab } from '../components/teacher-classes-tab';
import { UniversityBlueprintsTab } from '../components/university-blueprints-tab';
import { ConsoleMobileTabBar } from '../components/console-ui';
import { extractSetterRole, StaffApi, type EducatorRoleRecord } from '../lib/staff-api';
import {
  resolveStaffTabs,
  STAFF_TAB_DEFINITIONS,
  StaffPortalApi,
  type StaffAccessProfile,
  type StaffWorkspaceTab,
} from '../lib/staff-portal-api';
import { getSupabaseBrowserClient } from '../lib/supabase-client';
import { ensureStaffAccessInSync } from '../lib/access-sync';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/+$/, '');

const TAB_ICON = {
  classes: 'people', setter: 'pencil', curriculum: 'list', blueprints: 'building', questionSets: 'paper', exams: 'calendar', cohorts: 'tag', stats: 'chart',
} as const;

export default function StaffHomePage() {
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  /** The last account loaded here; kept after a sign-out so the next person's sign-in is noticed. */
  const account = useRef<string | null>(null);
  /** Counts loads: a result that arrives after a newer load, or a sign-out, is dropped. */
  const loadId = useRef(0);
  const [setterRole, setSetterRole] = useState<string | null>(null);
  const [teacherRecord, setTeacherRecord] = useState<EducatorRoleRecord | null>(null);
  const [staffAccess, setStaffAccess] = useState<StaffAccessProfile | null>(null);
  const [activeTab, setActiveTab] = useState<StaffWorkspaceTab>('classes');
  // not a workspace tab: everyone has a profile, even with no modules granted
  const [showProfile, setShowProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncSession = useCallback(async () => {
    const load = ++loadId.current;
    const stale = () => load !== loadId.current;
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      let { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        // a stale staff sign-in is refused on every staff tab ("staff role required"); repair it before loading anything
        let fresh = session;
        const out = await ensureStaffAccessInSync(API_BASE, session.access_token, async () => {
          const { data } = await supabase.auth.refreshSession();
          if (data.session) fresh = data.session;
          return data.session?.access_token ?? null;
        });
        if (out.repaired) session = fresh;
        else if (out.error && !stale()) setError(out.error);
      }
      if (stale()) return;
      if (!session?.access_token) {
        setToken(null);
        setSetterRole(null);
        setTeacherRecord(null);
        setStaffAccess(null);
        return;
      }
      account.current = session.user.id;
      setToken(session.access_token);
      setEmail(session.user.email || '');
      const sr = extractSetterRole(session);
      setSetterRole(sr);
      const [{ roles }, access] = await Promise.all([
        StaffApi.getMyEducatorRoles(session.access_token),
        StaffPortalApi.getMyStaffAccess(session.access_token),
      ]);
      if (stale()) return;
      const tr = roles.find((r) => r.role === 'teacher') ?? null;
      setTeacherRecord(tr);
      setStaffAccess(access);
      const tabs = resolveStaffTabs({
        isApprovedTeacher: tr?.status === 'approved',
        staffAccess: access,
        legacySetterRole: sr,
      });
      if (tabs.length > 0) {
        setActiveTab((prev) => (tabs.includes(prev) ? prev : tabs[0]));
      }
    } catch (err) {
      if (!stale()) setError(err instanceof Error ? err.message : 'Unable to load Staff portal.');
    } finally {
      if (!stale()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void syncSession();
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        const id = session?.user.id ?? null;
        if (id && account.current && id !== account.current) {
          // someone else signed in from another tab: load their workspace (outside this callback, which holds the auth lock)
          setTimeout(() => void syncSession(), 0);
          return;
        }
        if (id) {
          account.current = id;
        } else {
          loadId.current++;
          setLoading(false);
        }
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
    setShowProfile(false);
    setToken(null);
    setSetterRole(null);
    setTeacherRecord(null);
    setStaffAccess(null);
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
  const allowedTabs = resolveStaffTabs({
    isApprovedTeacher: isTeacher,
    staffAccess,
    legacySetterRole: setterRole,
  });

  const roleLabel = staffAccess?.isStaff && staffAccess.role
    ? staffAccess.role.replaceAll('_', ' ')
    : isTeacher
      ? 'Approved Teacher'
      : 'Question Setter';
  const profileForm = (
    <ProfileForm
      key={email}
      token={token}
      email={email}
      roleLabel={roleLabel}
      suggested={{ name: teacherRecord?.display_name || staffAccess?.displayName, university: teacherRecord?.institution }}
      onTeacherSave={isTeacher ? async (displayName, institution) => {
        const savedBy = account.current;
        const r = await StaffApi.updateMyTeacherRecord(token, { displayName, institution });
        if (account.current === savedBy) setTeacherRecord((prev) => prev && { ...prev, display_name: r.display_name, institution: r.institution });
      } : undefined}
    />
  );

  if (allowedTabs.length === 0) {
    if (staffAccess?.isStaff && staffAccess.isActive !== false) {
      if (showProfile) {
        return (
          <main className="min-h-screen space-y-4 bg-[#F8F5F2] px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-2xl space-y-4">
              <button type="button" onClick={() => setShowProfile(false)} className="min-h-11 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-semibold text-[#1A1715]">Back</button>
              {profileForm}
            </div>
          </main>
        );
      }
      return (
        <main className="flex min-h-screen items-center justify-center bg-[#F8F5F2] p-6">
          <div className="max-w-md space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-6 text-center">
            <h1 className="font-display text-xl font-extrabold text-[#1A1715]">No Staff Modules Assigned Yet</h1>
            <p className="text-xs leading-relaxed text-[#5C5650]">
              You are signed in as <strong>{staffAccess.email || email}</strong> (role:{' '}
              <span className="font-mono">{staffAccess.role || 'staff'}</span>), but no portal modules have been granted to
              this account in <span className="font-semibold">admin.prep404.app</span> yet.
            </p>
            <button
              type="button"
              onClick={() => setShowProfile(true)}
              className="mr-2 min-h-10 rounded-xl border border-[#E2DED8] bg-white px-5 text-xs font-bold text-[#1A1715] hover:bg-[#F7F5F2]"
            >
              Your profile
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-10 rounded-xl bg-[#2E1426] px-5 text-xs font-bold text-white hover:bg-[#542747]"
            >
              Sign out
            </button>
          </div>
        </main>
      );
    }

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

  const currentTab = allowedTabs.includes(activeTab) ? activeTab : allowedTabs[0];
  const visibleTabs = STAFF_TAB_DEFINITIONS.filter((t) => allowedTabs.includes(t.id));
  const displayTitle = staffAccess?.displayName || teacherRecord?.display_name || email;
  const initials = displayTitle.slice(0, 2).toUpperCase();
  const roleSubtitle = `${roleLabel}${staffAccess?.isStaff && staffAccess.role && staffAccess.hasCustomPermissions ? ' · Custom' : ''}`;

  // by role alone, setters and reviewers may only read the curriculum; a super admin's own choice of modules or tabs lets them add to it
  const canEditCurriculum = !['question_setter', 'reviewer'].includes(staffAccess?.role ?? setterRole ?? '') || Boolean(staffAccess?.hasCustomPermissions || staffAccess?.access);

  const currentTabDef = visibleTabs.find((t) => t.id === currentTab) ?? visibleTabs[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F5F2] text-[#1A1715] lg:flex-row">
      {/* Mobile Top Bar (<1024px) */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-[#E2DED8] bg-[#2E1426] px-4 text-white lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF7A36] text-xs font-extrabold text-white">P</span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">{showProfile ? 'Your profile' : currentTabDef?.label || 'Prep404 Staff'}</div>
            <div className="truncate text-[10px] text-[#C4B5C0]">{displayTitle}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="min-h-11 rounded-xl border border-white/15 px-3 text-xs font-semibold text-[#E5DCE2] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          Sign out
        </button>
      </header>

      {/* Desktop 248px Deep-Plum Sidebar */}
      <aside className="hidden shrink-0 flex-col justify-between bg-[#2E1426] p-5 text-white lg:flex lg:w-[248px]">
        <div className="space-y-6">
          <div className="space-y-1">
            <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
            <div className="truncate text-[11px] font-medium text-[#C4B5C0]">Staff &amp; Teacher Portal · staff.prep404.app</div>
          </div>

          <nav aria-label="Staff workspace" className="flex flex-col gap-1.5">
            {visibleTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { setShowProfile(false); setActiveTab(item.id); }}
                className={`flex flex-col items-start rounded-xl px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                  !showProfile && currentTab === item.id ? 'bg-[#FF7A36] text-white' : 'text-[#E5DCE2] hover:bg-white/10'
                }`}
              >
                <span className="text-xs font-bold">{item.label}</span>
                <span className={`text-[10px] ${!showProfile && currentTab === item.id ? 'text-[#FFF4ED]' : 'text-[#C4B5C0]'}`}>
                  {item.subtitle}
                </span>
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-6 space-y-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setShowProfile(true)}
            aria-current={showProfile ? 'page' : undefined}
            className={`flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${showProfile ? 'bg-[#542747] ring-1 ring-[#FF7A36]' : 'bg-[#3E1D34] hover:bg-[#542747]'}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF7A36] text-xs font-bold text-white">{initials}</span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{displayTitle}</div>
              <div className="truncate text-[10px] capitalize text-[#C4B5C0]">{roleSubtitle}</div>
              <div className="text-[10px] font-semibold text-[#FFB68A]">Your profile</div>
            </div>
          </button>
          <button type="button" onClick={() => void handleSignOut()} className="min-h-11 w-full rounded-xl border border-white/15 py-2 text-xs font-semibold text-[#E5DCE2] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
            Sign out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-6 lg:pb-8">
        <div className="mx-auto max-w-[1280px]">
          {showProfile ? profileForm : (<>
          {currentTab === 'classes' && <TeacherClassesTab token={token} />}
          {currentTab === 'setter' && <QuestionSetterTab token={token} />}
          {currentTab === 'curriculum' && <CurriculumTab token={token} canEdit={canEditCurriculum} />}
          {currentTab === 'blueprints' && <UniversityBlueprintsTab token={token} />}
          {currentTab === 'questionSets' && <QuestionSetsTab token={token} />}
          {currentTab === 'exams' && <ExamSchedulerTab token={token} />}
          {currentTab === 'cohorts' && <CohortsPlansTab token={token} />}
          {currentTab === 'stats' && <PlatformStatsTab token={token} />}
          </>)}
        </div>
      </main>

      <ConsoleMobileTabBar
        activeId={showProfile ? 'profile' : currentTab}
        items={[...visibleTabs.map((t) => ({
          id: t.id,
          label: t.label,
          shortLabel: t.id === 'setter' ? 'Setter' : t.id === 'curriculum' ? 'Topics' : t.id === 'blueprints' ? 'Uni' : t.id === 'questionSets' ? 'Papers' : t.id === 'cohorts' ? 'Plans' : t.label.split(' ')[0],
          subtitle: t.subtitle,
          icon: TAB_ICON[t.id],
        })), { id: 'profile', label: 'Your profile', shortLabel: 'You', subtitle: 'Name, picture & contact details', icon: 'person' as const }]}
        onSelect={(id) => {
          setShowProfile(id === 'profile');
          if (id !== 'profile') setActiveTab(id as StaffWorkspaceTab);
        }}
      />
    </div>
  );
}
