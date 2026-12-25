const KEY = 'santa-over-austin';
interface Save { best: number; sound: boolean }

/** High score and sound preference. Storage can be unavailable (private mode), so failures are harmless. */
export const save: Save = { best: 0, sound: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* defaults are fine */ }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ } }
