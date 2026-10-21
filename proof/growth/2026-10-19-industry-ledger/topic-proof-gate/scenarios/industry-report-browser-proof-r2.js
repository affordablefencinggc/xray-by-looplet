window.__runIndustryReportProof = async function () {
  const checks = [];
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
    checks.push(message);
  };
  const dispatch = (element, type) => element.dispatchEvent(new Event(type, { bubbles: true }));
  window.__azReferenceClickTrace = [];
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('.mapping-links a[href^="#requirement-"]');
    if (!link) return;
    const href = link.getAttribute('href');
    queueMicrotask(() => {
      window.__azReferenceClickTrace.push({ href, defaultPrevented: event.defaultPrevented, hash: location.hash, state: history.state });
      if (window.__azReferenceClickTrace.length > 12) window.__azReferenceClickTrace.shift();
    });
  });
  const workflows = await fetch('/industry-coverage/workflows.json').then((response) => {
    if (!response.ok) throw new Error(`Workflow registry returned ${response.status}`);
    return response.json();
  });
  const catalogue = await fetch('/industry-coverage/catalogue.json').then((response) => {
    if (!response.ok) throw new Error(`A–Z catalogue returned ${response.status}`);
    return response.json();
  });
  const requirements = catalogue.categories.flatMap((category) => category.items);
  const search = document.getElementById('search');
  const industry = document.getElementById('industry');
  const category = document.getElementById('category');
  const status = document.getElementById('status');
  const reset = document.getElementById('reset');
  check(workflows.industries.length === 69, 'Registry exposes all 69 scoped profiles');
  check(workflows.topics.length === 78, 'Registry exposes all 78 workflow topics');
  check(workflows.stages.length === 125, 'Registry exposes all 125 ordered stages');
  check(requirements.length === 376, 'A–Z catalogue exposes all 376 requirements');
  check(document.querySelectorAll('button').length === 1 && reset, 'Reset is the only native button on this report');
  check([search, industry, category, status].every(Boolean), 'Search and all three scope filters are present');

  reset.click();
  check(search.value === '' && industry.value === '' && category.value === '' && status.value === '', 'Reset clears search and all scope filters');
  check(document.querySelectorAll('.requirement:not(.hidden)').length === requirements.length, 'Reset restores the complete A–Z register');

  let renderedTopics = 0;
  let renderedStages = 0;
  let renderedControls = 0;
  let openedAndClosedTopics = 0;
  for (const profile of workflows.industries) {
    const profileTopics = workflows.topics.filter((topic) => topic.industryCode === profile.code);
    industry.value = profile.legacyAlias;
    dispatch(industry, 'change');
    check(document.getElementById('workflow-status').textContent.startsWith(`Scoped to ${profile.name} (${profile.code}).`), `Profile selector scopes exactly to ${profile.code}`);
    const detailNodes = [...document.querySelectorAll('.workflow-topic')];
    check(detailNodes.length === profileTopics.length && detailNodes.length > 0, `All ${profile.code} topics render, with no other industry topics`);
    for (const topic of profileTopics) {
      let detail = document.querySelector(`.workflow-topic[data-topic-id="${topic.id}"]`);
      check(Boolean(detail) && detail.dataset.industryCode === profile.code, `${topic.id} is isolated to ${profile.code}`);
      let summary = detail.querySelector(':scope > summary');
      summary.click();
      check(detail.open, `${topic.id} disclosure opens`);
      const text = detail.textContent;
      check(text.includes('Ordered stages') && text.includes('Exact A–Z crosswalk') && text.includes('Deep research register') && text.includes('Topic acceptance gate'), `${topic.id} shows stages, A–Z mapping, research, and its proof gate`);
      for (const stageId of topic.stageRefs) {
        check(text.includes(stageId), `${topic.id} renders stage ${stageId}`);
        renderedStages += 1;
      }
      for (const control of topic.browserControlInventory) {
        const card = [...detail.querySelectorAll('.workflow-card')].find((candidate) => candidate.querySelector('.workflow-id')?.textContent.startsWith(control.stableControlId));
        check(Boolean(card) && card.textContent.includes(control.actionId) && card.textContent.includes(control.visibleLabel) && card.textContent.includes(control.expectedObservableResult), `${topic.id} renders inventoried control ${control.stableControlId} and expected result`);
        renderedControls += 1;
      }
      const stageRecords = topic.stageRefs.map((id) => workflows.stages.find((stage) => stage.id === id)).filter(Boolean);
      const sourceIds = new Set([
        ...topic.deepResearch.sourceRefs,
        ...stageRecords.flatMap((stage) => stage.sourceRefs ?? []),
      ]);
      for (const sourceId of sourceIds) {
        check(text.includes(sourceId), `${topic.id} renders research source ${sourceId}`);
        const sourceRecord = [...detail.querySelectorAll('.source-card')].find((card) => card.querySelector('.workflow-id')?.textContent.startsWith(sourceId));
        const sourceLink = sourceRecord?.querySelector('a[href^="https://"]');
        const registeredSource = workflows.officialReferences.find((source) => source.id === sourceId);
        check(Boolean(sourceLink) && registeredSource && sourceLink.href === registeredSource.url && sourceLink.target === '_blank' && sourceLink.rel.includes('noopener') && sourceLink.rel.includes('noreferrer'), `${topic.id} exposes ${sourceId} as an exact, safe clickable primary-source reference`);
      }
      const mappedIds = new Set([
        ...topic.exactAZLinks.flatMap((link) => [...link.directRequirements, ...link.relatedRequirements]),
        ...stageRecords.flatMap((stage) => [...(stage.directRequirementRefs ?? []), ...(stage.relatedRequirementRefs ?? [])]),
      ]);
      for (const id of mappedIds) {
        const target = document.getElementById(`requirement-${id}`);
        check(Boolean(target), `${topic.id} A–Z crosswalk target ${id} exists`);
        const rowLink = [...detail.querySelectorAll('.mapping-links a')].find((anchor) => anchor.hash === `#requirement-${id}`);
        check(Boolean(rowLink), `${topic.id} exposes A–Z row ${id} as a clickable reference`);
        if (topic.id !== 'RBL.TOP.004') {
          check(rowLink.getAttribute('href') === `#requirement-${id}` && target.id === `requirement-${id}`, `${topic.id} reference ${id} resolves to its exact A–Z row`);
          continue;
        }
        rowLink.click();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const targetRect = target.getBoundingClientRect();
        const rowVisible = !target.classList.contains('hidden') && target.getClientRects().length > 0 && targetRect.bottom > 0 && targetRect.top < innerHeight;
        const rowNavigation = {
          href: rowLink.getAttribute('href'),
          hash: location.hash,
          targetId: target.id,
          visible: rowVisible,
          hidden: target.classList.contains('hidden'),
          rect: { top: targetRect.top, bottom: targetRect.bottom, width: targetRect.width, height: targetRect.height },
        };
        check(rowNavigation.href === `#requirement-${id}` && rowNavigation.hash === `#requirement-${id}` && rowNavigation.targetId === `requirement-${id}` && rowNavigation.visible, `${topic.id} A–Z reference ${id} opens its exact row visibly within the viewport (${JSON.stringify({ ...rowNavigation, trace: window.__azReferenceClickTrace.slice(-3) })})`);
        detail = document.querySelector(`.workflow-topic[data-topic-id="${topic.id}"]`);
        check(Boolean(detail?.open), `${topic.id} stays open while its A–Z reference is followed`);
        summary = detail.querySelector(':scope > summary');
      }
      summary.click();
      check(!detail.open, `${topic.id} disclosure closes`);
      openedAndClosedTopics += 1;
      renderedTopics += 1;
    }
  }
  check(renderedTopics === workflows.topics.length, 'Every workflow topic was opened and closed in the browser');
  check(renderedStages >= workflows.stages.length, 'Every ordered stage was inspected within its scoped topic');
  check(renderedControls === workflows.topics.reduce((count, topic) => count + topic.browserControlInventory.length, 0), 'Every registered topic control card was inspected');

  const profileByStage = new Map();
  for (const profile of workflows.industries) {
    for (const topic of workflows.topics.filter((entry) => entry.industryCode === profile.code)) {
      for (const stageId of topic.stageRefs) if (!profileByStage.has(stageId)) profileByStage.set(stageId, { profile, topic });
    }
  }
  for (const stage of workflows.stages) {
    const owner = profileByStage.get(stage.id);
    check(Boolean(owner), `Stage ${stage.id} has an industry-scoped topic`);
    industry.value = owner.profile.legacyAlias;
    dispatch(industry, 'change');
    search.value = stage.id;
    dispatch(search, 'input');
    check(Boolean(document.querySelector(`.workflow-topic[data-topic-id="${owner.topic.id}"]`)), `Exact search resolves ${stage.id} to ${owner.topic.id}`);
  }

  industry.value = 'IND-69';
  search.value = 'RBL.STG.009';
  dispatch(industry, 'change');
  dispatch(search, 'input');
  check(document.getElementById('workflow-status').textContent.includes('1 topic result'), 'RBL.STG.009 resolves to a single Residential Building topic');
  industry.value = 'IND-69';
  search.value = 'RBL.SET.008';
  dispatch(industry, 'change');
  dispatch(search, 'input');
  check(document.querySelector('.workflow-topic[data-topic-id]')?.textContent.includes('RBL.SET.008'), 'RBL.SET.008 resolves within the selected industry');
  industry.value = '';
  search.value = 'F-15';
  dispatch(industry, 'change');
  dispatch(search, 'input');
  check(document.querySelector('.workflow-topic[data-topic-id]')?.textContent.includes('F-15'), 'F-15 resolves to a registered construction topic');
  industry.value = '';
  search.value = 'C44.1';
  dispatch(industry, 'change');
  dispatch(search, 'input');
  check(document.getElementById('workflow-status').textContent.startsWith('No registered industry topic'), 'Unknown C44.1 remains unresolved instead of misrouting');

  reset.click();
  for (const option of category.options) {
    if (!option.value) continue;
    category.value = option.value;
    dispatch(category, 'change');
    const visibleRows = [...document.querySelectorAll('.requirement:not(.hidden)')];
    check(visibleRows.length > 0 && visibleRows.every((row) => row.closest('.category')?.dataset.category === option.value), `Category ${option.value} filters only its own A–Z rows`);
  }
  category.value = '';
  dispatch(category, 'change');
  for (const option of status.options) {
    if (!option.value) continue;
    status.value = option.value;
    dispatch(status, 'change');
    const visibleRows = [...document.querySelectorAll('.requirement:not(.hidden)')];
    check(visibleRows.every((row) => row.dataset.state === option.value), `Assessment state ${option.value} filters consistently`);
  }
  reset.click();
  search.value = 'framing';
  dispatch(search, 'input');
  check(document.querySelectorAll('.requirement:not(.hidden)').length > 0, 'Text search returns matching A–Z requirements');
  reset.click();
  const categoryLinks = [...document.querySelectorAll('nav a[href^="#category-"]')];
  check(categoryLinks.length === 28, 'All 28 A–Z category navigation links render');
  for (const link of categoryLinks) {
    const target = document.querySelector(link.getAttribute('href'));
    check(Boolean(target) && !target.classList.contains('hidden'), `A–Z navigation ${link.textContent.trim()} has a visible target`);
    link.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const expectedHash = link.getAttribute('href');
    check(location.hash === expectedHash, `A–Z navigation ${link.textContent.trim()} activates its target (expected ${expectedHash}, received ${location.hash || '(empty hash)'})`);
  }

  reset.click();
  industry.value = 'IND-69';
  dispatch(industry, 'change');
  search.value = '';
  dispatch(search, 'input');
  document.getElementById('industry-work-map').scrollIntoView({ block: 'start' });
  const servicesTopic = document.querySelector('.workflow-topic[data-topic-id="RBL.TOP.004"]');
  check(Boolean(servicesTopic), 'Residential Building profile shows the underground-services topic');
  check(!servicesTopic.open, 'Residential Building topics start collapsed for a compact overview');
  check(servicesTopic.textContent.toLowerCase().includes('underground services'), 'The selected profile identifies its underground-services topic');
  const width = document.documentElement.scrollWidth;
  check(width <= innerWidth, 'Desktop report has no horizontal overflow');
  const visibleControls = [...document.querySelectorAll('button,input,select,summary,nav a[href^="#category-"],.workflow-topic a')].filter((element) => element.getClientRects().length);
  check(visibleControls.every((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth;
  }), 'Visible desktop controls and links are not clipped horizontally');
  return { checks: checks.length, renderedTopics, openedAndClosedTopics, renderedStages, renderedControls, categoryLinks: categoryLinks.length, desktopWidth: innerWidth, desktopDocumentWidth: width, selectedProfile: 'RBL', selectedTopic: 'RBL.TOP.004' };
};
