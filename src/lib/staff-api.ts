import type { Session } from '@supabase/supabase-js';

export type EducatorStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface EducatorRoleRecord {
  role: 'teacher' | 'mentor';
  status: EducatorStatus;
  display_name: string;
  institution: string | null;
  subjects: string[];
  languages: Array<'bn' | 'en'>;
  bio: string | null;
  applied_at: string;
  decided_at: string | null;
  decision_reason: string | null;
}

export interface ProfileDetails {
  displayName: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  avatarUrl: string | null;
  university: string | null;
  subjects: string[];
  dateOfBirth: string | null;
  studentId: string | null;
  address: string | null;
  /** Fields still empty. */
  missing: string[];
}

export interface TeachingClassSummary {
  id: string;
  name: string;
  subject: string | null;
  track: string | null;
  join_code: string;
  is_archived: boolean;
  created_at: string;
  students: number;
  open_assignments: number;
}

export interface TeachingClassDetail {
  class: {
    id: string;
    name: string;
    subject: string | null;
    track: string | null;
    joinCode: string;
    isArchived: boolean;
  };
  students: Array<{ user_id: string; display_name: string; joined_at: string; completed: number }>;
  assignments: Array<{
    id: string;
    kind: 'exam' | 'topic_practice';
    title: string;
    exam_id: string | null;
    topic_ids: number[] | null;
    question_target: number | null;
    opens_at: string;
    due_at: string;
    cancelled_at: string | null;
    completed: number;
  }>;
}

export interface AssignableExam {
  exam_id: string;
  title: string;
  opens_at: string;
  closes_at: string;
}

export interface AssignmentResultsResponse {
  assignment: {
    id: string;
    kind: 'exam' | 'topic_practice';
    title: string;
    dueAt: string;
    questionTarget: number | null;
    cancelledAt: string | null;
  };
  results: Array<{
    user_id: string;
    display_name: string;
    answered: number | null;
    correct: number | null;
    score: number | null;
    duration_ms: number | null;
    completed_at: string | null;
    accuracy: number | null;
  }>;
}

export interface SubjectItem {
  id: number;
  code: string;
  name: string;
  chapters: number;
}

export interface ChapterItem {
  id: number;
  code: string;
  name: string;
  paper: number | null;
  topics: Array<{ id: number; code: string; name: string; approvedQuestions: number }>;
}

export interface BankQuestionItem {
  id: string;
  stem: string;
  explanation: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  status: string;
  topic_id: number;
  topic_name: string;
  subject_id: number;
  subject_name: string;
  created_at: string;
  options: Array<{ position: number; body: string; isCorrect: boolean }>;
}

export interface AiUniversityBlueprint {
  code: string;
  name: string;
  negativeMark: number;
  subjects: Array<{ subject: string; weightPercent: number; marksPerQuestion: number }>;
}

export interface AiGeneratedQuestion {
  id: string;
  universityCode: string;
  subject: string;
  topic: string | null;
  marksPerQuestion: number;
  negativeMark: number;
  stem: string;
  explanation: string;
  options: Array<{ body: string; isCorrect: boolean }>;
}

export interface AiBlueprintGenerationResponse {
  universityCode: string;
  universityName: string;
  negativeMark: number;
  noRepeatWindowDays: number;
  subjectAllocation: Array<{ subject: string; weightPercent: number; marksPerQuestion: number; count: number }>;
  skippedRepeats: number;
  questions: AiGeneratedQuestion[];
}

export interface AiCrossCheckResponse {
  status: 'pass' | 'conflict' | 'flag';
  agreement: boolean;
  claimedCorrectIndex: number;
  aiDerivedIndex: number | null;
  confidence: number;
  issues: string[];
  suggestedFix: string;
  model: string;
}

export const TEACHING_TRACKS = [
  'engineering',
  'medical',
  'du_science',
  'du_business',
  'du_arts',
  'private_university',
  'hsc',
] as const;

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/+$/, '');
const SETTER_ROLES = new Set(['question_setter', 'content_lead', 'reviewer', 'admin', 'super_admin']);

export function extractSetterRole(session: Session | null): string | null {
  const role = session?.user?.app_metadata?.prep404_staff_role;
  if (typeof role === 'string' && SETTER_ROLES.has(role)) return role;
  return null;
}

export function formatBilingualStem(bn: string, en: string): string {
  const cleanBn = bn.trim();
  const cleanEn = en.trim();
  if (cleanBn && cleanEn) return `${cleanBn}\n\n${cleanEn}`;
  return cleanBn || cleanEn;
}

