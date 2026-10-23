import test from 'node:test';
import assert from 'node:assert/strict';
import { industryDraftScopeKey, industryDraftScopeMatches, parseIndustryDraftLibrary, updateIndustryDraft } from './draftStorage.ts';
import { createEmptyResidentialBuildingForm } from './residential-building/residentialBuildingForm.ts';

test('drafts merge by industry while stale edits to the same form are rejected', () => {
  const roof = updateIndustryDraft(null, 'job-a', 'roofing', 0, { area: '80' });
  const both = updateIndustryDraft(JSON.stringify(roof), 'job-a', 'hvac', 0, { length: '10' }, roof.generation ?? null);
  assert.deepEqual(both.drafts.roofing, roof.drafts.roofing);
  const revised = updateIndustryDraft(JSON.stringify(both), 'job-a', 'roofing', 1, { area: '90' }, both.generation ?? null);
  assert.deepEqual(revised.drafts.hvac, both.drafts.hvac);
  assert.equal(revised.drafts.roofing?.revision, 2);
  assert.throws(() => updateIndustryDraft(JSON.stringify(revised), 'job-a', 'roofing', 1, { area: 'old' }, revised.generation ?? null), /another window/);
  assert.equal(roof.drafts.roofing?.form.area, '80');
  const residential = updateIndustryDraft(JSON.stringify(revised), 'job-a', 'residential-building', 0, createEmptyResidentialBuildingForm(), revised.generation ?? null);
  assert.deepEqual(residential.drafts.roofing, revised.drafts.roofing);
  assert.deepEqual(residential.drafts.hvac, revised.drafts.hvac);
  assert.deepEqual(parseIndustryDraftLibrary(JSON.stringify(residential), 'job-a').drafts['residential-building']?.form, createEmptyResidentialBuildingForm());
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(residential), 'job-b'), /another project/);
});

test('foreign, malformed and overflowing draft revisions cannot be silently replaced', () => {
  const original = updateIndustryDraft(null, 'job-a', 'roofing', 0, { area: '', reference: '' });
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(original), 'job-b'), /another project/);
  assert.throws(() => updateIndustryDraft('broken data', 'job-a', 'roofing', 0, {}));
  assert.throws(() => updateIndustryDraft(JSON.stringify({ ...original, revision: Number.MAX_SAFE_INTEGER }), 'job-a', 'roofing', 1, {}, original.generation ?? null));
  assert.throws(() => updateIndustryDraft(JSON.stringify(original), 'job-b', 'roofing', 0, {}));
  assert.deepEqual(parseIndustryDraftLibrary(JSON.stringify(original), 'job-a'), original);
});

test('restoration invalidates delayed writes even when slot revisions coincide or the restored library is empty', () => {
  const old = updateIndustryDraft(null, 'job-a', 'roofing', 0, { area: '80' });
  const restored = { ...old, generation: crypto.randomUUID() };
  assert.throws(() => updateIndustryDraft(JSON.stringify(restored), 'job-a', 'roofing', 1, { area: 'late' }, old.generation ?? null), /restored or replaced/);
  const empty = { ...restored, revision: 0, drafts: {} };
  assert.throws(() => updateIndustryDraft(JSON.stringify(empty), 'job-a', 'hvac', 0, { length: 'late' }, null), /restored or replaced/);
  const next = updateIndustryDraft(JSON.stringify(empty), 'job-a', 'hvac', 0, { length: '10' }, empty.generation);
  assert.equal(next.drafts.hvac?.revision, 1);
});

test('a host scope distinguishes copied project names and every industry slot', () => {
  const projectARoof = industryDraftScopeKey('synthetic-project-a', 'roofing');
  assert.equal(industryDraftScopeMatches(projectARoof, 'synthetic-project-a', 'roofing'), true);
  assert.equal(
    industryDraftScopeMatches(projectARoof, 'synthetic-project-b', 'roofing'),
    false,
    'a Project A render may never stand in for Project B, even when both drafts contain the same source label',
  );
  assert.equal(
    industryDraftScopeMatches(projectARoof, 'synthetic-project-a', 'hvac'),
    false,
    'a roofing form must not render in the HVAC slot of the same project',
  );
});

