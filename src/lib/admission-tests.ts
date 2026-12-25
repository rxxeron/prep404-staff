// The admission tests as the staff portal edits them: what the server sends, the form's draft, and what goes back.
export type SectionKind = 'mcq' | 'written' | 'drawing' | 'mixed';
export const KIND_NAMES: Record<SectionKind, string> = { mcq: 'Multiple choice', written: 'Written', drawing: 'Drawing', mixed: 'Not stated' };
export interface AdmissionTestSection { name: string; kind: SectionKind; subjects: string[]; choose?: number; questions?: number; marks?: number; minutes?: number; words?: number;
  /** Codes of the topics it asks; none for all. */
  topics?: string[];
  /** Questions about a text to read. */
  reading?: boolean;
  /** Questions in our own mock when the number is not published. */
  estimate?: number }
export interface AdmissionTest {
  code: string; institutionCode: string; name: string;
  /** University code and program, like AUST_cse. */
  programs: string[];
  minutes: number | null; questions: number | null; marks: number | null; timedSections: boolean; negativeMark: number | null; calculator: boolean | null;
  paperLanguage?: 'en' | 'any'; viva: string | null; note: string | null; sections: AdmissionTestSection[]; confirmed: boolean; openPoints: string[]; source: string; sourceUrl: string | null; checkedOn: string;
}

export interface SectionDraft { name: string; kind: SectionKind; subjects: string[]; choose: string; questions: string; marks: string; minutes: string; words: string; topics: string[]; reading: boolean; estimate: string }
export interface TestDraft {
  code: string; name: string; programs: string[]; minutes: string; negative: string; calculator: boolean | null; language: 'en' | 'any'; viva: string; note: string;
  sections: SectionDraft[]; openPoints: string; source: string; sourceUrl: string; checkedOn: string;
}

const text = (n: number | null | undefined) => (n == null ? '' : String(n));
const slug = (id: string) => id.slice(id.indexOf('_') + 1);
export const today = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);   // the day in Dhaka
export const emptySection = (): SectionDraft => ({ name: '', kind: 'mcq', subjects: [], choose: '', questions: '', marks: '', minutes: '', words: '', topics: [], reading: false, estimate: '' });
export const emptyTest = (): TestDraft => ({ code: '', name: '', programs: [], minutes: '', negative: '', calculator: null, language: 'en', viva: '', note: '', sections: [emptySection()], openPoints: '', source: '', sourceUrl: '', checkedOn: today() });
export const draftOfTest = (t: AdmissionTest): TestDraft => ({
  code: t.code, name: t.name, programs: t.programs.map(slug), minutes: text(t.minutes), negative: text(t.negativeMark), calculator: t.calculator, language: t.paperLanguage ?? 'en', viva: t.viva ?? '', note: t.note ?? '',
  sections: t.sections.map((s) => ({ name: s.name, kind: s.kind, subjects: [...s.subjects], choose: text(s.choose), questions: text(s.questions), marks: text(s.marks), minutes: text(s.minutes), words: text(s.words), topics: [...(s.topics ?? [])], reading: !!s.reading, estimate: text(s.estimate) })),
  openPoints: t.openPoints.join('\n'), source: t.source, sourceUrl: t.sourceUrl ?? '', checkedOn: t.checkedOn,
});

/** Empty: nobody has said it. */
const number = (v: string) => (v.trim() === '' ? undefined : Number(v));
/** Adds up one figure; null while a section does not give it. */
export const sumOf = (sections: SectionDraft[], field: 'questions' | 'marks' | 'minutes') => {
  const all = sections.map((s) => number(s[field]));
  return all.length && all.every((n) => n !== undefined && Number.isFinite(n)) ? all.reduce<number>((n, x) => n + x!, 0) : null;
};

