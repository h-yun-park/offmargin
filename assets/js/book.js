/* ==========================================================================
   OFFMARGIN — FlipBook
   One booklet per essay. Paginates the essay into magazine pages and renders
   a 3D book whose pages bend like real paper while they are turned:
   drag a page by its edge, click to turn, or use the keys.
   ========================================================================== */
(function () {
  'use strict';

  const ART = window.ARCHIVE || [];
  const VARIANTS = ['', 'v-red', 'v-gray'];
  const STRIPS = 12;                 // vertical strips used to bend a turning page
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = n => String(n).padStart(2, '0');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class FlipBook {
    constructor(root, opts = {}) {
      this.root = root;
      this.stage = root.querySelector('.book-stage');
      this.el = root.querySelector('.book');
      this.measureBox = root.querySelector('.book-measure');
      this.onChange = opts.onChange || (() => {});
      this.onNext = opts.onNext || (() => {});
      this.articleId = ART.length ? ART[0].id : null;
      this.cur = 0;
      this.leaves = [];
      this.angles = [];
      this.curls = {};
      this.curlDir = {};
      this.animating = new Set();
      this.sound = false;
      this.audio = null;
      this.hinted = -1;
      this.zTop = 0;
      this.drag = null;
      this.bindPointer();
    }

    get index() { return Math.max(0, ART.findIndex(a => a.id === this.articleId)); }
    get article() { return ART[this.index]; }

    /* ───────── layout ───────── */
    computeLayout() {
      const W = this.stage.clientWidth;
      const H = this.stage.clientHeight;
      const single = W < 820;
      let pw, ph, fs;
      if (single) {
        pw = Math.min(W * 0.9, 500);
        ph = Math.min(H * 0.96, pw * 1.52);
        pw = Math.min(pw, ph / 1.3);
        fs = clamp(pw * 0.033, 11.5, 14);
      } else {
        ph = Math.min(H * 0.95, (W * 0.94 / 2) * 1.414);
        pw = ph / 1.414;
        fs = clamp(pw * 0.026, 9.5, 13.5);
      }
      return { single, pw: Math.round(pw), ph: Math.round(ph), fs: Math.round(fs * 10) / 10 };
    }

    /* open another booklet, with a small swap animation */
    async open(id) {
      if (!ART.some(a => a.id === id)) return;
      if (id === this.articleId && this.pages) { if (this.cur !== 0) this.goTo(0); return; }
      this.articleId = id;
      if (this.pages && !reduced) {
        this.el.classList.add('is-out');
        await new Promise(r => setTimeout(r, 380));
      }
      await this.build(false);
      this.el.classList.remove('is-out');
      this.el.classList.add('is-in');
      requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.remove('is-in')));
    }

    async build(keepPosition) {
      if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
      const prevRatio = keepPosition && this.pages ? this.visiblePage() / Math.max(1, this.pages.length - 1) : 0;
      this.layout = this.computeLayout();
      const { pw, ph, fs, single } = this.layout;
      [this.el, this.measureBox].forEach(n => {
        n.style.setProperty('--pw', pw + 'px');
        n.style.setProperty('--ph', ph + 'px');
        n.style.setProperty('--fs', fs + 'px');
      });
      this.single = single;
      this.paginate();
      this.mount();
      const target = keepPosition ? Math.round(prevRatio * (this.pages.length - 1)) : 0;
      this.cur = this.curForPage(target);
      this.render(true);
      this.el.classList.add('is-ready');
      this.onChange(this.state());
    }

    /* ───────── page factories ───────── */
    side(i) { return this.single ? 'right' : (i % 2 === 1 ? 'left' : 'right'); }

    makePage(kind, inner, opts = {}) {
      const pg = document.createElement('div');
      pg.className = 'pg pg--' + kind + (opts.cls ? ' ' + opts.cls : '');
      if (opts.lang) pg.setAttribute('lang', opts.lang);
      pg.innerHTML = inner;
      return pg;
    }

    runHead(a) {
      return '<div class="pg__run"><span><b>Offmargin</b></span><span>' + esc(a.section) + ' — ' + esc(a.title) + '</span></div>';
    }
    folio(a) {
      return '<div class="pg__folio"><b class="js-folio"></b><span>' + esc(a.kind) + '</span></div>';
    }

    coverPage(a, i) {
      const word = a.poster;
      const k = Math.min(0.2, 0.6 / (word.length * 0.74));
      return this.makePage('bcover',
        '<div class="bcv__top"><span>Nº ' + pad2(i + 1) + '</span><span>' + esc(a.section) + '</span><span>Winter 2026</span></div>' +
        '<div class="bcv__mast">OFFMARGIN</div>' +
        '<div class="bcv__fig"><div class="bcv__arch"><span class="bcv__word" style="--wk:' + k.toFixed(3) + '">' + esc(word) + '</span></div></div>' +
        '<div class="bcv__meta"><span class="bcv__kick">' + esc(a.sectionKo) + ' · ' + esc(a.kind) + '</span>' +
          '<h2 class="bcv__title" lang="' + a.lang + '">' + esc(a.title) + '</h2>' +
          (a.titleEn !== a.title ? '<em class="bcv__en">' + esc(a.titleEn) + '</em>' : (a.sub ? '<em class="bcv__en">' + esc(a.sub) + '</em>' : '')) +
        '</div>' +
        '<div class="bcv__bot"><span class="bcv__bar"></span><span>Offmargin · ' + esc(a.lang === 'en' ? 'English' : '한국어') + '</span></div>',
        { cls: VARIANTS[i % 3] });
    }

    posterPage(a, i) {
      const word = a.poster;
      const k = Math.min(0.34, 0.9 / (word.length * 0.74));
      return this.makePage('poster',
        '<div class="ps__word" style="--wk:' + k.toFixed(3) + '">' + esc(word) + '</div>' +
        '<div class="ps__top"><span>' + esc(a.section) + '</span><span>' + esc(a.sectionKo) + '</span></div>' +
        '<div class="ps__num">' + pad2(i + 1) + '</div>' +
        '<div><div class="ps__quote">' + esc(a.quote) + '</div><div class="ps__title">' + esc(a.titleEn) + '</div></div>',
        { cls: VARIANTS[(i + 1) % 3], lang: a.lang });
    }

    finPage() {
      return this.makePage('fin', '<div class="fin__w">Fin.</div><p>막이 내렸습니다. 읽어 주셔서 고맙습니다.</p>');
    }

    backPage(i) {
      const nx = ART[(i + 1) % ART.length];
      const next = ART.length > 1
        ? '<button class="bk__next" data-next="' + nx.id + '"><span>Next booklet</span><strong>' + esc(nx.title) + ' →</strong></button>' : '';
      return this.makePage('back', '<div class="bk__m">O</div><div class="bk__t">Offmargin — Nº ' + pad2(i + 1) + '</div>' + next);
    }

    textPage(a, opener) {
      let head = this.runHead(a);
      if (opener) {
        head +=
          '<div class="op__kicker">' + esc(a.section) + ' · ' + esc(a.kind) + '</div>' +
          '<h2 class="op__title">' + esc(a.title) + '</h2>' +
          (a.sub ? '<div class="op__sub">' + esc(a.sub) + '</div>' : '') +
          (a.titleEn !== a.title ? '<div class="op__en">' + esc(a.titleEn) + '</div>' : '') +
          '<p class="op__dek">' + esc(a.dek) + '</p>';
      }
      return this.makePage(opener ? 'opener text' : 'text', head + '<div class="pg__body"></div>' + this.folio(a), { lang: a.lang });
    }

    /* ───────── pagination ───────── */
    paginate() {
      const box = this.measureBox;
      box.innerHTML = '';
      const a = this.article, i = this.index;
      const pages = [];
      const push = pg => {
        pg.classList.add('pg--' + this.side(pages.length));
        pages.push(pg);
        return pg;
      };
      push(this.coverPage(a, i));
      push(this.posterPage(a, i));
      this.flowArticle(a, push);
      if (!this.single && pages.length % 2 === 0) push(this.finPage());
      push(this.backPage(i));
      pages.forEach((pg, n) => { const f = pg.querySelector('.js-folio'); if (f) f.textContent = pad2(n); });
      box.innerHTML = '';
      this.pages = pages;
    }

    flowArticle(a, push) {
      const box = this.measureBox;
      let page = this.textPage(a, true);
      box.appendChild(page);
      let body = page.querySelector('.pg__body');
      // a small safety margin so the last line is never clipped
      const over = () => {
        const last = body.lastElementChild;
        if (!last) return false;
        return last.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom - 8 || body.scrollHeight > body.clientHeight;
      };
      const next = () => {
        box.removeChild(page);
        push(page);
        page = this.textPage(a, false);
        box.appendChild(page);
        body = page.querySelector('.pg__body');
      };

      const blocks = a.body.map((t, k) => ({ type: 'p', text: t, first: k === 0 }));
      if (a.refs && a.refs.length) {
        blocks.push({ type: 'atom', html: '<p class="refs-h">' + (a.lang === 'en' ? 'Works Cited' : '참고 문헌') + '</p>', keepNext: true });
        a.refs.forEach(r => blocks.push({ type: 'atom', html: '<p class="ref">' + esc(r) + '</p>' }));
      }

      for (let b = 0; b < blocks.length; b++) {
        const blk = blocks[b];
        if (blk.type === 'atom') {
          const tmp = document.createElement('div');
          tmp.innerHTML = blk.html;
          const node = tmp.firstChild;
          body.appendChild(node);
          let fits = !over();
          if (fits && blk.keepNext && blocks[b + 1]) {
            const t2 = document.createElement('div');
            t2.innerHTML = blocks[b + 1].html;
            const n2 = t2.firstChild;
            body.appendChild(n2);
            fits = !over();
            body.removeChild(n2);
          }
          if (!fits) { body.removeChild(node); next(); body.appendChild(node); }
          continue;
        }
        let words = blk.text.split(' ');
        let cont = false;
        while (words.length) {
          const p = document.createElement('p');
          if (blk.first && !cont) p.className = /^[〈「『“‘("'《\[]/.test(blk.text) ? 'cont' : 'first';
          if (cont) p.className = 'cont';
          body.appendChild(p);
          p.textContent = words.join(' ');
          if (!over()) break;
          let lo = 0, hi = words.length - 1;
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            p.textContent = words.slice(0, mid).join(' ');
            if (over()) hi = mid - 1; else lo = mid;
          }
          const empty = body.children.length === 1;
          if (empty) lo = Math.max(lo, 1);
          if (lo < 3 && !empty) { body.removeChild(p); next(); continue; }
          p.textContent = words.slice(0, lo).join(' ');
          p.classList.add('split');
          words = words.slice(lo);
          cont = true;
          next();
        }
      }
      const lastText = [...body.querySelectorAll('p')].filter(p => !p.classList.contains('ref') && !p.classList.contains('refs-h')).pop();
      if (lastText) {
        const m = document.createElement('span');
        m.textContent = ' ■';
        m.className = 'endmark';
        lastText.appendChild(m);
        if (over()) lastText.removeChild(m);
      }
      box.removeChild(page);
      push(page);
    }

    /* ───────── mount leaves ───────── */
    mount() {
      const { pw, ph } = this.layout;
      const el = this.el;
      el.innerHTML = '<div class="book__shadow"></div><div class="book__edge book__edge--l"></div><div class="book__edge book__edge--r"></div>';
      el.classList.toggle('is-single', this.single);
      el.style.width = (this.single ? pw : pw * 2) + 'px';
      el.style.height = ph + 'px';
      this.leaves = [];
      this.angles = [];
      this.curls = {};
      const L = this.single ? this.pages.length : this.pages.length / 2;
      for (let k = 0; k < L; k++) {
        const leaf = document.createElement('div');
        leaf.className = 'leaf';
        leaf.style.width = pw + 'px';
        leaf.style.height = ph + 'px';
        leaf.style.left = (this.single ? 0 : pw) + 'px';
        const f = document.createElement('div');
        f.className = 'leaf__face leaf__front';
        const bk = document.createElement('div');
        bk.className = 'leaf__face leaf__back';
        if (this.single) f.appendChild(this.pages[k]);
        else { f.appendChild(this.pages[2 * k]); bk.appendChild(this.pages[2 * k + 1]); }
        leaf.appendChild(f);
        leaf.appendChild(bk);
        el.appendChild(leaf);
        this.leaves.push(leaf);
        this.angles.push(0);
      }
      this.L = L;
      this.maxCur = this.single ? L - 1 : L;
      this.animating.clear();
      this.hinted = -1;
    }

    /* ───────── state helpers ───────── */
    visiblePage() { return this.single ? this.cur : Math.max(0, this.cur * 2 - (this.cur > 0 ? 1 : 0)); }
    curForPage(p) {
      p = clamp(p, 0, this.pages.length - 1);
      if (this.single) return Math.min(p, this.maxCur);
      return p % 2 === 1 ? (p + 1) / 2 : p / 2;
    }

    state() {
      const n = this.pages.length;
      let label;
      if (this.single) label = this.cur === 0 ? 'Cover' : this.cur === n - 1 ? 'Back Cover' : 'p. ' + pad2(this.cur) + ' / ' + pad2(n - 1);
      else if (this.cur === 0) label = 'Cover';
      else if (this.cur === this.L) label = 'Back Cover';
      else label = 'pp. ' + pad2(2 * this.cur - 1) + '–' + pad2(2 * this.cur) + ' / ' + pad2(n - 1);
      return { cur: this.cur, max: this.maxCur, label, total: n, article: this.article };
    }

    /* ───────── paper bend (curl) ───────── */
    makeCurl(k, dir) {
      if (this.curls[k]) { this.curlDir[k] = dir; return; }
      const leaf = this.leaves[k];
      const { pw } = this.layout;
      const w = pw / STRIPS;
      const frontSrc = leaf.children[0].firstElementChild;
      const backSrc = leaf.children[1].firstElementChild;
      const root = document.createElement('div');
      root.className = 'curl';
      let parent = root;
      const strips = [];
      for (let i = 0; i < STRIPS; i++) {
        const s = document.createElement('div');
        s.className = 'curl__s';
        s.style.width = (w + 0.8) + 'px';
        s.style.left = (i === 0 ? 0 : w) + 'px';
        const f = document.createElement('div');
        f.className = 'curl__f';
        if (frontSrc) { const c = frontSrc.cloneNode(true); c.style.left = (-i * w) + 'px'; f.appendChild(c); }
        const b = document.createElement('div');
        b.className = 'curl__b' + (backSrc ? '' : ' is-blank');
        if (backSrc) { const c = backSrc.cloneNode(true); c.style.left = (-(pw - (i + 1) * w)) + 'px'; b.appendChild(c); }
        s.appendChild(f);
        s.appendChild(b);
        parent.appendChild(s);
        parent = s;
        strips.push(s);
      }
      leaf.appendChild(root);
      leaf.classList.add('is-curling');
      this.curls[k] = strips;
      this.curlDir[k] = dir;
    }

    dropCurl(k) {
      const leaf = this.leaves[k];
      if (!leaf || !this.curls[k]) return;
      const c = leaf.querySelector('.curl');
      if (c) c.remove();
      leaf.classList.remove('is-curling');
      delete this.curls[k];
      delete this.curlDir[k];
    }

    /* ───────── rendering ───────── */
    setAngle(k, deg) {
      const leaf = this.leaves[k];
      if (!leaf) return;
      this.angles[k] = deg;
      const s = Math.sin((-deg * Math.PI) / 180);
      const lift = s * (this.layout.pw * 0.02);
      const strips = this.curls[k];
      if (strips) {
        leaf.style.transform = 'translateZ(' + lift.toFixed(2) + 'px)';
        // the spine side lags, the held edge leads: a soft, curved sheet
        const t = clamp(-deg / 180, 0, 1);
        const pw = 1.7;
        const lag = -180 * Math.pow(t, pw);
        const lead = -180 * (1 - Math.pow(1 - t, pw));
        const a0 = this.curlDir[k] === 'b' ? lead : lag;
        const aN = this.curlDir[k] === 'b' ? lag : lead;
        let prev = 0;
        for (let i = 0; i < strips.length; i++) {
          const f = i / (strips.length - 1);
          // ease the bend so it concentrates in the middle of the sheet, like paper
          const a = a0 + (aN - a0) * (f * f * (3 - 2 * f));
          strips[i].style.transform = 'rotateY(' + (a - prev).toFixed(2) + 'deg)';
          const sh = Math.abs(Math.sin(a * Math.PI / 180));
          strips[i].style.setProperty('--sh', (sh * 0.34 + Math.abs(a - prev) * 0.004).toFixed(3));
          if (this.single) strips[i].lastChild.style.opacity = a < -100 ? clamp((180 + a) / 80, 0, 1).toFixed(3) : '1';
          prev = a;
        }
        return;
      }
      leaf.style.transform = 'translateZ(' + lift.toFixed(2) + 'px) rotateY(' + deg.toFixed(2) + 'deg)';
      leaf.style.setProperty('--shade', (s * 0.42).toFixed(3));
      if (this.single) leaf.lastChild.style.opacity = deg < -100 ? clamp((180 + deg) / 80, 0, 1).toFixed(3) : '1';
    }

    zFor(k) { return k < this.cur ? k + 1 : this.L - k + 1; }

    updateVisibility(extra) {
      let lo = this.cur - 2, hi = this.cur + 1;
      if (extra) { lo = Math.min(lo, extra[0]); hi = Math.max(hi, extra[1]); }
      this.leaves.forEach((leaf, k) => {
        let show = (k >= lo && k <= hi) || this.animating.has(k);
        if (this.single && k < this.cur && !this.animating.has(k) && !(extra && k >= extra[0] && k <= extra[1])) show = false;
        leaf.classList.toggle('is-gone', !show);
      });
    }

    updateOffset(c) {
      if (this.single) { this.el.style.transform = ''; return; }
      const pw = this.layout.pw;
      const x = c === 0 ? -pw / 2 : c === this.L ? pw / 2 : 0;
      this.el.style.transform = 'translateX(' + x + 'px)';
    }

    updateEdges() {
      const max = Math.min(8, this.L * 0.6);
      const r = this.L ? ((this.L - this.cur) / this.L) * max : 0;
      const l = this.L ? (this.cur / this.L) * max : 0;
      this.el.style.setProperty('--edge-r', r.toFixed(1) + 'px');
      this.el.style.setProperty('--edge-l', (this.single ? 0 : l).toFixed(1) + 'px');
    }

    render(instant) {
      if (instant) this.el.style.transition = 'none';
      this.leaves.forEach((leaf, k) => {
        if (this.animating.has(k)) return;
        this.setAngle(k, k < this.cur ? -180 : 0);
        leaf.style.zIndex = this.zFor(k);
      });
      this.updateVisibility();
      this.updateOffset(this.cur);
      this.updateEdges();
      if (instant) { void this.el.offsetWidth; this.el.style.transition = ''; }
    }

    /* ───────── animation ───────── */
    animateLeaf(k, to, dur, ease, delay, curlDir) {
      const leaf = this.leaves[k];
      this.animating.add(k);
      leaf.classList.remove('is-gone');
      const run = () => {
        leaf.style.zIndex = 1000 + (++this.zTop);
        leaf.style.transition = '';
        if (curlDir && !reduced) this.makeCurl(k, curlDir);
        const from = this.angles[k];
        const start = performance.now();
        if (!this.curls[k] || !this.dragSound) this.playFlip();
        this.dragSound = false;
        const step = now => {
          const t = dur <= 0 ? 1 : Math.min(1, (now - start) / dur);
          this.setAngle(k, from + (to - from) * ease(t));
          if (t < 1) requestAnimationFrame(step);
          else {
            this.dropCurl(k);
            this.animating.delete(k);
            if (!this.animating.size) this.zTop = 0;
            this.render();
          }
        };
        requestAnimationFrame(step);
      };
      if (delay) setTimeout(run, delay); else run();
    }

    next() {
      if (this.cur >= this.maxCur) return;
      const k = this.cur;
      this.cur++;
      this.hinted = -1;
      this.updateVisibility([k, k + 2]);
      this.updateOffset(this.cur);
      this.updateEdges();
      this.animateLeaf(k, -180, reduced ? 0 : 1050, easeInOut, 0, 'f');
      this.onChange(this.state());
    }

    prev() {
      if (this.cur <= 0) return;
      this.cur--;
      const k = this.cur;
      this.hinted = -1;
      this.updateVisibility([k - 2, k + 1]);
      this.updateOffset(this.cur);
      this.updateEdges();
      this.animateLeaf(k, 0, reduced ? 0 : 1050, easeInOut, 0, 'b');
      this.onChange(this.state());
    }

    goTo(target) {
      target = clamp(Math.round(target), 0, this.maxCur);
      if (target === this.cur) return;
      const dist = Math.abs(target - this.cur);
      if (dist === 1) return target > this.cur ? this.next() : this.prev();
      if (dist > 40 || reduced) {
        this.animating.clear();
        this.cur = target;
        this.render();
        this.onChange(this.state());
        return;
      }
      const from = this.cur;
      const gap = Math.max(60, Math.min(120, 1100 / dist));
      this.cur = target;
      const ks = [];
      if (target > from) for (let k = from; k < target; k++) ks.push(k);
      else for (let k = from - 1; k >= target; k--) ks.push(k);
      ks.forEach(k => {
        this.animating.add(k);
        this.leaves[k].style.zIndex = target > from ? 500 + (this.L - k) : 500 + k;
      });
      this.updateVisibility([Math.min(from, target) - 2, Math.max(from, target) + 1]);
      this.updateOffset(this.cur);
      this.updateEdges();
      const fewer = ks.length <= 6;   // bend the pages too when only a few are riffled
      ks.forEach((k, i) => this.animateLeaf(k, target > from ? -180 : 0, 680, easeInOut, i * gap, fewer ? (target > from ? 'f' : 'b') : null));
      this.onChange(this.state());
    }

    /* ───────── sound: a soft paper brush ───────── */
    playFlip() {
      if (!this.sound) return;
      try {
        if (!this.audio) this.audio = new (window.AudioContext || window.webkitAudioContext)();
        const ctx = this.audio;
        const now = ctx.currentTime;
        const dur = 0.62;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / d.length;
          // brown-ish noise: soft and papery rather than hissy
          last = (last + 0.045 * (Math.random() * 2 - 1)) / 1.045;
          const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 1.6) * (1 - t * 0.6);
          const grain = 1 + 0.35 * Math.sin(t * 38) * Math.sin(t * 11);   // the "슥" texture
          d[i] = last * 6 * env * grain;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.92 + Math.random() * 0.16;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(700, now);
        lp.frequency.linearRampToValueAtTime(1500, now + dur * 0.45);
        lp.frequency.linearRampToValueAtTime(600, now + dur);
        lp.Q.value = 0.4;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 140;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.5, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(hp).connect(lp).connect(g).connect(ctx.destination);
        src.start();
      } catch (e) { /* audio unavailable */ }
    }

    /* ───────── pointer: drag / click / peel ───────── */
    bindPointer() {
      const st = this.stage;
      const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

      const geom = () => {
        const r = this.el.getBoundingClientRect();
        const pw = this.layout.pw;
        return { r, pw, spine: this.single ? r.left : r.left + pw };
      };
      const sideAt = x => {
        const { r, spine } = geom();
        if (this.single) return x > r.left + r.width * 0.4 ? 'r' : 'l';
        return x >= spine ? 'r' : 'l';
      };
      const angleFor = (x, dir) => {
        const { pw, spine } = geom();
        const d = this.drag;
        const dx = (x - d.x0) * 1.15;
        const edge = dir === 'f' ? spine + pw + dx + d.grabFix : spine - pw + dx + d.grabFix;
        return -Math.acos(clamp((edge - spine) / pw, -1, 1)) * 180 / Math.PI;
      };

      const peel = (k, deg) => {
        if (this.animating.size || this.drag) return;
        if (this.hinted !== k && this.hinted >= 0) this.setAngle(this.hinted, this.hinted < this.cur ? -180 : 0);
        this.hinted = k;
        const leaf = this.leaves[k];
        if (!leaf) return;
        leaf.style.zIndex = 900;
        leaf.style.transition = 'transform .35s cubic-bezier(.22,.61,.36,1)';
        this.setAngle(k, deg);
        clearTimeout(this._pt);
        this._pt = setTimeout(() => { leaf.style.transition = ''; }, 360);
      };
      const unpeel = () => {
        if (this.hinted < 0 || this.animating.size || this.drag) return;
        const k = this.hinted;
        this.hinted = -1;
        const leaf = this.leaves[k];
        if (!leaf) return;
        leaf.style.transition = 'transform .35s cubic-bezier(.22,.61,.36,1)';
        this.setAngle(k, k < this.cur ? -180 : 0);
        clearTimeout(this._pt);
        this._pt = setTimeout(() => { leaf.style.transition = ''; leaf.style.zIndex = this.zFor(k); }, 360);
      };

      st.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !this.layout) return;
        this.drag = { x0: e.clientX, y0: e.clientY, id: e.pointerId, active: false, side: sideAt(e.clientX), hist: [], grabFix: 0, target: e.target };
      });

      st.addEventListener('pointermove', e => {
        const d = this.drag;
        if (!d) {
          if (!fine || this.single || !this.layout) return;
          const { r, pw } = geom();
          const inY = e.clientY > r.top && e.clientY < r.bottom;
          const rightEdge = r.left + pw * 2;
          if (inY && this.cur < this.maxCur && e.clientX > rightEdge - pw * 0.14 && e.clientX < rightEdge + 10) {
            const f = clamp((rightEdge - e.clientX) / (pw * 0.14), 0, 1);
            peel(this.cur, -6 - 16 * f);
          } else if (inY && this.cur > 0 && e.clientX < r.left + pw * 0.14 && e.clientX > r.left - 10) {
            const f = clamp((e.clientX - r.left) / (pw * 0.14), 0, 1);
            peel(this.cur - 1, -174 + 16 * f);
          } else unpeel();
          st.dataset.cursor = sideAt(e.clientX) === 'r' ? 'NEXT' : 'PREV';
          return;
        }
        const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
        d.hist.push([performance.now(), e.clientX]);
        if (d.hist.length > 6) d.hist.shift();
        if (!d.active) {
          if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
          const dir = this.single ? (dx < 0 ? 'f' : 'b') : (d.side === 'r' ? 'f' : 'b');
          if ((dir === 'f' && this.cur >= this.maxCur) || (dir === 'b' && this.cur <= 0) || this.animating.size) { this.drag = null; return; }
          d.active = true;
          d.dir = dir;
          d.k = dir === 'f' ? this.cur : this.cur - 1;
          try { st.setPointerCapture(d.id); } catch (err) {}
          const leaf = this.leaves[d.k];
          leaf.style.transition = '';
          leaf.style.zIndex = 1000;
          this.hinted = -1;
          this.animating.add(d.k);
          this.updateVisibility([d.k - 2, d.k + 2]);
          if (!reduced) this.makeCurl(d.k, dir);
          const base = angleFor(e.clientX, dir);
          const startDeg = this.angles[d.k];
          const { pw } = geom();
          if (Math.abs(base - startDeg) > 1) d.grabFix = Math.cos(startDeg * Math.PI / 180) * pw - Math.cos(base * Math.PI / 180) * pw;
          this.playFlip();
          this.dragSound = true;
        }
        e.preventDefault();
        this.setAngle(d.k, angleFor(e.clientX, d.dir));
      });

      const end = e => {
        const d = this.drag;
        this.drag = null;
        if (!d) return;
        if (!d.active) {
          if (e.type === 'pointercancel') return;
          const nx = d.target.closest && d.target.closest('[data-next]');
          if (nx) { this.onNext(nx.dataset.next); return; }
          if (d.side === 'r') this.next(); else this.prev();
          return;
        }
        const h = d.hist;
        let v = 0;
        if (h.length > 1) { const a = h[0], b = h[h.length - 1]; v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]); }
        const deg = this.angles[d.k];
        const commit = d.dir === 'f' ? (v < -0.45 || (v < 0.3 && deg < -90)) : (v > 0.45 || (v > -0.3 && deg > -90));
        const to = d.dir === 'f' ? (commit ? -180 : 0) : (commit ? 0 : -180);
        if (commit) this.cur += d.dir === 'f' ? 1 : -1;
        this.animating.delete(d.k);
        const dur = 220 + 640 * Math.abs(to - deg) / 180;
        this.updateOffset(this.cur);
        this.updateEdges();
        this.animateLeaf(d.k, to, dur, easeOut, 0, d.dir);
        if (commit) this.onChange(this.state());
      };
      st.addEventListener('pointerup', end);
      st.addEventListener('pointercancel', end);
      st.addEventListener('pointerleave', () => { if (!this.drag) unpeel(); });
    }
  }

  window.FlipBook = FlipBook;
})();
