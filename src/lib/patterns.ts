// A blueprint in the words staff use: which subjects, how many questions, how many marks, how much time. The form works on a draft
// made of plain text fields; nothing the server knows about a paper is lost when only one field changes.
import type { BlueprintItem, QuestionTypeSpec } from './staff-portal-api';

export interface PatternRow { subjectCode: string; count: string; marksEach: string }
/** `was`: the name the server has, such as written_essay; it stays unless someone types another one. */
export interface PartRow { type: string; was?: string; count: string; marks: string }
export interface PatternDraft {
  code: string; name: string; unitCode: string; description: string; semester: string; isActive: boolean;
  minutes: string; negative: string; calculator: boolean;
  rows: PatternRow[]; parts: PartRow[];
  /** What this form does not show, kept as it was. */
  otherRules: Record<string, unknown>;
}

/** 'written_essay' as staff would write it. */
export const partName = (type: string) => { const t = type.replace(/_/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

const isMcq = (q: QuestionTypeSpec) => /^mcq$/i.test(q.type.trim());
const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const text = (v: number | null | undefined) => (v == null ? '' : String(Math.round(v * 100) / 100));

/** Marks of the whole paper stand for each section when no section has its own (50 questions, 100 marks: 2 each). */
function evenMarks(b: Pick<BlueprintItem, 'question_types' | 'sections'>): number | null {
  const mcq = (b.question_types ?? []).find(isMcq);
  const questions = b.sections.reduce((n, s) => n + s.count, 0);
  return mcq?.marks && mcq.count === questions ? mcq.marks / mcq.count : null;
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
    questions: rows.reduce((n, x) => n + x.count, 0),
    marks: rows.some((x) => x.marks == null) ? null : rows.reduce((n, x) => n + x.marks!, 0) + parts.reduce((n, p) => n + (p.marks ?? 0), 0),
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
  const f = factsOf(b);
  return {
    code: b.code, name: b.name, unitCode: b.unit_code ?? '', description: b.description ?? '', semester: b.semester ?? '', isActive: b.is_active,
    minutes: text(Number(durationMinutes) || null), negative: negativeMark == null ? '' : text(Math.abs(Number(negativeMark))), calculator: calculatorAllowed === true,
    rows: f.rows.map((x) => ({ subjectCode: x.subjectCode, count: String(x.count), marksEach: text(x.marksEach) })),
    parts: f.parts.map((p) => ({ type: partName(p.type), was: p.type, count: text(p.count), marks: text(p.marks) })),
    otherRules,
  };
}
export const emptyDraft = (unitCode: string): PatternDraft => ({ code: '', name: '', unitCode, description: '', semester: '', isActive: true, minutes: '', negative: '', calculator: false,
  rows: [{ subjectCode: '', count: '', marksEach: '' }], parts: [], otherRules: {} });

/** The totals under the table while someone types. */
export function totalsOf(d: PatternDraft): { questions: number; marks: number | null } {
  const rows = d.rows.filter((r) => r.subjectCode || r.count);
  return {
    questions: rows.reduce((n, r) => n + (num(r.count) ?? 0), 0),
    marks: !rows.length || rows.some((r) => num(r.marksEach) == null) ? null
      : Math.round((rows.reduce((n, r) => n + num(r.marksEach)! * (num(r.count) ?? 0), 0) + d.parts.reduce((n, p) => n + (num(p.marks) ?? 0), 0)) * 100) / 100,
  };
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
  if (totalsOf(d).questions > 300) return 'A paper has at most 300 questions.';
  if (d.parts.some((p) => !p.type.trim())) return 'Name every written part, or remove it.';
  const min = num(d.minutes);
  if (d.minutes.trim() && (min == null || min < 1 || min > 600)) return 'The time is in minutes, from 1 to 600.';
  const neg = num(d.negative);
  if (d.negative.trim() && (neg == null || neg < 0 || neg > 5)) return 'Marks off for a wrong answer are between 0 and 5.';
  return null;
}

export function payloadOf(d: PatternDraft, institutionCode: string | null) {
  const t = totalsOf(d); const partMarks = d.parts.reduce((n, p) => n + (num(p.marks) ?? 0), 0);
  return {
    name: d.name.trim(), description: d.description.trim() || undefined, semester: d.semester.trim() || undefined, isActive: d.isActive,
    // the server knows a pattern's university by its unit; one without a unit is for everybody
    ...(institutionCode && d.unitCode ? { institutionCode, unitCode: d.unitCode } : {}),
    requirements: { ...d.otherRules, ...(num(d.minutes) == null ? {} : { durationMinutes: num(d.minutes) }), ...(num(d.negative) == null ? {} : { negativeMark: num(d.negative) }), calculatorAllowed: d.calculator },
    questionTypes: [
      { type: 'mcq', count: t.questions, ...(t.marks == null ? {} : { marks: Math.round((t.marks - partMarks) * 100) / 100 }) },
      ...d.parts.map((p) => ({ type: p.was && p.type.trim() === partName(p.was) ? p.was : p.type.trim(), count: num(p.count) ?? 0, ...(num(p.marks) == null ? {} : { marks: num(p.marks)! }) })),
    ],
    sections: d.rows.map((r) => ({ subjectCode: r.subjectCode, count: num(r.count)!, ...(num(r.marksEach) == null ? {} : { marks: Math.round(num(r.marksEach)! * num(r.count)! * 100) / 100 }) })),
  };
}
