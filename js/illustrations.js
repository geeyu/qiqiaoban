// Bespoke Living Illustrated Color-Inlay & Micro-Animations for all 16 Tangram figures!
// When a player completes a puzzle (or views it in the 七巧图鉴 Compendium), the figure
// smoothly blooms with semantic colors and comes alive with handcrafted animated SVG details.

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child) node.appendChild(child);
  }
  return node;
}

/**
 * Semantic living color inlay palettes for each of the 16 puzzles (blended gently onto the
 * completed 7 pieces during the living reveal animation & inside the Compendium Gallery).
 */
export const LIVING_PALETTES = {
  square: {
    large1: '#C9563C', large2: '#D88D48', medium: '#498A73', square: '#3F6B8C',
    parallelogram: '#835D8E', small1: '#D67B84', small2: '#DFB654',
  },
  house: {
    large1: '#EFE2CD', large2: '#E4D2B7', medium: '#C45B43', parallelogram: '#B54E37',
    small1: '#CE674F', small2: '#C0563E', square: '#8F5943',
  },
  rocket: {
    medium: '#D1503B', large1: '#EEF1F4', large2: '#DCE2E8', square: '#55687A',
    small1: '#D1503B', small2: '#6B7D8F', parallelogram: '#C44733',
  },
  sailboat: {
    small1: '#8D5B3E', square: '#7A4D33', small2: '#9E6848', parallelogram: '#7E5035',
    large1: '#F3ECE0', medium: '#E8A552', large2: '#FAF6EE',
  },
  'pine-tree': {
    medium: '#4D916D', small1: '#3F7E5D', parallelogram: '#468866', small2: '#3B7757',
    large1: '#356E50', large2: '#2E6247', square: '#8B5E3E',
  },
  cat: {
    small1: '#D48A55', small2: '#D48A55', square: '#E5A872', medium: '#F0CCA4',
    large1: '#DF9B63', large2: '#CC824D', parallelogram: '#B96E3B',
  },
  swan: {
    large1: '#F4F2EC', large2: '#E8E5DC', medium: '#FAF8F3', small1: '#EFECE4',
    parallelogram: '#F6F4EE', square: '#FCFBF8', small2: '#E0923E',
  },
  fish: {
    large1: '#E0754F', large2: '#EC975A', medium: '#D6B14E', parallelogram: '#D96444',
    square: '#5CA5A2', small1: '#4C928F', small2: '#6FB4B0',
  },
  rabbit: {
    parallelogram: '#EADFD5', square: '#F6F0E9', large1: '#EFE7DE', large2: '#E5DBD0',
    medium: '#DDD2C5', small1: '#E8C5BE', small2: '#FAF7F2',
  },
  bird: {
    square: '#5A89A6', large1: '#4C7A96', large2: '#3E6A85', parallelogram: '#76A4BF',
    small1: '#E09A42', medium: '#6593B0', small2: '#507D99',
  },
  fox: {
    square: '#D86C3C', small1: '#E4814E', small2: '#C75D30', large1: '#DA7240',
    large2: '#C85E31', parallelogram: '#E07A48', medium: '#F3EAE0',
  },
  runner: {
    square: '#EBC3A1', large1: '#4E7FA0', small2: '#EBC3A1', large2: '#3D5C75',
    parallelogram: '#344F66', medium: '#3A5870', small1: '#D15540',
  },
  heart: {
    large1: '#D85866', large2: '#CC4B59', medium: '#E16D7A', square: '#C24250',
    parallelogram: '#DF6472', small1: '#E57985', small2: '#E57985',
  },
  pagoda: {
    medium: '#B94A39', square: '#E6D6BC', small1: '#C45340', parallelogram: '#B54736',
    small2: '#C45340', large1: '#EFE2CB', large2: '#E3D1B4',
  },
  candle: {
    square: '#F0AE3E', large1: '#F3EBDC', medium: '#FBF6EC', small1: '#E8DEC9',
    small2: '#EFE6D5', large2: '#B5894B', parallelogram: '#9C733B',
  },
  teapot: {
    large1: '#6B998E', large2: '#5D8B80', medium: '#7AA69B', square: '#CFA04E',
    parallelogram: '#5E8C81', small1: '#537E74', small2: '#537E74',
  },
};

/**
 * Curated poetic description & fun fact shown in the Compendium Gallery for each figure.
 */
