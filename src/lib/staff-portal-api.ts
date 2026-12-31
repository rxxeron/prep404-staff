import type { AdmissionTest, payloadOfTest } from './admission-tests';
import type { CurriculumSubject, Level } from './paper-plan';
import type { CurriculumTree, Milestone, MilestoneMapItem } from './milestones';
export type StaffModulePermission =
  | 'questions'
  | 'blueprints'
  | 'exams'
  | 'stats'
  | 'classrooms'
  | 'learners'
  | 'support'
  | 'billing'
  | 'audit'
  | 'staff_admin';

export type StaffWorkspaceTab = 'classes' | 'setter' | 'curriculum' | 'blueprints' | 'questionSets' | 'exams' | 'cohorts' | 'stats';

export type QuestionSourceKind = 'model_test' | 'past_paper' | 'book' | 'original';
export type PassageKind = 'cloze' | 'reading' | 'word_box' | 'data_table' | 'figure';

export interface QuestionSetSectionInput {
  code: string;
  title: string;
  subjectCode?: string | null;
  questionIds: string[];
}

export interface QuestionSetSummary {
  code: string;
  title: string;
  institution_code: string;
  source_kind: QuestionSourceKind;
  exam_year: number | null;
  session: 'spring' | 'summer' | 'fall' | null;
  edition: string | null;
  blueprint_code: string | null;
  status: 'draft' | 'ready' | 'retired';
  sections: QuestionSetSectionInput[];
  question_count: number;
  approved_count: number;
  updated_at: string;
}

export interface QuestionSetInput {
  title: string;
  institutionCode: string;
  sourceKind: QuestionSourceKind;
  examYear?: number | null;
  session?: 'spring' | 'summer' | 'fall' | null;
  edition?: string | null;
  blueprintCode?: string | null;
  status: 'draft' | 'ready' | 'retired';
  sections: QuestionSetSectionInput[];
}

export interface PassageItem {
  id: string;
  kind: PassageKind;
  title: string | null;
  instructions: string | null;
  body: string;
  word_box: string[];
  subject_code: string | null;
  created_at: string;
}

export interface PortalAccess {
  admin?: string[];
  staff?: string[];
  mentor?: string[];
}

export interface StaffAccessProfile {
  userId: string;
  isStaff: boolean;
  role: string | null;
  isActive: boolean;
  email: string | null;
  displayName: string | null;
  permissions: StaffModulePermission[];
  customPermissions: StaffModulePermission[] | null;
  hasCustomPermissions: boolean;
  access?: PortalAccess | null;
}

export interface QuestionTypeSpec {
  type: string;
  count: number;
  marks?: number;
  notes?: string;
}

export interface AdmissionCycleItem {
  id?: string;
  label: string;
  semester?: string | null;
  applicationsOpen?: string | null;
  applicationsClose?: string | null;
  examDate?: string | null;
  applicationFeePaisa?: number | null;
  sourceUrl: string;
  requirements?: Record<string, unknown> | null;
  questionTypes?: QuestionTypeSpec[] | null;
}

export interface CatalogUnitItem {
  id: number;
  code: string;
  name: string;
  /** Free-form facts about the unit's exam; the form keeps them as they are. */
  examFormat: Record<string, unknown> | null;
  examDate: string | null;
  examDateSource: string | null;
  isActive: boolean;
}

export interface CatalogInstitutionItem {
  id: number;
  code: string;
  name: string;
  kind: 'public_university' | 'engineering' | 'medical' | 'private_university' | 'college' | 'school';
  website: string | null;
  admission_url: string | null;
  campus: string | null;
  is_active: boolean;
  units: CatalogUnitItem[];
  programs?: { slug: string; name: string; isActive: boolean }[];
  cycles: AdmissionCycleItem[];
}

export interface BlueprintSectionItem {
  subjectCode: string;
  count: number;
  /** For the whole section; null while nobody has said. */
  marks?: number | null;
}

export interface BlueprintItem {
  code: string;
  name: string;
  description: string | null;
  semester: string | null;
  requirements: Record<string, unknown> | null;
  question_types: QuestionTypeSpec[] | null;
  unit_id: number | null;
  institution_code: string | null;
  unit_code: string | null;
  is_active: boolean;
  sections: BlueprintSectionItem[];
  approved_by_subject?: Record<string, number>;
}

