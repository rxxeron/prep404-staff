// Works out a paper while staff put an exam together: which topics each part covers, how the questions are shared, and what to suggest.
export interface CurriculumTopic { id: number; code: string; name: string; nameBn: string | null; questions: number; drawable: number; inReview: number }
export interface CurriculumChapter { id: number; code: string; name: string; nameBn: string | null; paper: number | null; chapterNumber: number | null; topics: CurriculumTopic[] }
export interface CurriculumSubject { id: number; code: string; name: string; chapters: CurriculumChapter[] }

export type ExamKind = 'model' | 'paper' | 'subject' | 'chapter' | 'topic';
export type Level = 'mixed' | 'easy' | 'medium' | 'hard';
export const EXAM_KINDS: { id: ExamKind; label: string; hint: string; questions: number }[] = [
  { id: 'model', label: 'Model test', hint: 'A full test over several subjects, or a university’s pattern', questions: 100 },
  { id: 'paper', label: 'Paper-wise', hint: 'One HSC paper, every chapter', questions: 50 },
  { id: 'subject', label: 'Subject-wise', hint: 'One whole subject', questions: 50 },
  { id: 'chapter', label: 'Chapter-wise', hint: 'One or more chapters', questions: 25 },
  { id: 'topic', label: 'Topic-wise', hint: 'Exact topics', questions: 15 },
];
export const MAX_QUESTIONS = 300;
export const MOST_TOPICS = 400, MOST_PARTS = 60; // the server's limits

export interface Scope { subjectIds: number[]; paper: number | null; chapterIds: number[]; topicIds: number[] }
export const emptyScope: Scope = { subjectIds: [], paper: null, chapterIds: [], topicIds: [] };
export interface PlanPart { key: string; title: string; topicIds: number[]; available: number }

export const paperName = (paper: number | null) => (paper === 1 ? '1st Paper' : paper === 2 ? '2nd Paper' : 'No paper');
export const drawable = (topics: CurriculumTopic[]) => topics.reduce((n, t) => n + t.drawable, 0);
/** Many chapters are named "Ch 2: Vectors" already. */
const NUMBERED = /^ch(?:apter)?\.?\s*\d+\s*[:.-]?\s*/i;
export const chapterLabel = (c: Pick<CurriculumChapter, 'name' | 'chapterNumber'>) => (c.chapterNumber && !NUMBERED.test(c.name) ? `${c.chapterNumber}. ${c.name}` : c.name);
const part = (key: string, title: string, topics: CurriculumTopic[]): PlanPart =>
  ({ key, title: title.slice(0, 120), topicIds: topics.filter((t) => t.drawable > 0).map((t) => t.id), available: drawable(topics) });

/** The parts of the paper: subjects of a model test, chapters of a paper or subject, or the chosen chapters or topics. Empty ones are left out. */
export function partsOf(kind: ExamKind, scope: Scope, all: CurriculumSubject[]): PlanPart[] {
  const chosen = all.filter((s) => scope.subjectIds.includes(s.id)); const chapters = all.flatMap((s) => s.chapters);
  const byChapter = (list: CurriculumChapter[]) => list.map((c) => part(`c${c.id}`, c.name, c.topics));
  const parts = kind === 'model' ? chosen.map((s) => part(`s${s.id}`, s.name, s.chapters.flatMap((c) => c.topics)))
    : kind === 'paper' ? (scope.paper === null ? [] : byChapter(chosen.flatMap((s) => s.chapters).filter((c) => c.paper === scope.paper)))
    : kind === 'subject' ? byChapter(chosen.flatMap((s) => s.chapters))
    : kind === 'chapter' ? byChapter(chapters.filter((c) => scope.chapterIds.includes(c.id)))
    : chapters.flatMap((c) => c.topics).filter((t) => scope.topicIds.includes(t.id)).map((t) => part(`t${t.id}`, t.name, [t]));
  return parts.filter((p) => p.available > 0);
}

