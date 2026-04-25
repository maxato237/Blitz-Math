/* ============================================================
   BLITZ MATH — GAME ENGINE
   ============================================================ */

const App = (() => {

  /* ──────────────────────────────────────────
     CONSTANTS
  ────────────────────────────────────────── */
  const BADGES = [
    { label: 'Débutant',      stars: '⭐',          threshold: 0   },
    { label: 'Intermédiaire', stars: '⭐⭐',         threshold: 50  },
    { label: 'Avancé',        stars: '⭐⭐⭐',        threshold: 100 },
    { label: 'Expert',        stars: '⭐⭐⭐⭐',       threshold: 175 },
    { label: 'Légendaire',    stars: '⭐⭐⭐⭐⭐',      threshold: 250 },
  ];

  const CATEGORIES = ['addition', 'soustraction', 'multiplication', 'division', 'mix'];

  const CAT_ICONS = {
    addition:       '<i class="fa-solid fa-plus"></i>',
    soustraction:   '<i class="fa-solid fa-minus"></i>',
    multiplication: '<i class="fa-solid fa-xmark"></i>',
    division:       '<i class="fa-solid fa-divide"></i>',
    mix:            '<i class="fa-solid fa-shuffle"></i>',
  };

  const CAT_COLORS = {
    addition:       '#38bdf8',
    soustraction:   '#a78bfa',
    multiplication: '#f472b6',
    division:       '#34d399',
    mix:            '#fbbf24',
  };

  /* difficulty bounds per XP level */
  const DIFF_BOUNDS = (level) => {
    if (level <= 5)  return { min: 1, max: 20,  multMax: 5  };
    if (level <= 10) return { min: 1, max: 50,  multMax: 10 };
    if (level <= 15) return { min: 1, max: 100, multMax: 15 };
    if (level <= 20) return { min: 1, max: 500, multMax: 25 };
    return              { min: 1, max: 1000, multMax: 50 };
  };

  const BUFFER_SIZE = 20;

  /* ──────────────────────────────────────────
     STATE
  ────────────────────────────────────────── */
  let state = {
    /* game session */
    running:      false,
    mode:         'libre',       // 'libre' | 'aventure'
    category:     'addition',
    duration:     180,
    timeLeft:     180,
    score:        0,
    goodCount:    0,
    badCount:     0,
    combo:        0,
    bestCombo:    0,
    currentQ:     null,
    answerStr:    '',
    timerID:      null,
    /* anti-repeat buffer */
    buffer:       [],
    /* persistent */
    profile: loadProfile(),
    history: loadHistory(),
  };

  /* ──────────────────────────────────────────
     PERSISTENCE
  ────────────────────────────────────────── */
  function defaultProfile() {
    return {
      xp:       { addition: 0, soustraction: 0, multiplication: 0, division: 0, mix: 0 },
      played:   0,
      bestScore: 0,
      totalAnswers: 0,
    };
  }

  function loadProfile() {
    try { return JSON.parse(localStorage.getItem('blitz_profile')) || defaultProfile(); }
    catch { return defaultProfile(); }
  }

  function saveProfile() {
    localStorage.setItem('blitz_profile', JSON.stringify(state.profile));
  }

  function loadHistory() {
    try { return JSON.parse(localStorage.getItem('blitz_history')) || []; }
    catch { return []; }
  }

  function saveHistory() {
    localStorage.setItem('blitz_history', JSON.stringify(state.history));
  }

  /* ──────────────────────────────────────────
     BADGE / XP HELPERS
  ────────────────────────────────────────── */
  function totalXP() {
    return Object.values(state.profile.xp).reduce((a, b) => a + b, 0);
  }

  function getBadge(xpTotal) {
    let badge = BADGES[0];
    for (const b of BADGES) {
      if (xpTotal >= b.threshold) badge = b;
    }
    return badge;
  }

  function catLevel(cat) {
    return Math.floor(state.profile.xp[cat] / 5) + 1;
  }

  /* ──────────────────────────────────────────
     QUESTION GENERATOR
  ────────────────────────────────────────── */
  function pickCategory(cat) {
    if (cat === 'mix') {
      const ops = ['addition', 'soustraction', 'multiplication', 'division'];
      return ops[Math.floor(Math.random() * ops.length)];
    }
    return cat;
  }

  function generateQuestion(cat, level) {
    const op   = pickCategory(cat);
    const b    = DIFF_BOUNDS(level);

    let a, x, answer, symbol, key;
    const maxTries = 50;

    for (let t = 0; t < maxTries; t++) {
      if (op === 'addition') {
        a      = rand(b.min, b.max);
        x      = rand(b.min, b.max);
        answer = a + x;
        symbol = '+';
      } else if (op === 'soustraction') {
        a      = rand(b.min, b.max);
        x      = rand(b.min, a);
        answer = a - x;
        symbol = '−';
      } else if (op === 'multiplication') {
        a      = rand(1, b.multMax);
        x      = rand(1, b.multMax);
        answer = a * x;
        symbol = '×';
      } else { // division
        x      = rand(1, b.multMax);
        answer = rand(1, b.multMax);
        a      = x * answer;
        symbol = '÷';
      }

      key = `${a}${symbol}${x}`;
      if (!state.buffer.includes(key)) break;
    }

    return { text: `${a} ${symbol} ${x}`, answer, key, op };
  }

  function rand(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function pushBuffer(key) {
    state.buffer.push(key);
    if (state.buffer.length > BUFFER_SIZE) state.buffer.shift();
  }

  /* ──────────────────────────────────────────
     SCREEN MANAGER
  ────────────────────────────────────────── */
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => {
      s.classList.remove('active');
      s.style.display = 'none';
    });
    const el = document.getElementById('screen-' + id);
    if (!el) return;
    el.style.display = 'flex';
    el.classList.add('active');

    if (id === 'menu')    renderMenu();
    if (id === 'profile') renderProfile();
    if (id === 'history') renderHistory();
  }

  /* ──────────────────────────────────────────
     MENU
  ────────────────────────────────────────── */
  function renderMenu() {
    const xp    = totalXP();
    const badge = getBadge(xp);
    q('#menu-badge-label').textContent = `${badge.label} ${badge.stars}`;
    q('#menu-xp-total').textContent    = `${xp} XP total`;
    q('#menu-stat-played').textContent = state.profile.played;
    q('#menu-stat-best').textContent   = state.profile.bestScore;
    q('#menu-stat-answers').textContent = state.profile.totalAnswers;
  }

  /* ──────────────────────────────────────────
     MODE SELECT
  ────────────────────────────────────────── */
  function selectMode(mode) {
    state.mode = mode;
    if (mode === 'aventure') {
      q('#config-cat-section').style.opacity = '0.4';
      q('#config-cat-section').style.pointerEvents = 'none';
    } else {
      q('#config-cat-section').style.opacity = '1';
      q('#config-cat-section').style.pointerEvents = 'auto';
    }
    showScreen('config');
  }

  /* ──────────────────────────────────────────
     CONFIG
  ────────────────────────────────────────── */
  function selectDuration(sec) {
    state.duration = sec;
    document.querySelectorAll('.duration-btn').forEach(b => {
      b.classList.toggle('active', +b.dataset.dur === sec);
    });
  }

  function selectCat(cat) {
    state.category = cat;
    document.querySelectorAll('.cat-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.cat === cat);
    });
  }

  /* ──────────────────────────────────────────
     GAME START
  ────────────────────────────────────────── */
  function startGame() {
    state.running   = true;
    state.timeLeft  = state.duration;
    state.score     = 0;
    state.goodCount = 0;
    state.badCount  = 0;
    state.combo     = 0;
    state.bestCombo = 0;
    state.answerStr = '';
    state.buffer    = [];
    if (state.mode === 'aventure') state.category = 'mix';

    showScreen('game');
    renderTimer();
    renderScore();
    renderCombo();
    nextQuestion();

    clearInterval(state.timerID);
    state.timerID = setInterval(tick, 1000);
  }

  function tick() {
    if (!state.running) return;
    state.timeLeft--;
    renderTimer();
    if (state.timeLeft <= 0) endGame();
  }

  /* ──────────────────────────────────────────
     QUESTION FLOW
  ────────────────────────────────────────── */
  function nextQuestion() {
    const level = state.mode === 'aventure'
      ? Math.max(...CATEGORIES.filter(c => c !== 'mix').map(c => catLevel(c)))
      : catLevel(state.category);

    const q = generateQuestion(state.category, level);
    state.currentQ  = q;
    state.answerStr = '';
    pushBuffer(q.key);

    // Update card
    const card   = document.getElementById('question-card');
    const catEl  = document.getElementById('q-cat-icon');
    const textEl = document.getElementById('question-text');

    card.classList.remove('correct', 'wrong');
    catEl.innerHTML = CAT_ICONS[q.op] || CAT_ICONS[state.category];
    catEl.style.color = CAT_COLORS[q.op] || CAT_COLORS[state.category];
    textEl.textContent = q.text;
    renderAnswerDisplay();

    card.classList.remove('card-enter');
    void card.offsetWidth;
    card.classList.add('card-enter');
  }

  /* ──────────────────────────────────────────
     INPUT
  ────────────────────────────────────────── */
  function numInput(ch) {
    if (!state.running) return;
    if (ch === '-') {
      if (state.answerStr.startsWith('-')) state.answerStr = state.answerStr.slice(1);
      else if (state.answerStr.length > 0) state.answerStr = '-' + state.answerStr;
      else state.answerStr = '-';
    } else {
      if (state.answerStr.replace('-','').length < 6) state.answerStr += ch;
    }
    renderAnswerDisplay();
  }

  function numDel() {
    if (!state.running) return;
    state.answerStr = state.answerStr.slice(0, -1);
    renderAnswerDisplay();
  }

  function renderAnswerDisplay() {
    q('#answer-text').textContent = state.answerStr || '_';
  }

  /* ──────────────────────────────────────────
     SUBMIT
  ────────────────────────────────────────── */
  function submitAnswer() {
    if (!state.running || !state.currentQ) return;
    if (state.answerStr === '' || state.answerStr === '-') return;

    const val     = parseInt(state.answerStr, 10);
    const correct = val === state.currentQ.answer;

    if (correct) {
      state.combo++;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const mult  = state.combo;
      const pts   = 10 * mult;
      state.score += pts;
      state.goodCount++;
      state.profile.totalAnswers++;

      // XP gain (aventure only)
      if (state.mode === 'aventure') {
        const op = state.currentQ.op;
        state.profile.xp[op] = (state.profile.xp[op] || 0) + 1;
        if (state.category === 'mix') state.profile.xp['mix'] = (state.profile.xp['mix'] || 0) + 1;
      }

      flashScore('+' + pts, true);
      showFeedback('✅');
      flashCard('correct');
      playSound('good');
    } else {
      state.combo = 0;
      state.badCount++;
      state.profile.totalAnswers++;
      flashScore('✗', false);
      showFeedback('❌');
      flashCard('wrong');
      playSound('bad');
    }

    renderScore();
    renderCombo();
    setTimeout(() => nextQuestion(), 400);
  }

  function skipQuestion() {
    if (!state.running) return;
    state.score = Math.max(-999, state.score - 10);
    state.combo = 0;
    renderScore();
    renderCombo();
    flashScore('-10', false);
    nextQuestion();
  }

  /* ──────────────────────────────────────────
     END GAME
  ────────────────────────────────────────── */
  function endGame() {
    clearInterval(state.timerID);
    state.running = false;

    // Update profile
    state.profile.played++;
    state.profile.bestScore = Math.max(state.profile.bestScore, state.score);
    saveProfile();

    // Save history entry
    const entry = {
      id:       Date.now(),
      date:     new Date().toISOString(),
      mode:     state.mode,
      duration: state.duration,
      score:    state.score,
      good:     state.goodCount,
      bad:      state.badCount,
      bestCombo: state.bestCombo,
    };
    state.history.unshift(entry);
    if (state.history.length > 50) state.history = state.history.slice(0, 50);
    saveHistory();

    // Show results
    q('#result-score').textContent = state.score;
    q('#result-good').textContent  = state.goodCount;
    q('#result-bad').textContent   = state.badCount;
    q('#result-combo').textContent = state.bestCombo;

    const xpSection = q('#result-xp-section');
    if (state.mode === 'aventure') {
      xpSection.classList.remove('hidden');
      q('#result-xp-text').textContent = `+${state.goodCount} XP gagnés`;
    } else {
      xpSection.classList.add('hidden');
    }

    showScreen('results');
  }

  function quitGame() {
    if (!confirm('Abandonner la partie ?')) return;
    clearInterval(state.timerID);
    state.running = false;
    showScreen('menu');
  }

  function replayGame() {
    startGame();
  }

  /* ──────────────────────────────────────────
     RENDER HELPERS
  ────────────────────────────────────────── */
  function renderTimer() {
    const m   = Math.floor(state.timeLeft / 60).toString().padStart(2, '0');
    const s   = (state.timeLeft % 60).toString().padStart(2, '0');
    const el  = q('#game-timer');
    el.textContent = `${m}:${s}`;
    el.classList.toggle('danger', state.timeLeft <= 15);
  }

  function renderScore() {
    q('#game-score').textContent = state.score;
  }

  function renderCombo() {
    const badge  = q('#combo-badge');
    const fill   = q('#combo-bar-fill');
    const countEl = q('#combo-count');

    if (state.combo >= 2) {
      badge.classList.remove('hidden');
      countEl.textContent = state.combo;
      fill.style.width = Math.min(state.combo * 10, 100) + '%';
      badge.style.animation = 'none';
      void badge.offsetWidth;
      badge.style.animation = 'combo-pulse 0.4s ease';
    } else {
      badge.classList.add('hidden');
      fill.style.width = (state.combo * 10) + '%';
    }
  }

  function flashCard(type) {
    const card = document.getElementById('question-card');
    card.classList.remove('correct', 'wrong');
    void card.offsetWidth;
    card.classList.add(type);
    setTimeout(() => card.classList.remove(type), 500);
  }

  function showFeedback(emoji) {
    const overlay = q('#feedback-overlay');
    const icon    = q('#feedback-icon');
    icon.textContent = emoji;
    overlay.classList.remove('hidden');
    overlay.style.opacity = '1';
    setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.classList.add('hidden'), 200);
    }, 350);
  }

  function flashScore(txt, positive) {
    const el = document.createElement('div');
    el.className = 'score-flash ' + (positive ? 'pos' : 'neg');
    el.textContent = txt;
    const scoreEl = q('#game-score');
    const rect = scoreEl.getBoundingClientRect();
    el.style.position = 'fixed';
    el.style.left = rect.left + 'px';
    el.style.top  = rect.top + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  /* ──────────────────────────────────────────
     AUDIO (Web Audio API)
  ────────────────────────────────────────── */
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    return audioCtx;
  }

  function playSound(type) {
    try {
      const ctx = getAudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'good') {
        osc.frequency.setValueAtTime(523, ctx.currentTime);
        osc.frequency.setValueAtTime(659, ctx.currentTime + 0.08);
        osc.frequency.setValueAtTime(784, ctx.currentTime + 0.16);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.35);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.25);
      }
    } catch {}
  }

  /* ──────────────────────────────────────────
     PROFILE
  ────────────────────────────────────────── */
  function renderProfile() {
    const xp    = totalXP();
    const badge = getBadge(xp);
    const lvl   = Math.floor(xp / 10) + 1;

    q('#profile-badge-icon').textContent  = badge.stars;
    q('#profile-badge-title').textContent = badge.label;
    q('#profile-badge-xp').textContent    = `${xp} XP total`;
    q('#profile-level-num').textContent   = `Nv.${lvl}`;
    q('#profile-played').textContent      = state.profile.played;
    q('#profile-best').textContent        = state.profile.bestScore;
    q('#profile-total-ans').textContent   = state.profile.totalAnswers;

    const list = q('#cat-xp-list');
    list.innerHTML = '';
    const catLabels = {
      addition:       '➕ Addition',
      soustraction:   '➖ Soustraction',
      multiplication: '✖️ Multiplication',
      division:       '➗ Division',
      mix:            '🔀 Mix',
    };
    for (const cat of CATEGORIES) {
      const xpVal  = state.profile.xp[cat];
      const lv     = catLevel(cat);
      const nextLv = lv * 5;
      const pct    = Math.min((xpVal % 5) / 5 * 100, 100);
      const color  = CAT_COLORS[cat];
      const div    = document.createElement('div');
      div.className = 'cat-xp-row';
      div.innerHTML = `
        <div class="cat-xp-header">
          <span class="cat-xp-name" style="color:${color}">${catLabels[cat]}</span>
          <span class="cat-xp-info">Nv.${lv} · ${xpVal} XP</span>
        </div>
        <div class="cat-xp-track">
          <div class="cat-xp-fill" style="width:${pct}%;background:${color}"></div>
        </div>
      `;
      list.appendChild(div);
    }
  }

  /* ──────────────────────────────────────────
     HISTORY
  ────────────────────────────────────────── */
  function renderHistory() {
    const list = q('#history-list');
    list.innerHTML = '';
    if (!state.history.length) {
      list.innerHTML = '<div class="empty-state"><i class="fa-solid fa-ghost"></i><br/>Aucune partie jouée</div>';
      return;
    }
    for (const entry of state.history) {
      const d    = new Date(entry.date);
      const date = d.toLocaleDateString('fr-FR', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
      const modeLabel = entry.mode === 'aventure' ? '🚀 Aventure' : '🏋️ Libre';
      const dur  = entry.duration === 60 ? '1 min' : entry.duration === 180 ? '3 min' : '5 min';
      const div  = document.createElement('div');
      div.className = 'history-item';
      div.innerHTML = `
        <div class="history-score">${entry.score}</div>
        <div class="history-meta">
          <div class="history-mode">${modeLabel} · ${dur}</div>
          <div class="history-date">${date}</div>
          <div class="history-stats">
            <span class="good">✓ ${entry.good}</span>
            &nbsp;
            <span class="bad">✗ ${entry.bad}</span>
            &nbsp;🔥 ×${entry.bestCombo}
          </div>
        </div>
        <button class="btn-danger-sm" onclick="App.deleteHistoryEntry(${entry.id})">
          <i class="fa-solid fa-trash"></i>
        </button>
      `;
      list.appendChild(div);
    }
  }

  function deleteHistoryEntry(id) {
    state.history = state.history.filter(e => e.id !== id);
    saveHistory();
    renderHistory();
  }

  function clearHistory() {
    if (!confirm('Effacer tout l\'historique ?')) return;
    state.history = [];
    saveHistory();
    renderHistory();
  }

  /* ──────────────────────────────────────────
     SVG BACKGROUND
  ────────────────────────────────────────── */
  function buildSVGBackground() {
    const container = document.getElementById('svgBg');
    const W = window.innerWidth, H = window.innerHeight;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.position = 'absolute';
    svg.style.inset = '0';

    // Hexagon grid
    const hexSize = 38;
    const hexW    = hexSize * 2;
    const hexH    = Math.sqrt(3) * hexSize;

    for (let row = -1; row < H / hexH + 1; row++) {
      for (let col = -1; col < W / hexW + 1; col++) {
        const x = col * hexW * 0.75 + (row % 2 ? hexW * 0.375 : 0);
        const y = row * hexH * 0.5;
        const pts = hexPoints(x, y, hexSize * 0.9);
        const hex = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        hex.setAttribute('points', pts);
        hex.setAttribute('fill', 'none');
        hex.setAttribute('stroke', 'rgba(56,189,248,0.06)');
        hex.setAttribute('stroke-width', '0.8');
        svg.appendChild(hex);
      }
    }

    // Floating math symbols
    const symbols = ['+','−','×','÷','=','²','√','∑','∞','π'];
    for (let i = 0; i < 18; i++) {
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      const sym  = symbols[i % symbols.length];
      text.textContent = sym;
      text.setAttribute('x', rand(5, 95) + '%');
      text.setAttribute('y', rand(5, 95) + '%');
      text.setAttribute('font-size', rand(14, 36));
      text.setAttribute('fill', 'rgba(56,189,248,0.07)');
      text.setAttribute('font-family', 'Orbitron, sans-serif');
      text.setAttribute('font-weight', '700');
      svg.appendChild(text);
    }

    // Glow circles
    for (let i = 0; i < 4; i++) {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', rand(10, 90) + '%');
      circle.setAttribute('cy', rand(10, 90) + '%');
      const r = rand(40, 150);
      circle.setAttribute('r', r);
      circle.setAttribute('fill', i % 2 === 0 ? 'rgba(56,189,248,0.03)' : 'rgba(244,114,182,0.03)');
      circle.setAttribute('stroke', i % 2 === 0 ? 'rgba(56,189,248,0.05)' : 'rgba(244,114,182,0.05)');
      circle.setAttribute('stroke-width', '1');
      svg.appendChild(circle);
    }

    // Lines
    for (let i = 0; i < 5; i++) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', rand(0, 30) + '%');
      line.setAttribute('y1', rand(0, 100) + '%');
      line.setAttribute('x2', rand(70, 100) + '%');
      line.setAttribute('y2', rand(0, 100) + '%');
      line.setAttribute('stroke', 'rgba(56,189,248,0.04)');
      line.setAttribute('stroke-width', '0.5');
      svg.appendChild(line);
    }

    container.appendChild(svg);
  }

  function hexPoints(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
    }
    return pts.join(' ');
  }

  /* ──────────────────────────────────────────
     FLOATING PARTICLES
  ────────────────────────────────────────── */
  function spawnParticles() {
    const colors = ['#38bdf8', '#f472b6', '#fbbf24', '#34d399'];
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left   = rand(0, 100) + '%';
      p.style.bottom = '-20px';
      p.style.width  = rand(3, 8) + 'px';
      p.style.height = p.style.width;
      p.style.background = colors[i % colors.length];
      p.style.animationDuration  = rand(12, 28) + 's';
      p.style.animationDelay     = rand(0, 15)  + 's';
      document.querySelector('.svg-bg').appendChild(p);
    }
  }

  /* ──────────────────────────────────────────
     KEYBOARD SUPPORT
  ────────────────────────────────────────── */
  function handleKeyDown(e) {
    if (!state.running) return;
    const activeScreen = document.getElementById('screen-game');
    if (!activeScreen || !activeScreen.classList.contains('active')) return;

    if (e.key >= '0' && e.key <= '9') { numInput(e.key); return; }
    if (e.key === '-') { numInput('-'); return; }
    if (e.key === 'Backspace') { numDel(); return; }
    if (e.key === 'Enter') { submitAnswer(); return; }
    if (e.key === ' ') { e.preventDefault(); skipQuestion(); return; }
  }

  /* ──────────────────────────────────────────
     UTIL
  ────────────────────────────────────────── */
  function q(sel) { return document.querySelector(sel); }
  function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

  /* ──────────────────────────────────────────
     INIT
  ────────────────────────────────────────── */
  function init() {
    buildSVGBackground();
    spawnParticles();
    document.addEventListener('keydown', handleKeyDown);
    showScreen('menu');
  }

  document.addEventListener('DOMContentLoaded', init);

  /* ──────────────────────────────────────────
     PUBLIC API
  ────────────────────────────────────────── */
  return {
    showScreen,
    selectMode,
    selectDuration,
    selectCat,
    startGame,
    replayGame,
    quitGame,
    numInput,
    numDel,
    submitAnswer,
    skipQuestion,
    deleteHistoryEntry,
    clearHistory,
  };

})();
