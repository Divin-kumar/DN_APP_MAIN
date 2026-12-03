import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = 'android/app/src/main';
const path = join(root, 'AndroidManifest.xml');
let manifest = readFileSync(path, 'utf8');
if (!manifest.includes('xmlns:tools=')) {
  manifest = manifest.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
}
for (const permission of ['INTERNET', 'ACCESS_NETWORK_STATE', 'REQUEST_INSTALL_PACKAGES']) {
  const tag = 'android.permission.' + permission;
  manifest = manifest.replace(new RegExp('<uses-permission\\b[^>]*android:name="' + tag.replaceAll('.', '\\.') + '"[^>]*\\/>', 'g'), '');
  manifest = manifest.replace('</manifest>', '    <uses-permission android:name="' + tag + '" />\n</manifest>');
}
manifest = manifest.replace(/android:allowBackup="[^"]+"/, 'android:allowBackup="false"');
if (!manifest.includes('android:allowBackup="false"')) throw new Error('Android backup setting could not be secured');
if (!manifest.includes('android:name=".DnUpdateFileProvider"')) manifest = manifest.replace('</application>', [
  '    <provider android:name=".DnUpdateFileProvider" android:authorities="${applicationId}.dnupdates"',
  '        android:exported="false" android:grantUriPermissions="true">',
  '        <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/dn_update_paths" />',
  '    </provider>',
  '</application>'
].join('\n'));
writeFileSync(path, manifest);

const packageDir = join(root, 'java/com/dn/offline');
mkdirSync(packageDir, { recursive: true });
for (const name of ['DnUpdaterPlugin.java', 'DnUpdateFileProvider.java']) {
  copyFileSync('native/android/' + name, join(packageDir, name));
}
writeFileSync(join(packageDir, 'MainActivity.java'), 'package com.dn.offline;\n\nimport android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {\n    @Override public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(DnUpdaterPlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n}\n');
mkdirSync(join(root, 'res/xml'), { recursive: true });
copyFileSync('native/android/dn_update_paths.xml', join(root, 'res/xml/dn_update_paths.xml'));

const gradlePath = 'android/app/build.gradle';
const code = Number(process.env.DN_ANDROID_VERSION_CODE || '1001');
if (!Number.isSafeInteger(code) || code < 2 || code > 2100000000) throw new Error('Invalid Android version code');
const base = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(base)) throw new Error('Invalid base version');
let gradle = readFileSync(gradlePath, 'utf8');
if (!/\bversionCode\s+\d+/.test(gradle) || !/\bversionName\s+["'][^"']+["']/.test(gradle)) throw new Error('Unexpected Gradle template');
gradle = gradle.replace(/\bversionCode\s+\d+/, 'versionCode ' + code)
  .replace(/\bversionName\s+["'][^"']+["']/, 'versionName "' + base + '-android.' + code + '"');
// A permanent build installs alongside every previously distributed debug prototype.
if (!gradle.includes('applicationIdSuffix ".stable"')) {
  if (!/\brelease\s*\{/.test(gradle)) throw new Error('Missing release build type');
  gradle = gradle.replace(/\brelease\s*\{/, 'release {\n            applicationIdSuffix ".stable"');
}
writeFileSync(gradlePath, gradle);

// The WebView only needs bundled assets and its local origin. Network requests
// for updates are made by the native plugin, not by the record workspace.
const htmlPath = join(root, 'assets/public/index.html');
let html = readFileSync(htmlPath, 'utf8');
if (!html.includes('<head>')) throw new Error('Unexpected bundled index');
const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'self'";
html = html.replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">');
writeFileSync(htmlPath, html);
console.log('Android native updater and version ' + code + ' prepared.');
