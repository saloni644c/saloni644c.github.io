// fractal.js — living recursive fractal background
(function () {
  const canvas = document.getElementById('fractal');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);
  let time = 0, scrollY = 0, scrollTarget = 0;
  let mouse = { x: -9999, y: -9999, active: false, lastMove: 0 };
  let pulses = [];
  const MODES = ['tree', 'radial', 'web'];
  let modeIndex = 0, modeBlend = 0, modeTimer = 0;

  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('scroll', () => { scrollTarget = window.scrollY; }, { passive: true });
  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    mouse.active = true; mouse.lastMove = performance.now();
  });
  window.addEventListener('mouseleave', () => { mouse.active = false; });
  window.addEventListener('click', (e) => {
    pulses.push({ x: e.clientX, y: e.clientY, r: 0, life: 1 });
    if (pulses.length > 6) pulses.shift();
  });
  window.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t) pulses.push({ x: t.clientX, y: t.clientY, r: 0, life: 1 });
  }, { passive: true });

  // smooth noise for organic variation
  function noise(t, seed) {
    return Math.sin(t * 0.7 + seed) * 0.5 +
           Math.sin(t * 1.3 + seed * 2.1) * 0.3 +
           Math.sin(t * 2.9 + seed * 3.7) * 0.2;
  }

  const PALETTE = {
    branch: 'rgba(70, 120, 190, ',
    active: 'rgba(70, 224, 255, ',
    particle: 'rgba(190, 225, 255, '
  };

  // Recursive branch renderer. Each branch is drawn; children recurse.
  // mode 0 = tree, 1 = radial, 2 = web. Blend influences angles and spread.
  function drawBranch(x, y, angle, length, depth, maxDepth, t, mode, proximity, pulseBoost) {
    if (depth > maxDepth || length < 2) return;

    // time-varying angle perturbation
    const delta = noise(t * 0.3, depth * 1.7) * 0.14;
    const a = angle + delta;

    const x2 = x + Math.cos(a) * length;
    const y2 = y + Math.sin(a) * length;

    // mouse bending: branches within radius deflect toward cursor
    let bendX = 0, bendY = 0;
    if (mouse.active && depth < maxDepth - 2) {
      const dx = mouse.x - x2, dy = mouse.y - y2;
      const d2 = dx * dx + dy * dy;
      const R = 220;
      if (d2 < R * R) {
        const d = Math.sqrt(d2) || 1;
        const f = (1 - d / R) * 0.4;
        bendX = (dx / d) * f * 14;
        bendY = (dy / d) * f * 14;
      }
    }

    // pulse influence: branches near an expanding pulse grow longer
    let pulseLen = 0;
    for (const p of pulses) {
      const dx = p.x - x2, dy = p.y - y2;
      const d = Math.sqrt(dx * dx + dy * dy);
      const band = Math.abs(d - p.r);
      if (band < 40) pulseLen += (1 - band / 40) * p.life * 12;
    }

    const L = length * (1 + pulseLen * 0.01);

    // color: base branch vs active tip
    const isTip = depth >= maxDepth - 2;
    const baseAlpha = 0.22 + proximity * 0.35 + pulseBoost * 0.3;
    const col = isTip ? PALETTE.active : PALETTE.branch;
    const alpha = Math.min(0.85, baseAlpha);

    ctx.strokeStyle = col + alpha.toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.4, (maxDepth - depth) * 0.28);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2 + bendX, y2 + bendY);
    ctx.stroke();

    // children
    const spread = mode === 2 ? 0.9 : mode === 1 ? 1.5 : 0.55;
    const baseAngle = mode === 1
      ? a + Math.PI * 2 / 3 + delta
      : a + spread * 0.5 + delta;
    const secondAngle = mode === 1
      ? a - Math.PI * 2 / 3 - delta
      : a - spread * 0.5 - delta;

    const ratio = 0.68 + noise(t * 0.2, depth) * 0.06;
    const nx = x2 + bendX, ny = y2 + bendY;

    drawBranch(nx, ny, baseAngle, L * ratio, depth + 1, maxDepth, t, mode, proximity * 0.92, pulseBoost * 0.95);
    drawBranch(nx, ny, secondAngle, L * ratio, depth + 1, maxDepth, t, mode, proximity * 0.92, pulseBoost * 0.95);
  }

  function drawParticles(t) {
    // particles travel along a few virtual branches from root
    const rootX = W * 0.72, rootY = H * 0.5;
    for (let i = 0; i < 7; i++) {
      const phase = (t * 0.15 + i * 0.9) % 1;
      const ang = -1.2 + i * 0.4 + noise(t * 0.2, i) * 0.3;
      const dist = phase * (Math.min(W, H) * 0.5);
      const x = rootX + Math.cos(ang) * dist;
      const y = rootY + Math.sin(ang) * dist;
      const alpha = (1 - phase) * 0.7;
      ctx.fillStyle = PALETTE.particle + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(now) {
    if (!reduced) {
      time += 0.0035;
      scrollY += (scrollTarget - scrollY) * 0.08;

      // mode morphing every ~14s
      modeTimer += 0.0035;
      if (modeTimer > 0.9) {
        modeTimer = 0;
        modeIndex = (modeIndex + 1) % MODES.length;
      }
      modeBlend = (modeBlend + 0.004) % 1;
    }

    ctx.clearRect(0, 0, W, H);

    // subtle parallax: structure shifts with scroll
    const parallaxY = scrollY * 0.05;
    const scale = 1 + Math.sin(time * 0.4) * 0.02 + scrollY * 0.0001;

    // pulses expand and fade
    for (const p of pulses) {
      if (!reduced) { p.r += 3.2; p.life -= 0.012; }
    }
    pulses = pulses.filter(p => p.life > 0);

    // root sits on the right side of the screen
    const rootX = W * 0.72;
    const rootY = H * 0.5 + parallaxY;

    const mode = modeIndex;
    const baseAngle = -Math.PI / 2 + noise(time, 1) * 0.15;

    // proximity factor near mouse for global brightening
    let prox = 0;
    if (mouse.active) {
      const dx = mouse.x - rootX, dy = mouse.y - rootY;
      const d = Math.sqrt(dx * dx + dy * dy);
      prox = Math.max(0, 1 - d / (Math.min(W, H) * 0.7));
      if (now - mouse.lastMove > 1500) prox *= 0.4;
    }

    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.scale(scale, scale);
    ctx.translate(-rootX, -rootY);

    const pulseBoost = pulses.reduce((m, p) => Math.max(m, p.life), 0);

    // two main branches off the root
    drawBranch(rootX, rootY, baseAngle, Math.min(W, H) * 0.16, 0, 7, time, mode, prox, pulseBoost);
    drawBranch(rootX, rootY, baseAngle + Math.PI * 0.6, Math.min(W, H) * 0.13, 0, 7, time, mode, prox, pulseBoost);

    ctx.restore();

    drawParticles(time);

    if (!reduced) requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  // expose a manual re-render for reduced motion
  if (reduced) {
    setTimeout(() => frame(0), 100);
  }
})();