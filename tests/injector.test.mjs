import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildClientBundle, TEARDOWN_EXPRESSION } from '../src/injector.mjs';
import { isEligibleAntigravityPage } from '../src/cdp-client.mjs';

test('client bundle compiles as valid JS with zero syntax errors and isolated namespaces', () => {
  const bundle = buildClientBundle();
  assert.ok(bundle.length > 5000);
  // Compile in V8 VM to guarantee valid syntax
  assert.doesNotThrow(() => new vm.Script(bundle, { filename: 'chat-annotator-bundle.js' }));
  assert.doesNotThrow(() => new vm.Script(TEARDOWN_EXPRESSION, { filename: 'teardown.js' }));
  // Verify complete namespace isolation from obsidian-prism
  assert.ok(!bundle.includes('__agPrism'));
  assert.ok(!bundle.includes('ag-stream-f'));
  assert.ok(bundle.includes('ag-ann-hl-marker-amber'));
  assert.ok(bundle.includes('ag-ann-hl-watercolor-amber'));
  assert.ok(bundle.includes('ag-ann-hl-marker-violet'));
  assert.ok(bundle.includes('ag-ann-hl-underline-amber'));
  assert.ok(bundle.includes('ag-ann-hl-underline-orange'));
  assert.ok(bundle.includes('ag-ann-hl-wavy-amber'));
  assert.ok(bundle.includes('ag-ann-hl-wavy-lime'));
  assert.ok(bundle.includes('ag-ann-hl-watercolor-slate'));
  assert.ok(bundle.includes('ag-chat-annotator-paint-layer'));
  assert.ok(bundle.includes('__agChatAnnotatorRpc'));
});

test('target filter accepts Antigravity main pages and rejects devtools/iframes/plugins/external sites', () => {
  assert.equal(
    isEligibleAntigravityPage({
      type: 'page',
      title: 'Antigravity',
      url: 'https://127.0.0.1:49123/c/abc',
      webSocketDebuggerUrl: 'ws://127.0.0.1:1234/devtools/page/1',
    }),
    true
  );
  assert.equal(
    isEligibleAntigravityPage({
      type: 'page',
      title: 'Antigravity',
      url: 'app://antigravity/index.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:1234/devtools/page/2',
    }),
    true
  );
  assert.equal(
    isEligibleAntigravityPage({
      type: 'page',
      title: 'DevTools',
      url: 'devtools://devtools/bundled/inspector.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:1234/devtools/page/3',
    }),
    false
  );
  assert.equal(
    isEligibleAntigravityPage({
      type: 'page',
      title: 'Swarm',
      url: 'plugin://swarm--swarm_board-1/',
      webSocketDebuggerUrl: 'ws://127.0.0.1:1234/devtools/page/4',
    }),
    false
  );
  assert.equal(
    isEligibleAntigravityPage({
      type: 'page',
      title: 'Google',
      url: 'https://google.com/',
      webSocketDebuggerUrl: 'ws://127.0.0.1:1234/devtools/page/5',
    }),
    false
  );
});