export const COMPENDIUM_NOTES = {
  square: '宋代「燕几图」演变而来，七块巧板严丝合缝，方寸之间藏天地。',
  house: '斜檐暖窗、炊烟袅袅，七块木片拼出心中最安稳的归处。',
  rocket: '三角形的锐角化作破空箭首，蓄满星尘向苍穹启航。',
  sailboat: '双帆迎风鼓起，木舟轻点碧波，顺流直下千里江陵。',
  'pine-tree': '三层翠盖拾级而上，傲立寒霜，点亮冬日暖星。',
  cat: '两枚小三角竖作灵巧猫耳，平行四边形化作高翘长尾。',
  swan: '修长颈项与菱形鹅首相接，轻浮绿水，姿态优雅从容。',
  fish: '菱身展鳍、轻吐气泡，在一方静水中摇曳生姿。',
  rabbit: '竖耳凝神、绒尾轻颤，下一刻便要轻盈跃入林间。',
  bird: '两大三角展开矫健双翼，迎风振翅，自在穿云。',
  fox: '尖吻俏耳、蓬松雪白尾尖，林间最具灵气的巧思身影。',
  runner: '倾斜躯干与迈开的双腿充满动感，定格意气风发的奔跑瞬间。',
  heart: '严密对称的几何巧解，将七块棱角拼成最温柔的形状。',
  pagoda: '层层飞檐斗拱错落有致，暖灯初上，古韵悠长。',
  candle: '菱形烛火轻摇微光，伴案头清思，静度良宵。',
  teapot: '圆润壶身配巧思镂空曲柄，清茶初沸，茶香袅袅。',
};

/**
 * Create animated SVG living illustration details positioned in exact puzzle coordinates.
 */
