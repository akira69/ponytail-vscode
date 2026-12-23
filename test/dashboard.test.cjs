const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright-core');
const bundled = require('./bundled.cjs');
const { reportHtml } = bundled('src/page.ts');
const { copilotUsage } = bundled('src/copilot.ts');

function board(now, start, size = 1) {
  const lines = Array.from({length:size}, (_,i) => JSON.stringify({
    traceId:'trace'+i, spanId:'chat', startTime:Date.parse(start), endTime:Date.parse(start)+1000,
    attributes:{'gen_ai.operation.name':'chat','gen_ai.usage.input_tokens':10,'gen_ai.usage.output_tokens':5},
  }));
  return {kind:'board', now:Date.parse(now), ...copilotUsage(lines.join('\n'))};
}

test('Sessions renders offline and refreshes in the viewer calendar', async t => {
  const browser = await chromium.launch(process.env.CHROME_BIN
    ? { executablePath:process.env.CHROME_BIN } : { channel:'chrome' });
  t.after(() => browser.close());
  const errors = [];
  async function open(report, embedded = false) {
    const page = await browser.newPage({offline:true, timezoneId:'America/New_York'});
    page.setDefaultTimeout(4000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url())) errors.push(request.url()); });
    await page.setContent(reportHtml(process.cwd(), report, embedded));
    return page;
  }

  const spring = board('2026-03-09T04:30Z','2026-03-08T18:00Z');
  const fall = board('2026-11-02T04:30Z','2026-11-01T14:00Z');
  for (const [snapshot, day] of [[spring,'Mar 8'],[fall,'Nov 1']]) {
    const page = await open(snapshot);
    await page.click('[data-period="7"]');
    assert.equal(await page.innerText('#count'),'1');
    const cells = await page.locator('#heat title').allTextContents();
    assert.equal(cells.filter(s => s.startsWith(day+':')).length,1);
    assert.equal(await page.innerText('#h-active'),'1');
    await page.close();
  }

  const data = board('2026-03-09T01:30Z','2026-03-09T01:10Z',101);
  const dashboard = await open({kind:'dashboard',board:data,
    debt:{kind:'debt',workspace:'demo',ledger:{rows:[],scanned:0}}});
  await dashboard.click('[data-view="board"]');
  assert.match(await dashboard.textContent('.foot-text'),/2026-03-08/);
  assert.match(await dashboard.innerText('#rows'),/Mar 8, 21:10/);
  assert.equal(await dashboard.innerText('#count'),'101');
  assert.equal(await dashboard.locator('#rows tr').count(),100);
  await dashboard.fill('#q','Session 101');
  assert.equal(await dashboard.innerText('#count'),'1');
  await dashboard.fill('#q','');
  await dashboard.click('#pt-more');
  assert.equal(await dashboard.locator('#rows tr').count(),101);
  assert.equal(await dashboard.locator('#pt-more').isVisible(),false);

  const project = await open({...spring,scope:'project',tasks:[]});
  assert.match(await project.innerText('#pt-source'),/^Current project/);
  assert.match(await project.innerText('#rows'),/No completed calls matched/);
  assert.equal(await project.locator('#scope').count(),0);
  await project.close();
  const live = await open({...spring,tasks:[]},true);
  assert.match(await live.innerText('#rows'),/Waiting for completed Copilot/);
  await live.click('[data-period="7"]');
  await live.evaluate(update => window.dispatchEvent(new MessageEvent('message',{data:update})),data);
  assert.equal(await live.innerText('#count'),'101');
  assert.equal(await live.innerText('[data-period].on'),'7d');
  await live.click('[data-metric="tokens"]');
  assert.equal(await live.innerText('#chart-total'),'1.5k');
  await live.fill('#q','missing');
  assert.match(await live.innerText('#rows'),/No session matches/);
  assert.deepEqual(errors,[]);
});