export interface ExamCategoryItem {
  slug: string;
  name: string;
  placement: string;
  is_ranked: boolean;
  max_attempts: number;
}

export interface ManagementExamItem {
  id: string;
  slug: string;
  title: string;
  category_slug: string;
  institution_code: string | null;
  unit_code: string | null;
  blueprint_code: string | null;
  status: 'draft' | 'scheduled' | 'live' | 'closed' | 'cancelled';
  opens_at: string;
  closes_at: string;
  duration_sec: number;
  marks_per_correct: number;
  negative_mark: number;
  is_public: boolean;
  question_count?: number;
}

export interface CurriculumEntry { name: string; nameBn?: string | null; paper?: 1 | 2 | null; chapterNumber?: number | null }
export interface ExamPartInput { title: string; topicIds: number[]; count: number }
/** What would stand in the way of an exam before it is saved. */
export interface ExamCheck {
  slugFree: boolean;
  clash: { title: string; opensAt: string; closesAt: string } | null;
  parts: { title: string; wanted: number; found: number }[];
}

export interface PlatformStatsSummary {
  learners: number;
  guests: number;
  new_7d: number;
  suspended: number;
  onboarded: number;
  open_support: number;
}

export interface ContentStatsSummary {
  total_questions: number;
  live_questions: number;
  in_review: number;
  active_exams: number;
  draft_exams: number;
  subjects: Array<{ code: string; name: string; live: number; total: number }>;
  recentExams: Array<{
    id: string;
    slug: string;
    title: string;
    category_slug: string;
    status: string;
    opens_at: string;
    closes_at: string;
  }>;
}

export interface TopicCoverageItem {
  subject_code: string;
  subject_name: string;
  chapter_id?: number;
  chapter_code: string;
  chapter_name: string;
  paper?: number | null;
  topic_id: number;
  topic_code: string;
  topic_name: string;
  approved: number;
  in_review: number;
  easy: number;
  medium: number;
  hard: number;
}

export interface TopicCoverageResponse {
  topics: TopicCoverageItem[];
  emptyTopics: number;
}

export interface TargetSummaryItem {
  institution_code: string;
  institution_kind: string;
  learners: number;
  first_choice: number;
}

export interface BatchItem {
  code: string;
  name: string;
  target_year: number | null;
  kind: 'ssc' | 'hsc' | 'admission' | 'private_university' | 'custom';
  description: string | null;
  is_active: boolean;
  cohort_count?: number;
  active_learners?: number;
}

export interface PlanItem {
  code: string;
  name: string;
  description: string | null;
  batch_code: string | null;
  price_paisa: number;
  period_days: number;
  features: string[];
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  registration_status?: 'always_open' | 'upcoming' | 'open' | 'closed';
  benefit_notes: string | null;
  is_active: boolean;
  sold_30d?: number;
  linked_cohorts?: number;
}

export interface CohortItem {
  code: string;
  name: string;
  description: string | null;
  batch_code: string | null;
  batch_name?: string | null;
  plan_code: string | null;
  plan_name?: string | null;
  features: string[];
  effective_features: string[];
  registration_opens_at: string;
  registration_closes_at: string;
  registration_status: 'always_open' | 'upcoming' | 'open' | 'closed';
  starts_at: string;
  ends_at: string;
  max_seats: number | null;
  allow_free_self_enroll: boolean;
  auto_grant_on_plan: boolean;
  is_active: boolean;
  active_members: number;
  total_members?: number;
}

export interface CohortMemberItem {
  id: string;
  cohort_code: string;
  user_id: string;
  status: 'active' | 'revoked' | 'completed';
  source: 'self_registered' | 'staff_assigned' | 'plan_checkout';
  benefit_starts_at: string;
  benefit_ends_at: string;
  custom_features: string[] | null;
  notes: string | null;
  created_at: string;
}

export const BENEFIT_FEATURE_OPTIONS = [
  { id: 'ai_tutor', label: 'AI Tutor (200/day)' },
  { id: 'unlimited_mocks', label: 'Unlimited Mocks' },
  { id: 'omr_packs', label: 'Printable OMR Packs' },
  { id: 'live_exams', label: 'Live Ranked Exams' },
  { id: 'mentor_access', label: 'Mentor Inbox Support' },
] as const;

