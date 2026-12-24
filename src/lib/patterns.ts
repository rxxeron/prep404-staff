// A blueprint in the words staff use: which subjects, how many questions, how many marks, how much time. The form works on a draft
// made of plain text fields; nothing the server knows about a paper is lost when only one field changes.
import type { BlueprintItem, QuestionTypeSpec } from './staff-portal-api';

/** `saved`: the section's marks as the server has them, with the numbers they belong to. The boxes show rounded numbers.
 *  `shared`: the server has none for this section, only the whole paper's; this is its share, for the screen. */
export interface PatternRow { subjectCode: string; count: string; marksEach: string; saved?: { count: string; marksEach: string; marks: number; shared?: true } }
/** `was`: the name the server has, such as written_essay; it stays unless someone types another one. */
export interface PartRow { type: string; was?: string; count: string; marks: string; notes?: string }
export interface PatternDraft {
  code: string; name: string; unitCode: string; description: string; semester: string; isActive: boolean;
  /** `calculator` is null while the university has not said. */
  minutes: string; negative: string; calculator: boolean | null;
  rows: PatternRow[]; parts: PartRow[];
  /** What this form does not show, kept as it was. */
  otherRules: Record<string, unknown>; mcqNotes?: string;
}

/** 'written_essay' as staff would write it. */
export const partName = (type: string) => { const t = type.replace(/_/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

const isMcq = (q: QuestionTypeSpec) => /^mcq$/i.test(q.type.trim());
const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const cents = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const text = (v: number | null | undefined) => (v == null ? '' : String(cents(v)));
/** Takes out what adding decimals leaves behind (0.1 + 0.2), and nothing that was saved. */
const sum = (v: number) => Math.round(v * 1e6) / 1e6;
/** As it was saved, for a box that is sent back. */
const exact = (v: number | null | undefined) => (v == null ? '' : String(v));

/** Marks of the whole paper stand for the sections that have none of their own: what the others leave, shared by question. */
function evenMarks(b: Pick<BlueprintItem, 'question_types' | 'sections'>): number | null {
  const mcq = (b.question_types ?? []).find(isMcq);
  const questions = b.sections.reduce((n, s) => n + s.count, 0);
  if (!mcq?.marks || mcq.count !== questions) return null;
  const open = b.sections.filter((s) => s.marks == null).reduce((n, s) => n + s.count, 0);
  const left = mcq.marks - b.sections.reduce((n, s) => n + Number(s.marks ?? 0), 0);
  return open && left > 0 ? left / open : null;
}

export interface PatternFacts { rows: { subjectCode: string; count: number; marksEach: number | null; marks: number | null }[]; questions: number; marks: number | null; parts: QuestionTypeSpec[]; rules: string[] }

/** Everything the page shows about one saved pattern. `marks` is null as long as one section has none. */
export function factsOf(b: BlueprintItem): PatternFacts {
  const even = evenMarks(b);
  const rows = b.sections.map((s) => {
    const marks = s.marks != null ? Number(s.marks) : even == null ? null : even * s.count;
    return { subjectCode: s.subjectCode, count: s.count, marks, marksEach: marks == null ? null : marks / s.count };
  });
  const parts = (b.question_types ?? []).filter((q) => !isMcq(q));
  const r = (b.requirements ?? {}) as Record<string, unknown>;
  const minutes = Number(r.durationMinutes) || null; const negative = r.negativeMark == null ? null : Math.abs(Number(r.negativeMark));
  return {
    rows, parts,
    questions: rows.reduce((n, x) => n + x.count, 0) + parts.reduce((n, p) => n + p.count, 0),
    marks: rows.some((x) => x.marks == null) || parts.some((p) => p.marks == null) ? null : rows.reduce((n, x) => n + x.marks!, 0) + parts.reduce((n, p) => n + (p.marks ?? 0), 0),
    rules: [
      minutes ? `${minutes} minutes` : 'Time not set',
      negative == null ? 'Negative marks not stated' : negative > 0 ? `${text(negative)} marks off for a wrong answer` : 'No negative marks',
      r.calculatorAllowed === true ? 'Calculator allowed' : r.calculatorAllowed === false ? 'No calculator' : '',
    ].filter(Boolean),
  };
}
export const showMarks = (v: number | null) => (v == null ? '–' : text(v));

export function draftOf(b: BlueprintItem): PatternDraft {
  const { durationMinutes, negativeMark, calculatorAllowed, ...otherRules } = (b.requirements ?? {}) as Record<string, any>;
  const f = factsOf(b); const mcq = (b.question_types ?? []).find(isMcq);
  return {
    code: b.code, name: b.name, unitCode: b.unit_code ?? '', description: b.description ?? '', semester: b.semester ?? '', isActive: b.is_active,
    minutes: exact(Number(durationMinutes) || null), negative: negativeMark == null ? '' : exact(Math.abs(Number(negativeMark))), calculator: typeof calculatorAllowed === 'boolean' ? calculatorAllowed : null,
    rows: f.rows.map((x, i) => { const shown = { count: String(x.count), marksEach: text(x.marksEach) }; return { subjectCode: x.subjectCode, ...shown, ...(x.marks == null ? {} : { saved: { ...shown, marks: x.marks, ...(b.sections[i].marks == null ? { shared: true as const } : {}) } }) }; }),
    parts: f.parts.map((p) => ({ type: partName(p.type), was: p.type, count: exact(p.count), marks: exact(p.marks), ...(p.notes ? { notes: p.notes } : {}) })),
    otherRules, ...(mcq?.notes ? { mcqNotes: mcq.notes } : {}),
  };
}
export const emptyDraft = (unitCode: string): PatternDraft => ({ code: '', name: '', unitCode, description: '', semester: '', isActive: true, minutes: '', negative: '', calculator: null,
  rows: [{ subjectCode: '', count: '', marksEach: '' }], parts: [], otherRules: {} });

/** Nobody changed the numbers of this row since it was loaded. 3.330 is still 3.33. */
const untouched = (r: PatternRow) => !!r.saved && num(r.count) != null && num(r.marksEach) != null && num(r.count) === num(r.saved.count) && num(r.marksEach) === num(r.saved.marksEach);
/** The marks of one row, the same number on screen, in the totals and in what is saved. */
export function rowMarks(r: PatternRow): number | null {
  const n = num(r.count), each = num(r.marksEach);
  if (untouched(r)) return r.saved!.marks;
  return n == null || each == null ? null : cents(each * n);
}
/** The totals under the table while someone types: `mcq` without the written parts, the rest for the whole paper. */
export function totalsOf(d: PatternDraft): { questions: number; marks: number | null; mcq: { questions: number; marks: number | null } } {
  const rows = d.rows.filter((r) => r.subjectCode || r.count); const marks = rows.map(rowMarks);
  const mcq = { questions: rows.reduce((n, r) => n + (num(r.count) ?? 0), 0), marks: !rows.length || marks.includes(null) ? null : sum(marks.reduce<number>((n, m) => n + m!, 0)) };
  const parts = d.parts.map((p) => num(p.marks));
  return { mcq, questions: mcq.questions + d.parts.reduce((n, p) => n + (num(p.count) ?? 0), 0), marks: mcq.marks == null || parts.includes(null) ? null : sum(parts.reduce<number>((n, m) => n + m!, mcq.marks)) };
}
/** What is wrong with the numbers of a part, or null. A part may leave its marks open. */
export function partProblem(p: { type: string; count: string; marks: string }): string | null {
  const n = num(p.count), m = num(p.marks);
  if (n == null || !Number.isInteger(n) || n < 1) return `${p.type.trim()}: the number of questions must be 1 or more.`;
  if (p.marks.trim() && (m == null || m < 0)) return `${p.type.trim()}: the marks must be a number, or empty if they are not known.`;
  return null;
}

/** The first thing to put right, in words, or null. */
export function problemOf(d: PatternDraft, taken: string[] = []): string | null {
  if (d.name.trim().length < 2) return 'Give the pattern a name.';
  if (!/^[a-z0-9][a-z0-9_-]{1,62}$/.test(d.code.trim())) return 'The code needs 2 or more small letters, digits or dashes, like nsu-seps.';
  if (taken.includes(d.code.trim())) return `The code ${d.code.trim()} is already used by another pattern.`;
  if (!d.rows.length) return 'Add at least one subject.';
  for (const r of d.rows) {
    if (!r.subjectCode) return 'Choose a subject for every row, or remove the row.';
    const n = num(r.count);
    if (n == null || !Number.isInteger(n) || n < 1 || n > 100) return 'Each subject needs between 1 and 100 questions.';
    const m = num(r.marksEach);
    if (r.marksEach.trim() && (m == null || m <= 0)) return 'Marks for each question must be more than 0.';
  }
  if (new Set(d.rows.map((r) => r.subjectCode)).size !== d.rows.length) return 'A subject can be in the pattern once. Put its questions in one row.';
  if (totalsOf(d).mcq.questions > 300) return 'A paper has at most 300 questions.';
  if (d.parts.some((p) => !p.type.trim())) return 'Name every written part, or remove it.';
  for (const p of d.parts) { const wrong = partProblem(p); if (wrong) return wrong; }
  const min = num(d.minutes);
  if (d.minutes.trim() && (min == null || min < 1 || min > 600)) return 'The time is in minutes, from 1 to 600.';
  const neg = num(d.negative);
  if (d.negative.trim() && (neg == null || neg < 0 || neg > 5)) return 'Marks off for a wrong answer are between 0 and 5.';
  return null;
}

export function payloadOf(d: PatternDraft, institutionCode: string | null) {
  const { mcq } = totalsOf(d);
  // a share of the whole paper's marks is not a number anybody saved for this section, so it is not sent as one
  const sectionMarks = (r: PatternRow) => (r.saved?.shared && untouched(r) ? null : rowMarks(r));
  return {
    name: d.name.trim(), description: d.description.trim() || undefined, semester: d.semester.trim() || undefined, isActive: d.isActive,
    // the server knows a pattern's university by its unit; one without a unit is for everybody
    ...(institutionCode && d.unitCode ? { institutionCode, unitCode: d.unitCode } : {}),
    requirements: { ...d.otherRules, ...(num(d.minutes) == null ? {} : { durationMinutes: num(d.minutes) }), ...(num(d.negative) == null ? {} : { negativeMark: num(d.negative) }), ...(d.calculator == null ? {} : { calculatorAllowed: d.calculator }) },
    questionTypes: [
      { type: 'mcq', count: mcq.questions, ...(mcq.marks == null ? {} : { marks: mcq.marks }), ...(d.mcqNotes ? { notes: d.mcqNotes } : {}) },
      ...d.parts.map((p) => ({ type: p.was && p.type.trim() === partName(p.was) ? p.was : p.type.trim(), count: num(p.count)!, ...(num(p.marks) == null ? {} : { marks: num(p.marks)! }), ...(p.notes ? { notes: p.notes } : {}) })),
    ],
    sections: d.rows.map((r) => ({ subjectCode: r.subjectCode, count: num(r.count)!, ...(sectionMarks(r) == null ? {} : { marks: sectionMarks(r)! }) })),
  };
}
