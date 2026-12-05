/* Kofeze — scroll-driven 3D product story
   One master GSAP timeline is scrubbed across the whole page.
   1 timeline unit = 1% of viewport height scrolled (so 100 units = one screen). */
gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const coin = $('#coin'), coinSpin = $('.coin-spin'), coinIdle = $('.coin-idle'), coin3d = $('#coin3d');
const strip = $('#strip'), stripTilt = $('.strip-tilt'), strip3d = $('.strip3d');
const bottle = $('#bottle'), lid = $('#lid'), lidImg = $('.b-lid');
const bInners = $$('#bottle .b-inner, #lid .b-inner');
const floatersEl = $('#floaters');
const sections = $$('.sec');

// Image facts (from the supplied artwork)
const STRIP_AR = 588 / 781;                 // strip width / height
const SLOT = { x: 91 / 588, y: 106.5 / 781, d: 136 / 588 }; // top-left lozenge in the strip
const BOTTLE_AR = 2124 / 1050;              // bottle height / width
const BODY_TOP = 0.0652;                    // body starts this far down the bottle box

/* ---------- smooth scroll ---------- */
const lenis = new Lenis({ lerp: 0.09, anchors: true, smoothWheel: !reduce });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(t => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

/* ---------- build the 3D coin (stacked layers give it real thickness) ---------- */
function buildCoin(D) {
  coin3d.innerHTML = '';
  const t = D * 0.13, n = 14;
  for (let i = 0; i < n; i++) {
    const l = document.createElement('div');
    l.className = 'layer';
    l.style.transform = `translateZ(${-t / 2 + (t * i) / (n - 1)}px)`;
    coin3d.appendChild(l);
  }
  const face = (back) => {
    const f = document.createElement('div');
    f.className = 'cface';
    f.style.transform = `${back ? 'rotateY(180deg) ' : ''}translateZ(${t / 2 + 0.5}px)`;
    f.innerHTML = '<img src="assets/lozenge.png" alt="" draggable="false">';
    return f;
  };
  coin3d.append(face(false), face(true));
}

/* ---------- layout: every key position, derived from the viewport ---------- */
function layout() {
  const w = innerWidth, h = innerHeight, mob = w <= 760;
  const L = { w, h, mob };

  // 01 hero — photo card centred; the lozenge breaks out of its bottom edge
  const S = mob ? Math.min(0.84 * w, 0.44 * h) : Math.min(0.6 * h, 0.36 * w);
  const cx = 0.5 * w, cy = mob ? 0.52 * h : 0.53 * h;
  L.card = { l: cx - S / 2, r: cx + S / 2, t: cy - S / 2, b: cy + S / 2, cx, cy };
  L.D1 = 0.44 * S;
  L.c0 = { x: cx, y: cy };   // sits exactly on the orange in the photo

  // 02 blister strip
  L.sH = mob ? Math.min(0.44 * h, 0.78 * w / STRIP_AR) : Math.min(0.72 * h, 0.4 * w / STRIP_AR);
  L.sW = L.sH * STRIP_AR;
  L.s = mob ? { x: 0.5 * w, y: 0.33 * h } : { x: 0.28 * w, y: 0.53 * h };
  L.slot = { x: L.s.x + (SLOT.x - 0.5) * L.sW, y: L.s.y + (SLOT.y - 0.5) * L.sH };
  L.coinEnd = (SLOT.d * L.sW) / L.D1;

  // 03 bottle collection
  L.bH = mob ? Math.min(0.42 * h, 0.58 * w * BOTTLE_AR) : Math.min(0.64 * h, 0.34 * w * BOTTLE_AR);
  L.bW = L.bH / BOTTLE_AR;
  L.b = mob ? { x: 0.5 * w, y: 0.47 * h } : { x: 0.5 * w, y: 0.6 * h };
  const bodyTop = L.b.y - L.bH / 2 + BODY_TOP * L.bH;
  L.s3 = (0.56 * L.bW) / L.sW;               // strip scale when it drops in
  const sh = L.sH * L.s3;
  L.pre = { x: L.b.x, y: bodyTop - sh / 2 + sh * 0.26 };   // hovering in the open mouth
  L.dropY = bodyTop + sh / 2 + L.bH * 0.05;                 // fully inside, hidden by the body
  L.lidLift = { x: L.bW * 0.58, y: -(sh * 0.8 + L.bH * 0.04), r: 26 };

  // 04 showcase
  L.f = mob ? { x: 0.5 * w, y: 0.69 * h } : { x: 0.69 * w, y: 0.55 * h };
  L.fs = mob ? 0.82 : 1.1;
  return L;
}

const cubic = (a, b, c, d) => `M${a.x},${a.y} C${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`;

/* ---------- master timeline ---------- */
let tl, idle, idleST, floatTweens = [];

function build() {
  const L = layout();
  document.documentElement.style.setProperty('--vh', `${L.h / 100}px`);
  sections.forEach(s => s.style.setProperty('--h', s.dataset.h));

  // section start offsets in timeline units
  let acc = 0;
  const start = sections.map(s => { const v = acc; acc += parseFloat(s.dataset.h) * 100; return v; });
  const END = acc - 100;                                    // max scroll
  const T1 = start[1] - 100, T2 = start[2] - 100, T3 = start[3] - 100;

  // sizes
  gsap.set(coin, { width: L.D1, height: L.D1 });
  buildCoin(L.D1);
  placeHero(L);
  gsap.set(strip, { width: L.sW, height: L.sH });
  gsap.set([bottle, lid], { width: L.bW, height: L.bH });

  // paths for the travelling actors (also drawn as dashed trails)
  const P = [
    [L.c0, { x: L.c0.x - 0.02 * L.w, y: L.c0.y + 0.32 * L.h }, { x: L.slot.x + 0.18 * L.w, y: L.slot.y + 0.3 * L.h }, L.slot],
    [L.s, { x: L.s.x + 0.06 * L.w, y: L.s.y - 0.22 * L.h }, { x: L.pre.x - 0.12 * L.w, y: L.pre.y - 0.2 * L.h }, L.pre],
    [L.b, { x: L.b.x + 0.1 * L.w, y: L.b.y - 0.16 * L.h }, { x: L.f.x - 0.06 * L.w, y: L.f.y - 0.2 * L.h }, L.f],
  ];
  const svg = $('#trails');
  svg.setAttribute('viewBox', `0 0 ${L.w} ${L.h}`);
  const lens = P.map((p, i) => {
    const d = cubic(...p);
    $('#tr' + i).setAttribute('d', d);
    const m = $('#tm' + i); m.setAttribute('d', d);
    const len = m.getTotalLength();
    gsap.set(m, { strokeDasharray: len, strokeDashoffset: len });
    gsap.set("#tr" + i, { opacity: 0 });   // shown only while its leg plays (round caps leak a dot otherwise)
    return len;
  });

  // initial states
  gsap.set([coin, strip, bottle, lid], { xPercent: -50, yPercent: -50, transformOrigin: '50% 50%' });
  gsap.set(coin, { x: L.c0.x, y: L.c0.y, scale: 1, opacity: 1, rotation: 0 });
  gsap.set(coinSpin, { rotationY: -18, rotationX: 12 });
  gsap.set(strip, { x: L.s.x, y: L.s.y + L.h * 0.95, scale: 1, rotation: 0, autoAlpha: 1 });
  gsap.set(stripTilt, { rotationX: 48, rotationY: -28 });
  gsap.set(strip3d, { rotationY: 0 });
  gsap.set([bottle, lid], { x: L.b.x, y: L.b.y + L.h * 1.05, scale: 1, rotation: 0 });
  gsap.set(bInners, { rotationY: 0 });
  gsap.set(lidImg, { x: 0, y: 0, rotation: 0 });
  gsap.set('.swap-a', { autoAlpha: 1, y: 0 });
  gsap.set('.swap-b', { autoAlpha: 0, y: 16 });
  gsap.set(document.body, { backgroundColor: '#FFFFFF' });
  gsap.set('.atmos', { opacity: 1 });
  gsap.set('.brand-herbale, .brand-kofeze', { clearProps: 'color' });

  // floaters for the finale
  floatersEl.innerHTML = '';
  floatTweens.forEach(t => t.kill()); floatTweens = [];
  const FL = L.mob
    ? [[-0.95, -0.42, 0.34], [0.95, -0.2, 0.28], [-0.85, 0.42, 0.24], [0.9, 0.5, 0.3]]
    : [[-0.8, -0.5, 0.34], [0.85, -0.3, 0.26], [-0.95, 0.32, 0.24], [0.78, 0.6, 0.32], [0.1, -1.08, 0.2]];
  const fls = FL.map(([fx, fy, fd], i) => {
    const d = L.bW * fd;
    const el = document.createElement('div');
    el.className = 'fl';
    el.style.width = el.style.height = d + 'px';
    el.innerHTML = '<div class="fl-in" style="width:100%;height:100%"><img src="assets/lozenge.png" alt="" draggable="false"></div>';
    floatersEl.appendChild(el);
    gsap.set(el, { xPercent: -50, yPercent: -50, x: L.f.x + fx * L.bW * L.fs, y: L.f.y + fy * L.bH * 0.5 * L.fs, scale: 0, rotation: gsap.utils.random(-60, 60) });
    if (!reduce) floatTweens.push(gsap.to(el.firstChild, { y: gsap.utils.random(-14, 14), rotation: gsap.utils.random(-12, 12), duration: gsap.utils.random(2.2, 3.4), ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * 0.2 }));
    return el;
  });

  tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: 'main', start: 'top top', end: 'bottom bottom', scrub: reduce ? true : 0.6, invalidateOnRefresh: false },
  });

  /* T1 — the lozenge leaves the hero and drops into the strip's first pocket */
  tl.to("#tr0", { opacity: 0.9, duration: 4 }, T1).to("#tr1", { opacity: 0.9, duration: 4 }, T2).to("#tr2", { opacity: 0.9, duration: 4 }, T3);
  tl.to(coin, { motionPath: { path: cubic(...P[0]) }, scale: L.coinEnd, ease: 'power1.inOut', duration: 100 }, T1)
    .to(coinSpin, { rotationY: 720, rotationX: 0, ease: 'power1.inOut', duration: 100 }, T1)
    .to('#tm0', { strokeDashoffset: 0, ease: 'power1.inOut', duration: 100 }, T1)
    .to(strip, { y: L.s.y, ease: 'power2.out', duration: 100 }, T1)
    .to(stripTilt, { rotationX: 0, rotationY: 0, ease: 'power2.out', duration: 100 }, T1)
    .to(document.body, { backgroundColor: '#1A2058', duration: 100 }, T1)
    .to('.atmos', { opacity: 0.12, duration: 100 }, T1)
    .to('.brand-herbale, .brand-kofeze', { color: '#FFFFFF', duration: 100 }, T1)
    // merge: coin melts into the pocket, strip "catches" it
    .to(coin, { opacity: 0, duration: 10 }, T1 + 100)
    .to(strip, { scale: 1.035, ease: 'power2.out', duration: 6 }, T1 + 100)
    .to(strip, { scale: 1, ease: 'power2.inOut', duration: 10 }, T1 + 106)
    .to('#tr0', { opacity: 0, duration: 30 }, T1 + 110)
    // gentle 3D hold, then flip to the printed back
    .to(stripTilt, { rotationY: -16, rotationX: 7, ease: 'sine.inOut', duration: 40 }, T1 + 110)
    .to(strip3d, { rotationY: 180, ease: 'power2.inOut', duration: 60 }, T1 + 150)
    .to('.swap-a', { autoAlpha: 0, y: -16, duration: 20 }, T1 + 158)
    .to('.swap-b', { autoAlpha: 1, y: 0, duration: 20 }, T1 + 182);

  /* T2 — strip travels to the jar, the lid pops, the strip drops in */
  tl.to(strip, { motionPath: { path: cubic(...P[1]) }, scale: L.s3, rotation: -9, ease: 'power1.inOut', duration: 100 }, T2)
    .to(stripTilt, { rotationX: 0, rotationY: 0, ease: 'power1.inOut', duration: 100 }, T2)
    .to(strip3d, { rotationY: 360, ease: 'power1.inOut', duration: 100 }, T2)
    .to('#tm1', { strokeDashoffset: 0, ease: 'power1.inOut', duration: 100 }, T2)
    .to([bottle, lid], { y: L.b.y, ease: 'power2.out', duration: 100 }, T2)
    .to(document.body, { backgroundColor: '#FFFFFF', duration: 100 }, T2)
    .to('.atmos', { opacity: 1, duration: 100 }, T2)
    .to('.brand-herbale, .brand-kofeze', { color: '#24338C', duration: 100 }, T2)
    .to(lidImg, { x: L.lidLift.x, y: L.lidLift.y, rotation: L.lidLift.r, ease: 'back.out(1.6)', duration: 28 }, T2 + 62)
    .to('#tr1', { opacity: 0, duration: 30 }, T2 + 105)
    .to(strip, { y: L.dropY, rotation: 0, ease: 'power2.in', duration: 60 }, T2 + 105)
    .to(strip, { autoAlpha: 0, duration: 2 }, T2 + 166)
    .to(lidImg, { x: 0, y: 0, rotation: 0, ease: 'back.out(1.3)', duration: 30 }, T2 + 170)
    .to([bottle, lid], { scale: 1.035, ease: 'power2.out', duration: 6 }, T2 + 196)
    .to([bottle, lid], { scale: 1, ease: 'power2.inOut', duration: 12 }, T2 + 202);

  /* T3 — the full jar glides into the showcase and turns in 3D */
  tl.to([bottle, lid], { motionPath: { path: cubic(...P[2]) }, scale: L.fs, rotation: L.mob ? 4 : 8, ease: 'power1.inOut', duration: 100 }, T3)
    .to(bInners, { rotationY: L.mob ? -10 : -18, ease: 'power1.inOut', duration: 100 }, T3)
    .to('#tm2', { strokeDashoffset: 0, ease: 'power1.inOut', duration: 100 }, T3)
    .to(document.body, { backgroundColor: '#FFFFFF', duration: 100 }, T3)
    .to('#tr2', { opacity: 0, duration: 30 }, T3 + 105)
    .to(fls, { scale: 1, rotation: 0, ease: 'back.out(1.7)', duration: 30, stagger: 8 }, T3 + 70)
    .to(bInners, { rotationY: L.mob ? -4 : -8, ease: 'sine.inOut', duration: 50 }, T3 + 100)
    .set({}, {}, END);

  /* idle wobble of the hero lozenge, only while the hero is in view */
  idle && idle.kill(); idleST && idleST.kill();
  gsap.set(coinIdle, { rotationY: 0, rotationX: 0, y: 0 });
  if (!reduce) {
    idle = gsap.timeline({ repeat: -1, yoyo: true, defaults: { duration: 2.6, ease: 'sine.inOut' } })
      .to(coinIdle, { rotationY: 26, rotationX: -10, y: -14 }, 0);
    idleST = ScrollTrigger.create({
      start: 0, end: () => innerHeight * 0.45,
      onLeave: () => { idle.pause(); gsap.to(coinIdle, { rotationY: 0, rotationX: 0, y: 0, duration: 0.4 }); },
      onEnterBack: () => idle.restart(),
    });
  }
}

