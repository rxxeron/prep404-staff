'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  StaffApi,
  TEACHING_TRACKS,
  type AssignableExam,
  type AssignmentResultsResponse,
  type ChapterItem,
  type SubjectItem,
  type TeachingClassDetail,
  type TeachingClassSummary,
} from '../lib/staff-api';

interface TeacherClassesTabProps {
  token: string;
}

export const TeacherClassesTab: React.FC<TeacherClassesTabProps> = ({ token }) => {
  const [classes, setClasses] = useState<TeachingClassSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TeachingClassDetail | null>(null);
  const [exams, setExams] = useState<AssignableExam[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [resultsModal, setResultsModal] = useState<AssignmentResultsResponse | null>(null);

  const [className, setClassName] = useState('');
  const [classSubject, setClassSubject] = useState('');
  const [classTrack, setClassTrack] = useState<string>('engineering');

  const [assignKind, setAssignKind] = useState<'exam' | 'topic_practice'>('exam');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignExamId, setAssignExamId] = useState('');
  const [questionTarget, setQuestionTarget] = useState(20);
  const [dueAtLocal, setDueAtLocal] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    try {
      const [clsRes, examRes, subjRes] = await Promise.all([
        StaffApi.listClasses(token),
        StaffApi.listAssignableExams(token),
        StaffApi.listSubjects(),
      ]);
      setClasses(clsRes.classes);
      setExams(examRes.exams);
      setSubjects(subjRes.subjects);
      if (!selectedId && clsRes.classes[0]) setSelectedId(clsRes.classes[0].id);
      if (!assignExamId && examRes.exams[0]) setAssignExamId(examRes.exams[0].exam_id);
      if (!selectedSubjectId && subjRes.subjects[0]) setSelectedSubjectId(subjRes.subjects[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load classes.');
    }
  }, [token, selectedId, assignExamId, selectedSubjectId]);

  const loadDetail = useCallback(
    async (id: string) => {
      try {
        setDetail(await StaffApi.getClassDetail(token, id));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load class details.');
      }
    },
    [token],
  );

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    if (!selectedSubjectId) return;
    StaffApi.listSubjectChapters(Number(selectedSubjectId))
      .then((res) => {
        setChapters(res.chapters);
        const firstTopic = res.chapters.flatMap((c) => c.topics)[0];
        if (firstTopic) setSelectedTopicId(firstTopic.id);
      })
      .catch(() => setChapters([]));
  }, [selectedSubjectId]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await StaffApi.createClass(token, {
        name: className.trim(),
        subject: classSubject.trim() || undefined,
        track: classTrack,
      });
      setClassName('');
      setClassSubject('');
      setNotice(`Class created! Join code: ${created.joinCode}`);
      await loadClasses();
      setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create class.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (assignKind === 'exam') {
        if (!assignExamId) throw new Error('Select an upcoming exam to assign.');
        await StaffApi.createAssignment(token, detail.class.id, {
          kind: 'exam',
          title: assignTitle.trim(),
          examId: assignExamId,
          dueAt: dueAtLocal ? new Date(dueAtLocal).toISOString() : undefined,
        });
      } else {
        if (!selectedTopicId) throw new Error('Select a syllabus topic.');
        if (!dueAtLocal) throw new Error('Pick a due date and time.');
        await StaffApi.createAssignment(token, detail.class.id, {
          kind: 'topic_practice',
          title: assignTitle.trim(),
          topicIds: [Number(selectedTopicId)],
          questionTarget,
          dueAt: new Date(dueAtLocal).toISOString(),
        });
      }
      setAssignTitle('');
      setNotice('Assignment posted to active class students.');
      await loadDetail(detail.class.id);
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign work.');
    } finally {
      setBusy(false);
    }
  };

  const allTopics = chapters.flatMap((c) => c.topics.map((t) => ({ ...t, chapter: c.name })));

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
          <form onSubmit={handleCreateClass} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-white">Create a New Class</h2>
            <input required minLength={2} maxLength={80} value={className} onChange={(e) => setClassName(e.target.value)} placeholder="e.g. HSC-26 Physics Evening Batch" className="h-10 w-full rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
            <div className="grid grid-cols-2 gap-2">
              <input maxLength={60} value={classSubject} onChange={(e) => setClassSubject(e.target.value)} placeholder="Subject (optional)" className="h-10 rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
              <select value={classTrack} onChange={(e) => setClassTrack(e.target.value)} className="h-10 rounded-xl border border-white/10 bg-[#111827] px-3 text-xs text-white outline-none focus:border-[#FF7A36]">
                {TEACHING_TRACKS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <button type="submit" disabled={busy} className="min-h-10 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50">
              Create Class &amp; Generate Join Code
            </button>
          </form>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
            <header className="border-b border-white/[0.07] px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-300">
              Your Classes ({classes.length})
            </header>
            <ul className="divide-y divide-white/[0.06]">
              {classes.length === 0 && <li className="p-6 text-center text-xs text-slate-400">No classes yet.</li>}
              {classes.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full space-y-1 p-4 text-left hover:bg-white/[0.04] ${selectedId === c.id ? 'bg-white/[0.08]' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{c.name}</span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-[#FF7A36]">{c.join_code}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {c.students} student{c.students === 1 ? '' : 's'} · {c.open_assignments} open assignment{c.open_assignments === 1 ? '' : 's'}
                      {c.is_archived ? ' · Archived' : ''}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
          {!detail ? (
            <p className="py-12 text-center text-sm text-slate-400">Select a class to manage students, join codes, and assignments.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-white">{detail.class.name}</h2>
                  <p className="text-xs text-slate-400">
                    Share code <span className="font-mono font-bold text-[#FF7A36]">{detail.class.joinCode}</span> so students join on app.prep404.app
                  </p>
                </div>
                {!detail.class.isArchived && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void StaffApi.regenerateJoinCode(token, detail.class.id).then((r) => {
                        setNotice(`New join code: ${r.joinCode}`);
                        return Promise.all([loadDetail(detail.class.id), loadClasses()]);
                      })}
                      className="min-h-9 rounded-lg border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/5"
                    >
                      New Code
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void StaffApi.archiveClass(token, detail.class.id).then(() => Promise.all([loadDetail(detail.class.id), loadClasses()]))}
                      className="min-h-9 rounded-lg border border-rose-400/30 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/10"
                    >
                      Archive
                    </button>
                  </div>
                )}
              </div>

              {!detail.class.isArchived && (
                <form onSubmit={handleCreateAssignment} className="space-y-3 rounded-xl border border-white/[0.07] bg-[#111827] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Assign Exam or Topic Practice</h3>
                    <div className="flex gap-2 text-xs">
                      <button type="button" onClick={() => setAssignKind('exam')} className={`rounded-lg px-2.5 py-1 font-semibold ${assignKind === 'exam' ? 'bg-[#FF7A36] text-white' : 'bg-white/5 text-slate-300'}`}>Exam</button>
                      <button type="button" onClick={() => setAssignKind('topic_practice')} className={`rounded-lg px-2.5 py-1 font-semibold ${assignKind === 'topic_practice' ? 'bg-[#FF7A36] text-white' : 'bg-white/5 text-slate-300'}`}>Topic Drill</button>
                    </div>
                  </div>
                  <input required minLength={2} maxLength={120} value={assignTitle} onChange={(e) => setAssignTitle(e.target.value)} placeholder="Assignment title" className="h-10 w-full rounded-xl border border-white/10 bg-[#1F2937] px-3 text-sm text-white outline-none focus:border-[#FF7A36]" />
                  {assignKind === 'exam' ? (
                    <select value={assignExamId} onChange={(e) => setAssignExamId(e.target.value)} className="h-10 w-full rounded-xl border border-white/10 bg-[#1F2937] px-3 text-xs text-white outline-none">
                      {exams.length === 0 && <option value="">No upcoming published exams</option>}
                      {exams.map((ex) => <option key={ex.exam_id} value={ex.exam_id}>{ex.title}</option>)}
                    </select>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(Number(e.target.value))} className="h-10 rounded-xl border border-white/10 bg-[#1F2937] px-2 text-xs text-white">
                        {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                      <select value={selectedTopicId} onChange={(e) => setSelectedTopicId(Number(e.target.value))} className="h-10 rounded-xl border border-white/10 bg-[#1F2937] px-2 text-xs text-white">
                        {allTopics.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.approvedQuestions})</option>)}
                      </select>
                      <input type="number" min={5} max={200} value={questionTarget} onChange={(e) => setQuestionTarget(Number(e.target.value))} className="h-10 rounded-xl border border-white/10 bg-[#1F2937] px-3 text-xs text-white" />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="datetime-local" required={assignKind === 'topic_practice'} value={dueAtLocal} onChange={(e) => setDueAtLocal(e.target.value)} className="h-10 flex-1 rounded-xl border border-white/10 bg-[#1F2937] px-3 text-xs text-white" />
                    <button type="submit" disabled={busy} className="min-h-10 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
                      Assign Work
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Assignments ({detail.assignments.length})</h3>
                <ul className="space-y-2">
                  {detail.assignments.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#111827] px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-white">{a.title}</span>
                        <span className="ml-2 text-slate-400">{a.kind === 'exam' ? 'Exam' : `${a.question_target} Q drill`} · {a.completed} completed</span>
                        {a.cancelled_at && <span className="ml-2 text-rose-300">Cancelled</span>}
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void StaffApi.getAssignmentResults(token, a.id).then(setResultsModal)} className="rounded-lg border border-white/15 px-2.5 py-1 font-semibold text-slate-200 hover:bg-white/5">
                          Results
                        </button>
                        {!a.cancelled_at && (
                          <button type="button" onClick={() => void StaffApi.cancelAssignment(token, a.id).then(() => loadDetail(detail.class.id))} className="rounded-lg border border-rose-400/30 px-2.5 py-1 font-semibold text-rose-200 hover:bg-rose-500/10">
                            Cancel
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Active Students ({detail.students.length})</h3>
                <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-[#111827]">
                  {detail.students.length === 0 && <li className="p-4 text-center text-xs text-slate-400">No students have joined with code {detail.class.joinCode} yet.</li>}
                  {detail.students.map((st) => (
                    <li key={st.user_id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-semibold text-white">{st.display_name}</span>
                        <span className="ml-2 text-slate-400">{st.completed} completed</span>
                      </div>
                      <button type="button" onClick={() => void StaffApi.removeStudent(token, detail.class.id, st.user_id).then(() => Promise.all([loadDetail(detail.class.id), loadClasses()]))} className="text-rose-300 hover:underline">
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </section>
      </div>

      {resultsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl space-y-3 rounded-2xl border border-white/15 bg-[#1F2937] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">{resultsModal.assignment.title}</h3>
              <button type="button" onClick={() => setResultsModal(null)} className="rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-200">Close</button>
            </div>
            <ul className="max-h-80 divide-y divide-white/[0.07] overflow-y-auto text-xs">
              {resultsModal.results.map((r) => (
                <li key={r.user_id} className="flex items-center justify-between py-2">
                  <span className="font-semibold text-white">{r.display_name}</span>
                  <span className="text-slate-300">
                    {r.answered != null ? `${r.correct ?? 0}/${r.answered} (${r.accuracy ?? 0}%)` : 'Not started'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