export function createLivingIllustration(baseId, twistDeg = 0) {
  const root = el('g', {
    class: 'living-art-group',
    transform: twistDeg ? `rotate(${twistDeg})` : '',
  });

  switch (baseId) {
    case 'square': {
      // Refined museum-grade double-hairline inlay border & crimson artisan seal stamp
      root.appendChild(
        el('rect', {
          x: -1.78, y: -1.78, width: 3.56, height: 3.56, rx: 0.24,
          fill: 'none', stroke: '#FFF7E4', 'stroke-width': 0.032, opacity: 0.62,
          class: 'anim-draw-line',
        })
      );
      root.appendChild(
        el('rect', {
          x: -1.66, y: -1.66, width: 3.32, height: 3.32, rx: 0.18,
          fill: 'none', stroke: '#FFF7E4', 'stroke-width': 0.018, opacity: 0.36,
        })
      );
      root.appendChild(
        el('rect', {
          x: -0.40, y: -0.40, width: 0.80, height: 0.80, rx: 0.14,
          fill: '#B83A28', stroke: '#FFF5DF', 'stroke-width': 0.035,
          opacity: 0.94,
          class: 'anim-pop-in',
        })
      );
      const seal = el('text', {
        x: 0, y: 0.15, 'text-anchor': 'middle', fill: '#FFF7E6',
        'font-size': '0.46', 'font-weight': '700', 'font-family': 'serif',
        class: 'anim-pop-in',
      });
      seal.textContent = '巧';
      root.appendChild(seal);
      break;
    }

    case 'house': {
      // Warm glowing cottage windows, wooden arched door, and rising chimney smoke puffs
      // Body spans roughly x: [-1.41, 1.41], y: [0, 2.83]
      root.appendChild(
        el('rect', {
          x: -0.34, y: 1.42, width: 0.68, height: 1.38, rx: 0.18,
          fill: '#7E4E33', stroke: '#5C3722', 'stroke-width': 0.04,
          class: 'anim-pop-in',
        })
      );
      root.appendChild(el('circle', { cx: 0.18, cy: 2.15, r: 0.06, fill: '#F0C76B' }));
      // Left & right warm lit windows
      for (const wx of [-1.05, 0.55]) {
        const wg = el('g', { class: 'anim-warm-glow' });
        wg.appendChild(
          el('rect', {
            x: wx, y: 0.52, width: 0.52, height: 0.52, rx: 0.1,
            fill: '#FFE599', stroke: '#8A5A3B', 'stroke-width': 0.045,
          })
        );
        wg.appendChild(el('line', { x1: wx + 0.26, y1: 0.52, x2: wx + 0.26, y2: 1.04, stroke: '#8A5A3B', 'stroke-width': 0.035 }));
        wg.appendChild(el('line', { x1: wx, y1: 0.78, x2: wx + 0.52, y2: 0.78, stroke: '#8A5A3B', 'stroke-width': 0.035 }));
        root.appendChild(wg);
      }
      // Rising chimney smoke puffs above square chimney at (0.71, -2.83)
      [
        { cx: 0.72, cy: -3.08, r: 0.22, d: '0s' },
        { cx: 0.96, cy: -3.52, r: 0.29, d: '0.45s' },
        { cx: 1.24, cy: -4.02, r: 0.34, d: '0.9s' },
      ].forEach((p) => {
        root.appendChild(
          el('circle', {
            cx: p.cx, cy: p.cy, r: p.r, fill: '#FFFFFF', opacity: 0.65,
            class: 'anim-float-up', style: `animation-delay: ${p.d}`,
          })
        );
      });
      break;
    }

    case 'rocket': {
      // Glowing circular porthole window
      root.appendChild(
        el('circle', {
          cx: 0, cy: -0.35, r: 0.52,
          fill: '#78B9D6', stroke: '#FFFDF8', 'stroke-width': 0.11,
          class: 'anim-pop-in',
        })
      );
      root.appendChild(el('circle', { cx: -0.15, cy: -0.50, r: 0.14, fill: '#FFFFFF', opacity: 0.7 }));
      // Flickering rocket thruster flame below y = 2.83
      const flame = el('g', { class: 'anim-flame-flicker', style: 'transform-origin: 0px 2.83px' });
      flame.appendChild(
        el('path', {
          d: 'M -0.62 2.88 Q 0 4.45 0.62 2.88 Z',
          fill: '#F28B30', opacity: 0.92,
        })
      );
      flame.appendChild(
        el('path', {
          d: 'M -0.32 2.88 Q 0 3.85 0.32 2.88 Z',
          fill: '#FFE588',
        })
      );
      root.appendChild(flame);
      // Twinkling stars around rocket
      [[-2.2, -1.6], [2.3, -1.2], [2.0, 0.8]].forEach(([sx, sy], i) => {
        root.appendChild(
          el('circle', {
            cx: sx, cy: sy, r: 0.11, fill: '#F4C95D',
            class: 'anim-twinkle', style: `animation-delay: ${i * 0.35}s`,
          })
        );
      });
      break;
    }

    case 'sailboat': {
      // Animated serene water ripples beneath hull (y ≈ 2.83)
      [
        { d: 'M -3.1 3.05 Q -1.5 2.82 0 3.05 T 3.1 3.05', delay: '0s', op: 0.65 },
        { d: 'M -2.5 3.42 Q -1.0 3.22 0.4 3.42 T 2.6 3.42', delay: '0.4s', op: 0.42 },
      ].forEach((w) => {
        root.appendChild(
          el('path', {
            d: w.d, fill: 'none', stroke: '#5CA5B8', 'stroke-width': 0.11,
            'stroke-linecap': 'round', opacity: w.op,
            class: 'anim-wave-drift', style: `animation-delay: ${w.delay}`,
          })
        );
      });
      // Hull portholes
      for (const hx of [-0.95, 0.0, 0.95]) {
        root.appendChild(el('circle', { cx: hx, cy: 2.15, r: 0.15, fill: '#F8ECD6', opacity: 0.82 }));
      }
      break;
    }

    case 'pine-tree': {
      // Glowing golden star at top (0, -3.54)
      root.appendChild(
        el('path', {
          d: 'M 0 -4.18 L 0.16 -3.76 L 0.60 -3.74 L 0.25 -3.46 L 0.36 -3.04 L 0 -3.28 L -0.36 -3.04 L -0.25 -3.46 L -0.60 -3.74 L -0.16 -3.76 Z',
          fill: '#F5C443', class: 'anim-twinkle',
        })
      );
      // Warm twinkling ornaments on boughs
      [
        [-0.45, -2.35, '#F27D65'], [0.48, -1.95, '#F7D060'],
        [-0.78, -0.78, '#F7D060'], [0.68, -0.68, '#7DC5C0'],
        [-1.15, 0.95, '#F27D65'], [0.15, 0.65, '#FFF2B2'], [1.12, 1.25, '#F7D060'],
      ].forEach(([ox, oy, col], i) => {
        root.appendChild(
          el('circle', {
            cx: ox, cy: oy, r: 0.14, fill: col,
            class: 'anim-twinkle', style: `animation-delay: ${i * 0.22}s`,
          })
        );
      });
      break;
    }

    case 'cat': {
      // Cat head square centered at (-1, -1.5), ears at (-1.67, -2.5) and (-0.33, -2.5)
      // Cute pink inner ears
      root.appendChild(el('polygon', { points: '-1.76,-2.15 -1.42,-2.48 -1.76,-2.85', fill: '#F4B6B2', opacity: 0.8 }));
      root.appendChild(el('polygon', { points: '-0.24,-2.15 -0.58,-2.48 -0.24,-2.85', fill: '#F4B6B2', opacity: 0.8 }));
      // Blinking cute eyes
      const eyes = el('g', { class: 'anim-blink', style: 'transform-origin: -1px -1.58px' });
      eyes.appendChild(el('circle', { cx: -1.32, cy: -1.58, r: 0.11, fill: '#2A211B' }));
      eyes.appendChild(el('circle', { cx: -0.68, cy: -1.58, r: 0.11, fill: '#2A211B' }));
      eyes.appendChild(el('circle', { cx: -1.35, cy: -1.62, r: 0.038, fill: '#FFFFFF' }));
      eyes.appendChild(el('circle', { cx: -0.71, cy: -1.62, r: 0.038, fill: '#FFFFFF' }));
      root.appendChild(eyes);
      // Pink triangle nose & smile
      root.appendChild(el('polygon', { points: '-1.08,-1.34 -0.92,-1.34 -1,-1.24', fill: '#E58A8A' }));
      root.appendChild(
        el('path', {
          d: 'M -1.16 -1.16 Q -1 -1.04 -0.84 -1.16',
          fill: 'none', stroke: '#5C4030', 'stroke-width': 0.045, 'stroke-linecap': 'round',
        })
      );
      // Whiskers
      root.appendChild(
        el('path', {
          d: 'M -1.45 -1.30 L -1.92 -1.38 M -1.45 -1.20 L -1.90 -1.16 M -0.55 -1.30 L -0.08 -1.38 M -0.55 -1.20 L -0.10 -1.16',
          stroke: '#6E503E', 'stroke-width': 0.036, 'stroke-linecap': 'round', opacity: 0.72,
        })
      );
      // Rosy cheeks
      root.appendChild(el('circle', { cx: -1.46, cy: -1.38, r: 0.10, fill: '#F09B95', opacity: 0.45 }));
      root.appendChild(el('circle', { cx: -0.54, cy: -1.38, r: 0.10, fill: '#F09B95', opacity: 0.45 }));
      // Little floating heart near head
      root.appendChild(
        el('path', {
          d: 'M 0.25 -2.2 C 0.25 -2.42 0.55 -2.42 0.55 -2.18 C 0.55 -1.96 0.25 -1.78 0.25 -1.78 C 0.25 -1.78 -0.05 -1.96 -0.05 -2.18 C -0.05 -2.42 0.25 -2.42 0.25 -2.2 Z',
          fill: '#E57A84', class: 'anim-float-up', opacity: 0.85,
        })
      );
      break;
    }

    case 'swan': {
      // Head at (2, -2), beak pointing right to (4, -3)
      const eye = el('g', { class: 'anim-blink', style: 'transform-origin: 2.15px -2.12px' });
      eye.appendChild(el('circle', { cx: 2.15, cy: -2.12, r: 0.10, fill: '#2B241E' }));
      eye.appendChild(el('circle', { cx: 2.12, cy: -2.16, r: 0.035, fill: '#FFFFFF' }));
      root.appendChild(eye);
      // Delicate wing feather arcs on body
      root.appendChild(
        el('path', {
          d: 'M -1.2 1.35 Q 0.1 1.65 1.15 1.15 M -0.7 1.85 Q 0.35 2.08 1.25 1.68',
          fill: 'none', stroke: '#C6C0B4', 'stroke-width': 0.06, 'stroke-linecap': 'round',
        })
      );
      // Water ripples below y = 3.0
      root.appendChild(
        el('path', {
          d: 'M -2.6 3.22 Q -0.5 3.02 1.6 3.22 T 3.4 3.22',
          fill: 'none', stroke: '#6FA9B8', 'stroke-width': 0.10, 'stroke-linecap': 'round',
          opacity: 0.65, class: 'anim-wave-drift',
        })
      );
      break;
    }

    case 'fish': {
      // Fish nose at (3, 0), eye around (1.65, -0.35)
      const eye = el('g', { class: 'anim-blink', style: 'transform-origin: 1.65px -0.35px' });
      eye.appendChild(el('circle', { cx: 1.65, cy: -0.35, r: 0.22, fill: '#FFFFFF' }));
      eye.appendChild(el('circle', { cx: 1.72, cy: -0.35, r: 0.12, fill: '#23201E' }));
      eye.appendChild(el('circle', { cx: 1.76, cy: -0.40, r: 0.04, fill: '#FFFFFF' }));
      root.appendChild(eye);
      // Delicate scale curves
      root.appendChild(
        el('path', {
          d: 'M 0.55 -0.45 A 0.38 0.38 0 0 1 0.55 0.35 M 0.0 -0.25 A 0.38 0.38 0 0 1 0.0 0.55',
          fill: 'none', stroke: '#FFF4E0', 'stroke-width': 0.065, 'stroke-linecap': 'round', opacity: 0.62,
        })
      );
      // Rising bubbles in front of fish mouth
      [
        { cx: 3.35, cy: -0.45, r: 0.12, d: '0s' },
        { cx: 3.62, cy: -0.98, r: 0.17, d: '0.4s' },
        { cx: 3.42, cy: -1.58, r: 0.22, d: '0.8s' },
      ].forEach((b) => {
        root.appendChild(
          el('circle', {
            cx: b.cx, cy: b.cy, r: b.r,
            fill: 'rgba(148, 212, 232, 0.38)', stroke: '#FFFFFF', 'stroke-width': 0.045,
            class: 'anim-float-up', style: `animation-delay: ${b.d}`,
          })
        );
      });
      break;
    }

    case 'rabbit': {
      // Head square at (1.5, -1), snout right at (2.5, -1), ear at (1, -2.5)
      const eye = el('g', { class: 'anim-blink', style: 'transform-origin: 1.68px -1.12px' });
      eye.appendChild(el('circle', { cx: 1.68, cy: -1.12, r: 0.12, fill: '#2B221E' }));
      eye.appendChild(el('circle', { cx: 1.64, cy: -1.16, r: 0.04, fill: '#FFFFFF' }));
      root.appendChild(eye);
      // Rosy cheek & cute pink nose
      root.appendChild(el('circle', { cx: 1.52, cy: -0.82, r: 0.14, fill: '#F0A4A0', opacity: 0.52 }));
      root.appendChild(el('circle', { cx: 2.38, cy: -1.0, r: 0.11, fill: '#E58A8A' }));
      // Inner ear blush
      root.appendChild(
        el('line', {
          x1: 1.0, y1: -2.0, x2: 1.0, y2: -3.25,
          stroke: '#F0B6B2', 'stroke-width': 0.24, 'stroke-linecap': 'round', opacity: 0.65,
        })
      );
      break;
    }

    case 'bird': {
      // Head small1 at (2.5, -0.67), eye around (2.25, -0.78)
      root.appendChild(el('circle', { cx: 2.18, cy: -0.78, r: 0.10, fill: '#23201E' }));
      root.appendChild(el('circle', { cx: 2.15, cy: -0.82, r: 0.035, fill: '#FFFFFF' }));
      // Wind trails behind soaring wings
      [
        'M -3.9 -2.4 Q -2.9 -2.6 -2.1 -2.4',
        'M -4.2 1.8 Q -3.1 1.6 -2.2 1.8',
      ].forEach((d, i) => {
        root.appendChild(
          el('path', {
            d, fill: 'none', stroke: '#8BB3C7', 'stroke-width': 0.08,
            'stroke-linecap': 'round', opacity: 0.62,
            class: 'anim-wave-drift', style: `animation-delay: ${i * 0.35}s`,
          })
        );
      });
      break;
    }

    case 'fox': {
      // Head square at (-2, -1.5), snout pointing left at (-4, -2.5), ear at (-1.33, -2.5)
      // Sly smiling fox eye
      root.appendChild(
        el('path', {
          d: 'M -2.32 -1.62 Q -2.12 -1.78 -1.92 -1.62',
          fill: 'none', stroke: '#2A1D16', 'stroke-width': 0.075, 'stroke-linecap': 'round',
        })
      );
      // Little black nose tip on snout
      root.appendChild(el('circle', { cx: -3.82, cy: -2.44, r: 0.13, fill: '#2A1D16' }));
      // Inner ear cream
      root.appendChild(el('polygon', { points: '-1.30,-2.15 -1.62,-2.46 -1.30,-2.82', fill: '#F4DFC8', opacity: 0.85 }));
      // Sparkling leaf motif
      root.appendChild(el('circle', { cx: 3.1, cy: 0.8, r: 0.11, fill: '#F2C14E', class: 'anim-twinkle' }));
      break;
    }

    case 'runner': {
      // Energetic speed lines behind runner
      [
        'M -3.9 -1.6 L -2.3 -1.6',
        'M -4.3 0.2 L -2.6 0.2',
        'M -4.0 3.2 L -2.8 3.2',
      ].forEach((d, i) => {
        root.appendChild(
          el('path', {
            d, fill: 'none', stroke: '#D48C56', 'stroke-width': 0.09,
            'stroke-linecap': 'round', opacity: 0.65,
            class: 'anim-wave-drift', style: `animation-delay: ${i * 0.25}s`,
          })
        );
      });
      // Headband accent across square head at (0, -3)
      root.appendChild(
        el('line', {
          x1: -0.62, y1: -3.26, x2: 0.62, y2: -3.26,
          stroke: '#D15540', 'stroke-width': 0.14, 'stroke-linecap': 'round',
        })
      );
      break;
    }

    case 'heart': {
      // Soft glossy highlight & floating mini hearts
      root.appendChild(
        el('path', {
          d: 'M -1.55 -1.05 Q -1.15 -1.45 -0.72 -1.05',
          fill: 'none', stroke: '#FFFFFF', 'stroke-width': 0.14, 'stroke-linecap': 'round', opacity: 0.55,
        })
      );
      [
        { x: -1.9, y: -2.1, s: 0.45, d: '0s' },
        { x: 1.9, y: -1.9, s: 0.38, d: '0.45s' },
        { x: 0.2, y: -2.4, s: 0.34, d: '0.85s' },
      ].forEach((h) => {
        root.appendChild(
          el('path', {
            d: `M ${h.x} ${h.y} c 0 ${-0.4 * h.s} ${0.6 * h.s} ${-0.4 * h.s} ${0.6 * h.s} 0 c 0 ${0.42 * h.s} ${-0.6 * h.s} ${0.72 * h.s} ${-0.6 * h.s} ${0.72 * h.s} c 0 0 ${-0.6 * h.s} ${-0.3 * h.s} ${-0.6 * h.s} ${-0.72 * h.s} c 0 ${-0.4 * h.s} ${0.6 * h.s} ${-0.4 * h.s} ${0.6 * h.s} 0 z`,
            fill: '#E57985', class: 'anim-float-up', style: `animation-delay: ${h.d}`, opacity: 0.82,
          })
        );
      });
      break;
    }

    case 'pagoda': {
      // Glowing warm lanterns in upper & lower pavilions
      root.appendChild(
        el('rect', {
          x: -0.24, y: -1.72, width: 0.48, height: 0.62, rx: 0.14,
          fill: '#FFE496', stroke: '#9C5C36', 'stroke-width': 0.045, class: 'anim-warm-glow',
        })
      );
      for (const lx of [-0.62, 0.24]) {
        root.appendChild(
          el('rect', {
            x: lx, y: 1.25, width: 0.38, height: 0.85, rx: 0.12,
            fill: '#FFE496', stroke: '#9C5C36', 'stroke-width': 0.045, class: 'anim-warm-glow',
          })
        );
      }
      // Drifting auspicious cloud on upper right
      root.appendChild(
        el('path', {
          d: 'M 1.4 -2.2 Q 1.75 -2.5 2.1 -2.2 Q 2.4 -2.35 2.6 -2.05 L 1.3 -2.05 Z',
          fill: '#FFFFFF', opacity: 0.62, class: 'anim-wave-drift',
        })
      );
      break;
    }

    case 'candle': {
      // Flame is diamond square centered at (-1, -3)
      const halo = el('g', { class: 'anim-flame-flicker', style: 'transform-origin: -1px -2.2px' });
      halo.appendChild(
        el('circle', {
          cx: -1, cy: -3.0, r: 1.28,
          fill: 'rgba(255, 206, 98, 0.28)',
        })
      );
      halo.appendChild(
        el('ellipse', {
          cx: -1, cy: -2.92, rx: 0.34, ry: 0.56,
          fill: '#FFF3B0', opacity: 0.9,
        })
      );
      root.appendChild(halo);
      // Tiny rising ember spark
      root.appendChild(
        el('circle', { cx: -0.95, cy: -4.25, r: 0.08, fill: '#FFD166', class: 'anim-float-up' })
      );
      break;
    }

    case 'teapot': {
      // Delicate porcelain band on body
      root.appendChild(
        el('path', {
          d: 'M -1.1 1.45 Q 0 1.72 1.1 1.45',
          fill: 'none', stroke: '#E8F0EC', 'stroke-width': 0.075, 'stroke-linecap': 'round', opacity: 0.72,
        })
      );
      // Graceful rising aromatic tea steam above spout tip (~2.83, 0.4)
      [
        { d: 'M 2.85 0.15 Q 2.62 -0.35 2.95 -0.82 Q 3.22 -1.25 2.92 -1.75', delay: '0s' },
        { d: 'M 3.22 0.25 Q 3.45 -0.25 3.15 -0.75 Q 2.92 -1.18 3.20 -1.62', delay: '0.55s' },
      ].forEach((s) => {
        root.appendChild(
          el('path', {
            d: s.d, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 0.085,
            'stroke-linecap': 'round', opacity: 0.65,
            class: 'anim-float-up', style: `animation-delay: ${s.delay}`,
          })
        );
      });
      break;
    }

    default:
      break;
  }

  return root;
}

