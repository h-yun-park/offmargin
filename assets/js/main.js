/* ==========================================================================
   OFFMARGIN — interactions
   ========================================================================== */
(function () {
  'use strict';

  const ART = window.ARCHIVE || [];
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  const eio = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad2 = n => String(n).padStart(2, '0');
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const body = document.body;

  /* ───────── smooth programmatic scroll ───────── */
  function scrollToY(y, dur = 1200) {
    if (reduced) { window.scrollTo(0, y); return; }
    const y0 = window.scrollY, dy = y - y0, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, y0 + dy * eio(t));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-open')) return;
    const id = a.getAttribute('href').slice(1);
    const t = id && document.getElementById(id);
    if (!t) return;
    e.preventDefault();
    scrollToY(t.getBoundingClientRect().top + window.scrollY, 1100);
  });

  /* ───────── fit text + letter split ───────── */
  function splitChars(el) {
    const txt = el.textContent.trim();
    el.innerHTML = '<span class="fit-in" style="display:inline-block">' +
      [...txt].map((c, i) => '<span class="ch" style="transition-delay:' + (0.15 + i * 0.055).toFixed(3) + 's">' + c + '</span>').join('') + '</span>';
  }
  function fit(el) {
    const inner = el.querySelector('.fit-in');
    el.style.fontSize = '100px';
    const w = inner.getBoundingClientRect().width;
    const target = el.clientWidth;
    const size = 100 * target / w;
    el.style.fontSize = size + 'px';
    const extra = size * 0.78 * 0.32;
    if (el.classList.contains('masthead')) el.style.marginBottom = extra + 'px';
    else el.style.marginTop = extra + 'px';
  }
  const fits = $$('[data-fit]');
  fits.forEach(splitChars);
  const refit = () => fits.forEach(fit);

  /* ───────── word split ───────── */
  $$('[data-split]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w, i) => '<span class="w"><i style="transition-delay:' + (i * 0.05).toFixed(2) + 's">' + esc(w) + '</i></span>').join(' ');
  });

  /* ───────── reveal on view ───────── */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      io.unobserve(en.target);
      if (en.target.dataset.count) countUp(en.target);
    });
  }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
  const observeReveals = () => $$('[data-reveal]:not(.in),[data-split]:not(.in),[data-count]').forEach(el => io.observe(el));

  function countUp(el) {
    const n = +el.dataset.count, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / 1400);
      el.textContent = pad2(Math.round(n * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ==========================================================================
     INVITATION
     ========================================================================== */
  const invite = $('#invite');
  const inv = {
    env: $('.env'), back: $('.env__back'), front: $('.env__front'), flap: $('.env__flap'), seal: $('.seal'),
    card: $('.card'), gl: $('.card__gate--l'), gr: $('.card__gate--r'), stage: $('.invite__stage'),
    hint: $('.invite__hint'), pct: $('.invite__pct'), corners: $$('.invite__corner')
  };
  // programme + gate cover
  $$('.js-essays').forEach(n => { n.dataset.count = ART.length; });
  const coverHTML = '<div class="cov"><span class="cov__top">You are invited</span><span class="cov__mid">O<small>Offmargin</small></span><span class="cov__bot">Nº 01 · Winter 2026</span></div>';
  $$('.gate__cover').forEach(g => { g.innerHTML = coverHTML; });

  let live = false;
  function setLive(v) {
    if (v && !live) { live = true; body.classList.add('is-live'); }
  }

  function updateInvite() {
    if (!invite || invite.offsetParent === null) { setLive(true); body.classList.remove('is-inviting'); return; }
    const total = invite.offsetHeight - window.innerHeight;
    const p = clamp(-invite.getBoundingClientRect().top / total, 0, 1);
    if (p >= 1 && live && !body.classList.contains('is-inviting')) return;
    const ch = inv.card.offsetHeight, cw = inv.card.offsetWidth, vh = window.innerHeight, vw = window.innerWidth;

    const s1 = seg(p, 0, .05);
    const s2 = eio(seg(p, .03, .15));
    const s3 = eio(seg(p, .15, .29));
    const s4 = eio(seg(p, .29, .4));
    const s5 = eio(seg(p, .4, .56));
    const s6 = seg(p, .64, .8);

    inv.seal.style.transform = 'translateZ(1px) scale(' + (1 + s1 * .35) + ') rotate(' + (s1 * -20) + 'deg)';
    inv.seal.style.opacity = 1 - s1;
    inv.flap.style.transform = 'rotateX(' + (s2 * 180) + 'deg)';
    inv.flap.style.zIndex = s2 > .5 ? 1 : 4;

    const envY = s3 * ch * .18 + s4 * vh * .95;
    const riseY = -s3 * ch * .62 + s3 * ch * .18;            // card on screen at end of rise
    const cardScreenY = lerp(riseY, 0, s4);
    const openScale = Math.min(1.16, (vw * .92) / (2 * cw), (vh * .86) / ch);
    let scale = lerp(1, 1.08, s4);
    scale = lerp(scale, openScale, s5);
    scale *= 1 + Math.pow(s6, 2.4) * 9;
    inv.env.style.transform = 'translateY(' + envY + 'px)';
    inv.card.style.transform = 'translateY(' + (cardScreenY - envY) + 'px) scale(' + scale + ')';
    inv.card.style.zIndex = p > .29 ? 8 : 2;
    [inv.back, inv.front, inv.flap].forEach(n => { n.style.opacity = 1 - s4; });

    inv.gl.style.transform = 'rotateY(' + (-180 * s5) + 'deg)';
    inv.gr.style.transform = 'rotateY(' + (180 * s5) + 'deg)';

    inv.stage.style.setProperty('--wash', seg(p, .7, .8).toFixed(3));
    inv.hint.style.opacity = 1 - seg(p, 0, .05);
    inv.pct.textContent = pad2(Math.min(99, Math.round(p * 100)));
    inv.corners.forEach(c => { c.style.opacity = 1 - seg(p, .62, .7); });

    if (p >= .86) setLive(true);
    body.classList.toggle('is-inviting', p < .99);
  }

  const inviteEnd = () => invite.offsetTop + invite.offsetHeight - window.innerHeight + 2;
  $('.invite__skip').addEventListener('click', () => scrollToY(inviteEnd(), 2600));
  inv.env.addEventListener('click', () => {
    const total = invite.offsetHeight - window.innerHeight;
    const p = clamp(window.scrollY / total, 0, 1);
    scrollToY(invite.offsetTop + total * (p < .58 ? .6 : 1.0) + (p < .58 ? 0 : 2), 2400);
  });
  inv.env.dataset.cursor = 'OPEN';
  $('.colophon__replay').addEventListener('click', () => { window.scrollTo(0, 0); });

  /* ==========================================================================
     CURSOR
     ========================================================================== */
  if (fine && !reduced) {
    body.classList.add('has-cursor');
    const cur = $('.cursor'), dot = $('.cursor__dot'), ring = $('.cursor__ring'), label = $('.cursor__label');
    let mx = -100, my = -100, rx = -100, ry = -100;
    window.addEventListener('pointermove', e => {
      mx = e.clientX; my = e.clientY;
      const t = e.target.closest && e.target.closest('[data-cursor]');
      if (t) { label.textContent = t.dataset.cursor; cur.classList.add('is-hover'); }
      else cur.classList.remove('is-hover');
    }, { passive: true });
    window.addEventListener('pointerdown', () => cur.classList.add('is-down'));
    window.addEventListener('pointerup', () => cur.classList.remove('is-down'));
    document.addEventListener('pointerleave', () => { mx = my = -100; });
    const loop = () => {
      rx += (mx - rx) * .18; ry += (my - ry) * .18;
      dot.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
      ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px)';
      requestAnimationFrame(loop);
    };
    loop();
  }

  /* ==========================================================================
     COVER STAGE — spotlight
     ========================================================================== */
  const stage = $('.stage'), arch = $('.stage__arch');
  let spotHover = false, spotX = 50, spotY = 45, spotTX = 50, spotTY = 45;
  arch.addEventListener('pointermove', e => {
    const r = arch.getBoundingClientRect();
    spotHover = true;
    spotTX = (e.clientX - r.left) / r.width * 100;
    spotTY = (e.clientY - r.top) / r.height * 100;
  });
  arch.addEventListener('pointerleave', () => { spotHover = false; });
  new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && live) stage.classList.add('is-open'); }), { threshold: .4 }).observe(stage);

  /* ==========================================================================
     MARQUEE
     ========================================================================== */
  const track = $('.marquee__track');
  track.innerHTML += track.innerHTML;
  let mqX = 0, mqDir = -1, lastY = window.scrollY, vel = 0;

  /* ==========================================================================
     CONTENTS
     ========================================================================== */
  const toc = $('.toc');
  toc.innerHTML = ART.map((a, i) =>
    '<li class="toc__row" data-section="' + a.section + '" data-id="' + a.id + '">' +
      '<a class="toc__link" href="#read/' + a.id + '" data-open="' + a.id + '" data-cursor="READ">' +
        '<span class="toc__num">' + pad2(i + 1) + '</span>' +
        '<span class="toc__sec">' + esc(a.section) + '<small>' + esc(a.sectionKo) + '</small></span>' +
        '<span class="toc__title">' + esc(a.title) + (a.sub ? ' — ' + esc(a.sub) : '') + '<em>' + esc(a.titleEn) + '</em></span>' +
        '<span class="toc__act"><span>Read longform →</span><span class="toc__print" data-print="' + a.id + '" data-cursor="PRINT">In print ◧</span></span>' +
      '</a></li>').join('');

  $$('.filters button').forEach(b => b.addEventListener('click', () => {
    $$('.filters button').forEach(x => x.classList.toggle('is-on', x === b));
    const f = b.dataset.filter;
    $$('.toc__row').forEach(r => r.classList.toggle('is-hidden', f !== 'all' && r.dataset.section !== f));
  }));

  const prev = $('.toc-preview'), pk = $('.tp__kicker'), pq = $('.tp__quote');
  let pvx = 0, pvy = 0, ptx = 0, pty = 0, pvOn = false;
  toc.addEventListener('pointermove', e => {
    const row = e.target.closest('.toc__row');
    ptx = e.clientX + 170; pty = e.clientY;
    if (ptx > window.innerWidth - 160) ptx = e.clientX - 170;
    if (row) {
      const a = ART.find(x => x.id === row.dataset.id);
      if (prev.dataset.id !== a.id) { prev.dataset.id = a.id; pk.textContent = a.section + ' — ' + a.kind; pq.textContent = a.quote; }
      if (!pvOn) { pvx = ptx; pvy = pty; }
      pvOn = true; prev.classList.add('is-on');
    }
  });
  toc.addEventListener('pointerleave', () => { pvOn = false; prev.classList.remove('is-on'); });

  /* ==========================================================================
     THE ISSUE — book
     ========================================================================== */
  const issue = $('#issue');
  const lbl = $('.bc__label'), range = $('.bc__range'), bPrev = $('.bc__prev'), bNext = $('.bc__next');
  // index strip — generated from the archive, grows with every new post
  const biRow = $('.bi__row');
  const VAR = ['', 'v-red', 'v-gray'];
  biRow.innerHTML = ART.map((a, i) =>
    '<button class="bi__item ' + VAR[i % 3] + '" data-id="' + a.id + '" data-cursor="OPEN" aria-label="' + esc(a.title) + '">' +
      '<span class="bi__thumb"><span class="bi__num">' + pad2(i + 1) + '</span>' +
      '<span class="bi__word" style="--wf:' + Math.min(26, 70 / (a.poster.length * 0.74)).toFixed(1) + 'px">' + esc(a.poster) + '</span></span>' +
      '<span class="bi__label">' + esc(a.title) + '</span></button>').join('');
  const biItems = $$('.bi__item', biRow);
  biRow.addEventListener('pointermove', e => {
    if (!fine) return;
    biItems.forEach(it => {
      const r = it.getBoundingClientRect();
      const d = Math.abs(e.clientX - (r.left + r.width / 2));
      const s = 1 + 0.42 * Math.max(0, 1 - d / 130);
      if (!it.classList.contains('is-active')) it.style.setProperty('--s', s.toFixed(3));
    });
  });
  biRow.addEventListener('pointerleave', () => biItems.forEach(it => it.style.removeProperty('--s')));
  biRow.addEventListener('click', e => {
    const it = e.target.closest('.bi__item');
    if (!it) return;
    it.style.removeProperty('--s');
    it.classList.remove('is-pop'); void it.offsetWidth; it.classList.add('is-pop');
    book.goToArticle(it.dataset.id);
  });

  const book = new window.FlipBook(issue, {
    onChange(s) {
      lbl.textContent = s.label + (s.article ? '  ·  ' + s.article.title : '');
      range.max = s.max;
      range.value = s.cur;
      bPrev.disabled = s.cur <= 0;
      bNext.disabled = s.cur >= s.max;
      const jp = $('.js-pages'); if (jp) jp.textContent = s.total;
      const aid = s.article ? s.article.id : null;
      $$('.bi__item').forEach(it => it.classList.toggle('is-active', it.dataset.id === aid));
      $('.bi__now').textContent = s.article ? s.article.title : (s.cur === 0 ? 'Cover' : '—');
      const act = $('.bi__item.is-active');
      if (act) { const row = act.parentNode; row.scrollTo({ left: act.offsetLeft - row.clientWidth / 2 + act.offsetWidth / 2, behavior: 'smooth' }); }
    }
  });
  book.build(false);
  bPrev.addEventListener('click', () => book.prev());
  bNext.addEventListener('click', () => book.next());
  range.addEventListener('input', () => book.goTo(+range.value));
  const soundBtn = $('.bc__sound');
  soundBtn.addEventListener('click', () => {
    book.sound = !book.sound;
    soundBtn.setAttribute('aria-pressed', book.sound);
    soundBtn.textContent = 'Sound · ' + (book.sound ? 'On' : 'Off');
    if (book.sound) book.playFlip();
  });
  const fullBtn = $('.bc__full');
  function setFull(v) {
    issue.classList.toggle('is-full', v);
    document.documentElement.classList.toggle('is-full-lock', v);
    body.classList.toggle('is-full-lock', v);
    fullBtn.textContent = v ? 'Exit Full Screen' : 'Full Screen';
    requestAnimationFrame(() => book.build(true));
  }
  fullBtn.addEventListener('click', () => setFull(!issue.classList.contains('is-full')));

  function issueInView() {
    if (issue.classList.contains('is-full')) return true;
    const r = issue.getBoundingClientRect();
    return r.top < window.innerHeight * .6 && r.bottom > window.innerHeight * .4;
  }
  document.addEventListener('keydown', e => {
    if (reader.classList.contains('is-open')) { if (e.key === 'Escape') closeReader(); return; }
    if (e.key === 'Escape' && issue.classList.contains('is-full')) { setFull(false); return; }
    if (!issueInView()) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); book.next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); book.prev(); }
  });

  function openInPrint(id) {
    closeReader(true);
    scrollToY(issue.getBoundingClientRect().top + window.scrollY, 900);
    setTimeout(() => book.goToArticle(id), 950);
  }

  let rsT, lastW = window.innerWidth, lastH = window.innerHeight;
  window.addEventListener('resize', () => {
    clearTimeout(rsT);
    rsT = setTimeout(() => {
      refit();
      buildQuotesSize();
      const dw = Math.abs(window.innerWidth - lastW), dh = Math.abs(window.innerHeight - lastH);
      if (dw > 40 || dh > 120) { lastW = window.innerWidth; lastH = window.innerHeight; book.build(true); }
    }, 250);
  });

  /* ==========================================================================
     QUOTES — horizontal
     ========================================================================== */
  const quotes = $('#quotes'), qTrack = $('.quotes__track'), qCount = $('.quotes__count'), qBar = $('.quotes__bar span');
  qTrack.innerHTML = ART.map((a, i) =>
    '<div class="q"><span class="q__n">' + pad2(i + 1) + '</span><div><p class="q__t" lang="' + a.lang + '">' + esc(a.quote) + '</p>' +
    '<span class="q__src">from <a href="#read/' + a.id + '" data-open="' + a.id + '" data-cursor="READ">' + esc(a.title) + '</a> — ' + esc(a.section) + '</span></div></div>').join('');
  function buildQuotesSize() { quotes.style.height = (ART.length * 85 + 15) + 'vh'; }
  buildQuotesSize();
  function updateQuotes() {
    const r = quotes.getBoundingClientRect();
    const total = quotes.offsetHeight - window.innerHeight;
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    const p = clamp(-r.top / total, 0, 1);
    const n = ART.length;
    qTrack.style.transform = 'translate3d(' + (-p * (n - 1) * window.innerWidth) + 'px,0,0)';
    qCount.textContent = pad2(Math.min(n, Math.round(p * (n - 1)) + 1)) + ' / ' + pad2(n);
    qBar.style.transform = 'scaleX(' + p + ')';
  }

  /* ==========================================================================
     LONGFORM READER
     ========================================================================== */
  const reader = $('.reader'), rScroll = $('.reader__scroll'), rArt = $('.article'), rBar = $('.reader__bar span'), rWhere = $('.reader__where');
  let rIO = null, readingId = null;
  function openReader(id, push = true) {
    const i = ART.findIndex(a => a.id === id);
    if (i < 0) return;
    const a = ART[i], nx = ART[(i + 1) % ART.length];
    readingId = id;
    const paras = a.body.map(t => '<p>' + esc(t) + '</p>');
    if (paras.length > 2) paras.splice(2, 0, '<blockquote class="ar__pq" lang="' + a.lang + '"><p>' + esc(a.quote) + '</p></blockquote>');
    rArt.innerHTML =
      '<header class="ar__head">' +
        '<div class="ar__kick"><b>' + pad2(i + 1) + '</b><span>' + esc(a.section) + ' · ' + esc(a.sectionKo) + '</span><span>' + esc(a.kind) + '</span></div>' +
        '<h1 class="ar__title" lang="' + a.lang + '">' + esc(a.title) + '</h1>' +
        (a.sub ? '<div class="ar__en">' + esc(a.sub) + '</div>' : (a.titleEn !== a.title ? '<div class="ar__en">' + esc(a.titleEn) + '</div>' : '')) +
        '<p class="ar__dek">' + esc(a.dek) + '</p>' +
      '</header>' +
      '<div class="ar__grid">' +
        '<aside class="ar__side"><div class="sticky"><b>Section</b>' + esc(a.section) + '<br><br><b>Type</b>' + esc(a.kind) + '<br><br><b>Reading</b>' + Math.max(2, Math.round(a.body.join(' ').length / (a.lang === 'en' ? 1100 : 550))) + ' min</div></aside>' +
        '<div class="ar__body" lang="' + a.lang + '">' + paras.join('') +
          (a.refs ? '<div class="ar__refs"><h4>' + (a.lang === 'en' ? 'Works Cited' : '참고 문헌') + '</h4>' + a.refs.map(r => '<p>' + esc(r) + '</p>').join('') + '</div>' : '') +
          '<a class="ar__next" href="#read/' + nx.id + '" data-open="' + nx.id + '" data-cursor="NEXT"><span>Next — ' + esc(nx.section) + '</span><strong>' + esc(nx.title) + '</strong></a>' +
        '</div><div></div>' +
      '</div>';
    rWhere.textContent = a.section + ' — ' + a.title;
    rScroll.scrollTop = 0;
    reader.classList.add('is-open');
    reader.setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';
    if (push) history.pushState({ read: id }, '', '#read/' + id);
    if (rIO) rIO.disconnect();
    rIO = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); rIO.unobserve(en.target); } }),
      { root: rScroll, rootMargin: '0px 0px -12% 0px' });
    $$('.ar__body > p', rArt).forEach(p => rIO.observe(p));
    updateReaderBar();
  }
  function closeReader(silent) {
    if (!reader.classList.contains('is-open')) return;
    reader.classList.remove('is-open');
    reader.setAttribute('aria-hidden', 'true');
    document.documentElement.style.overflow = '';
    readingId = null;
    if (!silent && location.hash.startsWith('#read/')) history.pushState({}, '', '#contents');
    else if (silent) history.replaceState({}, '', '#issue');
  }
  function updateReaderBar() {
    const max = rScroll.scrollHeight - rScroll.clientHeight;
    rBar.style.transform = 'scaleX(' + (max > 0 ? rScroll.scrollTop / max : 0) + ')';
  }
  rScroll.addEventListener('scroll', updateReaderBar, { passive: true });
  $('.reader__close').addEventListener('click', () => closeReader());
  $('.reader__book').addEventListener('click', () => { if (readingId) openInPrint(readingId); });
  window.addEventListener('popstate', () => {
    const m = location.hash.match(/^#read\/(.+)$/);
    if (m) openReader(m[1], false); else closeReader(true);
  });

  document.addEventListener('click', e => {
    const pr = e.target.closest('[data-print]');
    if (pr) { e.preventDefault(); e.stopPropagation(); openInPrint(pr.dataset.print); return; }
    const op = e.target.closest('[data-open]');
    if (op) { e.preventDefault(); openReader(op.dataset.open); }
  }, true);

  /* ==========================================================================
     MAIN LOOP
     ========================================================================== */
  const sbar = $('.scrollbar span');
  function frame() {
    const y = window.scrollY;
    const dy = y - lastY; lastY = y;
    vel = lerp(vel, dy, .15);
    if (Math.abs(dy) > 0.5) mqDir = dy > 0 ? -1 : 1;

    updateInvite();
    updateQuotes();

    // marquee
    mqX += (0.6 + Math.min(14, Math.abs(vel) * .35)) * mqDir;
    const half = track.scrollWidth / 2;
    if (mqX <= -half) mqX += half;
    if (mqX > 0) mqX -= half;
    track.style.transform = 'translate3d(' + mqX + 'px,0,0)';

    // spotlight
    if (!spotHover) {
      const t = performance.now() / 1000;
      spotTX = 50 + Math.sin(t * .7) * 28;
      spotTY = 46 + Math.sin(t * 1.1) * 18;
    }
    spotX = lerp(spotX, spotTX, .12); spotY = lerp(spotY, spotTY, .12);
    arch.style.setProperty('--mx', spotX + '%');
    arch.style.setProperty('--my', spotY + '%');
    arch.style.setProperty('--r', (arch.clientWidth * (spotHover ? .34 : .28)) + 'px');

    // toc preview
    if (pvOn) { pvx = lerp(pvx, ptx, .16); pvy = lerp(pvy, pty, .16); prev.style.left = pvx + 'px'; prev.style.top = pvy + 'px'; }

    // page progress
    const max = document.documentElement.scrollHeight - window.innerHeight;
    sbar.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';

    requestAnimationFrame(frame);
  }

  /* ───────── boot ───────── */
  const boot = () => {
    refit();
    observeReveals();
    requestAnimationFrame(frame);
    const m = location.hash.match(/^#read\/(.+)$/);
    if (m && invite.offsetParent !== null) { window.scrollTo(0, inviteEnd()); }
    if (m) openReader(m[1], false);
    if (live) stage.classList.add('is-open');
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(boot); else window.addEventListener('load', boot);
  // open curtains once the cover goes live
  const mo = new MutationObserver(() => { if (live) { setTimeout(() => stage.classList.add('is-open'), 600); mo.disconnect(); } });
  mo.observe(body, { attributes: true, attributeFilter: ['class'] });
})();
