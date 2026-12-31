import assert from 'node:assert/strict';
import { answer, mount } from './render.mjs';
import { curriculum } from './curriculum.mjs';

const { ExamSchedulerTab } = await import('../../src/components/exam-scheduler-tab.tsx');
const blueprints = [{ code: 'bracu', name: 'BRACU', institution_code: 'BRACU', unit_code: null, is_active: true, sections: [{ subjectCode: 'english', count: 30 }, { subjectCode: 'physics', count: 20 }] }];
/** The exam screen with a pretend server; `sent` collects what would be saved. */
export async function start(over = {}) {
  const sent = [];
  const ui = await mount(ExamSchedulerTab, { token: 't' }, (url, init) => {
    const path = new URL(url).pathname; const body = init?.body ? JSON.parse(init.body) : null;
    if (path.endsWith('/exams/check')) return over.check?.(body) ?? answer({ slugFree: true, clash: null, parts: (body.parts ?? []).map((p) => ({ title: p.title, wanted: p.count, found: p.count })) });
    if (init?.method === 'POST') { sent.push([path.split('/management/')[1], body]); return answer(path.endsWith('/publish') ? { items: 5 } : { id: 'e1' }); }
    return answer({ exams: [], categories: [{ slug: 'section_exam', name: 'Section exam' }, { slug: 'model_test', name: 'Model test' }], institutions: [{ code: 'BRACU', name: 'BRAC University', units: [] }], items: blueprints, subjects: curriculum });
  });
  const field = (label) => [...ui.host.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(label)).querySelector('input, select');
  const save = async (label = 'Save as draft') => { await ui.settle(700); const b = ui.button(label); assert.equal(b.disabled, false, ui.text().slice(-400)); if (b.type === 'submit') await ui.submit(b.form); else await ui.click(b); await ui.settle(); };
  return { ui, sent, field, save };
}
