import { useEffect, useState } from 'react';
import { readRetryCount, saveRetryCount } from './providerRetry';
import { COST_RATE_EVENT, blendedRateSchema, readCostRate, readReportedTokenCap, saveCostRate, saveReportedTokenCap, splitRateSchema } from './usageCost';
import { DEFAULT_EXECUTION_BUDGET, EXECUTION_BUDGET_KEY, executionBudgetSchema, readExecutionBudget, type ExecutionBudget } from './executionBudget';

export function ExecutionSettings({ busy }: { busy: boolean }) {
  const [budget, setBudget] = useState(() => readExecutionBudget(typeof localStorage === 'undefined' ? null : localStorage));
  const [error, setError] = useState('');
  const save = (next: ExecutionBudget) => {
    const parsed = executionBudgetSchema.safeParse(next);
    if (!parsed.success) { setError('Enter a whole number within the displayed range.'); return; }
    try { localStorage.setItem(EXECUTION_BUDGET_KEY, JSON.stringify(parsed.data)); setBudget(parsed.data); setError(''); }
    catch { setError('Settings could not be saved. Existing limits still apply.'); }
  };
  const fields: Array<{ key: keyof ExecutionBudget; label: string; min: number; max: number; divisor?: number }> = [
    { key: 'maxRounds', label: 'Model rounds per message', min: 1, max: 512 },
    { key: 'maxToolCalls', label: 'Tool calls per message', min: 1, max: 4096 },
    { key: 'maxOutputTokens', label: 'Output tokens per response', min: 1024, max: 65536 },
    { key: 'timeoutMs', label: 'Request timeout (seconds)', min: 10, max: 600, divisor: 1000 },
    { key: 'contextTokens', label: 'Working context tokens (estimated)', min: 16000, max: 900000 },
  ];
  return <>{desktop() && <MinimaxKeySettings busy={busy} />}<fieldset className="assistant-execution-settings" disabled={busy}>
    <legend>Execution limits</legend>
    <p>No app daily request cap. Provider quotas still apply. Changes apply to your next message; larger budgets can use more paid tokens.</p>
    {fields.map(field => <label key={field.key} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 100px', gap: 8, alignItems: 'center', marginBottom: 8 }}>
      <span>{field.label}<small style={{ display: 'block' }}>{field.min.toLocaleString()} to {field.max.toLocaleString()}</small></span>
      <input key={`${field.key}-${budget[field.key]}`} aria-label={field.label} type="number" min={field.min} max={field.max} step={1}
        defaultValue={budget[field.key] / (field.divisor || 1)} style={{ width: '100%', minWidth: 0, minHeight: 36, border: '1px solid #b8c3d1', borderRadius: 6, background: '#fff', color: '#26303c', padding: '4px 8px' }}
        onBlur={event => save({ ...budget, [field.key]: Number(event.currentTarget.value) * (field.divisor || 1) })} />
    </label>)}
    <button type="button" className="assistant-text-action" onClick={() => save({ ...DEFAULT_EXECUTION_BUDGET })}>Restore default limits</button>
    <ReportedTokenCapSettings />
    <RetrySettings />
    <CostRateSettings />
    <p>500 MB per file, 20 files per message. Originals stay in project storage; the assistant reads pages or text sections as needed. Drawing batches support 200 operations.</p>
    {error && <p role="alert">{error}</p>}
  </fieldset></>;
}

