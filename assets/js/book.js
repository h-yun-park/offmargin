/* ==========================================================================
   MARGINALIA — FlipBook
   Paginates the archive into magazine pages and renders a 3D page-turning
   book: drag a page by its edge, click to turn, riffle through to jump.
   ========================================================================== */
(function () {
  'use strict';

  const ART = window.ARCHIVE || [];
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const POSTER_VARIANTS = ['', 'v-red', 'v-gray'];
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
      this.cur = 0;
      this.leaves = [];
      this.angles = [];
      this.animating = new Set();
      this.sound = false;
      this.audio = null;
      this.hinted = -1;
      this.zTop = 0;
      this.drag = null;
      this.bindPointer();
    }

    /* ───────── layout ───────── */
    computeLayout() {
      const W = this.stage.clientWidth;
      const H = this.stage.clientHeight;
      const single = W < 820;
      let pw, ph, fs;
      if (single) {
        pw = Math.min(W * 0.9, 520);
        ph = Math.min(H * 0.96, pw * 1.52);
        pw = Math.min(pw, ph / 1.3);
        fs = clamp(pw * 0.036, 12, 15);
      } else {
        ph = Math.min(H * 0.95, (W * 0.94 / 2) * 1.414);
        pw = ph / 1.414;
        fs = clamp(pw * 0.029, 10.5, 15);
      }
      return { single, pw: Math.round(pw), ph: Math.round(ph), fs: Math.round(fs * 10) / 10 };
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
      pg.dataset.kind = kind;
      if (opts.article != null) pg.dataset.article = opts.article;
      return pg;
    }

    runHead(a) {
      return '<div class="pg__run"><span><b>Marginalia</b></span><span>' +
        (a ? esc(a.section) + ' — ' + esc(a.title) : 'Nº 01 — Winter 2026') + '</span></div>';
    }
    folio(a) {
      return '<div class="pg__folio"><b class="js-folio"></b><span>' + (a ? esc(a.kind) : 'Marginalia') + '</span></div>';
    }

    coverPage() {
      return this.makePage('cover',
        '<div class="mc__top"><span>Nº 01</span><span>Winter 2026</span></div>' +
        '<div class="mc__mast">MARGINALIA</div>' +
        '<div class="mc__fig">' +
          '<div class="mc__lines"><div><b>The Stage</b>흰 무대 위의 절뚝이는 왕</div><div><b>Waiting</b>오지 않는 고도</div><div><b>Exit, Nora</b>집을 나서는 인간</div></div>' +
          '<div class="mc__arch"></div>' +
          '<div class="mc__lines mc__lines--r"><div><b>Madness</b>에밀리와 오필리아</div><div><b>Multitudes</b>휘트먼과 카뮈</div><div><b>No Home</b>Colonized With Madness</div></div>' +
        '</div>' +
        '<div class="mc__bot"><span class="mc__bar"></span><span>The Critic\'s Issue</span><span>Literature · Drama · Performance</span></div>');
    }

    notePage() {
      return this.makePage('note text',
        this.runHead(null) +
        '<div class="pg__body">' +
          '<h3 class="big-h">Notes<br><em>in the Margin</em></h3>' +
          '<p>무대의 막이 내리고, 책장이 덮인 뒤에도 남는 것들이 있다. 이곳은 그 여백에 적어 둔 문장들의 아카이브다.</p>' +
          '<p>관극평 한 편, 희곡 읽기 다섯 편, 미국문학 에세이 두 편, 그리고 영문 비평 한 편. 오이디푸스의 눈먼 시선에서 노라의 닫히는 문, 끝내 오지 않는 고도, 돌아갈 집이 없는 이들의 광기까지 — 아홉 편의 기록을 한 권으로 엮었다.</p>' +
          '<p>모서리를 잡아 천천히 넘겨 주기를. 마음에 걸리는 문장이 있다면, 그곳에서 오래 멈춰도 좋다.</p>' +
          '<p class="sig">— The Editor</p>' +
        '</div>' + this.folio(null));
    }

    tocPage() {
      const items = ART.map((a, i) =>
        '<li><a data-goto-article="' + a.id + '"><span class="n">' + ROMAN[i] + '</span>' +
        '<span class="t">' + esc(a.title) + '<small>' + esc(a.section) + ' · ' + esc(a.titleEn) + '</small></span>' +
        '<span class="p js-tocp" data-for="' + a.id + '">—</span></a></li>').join('');
      return this.makePage('toc text',
        this.runHead(null) +
        '<div class="pg__body"><h3 class="big-h">Con<em>tents</em></h3><ul class="toc-p">' + items + '</ul></div>' +
        this.folio(null));
    }

    posterPage(a, i) {
      const word = a.poster;
      const k = Math.min(0.36, 0.92 / (word.length * 0.74));
      return this.makePage('poster',
        '<div class="ps__word" style="--wk:' + k.toFixed(3) + '">' + esc(word) + '</div>' +
        '<div class="ps__top"><span>' + esc(a.section) + '</span><span>' + esc(a.sectionKo) + '</span></div>' +
        '<div class="ps__num">' + pad2(i + 1) + '</div>' +
        '<div><div class="ps__quote">' + esc(a.quote) + '</div><div class="ps__title">' + esc(a.titleEn) + '</div></div>',
        { cls: POSTER_VARIANTS[i % 3], lang: a.lang, article: i });
    }

    interPage() {
      return this.makePage('inter',
        '<div class="in__k">Act Break</div><div class="in__rule"></div>' +
        '<div class="in__w">Inter&shy;mission</div><div class="in__kr">인터미션</div><div class="in__rule"></div>' +
        '<div class="in__k" style="color:var(--gray)">Please return to your seats</div>');
    }

    finPage() {
      return this.makePage('fin',
        '<div class="fin__w">Fin.</div><p>막이 내렸습니다. 읽어 주셔서 고맙습니다.</p>');
    }

    blankPage() {
      return this.makePage('inter', '<div class="in__k" style="color:var(--gray)">This page intentionally left blank</div>');
    }

    backPage() {
      return this.makePage('back', '<div class="bk__m">M</div><div class="bk__t">Marginalia — Nº 01 — Winter 2026</div>');
    }

    textPage(a, i, opener) {
      let head = this.runHead(a);
      if (opener) {
        head +=
          '<div class="op__kicker">' + esc(a.section) + ' · ' + esc(a.kind) + '</div>' +
          '<h2 class="op__title">' + esc(a.title) + '</h2>' +
          (a.sub ? '<div class="op__sub">' + esc(a.sub) + '</div>' : '') +
          (a.titleEn !== a.title ? '<div class="op__en">' + esc(a.titleEn) + '</div>' : '') +
          '<p class="op__dek">' + esc(a.dek) + '</p>';
      }
      return this.makePage(opener ? 'opener text' : 'text', head + '<div class="pg__body"></div>' + this.folio(a),
        { lang: a.lang, article: i });
    }

    /* ───────── pagination ───────── */
    paginate() {
      const box = this.measureBox;
      box.innerHTML = '';
      const pages = [];
      const push = pg => {
        pg.classList.add('pg--' + this.side(pages.length));
        pages.push(pg);
        return pg;
      };

      push(this.coverPage());
      push(this.notePage());
      push(this.tocPage());
      this.articleStart = {};

      ART.forEach((a, i) => {
        if (!this.single && pages.length % 2 === 0) push(this.interPage());
        this.articleStart[a.id] = pages.length;
        push(this.posterPage(a, i));
        this.flowArticle(a, i, push);
      });

      push(this.finPage());
      if (!this.single && pages.length % 2 === 0) push(this.blankPage());
      push(this.backPage());

      // folios + toc numbers
      pages.forEach((pg, i) => {
        const f = pg.querySelector('.js-folio');
        if (f) f.textContent = pad2(i);
      });
      const toc = pages[2];
      toc.querySelectorAll('.js-tocp').forEach(n => { n.textContent = pad2(this.articleStart[n.dataset.for]); });

      // shrink fixed pages that overflow on small screens
      [pages[1], pages[2]].forEach(pg => {
        box.appendChild(pg);
        const body = pg.querySelector('.pg__body');
        let scale = 1;
        while (body.scrollHeight > body.clientHeight + 1 && scale > 0.6) {
          scale -= 0.05;
          body.style.fontSize = scale + 'em';
        }
      });
      box.innerHTML = '';
      this.pages = pages;
    }

    flowArticle(a, i, push) {
      const box = this.measureBox;
      let page = this.textPage(a, i, true);
      box.appendChild(page);
      let body = page.querySelector('.pg__body');
      const over = () => body.scrollHeight > body.clientHeight + 1;
      const next = () => {
        box.removeChild(page);
        push(page);
        page = this.textPage(a, i, false);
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
          if (fits && blk.keepNext && blocks[b + 1]) {           // keep heading with first item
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
          if (blk.first && !cont) p.className = 'first';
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
          if (lo < 3 && !empty) {      // too little room: move whole thing to next page
            body.removeChild(p);
            next();
            continue;
          }
          p.textContent = words.slice(0, lo).join(' ');
          p.classList.add('split');
          words = words.slice(lo);
          cont = true;
          next();
        }
      }
      // end mark
      const lastText = [...body.querySelectorAll('p')].filter(p => !p.classList.contains('ref') && !p.classList.contains('refs-h')).pop();
      if (lastText) {
        const m = document.createElement('span');
        m.textContent = ' ■';
        m.style.color = 'var(--red)';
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
        if (this.single) {
          f.appendChild(this.pages[k]);
        } else {
          f.appendChild(this.pages[2 * k]);
          bk.appendChild(this.pages[2 * k + 1]);
        }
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
    pageOf(id) { return this.articleStart ? this.articleStart[id] : 0; }

    state() {
      const n = this.pages.length;
      let label;
      if (this.single) {
        label = this.cur === 0 ? 'Cover' : this.cur === n - 1 ? 'Back Cover' : 'p. ' + pad2(this.cur) + ' / ' + pad2(n - 1);
      } else if (this.cur === 0) label = 'Cover';
      else if (this.cur === this.L) label = 'Back Cover';
      else label = 'pp. ' + pad2(2 * this.cur - 1) + '–' + pad2(2 * this.cur) + ' / ' + pad2(n - 1);
      const vp = this.single ? this.cur : Math.min(n - 1, this.cur * 2);
      const pg = this.pages[vp] || this.pages[vp - 1];
      const ai = pg && pg.dataset.article != null ? +pg.dataset.article : -1;
      return { cur: this.cur, max: this.maxCur, label, total: n, article: ai >= 0 ? ART[ai] : null };
    }

    /* ───────── rendering ───────── */
    setAngle(k, deg) {
      const leaf = this.leaves[k];
      if (!leaf) return;
      this.angles[k] = deg;
      const s = Math.sin((-deg * Math.PI) / 180);
      const lift = s * (this.layout.pw * 0.02);
      leaf.style.transform = 'translateZ(' + lift.toFixed(2) + 'px) rotateY(' + deg.toFixed(2) + 'deg)';
      leaf.style.setProperty('--shade', (s * 0.42).toFixed(3));
      if (this.single) leaf.lastChild.style.opacity = deg < -100 ? clamp((180 + deg) / 80, 0, 1).toFixed(3) : '1';
    }

    zFor(k) { return k < this.cur ? k + 1 : this.L - k + 1; }

    visibleRange(extra) {
      let lo = this.cur - 2, hi = this.cur + 1;
      if (extra) { lo = Math.min(lo, extra[0]); hi = Math.max(hi, extra[1]); }
      return [lo, hi];
    }

    updateVisibility(extra) {
      const [lo, hi] = this.visibleRange(extra);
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
      const max = Math.min(10, this.L * 0.18);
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
    animateLeaf(k, to, dur, ease, delay, done) {
      const leaf = this.leaves[k];
      this.animating.add(k);
      leaf.classList.remove('is-gone');
      const run = () => {
        leaf.style.zIndex = 1000 + (++this.zTop);
        const from = this.angles[k];
        const start = performance.now();
        this.playFlip();
        const step = now => {
          const t = dur <= 0 ? 1 : Math.min(1, (now - start) / dur);
          this.setAngle(k, from + (to - from) * ease(t));
          if (t < 1) requestAnimationFrame(step);
          else {
            this.animating.delete(k);
            if (!this.animating.size) this.zTop = 0;
            if (done) done();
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
      this.animateLeaf(k, -180, reduced ? 0 : 900, easeInOut);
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
      this.animateLeaf(k, 0, reduced ? 0 : 900, easeInOut);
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
      const gap = Math.max(45, Math.min(110, 1100 / dist));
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
      ks.forEach((k, i) => this.animateLeaf(k, target > from ? -180 : 0, 620, easeInOut, i * gap));
      this.onChange(this.state());
    }

    goToPage(p) { this.goTo(this.curForPage(p)); }
    goToArticle(id) { const p = this.pageOf(id); if (p != null) this.goToPage(p); }

    /* ───────── sound ───────── */
    playFlip() {
      if (!this.sound) return;
      try {
        if (!this.audio) this.audio = new (window.AudioContext || window.webkitAudioContext)();
        const ctx = this.audio;
        const dur = 0.32;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) {
          const t = i / d.length;
          d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.6)), 2) * (1 - t);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1800, ctx.currentTime);
        bp.frequency.linearRampToValueAtTime(4200, ctx.currentTime + dur);
        bp.Q.value = 0.7;
        const g = ctx.createGain();
        g.gain.value = 0.35;
        src.connect(bp).connect(g).connect(ctx.destination);
        src.start();
      } catch (e) { /* audio unavailable */ }
    }

    /* ───────── pointer: drag / click / peel ───────── */
    bindPointer() {
      const st = this.stage;
      const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

      // (bounding rect of the book already includes the open/closed offset)
      const geomFixed = () => {
        const r = this.el.getBoundingClientRect();
        const pw = this.layout.pw;
        return { r, pw, spine: this.single ? r.left : r.left + pw };
      };

      const sideAt = x => {
        const { spine } = geomFixed();
        if (this.single) {
          const r = this.el.getBoundingClientRect();
          return x > r.left + r.width * 0.4 ? 'r' : 'l';
        }
        return x >= spine ? 'r' : 'l';
      };

      const angleFor = (x, dir) => {
        const { pw, spine } = geomFixed();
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
        this.drag = { x0: e.clientX, y0: e.clientY, t0: performance.now(), id: e.pointerId, active: false, side: sideAt(e.clientX), hist: [], grabFix: 0, target: e.target };
      });

      st.addEventListener('pointermove', e => {
        const d = this.drag;
        if (!d) {
          if (!fine || this.single || !this.layout) return;
          const { r, pw } = geomFixed();
          const inY = e.clientY > r.top && e.clientY < r.bottom;
          const rightEdge = r.left + pw * 2;
          if (inY && this.cur < this.maxCur && e.clientX > rightEdge - pw * 0.14 && e.clientX < rightEdge + 10 && this.cur !== this.L) {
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
          let dir;
          if (this.single) dir = dx < 0 ? 'f' : 'b';
          else dir = d.side === 'r' ? 'f' : 'b';
          if (dir === 'f' && this.cur >= this.maxCur) { this.drag = null; return; }
          if (dir === 'b' && this.cur <= 0) { this.drag = null; return; }
          if (this.animating.size) { this.drag = null; return; }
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
          // keep the page edge under the pointer
          const base = angleFor(e.clientX, dir);
          const startDeg = this.angles[d.k];
          const { pw } = geomFixed();
          if (Math.abs(base - startDeg) > 1) {
            const want = Math.cos(startDeg * Math.PI / 180) * pw;
            const have = Math.cos(base * Math.PI / 180) * pw;
            d.grabFix = want - have;
          }
          this.playFlip();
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
          const link = d.target.closest && d.target.closest('[data-goto-article]');
          if (link) { this.goToArticle(link.dataset.gotoArticle); return; }
          if (this.single) (d.side === 'r' ? this.next() : this.prev());
          else (d.side === 'r' ? this.next() : this.prev());
          return;
        }
        const h = d.hist;
        let v = 0;
        if (h.length > 1) { const a = h[0], b = h[h.length - 1]; v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]); }
        const deg = this.angles[d.k];
        let commit;
        if (d.dir === 'f') commit = v < -0.45 || (v < 0.3 && deg < -90);
        else commit = v > 0.45 || (v > -0.3 && deg > -90);
        const to = d.dir === 'f' ? (commit ? -180 : 0) : (commit ? 0 : -180);
        if (commit) this.cur += d.dir === 'f' ? 1 : -1;
        this.animating.delete(d.k);
        const dur = 160 + 520 * Math.abs(to - deg) / 180;
        this.updateOffset(this.cur);
        this.updateEdges();
        this.animateLeaf(d.k, to, dur, easeOut, 0);
        if (commit) this.onChange(this.state());
      };
      st.addEventListener('pointerup', end);
      st.addEventListener('pointercancel', end);
      st.addEventListener('pointerleave', () => { if (!this.drag) unpeel(); });
    }
  }

  window.FlipBook = FlipBook;
})();
