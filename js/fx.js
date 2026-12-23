// Unified Canvas Visual Effects Engine:
// 1. Ambient atmospheric background particles (sunlit golden motes, bamboo leaves, night fireflies)
// 2. Gameplay juice: magnetic snap shockwaves, colored sparkles, floating score/feedback popups,
//    and grand Tangram geometric confetti fireworks!

const CONFETTI_COLORS = [
  '#D64933', '#E89B3C', '#2E8B6E', '#3A668C', '#D96B78', '#7D528C', '#F2C14E',
];

export class AmbientScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.theme = 'timber'; // 'timber' | 'ceramic' | 'frosted' | 'slate'
    this.particles = [];
    this.raf = null;
    this.paused = false;
    this.lastDraw = 0;
    this.w = 0;
    this.h = 0;

    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this._seedParticles();
      this._loop(0);
    }
  }

  setPaused(flag) {
    const next = Boolean(flag);
    if (this.paused === next) return;
    this.paused = next;
    if (this.paused) {
      if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = null;
      }
      if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
    } else if (!this.raf) {
      this.lastDraw = 0;
      this.raf = requestAnimationFrame((t) => this._loop(t));
    }
  }

  setTheme(themeKey) {
    this.theme = themeKey;
    this._seedParticles();
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _seedParticles() {
    this.particles = [];
    const count = this.theme === 'slate' ? 28 : this.theme === 'frosted' ? 18 : 24;
    for (let i = 0; i < count; i++) {
      this.particles.push(this._createParticle(true));
    }
  }

  _createParticle(randomPos = false) {
    const w = this.w || 1280;
    const h = this.h || 800;
    if (this.theme === 'slate') {
      // Quiet warm dust / fireflies under a warm desk lamp
      return {
        kind: 'firefly',
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.24,
        vy: -0.08 - Math.random() * 0.16,
        size: 1.8 + Math.random() * 2.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.02 + Math.random() * 0.022,
        alpha: 0.28 + Math.random() * 0.42,
      };
    }
    if (this.theme === 'ceramic') {
      // Serene floating mist motes & subtle celadon specks
      return {
        kind: 'mote',
        color: '#8EAFA6',
        x: Math.random() * w,
        y: randomPos ? Math.random() * h : h + 20,
        vx: 0.14 + Math.random() * 0.18,
        vy: -0.06 - Math.random() * 0.12,
        size: 1.6 + Math.random() * 2.8,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.20,
      };
    }
    if (this.theme === 'frosted') {
      // Ultra-minimal soft studio light motes
      return {
        kind: 'mote',
        color: '#C7A994',
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.14,
        vy: -0.05 - Math.random() * 0.10,
        size: 1.5 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.10 + Math.random() * 0.16,
      };
    }
    // Timber: warm sunlit workshop motes
    return {
      kind: 'mote',
      color: '#D4A56A',
      x: Math.random() * w,
      y: randomPos ? Math.random() * h : -20,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -0.05 - Math.random() * 0.14,
      size: 1.6 + Math.random() * 2.6,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.14 + Math.random() * 0.22,
    };
  }

  _loop(now = 0) {
    if (!this.ctx || this.paused) {
      this.raf = null;
      return;
    }
    // Gentle 24fps ambient drift is indistinguishable for slow dust motes and cuts GPU cost by 60%+
    if (now - this.lastDraw < 42) {
      this.raf = requestAnimationFrame((t) => this._loop(t));
      return;
    }
    this.lastDraw = now;
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    ctx.clearRect(0, 0, w, h);

    // Subtle soft window light from top-left
    if (this.theme !== 'slate') {
      const ray = ctx.createRadialGradient(w * 0.14, h * 0.08, 30, w * 0.24, h * 0.22, w * 0.72);
      ray.addColorStop(0, 'rgba(255, 253, 246, 0.34)');
      ray.addColorStop(0.55, 'rgba(255, 253, 246, 0.06)');
      ray.addColorStop(1, 'rgba(255, 253, 246, 0)');
      ctx.fillStyle = ray;
      ctx.fillRect(0, 0, w, h);
    } else {
      const glow = ctx.createRadialGradient(w * 0.18, h * 0.12, 20, w * 0.18, h * 0.12, w * 0.58);
      glow.addColorStop(0, 'rgba(240, 198, 134, 0.11)');
      glow.addColorStop(1, 'rgba(240, 198, 134, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    for (const p of this.particles) {
      p.phase += p.speed || 0.015;
      p.x += p.vx + Math.sin(p.phase) * 0.16;
      p.y += p.vy;

      if (p.x > w + 30) p.x = -20;
      if (p.x < -30) p.x = w + 20;
      if (p.y > h + 30) p.y = -20;
      if (p.y < -30) p.y = h + 20;

      ctx.save();
      if (p.kind === 'mote') {
        const pulse = 0.55 + 0.45 * Math.sin(p.phase * 1.2);
        ctx.globalAlpha = p.alpha * pulse;
        ctx.fillStyle = p.color || '#D4A56A';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'firefly') {
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase * 1.6));
        ctx.globalAlpha = p.alpha * pulse;
        const g = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, p.size * 3.4);
        g.addColorStop(0, '#FFE9B3');
        g.addColorStop(0.45, 'rgba(235, 196, 112, 0.32)');
        g.addColorStop(1, 'rgba(235, 196, 112, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    this.raf = requestAnimationFrame((t) => this._loop(t));
  }
}

export class BoardFx {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.ripples = [];
    this.sparks = [];
    this.texts = [];
    this.confetti = [];
    this.running = false;
    this.w = 0;
    this.h = 0;

    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _ensureLoop() {
    if (this.running || !this.ctx) return;
    this.resize();
    this.running = true;
    requestAnimationFrame(() => this._tick());
  }

  /** Crisp magnetic snap shockwave + colored wood/gold sparkles */
  burstSnap(x, y, color = '#E8A838', strong = false) {
    this.ripples.push({
      x,
      y,
      r: 8,
      maxR: strong ? 74 : 46,
      alpha: strong ? 0.9 : 0.65,
      color: strong ? '#F2B830' : color,
      lineWidth: strong ? 3.5 : 2.2,
    });

    const count = strong ? 22 : 12;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = (strong ? 2.6 : 1.7) + Math.random() * (strong ? 3.8 : 2.2);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.6,
        size: (strong ? 4.5 : 3.2) + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: i % 2 === 0 ? '#FFD166' : color,
        alpha: 1,
        decay: 0.028 + Math.random() * 0.02,
      });
    }
    this._ensureLoop();
  }

  /** Floating juicy callout text (e.g. "完美嵌入! +100") */
  spawnText(x, y, text, color = '#D64933') {
    this.texts.push({
      x,
      y,
      vy: -1.15,
      text,
      color,
      alpha: 1,
      scale: 0.65,
      age: 0,
    });
    this._ensureLoop();
  }

  /** Grand Tangram geometric confetti fireworks on level completion */
  launchVictoryConfetti() {
    this.resize();
    const W = this.w || 900;
    const H = this.h || 650;

    // Two side cannons + center burst
    const origins = [
      { ox: W * 0.22, oy: H * 0.58, baseAng: -Math.PI * 0.36 },
      { ox: W * 0.78, oy: H * 0.58, baseAng: -Math.PI * 0.64 },
      { ox: W * 0.5, oy: H * 0.45, baseAng: -Math.PI * 0.5 },
    ];

    for (let i = 0; i < 120; i++) {
      const o = origins[i % origins.length];
      const angle = o.baseAng + (Math.random() - 0.5) * 1.25;
      const speed = 5.5 + Math.random() * 10.5;
      this.confetti.push({
        x: o.ox + (Math.random() - 0.5) * 30,
        y: o.oy + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 6 + Math.random() * 9,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        shape: i % 3,
        alpha: 1,
        life: 0,
      });
    }

    // Center golden shockwave
    this.ripples.push({
      x: W * 0.5,
      y: H * 0.5,
      r: 18,
      maxR: Math.min(W, H) * 0.46,
      alpha: 0.85,
      color: '#F2B830',
      lineWidth: 4.5,
    });

    this._ensureLoop();
  }

  _tick() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    // 1. Ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += (rp.maxR - rp.r) * 0.16 + 1.1;
      rp.alpha *= 0.91;
      if (rp.alpha < 0.02 || rp.r >= rp.maxR) {
        this.ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = rp.alpha;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.lineWidth;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.12;
      s.vx *= 0.95;
      s.rot += s.vrot;
      s.alpha -= s.decay;
      if (s.alpha <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(0, -s.size);
      ctx.lineTo(s.size * 0.72, s.size * 0.65);
      ctx.lineTo(-s.size * 0.72, s.size * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.life++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.21;
      p.vx *= 0.985;
      p.rot += p.vrot;
      if (p.life > 65) p.alpha -= 0.018;
      if (p.alpha <= 0 || p.y > this.h + 50) {
        this.confetti.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (p.shape === 0) {
        ctx.moveTo(0, -p.size * 0.6);
        ctx.lineTo(p.size * 0.65, p.size * 0.55);
        ctx.lineTo(-p.size * 0.65, p.size * 0.55);
      } else if (p.shape === 1) {
        ctx.moveTo(0, -p.size * 0.6);
        ctx.lineTo(p.size * 0.6, 0);
        ctx.lineTo(0, p.size * 0.6);
        ctx.lineTo(-p.size * 0.6, 0);
      } else {
        ctx.moveTo(-p.size * 0.5, -p.size * 0.35);
        ctx.lineTo(p.size * 0.7, -p.size * 0.35);
        ctx.lineTo(p.size * 0.3, p.size * 0.35);
        ctx.lineTo(-p.size * 0.9, p.size * 0.35);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. Floating callout texts
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.age++;
      t.y += t.vy;
      t.vy *= 0.96;
      t.scale += (1 - t.scale) * 0.22;
      if (t.age > 34) t.alpha -= 0.032;
      if (t.alpha <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, t.alpha);
      ctx.translate(t.x, t.y);
      ctx.scale(t.scale, t.scale);
      ctx.font = '800 17px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.94)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }

    if (
      this.ripples.length > 0 ||
      this.sparks.length > 0 ||
      this.confetti.length > 0 ||
      this.texts.length > 0
    ) {
      requestAnimationFrame(() => this._tick());
    } else {
      this.running = false;
      ctx.clearRect(0, 0, this.w, this.h);
    }
  }
}
