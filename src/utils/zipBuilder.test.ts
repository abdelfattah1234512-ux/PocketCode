import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZipFromFiles } from './zipBuilder';

test('buildZipFromFiles creates a valid ZIP blob with file signatures', async () => {
  const files = [
    {
      id: '1',
      path: 'index.html',
      name: 'index.html',
      kind: 'text' as const,
      language: 'html' as const,
      content: '<h1>Hello World</h1>',
      size: 20,
      updatedAt: Date.now(),
    },
    {
      id: '2',
      path: 'styles.css',
      name: 'styles.css',
      kind: 'text' as const,
      language: 'css' as const,
      content: 'body { margin: 0; }',
      size: 18,
      updatedAt: Date.now(),
    },
  ];

  const blob = buildZipFromFiles(files);
  assert.ok(blob);
  assert.strictEqual(blob.type, 'application/zip');
  assert.ok(blob.size > 0);

  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  // PKZip header signature: 0x50 0x4B 0x03 0x04 ('PK\x03\x04')
  assert.strictEqual(bytes[0], 0x50);
  assert.strictEqual(bytes[1], 0x4b);
  assert.strictEqual(bytes[2], 0x03);
  assert.strictEqual(bytes[3], 0x04);
});
