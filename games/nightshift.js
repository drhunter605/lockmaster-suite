/* ==========================================================================
   PAGE 12: NIGHT-SHIFT "GAUGE MONITORING" — ENDLESS RED LIGHT, GREEN LIGHT
   HOLD to nap & rack up Paid Nap Minutes! Holding through Yellow Warning
   builds a Deep REM Streak (1x -> 5x). Every 60 mins hits "06:00 AM DOUBLE
   SHIFT" (heals 1 strike & ramps up speed/multipliers) for endless play!
   ========================================================================== */
(function () {
  const canvas = document.getElementById('nightshift-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const scoreEl = document.getElementById('ns-score');
  const bestEl = document.getElementById('ns-best');
  const strikesEl = document.getElementById('ns-strikes');
  const clockEl = document.getElementById('ns-clock');
  const tickerEl = document.getElementById('ns-ticker');
  const btnStart = document.getElementById('btn-ns-start');
  const btnLog = document.getElementById('btn-ns-log');
  const btnHold = document.getElementById('btn-ns-hold');

  const BEST_KEY = 'ji_lockmaster_best_nightshift';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = String(best);

  const DANGERS = [
    { kind: 'radio', warn: '📻 *KSSHHH* VHF CH 14 CRACKLING...', red: '📻 "LOCKMAN!! YOU AWAKE UP THERE?!"', safe: '😎 "COPY THAT CAPTAIN — GAUGES LOOK GOOD!"' },
    { kind: 'truck', warn: '🔦 HEADLIGHTS SWEEPING THE LOCK WALL...', red: '🚨 LOCKMASTER PEEKING THROUGH THE WINDOW!', safe: '😎 *Stares at blank monitor* "YEP, ALL GREEN!"' },
    { kind: 'alarm', warn: '⚠️ SCADA PANEL RELAY CLICKING...', red: '🚨 UPPER MITER GATE ALARM BUZZER!', safe: '😎 *Hits silence* "JUST TESTING THE HORN!"' }
  ];

  let active = false;
  let state = 'ready'; // ready | playing | over
  let phase = 'safe';  // safe | warn | red
  let phaseTimer = 2.5;
  let curDanger = DANGERS[0];
  let isHolding = false;
  let bustedThisRed = false;
  let survivedThisRed = false;
  let greedHeldThisWarn = false;

  let napMinutes = 0;
  let lastRunScore = 0;
  let strikes = 0;
  let remStreak = 0;
  let doubleShifts = 0;
  let nextShiftMilestone = 60;
  let shiftSeconds = 0;
  let lastTs = performance.now();
  let animTime = 0;
  let zzz = [];
  let overCooldown = 0;
  let flashAlpha = 0;
  let speechBubble = '';
  let speechTimer = 0;

  function getRemMult() {
    if (remStreak >= 5) return 5;
    if (remStreak >= 3) return 3;
    if (remStreak >= 1) return 2;
    return 1;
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
      window.SuiteLeaderboard.updateRivalBadge('nightshift', Math.max(Math.floor(napMinutes), lastRunScore), btnLog, tickerEl);
    }
  }

  function updateHud() {
    const pts = Math.floor(napMinutes);
    if (scoreEl) scoreEl.textContent = `${pts} MIN (${getRemMult()}×)`;
    if (strikesEl) strikesEl.textContent = `${strikes} / 3`;
    const hr = Math.floor((shiftSeconds / 15) % 6);
    const mn = Math.floor((shiftSeconds * 4) % 60);
    if (clockEl) clockEl.textContent = `0${hr}:${String(mn).padStart(2, '0')}`;
    if (pts > best) {
      best = pts;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = String(best);
    }
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('nightshift', Math.max(pts, lastRunScore), btnLog, tickerEl);
    }
  }

  function startShift() {
    napMinutes = 0;
    strikes = 0;
    remStreak = 0;
    doubleShifts = 0;
    nextShiftMilestone = 60;
    shiftSeconds = 0;
    phase = 'safe';
    phaseTimer = 2.2 + Math.random() * 1.8;
    isHolding = false;
    bustedThisRed = false;
    survivedThisRed = false;
    greedHeldThisWarn = false;
    zzz = [];
    speechBubble = '';
    speechTimer = 0;
    flashAlpha = 0;
    state = 'playing';
    updateHud();
    setTicker('🌙 GRAVEYARD SHIFT! Hold to nap — hold into YELLOW for Deep REM 2×-5× streak, release before RED!');
  }

  function enterWarning() {
    phase = 'warn';
    greedHeldThisWarn = false;
    curDanger = DANGERS[Math.floor(Math.random() * DANGERS.length)];
    phaseTimer = Math.max(0.55, 0.96 - doubleShifts * 0.06);
    setTicker(curDanger.warn);
    if (window.AudioEngine) {
      window.AudioEngine.noise(0.14, 0.14, 2400, 'highpass');
      window.AudioEngine.tone(720, 0.09, 'square', 0.07, 520);
    }
  }

  function enterRed() {
    phase = 'red';
    phaseTimer = 1.3 + Math.random() * 0.55;
    bustedThisRed = false;
    survivedThisRed = false;
    setTicker(curDanger.red);
    if (window.AudioEngine) window.AudioEngine.tone(240, 0.22, 'sawtooth', 0.13, 180);
  }

  function enterSafe() {
    if (!bustedThisRed && survivedThisRed) {
      if (greedHeldThisWarn) remStreak++;
      const bonus = 10 * getRemMult();
      napMinutes += bonus;
      speechBubble = greedHeldThisWarn ? `DEEP REM ${getRemMult()}×! GAUGES LOOK GOOD.` : 'YEP, GAUGES LOOK GOOD.';
      speechTimer = 1.4;
      setTicker(`${curDanger.safe} (+${bonus} MIN)`);
      if (window.AudioEngine) window.AudioEngine.tone(660, 0.09, 'triangle', 0.1, 990);
      if (window.playSuiteVoice) {
        const n = String(1 + Math.floor(Math.random() * 5)).padStart(2, '0');
        window.playSuiteVoice(`assets/nod${n}.mp3`);
      }
      // Every 60 paid nap minutes: Double-Shift Overtime heals 1 strike!
      if (napMinutes >= nextShiftMilestone) {
        doubleShifts++;
        nextShiftMilestone += 60 + doubleShifts * 25;
        if (strikes > 0) strikes--;
        speechBubble = `DOUBLE SHIFT #${doubleShifts}! (-1 STRIKE)`;
        speechTimer = 2.0;
        setTicker(`🌅 06:00 AM! VOLUNTEERED FOR DOUBLE SHIFT #${doubleShifts} (-1 STRIKE, FASTER TEMPO)!`);
      }
      updateHud();
    } else {
      setTicker('🌙 Coast is clear... HOLD to lean back and resume "monitoring gauges"!');
    }
    phase = 'safe';
    phaseTimer = Math.max(1.2, 2.7 - doubleShifts * 0.15) + Math.random() * 1.5;
  }

  function bustPlayer() {
    if (bustedThisRed) return;
    bustedThisRed = true;
    remStreak = 0;
    strikes++;
    flashAlpha = 0.85;
    speechBubble = 'I WAS JUST RESTING MY EYES!';
    speechTimer = 1.8;
    if (window.AudioEngine) {
      window.AudioEngine.tone(150, 0.28, 'sawtooth', 0.16, 55);
      window.AudioEngine.noise(0.24, 0.15, 600, 'lowpass');
    }
    if (strikes >= 3) {
      state = 'over';
      overCooldown = 0.6;
      lastRunScore = Math.floor(napMinutes);
      isHolding = false;
      setTicker(`🚨 CAUGHT 3 TIMES! WRITTEN UP BY DAY SHIFT! (Total: ${lastRunScore} MIN — Tap 🏆 LOG NAP!)`);
      const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
      if (window.playSuiteVoice) window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
    } else {
      setTicker(`🚨 BUSTED! REM Streak reset! (Strike ${strikes}/3 — RELEASE ON DANGER!)`);
    }
    updateHud();
  }

  function update(dt) {
    animTime += dt;
    if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 2.2);
    if (speechTimer > 0) speechTimer = Math.max(0, speechTimer - dt);
    if (state === 'over' && overCooldown > 0) overCooldown = Math.max(0, overCooldown - dt);

    for (let i = zzz.length - 1; i >= 0; i--) {
      const z = zzz[i];
      z.y -= 36 * dt;
      z.x += Math.sin(animTime * 4 + z.p) * 14 * dt;
      z.alpha -= dt * 0.55;
      if (z.alpha <= 0) zzz.splice(i, 1);
    }

    if (state !== 'playing') return;

    shiftSeconds += dt;
    phaseTimer -= dt;
    const mult = getRemMult();

    if (phase === 'safe') {
      if (isHolding) {
        napMinutes += 12 * mult * dt;
        if (Math.random() < dt * 4.5) {
          zzz.push({ x: W * 0.44 + (Math.random() - 0.5) * 18, y: H * 0.52, alpha: 0.95, p: Math.random() * 6 });
        }
      }
      if (phaseTimer <= 0) enterWarning();
    } else if (phase === 'warn') {
      if (isHolding) {
        greedHeldThisWarn = true;
        napMinutes += 22 * mult * dt;
      }
      if (phaseTimer <= 0) enterRed();
    } else if (phase === 'red') {
      if (isHolding) {
        bustPlayer();
      } else if (!bustedThisRed) {
        survivedThisRed = true;
      }
      if (phaseTimer <= 0 && state === 'playing') enterSafe();
    }

    updateHud();
  }

  function render() {
    ctx.fillStyle = '#090f18';
    ctx.fillRect(0, 0, W, H);

    const winX = 48, winY = 26, winW = W - 96, winH = 160;
    ctx.fillStyle = phase === 'red' && curDanger.kind === 'truck' ? '#1e293b' : '#050b14';
    ctx.fillRect(winX, winY, winW, winH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(winX, winY, winW, winH);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
    for (let lx = winX + 60; lx < winX + winW - 40; lx += 130) {
      ctx.beginPath();
      ctx.arc(lx, winY + 95, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if ((phase === 'warn' || phase === 'red') && curDanger.kind === 'truck') {
      ctx.fillStyle = phase === 'red' ? 'rgba(254, 240, 138, 0.32)' : 'rgba(254, 240, 138, 0.14)';
      ctx.beginPath();
      ctx.moveTo(winX, winY + winH);
      ctx.lineTo(winX + winW * (phase === 'red' ? 0.92 : 0.45), winY + 20);
      ctx.lineTo(winX + winW, winY + winH);
      ctx.closePath();
      ctx.fill();
      if (phase === 'red') {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(W * 0.72, winY + 115, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(W * 0.72 - 32, winY + 135, 64, 25);
        ctx.fillStyle = '#facc15';
        ctx.font = '900 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('👀 BOSS WATCHING!', W * 0.72, winY + 84);
      }
    }

    const lightColor = phase === 'red' ? '#ef4444' : (phase === 'warn' ? '#f59e0b' : '#22c55e');
    const lightText = phase === 'red' ? '🔴 DANGER — HANDS OFF!!' : (phase === 'warn' ? `🟡 WARNING — RISK GREED (${getRemMult()}×) OR RELEASE!` : `🟢 ALL QUIET — HOLD TO NAP (${getRemMult()}× REM)`);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(W / 2 - 215, 36, 430, 34);
    ctx.strokeStyle = lightColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 215, 36, 430, 34);
    ctx.fillStyle = lightColor;
    ctx.font = '900 12.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(lightText, W / 2, 58);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, H - 110, W, 110);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, H - 114, W, 6);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(76, H - 190, 130, 82);
    ctx.strokeStyle = phase === 'red' && curDanger.kind === 'alarm' ? '#ef4444' : '#475569';
    ctx.lineWidth = 3;
    ctx.strokeRect(76, H - 190, 130, 82);
    ctx.fillStyle = phase === 'red' && curDanger.kind === 'alarm' ? '#ef4444' : '#22c55e';
    ctx.font = '900 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SCADA LOCK #14', 86, H - 172);
    ctx.fillText(phase === 'red' && curDanger.kind === 'alarm' ? 'ALARM: GATE!' : `OVERTIME #${doubleShifts}`, 86, H - 154);
    ctx.fillRect(86, H - 138, 95, 6);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(W - 196, H - 172, 118, 62);
    ctx.strokeStyle = (phase === 'warn' || phase === 'red') && curDanger.kind === 'radio' ? '#f59e0b' : '#475569';
    ctx.lineWidth = 3;
    ctx.strokeRect(W - 196, H - 172, 118, 62);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 11px monospace';
    ctx.fillText('VHF CH 14', W - 184, H - 148);
    ctx.fillStyle = (phase === 'warn' || phase === 'red') && curDanger.kind === 'radio' ? '#facc15' : '#64748b';
    ctx.fillText(phase === 'red' && curDanger.kind === 'radio' ? 'TX: WAKE UP!!' : 'SQ: STANDBY', W - 184, H - 128);

    const ox = W * 0.48;
    const oy = H - 122;
    ctx.save();
    ctx.translate(ox, oy);
    const tilt = isHolding ? 0.58 : -0.05;
    ctx.rotate(tilt);

    ctx.fillStyle = '#334155';
    ctx.fillRect(-34, -84, 16, 86);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.roundRect(-20, -68, 42, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(2, -84, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(isHolding ? 5 : 2, isHolding ? -86 : -92, 19, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-19, isHolding ? -88 : -94, 42, 6);
    if (!isHolding) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, -86, 4, 4);
      ctx.fillRect(0, -86, 4, 4);
    }
    ctx.restore();

    zzz.forEach(z => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, z.alpha);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '900 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Z', z.x, z.y);
      ctx.restore();
    });

    if (speechTimer > 0 && speechBubble) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(W / 2 - 165, H - 275, 330, 32);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 165, H - 275, 330, 32);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 11.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(speechBubble, W / 2, H - 255);
    }

    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${flashAlpha * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (state === 'ready' || state === 'over') {
      ctx.fillStyle = 'rgba(6, 12, 18, 0.84)';
      ctx.fillRect(W / 2 - 220, H / 2 - 74, 440, 148);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 220, H / 2 - 74, 440, 148);
      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state === 'ready' ? '🌙 NIGHT-SHIFT "GAUGE MONITORING"' : '🚨 WRITTEN UP BY DAY SHIFT!', W / 2, H / 2 - 32);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(state === 'ready' ? 'HOLD to nap · Risk YELLOW for 5× REM · RELEASE on RED!' : `PAID NAP: ${Math.floor(napMinutes)} MIN  ·  BEST: ${best} MIN`, W / 2, H / 2 + 2);
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 12px monospace';
      ctx.fillText('PRESS CLOCK IN OR HOLD BUTTON TO START', W / 2, H / 2 + 38);
    }
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (active) {
      update(dt);
      render();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function startHold(e) {
    if (e) e.preventDefault();
    if (!active) return;
    if (state !== 'playing') {
      if (state === 'over' && overCooldown > 0) return;
      startShift();
    }
    isHolding = true;
  }
  function endHold() { isHolding = false; }

  canvas.addEventListener('pointerdown', startHold);
  if (btnHold) btnHold.addEventListener('pointerdown', (e) => { btnHold.blur(); startHold(e); });
  window.addEventListener('pointerup', endHold);
  window.addEventListener('pointercancel', endHold);
  window.addEventListener('blur', endHold);

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) startHold();
    }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') endHold(); });

  if (btnStart) btnStart.addEventListener('click', () => { btnStart.blur(); startShift(); });
  if (btnLog) btnLog.addEventListener('click', () => {
    btnLog.blur();
    const pts = Math.max(Math.floor(napMinutes), lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('nightshift', pts, `Shift #${doubleShifts + 1} · ${pts}m`, 'Night-Shift Gauge Monitoring');
    }
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.nightshift = {
    setActive(flag) {
      active = !!flag;
      lastTs = performance.now();
      if (active && window.SuiteLeaderboard) {
        window.SuiteLeaderboard.fetchGame('nightshift').then(() => updateHud());
      }
      if (!active) isHolding = false;
      if (active) render();
    }
  };
})();