const whole = (v: string, from: number, to: number) => { const n = number(v); return n === undefined || (Number.isInteger(n) && n >= from && n <= to); };
/** What is wrong with the form, in words; null when it can be sent. */
export function problemOfTest(d: TestDraft, taken: string[]): string | null {
  if (d.name.trim().length < 2) return 'Give the test a name.';
  if (!/^[a-z0-9][a-z0-9_-]{1,62}$/.test(d.code.trim())) return 'The code needs small letters, digits and dashes, like nsu-arch.';
  if (taken.includes(d.code.trim())) return `The code ${d.code.trim()} is already in use.`;
  if (!d.programs.length) return 'Tick the programs that sit this test.';
  if (!whole(d.minutes, 10, 400)) return 'The time of the test is a number of minutes between 10 and 400, or empty.';
  const off = number(d.negative); if (off !== undefined && !(off >= 0 && off <= 5)) return 'The marks off for a wrong answer are between 0 and 5, or empty.';
  for (const [i, s] of d.sections.entries()) {
    const where = s.name.trim() || `Section ${i + 1}`;
    if (s.name.trim().length < 2) return `Section ${i + 1} needs a name.`;
    if ((s.kind === 'mcq' || s.kind === 'mixed') && !s.subjects.length) return `${where}: tick at least one subject, or practice has nothing to show for it.`;
    if (s.subjects.length > 6) return `${where}: at most 6 subjects.`;
    if (!whole(s.questions, 1, 300)) return `${where}: questions are a whole number between 1 and 300, or empty.`;
    if (!whole(s.estimate, 1, 300)) return `${where}: our number of questions is a whole number between 1 and 300, or empty.`;
    const marks = number(s.marks); if (marks !== undefined && !(marks > 0 && marks <= 1000)) return `${where}: marks are between 0 and 1000, or empty.`;
    if (!whole(s.minutes, 1, 400)) return `${where}: minutes are a whole number between 1 and 400, or empty.`;
    if (!whole(s.words, 1, 2000)) return `${where}: words are a whole number, or empty.`;
    const choose = number(s.choose); if (s.kind !== 'drawing' && choose !== undefined && !(Number.isInteger(choose) && choose >= 1 && choose < s.subjects.length)) return `${where}: a learner can only choose fewer subjects than are ticked.`;
  }
  const minutes = sumOf(d.sections, 'minutes'); const whole_ = number(d.minutes); const known = d.sections.reduce((n, s) => n + (number(s.minutes) ?? 0), 0);
  if (whole_ !== undefined && known > whole_) return `The sections take ${known} minutes, but the test ${whole_}.`;
  if (minutes !== null && whole_ !== undefined && minutes !== whole_) return `The sections take ${minutes} minutes, but the test ${whole_}.`;
  if (d.source.trim().length < 3) return 'Say where these rules come from.';
  if (d.sourceUrl.trim() && !/^https:\/\/\S+\.\S+/.test(d.sourceUrl.trim())) return 'The link has to start with https://';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.checkedOn)) return 'Say on which day the rules were checked.';
  return null;
}

export const payloadOfTest = (d: TestDraft, institutionCode: string) => ({
  institutionCode, name: d.name.trim(), programs: d.programs, minutes: number(d.minutes) ?? null, negativeMark: number(d.negative) ?? null, calculator: d.calculator, paperLanguage: d.language,
  viva: d.viva.trim() || null, note: d.note.trim() || null,
  sections: d.sections.map((s) => ({ name: s.name.trim(), kind: s.kind, subjects: s.kind === 'drawing' ? [] : s.subjects, choose: s.kind === 'drawing' ? undefined : number(s.choose), questions: number(s.questions), marks: number(s.marks), minutes: number(s.minutes), words: number(s.words),
    topics: s.topics.length ? s.topics : undefined, reading: s.reading || undefined, estimate: s.questions.trim() ? undefined : number(s.estimate) })),
  openPoints: d.openPoints.split('\n').map((x) => x.trim()).filter(Boolean), source: d.source.trim(), sourceUrl: d.sourceUrl.trim() || null, checkedOn: d.checkedOn,
});
