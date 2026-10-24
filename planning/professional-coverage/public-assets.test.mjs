import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { rows, countdown } from '../../scripts/build-countdown-lib.mjs';

const generator = readFileSync('planning/professional-coverage/generate.mjs', 'utf8');
const report = readFileSync('public/industry-coverage/index.html', 'utf8');
const catalogue = JSON.parse(readFileSync('public/industry-coverage/catalogue.json', 'utf8'));
const workflows = JSON.parse(readFileSync('public/industry-coverage/workflows.json', 'utf8'));
const proofDirectory = 'public/industry-coverage/proof';

test('industry coverage does not publish unreviewed or stale screenshot assets', () => {
  assert.match(generator, /const proofSources\s*=\s*\[\s*\]\s*;/);
  assert.match(generator, /const approvedProofNames\s*=\s*new Set/);
  assert.match(generator, /entry\.isFile\(\).*approvedProofNames/);
  assert.match(report, /No reviewed synthetic captures are published here yet\./);
  assert.doesNotMatch(report, /<img\b/i);
  assert.match(report, /Unassessed from the current public evidence set/);

  const publicImages = existsSync(proofDirectory)
    ? readdirSync(proofDirectory).filter((name) => /\.(png|jpe?g|webp|gif)$/i.test(name))
    : [];
  assert.deepEqual(publicImages, []);
});

test('industry coverage describes all catalogue rows without implying blocked items are testable', () => {
  const requirements = catalogue.categories.flatMap((category) => category.items);
  assert.match(catalogue.revision, /^[a-f0-9]{16}$/);
  assert.match(report, new RegExp(`<strong>${requirements.length}</strong><span>Requirements in A–Z register</span>`));
  assert.ok(report.includes(`<meta name="xray-coverage-revision" content="${catalogue.revision}">`));
  assert.ok(report.includes(`${requirements.length} A–Z requirements`));
  assert.ok(report.includes(`excluded from A–Z requirements and status totals. It is separate from the ${requirements.length} rows across ${catalogue.industries.length} industry profiles.`));
  assert.match(report, /XRAY\.EXT\.001.*legacy alias F-15.*excluded from A–Z requirements and status totals.*Residential Building is profile IND-39/i);
  assert.doesNotMatch(generator, /Unchecked items remain open/);
  assert.doesNotMatch(report, /Testable requirements/i);
  assert.ok(report.includes(`Showing '+count+' of '+${requirements.length}+' A–Z requirements`));
  assert.doesNotMatch(report, /of \$\{items\.length\} requirements/);
});