/** X-11: the one price the operator types. The app has no built-in price, so with no rate entered no cost is shown. */
function CostRateSettings() {
  const saved = readCostRate(typeof localStorage === 'undefined' ? null : localStorage);
  const [currency, setCurrency] = useState(saved?.currency ?? ''), [source, setSource] = useState(saved?.source ?? '');
  const [amount, setAmount] = useState(saved && 'perMillionTokens' in saved ? saved.perMillionTokens : '');
  const [inputAmount, setInputAmount] = useState(saved && 'inputPerMillionTokens' in saved ? saved.inputPerMillionTokens : '');
  const [outputAmount, setOutputAmount] = useState(saved && 'outputPerMillionTokens' in saved ? saved.outputPerMillionTokens : '');
  const [message, setMessage] = useState('');
  const save = () => {
    const blended = amount.trim() !== '', split = inputAmount.trim() !== '' || outputAmount.trim() !== '';
    if (blended && split) { setMessage('Enter either one price per million tokens, or an input price and an output price, not both.'); return; }
    if (!blended && !split) { setMessage('Enter a price per million tokens, or an input price and an output price.'); return; }
    const parsed = blended
      ? blendedRateSchema.safeParse({ currency: currency.trim().toUpperCase(), perMillionTokens: amount.trim(), source })
      : splitRateSchema.safeParse({ currency: currency.trim().toUpperCase(), inputPerMillionTokens: inputAmount.trim(), outputPerMillionTokens: outputAmount.trim(), source });
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'Enter a currency, a rate and its source.'); return; }
    try { saveCostRate(localStorage, parsed.data); window.dispatchEvent(new Event(COST_RATE_EVENT)); setMessage('Rate saved on this device.'); }
    catch { setMessage('The rate could not be saved.'); }
  };
  const clear = () => { try { saveCostRate(localStorage, null); window.dispatchEvent(new Event(COST_RATE_EVENT)); setCurrency(''); setAmount(''); setInputAmount(''); setOutputAmount(''); setSource(''); setMessage('Rate removed. Costs are no longer shown.'); } catch { setMessage('The rate could not be removed.'); } };
  const field = { minHeight: 36, border: '1px solid #b8c3d1', borderRadius: 6, background: '#fff', color: '#26303c', padding: '4px 8px', width: '100%', minWidth: 0 } as const;
  return <div className="assistant-cost-rate" aria-label="Cost reporting">
    <h4>Cost reporting</h4>
    <p>The provider reports tokens for each response, and some also report how many were input and how many were output. Type your own price and the app shows each task's cost from those reported tokens, rounded up to four decimals. The app has no built-in price, so with none entered it shows tokens only.</p>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>Currency</span><input aria-label="Cost currency" value={currency} maxLength={3} onChange={event => setCurrency(event.currentTarget.value)} style={field} /></label>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>Price per million tokens</span><input aria-label="Cost per million tokens" inputMode="decimal" value={amount} onChange={event => setAmount(event.currentTarget.value)} style={field} /></label>
    <p><small>Or, if your provider quotes separate prices, leave the line above empty and enter both of these. Tokens a provider did not split are priced at the higher of the two.</small></p>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>Input price per million tokens</span><input aria-label="Input price per million tokens" inputMode="decimal" value={inputAmount} onChange={event => setInputAmount(event.currentTarget.value)} style={field} /></label>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>Output price per million tokens</span><input aria-label="Output price per million tokens" inputMode="decimal" value={outputAmount} onChange={event => setOutputAmount(event.currentTarget.value)} style={field} /></label>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>Where this price comes from</span><input aria-label="Cost rate source" value={source} maxLength={300} onChange={event => setSource(event.currentTarget.value)} style={field} /></label>
    <button type="button" className="assistant-text-action" onClick={save}>Save cost rate</button>
    {saved && <button type="button" className="assistant-text-action" onClick={clear}>Remove cost rate</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}

/** X-14: how many times a provider outage is tried again on its own. Zero turns it off. */
function RetrySettings() {
  const [count, setCount] = useState(() => String(readRetryCount(typeof localStorage === 'undefined' ? null : localStorage)));
  const [message, setMessage] = useState('');
  const field = { minHeight: 36, border: '1px solid #b8c3d1', borderRadius: 6, background: '#fff', color: '#26303c', padding: '4px 8px', width: '100%', minWidth: 0 } as const;
  const commit = () => {
    try {
      const saved = saveRetryCount(localStorage, Number(count.trim()));
      setMessage(saved === 0 ? 'Automatic retries are off. A failed request stays failed until you send it again.'
        : `If the provider is unavailable the assistant tries again up to ${saved} time${saved === 1 ? '' : 's'}, waiting a few seconds each time and saying why. Applies to your next message.`);
    } catch { setMessage('Enter a whole number from 0 to 3.'); }
  };
  return <div className="assistant-retry-setting" aria-label="Automatic retries">
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}>
      <span>Automatic retries after a provider outage<small style={{ display: 'block' }}>Only when the provider reports a server error or the connection drops. A refusal, a rate limit or a stop is never retried. 0 to 3; 0 turns it off.</small></span>
      <input aria-label="Automatic retries after a provider outage" inputMode="numeric" value={count} onChange={event => setCount(event.currentTarget.value)} onBlur={commit} style={field} />
    </label>
    {message && <p role="status">{message}</p>}
  </div>;
}

