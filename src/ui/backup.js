// Sicherung speichern (Datei) und Erinnerung, wenn die letzte Sicherung älter als 7 Tage ist.
import * as store from '../core/store.js';
import { todayStr } from '../lib/clock.js';
import { reportError } from '../lib/errlog.js';
import { toast } from './fx.js';

const DAY = 86400000;
export const lastBackupAt = () => store.get('backupInfo', {})?.at || 0;
export const backupAgeDays = () => (lastBackupAt() ? Math.floor((Date.now() - lastBackupAt()) / DAY) : null);

export async function saveBackup() {
  const name = `disziplin-sicherung-${todayStr()}.json`;
  const json = JSON.stringify(store.exportAll(), null, 2);
  const file = new File([json], name, { type: 'application/json' });
  try {
    // iPhone: Teilen-Menü (In Dateien sichern). Sonst normaler Download.
    if (navigator.canShare?.({ files: [file] }) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: 'Disziplin-Sicherung' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  } catch (e) {
    if (e?.name === 'AbortError') return false; // abgebrochen, nichts gespeichert
    reportError('Sicherung konnte nicht gespeichert werden', e, { visible: true });
    return false;
  }
  store.set('backupInfo', { at: Date.now() });
  toast('Sicherung gespeichert.', { kind: 'good' });
  return true;
}

/** Beim Start: höchstens einmal am Tag erinnern, wenn die letzte Sicherung fehlt oder älter als 7 Tage ist. */
export function backupReminder() {
  if (store.inSandbox()) return;
  const age = backupAgeDays();
  if (age !== null && age < 7) return;
  let shown = '';
  try {
    shown = localStorage.getItem('disziplin.backupNag') || '';
    localStorage.setItem('disziplin.backupNag', todayStr());
  } catch (e) {
    reportError('Erinnerungsstand für Sicherung nicht speicherbar', e);
  }
  if (shown === todayStr()) return;
  toast(age === null ? 'Du hast noch keine Sicherung gespeichert.' : `Deine letzte Sicherung ist ${age} Tage alt.`, {
    kind: 'warn', title: 'Sicherung fällig', ms: 12000, actions: [{ label: 'Jetzt sichern', run: saveBackup }, { label: 'Später', run: () => {} }],
  });
}
