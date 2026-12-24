// The milestones of one exam while staff arrange them: every topic of the exam stands in one milestone, or in none yet.
export interface Milestone { id: string; title: { en: string; bn: string }; topicIds: number[] }
export interface MilestoneMapItem { blueprintCode: string; version: number; approvedVersion: number | null; milestones: Milestone[]; draft: boolean }
export interface CurriculumTree { tree: { name: string; chapters: { name: string; topics: { id: number; name: string }[] }[] }[] }

export const topicNames = (t: CurriculumTree) => new Map(t.tree.flatMap((s) => s.chapters.flatMap((c) => c.topics.map((x) => [x.id, { name: x.name, chapter: c.name, subject: s.name }] as const))));

/** Puts a topic into a milestone, or into none with ''. */
export const moveTopic = (list: Milestone[], topicId: number, to: string): Milestone[] =>
  list.map((m) => ({ ...m, topicIds: m.id === to ? [...m.topicIds.filter((t) => t !== topicId), topicId] : m.topicIds.filter((t) => t !== topicId) }));

export function addMilestone(list: Milestone[]): Milestone[] {
  let n = list.length + 1; while (list.some((m) => m.id === `m${n}`)) n++;
  return [...list, { id: `m${n}`, title: { en: '', bn: '' }, topicIds: [] }];
}

/** The first thing to put right, in words, or null. */
export function mapProblem(list: Milestone[]): string | null {
  if (!list.length) return 'Add at least one milestone.';
  if (list.length > 12) return 'An exam has at most 12 milestones.';
  for (const [i, m] of list.entries()) {
    if (m.title.en.trim().length < 2 || m.title.bn.trim().length < 2) return `Milestone ${i + 1} needs a name in English and in Bangla.`;
    if (!m.topicIds.length) return `“${m.title.en.trim()}” has no topic. Move one into it, or remove it.`;
    if (m.topicIds.length > 25) return `“${m.title.en.trim()}” has more than 25 topics. Split it: its check could not ask about all of them.`;
  }
  return null;
}
