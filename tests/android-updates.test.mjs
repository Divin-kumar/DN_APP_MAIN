import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { androidUpdater, readUpdatePreferences, saveUpdatePreferences } from '../src/utils/androidUpdates.js';

test('preferences default to automatic checks and Wi-Fi-only downloads', () => {
  const original = globalThis.localStorage;
  const records = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value),
  } });
  try {
    assert.deepEqual(readUpdatePreferences(), { auto: true, wifiOnly: true });
    saveUpdatePreferences({ auto: false, wifiOnly: true });
    assert.deepEqual(readUpdatePreferences(), { auto: false, wifiOnly: true });
    records.set('dn_android_update_preferences', 'not json');
    assert.deepEqual(readUpdatePreferences(), { auto: true, wifiOnly: true });
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: original });
  }
});

test('web mode has no native updater without a Capacitor plugin', () => {
  const original = globalThis.Capacitor;
  try {
    delete globalThis.Capacitor;
    assert.equal(androidUpdater(), null);
    const plugin = { check: async () => ({ available: false }) };
    globalThis.Capacitor = { Plugins: { DnUpdater: plugin } };
    assert.equal(androidUpdater(), plugin);
  } finally { globalThis.Capacitor = original; }
});

test('native staging adds restricted provider, version, permissions and local WebView CSP', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'dn-updater-'));
  const app = join(cwd, 'android/app');
  const root = join(app, 'src/main');
  try {
    mkdirSync(join(root, 'assets/public'), { recursive: true });
    mkdirSync(join(cwd, 'native'), { recursive: true });
    cpSync(resolve('native/android'), join(cwd, 'native/android'), { recursive: true });
    writeFileSync(join(cwd, 'package.json'), '{"version":"2.3.14"}');
    writeFileSync(join(root, 'AndroidManifest.xml'), '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:allowBackup="true"></application><uses-permission android:name="android.permission.INTERNET" /></manifest>');
    writeFileSync(join(root, 'assets/public/index.html'), '<html><head></head><body></body></html>');
    writeFileSync(join(app, 'build.gradle'), 'versionCode 1\nversionName "1.0"\nbuildTypes { release { } }\n');
    const result = spawnSync(process.execPath, [resolve('scripts/prepare-android-prototype.mjs')], {
      cwd, env: { ...process.env, DN_ANDROID_VERSION_CODE: '1015' }, encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const manifest = readFileSync(join(root, 'AndroidManifest.xml'), 'utf8');
    assert.match(manifest, /android:allowBackup="false"/);
    assert.match(manifest, /android:exported="false"/);
    assert.match(manifest, /android.permission.REQUEST_INSTALL_PACKAGES/);
    assert.equal((manifest.match(/android.permission.INTERNET/g) || []).length, 1);
    assert.match(manifest, /[$][{]applicationId[}]\.dnupdates/);
    const gradle = readFileSync(join(app, 'build.gradle'), 'utf8');
    assert.match(gradle, /versionCode 1015/);
    assert.match(gradle, /release \{\s*applicationIdSuffix "\.stable"/);
    assert.match(readFileSync(join(root, 'assets/public/index.html'), 'utf8'), /connect-src 'self'/);
    assert.match(readFileSync(join(root, 'java/com/dn/offline/MainActivity.java'), 'utf8'), /registerPlugin\(DnUpdaterPlugin.class\)/);
    assert.match(readFileSync(join(root, 'res/xml/dn_update_paths.xml'), 'utf8'), /path="dn-updates\/"/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