// Category-aware living color palettes for stages 17..100 so EVERY single one of the 100 stages
// blooms into a rich, cohesive illustrated colorway upon completion!
const CATEGORY_LIVING_PALETTES = {
  动物: [
    { large1: '#D88454', large2: '#E4A86E', medium: '#C96F45', square: '#EFCAA0', parallelogram: '#B8623B', small1: '#E59B6B', small2: '#F2DEC6' },
    { large1: '#5E8CA6', large2: '#7CA8BF', medium: '#4D7891', square: '#95BED1', parallelogram: '#6A97B0', small1: '#E2A453', small2: '#D8E8EE' },
    { large1: '#D9A05B', large2: '#E7BE7E', medium: '#C68642', square: '#F0D7AC', parallelogram: '#B87435', small1: '#DFAD68', small2: '#F5E6CA' },
  ],
  建筑: [
    { large1: '#E8D9C2', large2: '#DEC9AA', medium: '#B8543F', square: '#9C6245', parallelogram: '#C4624B', small1: '#D4765C', small2: '#8B5239' },
    { large1: '#738C96', large2: '#8EA4AD', medium: '#B55B46', square: '#E6D9C3', parallelogram: '#627982', small1: '#C99B58', small2: '#D4C4AA' },
  ],
  器物: [
    { large1: '#6D9A8E', large2: '#5B887C', medium: '#82AEA2', square: '#CFA152', parallelogram: '#537C71', small1: '#98C0B4', small2: '#E0BA74' },
    { large1: '#C87852', large2: '#D99E64', medium: '#B06142', square: '#E6C694', parallelogram: '#8E4E3A', small1: '#DFB46C', small2: '#F0DEC0' },
  ],
  自然: [
    { large1: '#4D8E6B', large2: '#3E7C5B', medium: '#65A380', square: '#8D6242', parallelogram: '#559472', small1: '#7FB896', small2: '#C9A462' },
    { large1: '#D6897E', large2: '#E5AAA0', medium: '#7EA38C', square: '#E8CE9A', parallelogram: '#698F78', small1: '#F0C4BC', small2: '#92B59E' },
  ],
  人物: [
    { large1: '#537D9C', large2: '#3F637F', medium: '#6B96B5', square: '#E8C2A0', parallelogram: '#476E8C', small1: '#CE5F47', small2: '#DFAC82' },
  ],
  几何: [
    { large1: '#C75E44', large2: '#DC9A4C', medium: '#4E8C76', square: '#476F91', parallelogram: '#836394', small1: '#D47F88', small2: '#DFBC5B' },
    { large1: '#6E8EA3', large2: '#8FAAB8', medium: '#C98A68', square: '#D9B675', parallelogram: '#9383A6', small1: '#7BA396', small2: '#D69498' },
  ],
};