export const STAFF_TAB_DEFINITIONS: Array<{
  id: StaffWorkspaceTab;
  label: string;
  subtitle: string;
}> = [
  { id: 'classes', label: 'Classes & Assignments', subtitle: 'Batches, join codes & topic assignments' },
  { id: 'setter', label: 'Question Setter Studio', subtitle: 'Author bilingual MCQs & bank items' },
  { id: 'curriculum', label: 'Subjects, Chapters & Topics', subtitle: 'See the full list and add to it' },
  { id: 'blueprints', label: 'University Blueprints', subtitle: 'Upcoming dates, semesters, requirements & types' },
  { id: 'questionSets', label: 'Model Tests & Papers', subtitle: 'Past papers, printed model tests & passages' },
  { id: 'exams', label: 'Exam Scheduler & Topics', subtitle: 'Model, paper, subject, chapter & topic tests' },
  { id: 'cohorts', label: 'Batches, Plans & Cohorts', subtitle: 'Registration windows & user benefit grants' },
  { id: 'stats', label: 'Platform Stats', subtitle: 'Learner reach, bank coverage & demand' },
];

const OFFICIAL_EDU_URL = /^https:\/\/([A-Za-z0-9-]+\.)+(edu|edu\.bd|ac\.bd)(:[0-9]+)?(\/|$)/i;

export function validateUniversityCycleSourceUrl(url: string): boolean {
  return OFFICIAL_EDU_URL.test(url.trim());
}

export function resolveStaffTabs(input: {
  isApprovedTeacher: boolean;
  staffAccess: Pick<StaffAccessProfile, 'isStaff' | 'isActive' | 'role' | 'permissions' | 'access'> | null;
  legacySetterRole?: string | null;
}): StaffWorkspaceTab[] {
  const { isApprovedTeacher, staffAccess, legacySetterRole } = input;
  const activeStaff = Boolean(staffAccess?.isStaff && staffAccess.isActive !== false);
  if ((activeStaff && staffAccess?.role === 'super_admin') || legacySetterRole === 'super_admin') {
    return ['classes', 'setter', 'curriculum', 'blueprints', 'questionSets', 'exams', 'cohorts', 'stats'];
  }
  if (activeStaff && staffAccess?.access != null) {
    const allowed = new Set(Array.isArray(staffAccess.access.staff) ? staffAccess.access.staff : []);
    return STAFF_TAB_DEFINITIONS.map((t) => t.id).filter((id) => allowed.has(id));
  }
  const perms = new Set<StaffModulePermission>(activeStaff ? staffAccess?.permissions ?? [] : []);
  const tabs: StaffWorkspaceTab[] = [];

  if (isApprovedTeacher || perms.has('classrooms')) {
    tabs.push('classes');
  }
  if (perms.has('questions') || (!activeStaff && Boolean(legacySetterRole))) {
    tabs.push('setter', 'curriculum');
  }
  if (perms.has('blueprints')) {
    tabs.push('blueprints');
  }
  if (perms.has('questions') || perms.has('exams') || (!activeStaff && Boolean(legacySetterRole))) {
    tabs.push('questionSets');
  }
  if (perms.has('exams')) {
    tabs.push('exams');
  }
  if (perms.has('billing')) {
    tabs.push('cohorts');
  }
  if (perms.has('stats')) {
    tabs.push('stats');
  }

  return tabs;
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/+$/, '');

async function portalReq<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (init?.body) {
    headers['Content-Type'] = 'application/json';
  }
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

