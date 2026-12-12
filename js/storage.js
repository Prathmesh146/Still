/* =========================================================
   STILL — Local Storage, Passcode & JSON Backup Layer
   Pure browser persistence (zero backend required)
   ========================================================= */
window.StillStorage = (() => {
  const KEYS = {
    entries: 'still_entries_v1',
    moods: 'still_moods_v1',
    intentions: 'still_intentions_v1',
    prefs: 'still_prefs_v1',
    draft: 'still_draft_v1',
    passcode: 'still_passcode_v1',
    rating: 'still_rating_v1'
  };

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function getEntries() { return read(KEYS.entries, []); }
  function saveEntries(list) { return write(KEYS.entries, list); }

  function getMoods() { return read(KEYS.moods, []); }
  function saveMoods(list) { return write(KEYS.moods, list); }

  function getIntentions() { return read(KEYS.intentions, {}); }
  function saveIntentions(map) { return write(KEYS.intentions, map); }

  function getPrefs() { return read(KEYS.prefs, { theme: 'light', font: 'serif' }); }
  function savePrefs(prefs) { return write(KEYS.prefs, prefs); }

  function getDraft() { return read(KEYS.draft, { text: '', tags: '' }); }
  function saveDraft(draft) { return write(KEYS.draft, draft); }

  function hasPasscode() {
    const code = read(KEYS.passcode, null);
    return typeof code === 'string' && /^\d{6}$/.test(code);
  }
  function getPasscode() {
    const code = read(KEYS.passcode, null);
    return typeof code === 'string' && /^\d{6}$/.test(code) ? code : null;
  }
  function savePasscode(code) { return write(KEYS.passcode, String(code)); }
  function clearPasscode() {
    try { localStorage.removeItem(KEYS.passcode); } catch {}
  }

  function getRating() { return read(KEYS.rating, 0); }
  function saveRating(stars) { return write(KEYS.rating, Number(stars) || 0); }

  function exportAll() {
    const payload = {
      app: 'Still — Minimalist Journal',
      version: 3,
      exportedAt: new Date().toISOString(),
      data: {
        entries: getEntries(),
        moods: getMoods(),
        intentions: getIntentions(),
        prefs: getPrefs()
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `still-journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importAll(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const d = parsed.data || parsed;
    if (!d || typeof d !== 'object') throw new Error('Invalid backup format');

    if (Array.isArray(d.entries)) saveEntries(d.entries);
    if (Array.isArray(d.moods)) saveMoods(d.moods);
    if (d.intentions && typeof d.intentions === 'object') saveIntentions(d.intentions);
    if (d.prefs && typeof d.prefs === 'object') savePrefs(d.prefs);
    return {
      entries: (d.entries || []).length,
      moods: (d.moods || []).length
    };
  }

  return {
    getEntries, saveEntries,
    getMoods, saveMoods,
    getIntentions, saveIntentions,
    getPrefs, savePrefs,
    getDraft, saveDraft,
    hasPasscode, getPasscode, savePasscode, clearPasscode,
    getRating, saveRating,
    exportAll, importAll
  };
})();
