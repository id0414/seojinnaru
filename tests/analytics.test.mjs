import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const script = await readFile(new URL('../assets/analytics.js', import.meta.url), 'utf8');
function simulate(disabled = false) {
  const callbacks = {}, scripts = [];
  const context = {
    window: {}, localStorage: { getItem: () => disabled ? '1' : null },
    document: { createElement: () => ({}), head: { appendChild: (script) => scripts.push(script) },
      addEventListener: (name, fn) => { callbacks[name] = fn; } },
    location: { pathname: '/' }, Date
  };
  vm.runInNewContext(script, context);
  return { context, callbacks, scripts };
}
test('GA4: 두 페이지에서 동일한 측정 스크립트를 한 번 로드한다', async () => {
  for (const f of ['index.html', 'performances/index.html']) {
    const html = await readFile(new URL('../' + f, import.meta.url), 'utf8');
    assert.equal((html.match(/src="\/assets\/analytics\.js"/g) || []).length, 1);
    assert.match(html, /data-analytics-toggle/);
  }
});
test('GA4: 광고 신호를 끄고 이벤트 이름과 페이지 유형만 전송한다', () => {
  const { context, callbacks, scripts } = simulate();
  assert.match(scripts[0].src, /G-PYM4YJFF8S$/);
  const data = context.window.dataLayer;
  assert.equal(data[2][0], 'config');
  assert.equal(data[2][2].allow_google_signals, false);
  assert.equal(data[2][2].allow_ad_personalization_signals, false);
  callbacks.click({ target: { closest: (selector) => selector === '.news-btn' } });
  assert.equal(data[3][1], 'news_open');
  assert.equal(data[3][2].page_type, 'home');
  assert.deepEqual(Object.keys(data[3][2]), ['page_type']);
});
test('GA4: 사용자가 통계 수집을 끄면 태그를 로드하거나 클릭을 기록하지 않는다', () => {
  const { context, callbacks, scripts } = simulate(true);
  assert.equal(scripts.length, 0);
  assert.equal(context.window['ga-disable-G-PYM4YJFF8S'], true);
  callbacks.click({ target: { closest: () => true } });
  assert.equal(context.window.dataLayer.length, 0);
});
