import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bullets, apply, applyBeta } from './sync-releases.mjs';

const base = { id: 'x', type: 'app', repo: 'o/x', apk: 'x.apk', version: '1.0.0', whatsNew: 'قديم', url: 'old' };

test('bullets: takes • and - lines, max 4, strips markers', () => {
  const body = 'عنوان\n\n• أ\n- ب\n* **ج**\nنص\n• د\n• هـ';
  assert.deepEqual(bullets(body), ['أ', 'ب', 'ج', 'د']);
});

test('apply: release with apk enables download and updates version/notes', () => {
  const p = apply({ ...base, available: false }, { tag_name: 'v1.2.0', body: '• جديد', assets: [{ name: 'x.apk' }] });
  assert.equal(p.version, '1.2.0');
  assert.equal(p.available, undefined);
  assert.deepEqual(p.whatsNew, ['جديد']);
  assert.equal(p.url, 'https://github.com/o/x/releases/latest/download/x.apk');
});

test('apply: release without the apk keeps button disabled', () => {
  const p = apply(base, { tag_name: 'v2.0.0', body: '', assets: [{ name: 'x-2.0.0.apk' }] });
  assert.equal(p.available, false);
  assert.equal(p.whatsNew, 'قديم');
});

test('apply: no release disables download', () => {
  assert.equal(apply(base, null).available, false);
});

test('bullets: skips GitHub auto-generated PR lines', () => {
  const body = '• جديد\n## What\'s Changed\n* إصلاح by @u in https://github.com/o/x/pull/4';
  assert.deepEqual(bullets(body), ['جديد']);
});

test('bullets: top-level only, drops header colon and fixes', () => {
  const body = '• أدوات الوسائط:\n   • تحويل الصيغة\n• إصلاح: خطأ\n• المكتبة';
  assert.deepEqual(bullets(body), ['أدوات الوسائط', 'المكتبة']);
});

test('bullets: long item is shortened at a sentence end', () => {
  const long = 'جملة أولى قصيرة نوعاً ما وفيها كلام كافٍ لتجاوز الحد الأدنى. ' + 'كلام '.repeat(40);
  const [b] = bullets('• ' + long);
  assert.ok(b.length <= 141, b.length);
  assert.ok(b.endsWith('…'));
});

test('apply: manual whatsNew is kept for its version, replaced by a newer one', () => {
  const manual = { ...base, version: '1.2.0', whatsNew: ['يدوي'], whatsNewFor: '1.2.0' };
  const same = apply(manual, { tag_name: 'v1.2.0', body: '• تلقائي', assets: [{ name: 'x.apk' }] });
  assert.deepEqual(same.whatsNew, ['يدوي']);
  const newer = apply(manual, { tag_name: 'v1.3.0', body: '• تلقائي', assets: [{ name: 'x.apk' }] });
  assert.deepEqual(newer.whatsNew, ['تلقائي']);
  assert.equal(newer.whatsNewFor, undefined);
});

test('apply: apkPattern picks the matching asset and records the release date', () => {
  const p = apply({ ...base, apk: undefined, apkPattern: '^x-.*-arm64-v8a\\.apk$' }, {
    tag_name: 'v1.1.0', body: '', published_at: '2026-11-26T10:00:00Z',
    assets: [
      { name: 'x-1.1.0-armeabi-v7a.apk', browser_download_url: 'u/v7a' },
      { name: 'x-1.1.0-arm64-v8a.apk', browser_download_url: 'u/arm64' },
    ],
  });
  assert.equal(p.url, 'u/arm64');
  assert.equal(p.available, undefined);
  assert.equal(p.updated, '2026-11-26');
});

test('apply: first release with an APK promotes an in-development app', () => {
  const p = apply({ ...base, status: 'dev', available: false, whatsNew: 'التطبيق قيد التطوير' },
    { tag_name: 'v1.0.0', body: '• أول إصدار', assets: [{ name: 'x.apk' }] });
  assert.equal(p.status, undefined);
  assert.equal(p.available, undefined);
  assert.deepEqual(p.whatsNew, ['أول إصدار']);
});

test('apply: release without the APK keeps the app in development', () => {
  const p = apply({ ...base, status: 'dev' }, { tag_name: 'v1.0.0', body: '', assets: [] });
  assert.equal(p.status, 'dev');
  assert.equal(p.available, false);
});

const betaApp = { ...base, status: 'dev', available: false, betaDir: 'dist', betaPattern: '^x-.*\\.apk$', note: 'تجريبي' };

test('applyBeta: picks the newest APK numerically and ignores other files', () => {
  const p = applyBeta(betaApp, ['x-1.10.0-beta1.apk', 'x-1.9.0-beta2.apk', 'x-1.11.0-beta1.apk.sha256'].map((name) => ({ name })));
  assert.deepEqual(p.beta, { version: '1.10.0-beta1', url: 'https://github.com/o/x/raw/HEAD/dist/x-1.10.0-beta1.apk' });
  assert.equal(p.version, '1.10.0');
});

test('applyBeta: folder gone removes the beta link; a real release drops beta fields', () => {
  assert.equal(applyBeta({ ...betaApp, beta: { version: '1', url: 'u' } }, null).beta, undefined);
  const p = applyBeta({ ...betaApp, status: undefined, beta: { version: '1', url: 'u' } }, []);
  assert.equal(p.beta, undefined);
  assert.equal(p.note, undefined);
});

test('siraj pattern: debug and unsigned builds are never published', async () => {
  const { readFile } = await import('node:fs/promises');
  const data = JSON.parse(await readFile(new URL('../projects.json', import.meta.url), 'utf8'));
  const re = new RegExp(data.projects.find((p) => p.id === 'siraj').apkPattern);
  assert.deepEqual(['siraj.apk', 'siraj-0.11.0.apk', 'siraj-debug.apk', 'siraj-unsigned.apk'].map((n) => re.test(n)), [true, true, false, false]);
});
