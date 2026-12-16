/* ==========================================================================
   PAGE 9: REC BOAT INVADERS — SPACE INVADERS PARODY
   Saturday afternoon at the lock! Defend the Control House from descending
   waves of Cabin Cruisers, Party Pontoons, and Jet Skis ignoring the
   No-Wake Zone using "HOLD BEHIND THE RED LINE!" PA blasts!
   ========================================================================== */
(function () {
  const canvas = document.getElementById('invaders-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const scoreEl = document.getElementById('invaders-score');
  const bestEl = document.getElementById('invaders-best');
  const waveEl = document.getElementById('invaders-wave');
  const livesEl = document.getElementById('invaders-lives');
  const tickerEl = document.getElementById('invaders-ticker');
  const btnStart = document.getElementById('btn-invaders-start');
  const btnLog = document.getElementById('btn-invaders-log');
  const btnLeft = document.getElementById('btn-inv-left');
  const btnRight = document.getElementById('btn-inv-right');
  const btnFire = document.getElementById('btn-inv-fire');

  const BEST_KEY = 'ji_lockmaster_best_invaders';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = String(best);

  let active = false;
  let state = 'ready'; // ready | playing | over
  let score = 0;
  let lastRunScore = 0;
  let wave = 1;
  let lives = 3;
  let lastTs = performance.now();

  const keys = { left: false, right: false, fire: false };
  const player = { x: W / 2, y: H - 36, w: 46, h: 20, cd: 0 };

  let bullets = [];
  let enemyShots = [];
  let enemies = [];
  let shields = [];
  let particles = [];
  let chopper = null;
  let chopperTimer = 9;
  let boss = null;
  let fleetDir = 1;
  let fleetSpeed = 38;
  let enemyFireTimer = 1.1;
  let overCooldown = 0;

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
      window.SuiteLeaderboard.updateRivalBadge('invaders', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function updateHud() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (waveEl) waveEl.textContent = String(wave);
    if (livesEl) livesEl.textContent = String(lives);
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = String(best);
    }
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('invaders', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function buildShields() {
    shields = [];
    const xs = [110, 270, 430, 590];
    xs.forEach(sx => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          if (r === 2 && (c === 1 || c === 2 || c === 3)) continue;
          shields.push({ x: sx - 30 + c * 12, y: H - 102 + r * 10, w: 12, h: 10, hp: 2 });
        }
      }
    });
  }

  function buildWave() {
    enemies = [];
    boss = null;
    if (wave % 3 === 0) {
      // Every 3rd Saturday: 65-FT MEGA-YACHT BOSS!
      const maxHp = 18 + wave * 3;
      boss = { x: W / 2, y: 92, vx: 115 + wave * 8, w: 146, h: 46, hp: maxHp, maxHp, fireCd: 0.7 };
      setTicker(`🛥️ BOSS WAVE ${wave}: 65-FT MEGA-YACHT ("DO YOU KNOW WHO MY DAD IS?!") — SINK IT TO REPAIR SHIELDS!`);
      return;
    }
    const rows = 4;
    const cols = 9;
    const startX = 95;
    const startY = 58;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tier = r === 0 ? 'super' : (r <= 2 ? 'tow' : 'pleasure');
        enemies.push({
          x: startX + c * 58,
          y: startY + r * 42,
          w: tier === 'super' ? 42 : 34,
          h: 22,
          tier,
          pts: tier === 'super' ? 30 : (tier === 'tow' ? 20 : 10),
          alive: true
        });
      }
    }
    fleetDir = 1;
    fleetSpeed = 36 + (wave - 1) * 12;
  }

  function startGame() {
    score = 0;
    wave = 1;
    lives = 3;
    player.x = W / 2;
    player.cd = 0;
    bullets = [];
    enemyShots = [];
    particles = [];
    chopper = null;
    chopperTimer = 9;
    buildShields();
    buildWave();
    state = 'playing';
    updateHud();
    setTicker('🚤 SATURDAY WAVE 1! Blast Cruisers, Party Pontoons & Jet Skis with "HOLD BEHIND THE RED LINE!"');
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 120;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4, color });
    }
  }

  function firePlayer() {
    if (state !== 'playing' || player.cd > 0) return;
    bullets.push({ x: player.x, y: player.y - 16, vy: -460 });
    player.cd = 0.26;
    if (window.AudioEngine) window.AudioEngine.tone(760, 0.06, 'square', 0.08, 1280);
  }

  function update(dt) {
    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (state === 'over' && overCooldown > 0) overCooldown = Math.max(0, overCooldown - dt);
    if (state !== 'playing') return;

    // Player movement
    const pSpd = 310;
    if (keys.left) player.x -= pSpd * dt;
    if (keys.right) player.x += pSpd * dt;
    player.x = Math.max(32, Math.min(W - 32, player.x));
    if (player.cd > 0) player.cd -= dt;
    if (keys.fire) firePlayer();

    // Bonus District Inspector Chopper
    if (!chopper) {
      chopperTimer -= dt;
      if (chopperTimer <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        chopper = { x: dir > 0 ? -50 : W + 50, y: 28, vx: dir * 135, w: 54, h: 18 };
        chopperTimer = 14 + Math.random() * 8;
        setTicker('🎉 FLOATING PARTY BARGE BLASTING COUNTRY MUSIC! Blast it for +250 pts!');
      }
    } else {
      chopper.x += chopper.vx * dt;
      if (chopper.x < -70 || chopper.x > W + 70) chopper = null;
    }

    // Boss Mega-Yacht logic
    if (boss) {
      boss.x += boss.vx * dt;
      if (boss.x - boss.w / 2 < 24 || boss.x + boss.w / 2 > W - 24) boss.vx *= -1;
      boss.fireCd -= dt;
      if (boss.fireCd <= 0) {
        enemyShots.push({ x: boss.x - 36, y: boss.y + 22, vy: 240 + wave * 10 });
        enemyShots.push({ x: boss.x + 36, y: boss.y + 22, vy: 240 + wave * 10 });
        boss.fireCd = Math.max(0.42, 0.95 - wave * 0.04);
      }
      // Player bullets hitting boss
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (Math.abs(b.x - boss.x) < boss.w / 2 && Math.abs(b.y - boss.y) < boss.h / 2) {
          boss.hp--;
          spawnBurst(b.x, b.y, '#fcd34d');
          bullets.splice(i, 1);
          if (window.AudioEngine) window.AudioEngine.tone(260, 0.06, 'sawtooth', 0.08, 160);
          if (boss.hp <= 0) {
            score += 500 + wave * 50;
            spawnBurst(boss.x, boss.y, '#f87171');
            spawnBurst(boss.x - 30, boss.y, '#fcd34d');
            spawnBurst(boss.x + 30, boss.y, '#38bdf8');
            boss = null;
            buildShields(); // Repair concrete guide walls!
            wave++;
            buildWave();
            updateHud();
            setTicker(`🏆 MEGA-YACHT SENT BACK TO THE MARINA! (+500 PTS & GUIDE WALLS REPAIRED!)`);
            if (window.playSuiteVoice) window.playSuiteVoice('assets/nod05.mp3');
            return;
          }
        }
      }
    }

    // Fleet movement (skip when boss wave active)
    const alive = enemies.filter(e => e.alive);
    if (!boss && !alive.length) {
      wave++;
      buildWave();
      updateHud();
      setTicker(`🏆 SATURDAY WAVE ${wave - 1} CLEARED! More weekend rec boats pouring out of the marina!`);
      if (window.playSuiteVoice) window.playSuiteVoice('assets/nod03.mp3');
      return;
    }
    if (!boss) {

    const boost = 1 + (36 - alive.length) * 0.045;
    let hitEdge = false;
    alive.forEach(e => {
      e.x += fleetDir * fleetSpeed * boost * dt;
      if (e.x - e.w / 2 < 20 || e.x + e.w / 2 > W - 20) hitEdge = true;
    });
    if (hitEdge) {
      fleetDir *= -1;
      alive.forEach(e => { e.y += 18; });
    }

    // Check if fleet reached the lock wall
    if (alive.some(e => e.y + e.h / 2 >= H - 96)) {
      state = 'over';
      overCooldown = 0.55;
      lastRunScore = score;
      updateHud();
      setTicker('🚨 REC BOATS SWARMED THE MITER GATES WITHOUT LIFE JACKETS! LOCK SHUTDOWN!');
      if (window.playSuiteVoice) window.playSuiteVoice('assets/walkaway.mp3');
      return;
    }

    // Enemy whistle-blast shots
    if (!boss && alive.length) {
      enemyFireTimer -= dt;
      if (enemyFireTimer <= 0) {
        const shooter = alive[Math.floor(Math.random() * alive.length)];
        enemyShots.push({ x: shooter.x, y: shooter.y + 12, vy: 210 + wave * 18 });
        enemyFireTimer = Math.max(0.35, 1.15 - wave * 0.1);
      }
    }
    } // end if (!boss)

    // Player bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.y += b.vy * dt;
      if (b.y < 0) { bullets.splice(i, 1); continue; }

      // Shield hit
      let consumed = false;
      for (let s = shields.length - 1; s >= 0; s--) {
        const sh = shields[s];
        if (b.x > sh.x && b.x < sh.x + sh.w && b.y > sh.y && b.y < sh.y + sh.h) {
          sh.hp--;
          if (sh.hp <= 0) shields.splice(s, 1);
          bullets.splice(i, 1);
          consumed = true;
          break;
        }
      }
      if (consumed) continue;

      // Chopper hit
      if (chopper && Math.abs(b.x - chopper.x) < chopper.w / 2 && Math.abs(b.y - chopper.y) < chopper.h / 2) {
        const bonus = 250;
        score += bonus;
        spawnBurst(chopper.x, chopper.y, '#fcd34d');
        chopper = null;
        bullets.splice(i, 1);
        updateHud();
        setTicker(`🎉 PARTY BARGE SENT BACK TO THE MARINA! (+${bonus} PTS)`);
        if (window.AudioEngine) window.AudioEngine.tone(920, 0.16, 'triangle', 0.14, 1520);
        continue;
      }

      // Enemy hit
      for (const e of alive) {
        if (Math.abs(b.x - e.x) < e.w / 2 + 3 && Math.abs(b.y - e.y) < e.h / 2 + 3) {
          e.alive = false;
          score += e.pts;
          spawnBurst(e.x, e.y, e.tier === 'super' ? '#f87171' : (e.tier === 'tow' ? '#fbbf24' : '#38bdf8'));
          bullets.splice(i, 1);
          updateHud();
          if (window.AudioEngine) window.AudioEngine.tone(240, 0.08, 'sawtooth', 0.09, 110);
          break;
        }
      }
    }

    // Enemy shots
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const s = enemyShots[i];
      s.y += s.vy * dt;
      if (s.y > H) { enemyShots.splice(i, 1); continue; }

      // Shield hit
      let hitShield = false;
      for (let k = shields.length - 1; k >= 0; k--) {
        const sh = shields[k];
        if (s.x > sh.x && s.x < sh.x + sh.w && s.y > sh.y && s.y < sh.y + sh.h) {
          sh.hp--;
          if (sh.hp <= 0) shields.splice(k, 1);
          enemyShots.splice(i, 1);
          hitShield = true;
          break;
        }
      }
      if (hitShield) continue;

      // Player hit
      if (Math.abs(s.x - player.x) < player.w / 2 && Math.abs(s.y - player.y) < player.h / 2 + 4) {
        enemyShots.splice(i, 1);
        lives--;
        spawnBurst(player.x, player.y, '#ef4444');
        updateHud();
        if (window.AudioEngine) {
          window.AudioEngine.tone(160, 0.24, 'sawtooth', 0.15, 50);
          window.AudioEngine.noise(0.2, 0.14, 480, 'lowpass');
        }
        if (lives <= 0) {
          state = 'over';
          overCooldown = 0.55;
          lastRunScore = score;
          setTicker('💥 ZERO PATIENCE LEFT! "THEY PULLED THE RED EMERGENCY CORD AGAIN!"');
          const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
          if (window.playSuiteVoice) window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
        } else {
          setTicker(`⚠️ SPLASHED BY A NO-WAKE JET SKI! (${lives} patience left)`);
        }
      }
    }
  }

  function render() {
    // Night-shift river radar background
    ctx.fillStyle = '#07111a';
    ctx.fillRect(0, 0, W, H);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Concrete Guide Wall Shields
    shields.forEach(sh => {
      ctx.fillStyle = sh.hp === 2 ? '#64748b' : '#475569';
      ctx.fillRect(sh.x, sh.y, sh.w - 1, sh.h - 1);
    });

    // Bonus Floating Party Barge
    if (chopper) {
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(chopper.x - 24, chopper.y - 6, 48, 12);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(chopper.x - 20, chopper.y - 11, 40, 5);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PARTY', chopper.x, chopper.y + 3);
    }

    // 65-FT MEGA-YACHT BOSS
    if (boss) {
      ctx.save();
      ctx.translate(boss.x, boss.y);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-72, -6);
      ctx.lineTo(72, -6);
      ctx.lineTo(54, 20);
      ctx.lineTo(-54, 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-62, 0, 124, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-38, -22, 76, 16);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DADDY\'S MONEY 65FT', 0, 15);
      // Boss HP bar
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-56, -34, 112, 8);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-55, -33, Math.max(0, (boss.hp / boss.maxHp) * 110), 6);
      ctx.restore();
    }

    // Rec Boat Enemies (Cabin Cruisers, Party Pontoons, Jet Skis)
    enemies.forEach(e => {
      if (!e.alive) return;
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.tier === 'super') {
        // Cabin Cruiser / Yacht
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(-20, -4);
        ctx.lineTo(20, -4);
        ctx.lineTo(14, 9);
        ctx.lineTo(-14, 9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-16, -2, 32, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-10, -10, 20, 6);
      } else if (e.tier === 'tow') {
        // Party Pontoon (twin tubes + bimini canopy)
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-16, 4, 32, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-14, -4, 28, 8);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-11, -10, 22, 5);
      } else {
        // Zippy Jet Ski / Bass Boat
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(-14, -7);
        ctx.lineTo(14, -7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-4, -5, 8, 5);
      }
      ctx.restore();
    });

    // Player Control House Radio Tower
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-22, -4, 44, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-12, -12, 24, 10);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-2, -20, 4, 10);
    ctx.restore();

    // Bullets
    ctx.fillStyle = '#4ade80';
    bullets.forEach(b => ctx.fillRect(b.x - 2, b.y - 8, 4, 14));

    ctx.fillStyle = '#f87171';
    enemyShots.forEach(s => ctx.fillRect(s.x - 2.5, s.y - 6, 5, 12));

    // Particles
    particles.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    });
    ctx.globalAlpha = 1;

    // Overlay
    if (state === 'ready' || state === 'over') {
      ctx.fillStyle = 'rgba(6, 12, 18, 0.8)';
      ctx.fillRect(W / 2 - 210, H / 2 - 72, 420, 144);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 210, H / 2 - 72, 420, 144);
      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state === 'ready' ? '🚤 REC BOAT INVADERS' : '🚨 LOCK SWARMED BY REC BOATS!', W / 2, H / 2 - 30);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(state === 'ready' ? 'Move: ◀ ▶ / A D  ·  Fire: SPACE' : `SCORE: ${score}  ·  SATURDAY: ${wave}  ·  BEST: ${best}`, W / 2, H / 2 + 2);
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 12px monospace';
      ctx.fillText('PRESS HOLD THE WALL OR SPACE TO START', W / 2, H / 2 + 38);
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
  buildShields();
  buildWave();
  requestAnimationFrame(loop);

  function bindHold(btn, prop) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.blur();
      if (state !== 'playing') {
        if (state === 'over' && overCooldown > 0) return;
        startGame();
      }
      keys[prop] = true;
    });
    const up = () => { keys[prop] = false; };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }
  window.addEventListener('pointerup', () => { keys.left = keys.right = keys.fire = false; });
  window.addEventListener('blur', () => { keys.left = keys.right = keys.fire = false; });
  bindHold(btnLeft, 'left');
  bindHold(btnRight, 'right');
  bindHold(btnFire, 'fire');

  // Direct one-thumb touch/drag steering + auto-fire on canvas for mobile
  let draggingCanvas = false;
  function movePlayerToClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const norm = (clientX - rect.left) / rect.width;
    player.x = Math.max(32, Math.min(W - 32, norm * W));
  }
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state !== 'playing') {
      if (state === 'over' && overCooldown > 0) return;
      startGame();
    }
    draggingCanvas = true;
    keys.fire = true;
    movePlayerToClientX(e.clientX);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!draggingCanvas) return;
    e.preventDefault();
    movePlayerToClientX(e.clientX);
  });
  window.addEventListener('pointerup', () => { draggingCanvas = false; });
  window.addEventListener('pointercancel', () => { draggingCanvas = false; keys.fire = false; });

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); keys.left = true; }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); keys.right = true; }
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      if (state !== 'playing') {
        if (state === 'over' && overCooldown > 0) return;
        startGame();
      } else {
        keys.fire = true;
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'Space' || e.code === 'ArrowUp') keys.fire = false;
  });

  if (btnStart) btnStart.addEventListener('click', () => { btnStart.blur(); startGame(); });
  if (btnLog) btnLog.addEventListener('click', () => {
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('invaders', pts, `Saturday ${wave}`, 'Rec Boat Invaders');
    }
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.invaders = {
    setActive(flag) {
      active = !!flag;
      lastTs = performance.now();
      if (!active) { keys.left = keys.right = keys.fire = false; }
      if (active) {
        if (window.SuiteLeaderboard) window.SuiteLeaderboard.fetchGame('invaders').then(() => updateHud());
        render();
      }
    }
  };
})();
