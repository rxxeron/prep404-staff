'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import { StaffApi, type SubjectItem } from '../lib/staff-api';
import {
  StaffPortalApi,
  validateUniversityCycleSourceUrl,
  type BlueprintItem,
  type BlueprintSectionItem,
  type CatalogInstitutionItem,
  type QuestionTypeSpec,
} from '../lib/staff-portal-api';

interface UniversityBlueprintsTabProps {
  token: string;
}

const INSTITUTION_KINDS: Array<{ value: CatalogInstitutionItem['kind']; label: string }> = [
  { value: 'private_university', label: 'Private University' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'public_general', label: 'Public General' },
  { value: 'medical', label: 'Medical' },
  { value: 'science_tech', label: 'Science & Tech' },
];

export const UniversityBlueprintsTab: React.FC<UniversityBlueprintsTabProps> = ({ token }) => {
  const [institutions, setInstitutions] = useState<CatalogInstitutionItem[]>([]);
  const [blueprints, setBlueprints] = useState<BlueprintItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [listState, setListState] = useState<LoadState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Register university form
  const [uniCode, setUniCode] = useState('');
  const [uniName, setUniName] = useState('');
  const [uniKind, setUniKind] = useState<CatalogInstitutionItem['kind']>('private_university');
  const [uniWebsite, setUniWebsite] = useState('');

  // Cycle form
  const [cycleLabel, setCycleLabel] = useState('Spring 2027 Intake');
  const [cycleSemester, setCycleSemester] = useState('Spring 2027');
  const [cycleExamDate, setCycleExamDate] = useState('');
  const [cycleAppsOpen, setCycleAppsOpen] = useState('');
  const [cycleAppsClose, setCycleAppsClose] = useState('');
  const [cycleFeeBdt, setCycleFeeBdt] = useState('');
  const [cycleSourceUrl, setCycleSourceUrl] = useState('');
  const [reqSscGpa, setReqSscGpa] = useState('3.5');
  const [reqHscGpa, setReqHscGpa] = useState('3.5');
  const [reqCombinedGpa, setReqCombinedGpa] = useState('7.5');
  const [reqCalculator, setReqCalculator] = useState(false);
  const [reqNotes, setReqNotes] = useState('');
  const [questionTypes, setQuestionTypes] = useState<QuestionTypeSpec[]>([
    { type: 'MCQ', count: 50, marks: 50 },
    { type: 'Short Essay / Written', count: 2, marks: 30 },
  ]);

  // Unit quick-update form
  const [unitCode, setUnitCode] = useState('CSE');
  const [unitName, setUnitName] = useState('Computer Science & Engineering');
  const [unitFormat, setUnitFormat] = useState('mcq_plus_written');
  const [unitExamDate, setUnitExamDate] = useState('');

  // Blueprint builder form
  const [bpCode, setBpCode] = useState('');
  const [bpName, setBpName] = useState('');
  const [bpSemester, setBpSemester] = useState('Spring 2027');
  const [bpDescription, setBpDescription] = useState('');
  const [bpUnitCode, setBpUnitCode] = useState('');
  const [bpSections, setBpSections] = useState<BlueprintSectionItem[]>([{ subjectCode: 'physics', count: 20 }]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [instRes, bpRes, subjRes] = await Promise.all([
        StaffPortalApi.listCatalogInstitutions(token),
        StaffPortalApi.listBlueprints(token),
        StaffApi.listSubjects(),
      ]);
      setInstitutions(instRes.institutions);
      setListState('ready');
      setBlueprints(bpRes.items);
      setSubjects(subjRes.subjects);
      if (subjRes.subjects[0]) {
        setBpSections((prev) => (prev.length ? prev : [{ subjectCode: subjRes.subjects[0].code, count: 20 }]));
      }
      setSelectedCode((prev) => {
        if (prev && instRes.institutions.some((i) => i.code === prev)) return prev;
        return instRes.institutions[0]?.code ?? '';
      });
    } catch (err) {
      setListState(afterFailure);
      setError(err instanceof Error ? err.message : 'Unable to load university blueprints.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeInst = institutions.find((i) => i.code === selectedCode) ?? null;
  const filteredInsts = institutions.filter((i) => {
    const q = search.trim().toLowerCase();
    return !q || i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (!activeInst) return;
    if (activeInst.website && !cycleSourceUrl) {
      setCycleSourceUrl(activeInst.website);
    }
    if (!bpCode && activeInst.code) {
      setBpCode(`${activeInst.code.toLowerCase()}-spring-27`);
      setBpName(`${activeInst.code} Spring 2027 Admission Blueprint`);
    }
  }, [activeInst, cycleSourceUrl, bpCode]);

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = uniCode.trim().toUpperCase();
      await StaffPortalApi.upsertCatalogInstitution(token, code, {
        name: uniName.trim(),
        kind: uniKind,
        website: uniWebsite.trim() || undefined,
      });
      setUniCode('');
      setUniName('');
      setUniWebsite('');
      setNotice(`Saved university ${code}.`);
      await loadData();
      setSelectedCode(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save university.');
    } finally {
      setBusy(false);
    }
  };

  const buildRequirementsPayload = () => ({
    ...(reqSscGpa ? { minSscGpa: Number(reqSscGpa) } : {}),
    ...(reqHscGpa ? { minHscGpa: Number(reqHscGpa) } : {}),
    ...(reqCombinedGpa ? { minCombinedGpa: Number(reqCombinedGpa) } : {}),
    calculatorAllowed: reqCalculator,
    ...(reqNotes.trim() ? { notes: reqNotes.trim() } : {}),
  });

  const handleSaveCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInst) return;
    if (!validateUniversityCycleSourceUrl(cycleSourceUrl)) {
      setError('Source URL must be an official university HTTPS link ending in .edu, .edu.bd, or .ac.bd.');
      return;
    }
    const cleanTypes = questionTypes.filter((q) => q.type.trim() && q.count > 0);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await StaffPortalApi.upsertCatalogCycle(token, activeInst.code, {
        label: cycleLabel.trim(),
        semester: cycleSemester.trim() || undefined,
        applicationsOpen: cycleAppsOpen || undefined,
        applicationsClose: cycleAppsClose || undefined,
        examDate: cycleExamDate || undefined,
        applicationFeePaisa: cycleFeeBdt ? Math.round(Number(cycleFeeBdt) * 100) : undefined,
        sourceUrl: cycleSourceUrl.trim(),
        requirements: buildRequirementsPayload(),
        questionTypes: cleanTypes,
      });
      setNotice(`Saved upcoming exam schedule "${cycleLabel.trim()}" for ${activeInst.code}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save university cycle.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCycle = async (label: string) => {
    if (!activeInst) return;
    setBusy(true);
    setError(null);
    try {
      await StaffPortalApi.deleteCatalogCycle(token, activeInst.code, label);
      setNotice(`Removed cycle "${label}".`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete cycle.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInst) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await StaffPortalApi.upsertCatalogUnit(token, activeInst.code, unitCode.trim(), {
        name: unitName.trim(),
        examFormat: unitFormat,
        examDate: unitExamDate || undefined,
        examDateSource: validateUniversityCycleSourceUrl(cycleSourceUrl) ? cycleSourceUrl.trim() : undefined,
      });
      setNotice(`Saved unit ${unitCode.trim()} for ${activeInst.code}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save admission unit.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSections = bpSections.filter((s) => s.subjectCode.trim() && s.count > 0);
    if (!cleanSections.length) {
      setError('Add at least one subject section to the blueprint.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await StaffPortalApi.upsertBlueprint(token, bpCode.trim().toLowerCase(), {
        name: bpName.trim(),
        institutionCode: activeInst?.code || undefined,
        unitCode: bpUnitCode.trim() || undefined,
        semester: bpSemester.trim() || undefined,
        description: bpDescription.trim() || undefined,
        requirements: buildRequirementsPayload(),
        questionTypes: questionTypes.filter((q) => q.type.trim() && q.count > 0),
        sections: cleanSections,
        isActive: true,
      });
      setNotice(`Saved blueprint ${bpCode.trim().toLowerCase()}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save blueprint.');
    } finally {
      setBusy(false);
    }
  };

  const instBlueprints = blueprints.filter((b) => !activeInst || b.institution_code === activeInst.code || !b.institution_code);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#1A1715]">University exams &amp; blueprints</h1>
          <p className="text-xs text-[#5C5650]">
            Configure upcoming admission dates, semester intakes, eligibility requirements, question types, and reusable exam blueprints.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="min-h-10 rounded-xl border border-[#E2DED8] bg-white px-4 text-xs font-bold text-[#1A1715] hover:bg-[#F7F5F2] disabled:opacity-50"
        >
          {loading ? 'Loading…' : 'Reload Catalog'}
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-[#99F6E4] bg-[#EFFCF9] px-4 py-2 text-xs font-semibold text-[#115E59]">
          {notice}
        </p>
      )}

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2.3fr)]">
        <div className="space-y-4">
          <section className="overflow-hidden rounded-2xl border border-[#E2DED8] bg-white">
            <div className="border-b border-[#E2DED8] p-4 space-y-2">
              <div className="font-display text-xs font-bold uppercase tracking-wider text-[#5C5650]">
                Universities ({shown(listState, filteredInsts.length)})
              </div>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code or name (NSU, BRACU, BUET)..."
                className="h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715] outline-none focus:border-[#542747]"
              />
            </div>
            <ul className="max-h-96 divide-y divide-[#E2DED8] overflow-y-auto">
              {filteredInsts.length === 0 && (
                <li className="p-6 text-center text-xs text-[#7A736B]">{emptyMessage(listState, 'universities', 'No universities match this filter.')}</li>
              )}
              {filteredInsts.map((inst) => (
                <li key={inst.code}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCode(inst.code);
                      if (inst.website) setCycleSourceUrl(inst.website);
                      setBpCode(`${inst.code.toLowerCase()}-spring-27`);
                      setBpName(`${inst.code} Spring 2027 Blueprint`);
                    }}
                    className={`w-full space-y-1 p-3.5 text-left transition ${
                      selectedCode === inst.code ? 'bg-[#FFF4ED]' : 'hover:bg-[#F7F5F2]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1A1715]">{inst.name}</span>
                      <span className="rounded-md border border-[#FDBA74] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#C2410C]">
                        {inst.code}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5C5650]">
                      {inst.cycles.length} upcoming cycle{inst.cycles.length === 1 ? '' : 's'} · {inst.units.length} unit
                      {inst.units.length === 1 ? '' : 's'}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <form onSubmit={handleSaveInstitution} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-4">
            <h2 className="font-display text-sm font-bold text-[#1A1715]">Register / Update University</h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                minLength={2}
                maxLength={12}
                value={uniCode}
                onChange={(e) => setUniCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. NSU)"
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs font-mono uppercase text-[#1A1715]"
              />
              <select
                value={uniKind}
                onChange={(e) => setUniKind(e.target.value as CatalogInstitutionItem['kind'])}
                className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
              >
                {INSTITUTION_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              minLength={3}
              value={uniName}
              onChange={(e) => setUniName(e.target.value)}
              placeholder="North South University"
              className="h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
            <input
              value={uniWebsite}
              onChange={(e) => setUniWebsite(e.target.value)}
              placeholder="https://www.northsouth.edu"
              className="h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-10 w-full rounded-xl bg-[#2E1426] px-4 text-xs font-bold text-white hover:bg-[#542747] disabled:opacity-50"
            >
              Save University
            </button>
          </form>
        </div>

        <div className="space-y-5">
          {!activeInst ? (
            <div className="rounded-2xl border border-[#E2DED8] bg-white p-10 text-center text-sm text-[#7A736B]">
              Select or register a university on the left to configure upcoming semesters, exam dates, and blueprints.
            </div>
          ) : (
            <>
              <section className="space-y-4 rounded-2xl border border-[#E2DED8] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DED8] pb-3">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-[#1A1715]">
                      {activeInst.name} ({activeInst.code})
                    </h2>
                    <p className="text-xs text-[#5C5650]">
                      Upcoming semesters, admission deadlines, eligibility requirements &amp; question types
                    </p>
                  </div>
                </div>

                {activeInst.cycles.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#5C5650]">Configured intakes</div>
                    <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2">
                      {activeInst.cycles.map((c) => (
                        <div key={c.label} className="rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3 text-xs space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-[#1A1715]">{c.label}</div>
                              {c.semester && <div className="text-[11px] font-semibold text-[#542747]">Semester: {c.semester}</div>}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCycle(c.label)}
                              className="text-[11px] font-bold text-rose-700 hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                          <div className="text-[11px] text-[#5C5650]">
                            Exam date: <strong>{c.examDate ? String(c.examDate).slice(0, 10) : 'TBD'}</strong>
                            {c.applicationsClose ? ` · Apps close ${String(c.applicationsClose).slice(0, 10)}` : ''}
                          </div>
                          {Array.isArray(c.questionTypes) && c.questionTypes.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {c.questionTypes.map((qt, i) => (
                                <span
                                  key={i}
                                  className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-[#C2410C] border border-[#FDBA74]"
                                >
                                  {qt.type}: {qt.count}
                                  {qt.marks ? ` (${qt.marks}m)` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveCycle} className="space-y-3 border-t border-[#E2DED8] pt-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#5C5650]">
                    Add / Update Upcoming Semester &amp; Blueprint Spec
                  </div>
                  <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-3">
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Intake Label *
                      <input
                        required
                        minLength={3}
                        value={cycleLabel}
                        onChange={(e) => setCycleLabel(e.target.value)}
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Semester
                      <input
                        value={cycleSemester}
                        onChange={(e) => setCycleSemester(e.target.value)}
                        placeholder="Spring 2027"
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Exam Date
                      <input
                        type="date"
                        value={cycleExamDate}
                        onChange={(e) => setCycleExamDate(e.target.value)}
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                      />
                    </label>
                  </div>

                  <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-4">
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Apps Open
                      <input
                        type="date"
                        value={cycleAppsOpen}
                        onChange={(e) => setCycleAppsOpen(e.target.value)}
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Apps Close
                      <input
                        type="date"
                        value={cycleAppsClose}
                        onChange={(e) => setCycleAppsClose(e.target.value)}
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Fee (BDT)
                      <input
                        type="number"
                        min={0}
                        value={cycleFeeBdt}
                        onChange={(e) => setCycleFeeBdt(e.target.value)}
                        placeholder="1500"
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#5C5650]">
                      Official Circular URL *
                      <input
                        required
                        value={cycleSourceUrl}
                        onChange={(e) => setCycleSourceUrl(e.target.value)}
                        placeholder="https://admissions.northsouth.edu/..."
                        className="mt-1 h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                      />
                    </label>
                  </div>

                  <div className="rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3 space-y-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5C5650]">Eligibility Requirements</div>
                    <div className="grid gap-2 grid-cols-1 sm:grid-cols-4">
                      <input
                        value={reqSscGpa}
                        onChange={(e) => setReqSscGpa(e.target.value)}
                        placeholder="Min SSC GPA (e.g. 3.5)"
                        className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2.5 text-xs text-[#1A1715]"
                      />
                      <input
                        value={reqHscGpa}
                        onChange={(e) => setReqHscGpa(e.target.value)}
                        placeholder="Min HSC GPA (e.g. 3.5)"
                        className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2.5 text-xs text-[#1A1715]"
                      />
                      <input
                        value={reqCombinedGpa}
                        onChange={(e) => setReqCombinedGpa(e.target.value)}
                        placeholder="Combined GPA (e.g. 7.5)"
                        className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2.5 text-xs text-[#1A1715]"
                      />
                      <label className="flex items-center gap-2 rounded-xl border border-[#E2DED8] bg-white px-3 text-xs font-semibold text-[#1A1715]">
                        <input
                          type="checkbox"
                          checked={reqCalculator}
                          onChange={(e) => setReqCalculator(e.target.checked)}
                        />
                        Calculator allowed
                      </label>
                    </div>
                    <input
                      value={reqNotes}
                      onChange={(e) => setReqNotes(e.target.value)}
                      placeholder="Extra rules / negative marking notes (e.g. O/A Level minimum 5 Bs)..."
                      className="h-9 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-xs text-[#1A1715]"
                    />
                  </div>

                  <div className="rounded-xl border border-[#E2DED8] bg-[#F8F5F2] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C5650]">Question Types Pattern</span>
                      <button
                        type="button"
                        onClick={() => setQuestionTypes((prev) => [...prev, { type: '', count: 10, marks: 10 }])}
                        className="text-xs font-bold text-[#C2410C] hover:underline"
                      >
                        + Add Question Type
                      </button>
                    </div>
                    {questionTypes.map((qt, idx) => (
                      <div key={idx} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,2fr)_80px_80px_auto]">
                        <input
                          value={qt.type}
                          onChange={(e) =>
                            setQuestionTypes((prev) => prev.map((item, i) => (i === idx ? { ...item, type: e.target.value } : item)))
                          }
                          placeholder="MCQ / Short Essay / Reading"
                          className="col-span-full h-9 rounded-xl sm:col-span-1 border border-[#E2DED8] bg-white px-2.5 text-xs text-[#1A1715]"
                        />
                        <input
                          type="number"
                          min={1}
                          value={qt.count}
                          onChange={(e) =>
                            setQuestionTypes((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, count: Number(e.target.value) || 0 } : item)),
                            )
                          }
                          placeholder="Count"
                          className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                        />
                        <input
                          type="number"
                          min={0}
                          value={qt.marks ?? 0}
                          onChange={(e) =>
                            setQuestionTypes((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, marks: Number(e.target.value) || 0 } : item)),
                            )
                          }
                          placeholder="Marks"
                          className="h-9 rounded-xl border border-[#E2DED8] bg-white px-2 text-xs text-[#1A1715]"
                        />
                        <button
                          type="button"
                          onClick={() => setQuestionTypes((prev) => prev.filter((_, i) => i !== idx))}
                          className="px-2 text-xs font-bold text-rose-700 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-10 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50"
                  >
                    Save University Schedule &amp; Requirements
                  </button>
                </form>
              </section>

              <section className="grid gap-5 grid-cols-1 xl:grid-cols-2">
                <form onSubmit={handleSaveUnit} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-5">
                  <h3 className="font-display text-sm font-bold text-[#1A1715]">Admission Unit ({activeInst.code})</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={unitCode}
                      onChange={(e) => setUnitCode(e.target.value)}
                      placeholder="Unit Code (Ka / CSE)"
                      className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                    />
                    <select
                      value={unitFormat}
                      onChange={(e) => setUnitFormat(e.target.value)}
                      className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                    >
                      <option value="mcq_only">MCQ Only</option>
                      <option value="mcq_plus_written">MCQ + Written</option>
                      <option value="written_only">Written Only</option>
                    </select>
                  </div>
                  <input
                    required
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    placeholder="Unit / Faculty Display Name"
                    className="h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  />
                  <input
                    type="date"
                    value={unitExamDate}
                    onChange={(e) => setUnitExamDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-10 w-full rounded-xl bg-[#2E1426] px-4 text-xs font-bold text-white hover:bg-[#542747] disabled:opacity-50"
                  >
                    Save Admission Unit Date
                  </button>
                </form>

                <form onSubmit={handleSaveBlueprint} className="space-y-3 rounded-2xl border border-[#E2DED8] bg-white p-5">
                  <h3 className="font-display text-sm font-bold text-[#1A1715]">Question Bank Blueprint</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={bpCode}
                      onChange={(e) => setBpCode(e.target.value.toLowerCase())}
                      placeholder="nsu-spring-27"
                      className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 font-mono text-xs text-[#1A1715]"
                    />
                    <input
                      value={bpSemester}
                      onChange={(e) => setBpSemester(e.target.value)}
                      placeholder="Semester (Spring 2027)"
                      className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                    />
                  </div>
                  <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2">
                    <input
                      required
                      value={bpName}
                      onChange={(e) => setBpName(e.target.value)}
                      placeholder="Blueprint Title"
                      className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                    />
                    <input
                      value={bpUnitCode}
                      onChange={(e) => setBpUnitCode(e.target.value)}
                      placeholder="Unit (optional)"
                      className="h-9 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                    />
                  </div>
                  <input
                    value={bpDescription}
                    onChange={(e) => setBpDescription(e.target.value)}
                    placeholder="Blueprint syllabus description..."
                    className="h-9 w-full rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-3 text-xs text-[#1A1715]"
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase text-[#5C5650]">
                      <span>Subject question counts</span>
                      <button
                        type="button"
                        onClick={() =>
                          setBpSections((prev) => [
                            ...prev,
                            { subjectCode: subjects[0]?.code || 'physics', count: 10 },
                          ])
                        }
                        className="text-[#C2410C] hover:underline"
                      >
                        + Section
                      </button>
                    </div>
                    {bpSections.map((sec, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={sec.subjectCode}
                          onChange={(e) =>
                            setBpSections((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, subjectCode: e.target.value } : item)),
                            )
                          }
                          className="h-9 flex-1 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                        >
                          {subjects.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.name} ({s.code})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={sec.count}
                          onChange={(e) =>
                            setBpSections((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, count: Number(e.target.value) || 0 } : item)),
                            )
                          }
                          className="h-9 w-20 rounded-xl border border-[#E2DED8] bg-[#F7F5F2] px-2 text-xs text-[#1A1715]"
                        />
                        <button
                          type="button"
                          onClick={() => setBpSections((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-xs font-bold text-rose-700 hover:underline"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-10 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#E85D14] disabled:opacity-50"
                  >
                    Save Blueprint Pattern
                  </button>

                  {instBlueprints.length > 0 && (
                    <div className="border-t border-[#E2DED8] pt-2 text-[11px] text-[#5C5650]">
                      Existing: {instBlueprints.map((b) => `${b.code}${b.semester ? ` (${b.semester})` : ''}`).join(', ')}
                    </div>
                  )}
                </form>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
