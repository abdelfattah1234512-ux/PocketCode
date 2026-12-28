import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtmlAttribute,
  buildSandboxedPreviewWrapperHtml,
} from './previewBridge.ts';
import { unregisterLegacyPreviewServiceWorkers } from './pwaRegistration.ts';

describe('escapeHtmlAttribute', () => {
  it('escapes all HTML attribute breakout characters', () => {
    const payload = `"><script>alert('xss')</script>&foo="bar"`;
    const escaped = escapeHtmlAttribute(payload);
    assert.equal(
      escaped,
      '&quot;&gt;&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;&amp;foo=&quot;bar&quot;'
    );
    assert.ok(!escaped.includes('<'));
    assert.ok(!escaped.includes('>'));
    assert.ok(!escaped.includes('"'));
    assert.ok(!escaped.includes("'"));
  });

  it('double-escapes existing HTML entities so srcdoc decodes faithfully', () => {
    const original = `<div data-x="&quot;hi&quot;">1 &lt; 2</div>`;
    const escaped = escapeHtmlAttribute(original);
    assert.ok(escaped.includes('&amp;quot;hi&amp;quot;'));
    assert.ok(escaped.includes('&amp;lt;'));
  });
});

describe('buildSandboxedPreviewWrapperHtml', () => {
  it('wraps user HTML inside a sandboxed srcdoc iframe without allow-same-origin', () => {
    const userHtml = `<!DOCTYPE html><html><body><h1>Hi</h1><script>document.write("ok")</script></body></html>`;
    const wrapper = buildSandboxedPreviewWrapperHtml(userHtml, 'My App');

    // Must have strict sandbox without allow-same-origin
    assert.ok(wrapper.includes('sandbox="allow-scripts allow-modals allow-forms"'));
    assert.ok(!wrapper.includes('allow-same-origin'));

    // Wrapper itself must contain zero <script> tags
    assert.ok(!/<script\b/i.test(wrapper));

    // User HTML must be escaped inside srcdoc
    assert.ok(wrapper.includes('srcdoc="'));
    assert.ok(!wrapper.includes(userHtml));
    assert.ok(wrapper.includes(escapeHtmlAttribute(userHtml)));
  });

  it('blocks attribute breakout payloads in both user HTML and title', () => {
    const evilTitle = `</title><script>alert(1)</script>`;
    const evilHtml = `"></iframe><script>fetch('/api/steal')</script><iframe src="`;
    const wrapper = buildSandboxedPreviewWrapperHtml(evilHtml, evilTitle);

    assert.ok(!/<script\b/i.test(wrapper));
    assert.equal((wrapper.match(/<iframe\b/gi) || []).length, 1);
    assert.equal((wrapper.match(/<\/iframe>/gi) || []).length, 1);
    assert.ok(wrapper.includes(`<title>${escapeHtmlAttribute(evilTitle)}</title>`));
    assert.ok(wrapper.includes(`title="${escapeHtmlAttribute(evilTitle)}"`));
    assert.ok(wrapper.includes(`srcdoc="${escapeHtmlAttribute(evilHtml)}"`));
  });
});

describe('unregisterLegacyPreviewServiceWorkers', () => {
  it('unregisters /__preview__/ and preview-sw-handler.js registrations while keeping root PWA SW', async () => {
    const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const calls: string[] = [];

    const mockRegs = [
      {
        scope: 'https://example.com/__preview__/',
        active: { scriptURL: 'https://example.com/preview-sw-handler.js' },
        unregister: async () => {
          calls.push('preview-scope');
          return true;
        },
      },
      {
        scope: 'https://example.com/legacy/',
        active: null,
        waiting: { scriptURL: 'https://example.com/preview-sw-handler.js' },
        installing: null,
        unregister: async () => {
          calls.push('preview-script');
          return true;
        },
      },
      {
        scope: 'https://example.com/',
        active: { scriptURL: 'https://example.com/sw.js' },
        unregister: async () => {
          calls.push('root-pwa');
          return true;
        },
      },
    ];

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        serviceWorker: {
          getRegistrations: async () => mockRegs,
        },
      },
    });

    try {
      const count = await unregisterLegacyPreviewServiceWorkers();
      assert.equal(count, 2);
      assert.deepEqual(calls, ['preview-scope', 'preview-script']);
    } finally {
      if (originalNavigator) {
        Object.defineProperty(globalThis, 'navigator', originalNavigator);
      } else {
        delete (globalThis as Record<string, unknown>).navigator;
      }
    }
  });
});