test('industry workflow catalogue maps exact IDs to scoped topics, research and proof gates', () => {
  assert.equal(workflows.schema, 'xray-industry-workflows/v1');
  assert.match(workflows.revision, /^[a-f0-9]{16}$/);
  assert.equal(workflows.industries.length, 68);
  assert.equal(workflows.permanentCodebook.length, workflows.industries.length);
  assert.match(report, new RegExp(`<meta name="xray-workflow-revision" content="${workflows.revision}">`));
  assert.match(report, /Industry workflow registry JSON/);
  assert.match(report, /Find an A–Z requirement or an industry task/);
  assert.match(report, /A–Z marks remain unchanged/);
  assert.match(report, /RBL\.STG\.009/);

  const residential = workflows.industries.find(profile => profile.code === 'RBL');
  assert.ok(residential, 'Residential Building has a permanent profile code');
  assert.equal(residential.legacyAlias, 'IND-39');
  assert.ok(['IND-69', 'BGC', 'Builders and general contractors'].every(alias => residential.compatibilityAliases.includes(alias)));
  assert.equal(workflows.industries.find(profile => profile.legacyAlias === 'IND-42')?.code, 'MWF');
  assert.equal(workflows.extensions.length, 1);
  assert.equal(workflows.extensions[0].id, 'XRAY.EXT.001');
  assert.equal(workflows.extensions[0].legacyAlias, 'F-15');
  assert.equal(residential.workflowCompleteness, 'structured-starter-not-complete');
  assert.ok(residential.workflow.stageRefs.filter(id => id.startsWith('RBL.STG.')).length >= 26);
  assert.equal(residential.azRowMappingState, 'exact-row-crosswalk-where-listed; uncovered-gaps-preserved');

  const servicesTopic = workflows.topics.find(topic => topic.id === 'RBL.TOP.004');
  assert.ok(servicesTopic);
  assert.ok(servicesTopic.stageRefs.includes('RBL.STG.008'));
  assert.ok(!servicesTopic.stageRefs.includes('RBL.STG.009'));
  assert.ok(servicesTopic.stageRefs.includes('RBL.STG.010'));
  assert.ok(servicesTopic.deepResearch.sourceRefs.length > 0);
  assert.ok(servicesTopic.browserControlInventory.length > 0);
  assert.equal(servicesTopic.topicEvidenceState, 'pending');
  assert.equal(servicesTopic.aZCheckAllowed, false);
  for (const control of servicesTopic.browserControlInventory) {
    assert.ok(control.stableControlId);
    assert.ok(control.actionId);
    assert.ok(control.visibleLabel);
    assert.ok(control.expectedObservableResult);
    assert.ok(control.scope);
  }

  const separateExtensionFindings = workflows.topics.flatMap(topic =>
    topic.exactAZLinks
      .filter(link => ['AF-28', 'AF-44', 'AF-45'].includes(link.findingId))
      .map(link => ({ topicId: topic.id, findingId: link.findingId, link })),
  ).sort((left, right) => `${left.topicId}:${left.findingId}`.localeCompare(`${right.topicId}:${right.findingId}`));
  assert.deepEqual(separateExtensionFindings.map(item => `${item.topicId}:${item.findingId}`), [
    'RBL.TOP.005:AF-44',
    'RBL.TOP.006:AF-28',
    'RBL.TOP.006:AF-45',
  ]);
  for (const { link } of separateExtensionFindings) {
    assert.ok(!link.directExtensions?.includes('XRAY.EXT.001'));
    assert.ok(link.relatedExtensions?.includes('XRAY.EXT.001'));
  }

  const qldExcavation = workflows.officialReferences.find(source => source.id === 'RBL.SRC.EXCAVATION-LEGAL');
  assert.equal(qldExcavation.jurisdiction, 'Queensland, Australia');
  assert.ok(qldExcavation.title && qldExcavation.edition && qldExcavation.effectiveDate && qldExcavation.reviewedAt && qldExcavation.access && qldExcavation.url);

  const framingTopic = workflows.topics.find(topic => topic.id === 'RBL.TOP.006');
  const framingStages = framingTopic.stageRefs.map(id => workflows.stages.find(stage => stage.id === id)).filter(Boolean);
  const framingDirectRows = new Set([
    ...framingTopic.exactAZLinks.flatMap(link => link.directRequirements),
    ...framingStages.flatMap(stage => stage.directRequirementRefs),
  ]);
  assert.equal(framingDirectRows.has('F-15'), false, 'F-15 is not an A–Z requirement');
  const framingExtensionFindings = framingTopic.exactAZLinks
    .filter(link => link.relatedExtensions?.includes('XRAY.EXT.001'))
    .map(link => link.findingId)
    .sort();
  assert.deepEqual(framingExtensionFindings, ['AF-28', 'AF-45']);
  assert.ok(framingTopic.exactAZLinks.every(link => !link.directExtensions?.includes('XRAY.EXT.001')));
  assert.ok(framingStages.every(stage => !stage.directExtensionRefs.includes('XRAY.EXT.001')));
  assert.ok(framingStages.some(stage => stage.relatedExtensionRefs.includes('XRAY.EXT.001')));
  assert.match(report, /Separate X-Ray extensions · not A–Z requirements/);
  assert.match(report, /C44\.1 will stay unresolved until explicitly added as a reference alias/);
  assert.equal(workflows.proofContract.browserEveryChangedControl, true);
  assert.match(report, /desktopTabletBeforeAfterSnapshots/);
});