/** X-11: a cap on the tokens the provider has reported for one task, checked before each further provider request. Separate from the estimated working-context limit above. */
function ReportedTokenCapSettings() {
  const [cap, setCap] = useState(() => { const saved = readReportedTokenCap(typeof localStorage === 'undefined' ? null : localStorage); return saved === null ? '' : String(saved); });
  const [message, setMessage] = useState('');
  const field = { minHeight: 36, border: '1px solid #b8c3d1', borderRadius: 6, background: '#fff', color: '#26303c', padding: '4px 8px', width: '100%', minWidth: 0 } as const;
  const commit = () => {
    const text = cap.trim();
    try {
      if (!text) { saveReportedTokenCap(localStorage, null); setMessage('No cap. Tasks are limited only by the settings above and your provider.'); return; }
      const saved = saveReportedTokenCap(localStorage, Number(text));
      setMessage(`A task stops before its next request once the provider has reported ${saved!.toLocaleString('en-US')} tokens for it. Applies to your next message.`);
    } catch { setMessage('Enter a whole number from 1,000 to 1,000,000,000, or leave it empty for no cap.'); }
  };
  return <div className="assistant-reported-cap" aria-label="Reported token cap">
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}>
      <span>Stop a task at this many reported tokens<small style={{ display: 'block' }}>Checked before each further request, using the tokens the provider has already reported for the task. Empty means no cap. 1,000 to 1,000,000,000.</small></span>
      <input aria-label="Reported token cap per task" inputMode="numeric" value={cap} onChange={event => setCap(event.currentTarget.value)} onBlur={commit} style={field} />
    </label>
    {message && <p role="status">{message}</p>}
  </div>;
}

const desktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
type ProviderStatus = { model: string; configured: boolean; message: string };

/** Desktop only: the key is saved by the native app in its own config folder and never read back. */
function MinimaxKeySettings({ busy }: { busy: boolean }) {
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [message, setMessage] = useState('');
  const call = async <T,>(command: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(command, args);
  useEffect(() => { call<ProviderStatus>('xray_minimax_status').then(value => { setStatus(value); setModel(value.model); }).catch(() => setMessage('MiniMax status unavailable.')); }, []);
  const save = async (nextKey: string) => {
    try { const next = await call<ProviderStatus>('xray_configure_minimax', { key: nextKey, model }); setStatus(next); setKey(''); setMessage(nextKey ? 'MiniMax key saved on this device.' : 'MiniMax key removed.'); }
    catch (error) { setMessage(typeof error === 'string' ? error : error instanceof Error ? error.message : 'MiniMax settings could not be saved.'); }
  };
  return <fieldset className="assistant-execution-settings" disabled={busy}>
    <legend>MiniMax on this computer</legend>
    <p>{status ? status.message : 'Checking MiniMax configuration…'}</p>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>MiniMax API key</span>
      <input aria-label="MiniMax API key" type="password" autoComplete="off" value={key} placeholder={status?.configured ? 'Saved (hidden). Paste a new key to replace it.' : 'Paste your MiniMax API key'}
        onChange={event => setKey(event.currentTarget.value)} style={{ minHeight: 36, border: '1px solid #b8c3d1', borderRadius: 6, background: '#fff', color: '#26303c', padding: '4px 8px' }} /></label>
    <label style={{ display: 'grid', gap: 4, marginBottom: 8 }}><span>Model</span>
      <input aria-label="MiniMax model" value={model} onChange={event => setModel(event.currentTarget.value)} placeholder="MiniMax-M3"
        style={{ minHeight: 36, border: '1px solid #b8c3d1', borderRadius: 6, background: '#fff', color: '#26303c', padding: '4px 8px' }} /></label>
    <button type="button" className="assistant-text-action" disabled={!key.trim()} onClick={() => void save(key)}>Save MiniMax key</button>
    {status?.configured && <button type="button" className="assistant-text-action" onClick={() => void save('')}>Remove saved key</button>}
    {message && <p role="status">{message}</p>}
  </fieldset>;
}
