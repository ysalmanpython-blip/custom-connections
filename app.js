/* Custom Connections — editor + game. No build step, no dependencies. */
(() => {
  'use strict';

  const DIFF_NAMES = ['Straightforward', 'Medium', 'Hard', 'Tricky'];
  const EMOJI = ['🟨', '🟩', '🟦', '🟪'];
  const EXAMPLE = {
    t: '',
    g: [
      { n: 'From the top', d: 0, w: ['Again', 'Anew', 'Once more', 'Over'] },
      { n: 'Starting with pieces of land', d: 3, w: ['Lotion', 'Parcells', 'Plotz', 'Tractor'] },
      { n: 'Things seen in a yard', d: 1, w: ['Birdbath', 'Hammock', 'Hose', 'Shed'] },
      { n: 'Ballooning equipment', d: 2, w: ['Balloon', 'Basket', 'Burner', 'Sandbags'] },
    ],
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* ---------------- puzzle <-> url ---------------- */
  const b64 = {
    enc(str) {
      const bytes = new TextEncoder().encode(str);
      let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    dec(s) {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    },
  };
  const encodePuzzle = p => b64.enc(JSON.stringify(p));
  function decodePuzzle(s) {
    try {
      const p = JSON.parse(b64.dec(s));
      if (!p || !Array.isArray(p.g) || p.g.length !== 4) return null;
      for (const g of p.g) {
        if (typeof g.n !== 'string' || !Array.isArray(g.w) || g.w.length !== 4) return null;
        if (![0, 1, 2, 3].includes(g.d)) return null;
        if (g.w.some(w => typeof w !== 'string' || !w.trim())) return null;
      }
      return { t: typeof p.t === 'string' ? p.t : '', g: p.g };
    } catch { return null; }
  }
  const puzzleUrl = p => location.origin + location.pathname + '#p=' + encodePuzzle(p);

  /* ---------------- storage ---------------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  /* ---------------- toasts ---------------- */
  function toast(msg, ms = 2000) {
    const wrap = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
  }

  /* ---------------- modals ---------------- */
  function openModal(id) { $(id).hidden = false; }
  function closeModal(el) { el.hidden = true; }
  $$('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', e => { if (e.target === bd || e.target.closest('[data-close]')) closeModal(bd); });
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    $$('.modal-backdrop:not([hidden])').forEach(closeModal);
    if (!$('#results').hidden) $('#results').hidden = true;
  });

  /* =====================================================================
     EDITOR
     ===================================================================== */
  const editor = {
    el: $('#editor'),
    groups: [], // {card, diff, cat, words[]}
    init() {
      const wrap = $('#groups'); wrap.innerHTML = '';
      this.groups = [];
      for (let i = 0; i < 4; i++) {
        const card = document.createElement('section');
        card.className = 'group-card';
        card.innerHTML = `
          <div class="group-head">
            <span class="group-num">Category ${i + 1}</span>
            <div class="diff">
              <span>Difficulty:</span>
              <span class="diff-swatches">
                ${[0, 1, 2, 3].map(d => `<button type="button" class="diff-swatch s${d}" data-d="${d}" aria-label="${DIFF_NAMES[d]}"></button>`).join('')}
              </span>
              <span class="diff-name"></span>
            </div>
          </div>
          <input type="text" class="cat" maxlength="60" placeholder="Category name" autocomplete="off" aria-label="Category ${i + 1} name">
          <div class="words">
            ${[0, 1, 2, 3].map(k => `<input type="text" class="word" maxlength="30" placeholder="Word ${k + 1}" autocomplete="off" aria-label="Category ${i + 1} word ${k + 1}">`).join('')}
          </div>`;
        wrap.appendChild(card);
        const g = { card, diff: i, cat: $('.cat', card), words: $$('.word', card) };
        this.groups.push(g);
        $$('.diff-swatch', card).forEach(b => b.addEventListener('click', () => this.setDiff(i, +b.dataset.d)));
      }
      this.groups.forEach((g, i) => this.paint(i));

      $('#btn-play').addEventListener('click', () => this.play());
      $('#btn-copy').addEventListener('click', () => this.copyLink());
      $('#btn-example').addEventListener('click', () => this.fill(EXAMPLE));
      $('#btn-clear').addEventListener('click', () => this.fill({ t: '', g: [0, 1, 2, 3].map(d => ({ n: '', d, w: ['', '', '', ''] })) }));
      this.el.addEventListener('input', () => { $('#editor-error').hidden = true; $$('.invalid', this.el).forEach(x => x.classList.remove('invalid')); });
    },
    paint(i) {
      const g = this.groups[i];
      g.card.className = 'group-card d' + g.diff;
      $$('.diff-swatch', g.card).forEach(b => b.classList.toggle('on', +b.dataset.d === g.diff));
      $('.diff-name', g.card).textContent = DIFF_NAMES[g.diff];
    },
    setDiff(i, d) {
      const other = this.groups.findIndex((g, j) => j !== i && g.diff === d);
      if (other >= 0) { this.groups[other].diff = this.groups[i].diff; this.paint(other); }
      this.groups[i].diff = d; this.paint(i);
    },
    fill(p) {
      $('#puzzle-title').value = p.t || '';
      p.g.forEach((pg, i) => {
        const g = this.groups[i];
        g.diff = pg.d; g.cat.value = pg.n;
        g.words.forEach((w, k) => w.value = pg.w[k] || '');
        this.paint(i);
      });
      $('#editor-error').hidden = true;
      $('#share-row').hidden = true;
    },
    read() {
      const err = msg => { $('#editor-error').textContent = msg; $('#editor-error').hidden = false; return null; };
      const seen = new Map();
      const g = [];
      for (const grp of this.groups) {
        const n = grp.cat.value.trim();
        if (!n) { grp.cat.classList.add('invalid'); return err('Every category needs a name.'); }
        const w = [];
        for (const inp of grp.words) {
          const v = inp.value.trim();
          if (!v) { inp.classList.add('invalid'); return err('Every category needs four words.'); }
          const key = v.toUpperCase();
          if (seen.has(key)) { inp.classList.add('invalid'); seen.get(key).classList.add('invalid'); return err(`"${v}" appears more than once. Every word must be unique.`); }
          seen.set(key, inp); w.push(v);
        }
        g.push({ n, d: grp.diff, w });
      }
      return { t: $('#puzzle-title').value.trim(), g };
    },
    play() {
      const p = this.read(); if (!p) return;
      location.hash = 'p=' + encodePuzzle(p);
    },
    async copyLink() {
      const p = this.read(); if (!p) return;
      const url = puzzleUrl(p);
      $('#share-url').value = url; $('#share-row').hidden = false;
      try { await navigator.clipboard.writeText(url); $('#btn-copy').textContent = 'Copied!'; }
      catch { $('#share-url').select(); $('#btn-copy').textContent = 'Select & copy'; }
      setTimeout(() => $('#btn-copy').textContent = 'Copy Link', 1800);
    },
  };

  /* =====================================================================
     GAME
     ===================================================================== */
  const game = {
    el: $('#game'),
    board: $('#board'),
    puzzle: null, key: null, S: null, busy: false,
    tileEls: new Map(),

    start(puzzle, hash) {
      this.puzzle = puzzle;
      this.key = 'cc:game:' + hash;
      this.busy = false;
      this.tileEls.clear();
      this.board.innerHTML = '';
      const saved = store.get(this.key, null);
      this.S = saved && saved.v === 1 ? saved : this.fresh();
      $('#game-title').hidden = !puzzle.t;
      $('#game-title-text').textContent = puzzle.t || '';
      this.render();
      this.fitAll();
      if (this.S.status !== 'playing') this.showEnd(false);
    },
    fresh() {
      const tiles = [];
      this.puzzle.g.forEach((g, gi) => g.w.forEach(w => tiles.push({ w, g: gi })));
      return { v: 1, tiles: shuffle(tiles), solved: [], selected: [], mistakes: 0, guesses: [], keys: [], hints: [], status: 'playing', recorded: false };
    },
    save() { store.set(this.key, this.S); },
    replay() {
      if (this.busy) return;
      const played = (this.S && this.S.plays) || 1;
      this.S = this.fresh();
      this.S.plays = played + 1;
      this.S.replay = true;            // replays don't count toward stats
      this.save();
      this.tileEls.clear();
      this.board.innerHTML = '';
      $('#results').hidden = true;
      $('#end-controls').hidden = true;
      $('#controls').hidden = false;
      this.render();
      this.fitAll();
      window.scrollTo(0, 0);
    },

    /* ----- rendering ----- */
    tileEl(t) {
      let el = this.tileEls.get(t.w);
      if (!el) {
        el = document.createElement('button');
        el.className = 'tile'; el.type = 'button';
        el.textContent = t.w;
        el.addEventListener('click', () => this.toggle(t.w, el));
        this.tileEls.set(t.w, el);
      }
      el.classList.toggle('selected', this.S.selected.includes(t.w));
      return el;
    },
    solvedEl(gi) {
      const g = this.puzzle.g[gi];
      const el = document.createElement('div');
      el.className = 'solved d' + g.d;
      el.innerHTML = `<b></b><span></span>`;
      $('b', el).textContent = g.n;
      $('span', el).textContent = g.w.join(', ');
      return el;
    },
    render() {
      const frag = document.createDocumentFragment();
      this.S.solved.forEach(gi => frag.appendChild(this.solvedEl(gi)));
      this.S.tiles.forEach(t => frag.appendChild(this.tileEl(t)));
      this.board.replaceChildren(frag);
      $$('.dots i').forEach((d, i) => d.classList.toggle('gone', i >= 4 - this.S.mistakes));
      this.updateButtons();
    },
    updateButtons() {
      const n = this.S.selected.length;
      $('#btn-deselect').disabled = n === 0 || this.busy;
      $('#btn-submit').disabled = n !== 4 || this.busy;
      $('#btn-submit').classList.toggle('ready', n === 4 && !this.busy);
      $('#btn-shuffle').disabled = this.busy;
    },
    fitAll() { this.tileEls.forEach(el => this.fit(el)); },
    fit(el) {
      const base = window.innerWidth <= 700 ? 16 : 20;
      let size = base; el.style.fontSize = '';
      el.style.fontSize = size + 'px';
      let guard = 12;
      while (guard-- && size > 10 && (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)) {
        size -= 1; el.style.fontSize = size + 'px';
      }
    },

    /* ----- interaction ----- */
    toggle(w, el) {
      if (this.busy || this.S.status !== 'playing') return;
      const i = this.S.selected.indexOf(w);
      if (i >= 0) this.S.selected.splice(i, 1);
      else if (this.S.selected.length < 4) this.S.selected.push(w);
      else return;
      el.classList.toggle('selected', i < 0);
      el.classList.remove('pressed'); void el.offsetWidth; el.classList.add('pressed');
      this.updateButtons(); this.save();
    },
    deselect() {
      if (this.busy) return;
      this.S.selected = [];
      this.tileEls.forEach(el => el.classList.remove('selected'));
      this.updateButtons(); this.save();
    },
    shuffleTiles() {
      if (this.busy) return;
      shuffle(this.S.tiles); this.render(); this.save();
    },

    async submit() {
      if (this.busy || this.S.selected.length !== 4 || this.S.status !== 'playing') return;
      this.busy = true; this.updateButtons();
      const sel = this.S.tiles.filter(t => this.S.selected.includes(t.w));
      const els = sel.map(t => this.tileEls.get(t.w));
      const key = sel.map(t => t.w.toUpperCase()).sort().join('|');

      if (this.S.keys.includes(key)) {
        toast('Already guessed!');
        this.busy = false; this.updateButtons(); return;
      }
      // bounce, staggered
      els.forEach((el, i) => setTimeout(() => { el.classList.remove('bounce'); void el.offsetWidth; el.classList.add('bounce'); }, i * 100));
      await sleep(100 * 3 + 350);

      const counts = {};
      sel.forEach(t => counts[t.g] = (counts[t.g] || 0) + 1);
      const best = Math.max(...Object.values(counts));
      this.S.guesses.push(sel.map(t => t.g));
      this.S.keys.push(key);

      if (best === 4) {
        await this.solve(sel[0].g);
        this.save();
        if (this.S.solved.length === 4) return this.finish('won');
      } else {
        if (best === 3) toast('One away...');
        this.S.mistakes++;
        $$('.dots i')[4 - this.S.mistakes].classList.add('gone');
        els.forEach(el => { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); });
        await sleep(350);
        this.save();
        if (this.S.mistakes >= 4) return this.lose();
      }
      this.busy = false; this.updateButtons();
    },

    /* move a group's tiles to the top unsolved row (FLIP), then replace with a bar */
    async solve(gi, auto = false) {
      const first = this.S.tiles.map(t => [t.w, this.tileEls.get(t.w).getBoundingClientRect()]);
      // Pairwise swaps, like NYT: each group tile outside the top row trades places
      // with a non-group tile sitting in the top row. Everything else stays put.
      const tiles = this.S.tiles.slice();
      const isMine = t => t.g === gi;
      const outside = tiles.map((t, i) => i).filter(i => i >= 4 && isMine(tiles[i]));
      for (let i = 0; i < 4 && i < tiles.length; i++) {
        if (!isMine(tiles[i])) { const j = outside.shift(); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
      }
      this.S.tiles = tiles;
      const mine = tiles.slice(0, 4);
      const rest = tiles.slice(4);
      // move DOM nodes without resetting classes
      this.S.tiles.forEach(t => this.board.appendChild(this.tileEls.get(t.w)));
      const movers = [];
      first.forEach(([w, r0]) => {
        const el = this.tileEls.get(w);
        const r1 = el.getBoundingClientRect();
        const dx = r0.left - r1.left, dy = r0.top - r1.top;
        if (dx || dy) movers.push({ el, dx, dy });
      });
      if (movers.length) {
        // Web Animations API: unaffected by leftover CSS keyframe classes (bounce/press)
        const anims = movers.map(({ el, dx, dy }) => {
          el.classList.remove('bounce', 'pressed');
          el.style.zIndex = '2';
          el.classList.add('flying');
          return el.animate(
            [
              { transform: `translate(${dx}px, ${dy}px) scale(1)` },
              { transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) scale(1.08)`, offset: 0.5 },
              { transform: 'none' },
            ],
            { duration: 950, easing: 'cubic-bezier(.45, 0, .2, 1)' }
          );
        });
        // fall back to a timer in case the tab is backgrounded and animations stop advancing
        await Promise.race([Promise.all(anims.map(a => a.finished.catch(() => {}))), sleep(1100)]);
        anims.forEach(a => { try { a.finish(); } catch {} });
        movers.forEach(({ el }) => { el.style.zIndex = ''; el.classList.remove('flying'); });
      }
      // short pause with the four tiles lined up in the top row
      await sleep(215);
      // swap the tiles for a bar that starts looking like the tiles, then morphs to the group color
      mine.forEach(t => { this.tileEls.get(t.w).remove(); this.tileEls.delete(t.w); });
      this.S.tiles = rest;
      this.S.solved.push(gi);
      this.S.selected = this.S.selected.filter(w => !mine.some(t => t.w === w));
      const bar = this.solvedEl(gi); bar.classList.add(auto ? 'reveal-light' : 'reveal');
      const firstTile = this.board.querySelector('.tile');
      this.board.insertBefore(bar, firstTile);
      this.tileEls.forEach(el => el.classList.remove('selected'));
      this.S.selected = [];
      this.updateButtons();
      void bar.offsetWidth;
      bar.classList.remove('reveal', 'reveal-light');
      await sleep(350);
    },

    async lose() {
      toast('Next time!');
      await sleep(600);
      // the wrong guess goes back to the normal tile color before the answers are revealed
      this.S.selected = [];
      this.tileEls.forEach(el => el.classList.remove('selected'));
      this.save();
      await sleep(700);
      const remaining = [0, 1, 2, 3].filter(gi => !this.S.solved.includes(gi))
        .sort((a, b) => this.puzzle.g[a].d - this.puzzle.g[b].d);
      for (const gi of remaining) { await this.solve(gi, true); this.save(); await sleep(300); }
      this.finish('lost');
    },

    async finish(status) {
      this.S.status = status;
      this.save();
      this.recordStats();
      this.showEnd(true);
      await sleep(1200);
      this.openResults();
    },
    showEnd(animate) {
      $('#controls').hidden = true;
      $('#end-controls').hidden = false;
      this.busy = false;
    },

    /* ----- stats ----- */
    recordStats() {
      if (this.S.recorded || this.S.replay) return;
      this.S.recorded = true; this.save();
      const st = store.get('cc:stats', { completed: 0, wins: 0, perfect: 0, dist: [0, 0, 0, 0, 0] });
      st.completed++;
      if (this.S.status === 'won') { st.wins++; if (this.S.mistakes === 0) st.perfect++; st.dist[this.S.mistakes]++; }
      else st.dist[4]++;
      store.set('cc:stats', st);
    },
    openStats() {
      const st = store.get('cc:stats', { completed: 0, wins: 0, perfect: 0, dist: [0, 0, 0, 0, 0] });
      $('#st-completed').textContent = st.completed;
      $('#st-win').textContent = st.completed ? Math.round(100 * st.wins / st.completed) : 0;
      $('#st-perfect').textContent = st.perfect;
      const max = Math.max(1, ...st.dist);
      const labels = ['0', '1', '2', '3', 'X'];
      $('#dist').innerHTML = st.dist.map((n, i) =>
        `<div class="dist-row"><span>${labels[i]}</span><div class="dist-bar${this.S && this.S.status !== 'playing' && (this.S.status === 'won' ? this.S.mistakes : 4) === i ? ' top' : ''}" style="width:${Math.max(7, 100 * n / max)}%">${n}</div></div>`).join('');
      openModal('#modal-stats');
    },

    /* ----- hints ----- */
    openHint() {
      this.paintHints();
      openModal('#modal-hint');
    },
    paintHints() {
      const list = $('#hint-list');
      list.innerHTML = '';
      this.S.hints.forEach(gi => {
        const g = this.puzzle.g[gi];
        const d = document.createElement('div');
        d.className = 'hint-item d' + g.d; d.textContent = g.n;
        list.appendChild(d);
      });
      const next = this.nextHint();
      $('#btn-reveal-hint').hidden = next === null || this.S.status !== 'playing';
    },
    nextHint() {
      const c = [0, 1, 2, 3].filter(gi => !this.S.solved.includes(gi) && !this.S.hints.includes(gi))
        .sort((a, b) => this.puzzle.g[a].d - this.puzzle.g[b].d);
      return c.length ? c[0] : null;
    },
    revealHint() {
      const gi = this.nextHint(); if (gi === null) return;
      this.S.hints.push(gi); this.save(); this.paintHints();
    },

    /* ----- results ----- */
    heading() {
      if (this.S.status === 'lost') return 'Next Time!';
      return ['Perfect!', 'Great!', 'Solid!', 'Phew!'][this.S.mistakes] || 'Phew!';
    },
    openResults() {
      const won = this.S.status === 'won';
      $('#results-badge').hidden = !won;
      $('#results-heading').textContent = this.heading();
      const title = this.puzzle.t || 'Custom Puzzle';
      const hints = this.S.hints.length ? ` · ${this.S.hints.length} hint${this.S.hints.length > 1 ? 's' : ''} used` : '';
      $('#results-sub').textContent = won
        ? `You solved ${title} with ${this.S.mistakes} mistake${this.S.mistakes === 1 ? '' : 's'}${hints}.`
        : `${title} got the better of you this time${hints}.`;
      const grid = $('#emoji-grid'); grid.innerHTML = '';
      this.S.guesses.forEach(row => {
        const r = document.createElement('div'); r.className = 'row';
        row.forEach(gi => { const c = document.createElement('i'); c.className = 'cell d' + this.puzzle.g[gi].d; r.appendChild(c); });
        grid.appendChild(r);
      });
      $('#results').hidden = false;
    },
    shareText() {
      const title = this.puzzle.t || 'Custom Puzzle';
      const rows = this.S.guesses.map(row => row.map(gi => EMOJI[this.puzzle.g[gi].d]).join('')).join('\n');
      return `Connections\n${title}\n${rows}\n${location.href}`;
    },
    async share() {
      const text = this.shareText();
      if (navigator.share && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) {
        try { await navigator.share({ text }); return; } catch {}
      }
      try { await navigator.clipboard.writeText(text); } catch {
        const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      const b = $('#btn-share'); b.textContent = 'Copied results to clipboard'; setTimeout(() => b.textContent = 'Share Your Results', 2000);
    },
  };

  // game buttons
  $('#btn-shuffle').addEventListener('click', () => game.shuffleTiles());
  $('#btn-deselect').addEventListener('click', () => game.deselect());
  $('#btn-submit').addEventListener('click', () => game.submit());
  $('#btn-results').addEventListener('click', () => game.openResults());
  $('#btn-replay').addEventListener('click', () => game.replay());
  $('#results-replay').addEventListener('click', e => { e.preventDefault(); game.replay(); });
  $('#results-close').addEventListener('click', () => $('#results').hidden = true);
  $('#btn-share').addEventListener('click', () => game.share());
  $('#btn-help').addEventListener('click', () => openModal('#modal-help'));
  $('#btn-stats').addEventListener('click', () => game.openStats());
  $('#btn-hint').addEventListener('click', () => game.openHint());
  $('#btn-reveal-hint').addEventListener('click', () => game.revealHint());
  $('#results-create').addEventListener('click', e => { e.preventDefault(); $('#results').hidden = true; location.hash = 'new'; });
  $('#nav-create').addEventListener('click', e => { e.preventDefault(); location.hash = 'new'; });
  window.addEventListener('resize', () => { if (!game.el.hidden) game.fitAll(); });

  /* ---------------- routing ---------------- */
  let editorReady = false;
  function route() {
    const h = location.hash.replace(/^#/, '');
    const editorEl = $('#editor'), gameEl = $('#game');
    $('#results').hidden = true;
    $$('.modal-backdrop').forEach(closeModal);
    if (h.startsWith('p=')) {
      const p = decodePuzzle(h.slice(2));
      if (p) {
        editorEl.hidden = true; gameEl.hidden = false;
        $('#game-icons').hidden = false; $('#nav-create').hidden = false;
        $('#controls').hidden = false; $('#end-controls').hidden = true;
        document.title = (p.t ? p.t + ' — ' : '') + 'Connections';
        if (!editorReady) { editor.init(); editorReady = true; }
        editor.fill(p); // so "Create your own" opens with this puzzle loaded
        game.start(p, h.slice(2));
        window.scrollTo(0, 0);
        return;
      }
      toast('That puzzle link is invalid.');
    }
    // editor
    if (!editorReady) { editor.init(); editorReady = true; if (h !== 'new') editor.fill({ t: '', g: [0, 1, 2, 3].map(d => ({ n: '', d, w: ['', '', '', ''] })) }); }
    gameEl.hidden = true; editorEl.hidden = false;
    $('#game-icons').hidden = true; $('#nav-create').hidden = true;
    document.title = 'Create a Connections puzzle';
  }
  window.addEventListener('hashchange', route);
  route();
})();
