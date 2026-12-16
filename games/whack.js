/* ==========================================================================
   PAGE 8: WHACK-A-WORK-ORDER — MAINTENANCE WHACK-A-MOLE PARODY
   45-second shift! Smack Hydraulic Leaks, Tripped Breakers, FEMS Tickets,
   and Golden Pig Mats — DO NOT smack the Safety Inspector or Lockmaster's Coffee!
   ========================================================================== */
(function () {
  const grid = document.getElementById('whack-grid');
  if (!grid) return;

  const holes = Array.from(grid.querySelectorAll('.whack-hole'));
  const scoreEl = document.getElementById('whack-score');
  const bestEl = document.getElementById('whack-best');
  const comboEl = document.getElementById('whack-combo');
  const timeEl = document.getElementById('whack-time');
  const tickerEl = document.getElementById('whack-ticker');
  const btnStart = document.getElementById('btn-whack-start');
  const btnLog = document.getElementById('btn-whack-log');

  const BEST_KEY = 'ji_lockmaster_best_whack';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = String(best);

  const TARGETS = [
    { kind: 'good', emoji: '🛢️', label: 'HYDRAULIC LEAK', pts: 100, weight: 32, msg: '🔧 Tightened the fitting! (+PTS)' },
    { kind: 'good', emoji: '⚡', label: 'TRIPPED BREAKER', pts: 150, weight: 26, msg: '⚡ Breaker reset — miter gate alive! (+PTS)' },
    { kind: 'good', emoji: '📋', label: 'URGENT FEMS', pts: 200, weight: 18, msg: '📋 Marked FEMS ticket "DEFERRED TO MONDAY"! (+PTS)' },
    { kind: 'gold', emoji: '🧽', label: 'GOLD PIG MAT', pts: 350, timeBonus: 3, weight: 8, msg: '✨ GOLDEN PIG MAT! +3s SHIFT TIME! (+PTS)' },
    { kind: 'bad', emoji: '🦺', label: 'SAFETY GUY!', pts: -200, weight: 10, msg: '🚨 YOU BONKED THE SAFETY INSPECTOR! OSHA WRITE-UP! (-200)' },
    { kind: 'bad', emoji: '☕', label: 'BOSS COFFEE', pts: -150, weight: 6, msg: '☕ SPILLED THE LOCKMASTER\'S COFFEE! "ASK PETE TO MOP IT!" (-150)' }
  ];

  let active = false;
  let running = false;
  let score = 0;
  let lastRunScore = 0;
  let combo = 1;
  let streak = 0;
  let timeLeft = 45;
  let clockInt = null;
  let spawnTimeout = null;
  const slotState = holes.map(() => ({ target: null, hideTimer: null }));

  function setTicker(msg) {
    if (tickerEl) tickerEl.textContent = msg;
  }

  function updateHud() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (comboEl) comboEl.textContent = `${combo}x`;
    if (timeEl) timeEl.textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = String(best);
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

  function popRandom() {
    if (!running) return;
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

      const stayMs = Math.max(580, 1250 - (45 - timeLeft) * 12) * (t.kind === 'gold' ? 0.78 : 1);
      slotState[idx].hideTimer = setTimeout(() => {
        if (slotState[idx].target && slotState[idx].target.kind === 'good') {
          streak = 0;
          combo = 1;
          updateHud();
        }
        clearHole(idx);
      }, stayMs);
    }

    const nextDelay = Math.max(260, 720 - (45 - timeLeft) * 9);
    spawnTimeout = setTimeout(popRandom, nextDelay);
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
      streak = 0;
      combo = 1;
      spawnPopupText(el, `${t.pts}`, '#f87171');
      setTicker(t.msg);
      if (window.AudioEngine) {
        window.AudioEngine.tone(150, 0.2, 'sawtooth', 0.14, 70);
      }
      if (window.playSuiteVoice) {
        const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
        window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
      }
    } else {
      streak++;
      combo = Math.min(5, 1 + Math.floor(streak / 4));
      const gained = t.pts * combo;
      score += gained;
      if (t.timeBonus) timeLeft = Math.min(60, timeLeft + t.timeBonus);
      spawnPopupText(el, `+${gained}`, t.kind === 'gold' ? '#4ade80' : '#fcd34d');
      setTicker(t.msg.replace('+PTS', `+${gained}`));
      if (window.AudioEngine) {
        window.AudioEngine.tone(t.kind === 'gold' ? 780 : 480, 0.08, 'triangle', 0.12, t.kind === 'gold' ? 1240 : 760);
      }
    }
    updateHud();
  }

  function stopShift(finished = false) {
    running = false;
    if (clockInt) { clearInterval(clockInt); clockInt = null; }
    if (spawnTimeout) { clearTimeout(spawnTimeout); spawnTimeout = null; }
    for (let i = 0; i < holes.length; i++) clearHole(i);
    if (finished) {
      lastRunScore = score;
      updateHud();
      setTicker(`🏁 SHIFT OVER! Final Maintenance Score: ${score.toLocaleString()} (Best: ${best.toLocaleString()})`);
      if (window.playSuiteVoice) window.playSuiteVoice('assets/nod02.mp3');
    }
  }

  function startShift() {
    stopShift(false);
    score = 0;
    combo = 1;
    streak = 0;
    timeLeft = 45;
    running = true;
    updateHud();
    setTicker('🔧 SHIFT LIVE! Smack leaks, breakers & FEMS tickets — watch out for Safety!');
    popRandom();
    clockInt = setInterval(() => {
      if (!active) return;
      timeLeft -= 1;
      updateHud();
      if (timeLeft <= 0) stopShift(true);
    }, 1000);
  }

  holes.forEach((h, idx) => {
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!running) {
        startShift();
        return;
      }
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
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('whack', pts, `Max ${combo}x combo`, 'Whack-a-Work-Order');
    }
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.whack = {
    setActive(flag) {
      active = !!flag;
      if (!active && running) {
        stopShift(false);
        setTicker('🔧 Shift paused when switching tabs — click START SHIFT or any hatch to begin!');
      }
    }
  };
})();
