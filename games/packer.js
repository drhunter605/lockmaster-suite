/* ==========================================================================
   PAGE 10: LOCKAGE PACKER — TETRIS PARODY
   Seamless connected barge & boat rendering! Each piece renders as a real
   unified inland-navigation vessel (Coal, Stone, Empty Hopper, Equipment Deck,
   Covertop Grain Hopper, Push Towboat, and Rec Boat) inside the 110×600 ft
   Lock Chamber. Fill full rows to "LOCK 'EM THROUGH!"
   ========================================================================== */
(function () {
  const canvas = document.getElementById('packer-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const nextCanvas = document.getElementById('packer-next-canvas');
  const nextCtx = nextCanvas ? nextCanvas.getContext('2d') : null;

  const COLS = 10;
  const ROWS = 20;
  const CELL = 26; // 260 x 520

  const scoreEl = document.getElementById('packer-score');
  const bestEl = document.getElementById('packer-best');
  const linesEl = document.getElementById('packer-lines');
  const levelEl = document.getElementById('packer-level');
  const vesselEl = document.getElementById('packer-vessel-name');
  const tickerEl = document.getElementById('packer-ticker');
  const btnStart = document.getElementById('btn-packer-start');
  const btnLog = document.getElementById('btn-packer-log');
  const btnFlush = document.getElementById('btn-packer-flush');

  const BEST_KEY = 'ji_lockmaster_best_packer';
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = String(best);

  const PIECES = [
    { kind: 'coal',      name: 'COAL BARGE',      shape: [[1, 1, 1, 1]] },
    { kind: 'stone',     name: 'STONE BARGE',     shape: [[1, 1], [1, 1]] },
    { kind: 'towboat',   name: 'TOWBOAT',         shape: [[0, 1, 0], [1, 1, 1]] },
    { kind: 'covertop',  name: 'COVERTOP HOPPER', shape: [[0, 1, 1], [1, 1, 0]] },
    { kind: 'recboat',   name: 'REC BOAT',        shape: [[1, 1, 0], [0, 1, 1]] },
    { kind: 'equipment', name: 'EQUIPMENT BARGE', shape: [[1, 0, 0], [1, 1, 1]] },
    { kind: 'empty',     name: 'EMPTY HOPPER',    shape: [[0, 0, 1], [1, 1, 1]] }
  ];

  let nextGid = 1;
  let active = false;
  let state = 'ready'; // ready | playing | over
  let board = [];
  let cur = null;
  let nextPiece = null;
  let score = 0;
  let lastRunScore = 0;
  let lines = 0;
  let level = 1;
  let clearCombo = 0;
  let flushCharges = 0;
  let nextFlushAt = 10;
  let dropAcc = 0;
  let lastTs = performance.now();
  let overCooldown = 0;
  let waterPhase = 0;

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
      window.SuiteLeaderboard.updateRivalBadge('packer', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function randomPiece() {
    const p = PIECES[Math.floor(Math.random() * PIECES.length)];
    return {
      gid: nextGid++,
      kind: p.kind,
      name: p.name,
      shape: p.shape.map(row => row.slice()),
      x: Math.floor((COLS - p.shape[0].length) / 2),
      y: 0
    };
  }

  function updateHud() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (linesEl) linesEl.textContent = String(lines);
    if (levelEl) levelEl.textContent = String(level);
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
      if (bestEl) bestEl.textContent = String(best);
    }
    if (btnFlush) {
      btnFlush.classList.toggle('hidden', flushCharges <= 0);
      btnFlush.textContent = `🌊 FLUSH (${flushCharges})`;
    }
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('packer', Math.max(score, lastRunScore), btnLog, tickerEl);
    }
  }

  function collides(shape, ox, oy) {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  /* Seamless neighbor-aware vessel cell renderer:
     Connects adjacent cells of the same barge (same gid) into ONE continuous hull & cargo bay! */
  function drawConnectedVesselCell(tCtx, px, py, s, kind, conn, seed, alpha = 1) {
    // conn = { t, b, l, r } booleans for same-vessel neighbors
    const rim = 4; // outer steel gunwale / deck walkway width
    const ix = px + (conn.l ? 0 : rim);
    const iy = py + (conn.t ? 0 : rim);
    const iw = s - (conn.l ? 0 : rim) - (conn.r ? 0 : rim);
    const ih = s - (conn.t ? 0 : rim) - (conn.b ? 0 : rim);

    tCtx.save();
    tCtx.globalAlpha = alpha;

    // 1) Continuous Outer Steel Hull / Deck Coaming
    const hullColors = {
      coal: '#475569',
      stone: '#7c2d12',
      empty: '#64748b',
      equipment: '#475569',
      covertop: '#52525b',
      towboat: '#991b1b',
      recboat: '#e2e8f0'
    };
    tCtx.fillStyle = hullColors[kind] || '#475569';
    tCtx.fillRect(px, py, s, s);

    // 2) Continuous Inner Cargo Bay / Deck Surface
    if (kind === 'coal') {
      // Seamless heaped black coal cargo
      tCtx.fillStyle = '#0b111b';
      tCtx.fillRect(ix, iy, iw, ih);
      // Textured coal mounds (deterministic per cell)
      tCtx.fillStyle = '#1e293b';
      tCtx.beginPath();
      tCtx.arc(ix + iw * 0.35, iy + ih * 0.45, Math.min(iw, ih) * 0.32, 0, Math.PI * 2);
      tCtx.arc(ix + iw * 0.72, iy + ih * 0.62, Math.min(iw, ih) * 0.28, 0, Math.PI * 2);
      tCtx.fill();
      tCtx.fillStyle = '#334155';
      tCtx.fillRect(ix + 2, iy + 2, 4, 3);
      tCtx.fillRect(ix + iw - 7, iy + ih - 6, 4, 3);
    } else if (kind === 'stone') {
      // Seamless crushed limestone / rip-rap gravel barge
      tCtx.fillStyle = '#a8a29e';
      tCtx.fillRect(ix, iy, iw, ih);
      const rocks = [
        [0.15, 0.2, 5, 4, '#78716c'],
        [0.55, 0.15, 6, 4, '#d6d3d1'],
        [0.25, 0.6, 6, 5, '#57534e'],
        [0.65, 0.58, 5, 5, '#e7e5e4'],
        [0.42, 0.38, 5, 4, '#6b7280']
      ];
      rocks.forEach(([rx, ry, rw, rh, col]) => {
        tCtx.fillStyle = col;
        tCtx.fillRect(ix + iw * rx, iy + ih * ry, rw, rh);
      });
    } else if (kind === 'empty') {
      // Seamless hollow empty steel hopper with continuous bottom cross-ribs
      tCtx.fillStyle = '#1e293b';
      tCtx.fillRect(ix, iy, iw, ih);
      // Inner shadow along non-connected walls to look deep/hollow
      tCtx.fillStyle = 'rgba(0,0,0,0.45)';
      if (!conn.t) tCtx.fillRect(ix, iy, iw, 3);
      if (!conn.l) tCtx.fillRect(ix, iy, 3, ih);
      // Steel floor ribs
      tCtx.fillStyle = '#334155';
      if (conn.l || conn.r) {
        for (let x = ix + 4; x < ix + iw; x += 6) tCtx.fillRect(x, iy + 1, 2, ih - 2);
      } else {
        for (let y = iy + 4; y < iy + ih; y += 6) tCtx.fillRect(ix + 1, y, iw - 2, 2);
      }
    } else if (kind === 'equipment') {
      // Flat steel work barge deck with yellow heavy equipment / crane boom
      tCtx.fillStyle = '#64748b';
      tCtx.fillRect(ix, iy, iw, ih);
      // Deck diamond-plate lines
      tCtx.fillStyle = '#475569';
      tCtx.fillRect(ix, iy + ih * 0.5 - 1, iw, 2);
      // Heavy CAT-yellow machinery & black tracks
      if (!conn.t && !conn.l) {
        // Excavator cab + tracks
        tCtx.fillStyle = '#0f172a';
        tCtx.fillRect(ix + 2, iy + 2, iw - 4, 3);
        tCtx.fillRect(ix + 2, iy + ih - 5, iw - 4, 3);
        tCtx.fillStyle = '#facc15';
        tCtx.fillRect(ix + 3, iy + 5, iw - 6, ih - 10);
        tCtx.fillStyle = '#0284c7';
        tCtx.fillRect(ix + 5, iy + 7, 5, ih - 14);
      } else {
        // Steel crane boom / cargo crates spanning the deck
        tCtx.fillStyle = '#eab308';
        tCtx.fillRect(ix + 2, iy + ih * 0.3, iw - 4, ih * 0.4);
        tCtx.strokeStyle = '#713f12';
        tCtx.lineWidth = 1.5;
        tCtx.beginPath();
        tCtx.moveTo(ix + 2, iy + ih * 0.3);
        tCtx.lineTo(ix + iw - 2, iy + ih * 0.7);
        tCtx.moveTo(ix + iw - 2, iy + ih * 0.3);
        tCtx.lineTo(ix + 2, iy + ih * 0.7);
        tCtx.stroke();
      }
    } else if (kind === 'covertop') {
      // Seamless white/silver corrugated fiberglass roll-top grain barge covers
      tCtx.fillStyle = '#f1f5f9';
      tCtx.fillRect(ix, iy, iw, ih);
      // Corrugated ribs
      tCtx.fillStyle = '#cbd5e1';
      for (let rx = ix + 2; rx < ix + iw; rx += 5) {
        tCtx.fillRect(rx, iy, 2, ih);
      }
      // Center peaked hatch ridge
      tCtx.fillStyle = '#94a3b8';
      tCtx.fillRect(ix, iy + Math.floor(ih / 2) - 1, iw, 2);
      // Hatch latch clamps on outer edge
      tCtx.fillStyle = '#334155';
      if (!conn.t) tCtx.fillRect(px + s * 0.4, py + 2, 5, 2);
      if (!conn.b) tCtx.fillRect(px + s * 0.4, py + s - 4, 5, 2);
    } else if (kind === 'towboat') {
      // Continuous Red/White River Towboat with push knees & pilothouse!
      tCtx.fillStyle = '#dc2626';
      tCtx.fillRect(ix, iy, iw, ih);
      // White deckhouse
      tCtx.fillStyle = '#f8fafc';
      tCtx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
      // Center pilothouse cell (the T-stem or center)
      if ((conn.l && conn.r) || (!conn.l && !conn.r)) {
        tCtx.fillStyle = '#38bdf8';
        tCtx.fillRect(ix + 3, iy + 3, iw - 6, 5);
        tCtx.fillStyle = '#0f172a';
        tCtx.fillRect(ix + 3, iy + ih - 6, 3, 4);
        tCtx.fillRect(ix + iw - 6, iy + ih - 6, 3, 4);
      }
      // Black steel push knees on front bow edge
      if (!conn.t) {
        tCtx.fillStyle = '#0f172a';
        tCtx.fillRect(px + 4, py, 4, 4);
        tCtx.fillRect(px + s - 8, py, 4, 4);
      }
    } else {
      // Sleek Weekend Rec Boat — white hull, cyan/navy stripe, tinted windshield
      tCtx.fillStyle = '#f8fafc';
      tCtx.fillRect(ix, iy, iw, ih);
      tCtx.fillStyle = '#06b6d4';
      tCtx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
      tCtx.fillStyle = '#0f172a';
      tCtx.fillRect(ix + 4, iy + 4, iw - 8, 4);
      tCtx.fillStyle = '#fde047';
      tCtx.fillRect(ix + 4, iy + ih - 5, iw - 8, 2);
    }

    // 3) Crisp Outer Gunwale Outline + Corner Mooring Bollards ONLY on outer edges
    tCtx.strokeStyle = '#0f172a';
    tCtx.lineWidth = 2;
    tCtx.beginPath();
    if (!conn.t) { tCtx.moveTo(px, py + 1); tCtx.lineTo(px + s, py + 1); }
    if (!conn.b) { tCtx.moveTo(px, py + s - 1); tCtx.lineTo(px + s, py + s - 1); }
    if (!conn.l) { tCtx.moveTo(px + 1, py); tCtx.lineTo(px + 1, py + s); }
    if (!conn.r) { tCtx.moveTo(px + s - 1, py); tCtx.lineTo(px + s - 1, py + s); }
    tCtx.stroke();

    // Subtle yellow mooring bitts on exposed barge corners
    if (kind !== 'recboat') {
      tCtx.fillStyle = '#facc15';
      if (!conn.t && !conn.l) tCtx.fillRect(px + 2, py + 2, 2, 2);
      if (!conn.t && !conn.r) tCtx.fillRect(px + s - 4, py + 2, 2, 2);
      if (!conn.b && !conn.l) tCtx.fillRect(px + 2, py + s - 4, 2, 2);
      if (!conn.b && !conn.r) tCtx.fillRect(px + s - 4, py + s - 4, 2, 2);
    }

    tCtx.restore();
  }

  function drawShapeConnected(tCtx, shape, oxPx, oyPx, cellSize, kind, alpha = 1) {
    const rows = shape.length;
    const cols = shape[0].length;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!shape[r][c]) continue;
        const conn = {
          t: r > 0 && Boolean(shape[r - 1][c]),
          b: r < rows - 1 && Boolean(shape[r + 1][c]),
          l: c > 0 && Boolean(shape[r][c - 1]),
          r: c < cols - 1 && Boolean(shape[r][c + 1])
        };
        drawConnectedVesselCell(tCtx, oxPx + c * cellSize, oyPx + r * cellSize, cellSize, kind, conn, r * 7 + c, alpha);
      }
    }
  }

  function drawNext() {
    if (!nextCtx || !nextPiece) return;
    nextCtx.fillStyle = '#08263a';
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    const s = nextPiece.shape;
    const cs = 20;
    const ox = Math.floor((nextCanvas.width - s[0].length * cs) / 2);
    const oy = Math.floor((nextCanvas.height - s.length * cs) / 2);
    drawShapeConnected(nextCtx, s, ox, oy, cs, nextPiece.kind, 1);
    if (vesselEl) vesselEl.textContent = nextPiece.name;
  }

  function spawnPiece() {
    cur = nextPiece || randomPiece();
    nextPiece = randomPiece();
    drawNext();
    if (collides(cur.shape, cur.x, cur.y)) {
      state = 'over';
      overCooldown = 0.55;
      lastRunScore = score;
      updateHud();
      setTicker('🚨 LOCK CHAMBER JAMMED! CALL THE TOWBOAT CAPTAINS!');
      if (window.AudioEngine) window.AudioEngine.tone(150, 0.28, 'sawtooth', 0.14, 55);
      const clipIdx = String(1 + Math.floor(Math.random() * 24)).padStart(2, '0');
      if (window.playSuiteVoice) window.playSuiteVoice(`assets/p${clipIdx}.mp3`);
    }
  }

  function lockPiece() {
    for (let r = 0; r < cur.shape.length; r++) {
      for (let c = 0; c < cur.shape[r].length; c++) {
        if (!cur.shape[r][c]) continue;
        const by = cur.y + r;
        const bx = cur.x + c;
        if (by >= 0 && by < ROWS) {
          board[by][bx] = { kind: cur.kind, gid: cur.gid };
        }
      }
    }
    if (window.AudioEngine) window.AudioEngine.tone(220, 0.05, 'triangle', 0.08, 160);

    // Clear completed rows
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every(cell => cell !== null)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      clearCombo++;
      const ptsTable = [0, 100, 300, 500, 800];
      const comboBonus = Math.min(4, clearCombo);
      const gained = (ptsTable[cleared] || 800) * level * comboBonus;
      score += gained;
      lines += cleared;
      level = 1 + Math.floor(lines / 8);
      if (lines >= nextFlushAt) {
        flushCharges++;
        nextFlushAt += 10;
      }
      const callouts = ['', 'SINGLE LOCKAGE!', 'DOUBLE LOCKAGE!', 'TRIPLE LOCKAGE!', '🏆 FULL CHAMBER LOCK-THROUGH!!'];
      setTicker(`🚢 ${callouts[cleared] || 'LOCK-THROUGH!'}${clearCombo > 1 ? ` (${clearCombo}× COMBO!)` : ''} (+${gained} PTS)`);
      if (window.AudioEngine) {
        window.AudioEngine.tone(520, 0.08, 'triangle', 0.12, 880);
        window.AudioEngine.tone(880, 0.14, 'triangle', 0.12, 1320, 0.08);
      }
      if (cleared >= 3 && window.playSuiteVoice) window.playSuiteVoice('assets/nod04.mp3');
      updateHud();
    } else {
      clearCombo = 0;
    }

    spawnPiece();
  }

  function rotateShape(shape) {
    const rows = shape.length;
    const cols = shape[0].length;
    const out = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out[c][rows - 1 - r] = shape[r][c];
      }
    }
    return out;
  }

  function act(action) {
    if (!active) return;
    if (state !== 'playing') {
      if (state === 'over' && overCooldown > 0) return;
      startGame();
      return;
    }
    if (!cur) return;

    if (action === 'left' && !collides(cur.shape, cur.x - 1, cur.y)) {
      cur.x--;
    } else if (action === 'right' && !collides(cur.shape, cur.x + 1, cur.y)) {
      cur.x++;
    } else if (action === 'down') {
      if (!collides(cur.shape, cur.x, cur.y + 1)) {
        cur.y++;
        score += 1;
        updateHud();
      } else {
        lockPiece();
      }
    } else if (action === 'rotate') {
      const rot = rotateShape(cur.shape);
      for (const kick of [0, -1, 1, -2, 2]) {
        if (!collides(rot, cur.x + kick, cur.y)) {
          cur.shape = rot;
          cur.x += kick;
          if (window.AudioEngine) window.AudioEngine.tone(520, 0.04, 'square', 0.06, 680);
          break;
        }
      }
    } else if (action === 'drop') {
      let dropped = 0;
      while (!collides(cur.shape, cur.x, cur.y + 1)) {
        cur.y++;
        dropped++;
      }
      score += dropped * 2;
      updateHud();
      lockPiece();
    }
  }

  function startGame() {
    board = emptyBoard();
    score = 0;
    lines = 0;
    level = 1;
    clearCombo = 0;
    flushCharges = 0;
    nextFlushAt = 10;
    dropAcc = 0;
    nextPiece = randomPiece();
    state = 'playing';
    updateHud();
    spawnPiece();
    setTicker('🚢 GATES OPEN! Pack Coal, Stone, Empty, Equipment, Covertops & Boats!');
  }

  function update(dt) {
    waterPhase += dt;
    if (state === 'over' && overCooldown > 0) overCooldown = Math.max(0, overCooldown - dt);
    if (state !== 'playing' || !cur) return;
    const interval = Math.max(0.12, 0.72 - (level - 1) * 0.065);
    dropAcc += dt;
    if (dropAcc >= interval) {
      dropAcc = 0;
      if (!collides(cur.shape, cur.x, cur.y + 1)) {
        cur.y++;
      } else {
        lockPiece();
      }
    }
  }

  function render() {
    // 110x600 ft Lock Chamber river water backdrop
    ctx.fillStyle = '#08263a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle animated water ripples
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
    ctx.lineWidth = 1;
    for (let wy = 18; wy < canvas.height; wy += 36) {
      const shift = Math.sin(waterPhase * 1.6 + wy * 0.05) * 10;
      ctx.beginPath();
      ctx.moveTo(8 + shift, wy);
      ctx.lineTo(canvas.width - 8 + shift, wy);
      ctx.stroke();
    }

    // Chamber grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath(); ctx.moveTo(c * CELL, 0); ctx.lineTo(c * CELL, canvas.height); ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * CELL); ctx.lineTo(canvas.width, r * CELL); ctx.stroke();
    }

    // Lock wall yellow safety coping edge strips on left & right
    ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.fillRect(0, 0, 3, canvas.height);
    ctx.fillRect(canvas.width - 3, 0, 3, canvas.height);

    // Locked barges (connected seamlessly by gid)
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = board[r] && board[r][c];
        if (!cell) continue;
        const conn = {
          t: r > 0 && board[r - 1][c] && board[r - 1][c].gid === cell.gid,
          b: r < ROWS - 1 && board[r + 1][c] && board[r + 1][c].gid === cell.gid,
          l: c > 0 && board[r][c - 1] && board[r][c - 1].gid === cell.gid,
          r: c < COLS - 1 && board[r][c + 1] && board[r][c + 1].gid === cell.gid
        };
        drawConnectedVesselCell(ctx, c * CELL, r * CELL, CELL, cell.kind, conn, r * 11 + c, 1);
      }
    }

    // Ghost drop preview + active connected vessel
    if (state === 'playing' && cur) {
      let gy = cur.y;
      while (!collides(cur.shape, cur.x, gy + 1)) gy++;
      drawShapeConnected(ctx, cur.shape, cur.x * CELL, gy * CELL, CELL, cur.kind, 0.26);
      drawShapeConnected(ctx, cur.shape, cur.x * CELL, cur.y * CELL, CELL, cur.kind, 1);
    }

    // Overlay
    if (state === 'ready' || state === 'over') {
      ctx.fillStyle = 'rgba(6, 12, 18, 0.85)';
      ctx.fillRect(14, canvas.height / 2 - 78, canvas.width - 28, 156);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, canvas.height / 2 - 78, canvas.width - 28, 156);
      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 17px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state === 'ready' ? '🚢 LOCKAGE PACKER' : '🚨 CHAMBER JAMMED!', canvas.width / 2, canvas.height / 2 - 34);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText(state === 'ready' ? 'Coal · Stone · Empty · Equip · Covertop' : `SCORE: ${score} · BEST: ${best}`, canvas.width / 2, canvas.height / 2 + 2);
      ctx.fillStyle = '#4ade80';
      ctx.font = '800 11px monospace';
      ctx.fillText('PRESS OPEN GATES OR TAP TO START', canvas.width / 2, canvas.height / 2 + 38);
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
  board = emptyBoard();
  nextPiece = randomPiece();
  drawNext();
  requestAnimationFrame(loop);

  // Mobile thumb buttons with hold-to-repeat on left/right/down
  let repeatTimer = null;
  let repeatInterval = null;
  function stopRepeat() {
    if (repeatTimer) { clearTimeout(repeatTimer); repeatTimer = null; }
    if (repeatInterval) { clearInterval(repeatInterval); repeatInterval = null; }
  }
  document.querySelectorAll('[data-packer-act]').forEach(btn => {
    const action = btn.getAttribute('data-packer-act');
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.blur();
      act(action);
      if (action === 'left' || action === 'right' || action === 'down') {
        stopRepeat();
        repeatTimer = setTimeout(() => {
          repeatInterval = setInterval(() => act(action), 75);
        }, 180);
      }
    });
    btn.addEventListener('pointerup', stopRepeat);
    btn.addEventListener('pointerleave', stopRepeat);
    btn.addEventListener('pointercancel', stopRepeat);
  });
  window.addEventListener('pointerup', stopRepeat);
  window.addEventListener('blur', stopRepeat);

  // Canvas touch gestures: tap = rotate, swipe left/right = steer, swipe down = hard drop
  let pTouch = null;
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state !== 'playing') {
      if (state === 'over' && overCooldown > 0) return;
      startGame();
      return;
    }
    pTouch = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!pTouch) return;
    const dx = e.clientX - pTouch.x;
    const dy = e.clientY - pTouch.y;
    pTouch = null;
    if (Math.abs(dx) < 16 && Math.abs(dy) < 16) {
      act('rotate');
    } else if (Math.abs(dx) > Math.abs(dy)) {
      act(dx > 0 ? 'right' : 'left');
    } else if (dy > 24) {
      act('drop');
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); act('left'); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); act('right'); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); act('down'); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'KeyZ') { e.preventDefault(); act('rotate'); }
    else if (e.code === 'Space') { e.preventDefault(); act('drop'); }
  });

  if (btnFlush) btnFlush.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btnFlush.blur();
    if (state !== 'playing' || flushCharges <= 0) return;
    flushCharges--;
    // Emergency Chamber Flush: clear bottom 2 rows with a water rush!
    board.splice(ROWS - 2, 2);
    board.unshift(Array(COLS).fill(null), Array(COLS).fill(null));
    score += 250 * level;
    setTicker('🌊 EMERGENCY CHAMBER FLUSH! Bottom 2 rows blasted out the miter gates!');
    if (window.AudioEngine) window.AudioEngine.noise(0.35, 0.16, 650, 'lowpass');
    updateHud();
  });

  if (btnStart) btnStart.addEventListener('click', () => { btnStart.blur(); startGame(); });
  if (btnLog) btnLog.addEventListener('click', () => {
    const pts = Math.max(score, lastRunScore, best);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('packer', pts, `${lines} lockages`, 'Lockage Packer');
    }
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.packer = {
    setActive(flag) {
      active = !!flag;
      lastTs = performance.now();
      if (active) {
        if (window.SuiteLeaderboard) window.SuiteLeaderboard.fetchGame('packer').then(() => updateHud());
        render();
      }
    }
  };
})();