export const StaffPortalApi = {
  getMyStaffAccess: async (token: string): Promise<StaffAccessProfile | null> => {
    try {
      return await portalReq<StaffAccessProfile>(token, '/api/v2/staff/me');
    } catch {
      return null;
    }
  },

  listCatalogInstitutions: (token: string) =>
    portalReq<{ institutions: CatalogInstitutionItem[] }>(token, '/api/v2/management/catalog/institutions'),

  upsertCatalogInstitution: (
    token: string,
    code: string,
    payload: {
      name: string;
      kind: CatalogInstitutionItem['kind'];
      website?: string;
      admissionUrl?: string;
      campus?: string;
      isActive?: boolean;
    },
  ) =>
    portalReq<{ code: string }>(token, `/api/v2/management/catalog/institutions/${encodeURIComponent(code.toUpperCase())}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  upsertCatalogUnit: (
    token: string,
    institutionCode: string,
    unitCode: string,
    payload: {
      name: string;
      examFormat?: Record<string, unknown>;
      examDate?: string;
      examDateSource?: string;
      isActive?: boolean;
    },
  ) =>
    portalReq<{ unitCode: string }>(
      token,
      `/api/v2/management/catalog/institutions/${encodeURIComponent(institutionCode.toUpperCase())}/units/${encodeURIComponent(unitCode)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  upsertCatalogCycle: (
    token: string,
    institutionCode: string,
    payload: {
      label: string;
      semester?: string;
      applicationsOpen?: string;
      applicationsClose?: string;
      examDate?: string;
      applicationFeePaisa?: number;
      sourceUrl: string;
      requirements: Record<string, unknown>;
      questionTypes: QuestionTypeSpec[];
    },
  ) =>
    portalReq<{ id: string }>(
      token,
      `/api/v2/management/catalog/institutions/${encodeURIComponent(institutionCode.toUpperCase())}/cycles`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  deleteCatalogCycle: (token: string, institutionCode: string, label: string) =>
    portalReq<{ deleted: boolean }>(
      token,
      `/api/v2/management/catalog/institutions/${encodeURIComponent(institutionCode.toUpperCase())}/cycles/${encodeURIComponent(label)}`,
      { method: 'DELETE' },
    ),

  listBlueprints: (token: string) =>
    portalReq<{ items: BlueprintItem[] }>(token, '/api/v2/management/blueprints'),

  listAdmissionTests: (token: string) => portalReq<{ exams: AdmissionTest[] }>(token, '/api/v2/management/admission-exams'),
  saveAdmissionTest: (token: string, code: string, payload: ReturnType<typeof payloadOfTest>) =>
    portalReq<AdmissionTest>(token, `/api/v2/management/admission-exams/${encodeURIComponent(code)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAdmissionTest: (token: string, code: string) =>
    portalReq<{ deleted: boolean }>(token, `/api/v2/management/admission-exams/${encodeURIComponent(code)}`, { method: 'DELETE' }),

  getCurriculumTree: async (): Promise<CurriculumTree> => {
    const res = await fetch(`${API_BASE}/api/v2/curriculum/tree`);
    if (!res.ok) throw new Error('The topic names could not be loaded.');
    return res.json() as Promise<CurriculumTree>;
  },
  getMilestoneMap: (token: string, code: string) => portalReq<MilestoneMapItem>(token, `/api/v2/management/milestone-maps/${encodeURIComponent(code)}`),
  saveMilestoneMap: (token: string, code: string, payload: { version: number; milestones: Milestone[] }) =>
    portalReq<{ version: number }>(token, `/api/v2/management/milestone-maps/${encodeURIComponent(code)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  approveMilestoneMap: (token: string, code: string, version: number) =>
    portalReq<{ approvedVersion: number }>(token, `/api/v2/management/milestone-maps/${encodeURIComponent(code)}/approve`, { method: 'POST', body: JSON.stringify({ version }) }),

  upsertBlueprint: (
    token: string,
    code: string,
    payload: {
      name: string;
      institutionCode?: string;
      unitCode?: string;
      description?: string;
      semester?: string;
      requirements: Record<string, unknown>;
      questionTypes: QuestionTypeSpec[];
      sections: BlueprintSectionItem[];
      isActive?: boolean;
    },
  ) =>
    portalReq<{ code: string; semester: string | null }>(token, `/api/v2/management/blueprints/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  /** The whole curriculum, straight from the database: also what somebody added a second ago. */
  getCurriculum: (token: string) => portalReq<{ subjects: CurriculumSubject[] }>(token, '/api/v2/management/curriculum'),
  addToCurriculum: (token: string, kind: 'subjects' | 'chapters' | 'topics', payload: CurriculumEntry & { subjectId?: number; chapterId?: number }) =>
    portalReq<{ id: number; name: string }>(token, `/api/v2/management/curriculum/${kind}`, { method: 'POST', body: JSON.stringify(payload) }),
  renameInCurriculum: (token: string, kind: 'subjects' | 'chapters' | 'topics', id: number, payload: CurriculumEntry) =>
    portalReq<{ id: number; name: string }>(token, `/api/v2/management/curriculum/${kind}/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  checkExam: (token: string, payload: { slug: string; categorySlug: string; institutionCode?: string; opensAt: string; closesAt: string; parts?: ExamPartInput[]; level?: Level }) =>
    portalReq<ExamCheck>(token, '/api/v2/management/exams/check', { method: 'POST', body: JSON.stringify(payload) }),

  listExamCategories: (token: string) =>
    portalReq<{ categories: ExamCategoryItem[] }>(token, '/api/v2/management/exam-categories'),

  listManagementExams: (token: string, limit = 40) =>
    portalReq<{ exams: ManagementExamItem[] }>(token, `/api/v2/management/exams?limit=${limit}`),

  createManagementExam: (
    token: string,
    payload: {
      slug: string;
      title: string;
      categorySlug: string;
      institutionCode?: string;
      unitCode?: string;
      blueprintCode?: string;
      parts?: ExamPartInput[];
      level?: Level;
      opensAt: string;
      closesAt: string;
      durationSec: number;
      marksPerCorrect?: number;
      negativeMark?: number;
      shuffleOptions?: boolean;
      isPublic?: boolean;
    },
  ) =>
    portalReq<{ id: string }>(token, '/api/v2/management/exams', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  publishManagementExam: (token: string, id: string) =>
    portalReq<{ published: boolean; items: number }>(token, `/api/v2/management/exams/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      body: '{}',
    }),

  getManagementStats: (token: string) => portalReq<PlatformStatsSummary>(token, '/api/v2/management/stats'),

  getContentStats: (token: string) => portalReq<ContentStatsSummary>(token, '/api/v2/management/content-stats'),

  getTopicCoverage: (token: string) => portalReq<TopicCoverageResponse>(token, '/api/v2/management/coverage'),

  getTargetsSummary: (token: string) =>
    portalReq<{ items?: TargetSummaryItem[]; summary?: TargetSummaryItem[] }>(token, '/api/v2/management/targets/summary'),

  listBatches: (token: string) =>
    portalReq<{ batches: BatchItem[] }>(token, '/api/v2/management/billing/batches'),

  upsertBatch: (
    token: string,
    code: string,
    payload: { name: string; targetYear?: number | null; kind: BatchItem['kind']; description?: string | null; isActive?: boolean },
  ) =>
    portalReq<{ code: string }>(token, `/api/v2/management/billing/batches/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteBatch: (token: string, code: string) =>
    portalReq<{ code: string; deleted: boolean; deactivated: boolean }>(
      token,
      `/api/v2/management/billing/batches/${encodeURIComponent(code)}`,
      { method: 'DELETE' },
    ),

  listPlans: (token: string) =>
    portalReq<{ plans: PlanItem[] }>(token, '/api/v2/management/billing/plans'),

  upsertPlan: (
    token: string,
    code: string,
    payload: {
      name: string;
      description?: string | null;
      batchCode?: string | null;
      pricePaisa: number;
      periodDays: number;
      features: string[];
      registrationOpensAt?: string | null;
      registrationClosesAt?: string | null;
      benefitNotes?: string | null;
      isActive?: boolean;
    },
  ) =>
    portalReq<{ code: string }>(token, `/api/v2/management/billing/plans/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listCohorts: (token: string) =>
    portalReq<{ cohorts: CohortItem[] }>(token, '/api/v2/management/billing/cohorts'),

  upsertCohort: (
    token: string,
    code: string,
    payload: {
      name: string;
      description?: string | null;
      batchCode?: string | null;
      planCode?: string | null;
      features: string[];
      registrationOpensAt: string;
      registrationClosesAt: string;
      startsAt: string;
      endsAt: string;
      maxSeats?: number | null;
      allowFreeSelfEnroll?: boolean;
      autoGrantOnPlan?: boolean;
      isActive?: boolean;
    },
  ) =>
    portalReq<{ code: string }>(token, `/api/v2/management/billing/cohorts/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listCohortMembers: (token: string, cohortCode: string) =>
    portalReq<{ members: CohortMemberItem[] }>(token, `/api/v2/management/billing/cohorts/${encodeURIComponent(cohortCode)}/members`),

  resolveLearners: (
    token: string,
    payload: { emails?: string[]; userIds?: string[]; hscBatch?: number; institutionCode?: string; limit?: number },
  ) =>
    portalReq<{ userIds: string[]; matches: Array<{ userId: string; displayName: string | null; hscBatch: number | null; email?: string }>; unmatchedEmails: string[] }>(
      token,
      '/api/v2/management/learners/resolve',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  assignCohortMembers: (
    token: string,
    cohortCode: string,
    payload: {
      userIds: string[];
      benefitStartsAt?: string;
      benefitEndsAt?: string;
      customFeatures?: string[] | null;
      notes?: string;
    },
  ) =>
    portalReq<{ assigned: number; cohortCode: string }>(
      token,
      `/api/v2/management/billing/cohorts/${encodeURIComponent(cohortCode)}/members`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  revokeCohortMember: (token: string, cohortCode: string, userId: string) =>
    portalReq<{ revoked: boolean }>(
      token,
      `/api/v2/management/billing/cohorts/${encodeURIComponent(cohortCode)}/members/${encodeURIComponent(userId)}/revoke`,
      { method: 'POST', body: '{}' },
    ),

  listExamSchedules: (token: string) =>
    portalReq<{ schedules: any[] }>(token, '/api/v2/management/exam-schedules'),

  createExamSchedule: (
    token: string,
    payload: {
      categorySlug: string;
      institutionCode?: string | null;
      titleTemplate: string;
      cadence: 'daily' | 'weekly';
      daysOfWeek?: number[] | null;
      windowStart: string;
      windowEnd: string;
      durationMin: number;
      blueprintCode: string;
      generateDaysAhead?: number;
      isActive?: boolean;
    },
  ) =>
    portalReq<{ id: string }>(token, '/api/v2/management/exam-schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  pauseExamSchedule: (token: string, id: string, paused: boolean) =>
    portalReq<{ id: string; isActive: boolean }>(
      token,
      `/api/v2/management/exam-schedules/${encodeURIComponent(id)}/pause`,
      { method: 'POST', body: JSON.stringify({ paused }) },
    ),

  generateFromSchedule: (token: string, id: string) =>
    portalReq<{ created: any[]; skipped: any[] }>(
      token,
      `/api/v2/management/exam-schedules/${encodeURIComponent(id)}/generate`,
      { method: 'POST', body: '{}' },
    ),

  getExamCalendar: (token: string) =>
    portalReq<{ from: string; to: string; exams: any[] }>(token, '/api/v2/management/exam-calendar'),

  listQuestionSets: (token: string, params?: { institution?: string; sourceKind?: QuestionSourceKind; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.institution) qs.set('institution', params.institution);
    if (params?.sourceKind) qs.set('sourceKind', params.sourceKind);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return portalReq<{ items: QuestionSetSummary[] }>(token, `/api/v2/management/question-sets${suffix}`);
  },

  saveQuestionSet: (token: string, code: string, payload: QuestionSetInput) =>
    portalReq<{ code: string; questionCount: number }>(
      token,
      `/api/v2/management/question-sets/${encodeURIComponent(code)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),

  createExamFromSet: (
    token: string,
    code: string,
    payload: { slug: string; categorySlug: string; durationSec: number; title?: string },
  ) =>
    portalReq<{ id: string; itemCount: number }>(
      token,
      `/api/v2/management/question-sets/${encodeURIComponent(code)}/exams`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  listPassages: (token: string, subjectCode?: string) => {
    const suffix = subjectCode ? `?subjectCode=${encodeURIComponent(subjectCode)}` : '';
    return portalReq<{ items: PassageItem[] }>(token, `/api/v2/management/passages${suffix}`);
  },

  createPassage: (
    token: string,
    payload: { kind: PassageKind; title?: string; instructions?: string; body: string; wordBox?: string[]; subjectCode?: string },
  ) =>
    portalReq<{ id: string }>(token, '/api/v2/management/passages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
