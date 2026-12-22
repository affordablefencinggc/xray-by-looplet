import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(resolve('node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(resolve('node_modules/.cache/provider-ui-'));
for (const name of ['ProviderSwitch.tsx', 'provider.ts', 'ModelBrandIcon.tsx']) {
  const source = readFileSync(join(here, name), 'utf8').replace('import "./providerSwitch.css";', '');
  const outName = name === 'provider.ts' ? 'provider.js' : name === 'ModelBrandIcon.tsx' ? 'ModelBrandIcon.js' : 'ProviderSwitch.cjs';
  writeFileSync(join(dir, outName), ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, fileName: name,
  }).outputText);
}
writeFileSync(join(dir, 'package.json'), '{"type":"commonjs"}');
const require = createRequire(import.meta.url);
const { ProviderOptions, ProviderSwitch } = require(join(dir, 'ProviderSwitch.cjs')) as typeof import('./ProviderSwitch');
const { useAssistantProvider } = require(join(dir, 'provider.js')) as typeof import('./provider');
// Compile the real panel and isolate the host modules. These tests drive its
// controller with a fake connection and render the controls without a browser.
const panelSource = readFileSync(join(here, 'ChatGptConnect.tsx'), 'utf8').replace('import "./providerSwitch.css";', '');
const panelJs = ts.transpileModule(panelSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, fileName: 'ChatGptConnect.tsx',
}).outputText;
writeFileSync(join(dir, 'panel.cjs'), panelJs.replace(/require\("\.\.?\/[^"]+"\)/g, '({})'));
const { createChatGptPanel, ChatGptCard } = require(join(dir, 'panel.cjs')) as typeof import('./ChatGptConnect');
type Session = Awaited<ReturnType<typeof import('./chatGptConnection').chatGptConnection>>;
const session = (state: Session['state']): Session => ({
  state, provider: 'ChatGPT', model: 'model', message: 'private@example.test', configured: state === 'connected', available: state === 'connected',
});
after(() => rmSync(dir, { recursive: true, force: true }));

function options(native: boolean, provider: 'minimax' | 'gemini' | 'chatgpt', disabled = false) {
  const chosen: string[] = [];
  const tree = ProviderOptions({ native, provider, disabled, onChoose: value => chosen.push(value) });
  const buttons = tree.props.children as React.ReactElement<{ disabled: boolean; onClick: () => void; 'aria-checked': boolean }>[];
  return { chosen, buttons, markup: renderToStaticMarkup(tree) };
}

test('desktop offers MiniMax and says where the MiniMax key is configured', () => {
  const { buttons, chosen, markup } = options(true, 'gemini');
  assert.ok(buttons.every(button => !button.props.disabled));
  buttons.find(button => renderToStaticMarkup(button).includes('<strong>MiniMax</strong>'))!.props.onClick();
  assert.deepEqual(chosen, ['minimax']);
  assert.doesNotMatch(markup, /Unavailable/);
  assert.match(markup, /add your MiniMax key in assistant settings/);
});

test('desktop and web offer ChatGPT with browser sign-in and the supported image capabilities', () => {
  for (const native of [true, false]) {
    const { buttons, chosen, markup } = options(native, 'chatgpt');
    const entry = buttons.find(button => renderToStaticMarkup(button).includes('<strong>ChatGPT</strong>'));
    assert.ok(entry);
    assert.equal(entry.props['aria-checked'], true);
    assert.match(markup, /Sign in through your browser/);
    assert.match(markup, /live web search\. No image generation/);
    entry.props.onClick();
    assert.deepEqual(chosen, ['chatgpt']);
  }
});

test('web choices remain available and describe the actual capture scope', () => {
  const { buttons, chosen, markup } = options(false, 'gemini');
  assert.ok(buttons.every(button => !button.props.disabled));
  buttons.find(button => renderToStaticMarkup(button).includes('<strong>MiniMax</strong>'))!.props.onClick();
  assert.deepEqual(chosen, ['minimax']);
  assert.match(markup, /visible 3D canvas captures, not full-screen screenshots/);
  assert.match(markup, /Choose a provider/);
});

test('an already open menu cannot change provider during a running turn', () => {
  const { buttons, chosen } = options(false, 'minimax', true);
  for (const button of buttons) { assert.equal(button.props.disabled, true); button.props.onClick(); }
  assert.deepEqual(chosen, []);
});

test('ChatGPT panel provides browser sign-in, cancellation, retry and explicit disconnect without account details', () => {
  const render = (state: React.ComponentProps<typeof ChatGptCard>['state'], mode: 'compact' | 'dialog' = 'dialog', busy = false) =>
    renderToStaticMarkup(React.createElement(ChatGptCard, { mode, state, working: false, busy, selected: false, onAction: () => {} }));
  for (const mode of ['compact', 'dialog'] as const) {
    assert.match(render('signedOut', mode), /Connect ChatGPT/);
    assert.match(render('signedOut', mode, true), /disabled=""/);
    assert.match(render('pending', mode), /Waiting for sign-in.*Cancel sign-in/);
    assert.match(render('failed', mode), /Retry ChatGPT sign-in/);
    assert.match(render('unavailable', mode), /Check again/);
  }
  assert.match(render('connected'), /Use ChatGPT.*Disconnect ChatGPT/);
  assert.match(render('off'), /AI is off.*disabled="".*Connect ChatGPT/);
  assert.doesNotMatch(panelSource, /window\.open|<a\s|\.message\b/);
});

function setupPanel(respond: Parameters<typeof createChatGptPanel>[0]['request']) {
  const host = { busy: false, allowed: true, visible: true, choice: {}, selected: 0, changed: 0 };
  const requests: string[] = [], states: string[] = [];
  const panel = createChatGptPanel({
    request: action => { requests.push(action); return respond(action); },
    allowed: () => host.allowed, busy: () => host.busy, visible: () => host.visible, choice: () => host.choice,
    select: () => { host.selected++; }, changed: () => { host.changed++; }, render: state => states.push(state),
  });
  return { host, panel, requests, states };
}

test('only explicit browser sign-in completion switches provider and refreshes once, even when already selected', async () => {
  const { host, panel, requests } = setupPanel(async action => session(action === 'login' ? 'pending' : action === 'logout' ? 'signedOut' : 'connected'));
  await panel.run('status');
  assert.equal(host.selected, 0);
  await panel.run('login');
  assert.equal(host.selected, 0);
  await panel.run('status');
  await panel.run('status');
  assert.deepEqual(requests, ['status', 'login', 'status', 'status']);
  assert.equal(host.selected, 1);
  assert.equal(host.changed, 1);
  await panel.run('logout');
  assert.equal(host.selected, 1);
  assert.equal(host.changed, 2);
  panel.close();
});

test('ChatGPT ignores stale completion after cancel, provider changes, closing, a busy turn or AI off', async () => {
  for (const stop of ['cancel', 'choice', 'close', 'busy', 'off', 'hidden']) {
    let resolve!: (session: Session) => void;
    const checking = new Promise<Session>(done => { resolve = done; });
    const { host, panel, states } = setupPanel(async action =>
      action === 'login' ? session('pending') : action === 'cancel' ? session('signedOut') : checking);
    await panel.run('login');
    const probe = panel.run('status');
    if (stop === 'cancel') await panel.run('cancel');
    if (stop === 'choice') host.choice = {};
    if (stop === 'close') panel.close();
    if (stop === 'busy') host.busy = true;
    if (stop === 'off') host.allowed = false;
    if (stop === 'hidden') host.visible = false;
    resolve(session('connected'));
    await probe;
    assert.equal(host.selected, 0, stop);
    if (stop === 'cancel') assert.equal(states.at(-1), 'signedOut');
    panel.close();
  }
  const { host, panel, requests } = setupPanel(async () => session('connected'));
  host.allowed = false;
  await panel.run('status');
  await panel.run('login');
  assert.deepEqual(requests, []);
  panel.close();
});

test('collapsed native control shows the default Gemini provider without changing stored choice', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: { __TAURI_INTERNALS__: {} }, configurable: true });
  useAssistantProvider.setState({ provider: 'gemini' });
  try {
    const markup = renderToStaticMarkup(React.createElement(ProviderSwitch));
    assert.match(markup, /Provider: Gemini\. Change provider/);
    assert.doesNotMatch(markup, /Unavailable/);
    assert.equal(useAssistantProvider.getState().provider, 'gemini');
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