/* ---------- hero intro: full-bleed photo shrinks into a card, words scramble in ---------- */
const heroSec = $('#s1'), heroCard = $('.hero-card'), hcImg = $('.hc-img');
let heroL = null, introDone = false;
// hero-orange.jpg: size and the big centre orange (centre + diameter as fractions of the image)
const ORANGE = { w: 3200, h: 2135, x: 0.501, y: 0.451, d: 0.104 };
const HERO_ZOOM = 1.18;
const cardClip = L => `inset(${L.card.t}px ${L.w - L.card.r}px ${L.h - L.card.b}px ${L.card.l}px round 6px)`;
function placeHero(L) {
  heroL = L;
  const c = L.card;
  ['cl', 'cr', 'ct', 'cb'].forEach((k, i) => heroSec.style.setProperty('--' + k, [c.l, c.r, c.t, c.b][i] + 'px'));
  gsap.set(hcImg, { transformOrigin: `${c.cx}px ${c.cy}px` });
  // place the photo so its big orange lands on the card centre (cover-sized, clamped to the viewport)
  const k = Math.max(L.w / ORANGE.w, L.h / ORANGE.h) * 1.15;   // a little extra so the orange can always be centred
  const dw = ORANGE.w * k, dh = ORANGE.h * k;
  const bx = gsap.utils.clamp(L.w - dw, 0, c.cx - ORANGE.x * dw);
  const by = gsap.utils.clamp(L.h - dh, 0, c.cy - ORANGE.y * dh);
  hcImg.style.backgroundSize = `${dw}px ${dh}px`;
  hcImg.style.backgroundPosition = `${bx}px ${by}px`;
  // where the orange ends up once the photo has zoomed in (scale 1.18 around the card centre)
  L.orange = { x: c.cx + (bx + ORANGE.x * dw - c.cx) * HERO_ZOOM, y: c.cy + (by + ORANGE.y * dh - c.cy) * HERO_ZOOM, d: ORANGE.d * dw * HERO_ZOOM };
  gsap.set('.hc-burst', { x: L.orange.x, y: L.orange.y });
  if (introDone) gsap.set(heroCard, { clipPath: cardClip(L) });
}

