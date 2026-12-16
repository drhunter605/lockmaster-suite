/* ==========================================================================
   PAGE 7: CROSS THE LOCK WALL — FROGGER PARODY
   Dodge speeding golf carts & oil drums, ride coal barges & river logs,
   and reach the 4 Breakroom Microwave bays before lunch ends!
   ========================================================================== */
(function () {
  const canvas = document.getElementById('frogger-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const COLS = 13;
  const ROWS = 11;
  const CELL = 48; // 13*48 = 624, 11*48 = 528

  const scoreEl = document.getElementById('frogger-score');
  const bestEl = document.getElementById('frogger-best');
  const livesEl = document.getElementById('frogger-lives');
  const levelEl = document.getElementById('frogger-level');
  const tickerEl = document.getElementById('frogger-ticker');
  const btnStart = document.getElementById('btn-frogger-start');
  const btnLog = document.getElementById('btn-frogger-log');

  const BEST_KEY = 'ji_lockmaster_best_frogger';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = best;

  const GOAL_COLS = [1, 4, 8, 11];
  const GOAL_LABELS = ['LUNCH', 'COFFEE', 'NAP', '15:59'];

  let active = false;
  let state = 'ready'; // ready | playing | over
  let score = 0;
  let lastRunScore = 0;
  let lives = 3;
  let level = 1;
  let goalsFilled = [false, false, false, false];
  let highestRow = ROWS - 1;
  let lastTs = performance.now();
  let overCooldown = 0;

  const player = {
    x: 6 * CELL + CELL / 2,
    row: ROWS - 1
  };

  let lanes = [];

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
      window.SuiteLeaderboard.updateRivalBadge('frogger', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function buildLanes() {
    const spd = 1 + (level - 1) * 0.16;
    lanes = [
      // River lanes (rows 1..4) — safe to ride!
      { row: 1, type: 'river', speed: 78 * spd, items: [{ x: 40, w: 128, kind: 'barge', color: '#475569' }, { x: 350, w: 128, kind: 'barge', color: '#475569' }] },
      { row: 2, type: 'river', speed: -96 * spd, items: [{ x: 20, w: 96, kind: 'log', color: '#78350f' }, { x: 240, w: 96, kind: 'log', color: '#78350f' }, { x: 460, w: 96, kind: 'log', color: '#78350f' }] },
      { row: 3, type: 'river', speed: 112 * spd, items: [{ x: 60, w: 144, kind: 'tow', color: '#b91c1c' }, { x: 380, w: 144, kind: 'tow', color: '#1d4ed8' }] },
      { row: 4, type: 'river', speed: -82 * spd, items: [{ x: 0, w: 112, kind: 'barge', color: '#334155' }, { x: 240, w: 112, kind: 'barge', color: '#334155' }, { x: 480, w: 112, kind: 'barge', color: '#334155' }] },
      // Lock Wall road lanes (rows 6..9) — deadly!
      { row: 6, type: 'road', speed: -125 * spd, items: [{ x: 80, w: 74, kind: 'kart', color: '#dc2626' }, { x: 380, w: 74, kind: 'kart', color: '#dc2626' }] },
      { row: 7, type: 'road', speed: 94 * spd, items: [{ x: 40, w: 54, kind: 'drum', color: '#f59e0b' }, { x: 250, w: 54, kind: 'drum', color: '#f59e0b' }, { x: 460, w: 54, kind: 'drum', color: '#f59e0b' }] },
      { row: 8, type: 'road', speed: -145 * spd, items: [{ x: 120, w: 80, kind: 'kart', color: '#cbd5e1' }, { x: 440, w: 80, kind: 'kart', color: '#cbd5e1' }] },
      { row: 9, type: 'road', speed: 108 * spd, items: [{ x: 20, w: 72, kind: 'kart', color: '#facc15' }, { x: 310, w: 72, kind: 'kart', color: '#facc15' }] }
    ];
  }

  function resetPlayer() {
    player.x = 6 * CELL + CELL / 2;
    player.row = ROWS - 1;
    highestRow = ROWS - 1;
  }

  function updateHud() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (livesEl) livesEl.textContent = String(lives);
    if (levelEl) levelEl.textContent = String(level);
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = String(best);
    }
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('frogger', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function startNewGame() {
    score = 0;
    lives = 3;
    level = 1;
    goalsFilled = [false, false, false, false];
    buildLanes();
    resetPlayer();
    state = 'playing';
    updateHud();
    setTicker('🚧 Shift started! Dodge the carts, ride the barges, hit the Breakroom!');
  }

  function loseLife(reason) {
    lives--;
    if (window.AudioEngine) {
      window.AudioEngine.tone(170, 0.24, 'sawtooth', 0.14, 55);
      window.AudioEngine.noise(0.22, 0.14, 500, 'lowpass');
    }
    setTicker(reason);
    if (lives <= 0) {
      state = 'over';
      overCooldown = 0.5;
      lastRunScore = score;
      updateHud();
      const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
      if (window.playSuiteVoice) window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
      return;
    }
    resetPlayer();
    updateHud();
  }

  function move(dir) {
    if (!active) return;
    if (state !== 'playing') {
      if (state === 'over' && overCooldown > 0) return;
      startNewGame();
      return;
    }
    if (dir === 'up') player.row = Math.max(0, player.row - 1);
    if (dir === 'down') player.row = Math.min(ROWS - 1, player.row + 1);
    if (dir === 'left') player.x = Math.max(CELL / 2, player.x - CELL);
    if (dir === 'right') player.x = Math.min(canvas.width - CELL / 2, player.x + CELL);

    if (window.AudioEngine) window.AudioEngine.tone(420, 0.05, 'square', 0.07, 560);

    if (player.row < highestRow) {
      highestRow = player.row;
      score += 10;
      updateHud();
    }

    // Check top breakroom goal row (generous pixel tolerance for barge drift)
    if (player.row === 0) {
      let hitIdx = -1;
      GOAL_COLS.forEach((gc, idx) => {
        const bayCenter = gc * CELL + CELL / 2;
        if (Math.abs(player.x - bayCenter) <= CELL * 0.72 && !goalsFilled[idx]) hitIdx = idx;
      });
      if (hitIdx >= 0) {
        goalsFilled[hitIdx] = true;
        score += 150 * level;
        if (window.AudioEngine) {
          window.AudioEngine.tone(660, 0.08, 'triangle', 0.12, 990);
          window.AudioEngine.tone(990, 0.14, 'triangle', 0.12, 1320, 0.08);
        }
        setTicker(`🥪 MADE IT TO ${GOAL_LABELS[hitIdx]}! (+${150 * level} PTS)`);
        if (goalsFilled.every(Boolean)) {
          level++;
          score += 300;
          goalsFilled = [false, false, false, false];
          buildLanes();
          setTicker(`🏆 SHIFT ${level - 1} CLEARED! Carts & barges just got faster!`);
          if (window.playSuiteVoice) window.playSuiteVoice('assets/nod01.mp3');
        }
        resetPlayer();
        updateHud();
      } else {
        loseLife('💥 WALKED INTO THE BREAKROOM WALL! Try an open bay!');
      }
    }
  }

  function update(dt) {
    if (state === 'over' && overCooldown > 0) overCooldown = Math.max(0, overCooldown - dt);
    if (state !== 'playing') return;

    lanes.forEach(lane => {
      lane.items.forEach(item => {
        item.x += lane.speed * dt;
        if (lane.speed > 0 && item.x > canvas.width + 20) item.x = -item.w - 20;
        if (lane.speed < 0 && item.x + item.w < -20) item.x = canvas.width + 20;
      });
    });

    const activeLane = lanes.find(l => l.row === player.row);
    if (!activeLane) return;

    if (activeLane.type === 'road') {
      const hit = activeLane.items.some(it => player.x + 14 > it.x && player.x - 14 < it.x + it.w);
      if (hit) {
        loseLife('💥 CLIPPED BY AN UNREGULATED GOLF CART ON THE LOCK WALL!');
      }
    } else if (activeLane.type === 'river') {
      const rider = activeLane.items.find(it => player.x + 8 > it.x && player.x - 8 < it.x + it.w);
      if (!rider) {
        loseLife('🌊 MAN OVERBOARD! DEPLOY THE LIFE RING & SAFETY PAPERWORK!');
      } else {
        player.x += activeLane.speed * dt;
        if (player.x < 8 || player.x > canvas.width - 8) {
          loseLife('🌊 DRIFTED OUT OF THE LOCK CHAMBER! CALL THE DIVE TEAM!');
        }
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Row 0: Breakroom bays
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, CELL);
    GOAL_COLS.forEach((gc, idx) => {
      const gx = gc * CELL;
      ctx.fillStyle = goalsFilled[idx] ? '#15803d' : '#0f172a';
      ctx.fillRect(gx + 3, 4, CELL - 6, CELL - 8);
      ctx.strokeStyle = goalsFilled[idx] ? '#4ade80' : '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx + 3, 4, CELL - 6, CELL - 8);
      ctx.fillStyle = '#fde68a';
      ctx.font = '900 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(goalsFilled[idx] ? '✓ DONE' : GOAL_LABELS[idx], gx + CELL / 2, 28);
    });

    // Rows 1..4: River lock chamber
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, CELL, canvas.width, CELL * 4);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL + CELL / 2);
      ctx.lineTo(canvas.width, r * CELL + CELL / 2);
      ctx.stroke();
    }

    // Row 5: Middle Concrete Guide Wall
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 5 * CELL, canvas.width, CELL);
    ctx.fillStyle = '#facc15';
    for (let x = 16; x < canvas.width; x += 64) {
      ctx.beginPath();
      ctx.arc(x, 5 * CELL + CELL / 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rows 6..9: Lock Wall Asphalt / Cart Road
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 6 * CELL, canvas.width, CELL * 4);
    ctx.setLineDash([14, 14]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 2;
    for (let r = 7; r <= 9; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL);
      ctx.lineTo(canvas.width, r * CELL);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Row 10: Control House Start Zone
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 10 * CELL, canvas.width, CELL);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CONTROL HOUSE — START SHIFT', canvas.width / 2, 10 * CELL + 28);

    // Draw lane entities
    lanes.forEach(lane => {
      const y = lane.row * CELL;
      lane.items.forEach(it => {
        ctx.fillStyle = it.color;
        if (it.kind === 'kart') {
          ctx.fillRect(it.x, y + 9, it.w, CELL - 18);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(it.x + 10, y + 13, it.w - 20, CELL - 26);
          ctx.fillStyle = '#fef08a';
          const hx = lane.speed > 0 ? it.x + it.w - 5 : it.x;
          ctx.fillRect(hx, y + 12, 5, 7);
          ctx.fillRect(hx, y + CELL - 19, 5, 7);
        } else if (it.kind === 'drum') {
          ctx.beginPath();
          ctx.roundRect(it.x, y + 10, it.w, CELL - 20, 8);
          ctx.fill();
          ctx.fillStyle = '#111827';
          ctx.font = '900 10px monospace';
          ctx.fillText('OIL', it.x + it.w / 2, y + 28);
        } else {
          // Barge / log / towboat
          ctx.beginPath();
          ctx.roundRect(it.x, y + 6, it.w, CELL - 12, 6);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.font = '800 10px monospace';
          ctx.fillText(it.kind === 'tow' ? 'TOWBOAT' : (it.kind === 'log' ? 'RIVER LOG' : 'BARGE'), it.x + it.w / 2, y + 28);
        }
      });
    });

    // Draw Player (Lock Operator in hi-vis vest + yellow hard hat)
    const py = player.row * CELL + CELL / 2;
    ctx.save();
    ctx.translate(player.x, py);
    // Hi-vis vest shoulders
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.roundRect(-14, -8, 28, 18, 6);
    ctx.fill();
    // Hard hat
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -5, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Lunchbox
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 0, 8, 9);
    ctx.restore();

    // Overlay
    if (state === 'ready' || state === 'over') {
      ctx.fillStyle = 'rgba(6, 12, 18, 0.78)';
      ctx.fillRect(canvas.width / 2 - 200, canvas.height / 2 - 72, 400, 144);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(canvas.width / 2 - 200, canvas.height / 2 - 72, 400, 144);
      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state === 'ready' ? '🚧 CROSS THE LOCK WALL' : '🚨 LUNCH BREAK RUINED!', canvas.width / 2, canvas.height / 2 - 30);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(state === 'ready' ? 'Arrows / WASD / Swipe / D-Pad to move' : `SCORE: ${score}  ·  BEST: ${best}`, canvas.width / 2, canvas.height / 2 + 2);
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 12px monospace';
      ctx.fillText('PRESS START OR ANY DIRECTION TO PLAY', canvas.width / 2, canvas.height / 2 + 38);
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
  buildLanes();
  requestAnimationFrame(loop);

  // Controls
  document.querySelectorAll('[data-frogger-dir]').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      move(btn.getAttribute('data-frogger-dir'));
    });
  });

  // Swipe + tap-to-hop-forward support on canvas for one-thumb mobile play
  let touchStart = null;
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchStart = { x: e.clientX, y: e.clientY };
    if (state !== 'playing') {
      if (state === 'over' && overCooldown > 0) return;
      startNewGame();
      touchStart = null;
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!touchStart) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < 16 && Math.abs(dy) < 16) {
      move('up');
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  });

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    if (map[e.code]) {
      e.preventDefault();
      move(map[e.code]);
    }
  });

  if (btnStart) btnStart.addEventListener('click', () => { btnStart.blur(); startNewGame(); });
  if (btnLog) btnLog.addEventListener('click', () => {
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('frogger', pts, `Shift ${level}`, 'Cross the Lock Wall');
    }
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.frogger = {
    setActive(flag) {
      active = !!flag;
      lastTs = performance.now();
      if (active) {
        if (window.SuiteLeaderboard) window.SuiteLeaderboard.fetchGame('frogger').then(() => updateHud());
        render();
      }
    }
  };
})();
