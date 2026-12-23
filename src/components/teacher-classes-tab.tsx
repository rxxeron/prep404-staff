'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { ConfirmDialog } from './console-ui';
import { StatTile } from './console-ui/stat-tile';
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
  const [selectedPaper, setSelectedPaper] = useState<number | 'all'>('all');
  const [selectedChapterId, setSelectedChapterId] = useState<number | ''>('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | 'all_chapter' | ''>('all_chapter');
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
  /** An action that cannot be undone, waiting for the teacher's confirmation. */
  const [pending, setPending] = useState<{ title: string; description: string; confirmLabel: string; run: () => Promise<unknown> } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [classState, setClassState] = useState<LoadState>('loading');

  const loadClasses = useCallback(async () => {
    try {
      const [clsRes, examRes, subjRes] = await Promise.all([
        StaffApi.listClasses(token),
        StaffApi.listAssignableExams(token),
        StaffApi.listSubjects(),
      ]);
      setClasses(clsRes.classes);
      setExams(examRes.exams);
      setClassState('ready');
      setSubjects(subjRes.subjects);
      if (!selectedId && clsRes.classes[0]) setSelectedId(clsRes.classes[0].id);
      if (!assignExamId && examRes.exams[0]) setAssignExamId(examRes.exams[0].exam_id);
      if (!selectedSubjectId && subjRes.subjects[0]) setSelectedSubjectId(subjRes.subjects[0].id);
    } catch (err) {
      setClassState(afterFailure);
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
    setSelectedPaper('all');
    StaffApi.listSubjectChapters(Number(selectedSubjectId))
      .then((res) => {
        setChapters(res.chapters);
        const firstCh = res.chapters[0];
        setSelectedChapterId(firstCh ? firstCh.id : '');
        setSelectedTopicId(firstCh && firstCh.topics.length > 0 ? 'all_chapter' : '');
      })
      .catch(() => {
        setChapters([]);
        setSelectedChapterId('');
        setSelectedTopicId('');
      });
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

  const confirmPending = async () => {
    if (!pending || !detail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await pending.run();
      await Promise.all([loadDetail(detail.class.id), loadClasses()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Nothing was changed.');
    } finally {
      setBusy(false);
      setPending(null);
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
        const chapterTopics = activeChapter?.topics ?? [];
        const topicIds =
          selectedTopicId === 'all_chapter'
            ? chapterTopics.map((t) => t.id).slice(0, 20)
            : selectedTopicId
              ? [Number(selectedTopicId)]
              : [];
        if (topicIds.length === 0) throw new Error('Select a chapter or syllabus topic.');
        if (!dueAtLocal) throw new Error('Pick a due date and time.');
        await StaffApi.createAssignment(token, detail.class.id, {
          kind: 'topic_practice',
          title: assignTitle.trim(),
          topicIds,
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

  const availablePapers = Array.from(
    new Set(chapters.map((c) => c.paper).filter((p): p is number => p === 1 || p === 2)),
  ).sort((a, b) => a - b);
  const filteredChapters = chapters.filter((c) => selectedPaper === 'all' || c.paper === selectedPaper);
  const activeChapter = filteredChapters.find((c) => c.id === Number(selectedChapterId)) ?? filteredChapters[0] ?? null;
  const activeChapterTopics = activeChapter?.topics ?? [];
  const totalStudents = classes.reduce((acc, c) => acc + Number(c.students || 0), 0);
  const totalOpenAssignments = classes.reduce((acc, c) => acc + Number(c.open_assignments || 0), 0);

  return (
    <div className="space-y-5">
      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ''}
        description={pending?.description ?? ''}
        confirmLabel={pending?.confirmLabel ?? ''}
        cancelLabel="Go back"
        danger
        busy={busy}
        onConfirm={() => void confirmPending()}
        onCancel={() => setPending(null)}
      />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">Classes &amp; student roster</h1>
          <p className="text-xs text-[#5C5650]">Create batches, share 8-char join codes, assign tests, and track student completion.</p>
        </div>
        <span className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-3.5 py-2 text-xs font-bold text-[#115E59]">
          ● Teacher Workspace
        </span>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ['Active classes', classes.filter((c) => !c.is_archived).length, 'Physics & Admission batches'],
          ['Active students', totalStudents, 'Consent-shared members'],
          ['Open assignments', totalOpenAssignments, 'Across active classes'],
        ].map(([label, val, sub]) => (
          <StatTile key={String(label)} label={String(label)} value={Number(val)} sub={String(sub)} state={classState} />
        ))}
      </dl>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">{error}</p>}
      {notice && <p className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-2 text-xs font-semibold text-[#115E59]">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
          <form onSubmit={handleCreateClass} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-5">
            <h2 className="font-display text-sm font-bold text-[#1A1715]">Create a new class</h2>
            <input required minLength={2} maxLength={80} value={className} onChange={(e) => setClassName(e.target.value)} placeholder="e.g. HSC-26 Physics Evening Batch" className="h-10 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
            <div className="grid grid-cols-2 gap-2">
              <input maxLength={60} value={classSubject} onChange={(e) => setClassSubject(e.target.value)} placeholder="Subject (optional)" className="h-10 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
              <select value={classTrack} onChange={(e) => setClassTrack(e.target.value)} className="h-10 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715] outline-none focus:border-[#542747]">
                {TEACHING_TRACKS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <button type="submit" disabled={busy} className="min-h-10 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50">
              Create Class &amp; Generate Join Code
            </button>
          </form>

          <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
            <header className="border-b border-[#E2DED8] px-4 py-3 font-display text-xs font-bold uppercase tracking-wider text-[#5C5650]">
              Your classes ({shown(classState, classes.length)})
            </header>
            <ul className="divide-y divide-[#E2DED8]">
              {classes.length === 0 && <li className="p-6 text-center text-xs text-[#7A736B]">{emptyMessage(classState, 'classes', 'No classes yet.')}</li>}
              {classes.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full space-y-1 p-4 text-left transition ${selectedId === c.id ? 'bg-[#FFF4ED]' : 'hover:bg-[#F7F5F2]'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1A1715]">{c.name}</span>
                      <span className="rounded-md border border-[#FDBA74] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#C2410C]">{c.join_code}</span>
                    </div>
                    <div className="text-[11px] text-[#5C5650]">
                      {c.students} student{c.students === 1 ? '' : 's'} · {c.open_assignments} open assignment{c.open_assignments === 1 ? '' : 's'}
                      {c.is_archived ? ' · Archived' : ''}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="space-y-5 rounded-2xl border border-[#E2DED8] bg-white p-5">
          {!detail ? (
            <p className="py-12 text-center text-sm text-[#7A736B]">Select a class to manage students, join codes, and assignments.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DED8] pb-4">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#1A1715]">{detail.class.name}</h2>
                  <p className="text-xs text-[#5C5650]">
                    Share code <span className="rounded bg-[#FFF4ED] px-1.5 py-0.5 font-mono font-bold text-[#C2410C]">{detail.class.joinCode}</span> so students join on app.prep404.app
                  </p>
                </div>
                {!detail.class.isArchived && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPending({
                        title: 'Make a new join code?',
                        description: `The current code ${detail.class.joinCode} stops working right away. Students already in the class stay in it.`,
                        confirmLabel: 'Make new code',
                        run: () => StaffApi.regenerateJoinCode(token, detail.class.id).then((r) => setNotice(`New join code: ${r.joinCode}`)),
                      })}
                      className="min-h-9 rounded-lg border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs font-semibold text-[#1A1715] hover:bg-[#EFECE8]"
                    >
                      New Code
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPending({
                        title: `Archive ${detail.class.name}?`,
                        description: 'You can no longer add work or students, and it cannot be undone here.',
                        confirmLabel: 'Archive class',
                        run: () => StaffApi.archiveClass(token, detail.class.id),
                      })}
                      className="min-h-9 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Archive
                    </button>
                  </div>
                )}
              </div>

              {!detail.class.isArchived && (
                <form onSubmit={handleCreateAssignment} className="space-y-3 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#1A1715]">Assign Exam or Topic Practice</h3>
                    <div className="flex gap-2 text-xs">
                      <button type="button" onClick={() => setAssignKind('exam')} className={`rounded-lg px-2.5 py-1 font-semibold ${assignKind === 'exam' ? 'bg-[#FF7A36] text-white' : 'border border-[#E2DED8] bg-white text-[#5C5650]'}`}>Exam</button>
                      <button type="button" onClick={() => setAssignKind('topic_practice')} className={`rounded-lg px-2.5 py-1 font-semibold ${assignKind === 'topic_practice' ? 'bg-[#FF7A36] text-white' : 'border border-[#E2DED8] bg-white text-[#5C5650]'}`}>Topic Drill</button>
                    </div>
                  </div>
                  <input required minLength={2} maxLength={120} value={assignTitle} onChange={(e) => setAssignTitle(e.target.value)} placeholder="Assignment title" className="h-10 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-sm text-[#1A1715] outline-none focus:border-[#542747]" />
                  {assignKind === 'exam' ? (
                    <select value={assignExamId} onChange={(e) => setAssignExamId(e.target.value)} className="h-10 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-xs text-[#1A1715] outline-none">
                      {exams.length === 0 && <option value="">{emptyMessage(classState, 'exams', 'No upcoming published exams')}</option>}
                      {exams.map((ex) => <option key={ex.exam_id} value={ex.exam_id}>{ex.title}</option>)}
                    </select>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(Number(e.target.value))} className="h-10 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]">
                        {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                      {availablePapers.length > 1 && (
                        <select
                          value={selectedPaper}
                          onChange={(e) => {
                            const next = e.target.value === 'all' ? 'all' : Number(e.target.value);
                            setSelectedPaper(next);
                            const matching = chapters.filter((c) => next === 'all' || c.paper === next);
                            setSelectedChapterId(matching[0]?.id ?? '');
                            setSelectedTopicId(matching[0]?.topics.length ? 'all_chapter' : '');
                          }}
                          className="h-10 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                        >
                          <option value="all">All Papers</option>
                          {availablePapers.map((p) => (
                            <option key={p} value={p}>{p === 1 ? '1st Paper' : '2nd Paper'}</option>
                          ))}
                        </select>
                      )}
                      <select
                        value={activeChapter?.id ?? ''}
                        onChange={(e) => {
                          setSelectedChapterId(Number(e.target.value));
                          setSelectedTopicId('all_chapter');
                        }}
                        className="h-10 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                      >
                        {filteredChapters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.paper ? `${c.paper === 1 ? '1st' : '2nd'} Paper · ` : ''}{c.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={selectedTopicId}
                        onChange={(e) => setSelectedTopicId(e.target.value === 'all_chapter' ? 'all_chapter' : Number(e.target.value))}
                        className="h-10 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                      >
                        {activeChapterTopics.length > 1 && (
                          <option value="all_chapter">Entire chapter ({activeChapterTopics.length} topics)</option>
                        )}
                        {activeChapterTopics.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.approvedQuestions})</option>)}
                      </select>
                      <input type="number" min={5} max={200} value={questionTarget} onChange={(e) => setQuestionTarget(Number(e.target.value))} placeholder="Questions" className="h-10 rounded-xl border border-[#E2DED8] bg-white px-3 text-xs text-[#1A1715]" />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="datetime-local" required={assignKind === 'topic_practice'} value={dueAtLocal} onChange={(e) => setDueAtLocal(e.target.value)} className="h-10 flex-1 rounded-xl border border-[#E2DED8] bg-white px-3 text-xs text-[#1A1715]" />
                    <button type="submit" disabled={busy} className="min-h-10 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-50">
                      Assign Work
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5650]">Assignments ({detail.assignments.length})</h3>
                <ul className="space-y-2">
                  {detail.assignments.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-[#1A1715]">{a.title}</span>
                        <span className="ml-2 text-[#5C5650]">{a.kind === 'exam' ? 'Exam' : `${a.question_target} Q drill`} · {a.completed} completed</span>
                        {a.cancelled_at && <span className="ml-2 text-rose-700">Cancelled</span>}
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void StaffApi.getAssignmentResults(token, a.id).then(setResultsModal)} className="rounded-lg border border-[#E2DED8] bg-white px-2.5 py-1 font-semibold text-[#1A1715] hover:bg-[#FFF4ED]">
                          Results
                        </button>
                        {!a.cancelled_at && (
                          <button type="button" onClick={() => setPending({
                            title: `Cancel “${a.title}”?`,
                            description: 'Students no longer see this work. It cannot be undone.',
                            confirmLabel: 'Cancel assignment',
                            run: () => StaffApi.cancelAssignment(token, a.id),
                          })} className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100">
                            Cancel
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5650]">Active Students ({detail.students.length})</h3>
                <ul className="divide-y divide-[#E2DED8] rounded-xl border border-[#E2DED8] bg-[#F7F5F2]">
                  {detail.students.length === 0 && <li className="p-4 text-center text-xs text-[#7A736B]">No students have joined with code {detail.class.joinCode} yet.</li>}
                  {detail.students.map((st) => (
                    <li key={st.user_id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-semibold text-[#1A1715]">{st.display_name}</span>
                        <span className="ml-2 rounded-full bg-[#EFFCF9] px-2 py-0.5 font-semibold text-[#115E59]">{st.completed} completed</span>
                      </div>
                      <button type="button" onClick={() => void StaffApi.removeStudent(token, detail.class.id, st.user_id).then(() => Promise.all([loadDetail(detail.class.id), loadClasses()]))} className="font-semibold text-rose-700 hover:underline">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl space-y-3 rounded-[20px] border border-[#E2DED8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#1A1715]">{resultsModal.assignment.title}</h3>
              <button type="button" onClick={() => setResultsModal(null)} className="rounded-lg border border-[#E2DED8] bg-[#F7F5F2] px-3 py-1 text-xs font-semibold text-[#1A1715]">Close</button>
            </div>
            <ul className="max-h-80 divide-y divide-[#E2DED8] overflow-y-auto text-xs">
              {resultsModal.results.map((r) => (
                <li key={r.user_id} className="flex items-center justify-between py-2.5">
                  <span className="font-semibold text-[#1A1715]">{r.display_name}</span>
                  <span className={r.answered != null ? 'rounded-full bg-[#EFFCF9] px-2.5 py-0.5 font-bold text-[#115E59]' : 'text-[#7A736B]'}>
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