/** What the server would not take, said in words; nothing chosen is dropped in silence. */
export function overLimit(asked: { title: string; topicIds: number[] }[]): string | null {
  if (asked.length > MOST_PARTS) return `An exam has at most ${MOST_PARTS} parts; this one has ${asked.length}. Choose fewer, or set some to 0.`;
  const wide = asked.find((p) => p.topicIds.length > MOST_TOPICS);
  return wide ? `“${wide.title}” has ${wide.topicIds.length} topics; one part takes at most ${MOST_TOPICS}. Make a chapter-wise exam instead.` : null;
}

/** Shares the questions evenly. A part with too few gives its rest to the others; with fewer questions than parts, they are spread over the list. */
export function shareQuestions(parts: PlanPart[], total: number): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(parts.map((p) => [p.key, 0]));
  let left = Math.min(Math.max(0, Math.floor(total)), MAX_QUESTIONS, parts.reduce((n, p) => n + p.available, 0));
  if (parts.length > left) { for (let i = 0; i < left; i++) out[parts[Math.floor((i * parts.length) / left)]!.key]! = 1; return out; }
  while (left > 0) for (const p of parts) if (left > 0 && out[p.key]! < p.available) { out[p.key]!++; left--; }
  return out;
}

const names = (list: string[], most = 2) => (list.length <= most ? list.join(' & ') : `${list.slice(0, most).join(', ')} + ${list.length - most} more`);
/** A title from what was chosen, or '' while nothing is. */
export function suggestTitle(kind: ExamKind, scope: Scope, all: CurriculumSubject[]): string {
  const subjects = all.filter((s) => scope.subjectIds.includes(s.id)).map((s) => s.name);
  if (kind === 'model') return subjects.length ? `${names(subjects, 3)} Model Test` : '';
  if (kind === 'paper') return subjects.length && scope.paper !== null ? `${subjects[0]} ${paperName(scope.paper)} Test` : '';
  if (kind === 'subject') return subjects.length ? `${subjects[0]} Subject Test` : '';
  const holds = (c: CurriculumChapter) => (kind === 'chapter' ? scope.chapterIds.includes(c.id) : c.topics.some((t) => scope.topicIds.includes(t.id)));
  const from = all.filter((s) => s.chapters.some(holds)).map((s) => s.name); const chapters = all.flatMap((s) => s.chapters);
  const what = kind === 'chapter' ? chapters.filter(holds).map((c) => c.name.replace(NUMBERED, '') || c.name) : chapters.flatMap((c) => c.topics).filter((t) => scope.topicIds.includes(t.id)).map((t) => t.name);
  return what.length ? `${names(from)}: ${names(what)} ${kind === 'chapter' ? 'Chapter' : 'Topic'} Test`.slice(0, 200) : '';
}

/** The address of the exam page; the date keeps two tests of one chapter apart. */
export function slugOf(title: string, opensAt?: string): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
  const d = opensAt ? new Date(opensAt) : null; const day = d && !Number.isNaN(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
  return [base || 'exam', day].filter(Boolean).join('-');
}

/** The category whose name fits the kind of exam best. */
export function suggestCategory(kind: ExamKind, categories: { slug: string; name: string }[]): string {
  const words = kind === 'model' ? [/model/i, /mock/i] : [new RegExp(kind, 'i'), /section|subject|chapter|topic/i, /practi[cs]e/i, /model|mock/i];
  for (const w of words) { const c = categories.find((x) => w.test(`${x.slug} ${x.name}`)); if (c) return c.slug; }
  return categories[0]?.slug ?? '';
}

const plain = (s: string) => s.toLowerCase().replace(/[\s\p{P}]+/gu, '');
/** Names already there that look like the one being typed, so nobody adds a chapter twice. */
export function similarNames(typed: string, existing: string[]): string[] {
  const t = plain(typed); if (t.length < 3) return [];
  const words = typed.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 3);
  return existing.filter((n) => { const p = plain(n); return p.includes(t) || (p.length > 3 && t.includes(p)) || words.some((w) => n.toLowerCase().includes(w)); }).slice(0, 4);
}
export const sameName = (a: string, b: string) => plain(a) === plain(b) && plain(a) !== '';
