/* ==========================================================================
   PAGE 6: FLAPPY DIVER — USACE DIVE TEAM PARODY
   Zero-vis murky river lock chamber, Kirby Morgan dive helmet, trailing
   surface umbilical hose, miter-gate sills, zebra mussels, & giant catfish!
   ========================================================================== */
(function () {
  const canvas = document.getElementById('diver-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const scoreEl = document.getElementById('diver-score');
  const bestEl = document.getElementById('diver-best');
  const depthEl = document.getElementById('diver-depth');
  const tickerEl = document.getElementById('diver-ticker');
  const btnStart = document.getElementById('btn-diver-start');
  const btnLog = document.getElementById('btn-diver-log');
  const btnKick = document.getElementById('btn-diver-kick');
  const goModal = document.getElementById('diver-gameover-modal');
  const goStats = document.getElementById('diver-go-stats');
  const btnGoRetry = document.getElementById('btn-diver-go-retry');
  const btnGoLog = document.getElementById('btn-diver-go-log');
  const btnGoShare = document.getElementById('btn-diver-go-share');

  const BEST_KEY = 'ji_lockmaster_best_diver';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = best;

  const QUIPS_PASS = [
    '🤿 DIVE TENDER: "You good down there? Pull twice if you see a miter sill."',
    '🤿 DIVER: "Visibility is 2 inches. Found a 1987 Crescent wrench!"',
    '🤿 DIVE TENDER: "Watch the umbilical—Ops almost cracked the filling valve!"',
    '🤿 DIVER: "Just bumped a 90-lb flathead catfish. He looked mad."',
    '🤿 DIVE TENDER: "District wants photos. In pitch-black mud water."',
    '🤿 DIVER: "Zebra mussels are thicker than the concrete down here!"'
  ];

  const QUIPS_CRASH = [
    '🧐 J or Joe?: "You\'re out of travel, so you don\'t get paid. No flashlight or travel for you!"',
    '🧐 J or Joe?: "No flashlight or travel for you! You\'re out of travel, so you don\'t get paid."'
  ];

  let active = false;
  let state = 'ready'; // ready | playing | over
  let score = 0;
  let lastRunScore = 0;
  let lastTs = performance.now();
  let timeSec = 0;

  const diver = {
    x: 165,
    y: H * 0.45,
    vy: 0,
    rot: 0,
    kickAnim: 0
  };

  let gates = [];
  let bubbles = [];
  let catfish = [];
  let loot = [];
  let spawnTimer = 0;
  let catfishTimer = 3.2;
  let crashMsg = '';
  let overCooldown = 0;

  const ZONES = [
    { min: 0,  name: 'SHALLOW SILL',       top: '#0f3439', mid: '#0b2226' },
    { min: 10, name: 'MURKY MITER CHAMBER', top: '#132a2e', mid: '#08181b' },
    { min: 20, name: 'VALVE TUNNEL (DARK)', top: '#111827', mid: '#05080f' },
    { min: 35, name: 'FLATHEAD CATFISH LAIR', top: '#1e1b2e', mid: '#090612' }
  ];

  const LOOT_KINDS = [
    { emoji: '🔧', label: "'87 WRENCH", pts: 3 },
    { emoji: '📻', label: 'SUNKEN RADIO', pts: 4 },
    { emoji: '⛑️', label: 'LOST HARD HAT', pts: 5 }
  ];

  function getZone() {
    let z = ZONES[0];
    for (const cand of ZONES) if (score >= cand.min) z = cand;
    return z;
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
      window.SuiteLeaderboard.updateRivalBadge('diver', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function sfxKick() {
    if (!window.AudioEngine) return;
    window.AudioEngine.tone(240, 0.08, 'sine', 0.1, 460);
    window.AudioEngine.noise(0.06, 0.06, 700, 'bandpass');
  }

  function sfxScore() {
    if (!window.AudioEngine) return;
    window.AudioEngine.tone(660, 0.07, 'triangle', 0.1, 880);
    window.AudioEngine.tone(990, 0.1, 'triangle', 0.09, 1180, 0.06);
  }

  function sfxCrash() {
    if (!window.AudioEngine) return;
    window.AudioEngine.tone(180, 0.25, 'sawtooth', 0.15, 55);
    window.AudioEngine.noise(0.28, 0.16, 420, 'lowpass');
    const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
    if (window.playSuiteVoice) window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
  }

  function reset(startPlaying = false) {
    diver.y = H * 0.45;
    diver.vy = 0;
    diver.rot = 0;
    diver.kickAnim = 0;
    gates = [];
    catfish = [];
    bubbles = [];
    loot = [];
    score = 0;
    spawnTimer = 0.6;
    catfishTimer = 3.5;
    crashMsg = '';
    if (goModal) goModal.classList.add('hidden');
    if (scoreEl) scoreEl.textContent = '0';
    state = startPlaying ? 'playing' : 'ready';
    if (startPlaying) {
      setTicker('🤿 DIVE TENDER: "You\'re on air! Dodge the miter-gate pilings & river catfish!"');
      kick();
    } else {
      setTicker('🤿 DIVE TENDER: "Visibility is 2 inches. Tap / Space to kick past the miter-gate sills!"');
    }
  }

  function kick() {
    if (!active) return;
    if (state === 'ready') {
      reset(true);
      return;
    }
    if (state === 'over') {
      if (overCooldown > 0) return;
      // Don't let stray taps dismiss the J or Joe modal — use the Dive Again button or Space
      if (goModal && !goModal.classList.contains('hidden')) return;
      reset(true);
      return;
    }
    diver.vy = -305;
    diver.kickAnim = 0.24;
    sfxKick();
    for (let i = 0; i < 6; i++) {
      bubbles.push({
        x: diver.x - 14 + Math.random() * 14,
        y: diver.y + 4 + Math.random() * 12,
        r: 2 + Math.random() * 3.5,
        vy: -40 - Math.random() * 55,
        vx: -35 - Math.random() * 30,
        alpha: 0.75
      });
    }
  }

  function spawnGate() {
    const gap = Math.max(122, 158 - Math.min(score, 25) * 1.3);
    const margin = 62;
    const gapY = margin + Math.random() * (H - margin * 2 - gap - 36);
    gates.push({
      x: W + 40,
      w: 66,
      gapY,
      gap,
      passed: false,
      label: Math.random() < 0.5 ? 'MITER SILL' : 'TAINTER BEAM'
    });
    // 45% chance to spawn risky off-center collectible lost tool!
    if (Math.random() < 0.45) {
      const lk = LOOT_KINDS[Math.floor(Math.random() * LOOT_KINDS.length)];
      loot.push({
        x: W + 150,
        y: Math.max(54, Math.min(H - 68, gapY + gap * (Math.random() < 0.5 ? 0.18 : 0.82))),
        emoji: lk.emoji,
        label: lk.label,
        pts: lk.pts
      });
    }
  }

  function spawnCatfish() {
    catfish.push({
      x: W + 50,
      y: 70 + Math.random() * (H - 160),
      vx: -(125 + Math.random() * 55),
      phase: Math.random() * Math.PI * 2
    });
  }

  function triggerGameOver(reason) {
    if (state === 'over') return;
    state = 'over';
    overCooldown = 0.5;
    lastRunScore = score;
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = best;
    }
    crashMsg = reason || QUIPS_CRASH[Math.floor(Math.random() * QUIPS_CRASH.length)];
    setTicker(crashMsg);
    sfxCrash();
    if (goStats) goStats.textContent = `GATES: ${score}  ·  BEST: ${best}`;
    if (goModal) goModal.classList.remove('hidden');
  }

  function update(dt) {
    timeSec += dt;

    // Ambient bubbles
    if (Math.random() < dt * 7) {
      bubbles.push({
        x: Math.random() * W,
        y: H - 28,
        r: 1.5 + Math.random() * 3,
        vy: -32 - Math.random() * 38,
        vx: -18 - Math.random() * 12,
        alpha: 0.45
      });
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.alpha -= dt * 0.16;
      if (b.y < 0 || b.alpha <= 0) bubbles.splice(i, 1);
    }

    if (state === 'ready') {
      diver.y = H * 0.45 + Math.sin(timeSec * 3) * 11;
      diver.rot = Math.sin(timeSec * 3) * 0.08;
      return;
    }
    if (state === 'over') {
      if (overCooldown > 0) overCooldown = Math.max(0, overCooldown - dt);
      return;
    }
    if (state !== 'playing') return;

    // Diver physics
    diver.vy += 820 * dt;
    diver.vy = Math.min(diver.vy, 430);
    diver.y += diver.vy * dt;
    diver.rot = Math.max(-0.42, Math.min(0.65, diver.vy / 480));
    if (diver.kickAnim > 0) diver.kickAnim = Math.max(0, diver.kickAnim - dt);

    // Depth display
    const ft = Math.max(4, Math.min(48, Math.round(6 + (diver.y / H) * 40)));
    if (depthEl) depthEl.textContent = `${ft} FT`;

    // Surface / riverbed bounds
    if (diver.y < 20) {
      diver.y = 20;
      diver.vy = 0;
    }
    if (diver.y > H - 40) {
      triggerGameOver('💥 FACE-PLANTED IN 4 FEET OF LOCK-CHAMBER SILT!');
      return;
    }

    // Spawn & move gates
    const speed = 175 + Math.min(score, 30) * 3.5;
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnGate();
      spawnTimer = Math.max(1.38, 2.05 - Math.min(score, 25) * 0.022);
    }

    const hitR = 16;
    for (let i = gates.length - 1; i >= 0; i--) {
      const g = gates[i];
      g.x -= speed * dt;

      if (!g.passed && g.x + g.w < diver.x) {
        g.passed = true;
        score++;
        if (scoreEl) scoreEl.textContent = String(score);
        if (window.SuiteLeaderboard) window.SuiteLeaderboard.updateRivalBadge('diver', score, btnLog, tickerEl);
        sfxScore();
        if (score === 10 || score === 20 || score === 35) {
          setTicker(`🌊 ENTERING ${getZone().name}! Watch for extra catfish & lost tools!`);
        } else if (score % 3 === 0) {
          setTicker(QUIPS_PASS[(score / 3) % QUIPS_PASS.length | 0]);
        }
        if (score % 5 === 0 && window.playSuiteVoice) {
          const n = String(1 + Math.floor(Math.random() * 5)).padStart(2, '0');
          window.playSuiteVoice(`assets/nod${n}.mp3`);
        }
      }

      // Collision check
      if (diver.x + hitR > g.x && diver.x - hitR < g.x + g.w) {
        if (diver.y - hitR < g.gapY || diver.y + hitR > g.gapY + g.gap) {
          triggerGameOver();
          return;
        }
      }

      if (g.x + g.w < -20) gates.splice(i, 1);
    }

    // Occasional catfish hazard (starts after score >= 3)
    if (score >= 3) {
      catfishTimer -= dt;
      if (catfishTimer <= 0) {
        spawnCatfish();
        catfishTimer = 3.8 + Math.random() * 2.5;
      }
    }
    for (let i = catfish.length - 1; i >= 0; i--) {
      const c = catfish[i];
      c.x += c.vx * dt;
      c.y += Math.sin(timeSec * 4 + c.phase) * 24 * dt;
      const dx = diver.x - c.x;
      const dy = diver.y - c.y;
      if (dx * dx + dy * dy < 28 * 28) {
        triggerGameOver('💥 HEADBUTTED A 90-LB FLATHEAD CATFISH! SAFETY STAND-DOWN!');
        return;
      }
      if (c.x < -70) catfish.splice(i, 1);
    }

    // Collectible lost tools
    for (let i = loot.length - 1; i >= 0; i--) {
      const it = loot[i];
      it.x -= speed * dt;
      const dx = diver.x - it.x;
      const dy = diver.y - it.y;
      if (dx * dx + dy * dy < 26 * 26) {
        score += it.pts;
        if (scoreEl) scoreEl.textContent = String(score);
        sfxScore();
        setTicker(`🧰 RECOVERED ${it.label}! (+${it.pts} BONUS GATES)`);
        loot.splice(i, 1);
        continue;
      }
      if (it.x < -40) loot.splice(i, 1);
    }
  }

  function drawBeam(x, y, w, h, isTop) {
    // Rusted submerged steel I-beam
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#2a221c');
    grad.addColorStop(0.25, '#594233');
    grad.addColorStop(0.55, '#3b2e26');
    grad.addColorStop(1, '#1c1714');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Steel rivets & cross-braces
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

    // Hazard cap near gap
    const capY = isTop ? y + h - 14 : y;
    ctx.fillStyle = '#d97706';
    ctx.fillRect(x - 4, capY, w + 8, 14);
    ctx.fillStyle = '#111827';
    for (let sx = x - 2; sx < x + w + 4; sx += 14) {
      ctx.fillRect(sx, capY, 6, 14);
    }

    // Zebra mussel clusters
    ctx.fillStyle = '#475569';
    for (let my = y + 18; my < y + h - 20; my += 36) {
      ctx.beginPath();
      ctx.arc(x + 6, my, 4, 0, Math.PI * 2);
      ctx.arc(x + w - 6, my + 12, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDiver() {
    // Trailing yellow surface air umbilical hose
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(diver.x - 10, diver.y - 6);
    const sway = Math.sin(timeSec * 3.5) * 26;
    ctx.bezierCurveTo(
      diver.x - 75, diver.y - 40 + sway,
      diver.x - 95, 55,
      diver.x - 120, 0
    );
    ctx.stroke();
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(diver.x, diver.y);
    ctx.rotate(diver.rot);

    // Flippers
    const kickOffset = diver.kickAnim > 0 ? Math.sin(diver.kickAnim * 38) * 9 : Math.sin(timeSec * 6) * 3;
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(-22, 4);
    ctx.lineTo(-36, -2 + kickOffset);
    ctx.lineTo(-34, 8 + kickOffset);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-22, 8);
    ctx.lineTo(-35, 13 - kickOffset);
    ctx.lineTo(-32, 4 - kickOffset);
    ctx.closePath();
    ctx.fill();

    // Wetsuit torso
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-22, -6, 28, 16);
    // Hi-vis harness strap
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-14, -6, 6, 16);
    // Bailout tank on back
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-18, -13, 18, 7);

    // Kirby Morgan Brass/Yellow Commercial Dive Helmet
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(10, -2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing faceplate visor
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(15, -2, 6.5, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.fill();
    // Headlamp beam
    ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
    ctx.beginPath();
    ctx.moveTo(20, -4);
    ctx.lineTo(135, -36);
    ctx.lineTo(135, 28);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawCatfish(c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(34, -10);
    ctx.lineTo(34, 10);
    ctx.closePath();
    ctx.fill();
    // Whiskers
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-22, 2); ctx.lineTo(-34, 8);
    ctx.moveTo(-22, -2); ctx.lineTo(-33, -7);
    ctx.stroke();
    // Eye
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(-14, -3, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    // Murky inland river gradient (shifts darker by Depth Zone!)
    const zone = getZone();
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, zone.top);
    bg.addColorStop(0.55, zone.mid);
    bg.addColorStop(1, '#0b100e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Underwater light rays
    ctx.fillStyle = 'rgba(94, 234, 212, 0.04)';
    for (let i = 0; i < 5; i++) {
      const rx = ((i * 190 - timeSec * 18) % (W + 160)) - 60;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 60, 0);
      ctx.lineTo(rx - 40, H);
      ctx.lineTo(rx - 100, H);
      ctx.closePath();
      ctx.fill();
    }

    // Surface water line
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(0, 0, W, 10);

    // Gates
    gates.forEach(g => {
      drawBeam(g.x, 0, g.w, g.gapY, true);
      drawBeam(g.x, g.gapY + g.gap, g.w, H - (g.gapY + g.gap) - 26, false);
    });

    // Catfish
    catfish.forEach(drawCatfish);

    // Collectible lost river tools
    loot.forEach(it => {
      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath();
      ctx.arc(it.x, it.y, 16 + Math.sin(timeSec * 6) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.emoji, it.x, it.y);
      ctx.restore();
    });

    // Riverbed silt
    ctx.fillStyle = '#29221a';
    ctx.fillRect(0, H - 26, W, 26);
    ctx.fillStyle = '#3f3427';
    for (let sx = -((timeSec * 90) % 40); sx < W; sx += 40) {
      ctx.fillRect(sx, H - 26, 22, 6);
    }

    // Bubbles
    bubbles.forEach(b => {
      ctx.strokeStyle = `rgba(186, 230, 253, ${b.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Diver
    drawDiver();

    // Big HUD Score
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '900 32px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(score), W / 2, 46);

    // Overlays
    if (state === 'ready') {
      ctx.fillStyle = 'rgba(6, 12, 18, 0.76)';
      ctx.fillRect(W / 2 - 220, H / 2 - 74, 440, 148);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 220, H / 2 - 74, 440, 148);

      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('🤿 FLAPPY DIVER — DIVE TEAM', W / 2, H / 2 - 34);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('Navigate the zero-visibility lock chamber!', W / 2, H / 2 - 4);
      ctx.fillText('Tap Canvas / Press SPACE to kick up.', W / 2, H / 2 + 18);

      ctx.fillStyle = '#4ade80';
      ctx.font = '800 12px monospace';
      ctx.fillText('USACE INLAND DIVE UNIT — NO VISIBILITY, NO PROBLEM', W / 2, H / 2 + 52);
    } else if (state === 'over') {
      // Dark modal card with Monopoly-monocle JAY popping up!
      const bx = W / 2 - 260;
      const by = H / 2 - 112;
      const bw = 520;
      const bh = 224;
      ctx.fillStyle = 'rgba(8, 13, 22, 0.92)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);

      // --- Draw JAY (generic deadpan white office guy + Monopoly-style monocle!) ---
      const jx = bx + 84;
      const jy = by + 128;
      ctx.save();
      ctx.translate(jx, jy);
      // Light blue office polo shirt + collar
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.roundRect(-38, 18, 76, 68, 12);
      ctx.fill();
      ctx.fillStyle = '#eff6ff';
      ctx.beginPath();
      ctx.moveTo(-14, 18); ctx.lineTo(0, 32); ctx.lineTo(14, 18);
      ctx.closePath();
      ctx.fill();
      // Name badge "J/JOE?"
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(3, 38, 32, 13);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 7.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('J/JOE?', 19, 47);

      // Neck & head (generic white office guy)
      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(-10, 6, 20, 16);
      ctx.beginPath();
      ctx.arc(0, -16, 30, 0, Math.PI * 2);
      ctx.fill();
      // Plain side-parted short brown hair
      ctx.fillStyle = '#6b4423';
      ctx.beginPath();
      ctx.arc(0, -24, 30, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      ctx.fillRect(-28, -42, 56, 12);

      // Left eye (deadpan)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-11, -18, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, -26); ctx.lineTo(-4, -24);
      ctx.stroke();

      // Right eye WITH MONOPOLY-GUY GOLD MONOCLE + CHAIN!
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(11, -18, 3, 0, Math.PI * 2);
      ctx.fill();
      // Tinted glass lens
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.beginPath();
      ctx.arc(11, -18, 11, 0, Math.PI * 2);
      ctx.fill();
      // Gleaming gold rim
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(11, -18, 11, 0, Math.PI * 2);
      ctx.stroke();
      // Lens shine
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(11, -18, 7, -2.4, -1.6);
      ctx.stroke();
      // Hanging gold monocle chain
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(22, -16);
      ctx.quadraticCurveTo(30, 4, 22, 26);
      ctx.stroke();

      // Deadpan flat mouth
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-9, -2); ctx.lineTo(9, -3);
      ctx.stroke();
      ctx.restore();

      // Speech Bubble from Jay
      const sx = bx + 150;
      const sy = by + 22;
      const sw = 352;
      const sh = 104;
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 12);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Speech tail pointing to Jay
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.moveTo(sx, sy + 52);
      ctx.lineTo(sx - 18, sy + 64);
      ctx.lineTo(sx, sy + 74);
      ctx.closePath();
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#991b1b';
      ctx.font = '900 13px monospace';
      ctx.fillText('🧐 J or Joe? (TRAVEL & BUDGET):', sx + sw / 2, sy + 24);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 14.5px sans-serif';
      ctx.fillText('"You\'re out of travel,', sx + sw / 2, sy + 48);
      ctx.fillText('so you don\'t get paid."', sx + sw / 2, sy + 68);
      ctx.fillStyle = '#b45309';
      ctx.font = '900 13px monospace';
      ctx.fillText('"No flashlight or travel for you!"', sx + sw / 2, sy + 91);

      // Score + Restart footer
      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 15px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`GATES: ${score}  ·  BEST: ${best}`, sx + sw / 2, by + 162);
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 12px monospace';
      ctx.fillText('TAP / SPACE TO DIVE AGAIN (UNPAID)', sx + sw / 2, by + 190);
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

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    kick();
  });
  if (btnKick) btnKick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    kick();
  });
  if (btnStart) btnStart.addEventListener('click', () => { btnStart.blur(); reset(true); });
  if (btnKick) btnKick.addEventListener('click', () => btnKick.blur());
  if (btnLog) btnLog.addEventListener('click', () => {
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('diver', pts, `${pts} gates cleared`, 'Flappy Diver');
    }
  });
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (state === 'over') {
        if (overCooldown <= 0) reset(true);
        return;
      }
      kick();
    }
  });

  if (btnGoRetry) btnGoRetry.addEventListener('click', () => {
    btnGoRetry.blur();
    reset(true);
  });
  if (btnGoLog) btnGoLog.addEventListener('click', () => {
    btnGoLog.blur();
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('diver', pts, `${pts} gates cleared`, 'Flappy Diver');
    }
  });
  if (btnGoShare) btnGoShare.addEventListener('click', async () => {
    btnGoShare.blur();
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard && window.SuiteLeaderboard.shareScore) {
      const msg = await window.SuiteLeaderboard.shareScore(
        'diver',
        pts,
        'Flappy Diver',
        `🤿 I cleared ${pts} gates in Flappy Diver before J or Joe denied my overtime & flashlight! Beat me: https://lockmaster-suite.vercel.app/#diver`
      );
      setTicker(`📤 ${msg}`);
    }
  });
  if (goModal) goModal.addEventListener('click', (e) => {
    if (e.target === goModal) goModal.classList.add('hidden');
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.diver = {
    setActive(flag) {
      active = !!flag;
      lastTs = performance.now();
      if (!active && goModal) goModal.classList.add('hidden');
      if (active) {
        if (window.SuiteLeaderboard) window.SuiteLeaderboard.fetchGame('diver').then(() => window.SuiteLeaderboard.updateRivalBadge('diver', Math.max(score, lastRunScore), btnLog, tickerEl));
        render();
      }
    }
  };
})();