const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function scramble(el, dur) {
  const txt = el.dataset.t, o = { p: 0 };
  return gsap.to(o, {
    p: 1, duration: dur, ease: 'none',
    onUpdate() {
      const n = Math.floor(o.p * txt.length);
      let out = txt.slice(0, n);
      for (let i = n; i < txt.length; i++) out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      el.textContent = out;
    },
    onComplete() { el.textContent = txt; },
  });
}
function typeOut(el, dur) {
  const txt = el.dataset.t, o = { p: 0 };
  return gsap.to(o, {
    p: 1, duration: dur, ease: 'none',
    onUpdate() { el.textContent = txt.slice(0, Math.round(o.p * txt.length)) + (o.p < 1 ? '▍' : ''); },
    onComplete() { el.textContent = txt; },
  });
}

function intro() {
  const words = $$('.hw-a, .hw-b');
  const ui = $$('.h-tag, .h-ctas, .s1 .scroll-cue');
  const typeEl = $('.h-type');
  if (reduce) {
    introDone = true; placeHero(heroL);
    gsap.set('.hc-title', { autoAlpha: 0 });
    gsap.set(hcImg, { scale: HERO_ZOOM });
    typeEl.textContent = typeEl.dataset.t;
    return;
  }
  gsap.set(heroCard, { clipPath: 'inset(0px 0px 0px 0px round 0px)' });
  gsap.set(hcImg, { scale: 1 });
  gsap.set(words, { autoAlpha: 0, filter: 'blur(14px)', x: (i, el) => el.closest('.hw-l') ? -24 : 24 });
  gsap.set(ui, { autoAlpha: 0, y: 12 });
  typeEl.textContent = '';

  const t = gsap.timeline({ delay: 0.25, onComplete: () => { introDone = true; placeHero(heroL); } });
  // the lozenge waits hidden, exactly over the orange, at the orange's size
  gsap.set(coin, { autoAlpha: 0, scale: heroL.orange.d / heroL.D1 });
  gsap.set('.hc-burst', { autoAlpha: 0, scale: 0.3 });
  t.from('.hc-title', { autoAlpha: 0, y: 40, duration: 0.9, ease: 'power3.out' }, 0.1)
    // the frame closes in from all four edges; the photo pushes in so the scene feels closer
    .to(heroCard, { clipPath: () => cardClip(heroL), duration: 1.6, ease: 'expo.inOut' }, 0.9)
    .to(hcImg, { scale: HERO_ZOOM, duration: 1.6, ease: 'expo.inOut' }, 0.9)
    .to('.hc-title', { autoAlpha: 0, x: -30, duration: 0.6, ease: 'power2.in' }, 1.5);

  // side words: ghosted, blurred and scrambled, then they resolve
  [['.hw-l .hw-a', 0], ['.hw-r .hw-a', 0.12], ['.hw-l .hw-b', 0.32], ['.hw-r .hw-b', 0.44]].forEach(([sel, d]) => {
    const el = $(sel), at = 1.75 + d;
    t.to(el, { autoAlpha: 1, filter: 'blur(0px)', x: 0, duration: 1.1, ease: 'power3.out' }, at)
      .add(scramble(el, 1.0), at);
  });
  t.to(ui, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08 }, 2.1)
    .add(typeOut(typeEl, 1.6), 2.2);

  // once the frame has settled, the orange turns into the lozenge and it grows from small to medium
  const at = 2.6;
  t.to('.hc-burst', { autoAlpha: 1, scale: 1.4, duration: 0.45, ease: 'power2.out' }, at)
    .to('.hc-burst', { autoAlpha: 0, scale: 2.6, duration: 0.9, ease: 'power2.out' }, at + 0.45)
    .to(coin, { autoAlpha: 1, duration: 0.4, ease: 'power1.out' }, at + 0.15)
    .fromTo(coinSpin, { rotationY: -378 }, { rotationY: -18, duration: 1.5, ease: 'power3.out' }, at + 0.15)
    .to(coin, { scale: 1, duration: 1.3, ease: 'back.out(1.4)' }, at + 0.35);
}

