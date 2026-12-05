/* Kofeze — scroll-driven 3D product story
   One master GSAP timeline is scrubbed across the whole page.
   1 timeline unit = 1% of viewport height scrolled (so 100 units = one screen). */
gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const coin = $('#coin'), coinSpin = $('.coin-spin'), coin3d = $('#coin3d');
const strip = $('#strip'), stripTilt = $('.strip-tilt'), strip3d = $('.strip3d');
const bottle = $('#bottle'), lid = $('#lid'), lidImg = $('.b-lid');
const bInners = $$('#bottle .b-inner, #lid .b-inner');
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
    f.className = `cface ${back ? 'cface-back' : 'cface-front'}`;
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

  // The travelling lozenge starts at the center of the illustrated drop.
  const artwork = $('.hero-scene');
  const art = artwork.getBoundingClientRect();
  const hero = artwork.closest('.sticky').getBoundingClientRect();
  L.D1 = art.width * 0.44;
  L.c0 = { x: art.left - hero.left + art.width * 0.50, y: art.top - hero.top + art.height * 0.565 };

  // 02 blister strip
  const stripFloor = mob ? Math.min(0.54 * h, 0.95 * h - $('.s2-copy').offsetHeight - 16) : 0.87 * h;
  L.sH = mob ? Math.min(0.39 * h, 0.68 * w / STRIP_AR, Math.max(1, stripFloor - 0.12 * h))
    : Math.min(0.74 * h, 0.28 * w / STRIP_AR);
  L.sW = L.sH * STRIP_AR;
  L.s = { x: (mob ? 0.5 : 0.28) * w, y: stripFloor - L.sH / 2 };
  L.slot = { x: L.s.x + (SLOT.x - 0.5) * L.sW, y: L.s.y + (SLOT.y - 0.5) * L.sH };
  L.coinEnd = (SLOT.d * L.sW) / L.D1;

  // 03 bottle collection
  L.bH = mob ? Math.min(0.36 * h, 0.34 * w * BOTTLE_AR) : Math.min(0.71 * h, 0.17 * w * BOTTLE_AR);
  L.bW = L.bH / BOTTLE_AR;
  L.b = { x: 0.5 * w, y: (mob ? 0.59 : 0.935) * h - L.bH / 2 };
  const bodyTop = L.b.y - L.bH / 2 + BODY_TOP * L.bH;
  L.s3 = (0.56 * L.bW) / L.sW;               // strip scale when it drops in
  const sh = L.sH * L.s3;
  L.pre = { x: L.b.x, y: bodyTop - sh / 2 + sh * 0.26 };   // hovering in the open mouth
  L.dropY = bodyTop + sh / 2 + L.bH * 0.05;                 // fully inside, hidden by the body
  L.lidLift = { x: L.bW * 0.58, y: -(sh * 0.8 + L.bH * 0.04), r: 26 };

  // 04 showcase
  const showcase = $('.s4-scene');
  const sceneHeight = showcase.getBoundingClientRect().height;
  const jarHeight = sceneHeight * (mob ? 0.66 : 0.72);
  L.f = { x: showcase.offsetLeft, y: h - sceneHeight * 0.16 - jarHeight / 2 };
  L.fs = jarHeight / L.bH;
  return L;
}

const cubic = (a, b, c, d) => `M${a.x},${a.y} C${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`;

/* ---------- master timeline ---------- */
let tl;
let snapUnits = [];

