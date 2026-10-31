// Supplemental look-only MVA at context close; copied acceptance harness stays byte-identical.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const injection = readFileSync('C:/Users/danie/.agents/skills/multi-view-audit/inject.js', 'utf8');
const destination = process.env.WAVE43_PROOF_DIR;
if (!destination) throw new Error('WAVE43_PROOF_DIR required');
const records = [];
let sequence = 0;
const originalLaunch = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
  const browser = await originalLaunch(...args);
  const originalContext = browser.newContext.bind(browser);
  browser.newContext = async (...contextArgs) => {
    const context = await originalContext(...contextArgs);
    const close = context.close.bind(context);
    context.close = async (...closeArgs) => {
      const record = { context: ++sequence, views: [] };
      try {
        for (const page of context.pages()) {
          if (page.isClosed() || !page.url().startsWith('http://127.0.0.1:')) continue;
          await page.evaluate(injection);
          for (const device of ['phone', 'tablet']) {
            await page.evaluate(device => { window.__mva[device](); window.__mva.moveTo(10, 35); }, device);
            await page.waitForFunction(() => !!document.querySelector('#__multi_view_audit iframe')?.contentDocument?.body, null, { timeout: 10000 }).catch(() => {});
            const state = await page.evaluate(() => ({ frame: window.__mva.state(), frames: [...document.querySelectorAll('iframe')].map(f => ({ id: f.id, text: f.contentDocument?.body?.innerText?.slice(0, 1400), viewport: f.contentWindow?.innerWidth })) }));
            const file = join(destination, 'runs', `mva-${page.viewportSize()?.width}-${record.context}-${device}.png`);
            mkdirSync(dirname(file), { recursive: true });
            await page.screenshot({ path: file });
            record.views.push({ device, file, state });
          }
          await page.evaluate(() => window.__mva.close());
        }
      } catch (error) { record.error = String(error); }
      finally {
        records.push(record);
        writeFileSync(join(destination, 'browser', 'mva-supplement.json'), JSON.stringify(records, null, 2));
        return close(...closeArgs);
      }
    };
    return context;
  };
  return browser;
};