test("the plumbing draft slot saves per project and does not disturb another industry's slot", () => {
  const plumbing = updateIndustryDraft(null, 'job-a', 'plumbing', 0, { pipeRuns: [] });
  assert.deepEqual(plumbing.drafts.plumbing?.form, { pipeRuns: [] });
  const withRoof = updateIndustryDraft(JSON.stringify(plumbing), 'job-a', 'roofing', 0, { area: '80' });
  assert.deepEqual(withRoof.drafts.plumbing?.form, { pipeRuns: [] });
  assert.deepEqual(withRoof.drafts.roofing?.form, { area: '80' });
  assert.equal(withRoof.drafts.plumbing?.revision, 1);
  assert.equal(withRoof.drafts.roofing?.revision, 1);
  // Another project must not be able to read this project's plumbing draft.
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(plumbing), 'job-b'), /another project/);
  // The plumbing slot is scoped to its own industry inside a project.
  const scope = industryDraftScopeKey('synthetic-project-a', 'plumbing');
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'plumbing'), true);
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'roofing'), false);
});

test("the electrical draft slot saves per project and does not disturb another industry's slot", () => {
  const electrical = updateIndustryDraft(null, 'job-a', 'electrical', 0, { voltageRuns: [] });
  assert.deepEqual(electrical.drafts.electrical?.form, { voltageRuns: [] });
  const withPlumbing = updateIndustryDraft(JSON.stringify(electrical), 'job-a', 'plumbing', 0, { pipeRuns: [] });
  assert.deepEqual(withPlumbing.drafts.electrical?.form, { voltageRuns: [] });
  assert.deepEqual(withPlumbing.drafts.plumbing?.form, { pipeRuns: [] });
  assert.equal(withPlumbing.drafts.electrical?.revision, 1);
  assert.equal(withPlumbing.drafts.plumbing?.revision, 1);
  // Another project must not be able to read this project's electrical draft.
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(electrical), 'job-b'), /another project/);
  const scope = industryDraftScopeKey('synthetic-project-a', 'electrical');
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'electrical'), true);
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'plumbing'), false);
});

test("a draft library saved before the electrical slot existed still opens", () => {
  const library = { format: 'xray.industry-drafts/1', projectId: 'job-a', revision: 1, drafts: { roofing: { revision: 1, form: { area: '80' } } } };
  const parsed = parseIndustryDraftLibrary(JSON.stringify(library), 'job-a');
  assert.equal(parsed.drafts.electrical, undefined);
  assert.deepEqual(parsed.drafts.roofing?.form, { area: '80' });
});

test("the structural draft slot saves per project and does not disturb another industry's slot", () => {
  const structural = updateIndustryDraft(null, 'job-a', 'structural', 0, { sections: [] });
  assert.deepEqual(structural.drafts.structural?.form, { sections: [] });
  const withElectrical = updateIndustryDraft(JSON.stringify(structural), 'job-a', 'electrical', 0, { voltageRuns: [] });
  assert.deepEqual(withElectrical.drafts.structural?.form, { sections: [] });
  assert.deepEqual(withElectrical.drafts.electrical?.form, { voltageRuns: [] });
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(structural), 'job-b'), /another project/);
  const scope = industryDraftScopeKey('synthetic-project-a', 'structural');
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'structural'), true);
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'electrical'), false);
});

test("the construction draft slot saves per project and does not disturb another industry's slot", () => {
  const construction = updateIndustryDraft(null, 'job-a', 'construction', 0, { rfis: [] });
  assert.deepEqual(construction.drafts.construction?.form, { rfis: [] });
  const withStructural = updateIndustryDraft(JSON.stringify(construction), 'job-a', 'structural', 0, { sections: [] });
  assert.deepEqual(withStructural.drafts.construction?.form, { rfis: [] });
  assert.deepEqual(withStructural.drafts.structural?.form, { sections: [] });
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(construction), 'job-b'), /another project/);
  const scope = industryDraftScopeKey('synthetic-project-a', 'construction');
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'construction'), true);
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'structural'), false);
});

test("the fire draft slot saves per project and does not disturb another industry's slot", () => {
  const fire = updateIndustryDraft(null, 'job-a', 'fire', 0, { zones: [] });
  assert.deepEqual(fire.drafts.fire?.form, { zones: [] });
  const withConstruction = updateIndustryDraft(JSON.stringify(fire), 'job-a', 'construction', 0, { rfis: [] });
  assert.deepEqual(withConstruction.drafts.fire?.form, { zones: [] });
  assert.deepEqual(withConstruction.drafts.construction?.form, { rfis: [] });
  assert.throws(() => parseIndustryDraftLibrary(JSON.stringify(fire), 'job-b'), /another project/);
  const scope = industryDraftScopeKey('synthetic-project-a', 'fire');
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'fire'), true);
  assert.equal(industryDraftScopeMatches(scope, 'synthetic-project-a', 'construction'), false);
});