test('a mapped cross-industry A–Z link opens its exact row without widening the industry filter', () => {
  const residential = workflows.industries.find(profile => profile.code === 'RBL');
  const identityTopic = workflows.topics.find(topic => topic.id === 'RBL.TOP.001');
  const referencedRequirementIds = identityTopic.exactAZLinks.flatMap(link => [...link.directRequirements, ...link.relatedRequirements]);
  assert.ok(referencedRequirementIds.includes('X-10'));
  assert.equal(residential.azCategoryRefs.includes('X'), false, 'X remains outside the ordinary Residential Building category filter');
  assert.match(generator, /linkedReferenceInScope/);
  assert.match(generator, /linkedTopicId=link\.closest\('\.workflow-topic'\)/);
  assert.match(generator, /event\.preventDefault\(\).*history\.pushState\(referenceHistoryState,'',targetHash\)/);
  assert.match(generator, /history\.replaceState\(referenceHistoryState,'',targetHash\)/);
  assert.match(report, /linkedReferenceInScope/);
  assert.match(report, /linkedTopicId=link\.closest\('\.workflow-topic'\)/);
  assert.match(report, /event\.preventDefault\(\).*history\.pushState\(referenceHistoryState,'',targetHash\)/);
  assert.match(report, /history\.replaceState\(referenceHistoryState,'',targetHash\)/);
});

test('the public report shows the register countdown with the same pools as CLAUDE.md', () => {
  const c = countdown(rows(readFileSync('PROFESSIONAL-A-Z-CHECKLIST.md', 'utf8')), null);
  const section = report.match(/<section class="countdown"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section, 'countdown section is present');
  assert.ok(section.includes(`<strong>${c.remaining} of ${c.total} rows to go</strong> (${c.verified} verified`));
  for (const [name, n] of [['Proof work', c.proofPool], ['Build work', c.buildPool], ['In progress', c.inProgress], ['Dependency-blocked', c.blocked]]) {
    assert.match(section, new RegExp(`<td>${name}[^<]*</td><td>${n}</td>`));
  }
  assert.ok(report.indexOf('class="countdown"') < report.indexOf('class="status-guide"'));
});

test('A–Z status summary preserves every assessed row and identifies only explicit Post-V1 deferrals', () => {
  const requirements = catalogue.categories.flatMap((category) => category.items);
  const states = ['verified', 'partial', 'planned', 'gap', 'dependency-blocked', 'failed', 'in-progress', 'not-assessed'];
  const stateCounts = Object.fromEntries(states.map((state) => [state, requirements.filter((item) => item.state === state).length]));
  const deferredIds = requirements.filter((item) => /POST-V1-BACKLOG/.test(item.assessmentText ?? '')).map((item) => item.id);

  assert.match(report, /id="status"/);
  assert.match(report, /This is a product capability roadmap, not a test report saying existing screens have failed\./);
  assert.doesNotMatch(report, /Unchecked items remain open/);
  assert.equal((report.match(/class="requirement" data-state=/g) ?? []).length, requirements.length);
  assert.equal((report.match(/<article id="requirement-[^"]+" class="requirement"[^>]*data-deferred="true"/g) ?? []).length, deferredIds.length);
  assert.equal((report.match(/<article id="requirement-[^"]+" class="requirement"[^>]*data-checked="true"/g) ?? []).length, requirements.filter((item) => item.checked).length);
  for (const state of states) {
    assert.match(report, new RegExp(`<div class="state-count" data-state="${state}"><div><strong>${stateCounts[state]}</strong>`));
    assert.match(report, new RegExp(`<option value="${state}">`));
  }
  assert.match(report, /Post-V1 backlog/);
  assert.match(report, /status\.addEventListener\('change',\(\)=>\{clearLinkedReference\(\);filter\(\);\}\)/);
  assert.match(report, /event\.target\.closest\('\.mapping-links a\[href\^="#requirement-"\], \.audit-alignment a\[href\^="#requirement-"\]'\)/);
  assert.match(report, /status\.value=''/);
  assert.match(report, /\.toolbar input,\.toolbar select\{min-height:44px\}/);
});
