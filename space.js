/* =====================================================================
   space.js — the animated space background
   - a starfield
   - constellations that draw themselves as each section scrolls in
   - asteroids that drift, bounce off each other, and can be grabbed and flung
   - a little ship that flies down a route on the right as you scroll
   Everything is drawn on one canvas that sits behind the page content.
   ===================================================================== */
(() => {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- canvas setup ----------
  const canvas = document.createElement('canvas');
  canvas.id = 'space';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;

  // ---------- stars ----------
  let stars = [];
  function makeStars() {
    const count = Math.round((W * H) / 5000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() < 0.9 ? Math.random() * 1.1 + 0.3 : Math.random() * 1.2 + 1.2,
      depth: Math.random() * 0.12 + 0.02,        // how much it moves when you scroll
      twinkle: Math.random() * Math.PI * 2,
    }));
  }

  // ---------- constellations ----------
  // Each shape is points in a 0..1 box, and lines joining point numbers in drawing order.
  const SHAPES = {
    rocket: {
      pts: [[.5,0],[.62,.18],[.64,.55],[.82,.75],[.62,.7],[.56,.86],[.44,.86],[.38,.7],[.18,.75],[.36,.55],[.38,.18]],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,0]],
    },
    controller: {
      pts: [[.12,.38],[.3,.22],[.7,.22],[.88,.38],[.95,.75],[.8,.85],[.65,.62],[.35,.62],[.2,.85],[.05,.75],
            [.24,.42],[.32,.42],[.72,.36],[.78,.48]],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,0],[10,11],[12,13]],
    },
    satellite: {
      pts: [[.4,.38],[.6,.38],[.6,.62],[.4,.62],
            [.04,.4],[.3,.4],[.3,.6],[.04,.6],
            [.7,.4],[.96,.4],[.96,.6],[.7,.6],
            [.5,.14],[.64,.05]],
      lines: [[0,1],[1,2],[2,3],[3,0],[0,5],[5,4],[4,7],[7,6],[6,5],[1,8],[8,9],[9,10],[10,11],[11,8],[0,12],[1,12],[12,13]],
    },
  };
  const PLAN = [ // which section gets which constellation
    { sel: '#about', shape: 'rocket', name: 'The Rocket' },
    { sel: '#projects', shape: 'controller', name: 'The Controller' },
    { sel: '#contact', shape: 'satellite', name: 'The Satellite' },
  ];
  let constellations = [];
  function placeConstellations() {
    const main = document.querySelector('main');
    // where the text actually starts (main's left edge + its padding)
    const contentLeft = main ? main.getBoundingClientRect().left + parseFloat(getComputedStyle(main).paddingLeft) : 0;
    const roomy = contentLeft > 200;               // wide screen: sit in the empty left margin
    const size = roomy ? Math.min(190, contentLeft - 40) : Math.min(170, W * 0.4);
    constellations = PLAN.map(p => {
      const el = document.querySelector(p.sel);
      if (!el) return null;
      const top = el.getBoundingClientRect().top + scrollY;
      return {
        ...p, size,
        x: roomy ? (contentLeft - size) / 2 : W - size - 70,
        y: top + 10,                               // page position (scrolls with the page)
        alpha: roomy ? 0.85 : 0.3,                 // fainter when it sits behind text
        sectionTop: top,
      };
    }).filter(Boolean);
  }

  function drawConstellation(c) {
    const yOnScreen = c.y - scrollY;
    if (yOnScreen > H + 50 || yOnScreen + c.size < -50) return;
    // 0 → nothing drawn, 1 → fully drawn. Starts when the section is a bit into view.
    let t = (H * 0.85 - (c.sectionTop - scrollY)) / (H * 0.5);
    if (reduceMotion) t = 1;
    t = Math.max(0, Math.min(1, t));
    const shape = SHAPES[c.shape];
    const P = shape.pts.map(([px, py]) => [c.x + px * c.size, yOnScreen + py * c.size * 0.9]);
    const total = shape.lines.length;
    const progress = t * total;
    ctx.save();
    ctx.globalAlpha = c.alpha;
    ctx.strokeStyle = 'rgba(91,192,235,.55)';
    ctx.lineWidth = 1.2;
    const lit = new Set();
    shape.lines.forEach(([a, b], i) => {
      const amount = Math.max(0, Math.min(1, progress - i));
      if (amount <= 0) return;
      lit.add(a);
      if (amount >= 1) lit.add(b);
      const [x1, y1] = P[a], [x2, y2] = P[b];
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (x2 - x1) * amount, y1 + (y2 - y1) * amount);
      ctx.stroke();
    });
    lit.forEach(i => {
      const [x, y] = P[i];
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 7);
      glow.addColorStop(0, 'rgba(255,240,200,.9)');
      glow.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
    });
    if (t >= 1) {
      ctx.fillStyle = 'rgba(169,180,204,.8)';
      ctx.font = '12px "Atkinson Hyperlegible", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.name, c.x + c.size / 2, yOnScreen + c.size * 0.9 + 22);
    }
    ctx.restore();
  }

  // ---------- asteroids ----------
  let asteroids = [];
  function makeAsteroid() {
    const r = 16 + Math.random() * 22;
    const sides = 9 + Math.floor(Math.random() * 4);
    return {
      x: r + Math.random() * (W - 2 * r),
      y: r + Math.random() * (H - 2 * r),
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      r, angle: Math.random() * 6, spin: (Math.random() - 0.5) * 0.01,
      shape: Array.from({ length: sides }, () => 0.72 + Math.random() * 0.32), // bumpy outline
      craters: Array.from({ length: 3 }, () => ({ a: Math.random() * 6, d: Math.random() * 0.5, s: 0.12 + Math.random() * 0.12 })),
      mass: r * r,
    };
  }
  function makeAsteroids() {
    const n = W < 700 ? 4 : 7;
    asteroids = [];
    for (let tries = 0; asteroids.length < n && tries < 200; tries++) {
      const a = makeAsteroid();
      if (asteroids.every(b => Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 20)) asteroids.push(a);
    }
  }

  function drawAsteroid(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle);
    ctx.beginPath();
    a.shape.forEach((k, i) => {
      const ang = (i / a.shape.length) * Math.PI * 2;
      const px = Math.cos(ang) * a.r * k, py = Math.sin(ang) * a.r * k;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.closePath();
    const fill = ctx.createLinearGradient(-a.r, -a.r, a.r, a.r);
    fill.addColorStop(0, a === held ? '#8a7a5a' : '#5d6880');
    fill.addColorStop(1, '#2a3350');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = a === held ? 'rgba(255,200,87,.9)' : 'rgba(169,180,204,.35)';
    ctx.lineWidth = a === held ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,33,61,.45)';
    a.craters.forEach(c => {
      ctx.beginPath();
      ctx.arc(Math.cos(c.a) * a.r * c.d, Math.sin(c.a) * a.r * c.d, a.r * c.s, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function moveAsteroids(dt) {
    const maxSpeed = 30;
    asteroids.forEach(a => {
      if (a === held) return;
      a.x += a.vx * dt; a.y += a.vy * dt;
      a.angle += a.spin * dt;
      // gentle drag so flung rocks slow down to a lazy drift again
      const speed = Math.hypot(a.vx, a.vy);
      if (speed > 0.4) { a.vx *= 0.992; a.vy *= 0.992; }
      if (speed > maxSpeed) { a.vx *= maxSpeed / speed; a.vy *= maxSpeed / speed; }
      // bounce off the edges of the screen
      if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx); }
      if (a.x > W - a.r) { a.x = W - a.r; a.vx = -Math.abs(a.vx); }
      if (a.y < a.r) { a.y = a.r; a.vy = Math.abs(a.vy); }
      if (a.y > H - a.r) { a.y = H - a.r; a.vy = -Math.abs(a.vy); }
    });
    // bounce off each other (elastic collision between two circles)
    for (let i = 0; i < asteroids.length; i++) {
      for (let j = i + 1; j < asteroids.length; j++) {
        const a = asteroids[i], b = asteroids[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy), minDist = (a.r + b.r) * 0.88;
        if (dist === 0 || dist >= minDist) continue;
        const nx = dx / dist, ny = dy / dist;
        // push them apart so they don't overlap
        const overlap = minDist - dist;
        const aFixed = a === held, bFixed = b === held;
        const share = aFixed ? 0 : bFixed ? 1 : b.mass / (a.mass + b.mass);
        a.x -= nx * overlap * share; a.y -= ny * overlap * share;
        b.x += nx * overlap * (1 - share); b.y += ny * overlap * (1 - share);
        // swap momentum along the line between their centres
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel > 0) continue; // already moving apart
        const ma = aFixed ? 1e9 : a.mass, mb = bFixed ? 1e9 : b.mass;
        const impulse = (-2 * rel) / (1 / ma + 1 / mb);
        if (!aFixed) { a.vx -= (impulse / ma) * nx; a.vy -= (impulse / ma) * ny; a.spin -= rel * 0.002; }
        if (!bFixed) { b.vx += (impulse / mb) * nx; b.vy += (impulse / mb) * ny; b.spin += rel * 0.002; }
      }
    }
  }

  // ---------- grabbing and flinging ----------
  let held = null, grabDX = 0, grabDY = 0, trail = [];
  const NOT_GRABBABLE = 'a, button, video, input, textarea, select, .tile, .facts, .showreel, .sidebar, .route';
  function asteroidAt(x, y) {
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      if (Math.hypot(x - a.x, y - a.y) < a.r) return a;
    }
    return null;
  }
  function canGrab(e) {
    return !(e.target instanceof Element && e.target.closest(NOT_GRABBABLE)) && asteroidAt(e.clientX, e.clientY);
  }
  addEventListener('pointerdown', e => {
    const a = canGrab(e);
    if (!a) return;
    e.preventDefault();               // stop text from being selected while dragging
    held = a; grabDX = a.x - e.clientX; grabDY = a.y - e.clientY;
    trail = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
    document.documentElement.classList.add('dragging-rock');
  });
  addEventListener('pointermove', e => {
    if (held) {
      held.x = e.clientX + grabDX; held.y = e.clientY + grabDY;
      trail.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (trail.length > 6) trail.shift();
    } else if (e.pointerType === 'mouse') {
      document.documentElement.classList.toggle('over-rock', !!canGrab(e));
    }
  });
  function release() {
    if (!held) return;
    // throw speed = how far the pointer moved over the last few moments
    const first = trail[0], last = trail[trail.length - 1];
    const ms = Math.max(16, last.t - first.t);
    held.vx = ((last.x - first.x) / ms) * 16;
    held.vy = ((last.y - first.y) / ms) * 16;
    held.spin = (Math.random() - 0.5) * 0.08;
    held = null;
    document.documentElement.classList.remove('dragging-rock');
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // on phones, stop the page scrolling when your finger is on a rock
  addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (t && !(e.target instanceof Element && e.target.closest(NOT_GRABBABLE)) && asteroidAt(t.clientX, t.clientY)) e.preventDefault();
  }, { passive: false });

  // ---------- the ship's route (right side) ----------
  const STOPS = [
    { sel: '.showreel.hero', label: 'Launch pad', kind: 'pad' },
    { sel: '#about', label: 'Home planet', kind: 'home' },
    { sel: '#projects', label: 'Asteroid belt', kind: 'belt' },
    { sel: '#contact', label: 'Space station', kind: 'station' },
  ].filter(s => document.querySelector(s.sel));
  let route = null, ship = null, stopEls = [];
  if (STOPS.length >= 3) {
    route = document.createElement('nav');
    route.className = 'route';
    route.setAttribute('aria-label', 'Page map');
    route.innerHTML = '<div class="route-line"><div class="route-done"></div></div>' +
      STOPS.map(s => `<a class="stop ${s.kind}" href="${s.sel.startsWith('#') ? s.sel : '#top'}"><span class="planet"></span><span class="label">${s.label}</span></a>`).join('') +
      `<div class="ship" aria-hidden="true"><svg viewBox="0 -8 24 44" width="22" height="40">
         <path class="flame" d="M8 4 L12 -6 L16 4 Z" fill="#ff8a3d"/>
         <path d="M12 34 C6 26 6 14 7 6 L17 6 C18 14 18 26 12 34 Z" fill="#EEF1F7"/>
         <circle cx="12" cy="20" r="3" fill="#5BC0EB"/>
         <path d="M7 10 L1 4 L2 14 L7 16 Z M17 10 L23 4 L22 14 L17 16 Z" fill="#FFC857"/>
       </svg></div>`;
    document.body.appendChild(route);
    ship = route.querySelector('.ship');
    stopEls = [...route.querySelectorAll('.stop')];
    if (!document.getElementById('top')) document.body.id = 'top';
  }
  let stopFractions = [];
  function placeStops() {
    if (!route) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - H);
    stopFractions = STOPS.map(s => {
      const top = document.querySelector(s.sel).getBoundingClientRect().top + scrollY;
      return Math.min(1, Math.max(0, (top - H * 0.25) / maxScroll));
    });
    stopFractions[0] = 0;
    stopEls.forEach((el, i) => (el.style.top = stopFractions[i] * 100 + '%'));
  }
  let shipShown = 0, lastScroll = scrollY, thrust = 0;
  function updateShip(dt) {
    if (!route) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - H);
    const target = Math.min(1, scrollY / maxScroll);
    shipShown = reduceMotion ? target : shipShown + (target - shipShown) * Math.min(1, 0.12 * dt);
    ship.style.top = shipShown * 100 + '%';
    route.querySelector('.route-done').style.height = shipShown * 100 + '%';
    // flame burns while moving, and the ship faces the way it's going
    const moved = scrollY - lastScroll;
    lastScroll = scrollY;
    thrust = Math.max(thrust * 0.9, Math.min(1, Math.abs(moved) / 20));
    ship.style.setProperty('--thrust', thrust.toFixed(2));
    if (Math.abs(moved) > 1) ship.classList.toggle('up', moved < 0);
    // light up the stop you're at
    let current = 0;
    stopFractions.forEach((f, i) => { if (shipShown >= f - 0.02) current = i; });
    stopEls.forEach((el, i) => el.classList.toggle('here', i === current));
  }

  // ---------- main loop ----------
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    makeStars();
    if (!asteroids.length) makeAsteroids();
    asteroids.forEach(a => { a.x = Math.min(a.x, W - a.r); a.y = Math.min(a.y, H - a.r); });
    placeConstellations();
    placeStops();
  }
  addEventListener('resize', resize);
  addEventListener('load', () => { placeConstellations(); placeStops(); }); // images change the layout

  let last = performance.now(), time = 0;
  function frame(now) {
    const dt = Math.min(3, (now - last) / 16.67); // 1 = one 60fps frame
    last = now; time += dt;
    ctx.clearRect(0, 0, W, H);
    // stars drift a little when you scroll, for depth
    stars.forEach(s => {
      const y = (((s.y - scrollY * s.depth) % H) + H) % H;
      const tw = reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(time * 0.03 + s.twinkle);
      ctx.globalAlpha = tw * (s.r > 1.2 ? 0.9 : 0.6);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(s.x, y, s.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    constellations.forEach(drawConstellation);
    if (!reduceMotion || held) moveAsteroids(reduceMotion ? 0 : dt);
    asteroids.forEach(drawAsteroid);
    updateShip(dt);
    requestAnimationFrame(frame);
  }
  resize();
  requestAnimationFrame(frame);
})();
