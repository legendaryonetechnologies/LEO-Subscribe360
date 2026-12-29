import { AppDatabase, SCHEMA_VERSION } from '../types/domain';
import { validateBackupDatabase } from './validation';

const STORAGE_KEY = 'leo_subscribe360_db_v1';

export function loadDatabaseFromStorage(): AppDatabase | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const check = validateBackupDatabase(parsed);
    if (check.ok && check.data) {
      return check.data;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDatabaseToStorage(db: AppDatabase): boolean {
  try {
    const payload: AppDatabase = {
      ...db,
      schemaVersion: SCHEMA_VERSION,
      lastUpdatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDatabaseStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function downloadJsonBackup(db: AppDatabase): void {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `leo-subscribe360-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