function build() {
  document.documentElement.style.setProperty('--vh', `${innerHeight / 100}px`);
  sections.forEach(s => s.style.setProperty('--h', s.dataset.h));
  const L = layout();

  // section start offsets in timeline units
  let acc = 0;
  const start = sections.map(s => { const v = acc; acc += parseFloat(s.dataset.h) * 100; return v; });
  const END = acc - 100;                                    // max scroll
  const T1 = start[1] - 100, T2 = start[2] - 100, T3 = start[3] - 100;
  // where each scene has fully settled: hero, strip, strip copy swapped, strip inside the jar, showcase
  snapUnits = [0, start[1], start[1] + 105, start[2] + 118, END];

  // sizes & exact hero center alignment around L.c0
  gsap.set(coin, { width: L.D1, height: L.D1 });
  buildCoin(L.D1);
  gsap.set(strip, { width: L.sW, height: L.sH });
  gsap.set([bottle, lid], { width: L.bW, height: L.bH });

  // paths for the travelling actors
  const P = [
    [L.c0, { x: L.c0.x - 0.02 * L.w, y: L.c0.y + 0.32 * L.h }, { x: L.slot.x + 0.18 * L.w, y: L.slot.y + 0.3 * L.h }, L.slot],
    [L.s, { x: L.s.x + 0.06 * L.w, y: L.s.y - 0.22 * L.h }, { x: L.pre.x - 0.12 * L.w, y: L.pre.y - 0.2 * L.h }, L.pre],
    [L.b, { x: L.b.x + 0.1 * L.w, y: L.b.y - 0.16 * L.h }, { x: L.f.x - 0.06 * L.w, y: L.f.y - 0.2 * L.h }, L.f],
  ];
  gsap.set('.s2-scene', { opacity: 0 });
  gsap.set('.s2-refl', {
    left: L.s.x - L.sW / 2, top: L.s.y + L.sH / 2,
    width: L.sW, height: L.sH, opacity: 0.5,
  });

  // initial states
  gsap.set([coin, strip, bottle, lid], { xPercent: -50, yPercent: -50, transformOrigin: '50% 50%' });
  gsap.set(coin, { x: L.c0.x, y: L.c0.y, scale: 1, opacity: 0, rotation: 0 });
  gsap.set(coinSpin, { rotationY: -18, rotationX: 12 });
  gsap.set(strip, { x: L.s.x, y: L.s.y + L.h * 0.95, scale: 1, rotation: 0, autoAlpha: 1 });
  gsap.set(stripTilt, { rotationX: 48, rotationY: -28 });
  gsap.set(strip3d, { rotationY: 0 });
  gsap.set([bottle, lid], { x: L.b.x, y: L.b.y + L.h * 1.05, scale: 1, rotation: 0 });
  gsap.set(bInners, { rotationY: 0 });
  gsap.set(lidImg, { x: 0, y: 0, rotation: 0 });
  gsap.set('.swap-a', { autoAlpha: 1, y: 0 });
  gsap.set('.swap-b', { autoAlpha: 0, y: 16 });
  gsap.set(document.body, { backgroundColor: '#fcf2e7' });
  gsap.set('.hero-scene', { opacity: 1 });
  gsap.set('.atmos', { opacity: 1 });

  tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: 'main', start: 'top top', end: 'bottom bottom', scrub: reduce ? true : 0.6, invalidateOnRefresh: false },
  });

  /* T1 — the lozenge leaves the hero and drops into the strip's first pocket */
  tl.to(coin, { opacity: 1, duration: 12 }, T1)
    .to('.hero-scene', { opacity: 0, duration: 20 }, T1)
    .to(coin, { motionPath: { path: cubic(...P[0]) }, scale: L.coinEnd, ease: 'power1.inOut', duration: 100 }, T1)
    .to(coinSpin, { rotationY: 720, rotationX: 0, ease: 'power1.inOut', duration: 100 }, T1)
    .to(strip, { y: L.s.y, ease: 'power2.out', duration: 100 }, T1)
    .to(stripTilt, { rotationX: 0, rotationY: 0, ease: 'power2.out', duration: 100 }, T1)
    .to(document.body, { backgroundColor: '#1A2058', duration: 100 }, T1)
    .to('.atmos', { opacity: 0.12, duration: 100 }, T1)
    .to('.s2-scene', { opacity: 1, ease: 'power1.in', duration: 70 }, T1 + 30)
    // merge: coin melts into the pocket, strip "catches" it
    .to(coin, { opacity: 0, duration: 10 }, T1 + 100)
    .to(strip, { scale: 1.035, ease: 'power2.out', duration: 6 }, T1 + 100)
    .to(strip, { scale: 1, ease: 'power2.inOut', duration: 10 }, T1 + 106)
    // gentle 3D hold, then flip to the printed back
    .to(stripTilt, { rotationY: -16, rotationX: 7, ease: 'sine.inOut', duration: 40 }, T1 + 110)
    .to(strip3d, { rotationY: 180, ease: 'power2.inOut', duration: 60 }, T1 + 150)
    .to('.swap-a', { autoAlpha: 0, y: -16, duration: 20 }, T1 + 158)
    .to('.s2-refl', { opacity: 0, duration: 30 }, T1 + 150)
    .to('.swap-b', { autoAlpha: 1, y: 0, duration: 20 }, T1 + 182);

  /* T2 — strip travels to the jar, the lid pops, the strip drops in */
  tl.to(strip, { motionPath: { path: cubic(...P[1]) }, scale: L.s3, rotation: -9, ease: 'power1.inOut', duration: 100 }, T2)
    .to(stripTilt, { rotationX: 0, rotationY: 0, ease: 'power1.inOut', duration: 100 }, T2)
    .to(strip3d, { rotationY: 360, ease: 'power1.inOut', duration: 100 }, T2)
    .to([bottle, lid], { y: L.b.y, ease: 'power2.out', duration: 100 }, T2)
    .to(document.body, { backgroundColor: '#FFFFFF', duration: 100 }, T2)
    .to('.atmos', { opacity: 1, duration: 100 }, T2)
    .to(lidImg, { x: L.lidLift.x, y: L.lidLift.y, rotation: L.lidLift.r, ease: 'back.out(1.6)', duration: 28 }, T2 + 62)
    .to(strip, { y: L.dropY, rotation: 0, ease: 'power2.in', duration: 60 }, T2 + 105)
    .to(strip, { autoAlpha: 0, duration: 2 }, T2 + 166)
    .to(lidImg, { x: 0, y: 0, rotation: 0, ease: 'back.out(1.3)', duration: 30 }, T2 + 170)
    .to([bottle, lid], { scale: 1.035, ease: 'power2.out', duration: 6 }, T2 + 196)
    .to([bottle, lid], { scale: 1, ease: 'power2.inOut', duration: 12 }, T2 + 202);

  /* T3 — the full jar glides into the showcase and turns in 3D */
  tl.to([bottle, lid], { motionPath: { path: cubic(...P[2]) }, scale: L.fs, rotation: L.mob ? 4 : 8, ease: 'power1.inOut', duration: 100 }, T3)
    .to(bInners, { rotationY: L.mob ? -10 : -18, ease: 'power1.inOut', duration: 100 }, T3)
    .to(document.body, { backgroundColor: '#142660', duration: 100 }, T3)
    .to(bInners, { rotationY: L.mob ? -4 : -8, ease: 'sine.inOut', duration: 50 }, T3 + 100)
    .set({}, {}, END);

}

