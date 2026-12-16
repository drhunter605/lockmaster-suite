/* ==========================================================================
   PAGE 8: WHACK-A-WORK-ORDER — ENDLESS MAINTENANCE SHIFT
   No 45s cap! Survive endlessly as long as Station Integrity stays above 0%!
   5 escalating shift phases (Morning Coffee 1x -> Overtime Meltdown 5x),
   Golden Pig Mats restore Integrity, and Live Rival HUD tracks your rank!
   ========================================================================== */
(function () {
  const grid = document.getElementById('whack-grid');
  if (!grid) return;

  const holes = Array.from(grid.querySelectorAll('.whack-hole'));
  const scoreEl = document.getElementById('whack-score');
  const bestEl = document.getElementById('whack-best');
  const comboEl = document.getElementById('whack-combo');
  const integrityEl = document.getElementById('whack-time');
  const tickerEl = document.getElementById('whack-ticker');
  const btnStart = document.getElementById('btn-whack-start');
  const btnLog = document.getElementById('btn-whack-log');

  const BEST_KEY = 'ji_lockmaster_best_whack';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = String(best);

  const PHASES = [
    { min: 0,     mult: 1, name: 'MORNING COFFEE',      stay: 1280, delay: 740 },
    { min: 1500,  mult: 2, name: 'HOLIDAY WEEKEND',     stay: 1080, delay: 620 },
    { min: 4500,  mult: 3, name: 'HIGH-WATER FLOOD',    stay: 900,  delay: 520 },
    { min: 10000, mult: 4, name: 'DISTRICT INSPECTION', stay: 760,  delay: 430 },
    { min: 20000, mult: 5, name: 'OVERTIME MELTDOWN',   stay: 640,  delay: 350 }
  ];

  const TARGETS = [
    { kind: 'good', emoji: '🛢️', label: 'HYDRAULIC LEAK', pts: 100, weight: 32, msg: '🔧 Tightened fitting! (+PTS)' },
    { kind: 'good', emoji: '⚡', label: 'TRIPPED BREAKER', pts: 150, weight: 25, msg: '⚡ Breaker reset — gate alive! (+PTS)' },
    { kind: 'good', emoji: '📋', label: 'URGENT FEMS', pts: 200, weight: 18, msg: '📋 Marked FEMS "DEFERRED TO MONDAY"! (+PTS)' },
    { kind: 'gold', emoji: '🧽', label: 'GOLD PIG MAT', pts: 350, heal: 18, weight: 9, msg: '✨ GOLDEN PIG MAT! +18% INTEGRITY! (+PTS)' },
    { kind: 'bad', emoji: '🦺', label: 'SAFETY GUY!', pts: -200, dmg: 22, weight: 10, msg: '🚨 BONKED SAFETY INSPECTOR! OSHA WRITE-UP! (-22% INTEGRITY)' },
    { kind: 'bad', emoji: '☕', label: 'BOSS COFFEE', pts: -150, dmg: 16, weight: 6, msg: '☕ SPILLED LOCKMASTER COFFEE! "ASK PETE!" (-16% INTEGRITY)' }
  ];

  let active = false;
  let running = false;
  let score = 0;
  let lastRunScore = 0;
  let combo = 1;
  let maxCombo = 1;
  let streak = 0;
  let integrity = 100;
  let phaseIdx = 0;
  let spawnTimeout = null;
  const slotState = holes.map(() => ({ target: null, hideTimer: null }));

  function getPhase() {
    let idx = 0;
    for (let i = PHASES.length - 1; i >= 0; i--) {
      if (score >= PHASES[i].min) { idx = i; break; }
    }
    return { idx, p: PHASES[idx] };
  }

  function setTicker(msg) {
    if (!tickerEl) return;
    let span = tickerEl.querySelector('.ticker-msg');
    if (!span) {
      tickerEl.textContent = '';
      span = document.createElement('span');
      span.className = 'ticker-msg';
      tickerEl.appendChild(span);
    }
    span.textContent = msg;
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('whack', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function updateHud() {
    const { idx, p } = getPhase();
    if (idx > phaseIdx && running) {
      phaseIdx = idx;
      setTicker(`🔥 PHASE ${idx + 1}: ${p.name} (${p.mult}× SCORE MULTIPLIER)!`);
      if (window.AudioEngine) window.AudioEngine.tone(720, 0.14, 'triangle', 0.12, 1280);
    }
    if (scoreEl) scoreEl.textContent = score.toLocaleString();
    if (comboEl) comboEl.textContent = `${combo * p.mult}x`;
    if (integrityEl) {
      const pct = Math.max(0, Math.round(integrity));
      integrityEl.textContent = `${pct}%`;
      integrityEl.style.color = pct > 50 ? '#4ade80' : (pct > 25 ? '#facc15' : '#f87171');
    }
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = best.toLocaleString();
    }
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('whack', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function pickTarget() {
    const total = TARGETS.reduce((s, t) => s + t.weight, 0);
    let r = Math.random() * total;
    for (const t of TARGETS) {
      r -= t.weight;
      if (r <= 0) return t;
    }
    return TARGETS[0];
  }

  function clearHole(idx) {
    const st = slotState[idx];
    if (st.hideTimer) {
      clearTimeout(st.hideTimer);
      st.hideTimer = null;
    }
    st.target = null;
    const el = holes[idx];
    el.classList.remove('popped', 'active-good', 'active-gold', 'active-bad');
  }

  function spawnPopupText(el, text, color) {
    const span = document.createElement('span');
    span.className = 'whack-pop-score';
    span.textContent = text;
    span.style.color = color;
    el.appendChild(span);
    setTimeout(() => span.remove(), 560);
  }

  function checkIntegrity() {
    if (integrity <= 0) {
      integrity = 0;
      stopShift(true);
    }
  }

  function popRandom() {
    if (!running) return;
    const { p } = getPhase();
    const free = [];
    for (let i = 0; i < holes.length; i++) {
      if (!slotState[i].target) free.push(i);
    }
    if (free.length) {
      const idx = free[Math.floor(Math.random() * free.length)];
      const t = pickTarget();
      const el = holes[idx];
      slotState[idx].target = t;
      el.querySelector('.whack-sprite').textContent = t.emoji;
      el.querySelector('.whack-label').textContent = t.label;
      el.classList.add('popped', t.kind === 'gold' ? 'active-gold' : (t.kind === 'bad' ? 'active-bad' : 'active-good'));

      const stayMs = p.stay * (t.kind === 'gold' ? 0.8 : 1);
      slotState[idx].hideTimer = setTimeout(() => {
        if (slotState[idx].target && slotState[idx].target.kind === 'good' && running) {
          streak = 0;
          combo = 1;
          integrity -= 9; // missed leak drains station integrity!
          updateHud();
          checkIntegrity();
        }
        clearHole(idx);
      }, stayMs);
    }

    spawnTimeout = setTimeout(popRandom, p.delay);
  }

  function whack(idx) {
    if (!running) return;
    const st = slotState[idx];
    if (!st.target) return;
    const t = st.target;
    const el = holes[idx];
    clearHole(idx);

    el.classList.remove('hit-flash');
    void el.offsetWidth;
    el.classList.add('hit-flash');

    if (t.kind === 'bad') {
      score = Math.max(0, score + t.pts);
      integrity -= (t.dmg || 18);
      streak = 0;
      combo = 1;
      spawnPopupText(el, `${t.pts}`, '#f87171');
      setTicker(t.msg);
      if (window.AudioEngine) window.AudioEngine.tone(150, 0.2, 'sawtooth', 0.14, 70);
      if (window.playSuiteVoice) {
        const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
        window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
      }
      updateHud();
      checkIntegrity();
    } else {
      const { p } = getPhase();
      streak++;
      combo = Math.min(5, 1 + Math.floor(streak / 4));
      if (combo * p.mult > maxCombo) maxCombo = combo * p.mult;
      const gained = t.pts * combo * p.mult;
      score += gained;
      if (t.heal) integrity = Math.min(100, integrity + t.heal);
      else if (streak % 6 === 0) integrity = Math.min(100, integrity + 4);
      spawnPopupText(el, `+${gained}`, t.kind === 'gold' ? '#4ade80' : '#fcd34d');
      setTicker(t.msg.replace('+PTS', `+${gained}`));
      if (window.AudioEngine) {
        window.AudioEngine.tone(t.kind === 'gold' ? 780 : 480, 0.08, 'triangle', 0.12, t.kind === 'gold' ? 1240 : 760);
      }
      updateHud();
    }
  }

  function stopShift(finished = false) {
    running = false;
    if (spawnTimeout) { clearTimeout(spawnTimeout); spawnTimeout = null; }
    for (let i = 0; i < holes.length; i++) clearHole(i);
    if (finished) {
      lastRunScore = score;
      updateHud();
      setTicker(`🚨 STATION MELTDOWN! Score: ${score.toLocaleString()} (Best: ${best.toLocaleString()}) — Tap 🏆 LOG SCORE!`);
      if (window.playSuiteVoice) window.playSuiteVoice('assets/nod02.mp3');
    }
  }

  function startShift() {
    stopShift(false);
    score = 0;
    combo = 1;
    maxCombo = 1;
    streak = 0;
    integrity = 100;
    phaseIdx = 0;
    running = true;
    updateHud();
    setTicker('🔧 ENDLESS SHIFT! Keep Integrity > 0% — miss leaks & you flood, hit Pig Mats to heal!');
    popRandom();
  }

  holes.forEach((h, idx) => {
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!running) { startShift(); return; }
      whack(idx);
    });
  });

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (!running) startShift();
      else whack(idx);
    }
  });

  if (btnStart) btnStart.addEventListener('click', () => { btnStart.blur(); startShift(); });
  if (btnLog) btnLog.addEventListener('click', () => {
    btnLog.blur();
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('whack', pts, `${PHASES[phaseIdx].name} · ${maxCombo}x`, 'Whack-a-Work-Order');
    }
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.whack = {
    setActive(flag) {
      active = !!flag;
      if (active && window.SuiteLeaderboard) {
        window.SuiteLeaderboard.fetchGame('whack').then(() => updateHud());
      }
      if (!active && running) {
        stopShift(false);
        setTicker('🔧 Shift paused when switching tabs — click START SHIFT or any hatch to begin!');
      }
    }
  };
})();