export function getLivingPalette(level) {
  const baseId = level?.baseId || level?.id;
  if (LIVING_PALETTES[baseId]) return LIVING_PALETTES[baseId];
  const pool = CATEGORY_LIVING_PALETTES[level?.category] || CATEGORY_LIVING_PALETTES['几何'];
  const idx = (level?.stageNum || 0) % pool.length;
  return pool[idx];
}

/**
 * Return bespoke living illustration for the 16 signature puzzles, or a rich category-matched
 * animated living overlay (sparkles, warm glow, gentle wind/water ripples, floating motifs)
 * tailored to the figure's exact bounding box for stages 17..100!
 */
export function createLivingIllustrationForLevel(level, twistDeg = 0) {
  const baseId = level?.baseId || level?.id;
  if (LIVING_PALETTES[baseId]) {
    return createLivingIllustration(baseId, twistDeg);
  }

  const root = el('g', {
    class: 'living-art-group',
    transform: twistDeg ? `rotate(${twistDeg})` : '',
  });

  const cat = level?.category || '几何';

  if (cat === '动物') {
    // Twinkling woodland sparkles + gentle floating heart accent
    [
      [-2.1, -1.7, '#F2C14E', '0s'],
      [2.2, -1.4, '#E58A8A', '0.4s'],
      [1.8, 1.5, '#F2C14E', '0.8s'],
    ].forEach(([x, y, col, d]) => {
      root.appendChild(
        el('circle', {
          cx: x, cy: y, r: 0.12, fill: col,
          class: 'anim-twinkle', style: `animation-delay: ${d}`,
        })
      );
    });
    root.appendChild(
      el('path', {
        d: 'M 1.9 -2.2 C 1.9 -2.42 2.2 -2.42 2.2 -2.18 C 2.2 -1.96 1.9 -1.78 1.9 -1.78 C 1.9 -1.78 1.6 -1.96 1.6 -2.18 C 1.6 -2.42 1.9 -2.42 1.9 -2.2 Z',
        fill: '#E57A84', class: 'anim-float-up', opacity: 0.82,
      })
    );
  } else if (cat === '建筑') {
    // Drifting auspicious clouds & warm twinkling lantern-gold sparkles around silhouette
    root.appendChild(
      el('path', {
        d: 'M 1.6 -2.35 Q 1.95 -2.65 2.3 -2.35 Q 2.6 -2.5 2.8 -2.2 L 1.5 -2.2 Z',
        fill: '#FFFFFF', opacity: 0.68, class: 'anim-wave-drift',
      })
    );
    root.appendChild(
      el('path', {
        d: 'M -2.9 -1.8 Q -2.6 -2.05 -2.3 -1.8 Q -2.05 -1.92 -1.9 -1.68 L -3.0 -1.68 Z',
        fill: '#FFFFFF', opacity: 0.52, class: 'anim-wave-drift', style: 'animation-delay: 0.45s',
      })
    );
    [
      [-2.1, -2.3, '#FFE28A', '0s'],
      [2.2, 1.5, '#F4C95D', '0.5s'],
    ].forEach(([x, y, col, d]) => {
      root.appendChild(
        el('circle', {
          cx: x, cy: y, r: 0.12, fill: col,
          class: 'anim-twinkle', style: `animation-delay: ${d}`,
        })
      );
    });
  } else if (cat === '自然') {
    // Floating blossom petals & sunlit sparkles
    [
      [-1.9, -2.0, '#F0B6B2', '0s'],
      [2.0, -1.6, '#F4C95D', '0.45s'],
      [-1.7, 1.6, '#7FB896', '0.9s'],
    ].forEach(([x, y, col, d]) => {
      root.appendChild(
        el('ellipse', {
          cx: x, cy: y, rx: 0.16, ry: 0.09, fill: col,
          class: 'anim-float-up', style: `animation-delay: ${d}`,
        })
      );
    });
  } else if (cat === '人物') {
    // Dynamic wind trails & golden star
    ['M -3.1 -1.1 L -2.0 -1.1', 'M -3.3 0.6 L -2.1 0.6'].forEach((d, i) => {
      root.appendChild(
        el('path', {
          d, fill: 'none', stroke: '#D48C56', 'stroke-width': 0.08,
          'stroke-linecap': 'round', opacity: 0.65,
          class: 'anim-wave-drift', style: `animation-delay: ${i * 0.3}s`,
        })
      );
    });
    root.appendChild(el('circle', { cx: 2.0, cy: -1.8, r: 0.13, fill: '#F2C14E', class: 'anim-twinkle' }));
  } else {
    // 器物 / 几何: Subtle golden shimmer stars around silhouette corners
    [
      [-2.2, -1.9, 0.14, '0s'],
      [2.3, -1.6, 0.11, '0.35s'],
      [2.1, 1.8, 0.13, '0.7s'],
      [-2.0, 1.9, 0.10, '1.05s'],
    ].forEach(([x, y, r, d]) => {
      root.appendChild(
        el('circle', {
          cx: x, cy: y, r, fill: '#F4C95D',
          class: 'anim-twinkle', style: `animation-delay: ${d}`,
        })
      );
    });
  }

  return root;
}

