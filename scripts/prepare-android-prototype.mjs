import { readFileSync, writeFileSync } from 'node:fs';

const path = 'android/app/src/main/AndroidManifest.xml';
let manifest = readFileSync(path, 'utf8');
if (!manifest.includes('xmlns:tools=')) {
  manifest = manifest.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
}
manifest = manifest.replace(/<uses-permission\b[^>]*android:name="android\.permission\.INTERNET"[^>]*\/>/g, '');
manifest = manifest.replace('</manifest>', '    <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />\n</manifest>');
manifest = manifest.replace(/android:allowBackup="[^"]+"/, 'android:allowBackup="false"');
if (!manifest.includes('android:allowBackup="false"')) throw new Error('Android backup setting could not be secured');
writeFileSync(path, manifest);
console.log('Android prototype: remove INTERNET permission; disable automatic platform backup.');
