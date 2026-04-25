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
    startMusic();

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
    stopMusic();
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
    stopMusic();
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

  /* ══════════════════════════════════════════
     AUDIO ENGINE — Musique procédurale + SFX
  ══════════════════════════════════════════ */
  let audioCtx   = null;
  let masterGain = null;
  let musicGain  = null;
  let sfxGain    = null;
  let musicLoop  = null;
  let isMuted    = false;

  function getAudioCtx() {
    if (!audioCtx) {
      audioCtx   = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(audioCtx.destination);

      musicGain = audioCtx.createGain();
      musicGain.gain.value = 0.22;
      musicGain.connect(masterGain);

      sfxGain = audioCtx.createGain();
      sfxGain.gain.value = 1;
      sfxGain.connect(masterGain);

      // Reverb léger
      const convolver = audioCtx.createConvolver();
      const len = audioCtx.sampleRate * 0.8;
      const impulse = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = impulse.getChannelData(c);
        for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
      }
      convolver.buffer = impulse;
      const reverbGain = audioCtx.createGain();
      reverbGain.gain.value = 0.18;
      musicGain.connect(convolver);
      convolver.connect(reverbGain);
      reverbGain.connect(masterGain);
    }
    return audioCtx;
  }

  /* ── Synthé helper ── */
  function makeOsc(ctx, type, freq, startT, stopT, gainVal, dest, rampEnd) {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startT);
    gain.gain.setValueAtTime(gainVal, startT);
    if (rampEnd != null) gain.gain.exponentialRampToValueAtTime(0.0001, stopT);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startT);
    osc.stop(stopT + 0.01);
  }

  /* ── Gamme pentatonique mineure : A2 ── */
  const SCALE = [
    110.00, 130.81, 146.83, 164.81, 196.00, // A2 C3 D3 E3 G3
    220.00, 261.63, 293.66, 329.63, 392.00, // A3 C4 D4 E4 G4
    440.00, 523.25, 587.33, 659.25, 784.00, // A4 C5 D5 E5 G5
  ];
  const BASS_NOTES = [110.00, 130.81, 146.83, 164.81, 196.00]; // octave basse

  function scheduleMusic(startTime) {
    const ctx   = audioCtx;
    const dest  = musicGain;
    const BPM   = 128;
    const STEP  = 60 / BPM;         // durée d'une noire
    const BAR   = STEP * 4;         // mesure 4/4
    const BARS  = 8;                // boucle 8 mesures
    const total = BAR * BARS;
    let t = startTime;

    // ── Kick (kick synthé sur temps 1 et 3) ──
    for (let bar = 0; bar < BARS; bar++) {
      for (const beat of [0, 2]) {
        const bt = t + bar * BAR + beat * STEP;
        // sub kick
        const kick = ctx.createOscillator();
        const kg   = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(160, bt);
        kick.frequency.exponentialRampToValueAtTime(40, bt + 0.18);
        kg.gain.setValueAtTime(0.55, bt);
        kg.gain.exponentialRampToValueAtTime(0.0001, bt + 0.22);
        kick.connect(kg); kg.connect(dest);
        kick.start(bt); kick.stop(bt + 0.23);
      }
    }

    // ── Hi-hat sur chaque croche ──
    for (let step = 0; step < BARS * 8; step++) {
      const ht = t + step * STEP * 0.5;
      const buf  = ctx.createBuffer(1, 2048, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < 2048; i++) data[i] = Math.random() * 2 - 1;
      const src  = ctx.createBufferSource();
      const hg   = ctx.createGain();
      const hf   = ctx.createBiquadFilter();
      hf.type = 'highpass'; hf.frequency.value = 7000;
      src.buffer = buf;
      const vel = step % 2 === 0 ? 0.06 : 0.025;
      hg.gain.setValueAtTime(vel, ht);
      hg.gain.exponentialRampToValueAtTime(0.0001, ht + 0.04);
      src.connect(hf); hf.connect(hg); hg.connect(dest);
      src.start(ht); src.stop(ht + 0.05);
    }

    // ── Basse (motif répété sur 2 mesures) ──
    const bassPattern = [0, 0, 2, 0, 1, 1, 3, 0]; // index dans BASS_NOTES
    for (let bar = 0; bar < BARS; bar++) {
      for (let i = 0; i < 8; i++) {
        const bt  = t + bar * BAR + i * STEP * 0.5;
        const freq = BASS_NOTES[bassPattern[(bar * 8 + i) % bassPattern.length]];
        makeOsc(ctx, 'sawtooth', freq, bt, bt + STEP * 0.45, 0.2, dest, true);
        // renforcement sub
        makeOsc(ctx, 'sine', freq * 0.5, bt, bt + STEP * 0.45, 0.12, dest, true);
      }
    }

    // ── Arpège (voix lead : triangle doux) ──
    const arpPat = [7, 9, 11, 9, 7, 5, 4, 5]; // index dans SCALE
    for (let bar = 0; bar < BARS; bar++) {
      for (let i = 0; i < 16; i++) {
        const bt   = t + bar * BAR + i * STEP * 0.25;
        const ni   = (bar * 16 + i) % arpPat.length;
        const freq = SCALE[arpPat[ni]];
        makeOsc(ctx, 'triangle', freq, bt, bt + STEP * 0.22, 0.09, dest, true);
      }
    }

    // ── Pad (accord tenu, filtre lent) ──
    const chordFreqs = [110, 146.83, 196, 261.63]; // Am sus2
    for (const f of chordFreqs) {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(300, t);
      filt.frequency.linearRampToValueAtTime(1200, t + total * 0.5);
      filt.frequency.linearRampToValueAtTime(300, t + total);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.04, t + 0.3);
      gain.gain.setValueAtTime(0.04, t + total - 0.3);
      gain.gain.linearRampToValueAtTime(0, t + total);
      osc.connect(filt); filt.connect(gain); gain.connect(dest);
      osc.start(t); osc.stop(t + total + 0.1);
    }

    return total;
  }

  function startMusic() {
    try {
      const ctx = getAudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      stopMusic();

      let nextStart = ctx.currentTime + 0.05;
      function loop() {
        const dur = scheduleMusic(nextStart);
        nextStart += dur;
        musicLoop = setTimeout(loop, (dur - 0.3) * 1000);
      }
      loop();
    } catch (e) { console.warn('Music error:', e); }
  }

  function stopMusic() {
    clearTimeout(musicLoop);
    musicLoop = null;
    // Fade out
    if (musicGain) {
      const ctx = audioCtx;
      musicGain.gain.setValueAtTime(musicGain.gain.value, ctx.currentTime);
      musicGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      setTimeout(() => { if (musicGain) musicGain.gain.value = 0.22; }, 500);
    }
  }

  function toggleMute() {
    isMuted = !isMuted;
    if (masterGain) masterGain.gain.value = isMuted ? 0 : 1;
    const btn = document.getElementById('mute-btn');
    if (btn) btn.innerHTML = isMuted
      ? '<i class="fa-solid fa-volume-xmark"></i>'
      : '<i class="fa-solid fa-volume-high"></i>';
  }

  /* ── SFX ── */
  function playSound(type) {
    try {
      const ctx = getAudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const dest = sfxGain;

      if (type === 'good') {
        // Accord montant joyeux
        [[523, 0], [659, 0.07], [784, 0.14]].forEach(([freq, delay]) => {
          makeOsc(ctx, 'triangle', freq, ctx.currentTime + delay, ctx.currentTime + delay + 0.25, 0.18, dest, true);
        });
      } else {
        // Bzzzt descendant
        makeOsc(ctx, 'sawtooth', 220, ctx.currentTime, ctx.currentTime + 0.18, 0.15, dest, true);
        makeOsc(ctx, 'square',   110, ctx.currentTime + 0.05, ctx.currentTime + 0.22, 0.08, dest, true);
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
    toggleMute,
  };

})();
