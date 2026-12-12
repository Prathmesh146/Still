/* =========================================================
   STILL — Main Application Controller
   Passcode Lock • Brain Dump • Mood & Triggers • Intentions
   ========================================================= */
(() => {
  // Customer care and support email for the Feedback & Support modal
  const SUPPORT_EMAIL = 'prathmeshmore146@gmail.com';

  const S = window.StillStorage;

  const MOOD_COLORS = {
    Calm: 'var(--m-calm)',
    Energized: 'var(--m-energized)',
    Neutral: 'var(--m-neutral)',
    Anxious: 'var(--m-anxious)',
    Overwhelmed: 'var(--m-overwhelmed)',
    Drained: 'var(--m-drained)'
  };

  let state = {
    locked: true,
    authMode: 'unlock', // 'unlock' | 'setup' | 'confirm'
    setupDraftPin: '',
    pinBuffer: '',
    entries: [],
    moods: [],
    intentions: {},
    prefs: { theme: 'light', font: 'serif' },
    rating: 0,
    selectedMood: null,
    insightRange: 7,
    intentDate: todayKey(),
    archiveTag: '',
    purgeTotal: 180,
    purgeLeft: 180,
    purgeTimer: null
  };

  /* ---------- HELPERS ---------- */
  function todayKey(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function shiftKey(ds, delta) {
    const [y, m, d] = ds.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    return todayKey(dt);
  }

  function formatReadableDate(ds) {
    const [y, m, d] = ds.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'long', month: 'short', day: 'numeric'
    });
  }

  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  let toastTimeout = null;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function parseTags(raw) {
    if (!raw) return [];
    const tokens = raw.split(/[\s,]+/).map(t => t.trim().toLowerCase()).filter(Boolean);
    const normalized = tokens.map(t => (t.startsWith('#') ? t : '#' + t));
    return [...new Set(normalized)];
  }

  /* ---------- PASSCODE LOCK SCREEN & FIRST-TIME SETUP ---------- */
  function syncLockCopy() {
    const titleEl = document.getElementById('lock-title');
    const subEl = document.getElementById('lock-subtitle');
    if (state.authMode === 'setup') {
      titleEl.textContent = 'Set Your 6-Digit Passcode';
      subEl.textContent = 'First-time setup — stored privately on this device.';
    } else if (state.authMode === 'confirm') {
      titleEl.textContent = 'Confirm Your Passcode';
      subEl.textContent = 'Re-enter your 6-digit passcode to seal your journal.';
    } else {
      titleEl.textContent = 'Still';
      subEl.textContent = 'Enter your 6-digit passcode to unlock';
    }
  }

  function updateLockDots() {
    document.querySelectorAll('#lock-dots .lock-dot').forEach((dot, i) => {
      dot.classList.toggle('filled', i < state.pinBuffer.length);
    });
  }

  function shakeLock(msg) {
    const card = document.getElementById('lock-card');
    document.getElementById('lock-feedback').textContent = msg;
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
    state.pinBuffer = '';
    setTimeout(updateLockDots, 180);
  }

  function unlockSuccess(toastMsg) {
    state.locked = false;
    state.pinBuffer = '';
    state.setupDraftPin = '';
    state.authMode = 'unlock';
    document.getElementById('lock-feedback').textContent = '';
    updateLockDots();
    syncLockCopy();
    document.getElementById('lock-screen').classList.add('unlocked');
    if (toastMsg) toast(toastMsg);
    setTimeout(() => {
      if (document.getElementById('panel-dump').classList.contains('active')) {
        document.getElementById('dump-textarea').focus();
      }
    }, 320);
  }

  function checkPin() {
    if (state.authMode === 'setup') {
      state.setupDraftPin = state.pinBuffer;
      state.pinBuffer = '';
      state.authMode = 'confirm';
      document.getElementById('lock-feedback').textContent = '';
      updateLockDots();
      syncLockCopy();
      return;
    }

    if (state.authMode === 'confirm') {
      if (state.pinBuffer === state.setupDraftPin) {
        S.savePasscode(state.pinBuffer);
        unlockSuccess('Passcode created. Welcome to Still.');
      } else {
        state.authMode = 'setup';
        state.setupDraftPin = '';
        syncLockCopy();
        shakeLock("Passcodes don't match. Please start again.");
      }
      return;
    }

    const target = S.getPasscode();
    if (target && state.pinBuffer === target) {
      unlockSuccess();
    } else {
      shakeLock('Incorrect passcode. Please try again.');
    }
  }

  function pressPinKey(key) {
    if (!state.locked) return;
    const feedback = document.getElementById('lock-feedback');
    if (key === 'CLR') {
      state.pinBuffer = '';
      feedback.textContent = '';
    } else if (key === 'BACK') {
      state.pinBuffer = state.pinBuffer.slice(0, -1);
      feedback.textContent = '';
    } else if (/^\d$/.test(key) && state.pinBuffer.length < 6) {
      state.pinBuffer += key;
      feedback.textContent = '';
      if (state.pinBuffer.length === 6) {
        updateLockDots();
        setTimeout(checkPin, 110);
        return;
      }
    }
    updateLockDots();
  }

  function lockApp() {
    state.locked = true;
    state.pinBuffer = '';
    state.setupDraftPin = '';
    state.authMode = S.hasPasscode() ? 'unlock' : 'setup';
    syncLockCopy();
    updateLockDots();
    document.getElementById('lock-feedback').textContent = '';
    document.getElementById('lock-screen').classList.remove('unlocked');
    closeArchive();
    closePasscodeModal();
    closeHelpModal();
  }

  /* ---------- HELP, RATINGS & FEEDBACK MODAL ---------- */
  function openHelpModal() {
    renderRatingUI(state.rating);
    document.getElementById('help-modal-backdrop').classList.remove('hidden');
  }
  function closeHelpModal() {
    document.getElementById('help-modal-backdrop').classList.add('hidden');
  }
  function renderRatingUI(stars) {
    document.querySelectorAll('#star-group .star-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.star) <= stars);
    });
    const badge = document.getElementById('rating-badge');
    if (stars > 0) {
      badge.textContent = `Rated ${stars}/5 — Thank you!`;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }
  function sendFeedbackEmail() {
    const category = document.getElementById('fb-category').value;
    const subjectInput = document.getElementById('fb-subject').value.trim();
    const message = document.getElementById('fb-message').value;
    const subject = encodeURIComponent(subjectInput || `Still App Feedback — ${category}`);
    const body = encodeURIComponent(message);
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SUPPORT_EMAIL)}&su=${subject}&body=${body}`;
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
    toast('Opening Gmail compose...');
  }

  /* ---------- PASSCODE SETTINGS MODAL ---------- */
  function openPasscodeModal() {
    document.getElementById('pm-current').value = '';
    document.getElementById('pm-new').value = '';
    document.getElementById('pm-msg').textContent = '';
    document.getElementById('passcode-modal-backdrop').classList.remove('hidden');
  }

  function closePasscodeModal() {
    document.getElementById('passcode-modal-backdrop').classList.add('hidden');
  }

  function saveNewPasscode() {
    const cur = document.getElementById('pm-current').value.trim();
    const next = document.getElementById('pm-new').value.trim();
    const msg = document.getElementById('pm-msg');

    if (S.hasPasscode() && cur !== S.getPasscode()) {
      msg.textContent = 'Current passcode is incorrect.';
      return;
    }
    if (!/^\d{6}$/.test(next)) {
      msg.textContent = 'New passcode must be exactly 6 digits.';
      return;
    }
    S.savePasscode(next);
    closePasscodeModal();
    toast('Passcode updated.');
  }

  function resetPasscodeFlow() {
    const ok = window.confirm('Reset your passcode? Your journal entries will stay safe, and you can set a new 6-digit passcode right away.');
    if (!ok) return;
    S.clearPasscode();
    lockApp();
    toast('Passcode reset — set a new one.');
  }

  /* ---------- THEME, FONT & TABS ---------- */
  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', state.prefs.theme || 'light');
    document.documentElement.setAttribute('data-font', state.prefs.font || 'serif');
    const fontBtn = document.getElementById('btn-font');
    fontBtn.textContent = state.prefs.font === 'mono' ? 'Mono' : state.prefs.font === 'sans' ? 'Sans' : 'Aa';
  }

  function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.panel').forEach(p => {
      p.classList.toggle('active', p.id === `panel-${tabName}`);
    });
    if (tabName === 'dump' && !state.locked) document.getElementById('dump-textarea').focus();
    if (tabName === 'mood') renderMoodView();
    if (tabName === 'intentions') renderIntentionsView();
  }

  /* ---------- PILLAR 1: BRAIN DUMP ---------- */
  function updateDumpWordCount() {
    const val = document.getElementById('dump-textarea').value.trim();
    const count = val ? val.split(/\s+/).length : 0;
    document.getElementById('dump-wc').textContent = `${count} ${count === 1 ? 'word' : 'words'}`;
  }

  function saveDraft() {
    S.saveDraft({
      text: document.getElementById('dump-textarea').value,
      tags: document.getElementById('dump-tags').value
    });
  }

  function saveEntry() {
    const textarea = document.getElementById('dump-textarea');
    const tagInput = document.getElementById('dump-tags');
    const text = textarea.value.trim();
    if (!text) {
      toast('Write a thought first.');
      return;
    }
    const tags = parseTags(tagInput.value);
    const entry = {
      id: 'e_' + Date.now() + Math.random().toString(36).slice(2, 6),
      text,
      tags,
      date: todayKey(),
      createdAt: new Date().toISOString()
    };
    state.entries.unshift(entry);
    S.saveEntries(state.entries);

    textarea.value = '';
    tagInput.value = '';
    S.saveDraft({ text: '', tags: '' });
    document.querySelectorAll('.quick-tags .tag-pill').forEach(b => b.classList.remove('active'));
    updateDumpWordCount();
    resetPurgeTimer();
    toast('Entry saved to Archive.');
  }

  function updatePurgeUI() {
    const m = String(Math.floor(state.purgeLeft / 60)).padStart(2, '0');
    const s = String(state.purgeLeft % 60).padStart(2, '0');
    document.getElementById('purge-timer-display').textContent = `${m}:${s}`;
    const ring = document.getElementById('purge-ring-fill');
    if (ring) {
      const circ = 94.25;
      const frac = state.purgeLeft / state.purgeTotal;
      ring.style.strokeDashoffset = String(circ * (1 - frac));
    }
  }

  function togglePurgeTimer() {
    const btn = document.getElementById('btn-purge-toggle');
    const resetBtn = document.getElementById('btn-purge-reset');
    if (state.purgeTimer) {
      clearInterval(state.purgeTimer);
      state.purgeTimer = null;
      btn.textContent = 'Resume Purge';
      return;
    }
    resetBtn.classList.remove('hidden');
    btn.textContent = 'Pause';
    document.getElementById('dump-textarea').focus();
    state.purgeTimer = setInterval(() => {
      state.purgeLeft--;
      updatePurgeUI();
      if (state.purgeLeft <= 0) {
        clearInterval(state.purgeTimer);
        state.purgeTimer = null;
        btn.textContent = 'Start 3-Min Purge';
        toast('3-minute purge complete. Take a breath.');
      }
    }, 1000);
  }

  function resetPurgeTimer() {
    clearInterval(state.purgeTimer);
    state.purgeTimer = null;
    state.purgeLeft = state.purgeTotal;
    document.getElementById('btn-purge-toggle').textContent = 'Start 3-Min Purge';
    document.getElementById('btn-purge-reset').classList.add('hidden');
    updatePurgeUI();
  }

  /* ---------- ARCHIVE DRAWER ---------- */
  function openArchive() {
    document.getElementById('drawer-backdrop').classList.remove('hidden');
    const drawer = document.getElementById('archive-drawer');
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    renderArchive();
  }

  function closeArchive() {
    document.getElementById('drawer-backdrop').classList.add('hidden');
    const drawer = document.getElementById('archive-drawer');
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }

  function renderArchive() {
    const q = document.getElementById('archive-search').value.trim().toLowerCase();
    const dateFilter = document.getElementById('archive-date').value;
    const tagBar = document.getElementById('archive-tag-bar');
    const listEl = document.getElementById('archive-list');

    const tagSet = new Set();
    state.entries.forEach(e => (e.tags || []).forEach(t => tagSet.add(t)));
    tagBar.innerHTML = [...tagSet].sort().map(t => `
      <button type="button" class="tag-pill ${state.archiveTag === t ? 'active' : ''}" data-filter-tag="${esc(t)}">${esc(t)}</button>
    `).join('');

    tagBar.querySelectorAll('[data-filter-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.archiveTag = state.archiveTag === btn.dataset.filterTag ? '' : btn.dataset.filterTag;
        renderArchive();
      });
    });

    const filtered = state.entries.filter(e => {
      if (dateFilter && e.date !== dateFilter) return false;
      if (state.archiveTag && !(e.tags || []).includes(state.archiveTag)) return false;
      if (q) {
        const hay = `${e.text} ${(e.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state">No entries match your filter yet.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(e => {
      const time = new Date(e.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `
        <article class="archive-item">
          <div class="archive-item-head">
            <span>${esc(e.date)} · ${esc(time)}</span>
            <button type="button" class="del-link" data-del-entry="${esc(e.id)}">Delete</button>
          </div>
          <div class="archive-item-text" data-load-entry="${esc(e.id)}" title="Click to load into editor">${esc(e.text)}</div>
          ${(e.tags && e.tags.length) ? `
            <div class="archive-item-tags">
              ${e.tags.map(t => `<span class="archive-tag">${esc(t)}</span>`).join('')}
            </div>
          ` : ''}
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('[data-del-entry]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.entries = state.entries.filter(x => x.id !== btn.dataset.delEntry);
        S.saveEntries(state.entries);
        renderArchive();
        toast('Entry deleted.');
      });
    });

    listEl.querySelectorAll('[data-load-entry]').forEach(el => {
      el.addEventListener('click', () => {
        const found = state.entries.find(x => x.id === el.dataset.loadEntry);
        if (!found) return;
        document.getElementById('dump-textarea').value = found.text;
        document.getElementById('dump-tags').value = (found.tags || []).join(' ');
        updateDumpWordCount();
        closeArchive();
        switchTab('dump');
        toast('Loaded entry into editor.');
      });
    });
  }

  /* ---------- PILLAR 2: MOOD & TRIGGERS ---------- */
  function logMood() {
    if (!state.selectedMood) {
      toast('Select a mood state first.');
      return;
    }
    const triggerEl = document.getElementById('mood-trigger');
    const trigger = triggerEl.value.trim();
    const record = {
      id: 'm_' + Date.now(),
      mood: state.selectedMood,
      trigger,
      date: todayKey(),
      createdAt: new Date().toISOString()
    };
    state.moods.unshift(record);
    S.saveMoods(state.moods);

    state.selectedMood = null;
    triggerEl.value = '';
    document.querySelectorAll('.mood-chip').forEach(c => c.classList.remove('selected'));
    renderMoodView();
    toast(`Logged: ${record.mood}`);
  }

  function renderMoodView() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - state.insightRange + 1);
    cutoff.setHours(0, 0, 0, 0);

    const recent = state.moods.filter(m => new Date(m.createdAt) >= cutoff);
    const insightsEl = document.getElementById('mood-insights-body');
    const historyEl = document.getElementById('mood-history');

    if (!recent.length) {
      insightsEl.innerHTML = `<div class="empty-state">Log a few check-ins to surface mood &amp; trigger patterns.</div>`;
    } else {
      const counts = {};
      const triggerMap = {};
      Object.keys(MOOD_COLORS).forEach(k => counts[k] = 0);
      recent.forEach(m => {
        counts[m.mood] = (counts[m.mood] || 0) + 1;
        if (m.trigger) {
          const key = m.trigger.toLowerCase();
          if (!triggerMap[key]) triggerMap[key] = { label: m.trigger, moodCounts: {}, total: 0 };
          triggerMap[key].total++;
          triggerMap[key].moodCounts[m.mood] = (triggerMap[key].moodCounts[m.mood] || 0) + 1;
        }
      });

      const maxCount = Math.max(1, ...Object.values(counts));
      const barsHtml = Object.entries(counts)
        .filter(([, c]) => c > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([mood, c]) => `
          <div class="insight-row">
            <div class="insight-mood"><span class="mood-dot" style="background:${MOOD_COLORS[mood]}"></span>${mood}</div>
            <div class="insight-bar-track">
              <div class="insight-bar-fill" style="width:${(c / maxCount) * 100}%;background:${MOOD_COLORS[mood]};box-shadow:0 0 10px color-mix(in srgb, ${MOOD_COLORS[mood]} 45%, transparent)"></div>
            </div>
            <div class="insight-count">${c}</div>
          </div>
        `).join('');

      const topTriggers = Object.values(triggerMap)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

      const triggerHtml = topTriggers.length ? `
        <div class="trigger-insights">
          <div class="card-label">COMMON TRIGGERS &amp; CORRELATED MOODS</div>
          ${topTriggers.map(t => {
            const topMood = Object.entries(t.moodCounts).sort((a, b) => b[1] - a[1])[0][0];
            return `
              <div class="trigger-insight-item">
                <span>“${esc(t.label)}”</span>
                <span class="t-mood">most often <strong>${topMood}</strong> (${t.total}×)</span>
              </div>
            `;
          }).join('')}
        </div>
      ` : '';

      insightsEl.innerHTML = barsHtml + triggerHtml;
    }

    if (!state.moods.length) {
      historyEl.innerHTML = `<div class="empty-state">No check-ins recorded yet.</div>`;
    } else {
      historyEl.innerHTML = state.moods.slice(0, 14).map(m => {
        const dt = new Date(m.createdAt);
        const label = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
          ' ' + dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return `
          <div class="mood-log-item">
            <div class="mood-log-main">
              <span class="mood-dot" style="background:${MOOD_COLORS[m.mood] || 'var(--m-neutral)'}"></span>
              <strong>${esc(m.mood)}</strong>
              ${m.trigger ? `<span class="mood-log-trigger">— ${esc(m.trigger)}</span>` : ''}
            </div>
            <span class="mood-log-time">${esc(label)}</span>
          </div>
        `;
      }).join('');
    }
  }

  /* ---------- PILLAR 3: INTENTIONS & CONSISTENCY GRID ---------- */
  function ensureDayRecord(ds) {
    if (!state.intentions[ds]) {
      state.intentions[ds] = {
        objective: '',
        anchors: [
          { text: '', done: false },
          { text: '', done: false },
          { text: '', done: false }
        ]
      };
    }
    return state.intentions[ds];
  }

  function dayScore(rec) {
    if (!rec) return 0;
    const done = (rec.anchors || []).filter(a => a.done).length;
    if (done === 3) return 3;
    if (done >= 2) return 2;
    if (done >= 1 || (rec.objective && rec.objective.trim())) return 1;
    return 0;
  }

  function calcStreak() {
    let streak = 0;
    let cursor = todayKey();
    while (streak < 365) {
      if (dayScore(state.intentions[cursor]) > 0) {
        streak++;
        cursor = shiftKey(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  function renderIntentionsView() {
    const rec = ensureDayRecord(state.intentDate);
    document.getElementById('intent-date-label').textContent = formatReadableDate(state.intentDate);
    document.getElementById('primary-objective').value = rec.objective || '';

    const listEl = document.getElementById('anchor-list');
    listEl.innerHTML = '';
    rec.anchors.forEach((a, idx) => {
      const row = document.createElement('div');
      row.className = `anchor-row ${a.done ? 'done' : ''}`;
      row.innerHTML = `
        <input type="checkbox" class="anchor-check" ${a.done ? 'checked' : ''} aria-label="Toggle intention ${idx + 1}" />
        <input type="text" value="${esc(a.text)}" placeholder="Daily intention ${idx + 1}..." />
      `;
      const chk = row.querySelector('.anchor-check');
      const txt = row.querySelector('input[type="text"]');
      chk.addEventListener('change', () => {
        a.done = chk.checked;
        row.classList.toggle('done', a.done);
        S.saveIntentions(state.intentions);
        renderConsistencyGrid();
      });
      txt.addEventListener('input', () => {
        a.text = txt.value;
        S.saveIntentions(state.intentions);
      });
      listEl.appendChild(row);
    });

    renderConsistencyGrid();
  }

  function renderConsistencyGrid() {
    const grid = document.getElementById('consistency-grid');
    grid.innerHTML = '';
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 83);

    for (let i = 0; i < 84; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const ds = todayKey(d);
      const lv = dayScore(state.intentions[ds]);
      const cell = document.createElement('div');
      cell.className = `cg-cell ${lv ? 'lv' + lv : ''} ${ds === state.intentDate ? 'active-day' : ''}`;
      cell.title = `${ds}`;
      cell.addEventListener('click', () => {
        state.intentDate = ds;
        renderIntentionsView();
      });
      grid.appendChild(cell);
    }

    const streak = calcStreak();
    document.getElementById('streak-summary').textContent =
      `Current streak: ${streak} ${streak === 1 ? 'day' : 'days'}`;
  }

  /* ---------- INIT ---------- */
  function init() {
    state.entries = S.getEntries();
    state.moods = S.getMoods();
    state.intentions = S.getIntentions();
    state.prefs = S.getPrefs();
    state.rating = S.getRating();
    state.authMode = S.hasPasscode() ? 'unlock' : 'setup';
    syncLockCopy();
    applyPrefs();

    // Restore brain dump draft
    const draft = S.getDraft();
    document.getElementById('dump-date').textContent = formatReadableDate(todayKey());
    document.getElementById('dump-textarea').value = draft.text || '';
    document.getElementById('dump-tags').value = draft.tags || '';
    updateDumpWordCount();
    updatePurgeUI();

    // Lock screen keypad
    document.getElementById('lock-keypad').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-key]');
      if (btn) pressPinKey(btn.dataset.key);
    });
    document.getElementById('btn-lock').addEventListener('click', lockApp);

    // Help & Support modal
    document.getElementById('btn-help').addEventListener('click', openHelpModal);
    document.getElementById('btn-close-help').addEventListener('click', closeHelpModal);
    document.getElementById('help-modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'help-modal-backdrop') closeHelpModal();
    });
    document.getElementById('btn-open-change-pm').addEventListener('click', () => {
      closeHelpModal();
      openPasscodeModal();
    });
    document.getElementById('btn-reset-pm').addEventListener('click', resetPasscodeFlow);
    document.getElementById('btn-send-feedback').addEventListener('click', sendFeedbackEmail);

    // 5-star rating
    const starBtns = document.querySelectorAll('#star-group .star-btn');
    starBtns.forEach(btn => {
      btn.addEventListener('mouseenter', () => {
        const val = Number(btn.dataset.star);
        starBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.star) <= val));
      });
      btn.addEventListener('click', () => {
        state.rating = Number(btn.dataset.star);
        S.saveRating(state.rating);
        renderRatingUI(state.rating);
      });
    });
    document.getElementById('star-group').addEventListener('mouseleave', () => {
      renderRatingUI(state.rating);
    });

    // Passcode settings modal
    document.getElementById('btn-close-pm').addEventListener('click', closePasscodeModal);
    document.getElementById('pm-cancel').addEventListener('click', closePasscodeModal);
    document.getElementById('pm-save').addEventListener('click', saveNewPasscode);
    document.getElementById('passcode-modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'passcode-modal-backdrop') closePasscodeModal();
    });

    // Nav tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Theme & Font toggles
    document.getElementById('btn-theme').addEventListener('click', () => {
      state.prefs.theme = state.prefs.theme === 'dark' ? 'light' : 'dark';
      S.savePrefs(state.prefs);
      applyPrefs();
    });
    document.getElementById('btn-font').addEventListener('click', () => {
      const order = ['serif', 'sans', 'mono'];
      const next = order[(order.indexOf(state.prefs.font) + 1) % order.length];
      state.prefs.font = next;
      S.savePrefs(state.prefs);
      applyPrefs();
      toast(`Writing font: ${next}`);
    });

    // Export / Import
    document.getElementById('btn-export').addEventListener('click', () => {
      S.exportAll();
      toast('Backup exported as JSON.');
    });
    document.getElementById('btn-import').addEventListener('click', () => {
      document.getElementById('import-input').click();
    });
    document.getElementById('import-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const res = await S.importAll(file);
        state.entries = S.getEntries();
        state.moods = S.getMoods();
        state.intentions = S.getIntentions();
        state.prefs = S.getPrefs();
        applyPrefs();
        renderMoodView();
        renderIntentionsView();
        toast(`Imported ${res.entries} entries & ${res.moods} mood logs.`);
      } catch {
        toast('Could not read JSON backup file.');
      }
      e.target.value = '';
    });

    // Brain Dump bindings
    document.getElementById('dump-textarea').addEventListener('input', () => {
      updateDumpWordCount();
      saveDraft();
    });
    document.getElementById('dump-tags').addEventListener('input', saveDraft);
    document.querySelectorAll('.quick-tags .tag-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const inp = document.getElementById('dump-tags');
        const current = parseTags(inp.value);
        const tag = pill.dataset.tag;
        if (current.includes(tag)) {
          inp.value = current.filter(t => t !== tag).join(' ');
          pill.classList.remove('active');
        } else {
          current.push(tag);
          inp.value = current.join(' ');
          pill.classList.add('active');
        }
        saveDraft();
      });
    });
    document.getElementById('btn-save-dump').addEventListener('click', saveEntry);
    document.getElementById('btn-purge-toggle').addEventListener('click', togglePurgeTimer);
    document.getElementById('btn-purge-reset').addEventListener('click', resetPurgeTimer);

    // Archive Drawer bindings
    document.getElementById('btn-archive').addEventListener('click', openArchive);
    document.getElementById('btn-close-archive').addEventListener('click', closeArchive);
    document.getElementById('drawer-backdrop').addEventListener('click', closeArchive);
    document.getElementById('archive-search').addEventListener('input', renderArchive);
    document.getElementById('archive-date').addEventListener('change', renderArchive);
    document.getElementById('btn-clear-filters').addEventListener('click', () => {
      document.getElementById('archive-search').value = '';
      document.getElementById('archive-date').value = '';
      state.archiveTag = '';
      renderArchive();
    });

    // Mood & Trigger bindings
    document.querySelectorAll('.mood-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        state.selectedMood = chip.dataset.mood;
        document.querySelectorAll('.mood-chip').forEach(c => c.classList.toggle('selected', c === chip));
      });
    });
    document.getElementById('btn-log-mood').addEventListener('click', logMood);
    document.getElementById('mood-trigger').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') logMood();
    });
    document.querySelectorAll('.range-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.insightRange = Number(btn.dataset.range);
        document.querySelectorAll('.range-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderMoodView();
      });
    });

    // Intentions bindings
    document.getElementById('primary-objective').addEventListener('input', (e) => {
      const rec = ensureDayRecord(state.intentDate);
      rec.objective = e.target.value;
      S.saveIntentions(state.intentions);
      renderConsistencyGrid();
    });
    document.getElementById('intent-prev').addEventListener('click', () => {
      state.intentDate = shiftKey(state.intentDate, -1);
      renderIntentionsView();
    });
    document.getElementById('intent-today').addEventListener('click', () => {
      state.intentDate = todayKey();
      renderIntentionsView();
    });
    document.getElementById('intent-next').addEventListener('click', () => {
      state.intentDate = shiftKey(state.intentDate, 1);
      renderIntentionsView();
    });

    // Keyboard shortcuts (Lock screen entry + app shortcuts)
    window.addEventListener('keydown', (e) => {
      if (state.locked) {
        if (/^\d$/.test(e.key)) pressPinKey(e.key);
        else if (e.key === 'Backspace') pressPinKey('BACK');
        else if (e.key === 'Escape') pressPinKey('CLR');
        else if (e.key === 'Enter' && state.pinBuffer.length === 6) checkPin();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const dumpActive = document.getElementById('panel-dump').classList.contains('active');
        if (dumpActive) {
          e.preventDefault();
          saveEntry();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        openArchive();
      } else if (e.key === 'Escape') {
        closeArchive();
        closePasscodeModal();
        closeHelpModal();
      }
    });

    renderMoodView();
    renderIntentionsView();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
