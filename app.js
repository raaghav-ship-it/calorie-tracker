(() => {
  'use strict';

  const DEFAULT_SHEET_URL = '';
  const CFG_KEY = 'snapcal_cfg_v1';
  const DEMO_KEY = 'snapcal_demo_v1';
  const THUMB_KEY = 'snapcal_thumbs_v1';
  const SALLY_SKIP_KEY = 'snapcal_sally_skip_sec';
  const SLOTS = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];

  // --------------------------------------------------------------------------
  // DATE & MATH HELPERS
  // --------------------------------------------------------------------------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function localTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function shiftDateIso(iso, deltaDays) {
    const [y, m, day] = iso.split('-').map(Number);
    const d = new Date(y, m - 1, day + deltaDays);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatDisplayDate(iso) {
    const today = localTodayIso();
    if (iso === today) return 'Today';
    if (iso === shiftDateIso(today, -1)) return 'Yesterday';
    const [y, m, day] = iso.split('-').map(Number);
    const d = new Date(y, m - 1, day);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function formatShortDate(iso) {
    const [, m, day] = iso.split('-');
    return `${day}/${m}`;
  }

  function defaultSlotByHour() {
    const h = new Date().getHours();
    if (h < 11) return 'Breakfast';
    if (h < 15) return 'Lunch';
    if (h < 19) return 'Snacks';
    return 'Dinner';
  }

  function currentHm() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function round1(n) {
    return Math.round((Number(n) || 0) * 10) / 10;
  }

  function pct(val, target) {
    if (!target) return 0;
    return Math.min(100, Math.round((val / target) * 100));
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --------------------------------------------------------------------------
  // SVG PLATE ART & ICONS
  // --------------------------------------------------------------------------
  function mealSvgDataUri(slot) {
    const map = {
      Breakfast: ['#FF9500', '#007AFF'],
      Lunch: ['#007AFF', '#00C7BE'],
      Snacks: ['#5856D6', '#30B0C7'],
      Dinner: ['#00C7BE', '#007AFF']
    };
    const [c1, c2] = map[slot] || map.Dinner;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#161822"/><circle cx="32" cy="32" r="21" fill="none" stroke="${c1}" stroke-width="3" stroke-opacity="0.72"/><circle cx="25" cy="27" r="7" fill="${c1}"/><circle cx="39" cy="27" r="6" fill="${c2}"/><circle cx="32" cy="40" r="7.5" fill="${c1}" fill-opacity="0.78"/></svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function trashIconSvg() {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`;
  }

  // --------------------------------------------------------------------------
  // CONFIG, DEMO SEED & THUMBNAIL CACHE
  // --------------------------------------------------------------------------
  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
      return {
        appsScriptUrl: saved.appsScriptUrl || '',
        userId: (saved.userId || 'raaghav').trim().toLowerCase(),
        displayName: saved.displayName || '',
        pin: saved.pin || '',
        sheetUrl: saved.sheetUrl || DEFAULT_SHEET_URL,
        primaryModel: saved.primaryModel || '',
        theme: saved.theme || 'auto',
        demoMode: saved.demoMode !== undefined ? Boolean(saved.demoMode) : !saved.appsScriptUrl
      };
    } catch (_) {
      return { appsScriptUrl: '', userId: 'raaghav', displayName: '', pin: '', sheetUrl: DEFAULT_SHEET_URL, primaryModel: '', theme: 'auto', demoMode: true };
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  }

  function buildDemoSeed() {
    const today = localTodayIso();
    const mealsByDate = {};

    const pastDays = [
      { d: -9, cal: 1920, p: 118, c: 205, f: 62, fib: 26 },
      { d: -8, cal: 2080, p: 126, c: 228, f: 67, fib: 28 },
      { d: -7, cal: 1850, p: 132, c: 190, f: 58, fib: 29 },
      { d: -6, cal: 1960, p: 129, c: 210, f: 61, fib: 27 },
      { d: -5, cal: 2150, p: 122, c: 242, f: 71, fib: 24 },
      { d: -4, cal: 1890, p: 135, c: 194, f: 56, fib: 31 },
      { d: -3, cal: 1940, p: 128, c: 206, f: 60, fib: 28 },
      { d: -2, cal: 1790, p: 134, c: 182, f: 52, fib: 30 },
      { d: -1, cal: 1980, p: 124, c: 215, f: 63, fib: 27 }
    ];

    pastDays.forEach((entry, idx) => {
      const iso = shiftDateIso(today, entry.d);
      mealsByDate[iso] = [
        {
          id: `demo_past_${idx}`,
          date: iso,
          time: '13:30',
          mealType: 'Lunch',
          title: 'Daily Logged Meals (Sample)',
          foodItems: 'Home meals aggregate',
          calories: entry.cal,
          protein: entry.p,
          carbs: entry.c,
          fat: entry.f,
          fiber: entry.fib,
          notes: 'Sample history'
        }
      ];
    });

    mealsByDate[today] = [
      {
        id: 'demo_today_1',
        date: today,
        time: '08:35',
        mealType: 'Breakfast',
        title: 'Masala Dosa, Sambar & 2 Boiled Eggs',
        foodItems: 'Masala Dosa (1), Sambar (1 katori), Boiled Eggs (2)',
        calories: 520,
        protein: 24,
        carbs: 62,
        fat: 18,
        fiber: 6,
        notes: 'Light oil dosa, 1 katori sambar, 2 whole eggs'
      },
      {
        id: 'demo_today_2',
        date: today,
        time: '13:15',
        mealType: 'Lunch',
        title: 'Paneer Bhurji, 2 Phulkas & Dal Tadka',
        foodItems: 'Paneer Bhurji (120g), Phulkas (2), Dal Tadka (1 katori)',
        calories: 680,
        protein: 38,
        carbs: 74,
        fat: 23,
        fiber: 10,
        notes: 'Home-cooked, 120g paneer, 1 tsp ghee'
      },
      {
        id: 'demo_today_3',
        date: today,
        time: '16:40',
        mealType: 'Snacks',
        title: 'Whey Coffee Shake & 10 Almonds',
        foodItems: 'Whey Isolate (1 scoop), Milk (150ml), Almonds (10)',
        calories: 220,
        protein: 22,
        carbs: 19,
        fat: 5,
        fiber: 3,
        notes: '1 scoop whey + 150ml toned milk + 10 almonds'
      }
    ];

    const weights = [
      { date: shiftDateIso(today, -20), weightKg: 76.2, note: 'Starting baseline' },
      { date: shiftDateIso(today, -16), weightKg: 75.8, note: 'Morning fasted' },
      { date: shiftDateIso(today, -12), weightKg: 75.5, note: 'Morning fasted' },
      { date: shiftDateIso(today, -8), weightKg: 75.3, note: 'Post weekend' },
      { date: shiftDateIso(today, -5), weightKg: 74.9, note: 'Morning fasted' },
      { date: shiftDateIso(today, -2), weightKg: 74.6, note: 'Morning fasted' }
    ];

    const sallyLogs = [
      { id: 'demo_s1', date: shiftDateIso(today, -12), time: '07:45', exercise: 'Push-ups', durationSec: 52, durationFmt: '00:52', completed: false },
      { id: 'demo_s2', date: shiftDateIso(today, -9), time: '18:10', exercise: 'Push-ups', durationSec: 68, durationFmt: '01:08', completed: false },
      { id: 'demo_s3', date: shiftDateIso(today, -6), time: '08:05', exercise: 'Push-ups', durationSec: 84, durationFmt: '01:24', completed: false },
      { id: 'demo_s4', date: shiftDateIso(today, -3), time: '19:20', exercise: 'Push-ups', durationSec: 103, durationFmt: '01:43', completed: false },
      { id: 'demo_s5', date: shiftDateIso(today, -1), time: '07:55', exercise: 'Push-ups', durationSec: 121, durationFmt: '02:01', completed: false }
    ];

    return {
      targets: { calories: 2000, protein: 130, carbs: 220, fat: 65, goalWeight: 72, fiber: 30 },
      mealsByDate,
      weights,
      sallyLogs
    };
  }

  function loadDemoStore() {
    try {
      const raw = localStorage.getItem(DEMO_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const seed = buildDemoSeed();
    localStorage.setItem(DEMO_KEY, JSON.stringify(seed));
    return seed;
  }

  function saveDemoStore(store) {
    localStorage.setItem(DEMO_KEY, JSON.stringify(store));
  }

  function thumbStorageKey() {
    const uid = (state && state.cfg && state.cfg.userId) ? state.cfg.userId : 'raaghav';
    return `${THUMB_KEY}_${uid}`;
  }

  function getThumbMap() {
    try {
      const arr = JSON.parse(localStorage.getItem(thumbStorageKey()) || '[]');
      return new Map(arr);
    } catch (_) {
      return new Map();
    }
  }

  function saveThumb(mealId, dataUrl) {
    if (!mealId || !dataUrl) return;
    try {
      const map = getThumbMap();
      map.delete(mealId);
      map.set(mealId, dataUrl);
      const entries = Array.from(map.entries());
      while (entries.length > 12) entries.shift();
      localStorage.setItem(thumbStorageKey(), JSON.stringify(entries));
    } catch (_) {}
  }

  // --------------------------------------------------------------------------
  // IMAGE COMPRESSION (Client-side resize & JPEG compression)
  // --------------------------------------------------------------------------
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read selected image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image format.'));
        img.onload = () => {
          const maxEdge = 640;
          let { width, height } = img;
          if (width > maxEdge || height > maxEdge) {
            if (width >= height) {
              height = Math.round((height * maxEdge) / width);
              width = maxEdge;
            } else {
              width = Math.round((width * maxEdge) / height);
              height = maxEdge;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.70);
          const base64 = dataUrl.split(',')[1];
          const kb = Math.round((base64.length * 3) / 4 / 1024);

          // Tiny square thumbnail for local meal cards
          const tCanvas = document.createElement('canvas');
          tCanvas.width = 112;
          tCanvas.height = 112;
          const tCtx = tCanvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          tCtx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 112, 112);
          const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.7);

          resolve({ base64, dataUrl, thumbUrl, mimeType: 'image/jpeg', kb });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // --------------------------------------------------------------------------
  // DEMO ANALYZER (Intelligent local fallback before user connects Gemini)
  // --------------------------------------------------------------------------
  function runDemoAnalyze(note, mealType, hasPhoto) {
    const q = String(note || '').toLowerCase();
    const items = [];

    const rules = [
      { re: /dosa/, item: { name: 'Masala Dosa (1 pc)', calories: 340, protein_g: 7, carbs_g: 48, fat_g: 13, fiber_g: 4, confidence: 'High' } },
      { re: /idli/, item: { name: 'Steamed Idli (3 pcs)', calories: 225, protein_g: 7, carbs_g: 46, fat_g: 1.5, fiber_g: 3, confidence: 'High' } },
      { re: /sambar|chutney/, item: { name: 'Sambar & Chutney', calories: 130, protein_g: 4, carbs_g: 15, fat_g: 6, fiber_g: 3, confidence: 'Med' } },
      { re: /coffee|chai|tea/, item: { name: 'Filter Coffee / Chai (150ml)', calories: 90, protein_g: 3, carbs_g: 11, fat_g: 3.5, fiber_g: 0, confidence: 'High' } },
      { re: /paneer/, item: { name: 'Paneer Curry / Bhurji (120g)', calories: 270, protein_g: 16, carbs_g: 10, fat_g: 18, fiber_g: 2.5, confidence: 'High' } },
      { re: /phulka|roti|chapati/, item: { name: 'Whole Wheat Phulka (2 pcs)', calories: 190, protein_g: 6, carbs_g: 36, fat_g: 2, fiber_g: 5, confidence: 'High' } },
      { re: /dal/, item: { name: 'Dal Tadka (1 katori)', calories: 155, protein_g: 8, carbs_g: 20, fat_g: 4.5, fiber_g: 4, confidence: 'Med' } },
      { re: /rice|pulao|biryani/, item: { name: 'Steamed Rice / Pulao (1 cup)', calories: 220, protein_g: 4.5, carbs_g: 45, fat_g: 2, fiber_g: 1.5, confidence: 'Med' } },
      { re: /chicken/, item: { name: 'Grilled Chicken Breast (150g)', calories: 248, protein_g: 46, carbs_g: 0, fat_g: 5.5, fiber_g: 0, confidence: 'High' } },
      { re: /egg|omelette/, item: { name: 'Boiled Eggs / Omelette (2 pcs)', calories: 155, protein_g: 13, carbs_g: 1.5, fat_g: 11, fiber_g: 0, confidence: 'High' } },
      { re: /whey|protein/, item: { name: 'Whey Protein Scoop (30g)', calories: 120, protein_g: 24, carbs_g: 3, fat_g: 1.5, fiber_g: 0, confidence: 'High' } },
      { re: /poha/, item: { name: 'Vegetable Poha (1 bowl)', calories: 260, protein_g: 5, carbs_g: 44, fat_g: 7, fiber_g: 3.5, confidence: 'High' } },
      { re: /oats|oatmeal/, item: { name: 'Masala / Milk Oats Bowl', calories: 280, protein_g: 10, carbs_g: 44, fat_g: 6.5, fiber_g: 6, confidence: 'High' } },
      { re: /salad/, item: { name: 'Fresh Kachumber / Greens Salad', calories: 65, protein_g: 2, carbs_g: 11, fat_g: 1.5, fiber_g: 4, confidence: 'High' } },
      { re: /ghee|butter/, item: { name: 'Added Ghee / Butter (1 tsp)', calories: 45, protein_g: 0, carbs_g: 0, fat_g: 5, fiber_g: 0, confidence: 'Med' } }
    ];

    rules.forEach(r => {
      if (r.re.test(q)) items.push({ ...r.item, mult: 1 });
    });

    if (items.length === 0) {
      if (hasPhoto) {
        items.push(
          { name: 'Paneer Matar Curry (1 katori)', calories: 265, protein_g: 14, carbs_g: 12, fat_g: 18, fiber_g: 3, confidence: 'High', mult: 1 },
          { name: 'Whole Wheat Phulka (2 pcs)', calories: 190, protein_g: 6, carbs_g: 36, fat_g: 2, fiber_g: 5, confidence: 'High', mult: 1 },
          { name: 'Yellow Dal Tadka (1 katori)', calories: 155, protein_g: 8, carbs_g: 20, fat_g: 4.5, fiber_g: 4, confidence: 'Med', mult: 1 }
        );
      } else {
        items.push({
          name: note ? note.slice(0, 40) : 'Custom Meal Item',
          calories: 250,
          protein_g: 10,
          carbs_g: 30,
          fat_g: 9,
          fiber_g: 3,
          confidence: 'Med',
          mult: 1
        });
      }
    }

    const title = note
      ? note.slice(0, 44)
      : (hasPhoto ? 'Home Paneer Thali (Demo Scan)' : 'Quick Meal');

    return {
      modelUsed: 'demo-local',
      analysis: {
        title,
        suggestedMealType: mealType || defaultSlotByHour(),
        assumptions: 'Demo mode estimate — connect your Apps Script + free Gemini API key in Settings for real photo recognition.',
        items
      }
    };
  }

  // --------------------------------------------------------------------------
  // APPLICATION STATE
  // --------------------------------------------------------------------------
  function loadSallySkipSec() {
    try {
      const raw = localStorage.getItem(SALLY_SKIP_KEY);
      if (raw !== null) {
        const n = Number(raw);
        if (isFinite(n) && n >= 0 && n <= 60) return n;
      }
    } catch (_) {}
    return 7;
  }

  function saveSallySkipSec(sec) {
    try { localStorage.setItem(SALLY_SKIP_KEY, String(sec)); } catch (_) {}
  }

  const state = {
    cfg: loadConfig(),
    activeTab: 'today',
    trendsSubTab: 'weight',
    selectedDate: localTodayIso(),
    showDetailedLog: false,
    targets: { calories: 2000, protein: 130, carbs: 220, fat: 65, goalWeight: 72, fiber: 30 },
    meals: [],
    dailySeries: [],
    weights: [],
    sallyLogs: [],
    sallyExercise: 'Push-ups',
    sallyPrepSec: 5,
    sallySkipSec: loadSallySkipSec(),
    sallyAudioName: '',
    selectedSallyIdx: null,
    weightRangeDays: 30,
    calRangeDays: 14,
    selectedWeightIdx: null,
    selectedCalIdx: null,
    isSyncing: false,
    modal: null,
    pendingSlot: defaultSlotByHour()
  };

  let autoSaveTimer = null;

  function getLastWeightKg() {
    if (state.weights && state.weights.length) {
      const sorted = state.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
      const latest = Number(sorted[sorted.length - 1].weightKg);
      if (isFinite(latest) && latest >= 35 && latest <= 180) return round1(latest);
    }
    const gw = Number(state.targets && state.targets.goalWeight);
    if (isFinite(gw) && gw >= 35 && gw <= 180) return round1(gw);
    return 70.0;
  }

  function renderWeightWheel(idPrefix, initialKg) {
    const clamped = Math.max(35, Math.min(180.9, round1(Number(initialKg) || getLastWeightKg())));
    const whole = Math.floor(clamped);
    const dec = Math.round((clamped - whole) * 10) % 10;

    let wholeItems = '';
    for (let w = 35; w <= 180; w++) {
      wholeItems += `<div class="wheel-item tabular ${w === whole ? 'active' : ''}" data-val="${w}">${w}</div>`;
    }
    let decItems = '';
    for (let d = 0; d <= 9; d++) {
      decItems += `<div class="wheel-item tabular ${d === dec ? 'active' : ''}" data-val="${d}">${d}</div>`;
    }

    return `
      <div class="wheel-wrap" data-wheel-id="${esc(idPrefix)}" data-initial-kg="${clamped.toFixed(1)}">
        <input type="hidden" id="${esc(idPrefix)}-val" value="${clamped.toFixed(1)}" />
        <div class="wheel-header">
          <button type="button" class="wheel-nudge" data-wheel-nudge="-0.1">−0.1</button>
          <span class="wheel-readout tabular" id="${esc(idPrefix)}-readout">${clamped.toFixed(1)} kg</span>
          <button type="button" class="wheel-nudge" data-wheel-nudge="0.1">+0.1</button>
        </div>
        <div class="wheel-picker">
          <div class="wheel-highlight"></div>
          <div class="wheel-drum whole" data-wheel-part="whole">
            <div class="wheel-spacer"></div>
            ${wholeItems}
            <div class="wheel-spacer"></div>
          </div>
          <span class="wheel-dot">.</span>
          <div class="wheel-drum dec" data-wheel-part="dec">
            <div class="wheel-spacer"></div>
            ${decItems}
            <div class="wheel-spacer"></div>
          </div>
          <span class="wheel-unit">kg</span>
        </div>
      </div>
    `;
  }

  function initWeightWheels(container, onChange) {
    if (!container) return;
    container.querySelectorAll('.wheel-wrap').forEach(wrap => {
      const idPrefix = wrap.dataset.wheelId;
      const wholeDrum = wrap.querySelector('[data-wheel-part="whole"]');
      const decDrum = wrap.querySelector('[data-wheel-part="dec"]');
      const hidden = wrap.querySelector(`#${idPrefix}-val`);
      const readout = wrap.querySelector(`#${idPrefix}-readout`);
      if (!wholeDrum || !decDrum || !hidden) return;

      const ITEM_H = 40;
      const MIN_W = 35;
      const MAX_W = 180;
      let currentVal = Number(wrap.dataset.initialKg) || getLastWeightKg();
      let isProgrammatic = false;
      let rafId = null;

      function highlightActive(drum, idx) {
        const items = drum.querySelectorAll('.wheel-item');
        items.forEach((el, i) => el.classList.toggle('active', i === idx));
      }

      function scrollToValue(val, smooth) {
        const clamped = Math.max(MIN_W, Math.min(MAX_W + 0.9, round1(val)));
        const whole = Math.floor(clamped);
        const dec = Math.round((clamped - whole) * 10) % 10;
        const wIdx = Math.max(0, Math.min(MAX_W - MIN_W, whole - MIN_W));
        const dIdx = Math.max(0, Math.min(9, dec));

        currentVal = round1(whole + dec / 10);
        hidden.value = currentVal.toFixed(1);
        if (readout) readout.textContent = `${currentVal.toFixed(1)} kg`;
        highlightActive(wholeDrum, wIdx);
        highlightActive(decDrum, dIdx);

        isProgrammatic = true;
        const behavior = smooth ? 'smooth' : 'auto';
        wholeDrum.scrollTo({ top: wIdx * ITEM_H, behavior });
        decDrum.scrollTo({ top: dIdx * ITEM_H, behavior });
        setTimeout(() => { isProgrammatic = false; }, smooth ? 260 : 40);
      }

      function syncFromScroll() {
        const wIdx = Math.max(0, Math.min(MAX_W - MIN_W, Math.round(wholeDrum.scrollTop / ITEM_H)));
        const dIdx = Math.max(0, Math.min(9, Math.round(decDrum.scrollTop / ITEM_H)));
        const nextVal = round1((MIN_W + wIdx) + dIdx / 10);
        highlightActive(wholeDrum, wIdx);
        highlightActive(decDrum, dIdx);
        if (nextVal !== currentVal) {
          currentVal = nextVal;
          hidden.value = currentVal.toFixed(1);
          if (readout) readout.textContent = `${currentVal.toFixed(1)} kg`;
          if (onChange && !isProgrammatic) onChange(currentVal, idPrefix);
        }
      }

      const onScroll = () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(syncFromScroll);
      };

      wholeDrum.addEventListener('scroll', onScroll, { passive: true });
      decDrum.addEventListener('scroll', onScroll, { passive: true });

      wrap.addEventListener('click', (e) => {
        const nudge = e.target.closest('[data-wheel-nudge]');
        if (nudge) {
          const delta = Number(nudge.dataset.wheelNudge) || 0;
          const next = Math.max(MIN_W, Math.min(MAX_W + 0.9, round1(currentVal + delta)));
          scrollToValue(next, true);
          if (onChange) onChange(next, idPrefix);
          return;
        }
        const item = e.target.closest('.wheel-item');
        if (item) {
          const drum = item.closest('.wheel-drum');
          const val = Number(item.dataset.val);
          if (drum === wholeDrum) {
            const dec = Math.round((currentVal - Math.floor(currentVal)) * 10) % 10;
            const next = round1(val + dec / 10);
            scrollToValue(next, true);
            if (onChange) onChange(next, idPrefix);
          } else if (drum === decDrum) {
            const whole = Math.floor(currentVal);
            const next = round1(whole + val / 10);
            scrollToValue(next, true);
            if (onChange) onChange(next, idPrefix);
          }
        }
      });

      // Set initial scroll position immediately
      scrollToValue(currentVal, false);
    });
  }

  function stopAutoSaveTimer() {
    if (autoSaveTimer) {
      clearInterval(autoSaveTimer);
      autoSaveTimer = null;
    }
  }

  function cancelAutoSave() {
    stopAutoSaveTimer();
    if (!state.modal || state.modal.kind !== 'snap') return;
    if (state.modal.autoSaveCancelled && state.modal.autoSaveSec === 0) return;
    state.modal.autoSaveSec = 0;
    state.modal.autoSaveCancelled = true;

    const box = document.getElementById('auto-save-box');
    if (box) {
      box.classList.add('paused');
      box.innerHTML = `<div class="auto-save-row"><span style="color:var(--muted);">Auto-save paused (edited) — tap Save when ready</span></div>`;
    }
    const saveBtn = document.getElementById('btn-save-meal');
    if (saveBtn && !state.modal.saving) {
      saveBtn.textContent = 'Save to Google Sheet';
    }
  }

  function startAutoSaveTimer() {
    stopAutoSaveTimer();
    if (!state.modal || state.modal.kind !== 'snap' || !state.modal.items.length) return;
    state.modal.autoSaveSec = 10;
    state.modal.autoSaveCancelled = false;

    autoSaveTimer = setInterval(() => {
      const m = state.modal;
      if (!m || m.kind !== 'snap' || m.autoSaveCancelled || m.saving || m.analyzing) {
        stopAutoSaveTimer();
        return;
      }
      m.autoSaveSec -= 1;

      const label = document.getElementById('auto-save-countdown');
      const fill = document.getElementById('auto-save-fill');
      const saveBtn = document.getElementById('btn-save-meal');
      if (label) label.textContent = `Auto-saving in ${Math.max(0, m.autoSaveSec)}s`;
      if (fill) fill.style.width = `${Math.max(0, (m.autoSaveSec / 10) * 100)}%`;
      if (saveBtn && !m.saving) {
        saveBtn.textContent = m.autoSaveSec > 0
          ? `Save Now (${m.autoSaveSec}s)`
          : 'Saving...';
      }

      if (m.autoSaveSec <= 0) {
        stopAutoSaveTimer();
        saveCurrentModalMeal(true);
      }
    }, 1000);
  }

  // --------------------------------------------------------------------------
  // THEME & TOAST
  // --------------------------------------------------------------------------
  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === 'dark' || theme === 'light') {
      root.setAttribute('data-theme', theme);
    } else {
      root.removeAttribute('data-theme');
    }
  }

  function showToast(msg, isError = false) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' error' : '');
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  // --------------------------------------------------------------------------
  // DATA ACCESS LAYER (Demo vs Live Google Apps Script)
  // --------------------------------------------------------------------------
  async function apiGet(action, params = {}) {
    const url = new URL(state.cfg.appsScriptUrl);
    url.searchParams.set('action', action);
    url.searchParams.set('userId', state.cfg.userId || 'raaghav');
    url.searchParams.set('pin', state.cfg.pin);
    url.searchParams.set('_t', String(Date.now()));
    Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));

    const res = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Apps Script GET failed.');
    return data;
  }

  async function apiPost(action, payload = {}) {
    const res = await fetch(state.cfg.appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, userId: state.cfg.userId || 'raaghav', pin: state.cfg.pin, ...payload })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Apps Script POST failed.');
    return data;
  }

  function computeDemoDailySeries(store) {
    const keys = Object.keys(store.mealsByDate || {}).sort().slice(-14);
    return keys.map(date => {
      const list = store.mealsByDate[date] || [];
      return list.reduce((acc, m) => {
        acc.calories += Math.round(Number(m.calories) || 0);
        acc.protein = round1(acc.protein + (Number(m.protein) || 0));
        acc.carbs = round1(acc.carbs + (Number(m.carbs) || 0));
        acc.fat = round1(acc.fat + (Number(m.fat) || 0));
        acc.fiber = round1(acc.fiber + (Number(m.fiber) || 0));
        acc.count += 1;
        return acc;
      }, { date, calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, count: 0 });
    });
  }

  async function loadBootstrap(dateIso) {
    state.selectedDate = dateIso || state.selectedDate;

    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      state.targets = { ...store.targets };
      state.meals = (store.mealsByDate[state.selectedDate] || []).slice();
      state.dailySeries = computeDemoDailySeries(store);
      state.weights = (store.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
      state.sallyLogs = (store.sallyLogs || []).slice();
      render();
      return;
    }

    state.isSyncing = true;
    renderHeaderStatus();
    try {
      const data = await apiGet('bootstrap', { date: state.selectedDate });
      if (data.sheetUrl || data.primaryModel || data.displayName || data.userId) {
        if (data.sheetUrl) state.cfg.sheetUrl = data.sheetUrl;
        if (data.primaryModel) state.cfg.primaryModel = data.primaryModel;
        if (data.displayName) state.cfg.displayName = data.displayName;
        if (data.userId) state.cfg.userId = data.userId;
        saveConfig(state.cfg);
      }
      state.targets = data.targets || state.targets;
      state.meals = data.meals || [];
      state.dailySeries = data.dailySeries || [];
      state.weights = (data.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
      state.sallyLogs = data.sallyLogs || [];
    } catch (err) {
      showToast(err.message || 'Failed to sync with Google Sheet.', true);
    } finally {
      state.isSyncing = false;
      render();
    }
  }

  async function persistMeal(mealPayload, optionalWeightKg, weightNote) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      const id = 'demo_' + Date.now();
      const saved = { id, ...mealPayload };
      if (!store.mealsByDate[saved.date]) store.mealsByDate[saved.date] = [];
      store.mealsByDate[saved.date].push(saved);

      if (optionalWeightKg !== null && optionalWeightKg !== '') {
        const w = round1(optionalWeightKg);
        const existing = store.weights.find(x => x.date === saved.date);
        if (existing) {
          existing.weightKg = w;
          existing.note = weightNote || 'Logged with meal';
        } else {
          store.weights.push({ date: saved.date, weightKg: w, note: weightNote || 'Logged with meal' });
        }
        store.weights.sort((a, b) => a.date.localeCompare(b.date));
      }

      saveDemoStore(store);
      if (mealPayload._thumbUrl) saveThumb(id, mealPayload._thumbUrl);
      await loadBootstrap(state.selectedDate);
      return saved;
    }

    const res = await apiPost('saveMeal', {
      ...mealPayload,
      optionalWeightKg: optionalWeightKg !== null && optionalWeightKg !== '' ? Number(optionalWeightKg) : undefined,
      weightNote: weightNote || ''
    });
    if (mealPayload._thumbUrl && res.id) saveThumb(res.id, mealPayload._thumbUrl);
    await loadBootstrap(state.selectedDate);
    return res.meal;
  }

  async function persistMealUpdate(updatedMeal) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      const list = store.mealsByDate[state.selectedDate] || [];
      const idx = list.findIndex(m => m.id === updatedMeal.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...updatedMeal };
        saveDemoStore(store);
      }
      await loadBootstrap(state.selectedDate);
      return true;
    }

    await apiPost('updateMeal', updatedMeal);
    await loadBootstrap(state.selectedDate);
    return true;
  }

  async function removeMeal(mealId) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      const list = store.mealsByDate[state.selectedDate] || [];
      store.mealsByDate[state.selectedDate] = list.filter(m => m.id !== mealId);
      saveDemoStore(store);
      await loadBootstrap(state.selectedDate);
      showToast('Meal removed.');
      return;
    }

    try {
      await apiPost('deleteMeal', { id: mealId });
      await loadBootstrap(state.selectedDate);
      showToast('Deleted meal from Google Sheet.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function persistWeight(dateStr, weightKg, note) {
    const w = round1(weightKg);
    if (!isFinite(w) || w < 20 || w > 350) {
      showToast('Enter a valid weight between 20 and 350 kg.', true);
      return false;
    }

    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      const existing = store.weights.find(x => x.date === dateStr);
      if (existing) {
        existing.weightKg = w;
        existing.note = note || '';
      } else {
        store.weights.push({ date: dateStr, weightKg: w, note: note || '' });
      }
      store.weights.sort((a, b) => a.date.localeCompare(b.date));
      saveDemoStore(store);
      await loadBootstrap(state.selectedDate);
      showToast(`Saved ${w} kg for ${formatDisplayDate(dateStr)}.`);
      return true;
    }

    try {
      const res = await apiPost('logWeight', { date: dateStr, weightKg: w, note: note || '' });
      state.weights = (res.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
      render();
      showToast(`Saved ${w} kg to Weight_Log tab.`);
      return true;
    } catch (err) {
      showToast(err.message, true);
      return false;
    }
  }

  async function removeWeight(dateStr) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      store.weights = store.weights.filter(x => x.date !== dateStr);
      saveDemoStore(store);
      await loadBootstrap(state.selectedDate);
      showToast('Weight entry deleted.');
      return;
    }

    try {
      const res = await apiPost('deleteWeight', { date: dateStr });
      state.weights = (res.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date));
      render();
      showToast('Removed weight row from Sheet.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function persistTargets(nextTargets) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      store.targets = { ...nextTargets };
      saveDemoStore(store);
      state.targets = { ...nextTargets };
      render();
      showToast('Updated daily targets (Demo Mode).');
      return;
    }

    try {
      const res = await apiPost('updateTargets', { targets: nextTargets });
      state.targets = res.targets || nextTargets;
      render();
      showToast('Saved targets to Google Sheet.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // --------------------------------------------------------------------------
  // RENDER HEADER & SHELL
  // --------------------------------------------------------------------------
  function renderHeaderStatus() {
    const pill = document.getElementById('status-pill');
    const pillText = document.getElementById('status-pill-text');
    const refreshBtn = document.getElementById('btn-refresh');
    const subtitleEl = document.getElementById('header-subtitle');

    const isLive = !state.cfg.demoMode && Boolean(state.cfg.appsScriptUrl);
    pill.classList.toggle('live', isLive);
    pillText.textContent = isLive ? 'Sheet ✓' : 'Demo Mode';
    refreshBtn.classList.toggle('spinning', state.isSyncing);
    if (subtitleEl) {
      subtitleEl.textContent = isLive && state.cfg.displayName
        ? `Hi, ${state.cfg.displayName}`
        : 'Photo Calorie & Weight';
    }

    const composer = document.getElementById('quick-composer');
    const mainView = document.getElementById('main-view');
    const showComposer = state.activeTab === 'today';
    composer.classList.toggle('hidden', !showComposer);
    mainView.classList.toggle('no-composer', !showComposer);

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });
  }

  // --------------------------------------------------------------------------
  // TAB 1: TODAY VIEW (Hybrid B + C)
  // --------------------------------------------------------------------------
  function getTodayTotals() {
    return state.meals.reduce((acc, m) => {
      acc.calories += Math.round(Number(m.calories) || 0);
      acc.protein = round1(acc.protein + (Number(m.protein) || 0));
      acc.carbs = round1(acc.carbs + (Number(m.carbs) || 0));
      acc.fat = round1(acc.fat + (Number(m.fat) || 0));
      acc.fiber = round1(acc.fiber + (Number(m.fiber) || 0));
      return acc;
    }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
  }

  function renderMiniRing(label, value, target, colorVar) {
    const r = 27;
    const circ = 2 * Math.PI * r;
    const ratio = Math.min(1, target ? value / target : 0);
    const offset = circ * (1 - ratio);
    return `
      <div class="macro-mini-item">
        <div class="mini-ring-wrap">
          <svg class="mini-ring-svg" viewBox="0 0 72 72">
            <circle class="mini-ring-track" cx="36" cy="36" r="${r}" />
            <circle class="mini-ring-progress" cx="36" cy="36" r="${r}"
              stroke="${colorVar}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
          </svg>
          <span class="mini-ring-val tabular">${round1(value)}g</span>
        </div>
        <span class="mini-ring-label">${label}</span>
        <span class="mini-ring-target tabular">/ ${target}g</span>
      </div>
    `;
  }

  function renderTodayTab() {
    const totals = getTodayTotals();
    const t = state.targets;
    const ratio = Math.min(1, totals.calories / (t.calories || 2000));
    const r = 78;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - ratio);
    const diff = (t.calories || 2000) - totals.calories;
    const isOver = diff < 0;

    const todayWeight = state.weights.find(w => w.date === state.selectedDate);
    const thumbs = getThumbMap();

    const slotsHtml = SLOTS.map(slot => {
      const slotMeals = state.meals.filter(m => m.mealType === slot);
      const slotKcal = slotMeals.reduce((s, m) => s + (Number(m.calories) || 0), 0);

      const itemsHtml = slotMeals.length === 0
        ? `<div class="slot-empty">No ${slot.toLowerCase()} logged yet — tap + Snap to scan a photo.</div>`
        : slotMeals.map(m => {
            const imgSrc = thumbs.get(m.id) || mealSvgDataUri(m.mealType);
            return `
              <div class="swipe-row" data-swipe-kind="meal" data-swipe-id="${esc(m.id)}">
                <div class="swipe-actions">
                  <button class="swipe-delete-btn" data-delete-meal="${esc(m.id)}" type="button">
                    ${trashIconSvg()}
                    <span>Delete</span>
                  </button>
                </div>
                <div class="swipe-content meal-item-card" data-edit-meal="${esc(m.id)}" style="cursor:pointer;">
                  <div class="meal-top">
                    <img class="meal-thumb" src="${imgSrc}" alt="${esc(m.title)}" />
                    <div class="meal-info">
                      <div class="meal-title-row">
                        <h4 class="meal-title">${esc(m.title)}</h4>
                        <span class="meal-kcal tabular">${Math.round(m.calories)} kcal</span>
                      </div>
                      <p class="meal-foods">${esc(m.foodItems)}</p>
                      ${m.notes ? `<span class="meal-note-tag">“${esc(m.notes)}”</span>` : ''}
                    </div>
                  </div>
                  <div class="meal-footer">
                    <span class="meal-macros tabular">
                      ${esc(m.time)} · P ${round1(m.protein)}g · C ${round1(m.carbs)}g · F ${round1(m.fat)}g · Fib ${round1(m.fiber)}g
                    </span>
                    <span style="font-size:12px; font-weight:600; color:var(--primary);">Edit</span>
                  </div>
                </div>
              </div>
            `;
          }).join('');

      return `
        <section class="card slot-card">
          <div class="slot-head">
            <div class="slot-title-wrap">
              <h3 class="slot-name">${slot}</h3>
              <span class="slot-kcal tabular">${slotKcal} kcal</span>
            </div>
            <button class="btn btn-secondary btn-sm" data-snap-slot="${slot}" type="button">
              + Snap
            </button>
          </div>
          ${itemsHtml}
        </section>
      `;
    }).join('');

    const mealCount = state.meals.length;
    const mealCountLabel = mealCount === 1 ? '1 meal logged' : `${mealCount} meals logged`;

    return `
      <!-- Date & Optional Weight Bar -->
      <div class="date-bar">
        <div class="date-nav">
          <button class="date-arrow" id="btn-prev-day" type="button" aria-label="Previous day">‹</button>
          <span class="date-label">${esc(formatDisplayDate(state.selectedDate))}</span>
          <button class="date-arrow" id="btn-next-day" type="button" aria-label="Next day">›</button>
          ${state.selectedDate !== localTodayIso()
            ? `<button class="btn btn-secondary btn-sm" id="btn-jump-today" type="button">Today</button>`
            : ''}
        </div>
        <button class="weight-quick-pill ${todayWeight ? 'logged' : ''}" id="btn-quick-weight" type="button">
          ${todayWeight ? `⚖️ ${todayWeight.weightKg} kg` : '+ Weight (optional)'}
        </button>
      </div>

      <!-- Hero Half-Screen Calorie Ring + 3 Small Macro Rings -->
      <section class="card hero-rings-card">
        <div class="hero-cal-wrap">
          <svg class="hero-cal-svg" viewBox="0 0 192 192">
            <circle class="hero-ring-track" cx="96" cy="96" r="${r}" />
            <circle class="hero-ring-progress ${isOver ? 'over' : ''}" cx="96" cy="96" r="${r}"
              stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
          </svg>
          <div class="hero-cal-center">
            <span class="hero-cal-value tabular">${totals.calories}</span>
            <span class="hero-cal-target tabular">/ ${t.calories} kcal</span>
            <span class="hero-cal-left ${isOver ? 'over' : ''} tabular">
              ${isOver ? `${Math.abs(diff)} over` : `${diff} left`}
            </span>
          </div>
        </div>

        <div class="macro-mini-grid">
          ${renderMiniRing('Protein', totals.protein, t.protein, 'var(--accent-p)')}
          ${renderMiniRing('Carbs', totals.carbs, t.carbs, 'var(--accent-c)')}
          ${renderMiniRing('Fat', totals.fat, t.fat, 'var(--accent-f)')}
        </div>

        <div class="hero-meta-row">
          <span class="fiber-pill tabular">Fiber ${round1(totals.fiber)}/${t.fiber}g</span>
          <span class="fiber-pill tabular">${mealCountLabel}</span>
        </div>
      </section>

      <!-- Detailed Log Toggle Button (Hidden by Default) -->
      <button type="button" id="btn-toggle-detailed-log" class="detailed-log-btn ${state.showDetailedLog ? 'open' : ''}">
        <div class="detailed-log-left">
          <span class="detailed-log-title">${state.showDetailedLog ? 'Hide Detailed Log' : 'Detailed Log'}</span>
          <span class="detailed-log-sub tabular">${mealCountLabel} · ${totals.calories} kcal</span>
        </div>
        <span class="detailed-log-chevron">⌄</span>
      </button>

      ${state.showDetailedLog ? `
        ${mealCount ? `<div class="swipe-hint-bar"><span>‹ Swipe left on any meal to delete</span></div>` : ''}
        ${slotsHtml}
      ` : ''}
    `;
  }

  // --------------------------------------------------------------------------
  // TAB 2: TRENDS & WEIGHT (Separate Tab)
  // --------------------------------------------------------------------------
  function renderWeightSvgChart(points, goalWeight) {
    if (!points.length) {
      return `<div class="slot-empty">No weights logged yet. Add your first optional entry above to start the chart.</div>`;
    }

    const W = 360;
    const H = 185;
    const padL = 38;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = points.map(p => p.weightKg);
    if (goalWeight) vals.push(goalWeight);
    let minVal = Math.floor((Math.min(...vals) - 1.2) * 2) / 2;
    let maxVal = Math.ceil((Math.max(...vals) + 1.2) * 2) / 2;
    if (maxVal - minVal < 2) {
      minVal -= 1;
      maxVal += 1;
    }

    const xAt = (idx) => points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
    const yAt = (v) => padT + ((maxVal - v) / (maxVal - minVal)) * plotH;

    const coords = points.map((p, i) => ({ x: xAt(i), y: yAt(p.weightKg), p, i }));
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

    const gridTicks = [minVal, round1((minVal + maxVal) / 2), maxVal];
    const gridHtml = gridTicks.map(v => {
      const y = yAt(v).toFixed(1);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3" stroke-width="1"/>
        <text x="${padL - 6}" y="${Number(y) + 4}" text-anchor="end" fill="var(--muted)" font-size="11">${v}</text>
      `;
    }).join('');

    const goalY = goalWeight ? yAt(goalWeight).toFixed(1) : null;
    const goalLine = goalY !== null ? `
      <line x1="${padL}" y1="${goalY}" x2="${W - padR}" y2="${goalY}" stroke="var(--warning)" stroke-dasharray="5 4" stroke-width="1.5"/>
      <text x="${W - padR}" y="${Number(goalY) - 5}" text-anchor="end" fill="var(--warning)" font-size="11" font-weight="600">Goal ${goalWeight} kg</text>
    ` : '';

    const activeIdx = state.selectedWeightIdx !== null && state.selectedWeightIdx < points.length
      ? state.selectedWeightIdx
      : points.length - 1;

    const dotsHtml = coords.map((c, i) => {
      const active = i === activeIdx;
      return `
        <g class="weight-dot" data-w-idx="${i}" style="cursor:pointer;">
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent"/>
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${active ? 5.5 : 3.8}"
            fill="${active ? 'var(--text)' : 'var(--accent-weight)'}" stroke="var(--accent-weight)" stroke-width="2"/>
        </g>
      `;
    }).join('');

    const xLabels = coords.length === 1
      ? `<text x="${coords[0].x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--muted)" font-size="11">${formatShortDate(coords[0].p.date)}</text>`
      : `
        <text x="${coords[0].x.toFixed(1)}" y="${H - 6}" text-anchor="start" fill="var(--muted)" font-size="11">${formatShortDate(coords[0].p.date)}</text>
        <text x="${coords[coords.length - 1].x.toFixed(1)}" y="${H - 6}" text-anchor="end" fill="var(--muted)" font-size="11">${formatShortDate(coords[coords.length - 1].p.date)}</text>
      `;

    const sel = points[activeIdx];

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="wGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#00C7BE" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#007AFF" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridHtml}
        ${goalLine}
        ${areaPath ? `<path d="${areaPath}" fill="url(#wGrad)"/>` : ''}
        ${coords.length > 1 ? `<path d="${linePath}" fill="none" stroke="var(--accent-weight)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
        ${dotsHtml}
        ${xLabels}
      </svg>
      <div class="chart-readout">
        <span class="tabular"><strong>${esc(sel.date)}</strong> · <strong>${sel.weightKg} kg</strong></span>
        <span style="color: var(--muted);">${esc(sel.note || 'Tap any dot to inspect')}</span>
      </div>
    `;
  }

  function renderCalorieSvgChart(series, targetKcal) {
    if (!series.length) {
      return `<div class="slot-empty">Log meals to view your daily calorie & protein trend.</div>`;
    }

    const W = 360;
    const H = 175;
    const padL = 38;
    const padR = 12;
    const padT = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxCal = Math.max(targetKcal * 1.15, ...series.map(d => d.calories), 1000);
    const barSlot = plotW / series.length;
    const barW = Math.max(8, Math.min(26, barSlot * 0.62));
    const yAt = (v) => padT + ((maxCal - v) / maxCal) * plotH;

    const activeIdx = state.selectedCalIdx !== null && state.selectedCalIdx < series.length
      ? state.selectedCalIdx
      : series.length - 1;

    const targetY = yAt(targetKcal).toFixed(1);
    const barsHtml = series.map((d, i) => {
      const x = padL + i * barSlot + (barSlot - barW) / 2;
      const y = yAt(d.calories);
      const h = Math.max(3, padT + plotH - y);
      const over = d.calories > targetKcal * 1.05;
      const active = i === activeIdx;
      return `
        <g class="cal-bar" data-c-idx="${i}" style="cursor:pointer;">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4"
            fill="${over ? 'var(--warning)' : 'var(--primary)'}"
            opacity="${active ? '1' : '0.68'}"
            stroke="${active ? 'var(--text)' : 'none'}" stroke-width="1.5" />
        </g>
      `;
    }).join('');

    const sel = series[activeIdx];

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1"/>
        <line x1="${padL}" y1="${targetY}" x2="${W - padR}" y2="${targetY}" stroke="var(--accent-p)" stroke-dasharray="4 4" stroke-width="1.5"/>
        <text x="${padL - 5}" y="${Number(targetY) + 4}" text-anchor="end" fill="var(--accent-p)" font-size="11">${targetKcal}</text>
        ${barsHtml}
        <text x="${padL}" y="${H - 6}" text-anchor="start" fill="var(--muted)" font-size="11">${formatShortDate(series[0].date)}</text>
        <text x="${W - padR}" y="${H - 6}" text-anchor="end" fill="var(--muted)" font-size="11">${formatShortDate(series[series.length - 1].date)}</text>
      </svg>
      <div class="chart-readout">
        <span class="tabular"><strong>${esc(sel.date)}</strong> · <strong>${sel.calories} kcal</strong></span>
        <span class="tabular" style="color: var(--muted);">P ${round1(sel.protein)}g · ${sel.count} meals</span>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // BRING SALLY UP ENGINE (Audio IndexedDB + 5s Countdown + Live Timer + Sheet)
  // --------------------------------------------------------------------------
  const SALLY_FULL_SEC = 205; // 3:25 full song ("Flower" by Moby)
  const SALLY_CUES = [
    [4, 'DOWN'], [8, 'UP'], [12, 'DOWN'], [15, 'UP'], [19, 'DOWN'], [23, 'UP'], [27, 'DOWN'],
    [34, 'UP'], [38, 'DOWN'], [42, 'UP'], [46, 'DOWN'], [50, 'UP'], [53, 'DOWN'], [57, 'UP'],
    [61, 'DOWN'], [65, 'UP'], [69, 'DOWN'], [76, 'UP'], [80, 'DOWN'], [84, 'UP'], [88, 'DOWN'],
    [91, 'UP'], [95, 'DOWN'], [99, 'UP'], [103, 'DOWN'], [107, 'UP'], [111, 'DOWN'], [118, 'UP'],
    [122, 'DOWN'], [126, 'UP'], [130, 'DOWN'], [134, 'UP'], [137, 'DOWN'], [141, 'UP'], [145, 'DOWN'],
    [153, 'UP'], [157, 'DOWN'], [160, 'UP'], [164, 'DOWN'], [168, 'UP'], [172, 'DOWN'], [176, 'UP'],
    [180, 'DOWN'], [183, 'UP'], [187, 'DOWN'], [191, 'UP'], [195, 'DOWN'], [199, 'UP'], [205, 'DONE']
  ];

  const sallyRun = {
    phase: 'idle', // 'idle' | 'countdown' | 'running'
    saving: false,
    prepLeft: 5,
    elapsedSec: 0,
    targetSec: SALLY_FULL_SEC,
    startedAt: 0,
    prepId: null,
    timerId: null,
    lastCueIdx: -1,
    currentCue: 'READY',
    audioUrl: null,
    audioEl: null,
    audioCtx: null
  };

  function getEffectiveSallySkip(buffer) {
    const raw = Number(state.sallySkipSec);
    const skip = isFinite(raw) && raw >= 0 ? raw : 7;
    if (!buffer || !isFinite(buffer.duration)) return skip;
    return Math.min(skip, Math.max(0, buffer.duration - 5));
  }

  function getSallyTargetSec() {
    if (sallyRun.decodedBuffer && isFinite(sallyRun.decodedBuffer.duration)) {
      const skip = getEffectiveSallySkip(sallyRun.decodedBuffer);
      return Math.max(10, Math.round(sallyRun.decodedBuffer.duration - skip));
    }
    return SALLY_FULL_SEC;
  }

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${pad2(m)}:${pad2(rem)}`;
  }

  function formatMmSsDec(totalSec) {
    const clamped = Math.max(0, Number(totalSec) || 0);
    const m = Math.floor(clamped / 60);
    const rem = Math.floor(clamped % 60);
    const tenth = Math.floor((clamped - Math.floor(clamped)) * 10);
    return `${pad2(m)}:${pad2(rem)}.${tenth}`;
  }

  function openSallyAudioDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('SnapCalAudioDB', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function ensureAudioCtx() {
    if (navigator.audioSession) {
      try { navigator.audioSession.type = 'playback'; } catch (_) {}
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!sallyRun.audioCtx) sallyRun.audioCtx = new Ctx();
    if (sallyRun.audioCtx.state === 'suspended') {
      sallyRun.audioCtx.resume().catch(() => {});
    }
    return sallyRun.audioCtx;
  }

  async function decodeSallyBuffer(arrayBuffer) {
    const ctx = ensureAudioCtx();
    if (!ctx || !arrayBuffer) return null;
    // Slice copy because decodeAudioData detaches the passed ArrayBuffer
    const copy = arrayBuffer.slice(0);
    return new Promise((resolve, reject) => {
      try {
        const res = ctx.decodeAudioData(copy, resolve, reject);
        if (res && typeof res.then === 'function') {
          res.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  async function loadSallyAudioFromDB() {
    try {
      const db = await openSallyAudioDB();
      const tx = db.transaction('audio', 'readonly');
      const req = tx.objectStore('audio').get('song');
      req.onsuccess = async () => {
        const rec = req.result;
        if (!rec) return;
        let buf = rec.buffer || null;
        if (!buf && rec.blob && typeof rec.blob.arrayBuffer === 'function') {
          buf = await rec.blob.arrayBuffer();
        }
        if (buf) {
          sallyRun.rawAudioBuffer = buf;
          sallyRun.decodedBuffer = null; // Decode lazily on user gesture if AudioContext not unlocked yet
          state.sallyAudioName = rec.name || 'Bring Sally Up';
          if (state.activeTab === 'trends' && state.trendsSubTab === 'sally') render();
        }
      };
    } catch (_) {}
  }

  async function saveSallyAudioFile(file) {
    try {
      showToast(`Loading "${file.name}"...`);
      const arrayBuffer = await file.arrayBuffer();
      // Verify iOS Web Audio can decode this file immediately
      const decoded = await decodeSallyBuffer(arrayBuffer);
      if (!decoded) throw new Error('Audio format could not be decoded.');

      sallyRun.rawAudioBuffer = arrayBuffer;
      sallyRun.decodedBuffer = decoded;
      state.sallyAudioName = file.name;

      const db = await openSallyAudioDB();
      const tx = db.transaction('audio', 'readwrite');
      tx.objectStore('audio').put({ id: 'song', name: file.name, buffer: arrayBuffer });

      render();
      showToast(`Ready! "${file.name}" (${formatMmSs(decoded.duration)}) saved offline.`);
    } catch (err) {
      showToast('Could not decode this audio file. Try an MP3, M4A, or WAV file.', true);
    }
  }

  async function clearSallyAudioFromDB() {
    stopSallyMediaAndTimers();
    try {
      const db = await openSallyAudioDB();
      const tx = db.transaction('audio', 'readwrite');
      tx.objectStore('audio').delete('song');
    } catch (_) {}
    sallyRun.rawAudioBuffer = null;
    sallyRun.decodedBuffer = null;
    state.sallyAudioName = '';
    render();
    showToast('Switched to built-in voice + beat cues.');
  }

  async function toggleTestSallySong() {
    if (sallyRun.testSource) {
      stopSallyMediaAndTimers();
      render();
      return;
    }
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    if (!sallyRun.decodedBuffer && sallyRun.rawAudioBuffer) {
      try {
        sallyRun.decodedBuffer = await decodeSallyBuffer(sallyRun.rawAudioBuffer);
      } catch (_) {
        showToast('Could not decode saved song. Please re-load MP3/M4A.', true);
        return;
      }
    }
    if (!sallyRun.decodedBuffer) {
      playTone(660, 180, 0.24);
      speakCue('Bring Sally up');
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = sallyRun.decodedBuffer;
    src.connect(ctx.destination);
    src.onended = () => {
      if (sallyRun.testSource === src) {
        sallyRun.testSource = null;
        render();
      }
    };
    const skip = getEffectiveSallySkip(sallyRun.decodedBuffer);
    sallyRun.testSource = src;
    src.start(0, skip);
    render();
  }

  function speakCue(text) {
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05;
      u.pitch = 1.0;
      u.volume = 1.0;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  function playTone(freq, durationMs, gainVal = 0.22) {
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch (_) {}
  }

  function stopSallyMediaAndTimers() {
    if (sallyRun.prepId) {
      clearInterval(sallyRun.prepId);
      sallyRun.prepId = null;
    }
    if (sallyRun.timerId) {
      clearInterval(sallyRun.timerId);
      sallyRun.timerId = null;
    }
    if (sallyRun.beatId) {
      clearInterval(sallyRun.beatId);
      sallyRun.beatId = null;
    }
    if (sallyRun.audioSource) {
      try { sallyRun.audioSource.stop(); } catch (_) {}
      try { sallyRun.audioSource.disconnect(); } catch (_) {}
      sallyRun.audioSource = null;
    }
    if (sallyRun.testSource) {
      try { sallyRun.testSource.stop(); } catch (_) {}
      try { sallyRun.testSource.disconnect(); } catch (_) {}
      sallyRun.testSource = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function updateSallyTimerDom() {
    const timeEl = document.getElementById('sally-time-display');
    const cueEl = document.getElementById('sally-cue-display');
    const ringEl = document.getElementById('sally-ring-progress');
    if (!timeEl || !cueEl || !ringEl) return;

    const r = 84;
    const circ = 2 * Math.PI * r;

    if (sallyRun.phase === 'countdown') {
      timeEl.textContent = String(sallyRun.prepLeft);
      cueEl.textContent = 'GET IN POSITION';
      cueEl.className = 'sally-cue-pill prep';
      ringEl.setAttribute('class', 'sally-ring-progress countdown');
      const ratio = sallyRun.prepLeft / (state.sallyPrepSec || 5);
      ringEl.style.strokeDashoffset = (circ * (1 - ratio)).toFixed(1);
    } else if (sallyRun.phase === 'running') {
      const targetSec = sallyRun.targetSec || SALLY_FULL_SEC;
      timeEl.textContent = formatMmSsDec(sallyRun.elapsedSec);
      const cue = sallyRun.currentCue;
      cueEl.textContent = cue === 'UP' ? 'SALLY UP ▲' : cue === 'DOWN' ? 'SALLY DOWN ▼' : 'HOLD READY';
      cueEl.className = 'sally-cue-pill ' + (cue === 'UP' ? 'up' : cue === 'DOWN' ? 'down' : '');
      ringEl.setAttribute('class', 'sally-ring-progress' + (sallyRun.elapsedSec >= targetSec ? ' done' : ''));
      const ratio = Math.min(1, sallyRun.elapsedSec / targetSec);
      ringEl.style.strokeDashoffset = (circ * (1 - ratio)).toFixed(1);
    }
  }

  function startSallyChallenge() {
    stopSallyMediaAndTimers();

    // Unlock Web Audio + Media session + SpeechSynthesis synchronously inside user tap
    const ctx = ensureAudioCtx();
    playTone(520, 90, 0.2);

    // Pre-decode saved song during the 5s countdown so it fires instantly at 0s
    if (!sallyRun.decodedBuffer && sallyRun.rawAudioBuffer) {
      decodeSallyBuffer(sallyRun.rawAudioBuffer)
        .then(buf => { sallyRun.decodedBuffer = buf; })
        .catch(() => {});
    }

    if (!sallyRun.rawAudioBuffer && 'speechSynthesis' in window) {
      try {
        const unlock = new SpeechSynthesisUtterance('');
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      } catch (_) {}
    }

    sallyRun.phase = 'countdown';
    sallyRun.prepLeft = state.sallyPrepSec || 5;
    sallyRun.elapsedSec = 0;
    sallyRun.lastCueIdx = -1;
    sallyRun.currentCue = 'PREP';
    render();
    updateSallyTimerDom();

    sallyRun.prepId = setInterval(() => {
      sallyRun.prepLeft -= 1;
      if (sallyRun.prepLeft > 0) {
        playTone(520, 90, 0.2);
        updateSallyTimerDom();
      } else {
        clearInterval(sallyRun.prepId);
        sallyRun.prepId = null;
        beginSallySongAndTimer();
      }
    }, 1000);
  }

  function beginSallySongAndTimer() {
    const ctx = ensureAudioCtx();
    playTone(880, 180, 0.24);
    sallyRun.phase = 'running';
    sallyRun.startedAt = performance.now();
    sallyRun.elapsedSec = 0;
    sallyRun.lastCueIdx = -1;
    sallyRun.currentCue = 'UP';

    let playingRealSong = false;
    sallyRun.targetSec = SALLY_FULL_SEC;
    if (ctx && sallyRun.decodedBuffer) {
      try {
        const skip = getEffectiveSallySkip(sallyRun.decodedBuffer);
        const src = ctx.createBufferSource();
        src.buffer = sallyRun.decodedBuffer;
        src.connect(ctx.destination);
        sallyRun.audioSource = src;
        sallyRun.targetSec = Math.max(10, Math.round(sallyRun.decodedBuffer.duration - skip));
        src.start(0, skip);
        playingRealSong = true;
      } catch (_) {}
    }

    if (!playingRealSong) {
      // Built-in default mode: spoken cues + steady rhythmic pulse (~100 BPM)
      speakCue('Go! Hold up');
      let beatCount = 0;
      sallyRun.beatId = setInterval(() => {
        if (sallyRun.phase !== 'running') return;
        beatCount += 1;
        playTone(beatCount % 4 === 1 ? 220 : 165, 70, 0.14);
      }, 600);
    }

    render();
    updateSallyTimerDom();

    sallyRun.timerId = setInterval(() => {
      if (sallyRun.phase !== 'running') return;
      const elapsed = (performance.now() - sallyRun.startedAt) / 1000;
      sallyRun.elapsedSec = elapsed;

      // Sync visual UP/DOWN cue (and speak + chime if no MP3 song is playing)
      for (let i = sallyRun.lastCueIdx + 1; i < SALLY_CUES.length; i++) {
        if (elapsed >= SALLY_CUES[i][0]) {
          sallyRun.lastCueIdx = i;
          const cue = SALLY_CUES[i][1];
          sallyRun.currentCue = cue;
          if (!playingRealSong) {
            if (cue === 'UP') {
              playTone(760, 140, 0.22);
              speakCue('Bring Sally up');
            } else if (cue === 'DOWN') {
              playTone(340, 160, 0.22);
              speakCue('Bring Sally down');
            }
          }
        } else {
          break;
        }
      }

      updateSallyTimerDom();

      if (elapsed >= (sallyRun.targetSec || SALLY_FULL_SEC)) {
        finishSallyChallenge(true);
      }
    }, 100);
  }

  function cancelSallyChallenge() {
    stopSallyMediaAndTimers();
    sallyRun.phase = 'idle';
    sallyRun.elapsedSec = 0;
    sallyRun.startedAt = 0;
    render();
  }

  async function finishSallyChallenge(completedSong = false) {
    if (sallyRun.saving) return;
    const targetSec = sallyRun.targetSec || SALLY_FULL_SEC;
    const liveElapsed = sallyRun.startedAt ? (performance.now() - sallyRun.startedAt) / 1000 : sallyRun.elapsedSec;
    const rawElapsed = Math.max(sallyRun.elapsedSec || 0, liveElapsed || 0);
    const durationSec = round1(Math.min(targetSec, Math.max(0.5, rawElapsed)));
    stopSallyMediaAndTimers();
    sallyRun.phase = 'idle';
    sallyRun.elapsedSec = 0;
    sallyRun.startedAt = 0;

    if (durationSec < 2) {
      render();
      showToast('Stopped under 2s — attempt not logged.');
      return;
    }

    const durationFmt = formatMmSs(durationSec);
    const prevBest = state.sallyLogs.reduce((max, x) => Math.max(max, Number(x.durationSec) || 0), 0);
    const isPb = durationSec > prevBest;

    sallyRun.saving = true;
    render();

    const result = await persistSallyLog({
      date: localTodayIso(),
      time: currentHm(),
      exercise: state.sallyExercise || 'Push-ups',
      durationSec,
      durationFmt,
      completed: completedSong || durationSec >= targetSec
    });

    sallyRun.saving = false;
    render();

    if (!result || !result.ok) {
      const msg = (result && result.error) || 'Failed to save Bring Sally Up attempt.';
      if (/Unknown POST action/i.test(msg)) {
        showToast('Apps Script needs redeploy (New version) to save Sally logs.', true);
      } else {
        showToast(msg, true);
      }
      return;
    }

    if (completedSong) {
      showToast(`🏆 Full song completed (${durationFmt})!`);
    } else if (isPb && prevBest > 0) {
      showToast(`🔥 New Personal Best: ${durationFmt}! Logged.`);
    } else {
      showToast(`Logged Bring Sally Up: ${durationFmt} (${state.sallyExercise}).`);
    }
  }

  async function persistSallyLog(entry) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      if (!store.sallyLogs) store.sallyLogs = [];
      store.sallyLogs.push({ id: 'demo_s_' + Date.now(), ...entry });
      saveDemoStore(store);
      state.sallyLogs = store.sallyLogs.slice();
      return { ok: true };
    }

    try {
      const res = await apiPost('logSally', entry);
      if (Array.isArray(res.sallyLogs)) {
        state.sallyLogs = res.sallyLogs;
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Failed to log Sally attempt.' };
    }
  }

  async function removeSallyLog(id) {
    if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
      const store = loadDemoStore();
      store.sallyLogs = (store.sallyLogs || []).filter(x => x.id !== id);
      saveDemoStore(store);
      state.sallyLogs = store.sallyLogs.slice();
      render();
      showToast('Attempt deleted.');
      return;
    }

    try {
      const res = await apiPost('deleteSally', { id });
      state.sallyLogs = res.sallyLogs || [];
      render();
      showToast('Removed attempt from Sheet.');
    } catch (err) {
      showToast(err.message || 'Failed to delete attempt.', true);
    }
  }

  function renderSallySvgChart(logs) {
    if (!logs.length) {
      return `<div class="slot-empty">Complete your first attempt above to see your progress curve here.</div>`;
    }

    const W = 360;
    const H = 190;
    const padL = 42;
    const padR = 14;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxSec = Math.max(SALLY_FULL_SEC, ...logs.map(l => Number(l.durationSec) || 0));
    const xAt = (idx) => logs.length === 1 ? padL + plotW / 2 : padL + (idx / (logs.length - 1)) * plotW;
    const yAt = (v) => padT + ((maxSec - v) / maxSec) * plotH;

    const coords = logs.map((l, i) => ({ x: xAt(i), y: yAt(Number(l.durationSec) || 0), l, i }));
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

    const ticks = [0, 60, 120, 180, SALLY_FULL_SEC];
    const gridHtml = ticks.map(v => {
      const y = yAt(v).toFixed(1);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="3 3" stroke-width="1"/>
        <text x="${padL - 6}" y="${Number(y) + 4}" text-anchor="end" fill="var(--muted)" font-size="11">${formatMmSs(v)}</text>
      `;
    }).join('');

    const goalY = yAt(SALLY_FULL_SEC).toFixed(1);
    const goalLine = `
      <line x1="${padL}" y1="${goalY}" x2="${W - padR}" y2="${goalY}" stroke="var(--accent-weight)" stroke-dasharray="5 4" stroke-width="1.5"/>
      <text x="${W - padR}" y="${Number(goalY) - 5}" text-anchor="end" fill="var(--accent-weight)" font-size="11" font-weight="600">Full Song 03:25</text>
    `;

    const activeIdx = state.selectedSallyIdx !== null && state.selectedSallyIdx < logs.length
      ? state.selectedSallyIdx
      : logs.length - 1;

    const dotsHtml = coords.map((c, i) => {
      const active = i === activeIdx;
      return `
        <g data-s-idx="${i}" style="cursor:pointer;">
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent"/>
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${active ? 5.5 : 3.8}"
            fill="${active ? 'var(--text)' : 'var(--primary)'}" stroke="var(--primary)" stroke-width="2"/>
        </g>
      `;
    }).join('');

    const xLabels = coords.length === 1
      ? `<text x="${coords[0].x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--muted)" font-size="11">${formatShortDate(coords[0].l.date)}</text>`
      : `
        <text x="${coords[0].x.toFixed(1)}" y="${H - 6}" text-anchor="start" fill="var(--muted)" font-size="11">${formatShortDate(coords[0].l.date)}</text>
        <text x="${coords[coords.length - 1].x.toFixed(1)}" y="${H - 6}" text-anchor="end" fill="var(--muted)" font-size="11">${formatShortDate(coords[coords.length - 1].l.date)}</text>
      `;

    const sel = logs[activeIdx];

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        <defs>
          <linearGradient id="sallyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#007AFF" stop-opacity="0.30"/>
            <stop offset="100%" stop-color="#5856D6" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridHtml}
        ${goalLine}
        ${areaPath ? `<path d="${areaPath}" fill="url(#sallyGrad)"/>` : ''}
        ${coords.length > 1 ? `<path d="${linePath}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
        ${dotsHtml}
        ${xLabels}
      </svg>
      <div class="chart-readout">
        <span class="tabular"><strong>${esc(sel.date)} · ${esc(sel.time)}</strong></span>
        <span class="tabular"><strong>${esc(sel.durationFmt || formatMmSs(sel.durationSec))}</strong> · ${esc(sel.exercise)}</span>
      </div>
    `;
  }

  function renderSallySubTab() {
    const logs = state.sallyLogs.slice();
    const todayIso = localTodayIso();
    const todayCount = logs.filter(l => l.date === todayIso).length;
    const bestSec = logs.reduce((m, l) => Math.max(m, Number(l.durationSec) || 0), 0);
    const bestPct = Math.min(100, Math.round((bestSec / SALLY_FULL_SEC) * 100));

    const r = 84;
    const circ = 2 * Math.PI * r;
    const isRunning = sallyRun.phase === 'running';
    const isCountdown = sallyRun.phase === 'countdown';
    const isIdle = sallyRun.phase === 'idle';
    const displayTargetSec = isRunning ? (sallyRun.targetSec || SALLY_FULL_SEC) : getSallyTargetSec();

    const ringOffset = isIdle ? circ : (isCountdown ? 0 : circ * (1 - Math.min(1, sallyRun.elapsedSec / displayTargetSec)));

    const recentRows = logs.slice().reverse().slice(0, 15).map(l => `
      <div class="swipe-row" data-swipe-kind="sally" data-swipe-id="${esc(l.id)}">
        <div class="swipe-actions">
          <button class="swipe-delete-btn" data-del-sally="${esc(l.id)}" type="button">
            ${trashIconSvg()}
            <span>Delete</span>
          </button>
        </div>
        <div class="swipe-content weight-row">
          <div>
            <strong class="tabular">${esc(l.durationFmt || formatMmSs(l.durationSec))}</strong>
            <span style="color: var(--muted); font-size: 12px; margin-left: 8px;">${esc(l.exercise)}</span>
            <div style="color: var(--muted); font-size: 12px;">${esc(l.date)} · ${esc(l.time)}${l.completed ? ' · 🏆 Completed' : ''}</div>
          </div>
          <span class="fiber-pill tabular">${Math.min(100, Math.round(((Number(l.durationSec) || 0) / SALLY_FULL_SEC) * 100))}%</span>
        </div>
      </div>
    `).join('');

    return `
      <!-- Bring Sally Up Challenge Hero Card -->
      <section class="card sally-hero">
        <div class="section-header" style="width:100%;">
          <div class="chip-group">
            ${['Push-ups', 'Squats', 'Plank'].map(ex => `
              <button type="button" class="chip-btn ${state.sallyExercise === ex ? 'active' : ''}" data-sally-ex="${ex}" ${!isIdle ? 'disabled' : ''}>${ex}</button>
            `).join('')}
          </div>
          <div class="chip-group">
            ${[3, 5, 10].map(sec => `
              <button type="button" class="chip-btn ${state.sallyPrepSec === sec ? 'active' : ''}" data-sally-prep="${sec}" ${!isIdle ? 'disabled' : ''}>${sec}s</button>
            `).join('')}
          </div>
        </div>

        <!-- Timer Progress Ring -->
        <div class="sally-ring-wrap">
          <svg class="sally-ring-svg" viewBox="0 0 204 204">
            <circle class="hero-ring-track" cx="102" cy="102" r="${r}" />
            <circle id="sally-ring-progress" class="sally-ring-progress ${isCountdown ? 'countdown' : ''}" cx="102" cy="102" r="${r}"
              stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${ringOffset.toFixed(1)}" />
          </svg>
          <div class="sally-ring-center">
            <span id="sally-time-display" class="sally-time-big tabular">
              ${isIdle ? '00:00' : (isCountdown ? String(sallyRun.prepLeft) : formatMmSsDec(sallyRun.elapsedSec))}
            </span>
            <span id="sally-cue-display" class="sally-cue-pill ${isCountdown ? 'prep' : ''}">
              ${isIdle ? `READY · ${state.sallyPrepSec}S PREP` : (isCountdown ? 'GET IN POSITION' : 'SALLY UP ▲')}
            </span>
            <span style="font-size:12px; color:var(--muted);" class="tabular">Target ${formatMmSs(displayTargetSec)}</span>
          </div>
        </div>

        <!-- Big Start / Stop Action Button -->
        ${isIdle ? `
          <button type="button" id="btn-sally-start" class="sally-big-btn start" ${sallyRun.saving ? 'disabled' : ''}>
            ${sallyRun.saving ? 'Saving to Google Sheet...' : `▶ START (${state.sallyPrepSec}s Countdown)`}
          </button>
        ` : (isCountdown ? `
          <button type="button" id="btn-sally-cancel" class="sally-big-btn stop">
            ✕ Cancel Countdown
          </button>
        ` : `
          <button type="button" id="btn-sally-stop" class="sally-big-btn stop">
            ■ STOP &amp; LOG TIME
          </button>
        `)}

        <!-- Audio Source Bar -->
        <div class="sally-audio-bar">
          <div class="sally-audio-top">
            <div style="min-width:0; flex:1;">
              <div style="font-size:12px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${state.sallyAudioName ? `🎵 ${esc(state.sallyAudioName)}` : '🗣️ Built-in Voice + Beat Cues'}
              </div>
              <div style="font-size:12px; color:var(--muted);">
                ${state.sallyAudioName ? `Saved offline · starts at ${state.sallySkipSec}s` : 'Load MP3, M4A, or WAV once for the real song'}
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-shrink:0;">
              ${state.sallyAudioName ? `
                <button type="button" id="btn-sally-test-audio" class="btn btn-secondary btn-sm" ${!isIdle ? 'disabled' : ''}>
                  ${sallyRun.testSource ? '■ Stop' : '▶ Test'}
                </button>
              ` : ''}
              <button type="button" id="btn-sally-pick-audio" class="btn btn-secondary btn-sm" ${!isIdle ? 'disabled' : ''}>
                ${state.sallyAudioName ? 'Change' : 'Load Song'}
              </button>
              ${state.sallyAudioName ? `
                <button type="button" id="btn-sally-clear-audio" class="btn btn-secondary btn-sm" ${!isIdle ? 'disabled' : ''}>×</button>
              ` : ''}
            </div>
          </div>
          ${state.sallyAudioName ? `
            <div class="sally-skip-row">
              <span style="font-size:12px; color:var(--muted); font-weight:600;">Pre-skip intro</span>
              <div class="chip-group">
                ${[0, 5, 7, 10].map(sec => `
                  <button type="button" class="chip-btn ${state.sallySkipSec === sec ? 'active' : ''}" data-sally-skip="${sec}" ${!isIdle ? 'disabled' : ''}>${sec}s</button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </section>

      <!-- KPI Strip -->
      <div class="kpi-row">
        <div class="kpi-box">
          <span class="kpi-label">Personal Best</span>
          <span class="kpi-val tabular" style="color:var(--primary);">${bestSec ? formatMmSs(bestSec) : '—'}</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Today</span>
          <span class="kpi-val tabular">${todayCount} ${todayCount === 1 ? 'try' : 'tries'}</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Song Done</span>
          <span class="kpi-val tabular" style="color:var(--accent-weight);">${bestPct}%</span>
        </div>
      </div>

      <!-- Recent Attempts -->
      ${logs.length ? `
        <section class="card">
          <div class="section-header">
            <h3 style="margin:0; font-size:15px;">Recent Attempts</h3>
            <span style="font-size:12px; color:var(--muted);">Swipe left to delete</span>
          </div>
          <div class="weight-list">${recentRows}</div>
        </section>
      ` : ''}

      <!-- Progress Chart at the End of Page -->
      <section class="card">
        <div class="section-header">
          <div>
            <h3 style="margin:0; font-size:15px;">Bring Sally Up Progress</h3>
            <span style="font-size:12px; color:var(--muted);">${logs.length} total attempt${logs.length === 1 ? '' : 's'}</span>
          </div>
          <span class="fiber-pill tabular">Goal 03:25</span>
        </div>
        ${renderSallySvgChart(logs)}
      </section>
    `;
  }

  function renderTrendsTab() {
    const subTabBar = `
      <div class="subtab-bar" role="tablist">
        <button type="button" class="subtab-btn ${state.trendsSubTab === 'weight' ? 'active' : ''}" data-trends-sub="weight">
          Weight &amp; Calories
        </button>
        <button type="button" class="subtab-btn ${state.trendsSubTab === 'sally' ? 'active' : ''}" data-trends-sub="sally">
          Bring Sally Up
        </button>
      </div>
    `;

    if (state.trendsSubTab === 'sally') {
      return subTabBar + renderSallySubTab();
    }

    const today = localTodayIso();
    const sortedWeights = state.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
    const cutoff = state.weightRangeDays === 'all'
      ? ''
      : shiftDateIso(today, -Number(state.weightRangeDays));
    const filteredWeights = cutoff
      ? sortedWeights.filter(w => w.date >= cutoff)
      : sortedWeights;

    const latestW = sortedWeights.length ? sortedWeights[sortedWeights.length - 1] : null;
    const prevW = sortedWeights.length >= 2 ? sortedWeights[sortedWeights.length - 2] : null;
    const delta = latestW && prevW ? round1(latestW.weightKg - prevW.weightKg) : null;
    const goalW = state.targets.goalWeight || 72;
    const toGoal = latestW ? round1(latestW.weightKg - goalW) : null;

    const filteredCal = state.dailySeries.slice(-state.calRangeDays);
    const avgCal = filteredCal.length
      ? Math.round(filteredCal.reduce((s, d) => s + d.calories, 0) / filteredCal.length)
      : 0;
    const avgProt = filteredCal.length
      ? round1(filteredCal.reduce((s, d) => s + d.protein, 0) / filteredCal.length)
      : 0;

    const historyRows = sortedWeights.slice().reverse().slice(0, 12).map(w => `
      <div class="swipe-row" data-swipe-kind="weight" data-swipe-id="${esc(w.date)}">
        <div class="swipe-actions">
          <button class="swipe-delete-btn" data-del-weight="${esc(w.date)}" type="button">
            ${trashIconSvg()}
            <span>Delete</span>
          </button>
        </div>
        <div class="swipe-content weight-row">
          <div>
            <strong class="tabular">${w.weightKg} kg</strong>
            <span style="color: var(--muted); font-size: 12px; margin-left: 8px;">${esc(w.date)}</span>
            ${w.note ? `<div style="color: var(--muted); font-size: 12px;">${esc(w.note)}</div>` : ''}
          </div>
          <span style="color: var(--muted); font-size: 12px;">‹</span>
        </div>
      </div>
    `).join('');

    return subTabBar + `
      <!-- Optional Weight Logger Card -->
      <section class="card" style="display:flex; flex-direction:column; gap:12px;">
        <div class="section-header">
          <div>
            <h2 style="margin:0; font-size:16px;">Weight Log <span style="color: var(--muted); font-weight:500; font-size:12px;">(Optional)</span></h2>
          </div>
          <span class="fiber-pill tabular">Goal ${goalW} kg</span>
        </div>

        <div class="kpi-row">
          <div class="kpi-box">
            <span class="kpi-label">Latest</span>
            <span class="kpi-val tabular">${latestW ? `${latestW.weightKg} kg` : '—'}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">vs Prev</span>
            <span class="kpi-val tabular" style="color:${delta !== null && delta <= 0 ? 'var(--accent-weight)' : 'var(--text)'};">
              ${delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta} kg`}
            </span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">To Goal</span>
            <span class="kpi-val tabular">${toGoal === null ? '—' : `${toGoal > 0 ? '+' : ''}${toGoal} kg`}</span>
          </div>
        </div>

        <form id="weight-form" class="field-grid">
          <div class="field full">
            <label for="w-date">Date</label>
            <input id="w-date" class="input" type="date" value="${esc(state.selectedDate)}" required />
          </div>
          <div class="field full">
            <label>Weight (Scroll Wheel — defaults to last weight)</label>
            ${renderWeightWheel('tr-w', getLastWeightKg())}
          </div>
          <div class="field full">
            <label for="w-note">Optional Note</label>
            <input id="w-note" class="input" type="text" placeholder="Morning fasted, after workout..." />
          </div>
          <div class="field full">
            <button class="btn btn-primary btn-full" type="submit">Save Weight Entry</button>
          </div>
        </form>
      </section>

      <!-- Weight Tracking Chart Card -->
      <section class="card">
        <div class="section-header">
          <h3 style="margin:0; font-size:15px;">Weight Trend Chart</h3>
          <div class="chip-group">
            ${[14, 30, 90, 'all'].map(r => `
              <button class="chip-btn ${state.weightRangeDays === r ? 'active' : ''}" data-w-range="${r}" type="button">
                ${r === 'all' ? 'All' : `${r}D`}
              </button>
            `).join('')}
          </div>
        </div>
        ${renderWeightSvgChart(filteredWeights, goalW)}
      </section>

      <!-- Daily Calories & Protein Trend Card -->
      <section class="card">
        <div class="section-header">
          <div>
            <h3 style="margin:0; font-size:15px;">Calorie Intake Trend</h3>
            <span class="tabular" style="font-size:12px; color: var(--muted);">Avg ${avgCal} kcal · ${avgProt}g protein / day</span>
          </div>
          <div class="chip-group">
            ${[7, 14].map(d => `
              <button class="chip-btn ${state.calRangeDays === d ? 'active' : ''}" data-c-range="${d}" type="button">${d}D</button>
            `).join('')}
          </div>
        </div>
        ${renderCalorieSvgChart(filteredCal, state.targets.calories)}
      </section>

      <!-- Recent Weight History -->
      ${sortedWeights.length ? `
        <section class="card">
          <div class="section-header">
            <h3 style="margin:0; font-size:15px;">Recent Weight Entries</h3>
            <span style="font-size:12px; color:var(--muted);">Swipe left to delete</span>
          </div>
          <div class="weight-list">${historyRows}</div>
        </section>
      ` : ''}
    `;
  }

  // --------------------------------------------------------------------------
  // TAB 3: SETTINGS & GOOGLE SHEET CONNECTION
  // --------------------------------------------------------------------------
  function renderSettingsTab() {
    const t = state.targets;
    const isLive = !state.cfg.demoMode && Boolean(state.cfg.appsScriptUrl);

    return `
      <!-- Google Sheet & Apps Script Connection -->
      <section class="card" style="display:flex; flex-direction:column; gap:12px;">
        <div class="section-header">
          <h2 style="margin:0; font-size:16px;">Google Sheet & Gemini Sync</h2>
          <span class="fiber-pill">${isLive ? 'Live Connected' : 'Demo Mode'}</span>
        </div>

        <div class="${isLive ? 'banner-info' : 'banner-warn'}">
          ${isLive
            ? `Connected to your Google Sheet via Apps Script. Active AI model: <strong>${esc(state.cfg.primaryModel || 'Gemini AI')}</strong>.`
            : 'Currently running in offline Demo Mode. Connect your Apps Script URL + PIN below to scan real food photos with Gemini and log to your Google Sheet.'}
        </div>

        ${state.cfg.sheetUrl ? `
          <a class="btn btn-secondary btn-full" href="${esc(state.cfg.sheetUrl)}" target="_blank" rel="noopener">
            Open My Google Sheet ↗
          </a>
        ` : ''}

        <form id="conn-form" class="field-grid">
          <div class="field full">
            <label for="cfg-url">Apps Script Web App URL</label>
            <input id="cfg-url" class="input" type="url" value="${esc(state.cfg.appsScriptUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
          </div>
          <div class="field">
            <label for="cfg-user">User ID</label>
            <input id="cfg-user" class="input" type="text" value="${esc(state.cfg.userId || 'raaghav')}" placeholder="e.g. raaghav or mad" autocapitalize="none" autocomplete="username" />
          </div>
          <div class="field">
            <label for="cfg-pin">Personal PIN</label>
            <input id="cfg-pin" class="input" type="password" value="${esc(state.cfg.pin)}" placeholder="e.g. 2468" />
          </div>
          <div class="field full" style="display:flex; flex-direction:row; gap:8px;">
            <button class="btn btn-primary" style="flex:1;" type="submit" id="btn-test-conn">Save & Test Connection</button>
            ${state.cfg.appsScriptUrl ? `
              <button class="btn btn-secondary" type="button" id="btn-toggle-demo">
                ${state.cfg.demoMode ? 'Use Live' : 'Use Demo'}
              </button>
            ` : ''}
          </div>
        </form>

        ${state.cfg.appsScriptUrl ? `
          <div style="padding-top:10px; border-top:1px solid var(--border-subtle); display:flex; flex-direction:column; gap:8px;">
            <div style="font-size:12px; font-weight:600; color:var(--muted);">Share Setup Link with Another User (No PIN included)</div>
            <div style="display:flex; gap:8px;">
              <input id="invite-user-id" class="input" style="flex:1;" type="text" value="mad" placeholder="User ID (e.g. mad)" autocapitalize="none" />
              <button type="button" id="btn-copy-invite" class="btn btn-secondary btn-sm">Copy Link</button>
            </div>
          </div>
        ` : ''}
      </section>

      <!-- Daily Targets Editor -->
      <section class="card" style="display:flex; flex-direction:column; gap:12px;">
        <h3 style="margin:0; font-size:15px;">Daily Targets & Goal Weight</h3>
        <form id="targets-form" class="field-grid">
          <div class="field">
            <label for="t-cal">Daily Calories (kcal)</label>
            <input id="t-cal" class="input" type="number" value="${t.calories}" min="800" max="6000" required />
          </div>
          <div class="field">
            <label for="t-gw">Goal Weight (kg)</label>
            <input id="t-gw" class="input" type="number" step="0.1" value="${t.goalWeight}" min="30" max="250" required />
          </div>
          <div class="field">
            <label for="t-p">Protein (g)</label>
            <input id="t-p" class="input" type="number" value="${t.protein}" min="20" max="400" required />
          </div>
          <div class="field">
            <label for="t-c">Carbs (g)</label>
            <input id="t-c" class="input" type="number" value="${t.carbs}" min="20" max="700" required />
          </div>
          <div class="field">
            <label for="t-f">Fat (g)</label>
            <input id="t-f" class="input" type="number" value="${t.fat}" min="10" max="300" required />
          </div>
          <div class="field">
            <label for="t-fib">Fiber (g)</label>
            <input id="t-fib" class="input" type="number" value="${t.fiber}" min="5" max="100" required />
          </div>
          <div class="field full">
            <button class="btn btn-primary btn-full" type="submit">Save Targets</button>
          </div>
        </form>
      </section>

      <!-- Appearance & Demo Controls -->
      <section class="card" style="display:flex; flex-direction:column; gap:12px;">
        <div class="section-header">
          <h3 style="margin:0; font-size:15px;">Theme</h3>
          <div class="chip-group">
            ${['auto', 'dark', 'light'].map(th => `
              <button class="chip-btn ${state.cfg.theme === th ? 'active' : ''}" data-theme-choice="${th}" type="button">
                ${th.charAt(0).toUpperCase() + th.slice(1)}
              </button>
            `).join('')}
          </div>
        </div>
        <button class="btn btn-secondary btn-full" id="btn-reset-demo" type="button">Reset Demo Data</button>

        <details style="font-size:12px; color:var(--muted);">
          <summary style="cursor:pointer; font-weight:600; color:var(--text);">3-Minute Live Setup Checklist</summary>
          <ol style="padding-left:18px; margin:8px 0 0; display:flex; flex-direction:column; gap:6px;">
            <li>Open your pre-created Google Sheet → <strong>Extensions → Apps Script</strong>.</li>
            <li>Paste <code>apps-script/Code.gs</code>, then in <strong>Project Settings → Script properties</strong> add <code>GEMINI_API_KEY</code> (free from Google AI Studio) and <code>APP_PIN</code>.</li>
            <li>Click <strong>Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>) and paste the <code>/exec</code> URL above.</li>
          </ol>
        </details>
      </section>
    `;
  }

  // --------------------------------------------------------------------------
  // BOTTOM SHEET MODALS (SNAP/AI BREAKDOWN & QUICK WEIGHT)
  // --------------------------------------------------------------------------
  function getModalTotals() {
    if (!state.modal || !state.modal.items) return { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    return state.modal.items.reduce((acc, it) => {
      const m = Number(it.mult) || 1;
      acc.calories += Math.round((Number(it.calories) || 0) * m);
      acc.protein = round1(acc.protein + (Number(it.protein_g) || 0) * m);
      acc.carbs = round1(acc.carbs + (Number(it.carbs_g) || 0) * m);
      acc.fat = round1(acc.fat + (Number(it.fat_g) || 0) * m);
      acc.fiber = round1(acc.fiber + (Number(it.fiber_g) || 0) * m);
      return acc;
    }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
  }

  function renderModal() {
    const backdrop = document.getElementById('modal-backdrop');
    const sheet = document.getElementById('modal-sheet');
    if (!state.modal) {
      backdrop.classList.add('hidden');
      sheet.innerHTML = '';
      return;
    }

    backdrop.classList.remove('hidden');

    if (state.modal.kind === 'editMeal') {
      const em = state.modal;
      const slotPills = SLOTS.map(s => `
        <button type="button" class="slot-pill-btn ${em.mealType === s ? 'active' : ''}" data-edit-slot="${s}">${s}</button>
      `).join('');
      sheet.innerHTML = `
        <div class="modal-handle"></div>
        <div class="section-header">
          <h3 style="margin:0; font-size:16px;">Edit Meal <span style="color:var(--muted); font-size:12px;">${esc(em.time || '')}</span></h3>
          <button class="btn btn-secondary btn-sm" id="btn-close-modal" type="button">Cancel</button>
        </div>

        <form id="edit-meal-form" class="field-grid">
          <div class="field full">
            <label>Meal Slot</label>
            <div class="slot-pills">${slotPills}</div>
          </div>
          <div class="field full">
            <label for="em-title">Title</label>
            <input id="em-title" class="input" type="text" value="${esc(em.title)}" required />
          </div>
          <div class="field full">
            <label for="em-items">Food Items</label>
            <input id="em-items" class="input" type="text" value="${esc(em.foodItems)}" placeholder="e.g. 2 Dosas, Sambar, 2 Boiled Eggs" />
          </div>
          <div class="field full">
            <label for="em-notes">Note</label>
            <input id="em-notes" class="input" type="text" value="${esc(em.notes)}" placeholder="e.g. less oil, home-cooked" />
          </div>

          <div class="field full">
            <button type="button" class="btn btn-secondary btn-sm btn-full" id="btn-edit-recalc" ${em.recalculating ? 'disabled' : ''}>
              ${em.recalculating ? 'Recalculating macros...' : '✨ Recalculate Calories from Edited Items'}
            </button>
          </div>

          <div class="field full">
            <div class="section-header">
              <label style="margin:0;">Quick Portion Scale</label>
              <div class="mult-pills">
                ${[0.5, 0.75, 1.25, 1.5, 2].map(f => `
                  <button type="button" class="mult-btn" data-edit-scale="${f}">${f}x</button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="field">
            <label for="em-cal">Calories (kcal)</label>
            <input id="em-cal" class="input tabular" type="number" min="0" max="6000" value="${Math.round(em.calories)}" required />
          </div>
          <div class="field">
            <label for="em-p">Protein (g)</label>
            <input id="em-p" class="input tabular" type="number" step="0.1" min="0" value="${round1(em.protein)}" required />
          </div>
          <div class="field">
            <label for="em-c">Carbs (g)</label>
            <input id="em-c" class="input tabular" type="number" step="0.1" min="0" value="${round1(em.carbs)}" required />
          </div>
          <div class="field">
            <label for="em-f">Fat (g)</label>
            <input id="em-f" class="input tabular" type="number" step="0.1" min="0" value="${round1(em.fat)}" required />
          </div>
          <div class="field full">
            <label for="em-fib">Fiber (g)</label>
            <input id="em-fib" class="input tabular" type="number" step="0.1" min="0" value="${round1(em.fiber)}" required />
          </div>

          <div class="field full" style="display:flex; flex-direction:row; gap:8px;">
            <button class="btn btn-primary" style="flex:1;" type="submit" ${em.saving ? 'disabled' : ''}>
              ${em.saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button class="btn btn-danger" type="button" id="btn-edit-delete" ${em.saving ? 'disabled' : ''}>Delete</button>
          </div>
        </form>
      `;
      return;
    }

    if (state.modal.kind === 'quickWeight') {
      const existing = state.weights.find(w => w.date === state.selectedDate);
      const startKg = existing ? existing.weightKg : getLastWeightKg();
      sheet.innerHTML = `
        <div class="modal-handle"></div>
        <div class="section-header">
          <h3 style="margin:0; font-size:16px;">Log Weight <span style="color:var(--muted); font-size:12px;">(Optional)</span></h3>
          <button class="btn btn-secondary btn-sm" id="btn-close-modal" type="button">Close</button>
        </div>
        <form id="modal-weight-form" class="field-grid">
          <div class="field full">
            <label for="mw-date">Date</label>
            <input id="mw-date" class="input" type="date" value="${esc(state.selectedDate)}" required />
          </div>
          <div class="field full">
            <label>Weight</label>
            ${renderWeightWheel('mw-w', startKg)}
          </div>
          <div class="field full">
            <label for="mw-note">Optional Note</label>
            <input id="mw-note" class="input" type="text" value="${existing ? esc(existing.note) : ''}" placeholder="Morning fasted..." />
          </div>
          <div class="field full" style="display:flex; flex-direction:row; gap:8px;">
            <button class="btn btn-primary" style="flex:1;" type="submit">Save Weight</button>
            <button class="btn btn-secondary" type="button" id="btn-goto-trends">View Chart</button>
          </div>
        </form>
      `;
      initWeightWheels(sheet);
      return;
    }

    // Snap & AI Breakdown modal
    const m = state.modal;
    const totals = getModalTotals();

    const previewHtml = m.photo
      ? `
        <div class="preview-box">
          <img src="${m.photo.dataUrl}" alt="Meal preview" />
          <span class="preview-badge tabular">Compressed ${m.photo.kb} KB JPEG</span>
        </div>
      `
      : `
        <div class="banner-info">
          <strong>Text / Quick Meal Scan</strong> — describe quantities or add a photo anytime.
        </div>
      `;

    const slotPills = SLOTS.map(s => `
      <button type="button" class="slot-pill-btn ${m.mealType === s ? 'active' : ''}" data-modal-slot="${s}">${s}</button>
    `).join('');

    let resultsSection = '';
    const scanMode = m.scanMode === 'detailed' ? 'detailed' : 'fast';

    if (m.analyzing) {
      resultsSection = `
        <div class="banner-info">
          <strong>Analyzing your meal...</strong>
          Please wait a moment.
        </div>
      `;
    } else if (m.items && m.items.length) {
      const itemCards = m.items.map((it, idx) => {
        const mult = Number(it.mult) || 1;
        const cal = Math.round((Number(it.calories) || 0) * mult);
        return `
          <div class="breakdown-item">
            <div class="section-header">
              <div style="min-width:0; flex:1;">
                <div style="font-size:13px; font-weight:700;">${esc(it.name)}</div>
                <div class="tabular" style="font-size:12px; color:var(--muted);">
                  P ${round1(it.protein_g * mult)}g · C ${round1(it.carbs_g * mult)}g · F ${round1(it.fat_g * mult)}g · Fib ${round1(it.fiber_g * mult)}g
                </div>
              </div>
              <span class="conf-badge ${esc(it.confidence || 'Med')}">${esc(it.confidence || 'Med')}</span>
              <button type="button" class="meal-del-btn" data-remove-item="${idx}">×</button>
            </div>
            <div class="mult-row">
              <div class="mult-pills">
                ${[0.5, 1, 1.5, 2].map(x => `
                  <button type="button" class="mult-btn ${mult === x ? 'active' : ''}" data-item-idx="${idx}" data-mult="${x}">${x}x</button>
                `).join('')}
              </div>
              <div style="display:flex; align-items:center; gap:4px;">
                <input class="kcal-inline tabular" type="number" min="0" max="5000" value="${cal}" data-edit-kcal="${idx}" aria-label="Calories" />
                <span style="font-size:12px; color:var(--muted);">kcal</span>
              </div>
            </div>
          </div>
        `;
      }).join('');

      const autoSaveActive = !m.autoSaveCancelled && m.autoSaveSec > 0 && !m.saving;
      const autoSaveBox = autoSaveActive
        ? `
          <div id="auto-save-box" class="auto-save-box">
            <div class="auto-save-row">
              <span id="auto-save-countdown" class="tabular">Auto-saving in ${m.autoSaveSec}s</span>
              <button type="button" class="auto-save-pause" id="btn-pause-autosave">Pause</button>
            </div>
            <div class="auto-save-track">
              <div id="auto-save-fill" class="auto-save-fill" style="width:${(m.autoSaveSec / 10) * 100}%;"></div>
            </div>
          </div>
        `
        : (m.autoSaveCancelled && !m.saving ? `
          <div id="auto-save-box" class="auto-save-box paused">
            <div class="auto-save-row">
              <span style="color:var(--muted);">Auto-save paused (edited) — tap Save when ready</span>
            </div>
          </div>
        ` : '');

      resultsSection = `
        <div class="card" style="background:var(--surface-2); display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div>
            <div style="font-size:12px; color:var(--muted);">Total (${esc(m.mealType)})</div>
            <div class="tabular" style="font-size:18px; font-weight:800;">${totals.calories} kcal</div>
          </div>
          <div class="tabular" style="text-align:right; font-size:12px; color:var(--muted);">
            <div>P ${totals.protein}g · C ${totals.carbs}g</div>
            <div>F ${totals.fat}g · Fib ${totals.fiber}g</div>
          </div>
        </div>

        ${m.assumptions ? `<div style="font-size:12px; color:var(--muted);">${esc(m.assumptions)}</div>` : ''}

        <div style="display:flex; flex-direction:column; gap:8px;">
          ${itemCards}
        </div>

        <!-- Add Item Manually -->
        <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-add-item">
          ${m.showAddItem ? 'Hide Manual Item' : '+ Add Item Manually'}
        </button>
        ${m.showAddItem ? `
          <div class="field-grid" style="padding:10px; border-radius:12px; background:var(--surface-2); border:1px solid var(--border);">
            <div class="field full">
              <label for="add-it-name">Food Name</label>
              <input id="add-it-name" class="input" type="text" placeholder="e.g. 1 tsp ghee / Curd bowl" />
            </div>
            <div class="field">
              <label for="add-it-cal">Calories</label>
              <input id="add-it-cal" class="input" type="number" value="100" min="0" />
            </div>
            <div class="field">
              <label for="add-it-p">Protein (g)</label>
              <input id="add-it-p" class="input" type="number" step="0.5" value="2" min="0" />
            </div>
            <div class="field">
              <label for="add-it-c">Carbs (g)</label>
              <input id="add-it-c" class="input" type="number" step="0.5" value="12" min="0" />
            </div>
            <div class="field">
              <label for="add-it-f">Fat (g)</label>
              <input id="add-it-f" class="input" type="number" step="0.5" value="4" min="0" />
            </div>
            <div class="field full">
              <button type="button" class="btn btn-secondary btn-sm btn-full" id="btn-confirm-add-item">Add to Meal</button>
            </div>
          </div>
        ` : ''}

        <!-- Collapsed Optional Weight Accordion -->
        <button type="button" class="accordion-btn" id="btn-toggle-opt-weight">
          <span>+ Optional: Log today's weight (kg)</span>
          <span>${m.showWeight ? '▲' : '▼'}</span>
        </button>
        ${m.showWeight ? `
          <div class="field-grid" style="padding:10px; border-radius:12px; background:var(--surface-2); border:1px solid var(--border);">
            <div class="field full">
              <label>Weight</label>
              ${renderWeightWheel('opt-w', m.optionalWeight ? Number(m.optionalWeight) : getLastWeightKg())}
            </div>
            <div class="field full">
              <label for="opt-w-note">Weight Note</label>
              <input id="opt-w-note" class="input" type="text" value="${esc(m.weightNote)}" placeholder="Morning fasted" />
            </div>
          </div>
        ` : ''}

        ${autoSaveBox}

        <button type="button" class="btn btn-primary btn-full" id="btn-save-meal" ${m.saving ? 'disabled' : ''}>
          ${m.saving ? 'Saving to Google Sheet...' : (autoSaveActive ? `Save Now (${m.autoSaveSec}s)` : 'Save to Google Sheet')}
        </button>
      `;
    }

    sheet.innerHTML = `
      <div class="modal-handle"></div>
      <div class="section-header">
        <h3 style="margin:0; font-size:16px;">Snap & AI Meal Breakdown</h3>
        <button class="btn btn-secondary btn-sm" id="btn-close-modal" type="button">Cancel</button>
      </div>

      ${previewHtml}

      <div class="field">
        <label>Meal Slot</label>
        <div class="slot-pills">${slotPills}</div>
      </div>

      <div class="field">
        <label for="modal-note">Context Note (optional — improves oil/portion accuracy)</label>
        <input id="modal-note" class="input" type="text" value="${esc(m.note)}" placeholder="e.g. home-cooked, 1 tsp ghee, 2 phulkas" />
      </div>

      <div class="section-header">
        <span style="font-size:12px; font-weight:600; color:var(--muted);">Scan Speed</span>
        <div class="chip-group">
          <button type="button" class="chip-btn ${scanMode === 'fast' ? 'active' : ''}" data-scan-mode="fast">⚡ Fast (&lt;5s)</button>
          <button type="button" class="chip-btn ${scanMode === 'detailed' ? 'active' : ''}" data-scan-mode="detailed">🎯 Detailed</button>
        </div>
      </div>

      <button type="button" class="btn ${m.items && m.items.length ? 'btn-secondary' : 'btn-primary'} btn-full" id="btn-run-analyze" ${m.analyzing ? 'disabled' : ''}>
        ${m.items && m.items.length ? 'Re-Analyze' : 'Analyze Meal'}
      </button>

      ${resultsSection}
    `;

    if (m.showWeight) {
      initWeightWheels(sheet, (val) => {
        if (state.modal) {
          state.modal.optionalWeight = val.toFixed(1);
          cancelAutoSave();
        }
      });
    }
  }

  // --------------------------------------------------------------------------
  // MODAL ACTIONS
  // --------------------------------------------------------------------------
  function openSnapModal({ photo = null, note = '', mealType = null, autoAnalyze = false }) {
    stopAutoSaveTimer();
    state.modal = {
      kind: 'snap',
      photo,
      note,
      mealType: mealType || defaultSlotByHour(),
      scanMode: 'fast',
      title: '',
      assumptions: '',
      items: [],
      analyzing: false,
      saving: false,
      autoSaveSec: 0,
      autoSaveCancelled: false,
      showAddItem: false,
      showWeight: false,
      optionalWeight: '',
      weightNote: ''
    };
    renderModal();
    if (autoAnalyze) analyzeCurrentModal();
  }

  async function analyzeCurrentModal() {
    if (!state.modal || state.modal.kind !== 'snap') return;
    const m = state.modal;
    if (!m.photo && !String(m.note || '').trim()) {
      showToast('Add a photo or type a short meal note first.', true);
      return;
    }

    stopAutoSaveTimer();
    m.analyzing = true;
    m.autoSaveSec = 0;
    m.autoSaveCancelled = false;
    renderModal();

    try {
      let res;
      if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
        await new Promise(r => setTimeout(r, 320));
        res = runDemoAnalyze(m.note, m.mealType, Boolean(m.photo));
      } else {
        res = await apiPost('analyzeMeal', {
          imageBase64: m.photo ? m.photo.base64 : '',
          mimeType: m.photo ? m.photo.mimeType : '',
          note: m.note,
          mealType: m.mealType,
          scanMode: m.scanMode || 'fast'
        });
      }

      const a = res.analysis || {};
      m.title = a.title || m.note || 'Logged Meal';
      if (a.suggestedMealType && SLOTS.includes(a.suggestedMealType) && !m.slotLocked) {
        m.mealType = a.suggestedMealType;
      }
      m.assumptions = a.assumptions || '';
      m.items = (a.items || []).map(it => ({ ...it, mult: Number(it.mult) || 1 }));
    } catch (err) {
      showToast(err.message || 'AI scan failed.', true);
    } finally {
      if (state.modal && state.modal === m) {
        m.analyzing = false;
        if (m.items.length > 0) {
          m.autoSaveSec = 10;
          m.autoSaveCancelled = false;
        }
        renderModal();
        if (m.items.length > 0) {
          startAutoSaveTimer();
        }
      }
    }
  }

  async function saveCurrentModalMeal(isAuto = false) {
    stopAutoSaveTimer();
    const m = state.modal;
    if (!m || !m.items.length || m.saving) return;

    const totals = getModalTotals();
    const summary = m.items
      .map(it => (it.mult && it.mult !== 1) ? `${it.name} (${it.mult}x)` : it.name)
      .join(', ');

    m.saving = true;
    renderModal();

    try {
      await persistMeal(
        {
          date: state.selectedDate,
          time: currentHm(),
          mealType: m.mealType,
          title: m.title || m.items[0].name,
          foodItems: summary,
          calories: totals.calories,
          protein: totals.protein,
          carbs: totals.carbs,
          fat: totals.fat,
          fiber: totals.fiber,
          notes: m.note || '',
          _thumbUrl: m.photo ? m.photo.thumbUrl : ''
        },
        m.optionalWeight,
        m.weightNote
      );
      state.modal = null;
      renderModal();
      showToast(isAuto ? `Auto-saved ${totals.calories} kcal to ${m.mealType}!` : `Logged ${totals.calories} kcal to ${m.mealType}!`);
    } catch (err) {
      m.saving = false;
      renderModal();
      showToast(err.message || 'Failed to save meal.', true);
    }
  }

  // --------------------------------------------------------------------------
  // MAIN RENDER & EVENT DELEGATION
  // --------------------------------------------------------------------------
  function render() {
    renderHeaderStatus();
    const main = document.getElementById('main-view');
    if (state.activeTab === 'today') {
      main.innerHTML = renderTodayTab();
    } else if (state.activeTab === 'trends') {
      main.innerHTML = renderTrendsTab();
      initWeightWheels(main);
    } else {
      main.innerHTML = renderSettingsTab();
    }
  }

  function wireSwipeToDelete(main) {
    let active = null;
    let suppressClick = false;

    function closeAll(exceptRow) {
      main.querySelectorAll('.swipe-row.open').forEach(r => {
        if (r === exceptRow) return;
        const c = r.querySelector('.swipe-content');
        if (c) c.style.transform = 'translate3d(0, 0, 0)';
        r.classList.remove('open', 'swiping');
      });
    }

    main.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.swipe-actions')) return;
      const row = e.target.closest('.swipe-row');
      closeAll(row);
      if (!row) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const content = row.querySelector('.swipe-content');
      if (!content) return;
      const baseOffset = row.classList.contains('open') ? -88 : 0;

      active = {
        row,
        content,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseOffset,
        offset: baseOffset,
        locked: false,
        cancelled: false,
        width: row.getBoundingClientRect().width || 320
      };
    });

    main.addEventListener('pointermove', (e) => {
      if (!active || active.cancelled || e.pointerId !== active.pointerId) return;
      const dx = e.clientX - active.startX;
      const dy = e.clientY - active.startY;

      if (!active.locked) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          active.cancelled = true;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          active.locked = true;
          active.row.classList.add('dragging', 'swiping');
          try {
            active.row.setPointerCapture(e.pointerId);
          } catch (_) {}
        } else {
          return;
        }
      }

      const minOffset = -active.width * 0.72;
      let next = active.baseOffset + dx;
      if (next > 12) next = 12;
      if (next < minOffset) next = minOffset;
      active.offset = next;
      active.content.style.transform = `translate3d(${next.toFixed(1)}px, 0, 0)`;
    });

    function finishSwipe(e) {
      if (!active || e.pointerId !== active.pointerId) return;
      const cur = active;
      active = null;
      cur.row.classList.remove('dragging');
      if (cur.cancelled || !cur.locked) return;

      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 160);

      const fullThreshold = -Math.max(150, cur.width * 0.46);
      if (cur.offset <= fullThreshold) {
        cur.content.style.transform = 'translate3d(-100%, 0, 0)';
        cur.row.classList.add('removing');
        const kind = cur.row.dataset.swipeKind;
        const id = cur.row.dataset.swipeId;
        setTimeout(() => {
          if (kind === 'meal') removeMeal(id);
          else if (kind === 'weight') removeWeight(id);
          else if (kind === 'sally') removeSallyLog(id);
        }, 180);
      } else if (cur.offset <= -44) {
        cur.row.classList.add('open', 'swiping');
        cur.content.style.transform = 'translate3d(-88px, 0, 0)';
      } else {
        cur.row.classList.remove('open', 'swiping');
        cur.content.style.transform = 'translate3d(0, 0, 0)';
      }
    }

    main.addEventListener('pointerup', finishSwipe);
    main.addEventListener('pointercancel', finishSwipe);
    main.addEventListener('click', (e) => {
      if (suppressClick && e.target.closest('.swipe-content')) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  function wireStaticListeners() {
    // Bottom nav
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (sallyRun.phase !== 'idle') cancelSallyChallenge();
        state.activeTab = btn.dataset.tab;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    // Header actions
    document.getElementById('status-pill').addEventListener('click', () => {
      state.activeTab = 'settings';
      render();
    });

    document.getElementById('btn-refresh').addEventListener('click', () => {
      loadBootstrap(state.selectedDate);
    });

    // Composer & Hidden file inputs
    const camInput = document.getElementById('camera-input');
    const galInput = document.getElementById('gallery-input');

    document.getElementById('btn-composer-camera').addEventListener('click', () => {
      state.pendingSlot = defaultSlotByHour();
      camInput.click();
    });

    document.getElementById('btn-composer-gallery').addEventListener('click', () => {
      state.pendingSlot = defaultSlotByHour();
      galInput.click();
    });

    const handleFileSelect = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const photo = await compressImageFile(file);
        const composerNote = document.getElementById('composer-text').value.trim();
        document.getElementById('composer-text').value = '';
        openSnapModal({ photo, note: composerNote, mealType: state.pendingSlot, autoAnalyze: false });
      } catch (err) {
        showToast(err.message, true);
      }
    };

    camInput.addEventListener('change', handleFileSelect);
    galInput.addEventListener('change', handleFileSelect);

    const sallyAudioInput = document.getElementById('sally-audio-input');
    if (sallyAudioInput) {
      sallyAudioInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (file) saveSallyAudioFile(file);
      });
    }

    const triggerTextMeal = () => {
      const input = document.getElementById('composer-text');
      const txt = input.value.trim();
      if (!txt) {
        openSnapModal({ photo: null, note: '', mealType: defaultSlotByHour(), autoAnalyze: false });
        return;
      }
      input.value = '';
      openSnapModal({ photo: null, note: txt, mealType: defaultSlotByHour(), autoAnalyze: true });
    };

    document.getElementById('btn-composer-send').addEventListener('click', triggerTextMeal);
    document.getElementById('composer-text').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerTextMeal();
      }
    });

    // Delegated main view clicks & submits
    const main = document.getElementById('main-view');
    wireSwipeToDelete(main);

    main.addEventListener('click', (e) => {
      const snapBtn = e.target.closest('[data-snap-slot]');
      if (snapBtn) {
        state.pendingSlot = snapBtn.dataset.snapSlot;
        camInput.click();
        return;
      }

      const delMeal = e.target.closest('[data-delete-meal]');
      if (delMeal) {
        removeMeal(delMeal.dataset.deleteMeal);
        return;
      }

      const editMealEl = e.target.closest('[data-edit-meal]');
      if (editMealEl) {
        const meal = state.meals.find(m => m.id === editMealEl.dataset.editMeal);
        if (meal) {
          stopAutoSaveTimer();
          state.modal = {
            kind: 'editMeal',
            id: meal.id,
            time: meal.time,
            mealType: meal.mealType || 'Dinner',
            title: meal.title || '',
            foodItems: meal.foodItems || '',
            notes: meal.notes || '',
            calories: Math.round(Number(meal.calories) || 0),
            protein: round1(meal.protein),
            carbs: round1(meal.carbs),
            fat: round1(meal.fat),
            fiber: round1(meal.fiber),
            saving: false,
            recalculating: false
          };
          renderModal();
        }
        return;
      }

      if (e.target.closest('#btn-prev-day')) {
        loadBootstrap(shiftDateIso(state.selectedDate, -1));
        return;
      }

      if (e.target.closest('#btn-next-day')) {
        loadBootstrap(shiftDateIso(state.selectedDate, 1));
        return;
      }

      if (e.target.closest('#btn-jump-today')) {
        loadBootstrap(localTodayIso());
        return;
      }

      if (e.target.closest('#btn-quick-weight')) {
        state.modal = { kind: 'quickWeight' };
        renderModal();
        return;
      }

      if (e.target.closest('#btn-toggle-detailed-log')) {
        state.showDetailedLog = !state.showDetailedLog;
        render();
        return;
      }

      const wRange = e.target.closest('[data-w-range]');
      if (wRange) {
        const val = wRange.dataset.wRange;
        state.weightRangeDays = val === 'all' ? 'all' : Number(val);
        state.selectedWeightIdx = null;
        render();
        return;
      }

      const cRange = e.target.closest('[data-c-range]');
      if (cRange) {
        state.calRangeDays = Number(cRange.dataset.cRange);
        state.selectedCalIdx = null;
        render();
        return;
      }

      const wDot = e.target.closest('[data-w-idx]');
      if (wDot) {
        state.selectedWeightIdx = Number(wDot.dataset.wIdx);
        render();
        return;
      }

      const cBar = e.target.closest('[data-c-idx]');
      if (cBar) {
        state.selectedCalIdx = Number(cBar.dataset.cIdx);
        render();
        return;
      }

      const delW = e.target.closest('[data-del-weight]');
      if (delW) {
        removeWeight(delW.dataset.delWeight);
        return;
      }

      const subBtn = e.target.closest('[data-trends-sub]');
      if (subBtn) {
        if (sallyRun.phase !== 'idle') cancelSallyChallenge();
        state.trendsSubTab = subBtn.dataset.trendsSub;
        render();
        return;
      }

      const sallyEx = e.target.closest('[data-sally-ex]');
      if (sallyEx && sallyRun.phase === 'idle') {
        state.sallyExercise = sallyEx.dataset.sallyEx;
        render();
        return;
      }

      const sallyPrep = e.target.closest('[data-sally-prep]');
      if (sallyPrep && sallyRun.phase === 'idle') {
        state.sallyPrepSec = Number(sallyPrep.dataset.sallyPrep) || 5;
        render();
        return;
      }

      const sallySkip = e.target.closest('[data-sally-skip]');
      if (sallySkip && sallyRun.phase === 'idle') {
        const nextSkip = Number(sallySkip.dataset.sallySkip);
        state.sallySkipSec = isFinite(nextSkip) ? nextSkip : 7;
        saveSallySkipSec(state.sallySkipSec);
        if (sallyRun.testSource) stopSallyMediaAndTimers();
        render();
        return;
      }

      if (e.target.closest('#btn-sally-start')) {
        startSallyChallenge();
        return;
      }

      if (e.target.closest('#btn-sally-cancel')) {
        cancelSallyChallenge();
        return;
      }

      if (e.target.closest('#btn-sally-stop')) {
        finishSallyChallenge(false);
        return;
      }

      if (e.target.closest('#btn-sally-test-audio')) {
        toggleTestSallySong();
        return;
      }

      if (e.target.closest('#btn-sally-pick-audio')) {
        const inp = document.getElementById('sally-audio-input');
        if (inp) inp.click();
        return;
      }

      if (e.target.closest('#btn-sally-clear-audio')) {
        clearSallyAudioFromDB();
        return;
      }

      const sDot = e.target.closest('[data-s-idx]');
      if (sDot) {
        state.selectedSallyIdx = Number(sDot.dataset.sIdx);
        render();
        return;
      }

      const delS = e.target.closest('[data-del-sally]');
      if (delS) {
        removeSallyLog(delS.dataset.delSally);
        return;
      }

      const themeBtn = e.target.closest('[data-theme-choice]');
      if (themeBtn) {
        state.cfg.theme = themeBtn.dataset.themeChoice;
        saveConfig(state.cfg);
        applyTheme(state.cfg.theme);
        render();
        return;
      }

      if (e.target.closest('#btn-toggle-demo')) {
        state.cfg.demoMode = !state.cfg.demoMode;
        saveConfig(state.cfg);
        loadBootstrap(state.selectedDate);
        return;
      }

      if (e.target.closest('#btn-copy-invite')) {
        const uid = (document.getElementById('invite-user-id').value || '').trim().toLowerCase();
        if (!uid) {
          showToast('Enter a User ID to share (e.g. mad).', true);
          return;
        }
        const base = window.location.origin + window.location.pathname;
        const link = `${base}?url=${encodeURIComponent(state.cfg.appsScriptUrl)}&user=${encodeURIComponent(uid)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link)
            .then(() => showToast(`Copied setup link for "${uid}"! Send it and share their PIN.`))
            .catch(() => showToast(link));
        } else {
          window.prompt('Copy setup link:', link);
        }
        return;
      }

      if (e.target.closest('#btn-reset-demo')) {
        localStorage.removeItem(DEMO_KEY);
        localStorage.removeItem(thumbStorageKey());
        loadBootstrap(localTodayIso());
        showToast('Demo data reset.');
      }
    });

    main.addEventListener('submit', async (e) => {
      if (e.target.id === 'weight-form') {
        e.preventDefault();
        const dateVal = document.getElementById('w-date').value;
        const kgVal = document.getElementById('tr-w-val').value;
        const noteVal = document.getElementById('w-note').value;
        const ok = await persistWeight(dateVal, kgVal, noteVal);
        if (ok) {
          document.getElementById('w-note').value = '';
        }
        return;
      }

      if (e.target.id === 'conn-form') {
        e.preventDefault();
        const url = document.getElementById('cfg-url').value.trim();
        const userId = (document.getElementById('cfg-user').value || 'raaghav').trim().toLowerCase();
        const pin = document.getElementById('cfg-pin').value.trim();
        if (!url || !pin || !userId) {
          showToast('Enter your Apps Script URL, User ID, and PIN.', true);
          return;
        }
        state.cfg.appsScriptUrl = url;
        state.cfg.userId = userId;
        state.cfg.pin = pin;
        saveConfig(state.cfg);

        const btn = document.getElementById('btn-test-conn');
        btn.disabled = true;
        btn.textContent = 'Testing...';
        try {
          const health = await apiGet('health');
          state.cfg.demoMode = false;
          if (health.sheetUrl) state.cfg.sheetUrl = health.sheetUrl;
          if (health.primaryModel) state.cfg.primaryModel = health.primaryModel;
          if (health.displayName) state.cfg.displayName = health.displayName;
          if (health.userId) state.cfg.userId = health.userId;
          saveConfig(state.cfg);

          // Wipe any previous user's in-memory data immediately before loading this user's Sheet rows
          state.meals = [];
          state.dailySeries = [];
          state.weights = [];
          state.sallyLogs = [];
          state.selectedWeightIdx = null;
          state.selectedCalIdx = null;
          state.selectedSallyIdx = null;

          showToast(
            health.geminiConfigured
              ? `Connected as ${health.displayName || userId}! Loading your data...`
              : 'Connected to Sheet! Remember to add GEMINI_API_KEY in Apps Script Properties.'
          );
          await loadBootstrap(state.selectedDate);
          state.activeTab = 'today';
        } catch (err) {
          showToast(err.message || 'Connection test failed.', true);
        } finally {
          render();
        }
        return;
      }

      if (e.target.id === 'targets-form') {
        e.preventDefault();
        await persistTargets({
          calories: Number(document.getElementById('t-cal').value),
          goalWeight: Number(document.getElementById('t-gw').value),
          protein: Number(document.getElementById('t-p').value),
          carbs: Number(document.getElementById('t-c').value),
          fat: Number(document.getElementById('t-f').value),
          fiber: Number(document.getElementById('t-fib').value)
        });
      }
    });

    // Modal backdrop & dynamic sheet listeners
    const backdrop = document.getElementById('modal-backdrop');
    const modalSheet = document.getElementById('modal-sheet');

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        stopAutoSaveTimer();
        state.modal = null;
        renderModal();
      }
    });

    modalSheet.addEventListener('click', (e) => {
      if (e.target.closest('#btn-close-modal')) {
        stopAutoSaveTimer();
        state.modal = null;
        renderModal();
        return;
      }

      if (e.target.closest('#btn-goto-trends')) {
        stopAutoSaveTimer();
        state.modal = null;
        renderModal();
        state.activeTab = 'trends';
        render();
        return;
      }

      if (e.target.closest('#btn-pause-autosave')) {
        cancelAutoSave();
        return;
      }

      const slotBtn = e.target.closest('[data-modal-slot]');
      if (slotBtn && state.modal) {
        cancelAutoSave();
        state.modal.mealType = slotBtn.dataset.modalSlot;
        state.modal.slotLocked = true;
        renderModal();
        return;
      }

      const modeBtn = e.target.closest('[data-scan-mode]');
      if (modeBtn && state.modal) {
        cancelAutoSave();
        state.modal.scanMode = modeBtn.dataset.scanMode;
        renderModal();
        return;
      }

      if (e.target.closest('#btn-run-analyze')) {
        analyzeCurrentModal();
        return;
      }

      const multBtn = e.target.closest('[data-item-idx]');
      if (multBtn && state.modal) {
        cancelAutoSave();
        const idx = Number(multBtn.dataset.itemIdx);
        const mult = Number(multBtn.dataset.mult);
        if (state.modal.items[idx]) {
          state.modal.items[idx].mult = mult;
          renderModal();
        }
        return;
      }

      const remBtn = e.target.closest('[data-remove-item]');
      if (remBtn && state.modal) {
        cancelAutoSave();
        const idx = Number(remBtn.dataset.removeItem);
        state.modal.items.splice(idx, 1);
        renderModal();
        return;
      }

      if (e.target.closest('#btn-toggle-add-item') && state.modal) {
        cancelAutoSave();
        state.modal.showAddItem = !state.modal.showAddItem;
        renderModal();
        return;
      }

      if (e.target.closest('#btn-confirm-add-item') && state.modal) {
        cancelAutoSave();
        const name = document.getElementById('add-it-name').value.trim();
        const cal = Number(document.getElementById('add-it-cal').value) || 0;
        const p = Number(document.getElementById('add-it-p').value) || 0;
        const c = Number(document.getElementById('add-it-c').value) || 0;
        const f = Number(document.getElementById('add-it-f').value) || 0;
        if (!name) {
          showToast('Enter a food name.', true);
          return;
        }
        state.modal.items.push({ name, calories: cal, protein_g: p, carbs_g: c, fat_g: f, fiber_g: 0, confidence: 'High', mult: 1 });
        state.modal.showAddItem = false;
        renderModal();
        return;
      }

      if (e.target.closest('#btn-toggle-opt-weight') && state.modal) {
        cancelAutoSave();
        state.modal.showWeight = !state.modal.showWeight;
        if (state.modal.showWeight && !state.modal.optionalWeight) {
          state.modal.optionalWeight = getLastWeightKg().toFixed(1);
        }
        if (!state.modal.showWeight) {
          state.modal.optionalWeight = '';
        }
        renderModal();
        return;
      }

      const editSlotBtn = e.target.closest('[data-edit-slot]');
      if (editSlotBtn && state.modal && state.modal.kind === 'editMeal') {
        state.modal.mealType = editSlotBtn.dataset.editSlot;
        renderModal();
        return;
      }

      const scaleBtn = e.target.closest('[data-edit-scale]');
      if (scaleBtn && state.modal && state.modal.kind === 'editMeal') {
        const factor = Number(scaleBtn.dataset.editScale) || 1;
        state.modal.calories = Math.round((Number(state.modal.calories) || 0) * factor);
        state.modal.protein = round1((Number(state.modal.protein) || 0) * factor);
        state.modal.carbs = round1((Number(state.modal.carbs) || 0) * factor);
        state.modal.fat = round1((Number(state.modal.fat) || 0) * factor);
        state.modal.fiber = round1((Number(state.modal.fiber) || 0) * factor);
        renderModal();
        showToast(`Scaled meal by ${factor}x — tap Save Changes.`);
        return;
      }

      if (e.target.closest('#btn-edit-recalc') && state.modal && state.modal.kind === 'editMeal') {
        const em = state.modal;
        const desc = [em.foodItems, em.notes].filter(Boolean).join('. ') || em.title;
        if (!desc) {
          showToast('Enter food items or a note first.', true);
          return;
        }
        em.recalculating = true;
        renderModal();
        (async () => {
          try {
            let res;
            if (state.cfg.demoMode || !state.cfg.appsScriptUrl) {
              await new Promise(r => setTimeout(r, 300));
              res = runDemoAnalyze(desc, em.mealType, false);
            } else {
              res = await apiPost('analyzeMeal', {
                imageBase64: '',
                mimeType: '',
                note: desc,
                mealType: em.mealType,
                scanMode: 'fast'
              });
            }
            const items = (res.analysis && res.analysis.items) || [];
            if (items.length) {
              em.calories = items.reduce((s, it) => s + Math.round(Number(it.calories) || 0), 0);
              em.protein = round1(items.reduce((s, it) => s + (Number(it.protein_g) || 0), 0));
              em.carbs = round1(items.reduce((s, it) => s + (Number(it.carbs_g) || 0), 0));
              em.fat = round1(items.reduce((s, it) => s + (Number(it.fat_g) || 0), 0));
              em.fiber = round1(items.reduce((s, it) => s + (Number(it.fiber_g) || 0), 0));
              showToast('Macros recalculated — tap Save Changes.');
            }
          } catch (err) {
            showToast(err.message || 'Recalculation failed.', true);
          } finally {
            if (state.modal === em) {
              em.recalculating = false;
              renderModal();
            }
          }
        })();
        return;
      }

      if (e.target.closest('#btn-edit-delete') && state.modal && state.modal.kind === 'editMeal') {
        const idToDel = state.modal.id;
        state.modal = null;
        renderModal();
        removeMeal(idToDel);
        return;
      }

      if (e.target.closest('#btn-save-meal')) {
        saveCurrentModalMeal(false);
      }
    });

    modalSheet.addEventListener('input', (e) => {
      if (!state.modal) return;
      if (state.modal.kind === 'editMeal') {
        if (e.target.id === 'em-title') state.modal.title = e.target.value;
        if (e.target.id === 'em-items') state.modal.foodItems = e.target.value;
        if (e.target.id === 'em-notes') state.modal.notes = e.target.value;
        if (e.target.id === 'em-cal') state.modal.calories = Number(e.target.value) || 0;
        if (e.target.id === 'em-p') state.modal.protein = Number(e.target.value) || 0;
        if (e.target.id === 'em-c') state.modal.carbs = Number(e.target.value) || 0;
        if (e.target.id === 'em-f') state.modal.fat = Number(e.target.value) || 0;
        if (e.target.id === 'em-fib') state.modal.fiber = Number(e.target.value) || 0;
        return;
      }
      if (state.modal.kind === 'snap' && state.modal.items && state.modal.items.length) {
        cancelAutoSave();
      }
      if (e.target.id === 'modal-note') state.modal.note = e.target.value;
      if (e.target.id === 'opt-w-note') state.modal.weightNote = e.target.value;

      if (e.target.dataset.editKcal !== undefined) {
        const idx = Number(e.target.dataset.editKcal);
        const item = state.modal.items[idx];
        const nextKcal = Number(e.target.value);
        if (item && isFinite(nextKcal) && nextKcal >= 0) {
          const oldTotal = (Number(item.calories) || 0) * (Number(item.mult) || 1);
          if (oldTotal > 0) {
            const factor = nextKcal / oldTotal;
            item.calories = round1(item.calories * factor);
            item.protein_g = round1(item.protein_g * factor);
            item.carbs_g = round1(item.carbs_g * factor);
            item.fat_g = round1(item.fat_g * factor);
          } else {
            item.calories = nextKcal;
            item.mult = 1;
          }
        }
      }
    });

    modalSheet.addEventListener('change', (e) => {
      if (e.target.dataset && e.target.dataset.editKcal !== undefined) {
        renderModal();
      }
    });

    modalSheet.addEventListener('submit', async (e) => {
      if (e.target.id === 'edit-meal-form' && state.modal && state.modal.kind === 'editMeal') {
        e.preventDefault();
        const em = state.modal;
        em.saving = true;
        renderModal();
        try {
          await persistMealUpdate({
            id: em.id,
            mealType: em.mealType,
            title: em.title.trim() || 'Logged Meal',
            foodItems: em.foodItems.trim(),
            notes: em.notes.trim(),
            calories: Math.round(Number(em.calories) || 0),
            protein: round1(em.protein),
            carbs: round1(em.carbs),
            fat: round1(em.fat),
            fiber: round1(em.fiber)
          });
          state.modal = null;
          renderModal();
          showToast('Meal updated!');
        } catch (err) {
          em.saving = false;
          renderModal();
          showToast(err.message || 'Failed to update meal.', true);
        }
        return;
      }

      if (e.target.id === 'modal-weight-form') {
        e.preventDefault();
        const dateVal = document.getElementById('mw-date').value;
        const kgVal = document.getElementById('mw-w-val').value;
        const noteVal = document.getElementById('mw-note').value;
        const ok = await persistWeight(dateVal, kgVal, noteVal);
        if (ok) {
          state.modal = null;
          renderModal();
        }
      }
    });
  }

  // --------------------------------------------------------------------------
  // BOOT & INVITE LINK AUTO-FILL
  // --------------------------------------------------------------------------
  function applyInviteParamsFromUrl() {
    try {
      const qs = new URLSearchParams(window.location.search);
      const urlParam = (qs.get('url') || '').trim();
      const userParam = (qs.get('user') || '').trim().toLowerCase();
      if (urlParam || userParam) {
        if (urlParam) state.cfg.appsScriptUrl = urlParam;
        if (userParam) state.cfg.userId = userParam;
        state.cfg.pin = '';
        state.cfg.displayName = '';
        state.cfg.demoMode = true;
        saveConfig(state.cfg);
        state.activeTab = 'settings';
        window.history.replaceState({}, document.title, window.location.pathname);
        setTimeout(() => {
          showToast(`Profile "${userParam || 'user'}" pre-filled — enter your PIN and tap Save & Test.`);
        }, 250);
      }
    } catch (_) {}
  }

  applyInviteParamsFromUrl();
  applyTheme(state.cfg.theme);
  wireStaticListeners();
  loadSallyAudioFromDB();
  loadBootstrap(localTodayIso());

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
