/* ==========================================================================
   PAGE 11: "RETIRING IN 6 MONTHS" SIMULATOR — IDLE / TAPPER PARODY
   Play as the 34-year veteran who has been "retiring in 6 months" since 2019!
   Tap to lean on the shovel, tell '98 flood stories, hoard Sick Leave Hours,
   buy hilarious veteran excuses, and dodge mandatory computer training!
   ========================================================================== */
(function () {
  const canvas = document.getElementById('retiring-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const hoursEl = document.getElementById('ret-hours');
  const tapEl = document.getElementById('ret-tap');
  const apsEl = document.getElementById('ret-aps');
  const countdownEl = document.getElementById('ret-countdown');
  const tickerEl = document.getElementById('ret-ticker');
  const shopEl = document.getElementById('ret-shop');
  const btnLean = document.getElementById('btn-ret-lean');
  const btnPrestige = document.getElementById('btn-ret-prestige');
  const btnDodge = document.getElementById('btn-ret-dodge');
  const btnLog = document.getElementById('btn-ret-log');
  const btnReset = document.getElementById('btn-ret-reset');

  const TITLES = [
    '34-YR VETERAN',
    '40-YR FOSSIL',
    'DISTRICT MYTH',
    'PRE-DATES THE DAM',
    'LEGALLY PART OF THE CONCRETE'
  ];

  const SAVE_KEY = 'ji_lockmaster_retiring_v1';

  const UPGRADES = [
    { id: 'thermos', name: '☕ 1989 STANLEY THERMOS', desc: '+2 HRS/tap · "Same coffee since Bush Sr."', baseCost: 15, tapAdd: 2, apsAdd: 0 },
    { id: 'chair', name: '🪑 HIDDEN SHOP RECLINER', desc: '+3 HRS/sec · "Behind the spare gate cylinder"', baseCost: 45, tapAdd: 0, apsAdd: 3 },
    { id: 'story98', name: '🗣️ "\'98 FLOOD" STORY', desc: '+8 HRS/tap · "Kills 20 mins per new hire"', baseCost: 140, tapAdd: 8, apsAdd: 0 },
    { id: 'cac', name: '💻 "CAC CARD LOCKED OUT"', desc: '+14 HRS/sec · "Guess I can\'t do cyber training!"', baseCost: 360, tapAdd: 0, apsAdd: 14 },
    { id: 'sixmos', name: '📅 "OUT IN 6 MONTHS"', desc: '+40 HRS/sec · "Worked every year since 2019"', baseCost: 950, tapAdd: 0, apsAdd: 40 },
    { id: 'fems', name: '📋 "ASK PETE" DELEGATION', desc: '+25 HRS/tap & +85/sec · Peak seniority', baseCost: 2400, tapAdd: 25, apsAdd: 85 }
  ];

  const QUIPS = [
    '🧓 "Back in \'98 we didn\'t even have Pig Mats—we used sawdust and grit!"',
    '🧓 "I ain\'t learning that new FEMS software, I\'m out in 6 months!"',
    '🧓 "My retirement date? Same as 2019: 6 months from Tuesday."',
    '🧓 "Whoa there rookie, slow down—you\'re making the rest of us look bad."',
    '🧓 "I got 2,400 hours of sick leave and I intend to use every minute."',
    '🧓 "You see that bolt? I tightened it in \'94. Don\'t touch it."',
    '🧓 "Computers? That\'s a day-shift problem. Tell Dave."'
  ];

  const DODGE_EVENTS = [
    '🚨 IT GUY APPROACHING WITH CYBER TRAINING! TAP TO DODGE!',
    '🚨 DISTRICT WANTS YOU TO SIGN INTO THE NEW PORTAL! TAP TO DODGE!',
    '🚨 NEW HIRE ASKING HOW TO FILL OUT A FEMS TICKET! TAP TO DODGE!'
  ];

  let active = false;
  let lastTs = performance.now();
  let animTime = 0;
  let leanBounce = 0;
  let floats = [];
  let dodgeActive = false;
  let dodgeTimer = 0;
  let nextDodgeIn = 14;

  let save = {
    hours: 0,
    totalHours: 0,
    taps: 0,
    extensions: 0,
    counts: {}
  };

  function getPrestigeMult() {
    return Math.pow(2, save.extensions || 0);
  }

  function getNextPrestigeCost() {
    return Math.floor(2500 * Math.pow(4.5, save.extensions || 0));
  }

  function getVeteranTitle() {
    return TITLES[Math.min(TITLES.length - 1, save.extensions || 0)];
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.hours === 'number') {
          save = Object.assign({ hours: 0, totalHours: 0, taps: 0, counts: {} }, parsed);
        }
      }
    } catch (_) {}
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
  }

  function getTapPower() {
    let p = 1;
    UPGRADES.forEach(u => { p += (save.counts[u.id] || 0) * u.tapAdd; });
    return p * getPrestigeMult();
  }

  function getAutoPerSec() {
    let a = 0;
    UPGRADES.forEach(u => { a += (save.counts[u.id] || 0) * u.apsAdd; });
    return a * getPrestigeMult();
  }

  function getCost(u) {
    const owned = save.counts[u.id] || 0;
    return Math.floor(u.baseCost * Math.pow(1.42, owned));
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
      window.SuiteLeaderboard.updateRivalBadge('retiring', Math.floor(save.totalHours), btnLog, tickerEl);
    }
  }

  function renderShop() {
    if (!shopEl) return;
    shopEl.innerHTML = UPGRADES.map(u => {
      const owned = save.counts[u.id] || 0;
      const cost = getCost(u);
      const disabled = save.hours < cost ? 'disabled' : '';
      return `<button class="retiring-upg-btn" data-upg-id="${u.id}" ${disabled} type="button">
        <div>
          <span class="retiring-upg-name">${u.name} <span style="color:#94a3b8;">(${owned})</span></span>
          <span class="retiring-upg-desc">${u.desc}</span>
        </div>
        <span class="retiring-upg-cost">${cost.toLocaleString()} HRS</span>
      </button>`;
    }).join('');
  }

  function updateHud() {
    if (hoursEl) hoursEl.textContent = `${Math.floor(save.hours).toLocaleString()} HRS`;
    if (tapEl) tapEl.textContent = `+${getTapPower().toLocaleString()}`;
    if (apsEl) apsEl.textContent = `${getAutoPerSec().toLocaleString()}/s`;
    // Running joke: countdown ALWAYS stays "6 MOS" no matter how many extensions you sign!
    if (countdownEl) countdownEl.textContent = save.extensions > 0 ? `6 MOS (${getPrestigeMult()}×)` : '6 MOS';
    if (btnPrestige) {
      const req = getNextPrestigeCost();
      const ready = save.hours >= req;
      btnPrestige.classList.toggle('hidden', !ready);
      if (ready) btnPrestige.textContent = `✍️ SIGN 6-MO EXTENSION (${getPrestigeMult() * 2}×)`;
    }
    if (shopEl) {
      shopEl.querySelectorAll('[data-upg-id]').forEach(btn => {
        const u = UPGRADES.find(x => x.id === btn.getAttribute('data-upg-id'));
        if (u) btn.disabled = save.hours < getCost(u);
      });
    }
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.updateRivalBadge('retiring', Math.floor(save.totalHours), btnLog, tickerEl);
    }
  }

  function addFloat(text, x, y, color = '#fcd34d') {
    floats.push({ text, x, y, vy: -55, alpha: 1, color });
  }

  function doLean(clientX, clientY) {
    const gain = getTapPower();
    save.hours += gain;
    save.totalHours += gain;
    save.taps++;
    leanBounce = 0.22;

    let fx = W * 0.5 + (Math.random() - 0.5) * 80;
    let fy = H * 0.42;
    if (typeof clientX === 'number') {
      const rect = canvas.getBoundingClientRect();
      if (rect.width && rect.height) {
        fx = ((clientX - rect.left) / rect.width) * W;
        fy = ((clientY - rect.top) / rect.height) * H;
      }
    }
    addFloat(`+${gain} HR`, fx, fy, '#fcd34d');

    if (window.AudioEngine) window.AudioEngine.tone(320 + Math.random() * 140, 0.05, 'triangle', 0.08, 480);
    if (save.taps % 8 === 0) {
      setTicker(QUIPS[Math.floor(Math.random() * QUIPS.length)]);
    }
    updateHud();
    persist();
  }

  function buyUpgrade(id) {
    const u = UPGRADES.find(x => x.id === id);
    if (!u) return;
    const cost = getCost(u);
    if (save.hours < cost) return;
    save.hours -= cost;
    save.counts[u.id] = (save.counts[u.id] || 0) + 1;
    if (window.AudioEngine) {
      window.AudioEngine.tone(540, 0.07, 'triangle', 0.1, 880);
      window.AudioEngine.tone(880, 0.1, 'triangle', 0.1, 1180, 0.06);
    }
    setTicker(`✅ UNLOCKED: ${u.name}! Still retiring in 6 months!`);
    renderShop();
    updateHud();
    persist();
  }

  function triggerDodgeSuccess() {
    if (!dodgeActive) return;
    dodgeActive = false;
    if (btnDodge) btnDodge.classList.add('hidden');
    const bonus = Math.max(50, Math.floor((getTapPower() * 18) + (getAutoPerSec() * 8)));
    save.hours += bonus;
    save.totalHours += bonus;
    addFloat(`+${bonus} DODGED!`, W * 0.5, H * 0.3, '#4ade80');
    setTicker(`😎 DODGED! "ASK PETE, I'M RETIRING IN 6 MONTHS!" (+${bonus.toLocaleString()} HRS)`);
    if (window.AudioEngine) window.AudioEngine.tone(720, 0.12, 'triangle', 0.12, 1360);
    if (window.playSuiteVoice) window.playSuiteVoice('assets/walkaway.mp3');
    nextDodgeIn = 18 + Math.random() * 14;
    updateHud();
    persist();
  }

  function update(dt) {
    animTime += dt;
    if (leanBounce > 0) leanBounce = Math.max(0, leanBounce - dt);

    const aps = getAutoPerSec();
    if (aps > 0) {
      const inc = aps * dt;
      save.hours += inc;
      save.totalHours += inc;
      updateHud();
    }

    // Random "Dodge Computer Training" bonus event
    if (!dodgeActive) {
      nextDodgeIn -= dt;
      if (nextDodgeIn <= 0) {
        dodgeActive = true;
        dodgeTimer = 5.0;
        if (btnDodge) btnDodge.classList.remove('hidden');
        setTicker(DODGE_EVENTS[Math.floor(Math.random() * DODGE_EVENTS.length)]);
        if (window.AudioEngine) window.AudioEngine.tone(880, 0.09, 'square', 0.09, 660);
      }
    } else {
      dodgeTimer -= dt;
      if (dodgeTimer <= 0) {
        dodgeActive = false;
        if (btnDodge) btnDodge.classList.add('hidden');
        nextDodgeIn = 18 + Math.random() * 12;
        setTicker('😩 IT made you reset your password anyway. Back to leaning on the shovel!');
      }
    }

    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.y += f.vy * dt;
      f.alpha -= dt * 1.15;
      if (f.alpha <= 0) floats.splice(i, 1);
    }
  }

  function render() {
    // Lock yard sunny sky & river backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1e3a5f');
    sky.addColorStop(0.55, '#334155');
    sky.addColorStop(0.56, '#1f2937');
    sky.addColorStop(1, '#111827');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Concrete lock wall & railing
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, H * 0.52, W, 18);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, H * 0.52, W, 4);

    // "RETIRING IN 6 MONTHS" wooden sign stuck in the ground
    ctx.fillStyle = '#78350f';
    ctx.fillRect(36, H * 0.44, 8, 95);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(16, H * 0.34, 128, 46);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, H * 0.34, 128, 46);
    ctx.fillStyle = '#111827';
    ctx.font = '900 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RETIRING IN', 80, H * 0.34 + 18);
    ctx.fillStyle = '#dc2626';
    ctx.font = '900 13px monospace';
    ctx.fillText('6 MONTHS*', 80, H * 0.34 + 34);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 9px monospace';
    ctx.fillText('*SINCE 2019', 80, H * 0.34 + 56);

    // Veteran Operator leaning on his shovel!
    const bob = Math.sin(animTime * 2.5) * 2 - (leanBounce > 0 ? Math.sin(leanBounce * 26) * 8 : 0);
    const vx = W * 0.54;
    const vy = H * 0.62 + bob;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(vx + 6, H * 0.85, 48, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots & Jeans
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(vx - 14, vy + 24, 14, 48);
    ctx.fillRect(vx + 6, vy + 24, 14, 48);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(vx - 18, vy + 68, 20, 10);
    ctx.fillRect(vx + 5, vy + 68, 20, 10);

    // Hi-vis faded vest & belly
    ctx.fillStyle = '#84cc16';
    ctx.beginPath();
    ctx.roundRect(vx - 24, vy - 26, 52, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(vx - 24, vy - 4, 52, 6);
    ctx.fillRect(vx - 24, vy + 10, 52, 6);

    // Head + Gray Mustache + White Veteran Hard Hat
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(vx + 2, vy - 42, 17, 0, Math.PI * 2);
    ctx.fill();
    // Gray walrus mustache
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(vx - 7, vy - 36, 18, 5);
    // Sunglasses
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(vx - 9, vy - 47, 22, 6);
    // White veteran hard hat (covered in faded stickers)
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(vx + 2, vy - 48, 18, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(vx - 19, vy - 50, 42, 5);

    // Shovel he's leaning heavily on
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(vx + 36, vy - 26);
    ctx.lineTo(vx + 48, H * 0.82);
    ctx.stroke();
    // Shovel metal spade
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(vx + 38, H * 0.78);
    ctx.lineTo(vx + 60, H * 0.78);
    ctx.lineTo(vx + 52, H * 0.87);
    ctx.closePath();
    ctx.fill();
    // Arm resting on shovel handle
    ctx.fillStyle = '#fed7aa';
    ctx.fillRect(vx + 24, vy - 24, 18, 10);

    // Giant Stanley Thermos sitting nearby
    ctx.fillStyle = '#15803d';
    ctx.fillRect(W - 76, H * 0.73, 24, 38);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(W - 76, H * 0.69, 24, 6);

    // Dodge warning bar on canvas
    if (dodgeActive) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
      ctx.fillRect(14, 12, W - 28, 30);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`🚨 DODGE TRAINING! (${dodgeTimer.toFixed(1)}s)`, W / 2, 31);
    }

    // Floating +HRS text
    floats.forEach(f => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.alpha);
      ctx.fillStyle = f.color;
      ctx.font = '900 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    });
  }

  function loop(ts) {
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    if (active) {
      update(dt);
      render();
    }
    requestAnimationFrame(loop);
  }

  loadSave();
  renderShop();
  updateHud();
  requestAnimationFrame(loop);

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    doLean(e.clientX, e.clientY);
  });
  if (btnLean) btnLean.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btnLean.blur();
    doLean();
  });
  if (btnDodge) btnDodge.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btnDodge.blur();
    triggerDodgeSuccess();
  });
  if (shopEl) shopEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-upg-id]');
    if (btn) {
      btn.blur();
      buyUpgrade(btn.getAttribute('data-upg-id'));
    }
  });
  if (btnPrestige) btnPrestige.addEventListener('click', () => {
    btnPrestige.blur();
    if (save.hours < getNextPrestigeCost()) return;
    save.extensions = (save.extensions || 0) + 1;
    save.hours = 0;
    save.counts = {};
    persist();
    renderShop();
    updateHud();
    setTicker(`✍️ EXTENSION #${save.extensions} SIGNED! Rank: ${getVeteranTitle()} (${getPrestigeMult()}× PERMANENT MULTIPLIER)!`);
    if (window.AudioEngine) window.AudioEngine.tone(720, 0.16, 'triangle', 0.14, 1420);
    if (window.playSuiteVoice) window.playSuiteVoice('assets/nod01.mp3');
  });

  if (btnLog) btnLog.addEventListener('click', () => {
    btnLog.blur();
    const pts = Math.floor(save.totalHours);
    if (window.SuiteLeaderboard) {
      window.SuiteLeaderboard.promptAndSubmit('retiring', pts, `${getVeteranTitle()}`, 'Retiring in 6 Months');
    }
  });
  if (btnReset) btnReset.addEventListener('click', () => {
    btnReset.blur();
    if (!window.confirm('Reset your Sick Leave Hoard back to 0 hours? (You will still retire in 6 months.)')) return;
    save = { hours: 0, totalHours: 0, taps: 0, extensions: 0, counts: {} };
    persist();
    renderShop();
    updateHud();
  });

  window.ArcadePages = window.ArcadePages || {};
  window.ArcadePages.retiring = {
    setActive(flag) {
      active = !!flag;
      lastTs = performance.now();
      if (active) {
        if (window.SuiteLeaderboard) window.SuiteLeaderboard.fetchGame('retiring').then(() => updateHud());
        renderShop();
        updateHud();
        render();
      }
    }
  };
})();
