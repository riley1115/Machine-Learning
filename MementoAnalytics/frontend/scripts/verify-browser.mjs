import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const base = process.env.MEMENTO_URL || 'http://127.0.0.1:5177';
const browser = process.env.CHROME_BINARY || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'chromium');
const profile = await mkdtemp(join(tmpdir(), 'memento-chrome-'));
const captures = await mkdtemp(join(tmpdir(), 'memento-screenshots-'));
const chrome = spawn(browser, ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
  '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
let launchError;
chrome.on('error', (error) => { launchError = error; });
let socket;

async function until(check, description) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (launchError) throw launchError;
    const value = await check();
    if (value) return value;
    await setTimeout(125);
  }
  throw new Error('Timed out waiting for ' + description);
}

function matches(rect, expected) {
  for (const [index, value] of expected.entries()) {
    assert.ok(Math.abs(rect[index] - value) < 1, `Expected rect ${expected}, received ${rect}`);
  }
}

try {
  const endpoint = await until(async () => {
    const path = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    if (!path) return null;
    const pages = await fetch('http://127.0.0.1:' + path.split('\n')[0] + '/json/list').then((response) => response.json());
    return pages.find((page) => page.type === 'page')?.webSocketDebuggerUrl;
  }, 'Chrome DevTools');
  socket = new WebSocket(endpoint);
  await once(socket, 'open');
  const calls = new Map();
  const runtimeErrors = [];
  let requestId = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.text);
    const callback = calls.get(message.id);
    if (callback) {
      calls.delete(message.id);
      if (message.error) callback.reject(new Error(message.error.message));
      else callback.resolve(message.result);
    }
  });
  function send(method, params = {}) {
    const id = ++requestId;
    const result = new Promise((resolve, reject) => calls.set(id, { resolve, reject }));
    socket.send(JSON.stringify({ id, method, params }));
    return result;
  }
  async function evaluate(expression) {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result.value;
  }
  async function screenshot(name) {
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(join(captures, name), Buffer.from(data, 'base64'));
  }
  async function visit(path) {
    const frame = await send('Page.navigate', { url: base + path });
    assert.ok(!frame.errorText, frame.errorText);
    await until(() => evaluate(`Boolean(document.querySelector('.recharts-line-curve') && !document.querySelector('.page-state'))`), 'live dashboard with revenue');
    await evaluate('document.fonts.ready.then(() => true)');
  }

  await send('Page.enable');
  await send('Runtime.enable');
  const report = await fetch(base + '/api/analytics').then((response) => response.json());
  assert.equal(report.source, 'demo');
  assert.ok(report.review_enabled);
  assert.ok(report.kpi.revenue_centavos > 0 && report.kpi.paid_sessions > 0);

  await send('Emulation.setDeviceMetricsOverride', { width: 1282, height: 832, deviceScaleFactor: 1, mobile: false });
  await visit('/');
  const desktop = await evaluate(`(() => {
    const rect = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return [r.x,r.y,r.width,r.height] };
    return { sidebar: rect('.sidebar'), metric: rect('.metric'), trend: rect('.trend-card'),
      peak: rect('.peak-card'), cash: rect('.cash-card'), route: location.pathname, width: document.documentElement.scrollWidth,
      assets: Array.from(document.images, image => [image.complete && image.naturalWidth > 0, image.width, image.height]),
      svg: document.querySelectorAll('.recharts-wrapper svg.recharts-surface').length,
      revenue: document.querySelector('.metric dd').textContent,
      heading: document.querySelector('h1').textContent,
      demo: document.querySelector('.footnote').textContent };
  })()`);
  assert.equal(desktop.route, '/analytics');
  assert.equal(desktop.width, 1282);
  assert.equal(desktop.heading, 'Anomaly Detection');
  assert.match(desktop.demo, /Demo data/);
  assert.equal(desktop.revenue, new Intl.NumberFormat('en-PH', {
    style: 'currency', currency: 'PHP', currencyDisplay: 'narrowSymbol',
  }).format(report.kpi.revenue_centavos / 100));
  matches(desktop.sidebar, [0, 0, 220, 832]);
  matches(desktop.metric, [244, 134, 241.5, 106]);
  matches(desktop.trend, [244, 259, 626, 238]);
  matches(desktop.peak, [886, 259, 372, 238]);
  matches(desktop.cash, [244, 516, 1014, 231]);
  assert.equal(desktop.svg, 4);
  assert.equal(desktop.assets.length, 10);
  assert.ok(desktop.assets.every(([loaded]) => loaded));
  assert.deepEqual(desktop.assets.map(([, w, h]) => [w, h]), [
    [36, 36], [16, 16], [16, 16], [16, 16], [16, 16], [16, 16], [16, 16], [16, 16], [14, 14], [12, 12],
  ]);
  await screenshot('desktop-1282x832.png');

  await evaluate(`Array.from(document.querySelectorAll('.cash-table tbody tr'))
    .find(row => row.textContent.includes('Awaiting cash count')).querySelector('button').click()`);
  await until(() => evaluate(`document.querySelector('dialog[open]')?.textContent.includes('Opening float')`), 'cash breakdown');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(() => evaluate(`!document.querySelector('dialog[open]')`), 'Escape to close dialog');

  await evaluate(`(() => {
    document.querySelector('.filter-menu summary').click();
    const form = document.querySelector('.filter-popover');
    form.elements.booth.value = 'b1';
    form.elements.event.value = 'weekend';
    form.requestSubmit();
  })()`);
  await until(() => evaluate(`location.search.includes('booth=b1') && location.search.includes('event=weekend')
    && !document.querySelector('.page-state') && document.querySelectorAll('.cash-table tbody tr').length > 0
    && Array.from(document.querySelectorAll('.cash-table tbody tr button')).every(button => button.textContent === 'Booth 01')`), 'booth and event filtering');

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await visit('/analytics');
  const mobile = await evaluate(`(() => {
    const trend = document.querySelector('.trend-card').getBoundingClientRect();
    const peak = document.querySelector('.peak-card').getBoundingClientRect();
    const table = document.querySelector('.cash-table');
    return { width: document.documentElement.scrollWidth, viewport: innerWidth,
      stacked: peak.y > trend.bottom, tableScrollable: table.scrollWidth > table.clientWidth };
  })()`);
  assert.deepEqual(mobile, { width: 390, viewport: 390, stacked: true, tableScrollable: true });
  await screenshot('mobile-390x844.png');
  assert.deepEqual(runtimeErrors, []);
  console.log('Chrome verified desktop geometry, ten Figma assets, live data, filters, keyboard dialog, and mobile overflow.');
  console.log('Screenshots: ' + captures);
} finally {
  socket?.close();
  if (chrome.pid && chrome.exitCode === null) {
    const exited = once(chrome, 'exit');
    chrome.kill();
    await exited;
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
}