function heroIntro() {
  if (reduce || window.scrollY > innerHeight * 0.25) return;

  const lines = $$('.hero-copy .h1-line');
  const eyebrow = $('.hero-copy .eyebrow');
  const details = $$('.hero-copy .lede, .hero-copy .ctas');
  gsap.timeline()
    .from(eyebrow, { autoAlpha: 0, y: 12, duration: 0.45, ease: 'power3.out' }, 0)
    .from(lines, { yPercent: 112, duration: 0.72, ease: 'power3.out', stagger: 0.08 }, 0.08)
    .from(details, { autoAlpha: 0, y: 16, duration: 0.5, ease: 'power3.out', stagger: 0.08 }, 0.34);
}

/* ---------- copy reveals ---------- */
function reveals() {
  sections.forEach((sec, i) => {
    if (i === 0) {
      heroIntro();
      return;
    }
    const items = $$('.eyebrow, h1, h2, .swap-a .lede, .swap-a .chips, .lede:not(.swap-b .lede), .ctas, .feat, .fine', sec)
      .filter((el, idx, arr) => arr.indexOf(el) === idx && !el.closest('.swap-b'));
    gsap.set(items, { autoAlpha: 0, y: 30 });
    ScrollTrigger.create({
      trigger: sec, start: 'top 55%',
      onEnter: () => gsap.to(items, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, overwrite: true }),
      onLeaveBack: () => gsap.to(items, { autoAlpha: 0, y: 30, duration: 0.4, overwrite: true }),
    });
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

/* ---------- section snapping ----------
   When the wheel/trackpad stops between two resting points, glide on to the next one
   in the direction you were scrolling, so every gesture lands on a finished section. */
function snapping() {
  if (reduce) return;
  let t, busy = false;
  lenis.on('scroll', e => {
    if (busy) return;
    clearTimeout(t);
    const dir = e.direction;
    t = setTimeout(() => {
      const y = lenis.scroll, vh = parseFloat(document.documentElement.style.getPropertyValue('--vh')) || innerHeight / 100;
      const pts = snapUnits.map(u => Math.min(u * vh, lenis.limit));
      if (pts.some(p => Math.abs(p - y) < 6)) return;
      const i = pts.findIndex((p, k) => k < pts.length - 1 && y > p && y < pts[k + 1]);
      if (i < 0) return;
      const target = dir > 0 ? pts[i + 1] : dir < 0 ? pts[i] : (y - pts[i] < pts[i + 1] - y ? pts[i] : pts[i + 1]);
      busy = true;
      lenis.scrollTo(target, { duration: 1.1, easing: x => 1 - Math.pow(1 - x, 3), onComplete: () => { busy = false; } });
      setTimeout(() => { busy = false; }, 1600);   // safety if onComplete never fires
    }, 140);
  });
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
  snapping();
  ScrollTrigger.refresh();
}
const imgs = $$('img').filter(i => !i.complete);
Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; }))).then(() => document.fonts.ready).then(boot);
