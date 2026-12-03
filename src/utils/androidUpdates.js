export const androidProfileLabel = import.meta.env?.VITE_DN_ANDROID_BASELINE === '1' ? 'My DN' : 'DN';

const KEY = 'dn_android_update_preferences';
const LAST_CHECK = 'dn_android_update_last_check';
const INTERVAL = 6 * 60 * 60 * 1000;
let checking = false;
let lastAttempt = 0;

export function androidUpdater() {
  return globalThis.Capacitor?.Plugins?.DnUpdater || null;
}
export function readUpdatePreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { auto: stored.auto !== false, wifiOnly: stored.wifiOnly !== false };
  } catch { return { auto: true, wifiOnly: true }; }
}
export function saveUpdatePreferences(value) {
  localStorage.setItem(KEY, JSON.stringify({ auto: !!value.auto, wifiOnly: !!value.wifiOnly }));
}
export function startAndroidUpdateChecks(notify) {
  const check = async () => {
    const plugin = androidUpdater();
    if (!plugin || checking || !readUpdatePreferences().auto || document.hidden || !navigator.onLine) return;
    let previous = 0;
    try { previous = Number(localStorage.getItem(LAST_CHECK)) || 0; } catch { /* allow a check */ }
    const now = Date.now();
    if (now - previous < INTERVAL || now - lastAttempt < 15 * 60 * 1000) return;
    lastAttempt = now;
    checking = true;
    try {
      const result = await plugin.check();
      try { localStorage.setItem(LAST_CHECK, String(Date.now())); } catch { /* no persistence */ }
      if (result.available) notify(result);
    } catch { /* Offline or unavailable release service must never block the workspace. */ }
    finally { checking = false; }
  };
  const timer = window.setInterval(check, 15 * 60 * 1000);
  const initial = window.setTimeout(check, 2000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  return () => {
    window.clearInterval(timer); window.clearTimeout(initial);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('online', check);
  };
}