/* ---------- copy reveals ---------- */
function reveals() {
  sections.forEach((sec, i) => {
    const items = $$('.eyebrow, h1, h2, .swap-a .lede, .swap-a .chips, .lede:not(.swap-b .lede), .ctas, .feat, .fine', sec)
      .filter((el, idx, arr) => arr.indexOf(el) === idx && !el.closest('.swap-b'));
    gsap.set(items, { autoAlpha: 0, y: 30 });
    if (i === 0) {
      gsap.set(items, { autoAlpha: 1, y: 0 });
      intro();
    } else {
      ScrollTrigger.create({
        trigger: sec, start: 'top 55%',
        onEnter: () => gsap.to(items, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, overwrite: true }),
        onLeaveBack: () => gsap.to(items, { autoAlpha: 0, y: 30, duration: 0.4, overwrite: true }),
      });
    }
  });
}

/* ---------- progress rail + nav highlight ---------- */
function rail() {
  const dots = $$('.progress li'), links = $$('.nav-links a');
  sections.forEach((sec, i) => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 50%', end: 'bottom 50%',
      onToggle: s => { if (s.isActive) { dots.forEach((d, j) => d.classList.toggle('on', j === i)); links.forEach((a, j) => a.classList.toggle('on', j === i)); } },
    });
  });
  dots.forEach((d, i) => d.addEventListener('click', () => lenis.scrollTo(sections[i], { duration: 1.6 })));
}

/* ---------- boot / resize ---------- */
let lastW = innerWidth, lastH = innerHeight;
function rebuild() {
  const p = tl ? tl.scrollTrigger.progress : 0;
  if (tl) { tl.scrollTrigger.kill(); tl.kill(); }
  build();
  ScrollTrigger.refresh();
  tl.progress(p);
}
let rt;
addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => {
    // ignore tiny height changes from mobile URL bars
    if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 120) return;
    lastW = innerWidth; lastH = innerHeight;
    rebuild();
  }, 180);
});

function boot() {
  build();
  reveals();
  rail();
  ScrollTrigger.refresh();
}
const imgs = $$('img').filter(i => !i.complete);
Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; }))).then(() => document.fonts.ready).then(boot);
