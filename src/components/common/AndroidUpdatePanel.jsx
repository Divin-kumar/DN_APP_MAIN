import { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { androidUpdater, readUpdatePreferences, saveUpdatePreferences } from '../../utils/androidUpdates';

export default function AndroidUpdatePanel() {
  const [prefs, setPrefs] = useState(readUpdatePreferences);
  const [installed, setInstalled] = useState(null);
  const [update, setUpdate] = useState(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    const plugin = androidUpdater();
    if (!plugin) { setMessage('Native updater is unavailable in this build.'); return; }
    let active = true;
    let handle;
    Promise.resolve(plugin.getInfo()).then(value => { if (active) setInstalled(value); })
      .catch(() => { if (active) setMessage('Could not read the installed version.'); });
    Promise.resolve(plugin.addListener('progress', event => {
      if (active) setProgress(event.percent);
    })).then(value => { if (active) handle = value; else value?.remove(); }).catch(() => {});
    return () => { active = false; handle?.remove(); };
  }, []);
  const changePref = (key, value) => {
    const next = { ...prefs, [key]: value };
    try { saveUpdatePreferences(next); setPrefs(next); }
    catch { setMessage('Could not save update preferences.'); }
  };
  const check = async () => {
    const plugin = androidUpdater();
    if (!plugin || lock.current) return;
    lock.current = true; setBusy('check'); setMessage(''); setUpdate(null);
    try {
      const result = await plugin.check();
      setUpdate(result);
      if (result.available) setMessage('A new DN update is available.');
      else setMessage(result.published ? 'DN is up to date.' : 'No signed Android release has been published yet.');
    } catch (e) { setMessage(e?.message || 'Could not check for updates.'); }
    finally { lock.current = false; setBusy(''); }
  };
  const install = async () => {
    const plugin = androidUpdater();
    if (!plugin || !update?.available || lock.current) return;
    lock.current = true; setBusy('download'); setProgress(0); setMessage('');
    try {
      const result = await plugin.downloadAndInstall({ versionCode: update.versionCode, wifiOnly: prefs.wifiOnly });
      setMessage(result.status === 'permission' ? 'Allow installs from DN, return here, then tap Download & install again.' : 'Confirm the installation in Android. Your saved records stay in place when the signing key matches.');
    } catch (e) { setMessage(e?.message || 'Update could not be installed.'); }
    finally { lock.current = false; setBusy(''); }
  };
  return <section className="settings-section about-panel" aria-labelledby="dn-android-update-title">
    <div className="settings-section-heading">
      <span className="settings-accordion-icon"><RefreshCw size={18} /></span>
      <div><h3 id="dn-android-update-title">Software update</h3><p>DN remains usable offline. Only update checks and downloads need internet.</p></div>
    </div>
    <div className="about-summary-grid">
      <div className="about-summary-item"><span className="about-summary-label">Installed version</span><strong>{installed?.versionName || 'Unavailable'}</strong></div>
      <div className="about-summary-item"><span className="about-summary-label">Available version</span><strong>{update?.versionName || (update ? 'Not published' : 'Not checked')}</strong></div>
    </div>
    <label className="about-refresh-row"><span>Automatically check for updates</span><input type="checkbox" checked={prefs.auto} onChange={e => changePref('auto', e.target.checked)} /></label>
    <label className="about-refresh-row"><span>Download on Wi-Fi only</span><input type="checkbox" checked={prefs.wifiOnly} onChange={e => changePref('wifiOnly', e.target.checked)} disabled={!!busy} /></label>
    <div className="about-refresh-row">
      <button type="button" className="settings-secondary-button" disabled={!!busy || !installed} onClick={check}><RefreshCw size={15} />{busy === 'check' ? 'Checking…' : 'Check for updates'}</button>
      {update?.available && <button type="button" className="settings-secondary-button" disabled={!!busy} onClick={install}><Download size={15} />Download &amp; install</button>}
    </div>
    {busy === 'download' && <div><progress max="100" value={progress} aria-label="Update download progress" /> <span>{progress}%</span></div>}
    <p role="status" className="settings-helper">{message}</p>
    <p className="settings-helper">Back up important records before updating. Android asks for installation confirmation.</p>
  </section>;
}
