import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { industryDraftScopeKey, industryDraftScopeMatches } from './draftStorage.ts';

const host = readFileSync(new URL('./IndustryDraftHost.tsx', import.meta.url), 'utf8');

test('industry host fails closed during a direct Project A to Project B prop transition', () => {
  const projectA = industryDraftScopeKey('synthetic-project-a', 'residential-building');
  assert.equal(industryDraftScopeMatches(projectA, 'synthetic-project-a', 'residential-building'), true);
  assert.equal(industryDraftScopeMatches(projectA, 'synthetic-project-b', 'residential-building'), false);

  assert.match(
    host,
    /const scoped = industryDraftScopeMatches\(current\.current\?\.scope, projectId, industry\);/,
    'the current render must check ownership before it reads the last form state',
  );
  assert.match(
    host,
    /const scopedValue = scoped \? value : null;/,
    'the last project form must be hidden while the next project draft is loading',
  );
  assert.match(
    host,
    /\{scopedValue \? <><Panel value=\{scopedValue\}/,
    'a panel can only receive form data that belongs to its current project and industry scope',
  );
});

test('a late save from Project A cannot update Project B host state', () => {
  assert.match(
    host,
    /if \(!session \|\| session\.scope !== scope \|\| session\.failed\) return;/,
    'a stale event handler must reject its edit before it queues storage work',
  );
  assert.match(
    host,
    /if \(current\.current === session\)\s*\n\s*setError\(/,
    'a late save failure must not display in a newer project host',
  );
  assert.match(
    host,
    /if \(current\.current === session\) setPending\(/,
    'a late save completion must not alter a newer project host saving state',
  );
});
