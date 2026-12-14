export interface SavedAnimationRecord {
  id: string;
  name: string;
  email: string;
  savedAt: number;
  projectData: any;
}

const STORAGE_PREFIX = 'animstudio_saved_v2_';
const EXPIRY_MS = 24 * 60 * 60 * 1000;
const MAX_QUOTA = 10;

function safeGet(key: string): string | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore quota errors
  }
}

function safeRemove(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function validateSimpleAuth(email: string, password: string): { valid: boolean; error?: string; normalizedEmail?: string } {
  const norm = (email || '').trim().toLowerCase();
  if (!norm || !norm.endsWith('@gmail.com')) {
    return { valid: false, error: 'Email must end with @gmail.com' };
  }
  if (password !== '123456' && password !== 'password') {
    return { valid: false, error: 'Password must be 123456 or password' };
  }
  return { valid: true, normalizedEmail: norm };
}

export function listSavedAnimations(userKey: string): SavedAnimationRecord[] {
  const raw = safeGet(`${STORAGE_PREFIX}list_${userKey || 'guest'}`);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as SavedAnimationRecord[];
    const now = Date.now();
    const valid = arr.filter(r => now - r.savedAt < EXPIRY_MS);
    if (valid.length !== arr.length) {
      safeSet(`${STORAGE_PREFIX}list_${userKey || 'guest'}`, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveAnimationToSlot(userKey: string, name: string, projectData: any): SavedAnimationRecord {
  const list = listSavedAnimations(userKey);
  const record: SavedAnimationRecord = {
    id: `save_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `Animation ${list.length + 1}`,
    email: userKey || 'guest',
    savedAt: Date.now(),
    projectData,
  };
  const next = [record, ...list].slice(0, MAX_QUOTA);
  safeSet(`${STORAGE_PREFIX}list_${userKey || 'guest'}`, JSON.stringify(next));
  return record;
}

export function deleteAnimationSlot(userKey: string, id: string): void {
  const list = listSavedAnimations(userKey);
  const next = list.filter(r => r.id !== id);
  safeSet(`${STORAGE_PREFIX}list_${userKey || 'guest'}`, JSON.stringify(next));
}

export function getSavedAnimationsQuotaStatus(userKey: string): { count: number; max: number; remaining: number } {
  const count = listSavedAnimations(userKey).length;
  return { count, max: MAX_QUOTA, remaining: Math.max(0, MAX_QUOTA - count) };
}

export function saveUserAnimation(email: string, projectData: any): SavedAnimationRecord {
  const record: SavedAnimationRecord = {
    id: `slot_${email}`,
    name: 'Quick Save',
    email,
    savedAt: Date.now(),
    projectData,
  };
  safeSet(`${STORAGE_PREFIX}quick_${email}`, JSON.stringify(record));
  saveAnimationToSlot(email, `Auto Save ${new Date().toLocaleTimeString()}`, projectData);
  return record;
}

export function getUserAnimation(email: string): { record: SavedAnimationRecord | null; wasDeleted: boolean } {
  const raw = safeGet(`${STORAGE_PREFIX}quick_${email}`);
  if (!raw) return { record: null, wasDeleted: false };
  try {
    const rec = JSON.parse(raw) as SavedAnimationRecord;
    if (Date.now() - rec.savedAt > EXPIRY_MS) {
      safeRemove(`${STORAGE_PREFIX}quick_${email}`);
      return { record: null, wasDeleted: true };
    }
    return { record: rec, wasDeleted: false };
  } catch {
    return { record: null, wasDeleted: false };
  }
}

export function deleteUserAnimation(email: string): void {
  safeRemove(`${STORAGE_PREFIX}quick_${email}`);
}

export function isCanvasContentAvailable(state: { objects?: any; frames?: any[]; bones?: any[]; bulkCount?: number; emitterCount?: number }): boolean {
  if (state.bulkCount && state.bulkCount > 0) return true;
  if (state.emitterCount && state.emitterCount > 0) return true;
  if (state.objects && Object.keys(state.objects).length > 0) return true;
  if (state.bones && state.bones.length > 0) return true;
  if (state.frames && state.frames.some(f => f?.objects && Object.keys(f.objects).length > 0)) return true;
  return false;
}