async function reqJson<T>(token: string | null, path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init?.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const StaffApi = {
  getMyEducatorRoles: (token: string) =>
    reqJson<{ roles: EducatorRoleRecord[] }>(token, '/api/v2/educators/me'),

  myDetails: (token: string) => reqJson<ProfileDetails>(token, '/api/v2/me/details'),

  /** Changes only the fields sent; null empties one. */
  saveMyDetails: (token: string, changes: Partial<Omit<ProfileDetails, 'avatarUrl' | 'missing'>>) =>
    reqJson<ProfileDetails>(token, '/api/v2/me/details', { method: 'PUT', body: JSON.stringify(changes) }),

  /** Your own teacher name and institution, as given when applying. */
  updateMyTeacherRecord: (token: string, payload: { displayName: string; institution: string | null }) =>
    reqJson<Pick<EducatorRoleRecord, 'display_name' | 'institution'>>(token, '/api/v2/educators/me/teacher', { method: 'PATCH', body: JSON.stringify(payload) }),

  saveMyPhoto: (token: string, jpeg: Blob) =>
    reqJson<{ avatarUrl: string }>(token, '/api/v2/me/avatar', { method: 'PUT', body: jpeg, headers: { 'Content-Type': 'image/jpeg' } }),

  applyAsTeacher: (
    token: string,
    payload: { displayName: string; institution?: string; subjects: string[]; languages: Array<'bn' | 'en'>; bio?: string },
  ) =>
    reqJson<{ role: 'teacher'; status: EducatorStatus }>(token, '/api/v2/educators/apply', {
      method: 'POST',
      body: JSON.stringify({ role: 'teacher', ...payload }),
    }),

  listClasses: (token: string) =>
    reqJson<{ classes: TeachingClassSummary[] }>(token, '/api/v2/teaching/classes'),

  createClass: (token: string, payload: { name: string; subject?: string; track?: string }) =>
    reqJson<{ id: string; joinCode: string }>(token, '/api/v2/teaching/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getClassDetail: (token: string, id: string) =>
    reqJson<TeachingClassDetail>(token, `/api/v2/teaching/classes/${encodeURIComponent(id)}`),

  regenerateJoinCode: (token: string, id: string) =>
    reqJson<{ joinCode: string }>(token, `/api/v2/teaching/classes/${encodeURIComponent(id)}/new-code`, {
      method: 'POST',
      body: '{}',
    }),

  archiveClass: (token: string, id: string) =>
    reqJson<{ archived: boolean }>(token, `/api/v2/teaching/classes/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: '{}',
    }),

  removeStudent: (token: string, classId: string, learnerId: string) =>
    reqJson<{ removed: boolean }>(
      token,
      `/api/v2/teaching/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(learnerId)}/remove`,
      { method: 'POST', body: '{}' },
    ),

  listAssignableExams: (token: string) =>
    reqJson<{ exams: AssignableExam[] }>(token, '/api/v2/teaching/exams'),

  createAssignment: (
    token: string,
    classId: string,
    payload:
      | { kind: 'exam'; title: string; examId: string; dueAt?: string }
      | { kind: 'topic_practice'; title: string; topicIds: number[]; questionTarget: number; dueAt: string },
  ) =>
    reqJson<{ id: string }>(token, `/api/v2/teaching/classes/${encodeURIComponent(classId)}/assignments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelAssignment: (token: string, assignmentId: string) =>
    reqJson<{ cancelled: boolean }>(token, `/api/v2/teaching/assignments/${encodeURIComponent(assignmentId)}/cancel`, {
      method: 'POST',
      body: '{}',
    }),

  getAssignmentResults: (token: string, assignmentId: string) =>
    reqJson<AssignmentResultsResponse>(token, `/api/v2/teaching/assignments/${encodeURIComponent(assignmentId)}/results`),

  listSubjects: () => reqJson<{ subjects: SubjectItem[] }>(null, '/api/v2/curriculum/subjects', { cache: 'no-cache' }),

  listSubjectChapters: (subjectId: number) =>
    reqJson<{ chapters: ChapterItem[] }>(null, `/api/v2/curriculum/subjects/${subjectId}/chapters`, { cache: 'no-cache' }), // a topic added a minute ago must be there

  listQuestions: (token: string, opts: { status?: string; search?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.status && opts.status !== 'all') qs.set('status', opts.status);
    if (opts.search?.trim()) qs.set('search', opts.search.trim());
    qs.set('limit', String(opts.limit ?? 30));
    return reqJson<{ questions: BankQuestionItem[]; total: number }>(token, `/api/v2/management/questions?${qs.toString()}`);
  },

  createQuestion: (
    token: string,
    payload: {
      stem: string;
      explanation?: string;
      topicId: number;
      difficulty: 'easy' | 'medium' | 'hard';
      hints: string[];
      options: Array<{ body: string; isCorrect: boolean }>;
      sources?: Array<{ institutionCode: string }>;
    },
  ) =>
    reqJson<{ id: string; status: string }>(token, '/api/v2/management/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAiBlueprints: () =>
    reqJson<{ noRepeatWindowDays: number; blueprints: AiUniversityBlueprint[] }>(null, '/api/v2/ai/blueprints'),

  generateBlueprintQuestions: (
    token: string,
    payload: {
      universityCode: string;
      totalQuestions: number;
      difficulty: 'easy' | 'medium' | 'hard';
      language: 'bn' | 'en' | 'mixed';
    },
  ) =>
    reqJson<AiBlueprintGenerationResponse>(token, '/api/v2/management/ai/generate-blueprint-questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  crosscheckQuestion: (
    token: string,
    payload: {
      stem: string;
      options: string[];
      claimedCorrectIndex: number;
      explanation?: string;
      subjectName?: string;
    },
  ) =>
    reqJson<AiCrossCheckResponse>(token, '/api/v2/management/ai/crosscheck-question', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateQuestionVariants: (
    token: string,
    payload: {
      seedStem: string;
      seedOptions?: string[];
      subjectName?: string;
      difficulty?: 'easy' | 'medium' | 'hard';
      count?: number;
      language?: 'bn' | 'en' | 'mixed';
    },
  ) =>
    reqJson<{ variants: Array<{ stem: string; explanation: string; options: Array<{ body: string; isCorrect: boolean }> }>; model?: string }>(
      token,
      '/api/v2/management/ai/generate-variants',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
};
