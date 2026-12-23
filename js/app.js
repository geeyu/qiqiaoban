// 木韵七巧 3D — Full 3D Tabletop Tangram Game Engine
// Features: 3D extruded wooden/lacquer blocks with real-time directional lighting,
// spring physics (lift, bounce, smooth rotation, 3D flip, cascade deal),
// Title Screen -> Chapter Stage Map (第1关..第16关) -> Endless Streak Mode -> Sandbox,
// Lush Web Audio SFX + Zen Guzheng BGM, Particle/Ripple FX, and Guided Next-Step Hints.

import {
  PIECE_DEFS,
  PIECE_MAP,
  normalizeAngle,
  getWorldVertices,
  getVisualVertices,
  buildRoundedPolygonPath,
  traceRoundedPolygon,
  shadeHexColor,
  getBoundingBox,
  polygonIntersectionArea,
  extractSilhouetteSnapFeatures,
  buildSnapNeighborsCache,
  computeMagneticSnap,
  evaluatePuzzleProgress,
  generateSymmetricSolutions,
  solveDynamicCompletion,
} from './geometry.js?v=20261223c';

import {
  BUILTIN_LEVELS,
  CHAPTERS,
  createEndlessStage,
  loadProfile,
  getRankInfo,
  updateProfileOnWin,
  loadProgress,
  saveLevelRecord,
  loadCustomLevels,
  saveCustomLevel,
  deleteCustomLevel,
} from './levels.js';

import { sound } from './audio.js?v=20261223c';
import { AmbientScene, BoardFx } from './fx.js?v=20261223c';
import {
  COMPENDIUM_NOTES,
  getLivingPalette,
  createLivingIllustrationForLevel,
} from './illustrations.js?v=20261223c';
import {
  ACHIEVEMENTS,
  loadUnlockedAchievements,
  unlockAchievements,
  loadDailyState,
  isDailyCompletedToday,
  markDailyCompletedToday,
  createDailyStage,
} from './achievements.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const BLOCK_RADIUS = 0.115;
const BLOCK_INSET = 0.024;

// Precomputed local-space rounded paths (eliminates per-frame Bezier math during 60/120fps touch drag!)
const LOCAL_PIECE_PATHS = Object.fromEntries(
  PIECE_DEFS.map((def) => [
    def.id,
    {
      normal: buildRoundedPolygonPath(getWorldVertices(def.id, 0, 0, 0, false), BLOCK_RADIUS, BLOCK_INSET),
      flipped: buildRoundedPolygonPath(getWorldVertices(def.id, 0, 0, 0, true), BLOCK_RADIUS, BLOCK_INSET),
    },
  ])
);

// 4 Museum-Grade Tactile Matte Physical Materials (zero harsh shiny plastic)
const PALETTES = {
  timber: {
    name: '原木手磨',
    texture: 'url(#texTimber)',
    sideShade: -0.18,
    midShade: -0.09,
    colors: {
      large1: '#C5835B',       // 温樱桃木
      large2: '#D7B284',       // 白蜡木
      medium: '#9D6B48',       // 暖胡桃
      square: '#6F513E',       // 烟熏胡桃
      parallelogram: '#B88B63',// 柚木
      small1: '#DFC59F',       // 枫木
      small2: '#AA634B',       // 红花梨
    },
  },
  ceramic: {
    name: '天青瓷釉',
    texture: 'url(#texCeramic)',
    sideShade: -0.15,
    midShade: -0.075,
    colors: {
      large1: '#8EAFA6',       // 天青
      large2: '#D4B4A7',       // 藕粉陶
      medium: '#A8B79E',       // 苔青
      square: '#6F8796',       // 黛青
      parallelogram: '#C9AE87',// 暖砂
      small1: '#C48F84',       // 胭脂陶
      small2: '#B8C5BF',       // 月白
    },
  },
  frosted: {
    name: '磨砂柔感',
    texture: 'url(#texFrosted)',
    sideShade: -0.16,
    midShade: -0.08,
    colors: {
      large1: '#D68065',       // 暖陶橘
      large2: '#E0B979',       // 星光金
      medium: '#7EA391',       // 鼠尾草
      square: '#718EA8',       // 雾海蓝
      parallelogram: '#9C8AA6',// 烟霞紫
      small1: '#D89698',       // 浅珊瑚
      small2: '#8FB4B0',       // 薄荷灰
    },
  },
  slate: {
    name: '砚石夜光',
    texture: 'url(#texSlate)',
    sideShade: -0.24,
    midShade: -0.12,
    colors: {
      large1: '#C9855C',       // 赤砂石
      large2: '#CFAF78',       // 暖洞石
      medium: '#6F9E8E',       // 青玉石
      square: '#7088A6',       // 青灰岩
      parallelogram: '#9B83A8',// 紫晶岩
      small1: '#C47C88',       // 玫瑰岩
      small2: '#88AAA2',       // 碧石
    },
  },
};

const GIZMO_RADIUS = {
  large: 2.08,
  medium: 1.65,
  parallelogram: 1.65,
  square: 1.40,
  small: 1.26,
};

const THEME_ORDER = ['timber', 'ceramic', 'frosted', 'slate'];

const THEME_META_COLORS = {
  timber: '#F7F3EC',
  ceramic: '#F2F4F2',
  frosted: '#F5F5F7',
  slate: '#1B1E25',
};

const THEME_SWATCH_GRADIENTS = {
  timber: 'linear-gradient(135deg, #D2A87C, #8E6242)',
  ceramic: 'linear-gradient(135deg, #A3BEB8, #D9B7AD)',
  frosted: 'linear-gradient(135deg, #D98A6C, #7F98AC)',
  slate: 'linear-gradient(135deg, #4B5568, #C99B68)',
};

const SCATTER_PRESET = {
  large1: { x: -7.3, y: -3.25, rot: 45, flip: false },
  medium: { x: -7.3, y: 0.25, rot: 0, flip: false },
  square: { x: -7.3, y: 3.45, rot: 45, flip: false },
  large2: { x: 7.3, y: -3.25, rot: 225, flip: false },
  parallelogram: { x: 7.3, y: 0.05, rot: 0, flip: false },
  small1: { x: 6.3, y: 3.35, rot: 45, flip: false },
  small2: { x: 8.3, y: 3.35, rot: 225, flip: false },
};

// Symmetrical, zero-overlap portrait mobile tray below the central puzzle zone (y: 5.20..11.15)
const PORTRAIT_SCATTER_PRESET = {
  large1:        { x: -2.40, y: 6.62, rot: 225, flip: false },
  large2:        { x:  2.40, y: 6.62, rot: 225, flip: false },
  medium:        { x: -3.55, y: 9.32, rot: 45,  flip: false },
  square:        { x: -1.05, y: 9.42, rot: 45,  flip: false },
  parallelogram: { x:  1.45, y: 9.42, rot: 0,   flip: false },
  small1:        { x:  3.95, y: 8.76, rot: 45,  flip: false },
  small2:        { x:  3.95, y: 10.18, rot: 225, flip: false },
};

const BOARD_LAYOUTS = {
  landscape: {
    viewBox: '-10.2 -6.2 20.4 12.4',
    clampX: [-9.4, 9.4],
    clampY: [-5.6, 5.6],
    trays: [
      { x: -9.65, y: -5.35, width: 4.75, height: 10.7, rx: 0.68 },
      { x: 4.9, y: -5.35, width: 4.75, height: 10.7, rx: 0.68 },
    ],
  },
  portrait: {
    viewBox: '-5.65 -5.4 11.3 16.95',
    clampX: [-5.05, 5.05],
    clampY: [-4.95, 10.75],
    trays: [
      { x: -5.32, y: 5.20, width: 10.64, height: 5.98, rx: 0.68 },
    ],
  },
};

const HINT_TYPE_ORDER = ['large', 'medium', 'square', 'parallelogram', 'small'];

// ======================== App State ========================

const state = {
  screen: 'title', // 'title' | 'map' | 'game'
  mode: 'puzzle',  // 'puzzle' | 'endless' | 'sandbox'
  paletteKey: 'timber',

  customLevels: loadCustomLevels(),
  progress: loadProgress(),
  profile: loadProfile(),

  currentLevel: BUILTIN_LEVELS[0],
  // Endless Streak state
  endlessRound: 1,
  endlessStreak: 0,
  endlessScore: 0,
  endlessRecentIds: [],

  // Active 7 pieces with both logical state and smooth 3D animation state
  pieces: [],
  selectedId: null,
  overlappingIds: new Set(),
  lockedPieceIds: new Set(),
  comboCount: 0,
  silhouetteSnapPts: null,
  symmetricSolutions: [],
  dynamicSolution: [],
  dynamicResult: null,

  // Persistent 60/120fps SVG piece DOM pool (zero DOM teardown during drag!)
  pieceDomPool: null,
  piecePoolSig: '',
  pendingMoveEvent: null,
  moveRafId: 0,
  lastGhostKey: '',
  lastLiveEvalAt: 0,

  // Puzzle session state
  revealedHintIds: [],
  activeHint: null,
  hintsUsed: 0,
  solved: false,
  livingReveal: false,
  elapsedSec: 0,
  timerHandle: null,
  matchPercent: 0,
  mapChapter: 1,     // 1..10 | 'all' | 'custom'
  galleryChapter: 1, // 1..10 | 'all'
  galleryTab: 'art', // 'art' | 'ach'

  // Sandbox options
  showGrid: true,
  fineAngle: false,

  undoStack: [],
  drag: null,
  isPortraitBoard: false,
  lastTap: { pieceId: null, time: 0 },
  lastTouchFlipTime: 0,

  // Animation loop management
  animating: false,
  lastFrameTime: 0,
  needsRender: true,
};

// ======================== DOM Elements ========================

const dom = {
  ambientCanvas: document.getElementById('ambientCanvas'),
  fxCanvas: document.getElementById('fxCanvas'),

  // Screens
  screenTitle: document.getElementById('screenTitle'),
  screenMap: document.getElementById('screenMap'),
  screenGallery: document.getElementById('screenGallery'),
  screenGame: document.getElementById('screenGame'),

  // Achievement Toast
  achievementToast: document.getElementById('achievementToast'),
  achToastTitle: document.getElementById('achToastTitle'),
  achToastXp: document.getElementById('achToastXp'),

  // Title screen
  heroTangramSvg: document.getElementById('heroTangramSvg'),
  titleRankLv: document.getElementById('titleRankLv'),
  titleRankName: document.getElementById('titleRankName'),
  titleRankBar: document.getElementById('titleRankBar'),
  titleStarsText: document.getElementById('titleStarsText'),
  btnTitleBgm: document.getElementById('btnTitleBgm'),
  btnTitleSfx: document.getElementById('btnTitleSfx'),
  btnStartPlay: document.getElementById('btnStartPlay'),
  btnStartPlayLabel: document.getElementById('btnStartPlayLabel'),
  btnStartPlaySub: document.getElementById('btnStartPlaySub'),
  btnDailyChallenge: document.getElementById('btnDailyChallenge'),
  dailyStatusBadge: document.getElementById('dailyStatusBadge'),
  dailyTitleLabel: document.getElementById('dailyTitleLabel'),
  dailyStreakMini: document.getElementById('dailyStreakMini'),
  btnOpenMap: document.getElementById('btnOpenMap'),
  mapProgressMini: document.getElementById('mapProgressMini'),
  btnOpenGallery: document.getElementById('btnOpenGallery'),
  galleryProgressMini: document.getElementById('galleryProgressMini'),
  btnStartEndless: document.getElementById('btnStartEndless'),
  endlessBestMini: document.getElementById('endlessBestMini'),
  btnStartSandbox: document.getElementById('btnStartSandbox'),

  // Map screen
  btnMapBack: document.getElementById('btnMapBack'),
  mapHeaderSummary: document.getElementById('mapHeaderSummary'),
  btnMapEndless: document.getElementById('btnMapEndless'),
  mapChapterBar: document.getElementById('mapChapterBar'),
  mapScroll: document.getElementById('mapScroll'),

  // Gallery screen
  btnGalleryBack: document.getElementById('btnGalleryBack'),
  tabGalleryArt: document.getElementById('tabGalleryArt'),
  tabGalleryAch: document.getElementById('tabGalleryAch'),
  galleryHeaderCounter: document.getElementById('galleryHeaderCounter'),
  galleryChapterBar: document.getElementById('galleryChapterBar'),
  galleryScroll: document.getElementById('galleryScroll'),

  // Game screen HUD
  btnGameBack: document.getElementById('btnGameBack'),
  btnGameBackLabel: document.getElementById('btnGameBackLabel'),
  stageNumBadge: document.getElementById('stageNumBadge'),
  levelTitle: document.getElementById('levelTitle'),
  levelSubtitle: document.getElementById('levelSubtitle'),
  puzzleMetrics: document.getElementById('puzzleMetrics'),
  sandboxMetrics: document.getElementById('sandboxMetrics'),
  endlessHudStat: document.getElementById('endlessHudStat'),
  endlessStreakText: document.getElementById('endlessStreakText'),
  endlessScoreText: document.getElementById('endlessScoreText'),
  timerText: document.getElementById('timerText'),
  matchPercent: document.getElementById('matchPercent'),
  matchDot: document.getElementById('matchDot'),
  matchBarFill: document.getElementById('matchBarFill'),

  chkGrid: document.getElementById('chkGrid'),
  chkFineAngle: document.getElementById('chkFineAngle'),

  btnMobileTheme: document.getElementById('btnMobileTheme'),
  mobileThemeDot: document.getElementById('mobileThemeDot'),
  metaThemeColor: document.getElementById('metaThemeColor'),
  btnBgm: document.getElementById('btnBgm'),
  btnSound: document.getElementById('btnSound'),
  btnHelp: document.getElementById('btnHelp'),

  // Board & SVG layers
  boardFrame: document.getElementById('boardFrame'),
  boardSvg: document.getElementById('boardSvg'),
  gridRect: document.getElementById('gridRect'),
  trayGuides: document.getElementById('trayGuides'),
  silhouetteLayer: document.getElementById('silhouetteLayer'),
  hintLayer: document.getElementById('hintLayer'),
  snapGhostLayer: document.getElementById('snapGhostLayer'),
  pieceShadowsLayer: document.getElementById('pieceShadowsLayer'),
  pieceWallsLayer: document.getElementById('pieceWallsLayer'),
  pieceTopsLayer: document.getElementById('pieceTopsLayer'),
  livingArtLayer: document.getElementById('livingArtLayer'),
  pieceFloatLayer: document.getElementById('pieceFloatLayer'),
  hintGuideLayer: document.getElementById('hintGuideLayer'),
  gizmoLayer: document.getElementById('gizmoLayer'),

  // Overlays
  onboardingPill: document.getElementById('onboardingPill'),
  admireBar: document.getElementById('admireBar'),
  admireCaption: document.getElementById('admireCaption'),
  btnAdmireContinue: document.getElementById('btnAdmireContinue'),
  hintBanner: document.getElementById('hintBanner'),
  hintSwatch: document.getElementById('hintSwatch'),
  hintStepTitle: document.getElementById('hintStepTitle'),
  hintStepDesc: document.getElementById('hintStepDesc'),
  btnHintNext: document.getElementById('btnHintNext'),
  btnHintApply: document.getElementById('btnHintApply'),
  btnHintClose: document.getElementById('btnHintClose'),
  pieceChip: document.getElementById('pieceChip'),
  pieceChipDot: document.getElementById('pieceChipDot'),
  pieceChipName: document.getElementById('pieceChipName'),
  pieceChipAngle: document.getElementById('pieceChipAngle'),
  toast: document.getElementById('toast'),

  // Bottom dock
  actionDock: document.querySelector('.action-dock'),
  btnRotCCW: document.getElementById('btnRotCCW'),
  btnRotCW: document.getElementById('btnRotCW'),
  btnFlip: document.getElementById('btnFlip'),
  btnUndo: document.getElementById('btnUndo'),
  btnReset: document.getElementById('btnReset'),
  btnHint: document.getElementById('btnHint'),
  btnSaveCustom: document.getElementById('btnSaveCustom'),
  btnExportPng: document.getElementById('btnExportPng'),

  // Modals
  victoryModal: document.getElementById('victoryModal'),
  victoryRibbon: document.getElementById('victoryRibbon'),
  victoryStars: document.getElementById('victoryStars'),
  victoryTitle: document.getElementById('victoryTitle'),
  victoryDesc: document.getElementById('victoryDesc'),
  victoryRankLabel: document.getElementById('victoryRankLabel'),
  victoryXpGain: document.getElementById('victoryXpGain'),
  victoryXpBar: document.getElementById('victoryXpBar'),
  victoryTime: document.getElementById('victoryTime'),
  victoryStat2Label: document.getElementById('victoryStat2Label'),
  victoryHints: document.getElementById('victoryHints'),
  btnVictoryAdmire: document.getElementById('btnVictoryAdmire'),
  btnVictoryMap: document.getElementById('btnVictoryMap'),
  btnVictoryReplay: document.getElementById('btnVictoryReplay'),
  btnVictoryNext: document.getElementById('btnVictoryNext'),

  saveCustomModal: document.getElementById('saveCustomModal'),
  customNameInput: document.getElementById('customNameInput'),
  btnCancelSaveCustom: document.getElementById('btnCancelSaveCustom'),
  btnConfirmSaveCustom: document.getElementById('btnConfirmSaveCustom'),

  helpModal: document.getElementById('helpModal'),
  btnCloseHelp: document.getElementById('btnCloseHelp'),
  btnGotIt: document.getElementById('btnGotIt'),
};

const ambientScene = new AmbientScene(dom.ambientCanvas);
const boardFx = new BoardFx(dom.fxCanvas);

// ======================== Utility Helpers ========================

function getAllLevels() {
  return [...BUILTIN_LEVELS, ...state.customLevels];
}

function getNextRecommendedStage() {
  const firstUnsolved = BUILTIN_LEVELS.find((l) => !state.progress[l.id]?.solved);
  return firstUnsolved || BUILTIN_LEVELS[0];
}

function getTotalEarnedStars() {
  return BUILTIN_LEVELS.reduce((sum, l) => sum + (state.progress[l.id]?.stars || 0), 0);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function ptsToAttr(verts) {
  return verts.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(' ');
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function clientToWorld(clientX, clientY) {
  const pt = dom.boardSvg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = dom.boardSvg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const world = pt.matrixTransform(ctm.inverse());
  return { x: world.x, y: world.y };
}

function worldToFxPixel(wx, wy) {
  const pt = dom.boardSvg.createSVGPoint();
  pt.x = wx;
  pt.y = wy;
  const ctm = dom.boardSvg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const screenPt = pt.matrixTransform(ctm);
  const rect = dom.fxCanvas.getBoundingClientRect();
  return { x: screenPt.x - rect.left, y: screenPt.y - rect.top };
}

function haptic(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore on unsupported browsers (e.g. iOS Safari)
  }
}

function isCoarsePointer() {
  return (
    state.isPortraitBoard ||
    (typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches)
  );
}

function detectPortraitBoard() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 820 && window.innerHeight > window.innerWidth * 1.02;
}

function getActiveBoardLayout() {
  return state.isPortraitBoard ? BOARD_LAYOUTS.portrait : BOARD_LAYOUTS.landscape;
}

function syncBoardLayout(allowReScatter = false) {
  const nextPortrait = detectPortraitBoard();
  const changed = nextPortrait !== state.isPortraitBoard;
  state.isPortraitBoard = nextPortrait;
  document.body.classList.toggle('portrait-board', nextPortrait);

  const cfg = getActiveBoardLayout();
  dom.boardSvg.setAttribute('viewBox', cfg.viewBox);

  // Render adaptive holding trays (side wells on desktop/landscape, bottom well on portrait phone)
  dom.trayGuides.innerHTML = '';
  for (const r of cfg.trays) {
    dom.trayGuides.appendChild(
      createSvgEl('rect', {
        class: 'tray-well',
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        rx: r.rx,
      })
    );
  }
  if (nextPortrait) {
    const lbl = createSvgEl('text', {
      x: '0',
      y: '5.60',
      'text-anchor': 'middle',
      class: 'tray-well-label',
      id: 'portraitTrayLabel',
    });
    lbl.textContent = '待拼七巧板 · 按住拖入上方凹槽';
    dom.trayGuides.appendChild(lbl);
  }

  // Update onboarding guidance text for touch vs desktop
  const onboardSpan = dom.onboardingPill?.querySelector('span:last-child');
  if (onboardSpan) {
    onboardSpan.textContent = nextPortrait
      ? '按住下方拼块拖入上方凹槽，点圆环旋转 · 双击翻面'
      : '按住任意拼块拖入中央凹槽，单击外圈圆环图标即可顺转 45°';
  }

  if (changed && state.screen === 'game' && state.pieces.length > 0) {
    if (
      allowReScatter &&
      state.mode !== 'sandbox' &&
      !state.solved &&
      state.undoStack.length === 0 &&
      state.lockedPieceIds.size === 0
    ) {
      initScatteredPieces(false);
    } else {
      for (const p of state.pieces) {
        p.x = Math.max(cfg.clampX[0], Math.min(cfg.clampX[1], p.x));
        p.y = Math.max(cfg.clampY[0], Math.min(cfg.clampY[1], p.y));
        p.visX = p.x;
        p.visY = p.y;
      }
    }
    render3DPieces();
    renderGizmo();
    renderHints();
  }

  if (state.screen === 'game') {
    requestAnimationFrame(() => boardFx.resize());
  }
}

let toastTimer = null;
function showToast(msg, duration = 2200) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), duration);
}

function clonePiecesLogical(pieces = state.pieces) {
  return pieces.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    rot: p.rot,
    flip: p.flip,
  }));
}

function pushUndoSnapshot() {
  state.undoStack.push(clonePiecesLogical());
  if (state.undoStack.length > 40) state.undoStack.shift();
  updateDockStates();
}

function getRotationStep() {
  return state.mode === 'sandbox' && state.fineAngle ? 15 : 45;
}

function shortestAngleDiff(from, to) {
  let diff = ((to - from + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function makeAnimatedPiece(p, withDealIdx = -1) {
  return {
    id: p.id,
    x: p.x,
    y: p.y,
    rot: p.rot,
    flip: Boolean(p.flip),
    // Smooth 3D visual animation properties
    visX: p.x,
    visY: withDealIdx >= 0 ? p.y - 2.6 : p.y,
    visRot: p.rot,
    lift: withDealIdx >= 0 ? 1.15 : 0,
    targetLift: 0,
    scale: withDealIdx >= 0 ? 0.88 : 1,
    flipScaleX: 1, // smoothly animates during 3D flip
    flipPhase: 0,  // 0 = idle, 0..1 = flipping
    dealDelay: withDealIdx >= 0 ? withDealIdx * 55 : 0,
    dealTapped: withDealIdx < 0,
    shimmer: 0,
  };
}

// ======================== Screen Navigation ========================

function showScreen(name) {
  state.screen = name;
  dom.screenTitle.classList.toggle('hidden', name !== 'title');
  dom.screenMap.classList.toggle('hidden', name !== 'map');
  dom.screenGallery.classList.toggle('hidden', name !== 'gallery');
  dom.screenGame.classList.toggle('hidden', name !== 'game');
  ambientScene.setPaused(name === 'game');

  if (name === 'title') {
    stopTimer();
    renderTitleScreen();
  } else if (name === 'map') {
    stopTimer();
    renderStageMap();
  } else if (name === 'gallery') {
    stopTimer();
    renderGalleryScreen();
  } else if (name === 'game') {
    syncBoardLayout(false);
    requestAnimationFrame(() => boardFx.resize());
  }
}

// ======================== Screen 1: Title Home Screen ========================

function renderHeroEmblem() {
  const svg = dom.heroTangramSvg;
  svg.innerHTML = '';
  const palette = PALETTES[state.paletteKey];
  const squareLevel = BUILTIN_LEVELS[0];

  const defs = createSvgEl('defs');
  defs.innerHTML = `
    <filter id="heroSoftShadow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="0.22" />
    </filter>
    <filter id="heroPillow" x="-12%" y="-12%" width="124%" height="124%">
      <feOffset in="SourceAlpha" dx="0.025" dy="0.055" result="ot" />
      <feGaussianBlur in="ot" stdDeviation="0.055" result="bt" />
      <feComposite in="SourceAlpha" in2="bt" operator="out" result="rt" />
      <feFlood flood-color="#FFFDF8" flood-opacity="0.42" result="ct" />
      <feComposite in="ct" in2="rt" operator="in" result="ht" />
      <feOffset in="SourceAlpha" dx="-0.02" dy="-0.05" result="ob" />
      <feGaussianBlur in="ob" stdDeviation="0.065" result="bb" />
      <feComposite in="SourceAlpha" in2="bb" operator="out" result="rb" />
      <feFlood flood-color="#22170E" flood-opacity="0.20" result="cb" />
      <feComposite in="cb" in2="rb" operator="in" result="sb" />
      <feMerge>
        <feMergeNode in="SourceGraphic" />
        <feMergeNode in="ht" />
        <feMergeNode in="sb" />
      </feMerge>
    </filter>
  `;
  svg.appendChild(defs);

  const gShadows = createSvgEl('g');
  const gBase = createSvgEl('g');
  const gTops = createSvgEl('g');

  // Slight breathable separation between hand-sanded rounded pieces
  const items = squareLevel.solution.map((p) => {
    const verts = getWorldVertices(p.id, p.x * 1.05, p.y * 1.05, p.rot, p.flip);
    return {
      id: p.id,
      y: p.y,
      color: palette.colors[p.id],
      d: buildRoundedPolygonPath(verts, 0.13, 0.03),
    };
  });
  items.sort((a, b) => a.y - b.y);

  for (const item of items) {
    // Wide diffused natural shadow
    gShadows.appendChild(
      createSvgEl('path', {
        d: item.d,
        transform: 'translate(0.05, 0.24)',
        fill: 'rgba(26, 18, 12, 0.15)',
        filter: 'url(#heroSoftShadow)',
      })
    );
    // Smooth continuous rounded base thickness
    gBase.appendChild(
      createSvgEl('path', {
        d: item.d,
        transform: 'translate(0.015, 0.145)',
        fill: shadeHexColor(item.color, palette.sideShade),
      })
    );
    gBase.appendChild(
      createSvgEl('path', {
        d: item.d,
        transform: 'translate(0.008, 0.072)',
        fill: shadeHexColor(item.color, palette.midShade),
      })
    );
    // Soft pillow-beveled top face
    gTops.appendChild(
      createSvgEl('path', {
        d: item.d,
        fill: item.color,
        filter: 'url(#heroPillow)',
      })
    );
  }

  svg.appendChild(gShadows);
  svg.appendChild(gBase);
  svg.appendChild(gTops);
}

function renderTitleScreen() {
  state.profile = loadProfile();
  state.progress = loadProgress();
  const rank = getRankInfo(state.profile.xp);
  const solvedCount = BUILTIN_LEVELS.filter((l) => state.progress[l.id]?.solved).length;
  const totalStars = getTotalEarnedStars();
  const nextStage = getNextRecommendedStage();

  dom.titleRankLv.textContent = `Lv.${rank.level}`;
  dom.titleRankName.textContent = rank.title;
  dom.titleRankBar.style.width = `${Math.max(8, rank.pct)}%`;
  dom.titleStarsText.textContent = `${totalStars} / ${BUILTIN_LEVELS.length * 3}`;

  dom.btnStartPlayLabel.textContent =
    solvedCount === 0
      ? `开始闯关 · 第 ${nextStage.stageNum} 关`
      : solvedCount >= BUILTIN_LEVELS.length
        ? '全关制霸 · 重温第 1 关'
        : `继续闯关 · 第 ${nextStage.stageNum} 关`;
  dom.btnStartPlaySub.textContent = `${nextStage.name} · ${nextStage.subtitle}`;
  dom.mapProgressMini.textContent = `${solvedCount} / ${BUILTIN_LEVELS.length} 关`;
  dom.galleryProgressMini.textContent = `已收 ${solvedCount} / ${BUILTIN_LEVELS.length}`;
  dom.endlessBestMini.textContent = `最高 ${state.profile.endlessBest} 连胜`;

  // Daily Challenge preview on Title Screen
  const dailyStage = createDailyStage();
  const dailyState = loadDailyState();
  const doneToday = isDailyCompletedToday();
  dom.dailyStatusBadge.textContent = doneToday ? '今日已完成' : '每日一拼';
  dom.dailyStatusBadge.classList.toggle('done', doneToday);
  dom.dailyTitleLabel.textContent = dailyStage.name.replace(' · 每日特选', '');
  dom.dailyStreakMini.textContent = `连续打卡 ${dailyState.streak} 天`;

  renderHeroEmblem();
}

// ======================== Screen 4: Compendium & Achievements ========================

function buildCompendiumSvg(level, unlocked) {
  const polys = level.solution.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  const bbox = getBoundingBox(polys);
  const pad = 1.15;
  const vb = `${(bbox.minX - pad).toFixed(2)} ${(bbox.minY - pad).toFixed(2)} ${(bbox.width + pad * 2).toFixed(2)} ${(bbox.height + pad * 2).toFixed(2)}`;

  const svg = createSvgEl('svg', {
    viewBox: vb,
    preserveAspectRatio: 'xMidYMid meet',
  });

  const livingColors = getLivingPalette(level);
  level.solution.forEach((p, idx) => {
    const d = buildRoundedPolygonPath(polys[idx], unlocked ? 0.11 : 0.08, unlocked ? 0.024 : 0);
    const fill = unlocked ? livingColors[p.id] : '#9B9287';
    if (unlocked) {
      svg.appendChild(
        createSvgEl('path', {
          d,
          transform: 'translate(0.015, 0.11)',
          fill: shadeHexColor(fill, -0.18),
        })
      );
      svg.appendChild(createSvgEl('path', { d, fill }));
    } else {
      svg.appendChild(
        createSvgEl('path', {
          d,
          fill,
          opacity: '0.45',
          stroke: fill,
          'stroke-width': '0.06',
        })
      );
    }
  });

  if (unlocked) {
    svg.appendChild(createLivingIllustrationForLevel(level, 0));
  }
  return svg;
}

function renderChapterBar(container, activeKey, includeCustom, onSelect) {
  container.innerHTML = '';

  for (const ch of CHAPTERS) {
    const chLevels = BUILTIN_LEVELS.filter((l) => l.chapter === ch.id);
    const chSolved = chLevels.filter((l) => state.progress[l.id]?.solved).length;
    const btn = document.createElement('button');
    btn.className = `ch-pill${activeKey === ch.id ? ' active' : ''}`;
    btn.innerHTML = `<span>${ch.short}</span><small>${chSolved}/${chLevels.length}</small>`;
    btn.addEventListener('click', () => {
      sound.playUiClick();
      onSelect(ch.id);
    });
    container.appendChild(btn);
  }

  const allBtn = document.createElement('button');
  allBtn.className = `ch-pill${activeKey === 'all' ? ' active' : ''}`;
  allBtn.innerHTML = `<span>全部</span><small>${BUILTIN_LEVELS.length}</small>`;
  allBtn.addEventListener('click', () => {
    sound.playUiClick();
    onSelect('all');
  });
  container.appendChild(allBtn);

  if (includeCustom && state.customLevels.length > 0) {
    const cBtn = document.createElement('button');
    cBtn.className = `ch-pill${activeKey === 'custom' ? ' active' : ''}`;
    cBtn.innerHTML = `<span>自创</span><small>${state.customLevels.length}</small>`;
    cBtn.addEventListener('click', () => {
      sound.playUiClick();
      onSelect('custom');
    });
    container.appendChild(cBtn);
  }

  // Smoothly center active chapter pill in horizontally scrollable mobile chapter bar
  requestAnimationFrame(() => {
    const activeEl = container.querySelector('.ch-pill.active');
    if (activeEl && container.scrollWidth > container.clientWidth + 4) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  });
}

function renderGalleryScreen() {
  state.progress = loadProgress();
  const isArt = state.galleryTab === 'art';
  dom.tabGalleryArt.classList.toggle('active', isArt);
  dom.tabGalleryAch.classList.toggle('active', !isArt);
  dom.galleryChapterBar.classList.toggle('hidden', !isArt);
  dom.galleryScroll.innerHTML = '';

  if (isArt) {
    const solvedCount = BUILTIN_LEVELS.filter((l) => state.progress[l.id]?.solved).length;
    dom.galleryHeaderCounter.textContent = `已点亮 ${solvedCount} / ${BUILTIN_LEVELS.length}`;

    renderChapterBar(dom.galleryChapterBar, state.galleryChapter, false, (key) => {
      state.galleryChapter = key;
      renderGalleryScreen();
    });

    const visibleLevels =
      state.galleryChapter === 'all'
        ? BUILTIN_LEVELS
        : BUILTIN_LEVELS.filter((l) => l.chapter === state.galleryChapter);

    const grid = document.createElement('div');
    grid.className = 'compendium-grid';

    for (const level of visibleLevels) {
      const rec = state.progress[level.id];
      const unlocked = Boolean(rec?.solved);
      const card = document.createElement('div');
      card.className = `compendium-card${unlocked ? '' : ' locked'}`;

      const artBox = document.createElement('div');
      artBox.className = 'compendium-art-box';
      artBox.appendChild(buildCompendiumSvg(level, unlocked));

      const head = document.createElement('div');
      head.className = 'compendium-head';
      head.innerHTML = `
        <h4>${unlocked ? level.name : `未点亮 · 第 ${level.stageNum} 关`}</h4>
        <span class="card-stars">${unlocked ? '★'.repeat(rec.stars || 3) : level.category}</span>
      `;

      const note = document.createElement('p');
      note.className = 'compendium-note';
      note.textContent = unlocked
        ? COMPENDIUM_NOTES[level.id] || level.subtitle
        : `通关第 ${level.stageNum} 关即可解锁这件动态赋色图鉴。`;

      card.appendChild(artBox);
      card.appendChild(head);
      card.appendChild(note);

      card.addEventListener('click', () => {
        sound.playUiClick();
        startPuzzleLevel(level.id);
      });
      grid.appendChild(card);
    }
    dom.galleryScroll.appendChild(grid);
  } else {
    const unlockedMap = loadUnlockedAchievements();
    const unlockedCount = Object.keys(unlockedMap).length;
    dom.galleryHeaderCounter.textContent = `已解锁 ${unlockedCount} / ${ACHIEVEMENTS.length}`;

    const grid = document.createElement('div');
    grid.className = 'ach-grid';
    for (const ach of ACHIEVEMENTS) {
      const done = Boolean(unlockedMap[ach.id]);
      const card = document.createElement('div');
      card.className = `ach-card ${done ? 'unlocked' : 'locked'}`;
      card.innerHTML = `
        <div class="ach-badge-icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="${done ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8">
            <path d="M12 2.5l2.85 5.77 6.37.93-4.61 4.49 1.09 6.34L12 17.04l-5.7 2.99 1.09-6.34-4.61-4.49 6.37-.93L12 2.5z" />
          </svg>
        </div>
        <div class="ach-info">
          <h4>${ach.title}</h4>
          <p>${ach.desc}</p>
        </div>
        <span class="ach-reward">${done ? '已达成' : `+${ach.xp} XP`}</span>
      `;
      grid.appendChild(card);
    }
    dom.galleryScroll.appendChild(grid);
  }
}

let achQueue = [];
let achShowing = false;
function showAchievementQueue(newlyUnlocked) {
  if (!newlyUnlocked || newlyUnlocked.length === 0) return;
  achQueue.push(...newlyUnlocked);
  if (achShowing) return;

  const next = () => {
    if (achQueue.length === 0) {
      achShowing = false;
      return;
    }
    achShowing = true;
    const item = achQueue.shift();
    dom.achToastTitle.textContent = item.title;
    dom.achToastXp.textContent = `+${item.xp} 经验`;
    dom.achievementToast.classList.remove('hidden');
    sound.playStarPop(2);
    setTimeout(() => {
      dom.achievementToast.classList.add('hidden');
      setTimeout(next, 240);
    }, 2800);
  };
  next();
}

// ======================== Screen 2: Chapter Stage Map ========================

function build3DMiniSvg(level, solved) {
  const polys = level.solution.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  const bbox = getBoundingBox(polys);
  const pad = 0.75;
  const vb = `${(bbox.minX - pad).toFixed(2)} ${(bbox.minY - pad).toFixed(2)} ${(bbox.width + pad * 2).toFixed(2)} ${(bbox.height + pad * 2 + 0.2).toFixed(2)}`;
  const palette = PALETTES[state.paletteKey];

  let baseMarkup = '';
  let topsMarkup = '';

  level.solution.forEach((p, idx) => {
    const verts = polys[idx];
    const d = buildRoundedPolygonPath(verts, solved ? 0.11 : 0.08, solved ? 0.028 : 0);
    const fill = solved ? palette.colors[p.id] : '#91877B';
    if (solved) {
      baseMarkup += `<path d="${d}" transform="translate(0.012, 0.12)" fill="${shadeHexColor(fill, palette.sideShade)}" />`;
      topsMarkup += `<path d="${d}" fill="${fill}" />`;
    } else {
      topsMarkup += `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="0.06" stroke-linejoin="round" />`;
    }
  });

  return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${baseMarkup}${topsMarkup}</svg>`;
}

function renderStageMap() {
  state.progress = loadProgress();
  state.customLevels = loadCustomLevels();
  const solvedCount = BUILTIN_LEVELS.filter((l) => state.progress[l.id]?.solved).length;
  const totalStars = getTotalEarnedStars();
  const nextStage = getNextRecommendedStage();

  dom.mapHeaderSummary.textContent = `已通关 ${solvedCount} / ${BUILTIN_LEVELS.length} 关 · 获得 ${totalStars} / ${BUILTIN_LEVELS.length * 3} ★`;

  renderChapterBar(dom.mapChapterBar, state.mapChapter, true, (key) => {
    state.mapChapter = key;
    renderStageMap();
  });

  dom.mapScroll.innerHTML = '';
  dom.mapScroll.scrollTop = 0;

  const chaptersToRender =
    state.mapChapter === 'custom'
      ? []
      : state.mapChapter === 'all'
        ? CHAPTERS
        : CHAPTERS.filter((c) => c.id === state.mapChapter);

  for (const ch of chaptersToRender) {
    const chLevels = BUILTIN_LEVELS.filter((l) => l.chapter === ch.id);
    const chSolved = chLevels.filter((l) => state.progress[l.id]?.solved).length;

    const section = document.createElement('div');
    section.className = 'chapter-section';
    section.innerHTML = `
      <div class="chapter-head">
        <div class="chapter-title-wrap">
          <span class="chapter-tag" style="background:${ch.color}">${ch.badge}</span>
          <h3>${ch.title}</h3>
          <span class="chapter-sub">${ch.subtitle}</span>
        </div>
        <span class="chapter-sub"><strong>${chSolved}</strong> / ${chLevels.length} 通关</span>
      </div>
      <div class="stage-grid"></div>
    `;

    const grid = section.querySelector('.stage-grid');
    for (const level of chLevels) {
      const rec = state.progress[level.id];
      const isSolved = Boolean(rec?.solved);
      const isCurrentNext = nextStage.id === level.id && !isSolved;

      const card = document.createElement('div');
      card.className = `stage-card${isSolved ? ' solved' : ''}${isCurrentNext ? ' current-next' : ''}`;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');

      const starsHtml = isSolved
        ? `<span class="card-stars">${'★'.repeat(rec.stars || 3)}${'☆'.repeat(3 - (rec.stars || 3))}</span><span>${formatTime(rec.bestTime || 0)}</span>`
        : isCurrentNext
          ? `<span style="color:var(--accent);font-weight:800;">● 当前推荐</span>`
          : `<span>${level.category}</span>`;

      card.innerHTML = `
        <span class="stage-card-num">第 ${level.stageNum} 关</span>
        <div class="stage-card-thumb">${build3DMiniSvg(level, isSolved)}</div>
        <div class="stage-card-name">${level.name}</div>
        <div class="stage-card-foot">${starsHtml}</div>
      `;

      card.addEventListener('click', () => {
        sound.playUiClick();
        startPuzzleLevel(level.id);
      });
      grid.appendChild(card);
    }

    dom.mapScroll.appendChild(section);
  }

  // Custom levels section (shown in 'all' or 'custom' tab)
  if (state.customLevels.length > 0 && (state.mapChapter === 'all' || state.mapChapter === 'custom')) {
    const customSec = document.createElement('div');
    customSec.className = 'chapter-section';
    customSec.innerHTML = `
      <div class="chapter-head">
        <div class="chapter-title-wrap">
          <span class="chapter-tag" style="background:#7B4B94">自创</span>
          <h3>我的创意关卡</h3>
          <span class="chapter-sub">来自自由工坊的专属收藏</span>
        </div>
      </div>
      <div class="stage-grid"></div>
    `;
    const grid = customSec.querySelector('.stage-grid');
    state.customLevels.forEach((level, idx) => {
      const rec = state.progress[level.id];
      const isSolved = Boolean(rec?.solved);
      const card = document.createElement('div');
      card.className = `stage-card${isSolved ? ' solved' : ''}`;
      card.innerHTML = `
        <span class="stage-card-num">自创 #${idx + 1}</span>
        <div class="stage-card-thumb">${build3DMiniSvg(level, isSolved)}</div>
        <div class="stage-card-name">${level.name}</div>
        <div class="stage-card-foot">${isSolved ? `<span class="card-stars">${'★'.repeat(rec.stars || 3)}</span>` : '<span>点击挑战</span>'}</div>
      `;
      const delBtn = document.createElement('button');
      delBtn.className = 'card-delete-btn';
      delBtn.textContent = '✕';
      delBtn.title = '删除自创关卡';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.customLevels = deleteCustomLevel(level.id);
        renderStageMap();
      });
      card.appendChild(delBtn);
      card.addEventListener('click', () => {
        sound.playUiClick();
        startPuzzleLevel(level.id);
      });
      grid.appendChild(card);
    });
    dom.mapScroll.appendChild(customSec);
  }
}

// ======================== Timer ========================

function startTimer() {
  stopTimer();
  state.elapsedSec = 0;
  dom.timerText.textContent = '00:00';
  state.timerHandle = setInterval(() => {
    if (state.mode !== 'sandbox' && !state.solved && state.screen === 'game') {
      state.elapsedSec++;
      dom.timerText.textContent = formatTime(state.elapsedSec);
    }
  }, 1000);
}

function stopTimer() {
  if (state.timerHandle) {
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }
}

// ======================== Level / Mode Launchers ========================

function initScatteredPieces(animatedDeal = true) {
  const presetMap = state.isPortraitBoard ? PORTRAIT_SCATTER_PRESET : SCATTER_PRESET;
  state.pieces = PIECE_DEFS.map((def, idx) => {
    const preset = presetMap[def.id];
    return makeAnimatedPiece(
      { id: def.id, x: preset.x, y: preset.y, rot: preset.rot, flip: preset.flip },
      animatedDeal ? idx : -1
    );
  });
  kickAnimation();
}

function initAssembledSquarePieces() {
  const sqLevel = BUILTIN_LEVELS[0];
  state.pieces = sqLevel.solution.map((p, idx) => makeAnimatedPiece(p, idx));
  kickAnimation();
}

function beginPlayableStage(level, mode) {
  state.mode = mode;
  state.currentLevel = level;
  state.selectedId = null;
  state.overlappingIds = new Set();
  state.lockedPieceIds = new Set();
  state.comboCount = 0;
  state.revealedHintIds = [];
  state.activeHint = null;
  state.hintsUsed = 0;
  state.solved = false;
  state.livingReveal = false;
  state.matchPercent = 0;
  state.undoStack = [];
  state.drag = null;

  const solPolys = level.solution.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  state.silhouetteSnapPts = extractSilhouetteSnapFeatures(solPolys);
  state.symmetricSolutions = generateSymmetricSolutions(level.solution);
  state.dynamicSolution = level.solution;
  state.dynamicResult = null;

  showScreen('game');
  dom.victoryModal.classList.add('hidden');
  dom.admireBar.classList.add('hidden');
  dom.actionDock.classList.remove('hidden');
  dom.livingArtLayer.innerHTML = '';

  // Show gentle onboarding hint on Stage 1 if player hasn't solved any level yet
  const solvedAny = Object.keys(state.progress).length > 0;
  dom.onboardingPill.classList.toggle('hidden', solvedAny || level.id !== BUILTIN_LEVELS[0].id);

  initScatteredPieces(true);
  refreshDynamicSolution();
  startTimer();
  updateGameHudUI();
  renderSilhouette();
  renderHints();
  renderSnapGhost();
  render3DPieces(true);
  renderGizmo();
  updateMatchUI(0);
  sound.playLevelStart();
}

function startDailyChallenge() {
  const stage = createDailyStage();
  beginPlayableStage(stage, 'daily');
}

function startPuzzleLevel(levelId) {
  const level = getAllLevels().find((l) => l.id === levelId) || BUILTIN_LEVELS[0];
  beginPlayableStage(level, 'puzzle');
}

function startEndlessMode(resetStreak = true) {
  if (resetStreak) {
    state.endlessRound = 1;
    state.endlessStreak = 0;
    state.endlessScore = 0;
    state.endlessRecentIds = [];
  }
  const stage = createEndlessStage(state.endlessRound, state.endlessRecentIds);
  state.endlessRecentIds.push(stage.baseId);
  if (state.endlessRecentIds.length > 6) state.endlessRecentIds.shift();
  beginPlayableStage(stage, 'endless');
}

function startSandboxMode() {
  state.mode = 'sandbox';
  state.selectedId = null;
  state.overlappingIds = new Set();
  state.lockedPieceIds = new Set();
  state.revealedHintIds = [];
  state.activeHint = null;
  state.silhouetteSnapPts = null;
  state.symmetricSolutions = [];
  state.dynamicSolution = [];
  state.dynamicResult = null;
  state.solved = false;
  state.livingReveal = false;
  state.undoStack = [];
  state.drag = null;
  stopTimer();

  showScreen('game');
  dom.victoryModal.classList.add('hidden');
  dom.admireBar.classList.add('hidden');
  dom.actionDock.classList.remove('hidden');
  dom.onboardingPill.classList.add('hidden');
  dom.livingArtLayer.innerHTML = '';
  initAssembledSquarePieces();
  updateGameHudUI();
  renderSilhouette();
  renderHints();
  renderSnapGhost();
  render3DPieces();
  renderGizmo();
  sound.playLevelStart();
  showToast('自由工坊：随意创作 3D 七巧板，可存为自创关卡或导出作品图');
}

function updateGameHudUI() {
  const isSandbox = state.mode === 'sandbox';
  const isEndless = state.mode === 'endless';

  dom.puzzleMetrics.classList.toggle('hidden', isSandbox);
  dom.sandboxMetrics.classList.toggle('hidden', !isSandbox);
  dom.endlessHudStat.classList.toggle('hidden', !isEndless);
  dom.trayGuides.classList.toggle('hidden', isSandbox);
  dom.btnHint.classList.toggle('hidden', isSandbox);
  dom.btnSaveCustom.classList.toggle('hidden', !isSandbox);
  dom.btnExportPng.classList.toggle('hidden', !isSandbox);
  dom.gridRect.setAttribute('opacity', isSandbox ? (state.showGrid ? '0.82' : '0') : '0.45');

  dom.stageNumBadge.classList.remove('endless', 'sandbox');

  if (isSandbox) {
    dom.btnGameBackLabel.textContent = '主页';
    dom.stageNumBadge.textContent = '自由工坊';
    dom.stageNumBadge.classList.add('sandbox');
    dom.levelTitle.textContent = '创意桌面';
    dom.levelSubtitle.textContent = '自由拼接七块温润拼块，发挥无限想象';
  } else if (isEndless) {
    dom.btnGameBackLabel.textContent = '退出';
    dom.stageNumBadge.textContent = `无尽 · 第 ${state.endlessRound} 关`;
    dom.stageNumBadge.classList.add('endless');
    dom.levelTitle.textContent = state.currentLevel.name;
    dom.levelSubtitle.textContent = state.currentLevel.subtitle;
    dom.endlessStreakText.textContent = `连胜 ×${state.endlessStreak}`;
    dom.endlessScoreText.textContent = `${state.endlessScore} 分`;
  } else if (state.mode === 'daily') {
    dom.btnGameBackLabel.textContent = '主页';
    dom.stageNumBadge.textContent = '每日一拼';
    dom.stageNumBadge.classList.add('endless');
    dom.levelTitle.textContent = state.currentLevel.name;
    dom.levelSubtitle.textContent = state.currentLevel.subtitle;
  } else {
    dom.btnGameBackLabel.textContent = '关卡';
    const lvl = state.currentLevel;
    dom.stageNumBadge.textContent = lvl.isCustom ? '自创关卡' : `第 ${lvl.stageNum} 关`;
    dom.levelTitle.textContent = lvl.name;
    dom.levelSubtitle.textContent = lvl.subtitle || '';
  }

  updateDockStates();
}

// ======================== 3D Animation Loop ========================

function kickAnimation() {
  state.needsRender = true;
  if (state.animating) return;
  state.animating = true;
  state.lastFrameTime = performance.now();
  requestAnimationFrame(stepAnimation);
}

function stepAnimation(now) {
  const dt = Math.min(48, now - state.lastFrameTime) / 1000;
  state.lastFrameTime = now;
  const smooth = 1 - Math.exp(-16 * dt);
  const fastSmooth = 1 - Math.exp(-22 * dt);

  let stillMoving = false;

  for (let i = 0; i < state.pieces.length; i++) {
    const p = state.pieces[i];

    // Staggered entry deal delay
    if (p.dealDelay > 0) {
      p.dealDelay = Math.max(0, p.dealDelay - dt * 1000);
      stillMoving = true;
      continue;
    }

    // Smooth XY (skip actively dragged piece so animation loop never fights live finger/magnet tracking!)
    const isDraggedNow = state.drag?.type === 'move' && state.drag.pieceId === p.id && state.drag.moved;
    if (!isDraggedNow) {
      const dx = p.x - p.visX;
      const dy = p.y - p.visY;
      if (Math.hypot(dx, dy) > 0.004) {
        p.visX += dx * fastSmooth;
        p.visY += dy * fastSmooth;
        stillMoving = true;
      } else {
        p.visX = p.x;
        p.visY = p.y;
      }
    }

    // Smooth Rotation (shortest arc)
    const dRot = shortestAngleDiff(p.visRot, p.rot);
    if (Math.abs(dRot) > 0.15) {
      p.visRot = normalizeAngle(p.visRot + dRot * fastSmooth);
      stillMoving = true;
    } else {
      p.visRot = p.rot;
    }

    // Smooth 3D Lift
    const dLift = p.targetLift - p.lift;
    if (Math.abs(dLift) > 0.004) {
      p.lift += dLift * smooth;
      stillMoving = true;
      if (!p.dealTapped && p.lift < 0.12) {
        p.dealTapped = true;
        sound.playDealTap(i);
      }
    } else {
      p.lift = p.targetLift;
    }

    // Smooth landing bounce scale back to 1
    const targetScale = state.drag?.type === 'move' && state.drag.pieceId === p.id ? 1.04 : 1.0;
    const dScale = targetScale - p.scale;
    if (Math.abs(dScale) > 0.002) {
      p.scale += dScale * smooth;
      stillMoving = true;
    } else {
      p.scale = targetScale;
    }

    // 3D Flip horizontal squash/expand animation
    if (p.flipPhase > 0) {
      p.flipPhase = Math.min(1, p.flipPhase + dt * 5.6);
      // Cosine curve from +1 -> 0.08 -> +1 while logical flip already swapped
      const t = p.flipPhase;
      p.flipScaleX = Math.max(0.08, Math.abs(Math.cos(t * Math.PI)));
      p.lift = Math.max(p.lift, Math.sin(t * Math.PI) * 0.42);
      if (p.flipPhase >= 1) {
        p.flipPhase = 0;
        p.flipScaleX = 1;
      } else {
        stillMoving = true;
      }
    }

    // Victory golden shimmer wave
    if (p.shimmer > 0) {
      p.shimmer = Math.max(0, p.shimmer - dt * 1.4);
      stillMoving = true;
    }
  }

  if (state.screen === 'game') {
    render3DPieces();
    if (!(state.drag?.type === 'move' && state.drag.moved)) {
      renderGizmo();
      if (state.activeHint) renderHints();
    }
  }

  if (stillMoving) {
    requestAnimationFrame(stepAnimation);
  } else {
    state.animating = false;
  }
}

// ======================== Soft CNC-Milled Recessed Tray ========================

function renderSilhouette() {
  dom.silhouetteLayer.innerHTML = '';
  if (state.mode === 'sandbox') return;

  const level = state.currentLevel;
  const polys = level.solution.map((sol) =>
    getWorldVertices(sol.id, sol.x, sol.y, sol.rot, sol.flip)
  );

  // Use sharp exact polygons merged into ONE unified group so there are ZERO internal answer seams
  // and ZERO corner notches! SVG filter operates on the unified alpha silhouette strictly along the outer edge.

  // Layer 1: Soft sunlit lower rim catchlight on the routed outer cavity edge
  const rimGroup = createSvgEl('g', { transform: 'translate(0.035, 0.085)' });
  for (const verts of polys) {
    rimGroup.appendChild(
      createSvgEl('polygon', {
        points: ptsToAttr(verts),
        fill: 'var(--recess-rim)',
        stroke: 'var(--recess-rim)',
        'stroke-width': '0.07',
        'stroke-linejoin': 'round',
      })
    );
  }
  dom.silhouetteLayer.appendChild(rimGroup);

  // Layer 2: Seamless CNC-milled matte recess cavity with outer-edge inner ambient occlusion
  const cavityGroup = createSvgEl('g', { filter: 'url(#milledRecessFilter)' });
  for (const verts of polys) {
    cavityGroup.appendChild(
      createSvgEl('polygon', {
        points: ptsToAttr(verts),
        fill: 'var(--recess-floor)',
        stroke: 'var(--recess-floor)',
        'stroke-width': '0.045',
        'stroke-linejoin': 'round',
      })
    );
  }
  dom.silhouetteLayer.appendChild(cavityGroup);
}

function renderHints() {
  dom.hintLayer.innerHTML = '';
  dom.hintGuideLayer.innerHTML = '';

  if (state.mode === 'sandbox' || state.solved) {
    dom.hintBanner.classList.add('hidden');
    dom.boardFrame.classList.remove('hint-open');
    return;
  }

  const level = state.currentLevel;
  const palette = PALETTES[state.paletteKey];

  const activeSol = state.dynamicSolution?.length === 7 ? state.dynamicSolution : level.solution;
  for (const hintId of state.revealedHintIds) {
    if (state.activeHint && state.activeHint.targetSlot.id === hintId) continue;
    const sol = activeSol.find((s) => s.id === hintId);
    if (!sol) continue;
    const verts = getWorldVertices(sol.id, sol.x, sol.y, sol.rot, sol.flip);
    dom.hintLayer.appendChild(
      createSvgEl('path', {
        d: buildRoundedPolygonPath(verts, BLOCK_RADIUS, BLOCK_INSET),
        class: 'hint-poly',
      })
    );
  }

  if (!state.activeHint) {
    dom.hintBanner.classList.add('hidden');
    dom.boardFrame.classList.remove('hint-open');
    return;
  }
  dom.boardFrame.classList.add('hint-open');

  const { pieceId, targetSlot } = state.activeHint;
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) {
    dom.hintBanner.classList.add('hidden');
    return;
  }

  const color = palette.colors[pieceId];
  const targetVerts = getWorldVertices(
    targetSlot.id,
    targetSlot.x,
    targetSlot.y,
    targetSlot.rot,
    targetSlot.flip
  );

  dom.hintLayer.appendChild(
    createSvgEl('path', {
      d: buildRoundedPolygonPath(targetVerts, BLOCK_RADIUS, BLOCK_INSET),
      class: 'hint-poly active-target',
      fill: color,
    })
  );

  dom.hintLayer.appendChild(
    createSvgEl('circle', {
      cx: targetSlot.x,
      cy: targetSlot.y,
      r: 0.12,
      fill: 'var(--accent)',
      opacity: 0.85,
    })
  );

  // Curved animated arrow from block visual center to target slot
  const px = piece.visX;
  const py = piece.visY - piece.lift;
  const dx = targetSlot.x - px;
  const dy = targetSlot.y - py;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.45) {
    const nx = -dy / dist;
    const ny = dx / dist;
    const curveLift = Math.min(1.8, dist * 0.24) * (ny > 0 ? -1 : 1);
    const mx = (px + targetSlot.x) * 0.5 + nx * curveLift;
    const my = (py + targetSlot.y) * 0.5 + ny * curveLift;
    const sx = px + (dx / dist) * 0.35;
    const sy = py + (dy / dist) * 0.35;
    const ex = targetSlot.x - (dx / dist) * 0.28;
    const ey = targetSlot.y - (dy / dist) * 0.28;

    dom.hintGuideLayer.appendChild(
      createSvgEl('path', {
        d: `M ${sx.toFixed(3)} ${sy.toFixed(3)} Q ${mx.toFixed(3)} ${my.toFixed(3)} ${ex.toFixed(3)} ${ey.toFixed(3)}`,
        class: 'hint-guide-arrow',
        'marker-end': 'url(#hintArrowHead)',
      })
    );
  }

  const def = PIECE_MAP[pieceId];
  const guide = computeTransformInstruction(piece, targetSlot);
  dom.hintBanner.classList.remove('hidden');
  dom.hintSwatch.style.background = color;
  dom.hintStepTitle.textContent = `下一步：${def.name}`;
  dom.hintStepDesc.textContent = state.dynamicResult?.deadEnd
    ? `当前摆放有冲突 · ${guide.text}`
    : guide.text;
}

function renderSnapGhost() {
  if (!state.drag || state.drag.type !== 'move' || !state.drag.snapDelta?.snapped) {
    if (state.lastGhostKey !== '') {
      state.lastGhostKey = '';
      dom.snapGhostLayer.innerHTML = '';
    }
    return;
  }

  const piece = state.pieces.find((p) => p.id === state.drag.pieceId);
  if (!piece) return;
  const { dx, dy, tier, anchors } = state.drag.snapDelta;
  const gx = piece.x + dx;
  const gy = piece.y + dy;
  const key = `${piece.id}|${gx.toFixed(3)}|${gy.toFixed(3)}|${piece.rot}|${piece.flip ? 1 : 0}|${tier}`;
  if (key === state.lastGhostKey) return;
  state.lastGhostKey = key;

  dom.snapGhostLayer.innerHTML = '';
  const pathD = piece.flip ? LOCAL_PIECE_PATHS[piece.id].flipped : LOCAL_PIECE_PATHS[piece.id].normal;
  dom.snapGhostLayer.appendChild(
    createSvgEl('path', {
      d: pathD,
      transform: `translate(${gx.toFixed(4)} ${gy.toFixed(4)}) rotate(${piece.rot})`,
      class: `snap-ghost${tier === 1 ? ' snap-tier-1' : ''}`,
    })
  );

  // Glowing magnetic lock anchor dots for crisp tactile confirmation
  if (anchors && anchors.length > 0) {
    for (const [ax, ay] of anchors) {
      dom.snapGhostLayer.appendChild(
        createSvgEl('circle', {
          cx: ax.toFixed(3),
          cy: ay.toFixed(3),
          r: tier === 1 ? '0.16' : '0.12',
          class: 'snap-anchor-ring',
        })
      );
      dom.snapGhostLayer.appendChild(
        createSvgEl('circle', {
          cx: ax.toFixed(3),
          cy: ay.toFixed(3),
          r: '0.065',
          class: 'snap-anchor-dot',
        })
      );
    }
  }
}

/**
 * Persistent 60/120fps SVG piece DOM pool:
 * Builds each of the 7 physical Tangram blocks ONCE per theme/reveal state and updates ONLY
 * lightweight GPU transforms during dragging & spring animation — zero DOM teardown, zero
 * dropped touch events, and mobile-optimized vector shading for silky ProMotion smoothness!
 */
function ensurePieceDomPool(forceRebuild = false) {
  const palette = PALETTES[state.paletteKey];
  const isDark = state.paletteKey === 'slate';
  const fastMobile = isCoarsePointer();
  const livingKey = state.livingReveal ? (state.currentLevel?.id || '1') : '0';
  const sig = `${state.paletteKey}|${livingKey}|${fastMobile ? 1 : 0}`;

  if (!forceRebuild && state.pieceDomPool && state.piecePoolSig === sig) {
    return state.pieceDomPool;
  }

  state.piecePoolSig = sig;
  dom.pieceShadowsLayer.innerHTML = '';
  dom.pieceWallsLayer.innerHTML = '';
  dom.pieceTopsLayer.innerHTML = '';
  dom.pieceFloatLayer.innerHTML = '';

  const livingColorMap = state.livingReveal ? getLivingPalette(state.currentLevel) : null;
  const pool = {};

  for (const def of PIECE_DEFS) {
    const id = def.id;
    const color = (livingColorMap && livingColorMap[id]) || palette.colors[id];
    const dNorm = LOCAL_PIECE_PATHS[id].normal;

    // 1. Resting dual-layer GPU-native vector shadows (zero feGaussianBlur stall on any device!)
    const shadowGroup = createSvgEl('g', { 'pointer-events': 'none' });
    const shadowSoft = createSvgEl('path', {
      d: dNorm,
      fill: isDark ? 'rgba(4, 6, 10, 0.24)' : 'rgba(34, 24, 14, 0.08)',
    });
    const shadowAO = createSvgEl('path', {
      d: dNorm,
      fill: isDark ? 'rgba(4, 6, 10, 0.34)' : 'rgba(28, 20, 12, 0.13)',
    });
    shadowGroup.appendChild(shadowSoft);
    shadowGroup.appendChild(shadowAO);
    dom.pieceShadowsLayer.appendChild(shadowGroup);

    // 2. Resting smooth continuous rounded 3D base skirt
    const wallGroup = createSvgEl('g', { 'pointer-events': 'none' });
    const wallDeep = createSvgEl('path', {
      d: dNorm,
      fill: shadeHexColor(color, palette.sideShade),
    });
    const wallMid = createSvgEl('path', {
      d: dNorm,
      fill: shadeHexColor(color, palette.midShade),
    });
    wallGroup.appendChild(wallDeep);
    wallGroup.appendChild(wallMid);
    dom.pieceWallsLayer.appendChild(wallGroup);

    // 3. Elevated airborne shadow + wall (zero heavy filter rasterization -> locked 60/120fps drag!)
    const floatContainer = createSvgEl('g', { display: 'none' });
    const floatShadow = createSvgEl('path', {
      d: dNorm,
      fill: isDark ? 'rgba(4, 6, 10, 0.26)' : 'rgba(28, 20, 12, 0.13)',
      'pointer-events': 'none',
    });
    const floatWallDeep = createSvgEl('path', {
      d: dNorm,
      fill: shadeHexColor(color, palette.sideShade),
      'pointer-events': 'none',
    });
    const floatWallMid = createSvgEl('path', {
      d: dNorm,
      fill: shadeHexColor(color, palette.midShade),
      'pointer-events': 'none',
    });
    floatContainer.appendChild(floatShadow);
    floatContainer.appendChild(floatWallDeep);
    floatContainer.appendChild(floatWallMid);
    dom.pieceFloatLayer.appendChild(floatContainer);

    // 4. Persistent interactive top face group (listeners attached ONCE, NEVER destroyed mid-drag!)
    const topGroup = createSvgEl('g', {
      class: 'tangram-top-group',
      'data-piece-id': id,
    });

    // Invisible expanded touch hit-padding so fingers reliably grab small triangles & squares
    const hitStroke = def.area <= 2 ? (fastMobile ? '0.38' : '0.12') : (fastMobile ? '0.20' : '0.04');
    const hitPath = createSvgEl('path', {
      d: dNorm,
      fill: 'transparent',
      stroke: 'transparent',
      'stroke-width': hitStroke,
      'stroke-linejoin': 'round',
    });
    topGroup.appendChild(hitPath);

    // Crisp GPU-native matte rounded body (no per-frame SVG feGaussianBlur thrashing!)
    const bodyPath = createSvgEl('path', {
      d: dNorm,
      fill: color,
      class: 'piece-body',
    });
    topGroup.appendChild(bodyPath);

    // Material micro-texture
    const texPath = palette.texture
      ? createSvgEl('path', {
          d: dNorm,
          fill: palette.texture,
          'pointer-events': 'none',
        })
      : null;
    if (texPath) topGroup.appendChild(texPath);

    // Whisper-soft matte skylight falloff
    const lightPath = createSvgEl('path', {
      d: dNorm,
      fill: 'url(#matteSkylight)',
      'pointer-events': 'none',
    });
    topGroup.appendChild(lightPath);

    // Crisp Apple-style top-edge silky bevel highlight
    const rimPath = createSvgEl('path', {
      d: dNorm,
      fill: 'none',
      stroke: isDark ? 'rgba(255, 248, 236, 0.24)' : 'rgba(255, 253, 248, 0.48)',
      'stroke-width': '0.042',
      'pointer-events': 'none',
    });
    topGroup.appendChild(rimPath);

    // Warm golden shimmer pulse on lock-in / victory
    const shimmerPath = createSvgEl('path', {
      d: dNorm,
      fill: '#FFF2CC',
      'fill-opacity': '0',
      'pointer-events': 'none',
    });
    topGroup.appendChild(shimmerPath);

    // Crisp selection halo or red overlap warning outline
    const outlinePath = createSvgEl('path', {
      d: dNorm,
      fill: 'none',
      class: 'piece-outline',
      stroke: 'rgba(255, 252, 246, 0.16)',
      'stroke-width': '0.028',
      'pointer-events': 'none',
    });
    topGroup.appendChild(outlinePath);

    // Stable event bindings attached ONCE
    topGroup.addEventListener('pointerdown', (e) => onPiecePointerDown(e, id));
    topGroup.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (Date.now() - state.lastTouchFlipTime < 450) return;
      selectPiece(id);
      flipSelected();
    });
    topGroup.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectPiece(id);
      rotateSelected(getRotationStep());
    });
    topGroup.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        selectPiece(id);
        const dir = e.deltaY > 0 ? 1 : -1;
        rotateSelected(dir * getRotationStep());
      },
      { passive: false }
    );

    dom.pieceTopsLayer.appendChild(topGroup);

    pool[id] = {
      shadowGroup,
      shadowSoft,
      shadowAO,
      wallGroup,
      wallDeep,
      wallMid,
      floatContainer,
      floatShadow,
      floatWallDeep,
      floatWallMid,
      topGroup,
      allPaths: [
        shadowSoft,
        shadowAO,
        wallDeep,
        wallMid,
        floatShadow,
        floatWallDeep,
        floatWallMid,
        hitPath,
        bodyPath,
        ...(texPath ? [texPath] : []),
        lightPath,
        rimPath,
        shimmerPath,
        outlinePath,
      ],
      shimmerPath,
      outlinePath,
      lastFlipped: false,
      inFloat: false,
      lastRenderKey: '',
    };
  }

  state.pieceDomPool = pool;
  return pool;
}

/**
 * Ultra-fast dirty-checked GPU transform updater (0 DOM mutations for stationary pieces!).
 */
function render3DPieces(forceRebuild = false) {
  const pool = ensurePieceDomPool(forceRebuild);
  const isDark = state.paletteKey === 'slate';

  // Gently hide portrait tray helper text once any piece leaves the bottom holding well
  const trayLabel = document.getElementById('portraitTrayLabel');
  if (trayLabel) {
    const anyMovedUp = state.pieces.some((p) => p.y < 5.1);
    const wantOp = anyMovedUp ? '0' : '0.62';
    if (trayLabel.getAttribute('opacity') !== wantOp) {
      trayLabel.setAttribute('opacity', wantOp);
    }
  }

  for (const piece of state.pieces) {
    const node = pool[piece.id];
    if (!node) continue;

    const isFlipped = Boolean(piece.flip);
    const isDragging = state.drag?.type === 'move' && state.drag.pieceId === piece.id;
    const isSelected = state.selectedId === piece.id;
    const isOverlapping = state.overlappingIds.has(piece.id);
    const isElevated = isDragging || piece.lift > 0.04 || piece.flipPhase > 0;
    const lift = piece.lift;
    const tx = piece.visX;
    const ty = piece.visY - lift;
    const rot = piece.visRot;
    const sx = piece.scale * piece.flipScaleX;
    const sy = piece.scale;
    const shim = piece.shimmer > 0.01 ? (piece.shimmer * 0.48).toFixed(2) : '0';

    const renderKey = `${tx.toFixed(3)}|${ty.toFixed(3)}|${rot.toFixed(1)}|${sx.toFixed(3)}|${sy.toFixed(3)}|${lift.toFixed(2)}|${isFlipped?1:0}|${isDragging?1:0}|${isSelected?1:0}|${isOverlapping?1:0}|${isElevated?1:0}|${shim}`;
    if (!forceRebuild && node.lastRenderKey === renderKey) continue;
    node.lastRenderKey = renderKey;

    if (node.lastFlipped !== isFlipped) {
      const nextD = isFlipped ? LOCAL_PIECE_PATHS[piece.id].flipped : LOCAL_PIECE_PATHS[piece.id].normal;
      for (const pathEl of node.allPaths) {
        pathEl.setAttribute('d', nextD);
      }
      node.lastFlipped = isFlipped;
    }

    const scalePart = Math.abs(sx - 1) > 0.002 || Math.abs(sy - 1) > 0.002
      ? ` scale(${sx.toFixed(4)} ${sy.toFixed(4)})`
      : '';
    const baseRot = `rotate(${rot.toFixed(2)})${scalePart}`;
    const topTransform = `translate(${tx.toFixed(4)} ${ty.toFixed(4)}) ${baseRot}`;

    node.topGroup.setAttribute(
      'class',
      `tangram-top-group${isDragging ? ' dragging' : ''}${isSelected ? ' selected' : ''}${isOverlapping ? ' overlapping' : ''}`
    );
    node.topGroup.setAttribute('transform', topTransform);
    node.shimmerPath.setAttribute('fill-opacity', shim);
    node.outlinePath.setAttribute(
      'stroke',
      isSelected ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 252, 246, 0.14)'
    );
    node.outlinePath.setAttribute('stroke-width', isSelected ? '0.072' : '0.024');

    if (isElevated) {
      node.shadowGroup.setAttribute('display', 'none');
      node.wallGroup.setAttribute('display', 'none');
      node.floatContainer.removeAttribute('display');

      if (!node.inFloat) {
        node.floatContainer.appendChild(node.topGroup);
        dom.pieceFloatLayer.appendChild(node.floatContainer);
        node.inFloat = true;
      }

      const shDx = 0.08 + lift * 0.28;
      const shDy = 0.24 + lift * 0.90;
      const shAlpha = isDark
        ? Math.max(0.16, 0.30 - lift * 0.10)
        : Math.max(0.08, 0.15 - lift * 0.04);
      const thick = 0.14 + lift * 0.04;
      const wDx = thick * 0.12;

      node.floatShadow.setAttribute(
        'transform',
        `translate(${(tx + shDx).toFixed(4)} ${(ty + shDy).toFixed(4)}) ${baseRot}`
      );
      node.floatShadow.setAttribute(
        'fill',
        isDark ? `rgba(4, 6, 10, ${shAlpha.toFixed(2)})` : `rgba(28, 20, 12, ${shAlpha.toFixed(2)})`
      );
      node.floatWallDeep.setAttribute(
        'transform',
        `translate(${(tx + wDx).toFixed(4)} ${(ty + thick).toFixed(4)}) ${baseRot}`
      );
      node.floatWallMid.setAttribute(
        'transform',
        `translate(${(tx + wDx * 0.5).toFixed(4)} ${(ty + thick * 0.52).toFixed(4)}) ${baseRot}`
      );
    } else {
      node.floatContainer.setAttribute('display', 'none');
      node.shadowGroup.removeAttribute('display');
      node.wallGroup.removeAttribute('display');

      if (node.inFloat) {
        dom.pieceTopsLayer.appendChild(node.topGroup);
        node.inFloat = false;
      }

      const thick = 0.13;
      const wDx = thick * 0.12;
      node.shadowSoft.setAttribute(
        'transform',
        `translate(${(tx + 0.06).toFixed(4)} ${(ty + 0.23).toFixed(4)}) ${baseRot}`
      );
      node.shadowAO.setAttribute(
        'transform',
        `translate(${(tx + 0.018).toFixed(4)} ${(ty + 0.155).toFixed(4)}) ${baseRot}`
      );
      node.wallDeep.setAttribute(
        'transform',
        `translate(${(tx + wDx).toFixed(4)} ${(ty + thick).toFixed(4)}) ${baseRot}`
      );
      node.wallMid.setAttribute(
        'transform',
        `translate(${(tx + wDx * 0.5).toFixed(4)} ${(ty + thick * 0.52).toFixed(4)}) ${baseRot}`
      );
    }
  }
}

function renderGizmo() {
  dom.gizmoLayer.innerHTML = '';
  if (!state.selectedId || state.solved) {
    dom.pieceChip.classList.add('hidden');
    return;
  }
  if (state.drag?.type === 'move' && state.drag.moved) {
    return;
  }

  const piece = state.pieces.find((p) => p.id === state.selectedId);
  if (!piece) return;

  const def = PIECE_MAP[piece.id];
  const radius = GIZMO_RADIUS[def.type] || 1.5;
  const cx = piece.visX;
  const cy = piece.visY - piece.lift;

  const palette = PALETTES[state.paletteKey];
  dom.pieceChip.classList.remove('hidden');
  dom.pieceChipDot.style.background = palette.colors[piece.id];
  dom.pieceChipName.textContent = def.name + (piece.flip && def.chiral ? ' · 镜像' : '');
  dom.pieceChipAngle.textContent = `${Math.round(normalizeAngle(piece.rot))}°`;

  dom.gizmoLayer.appendChild(
    createSvgEl('circle', {
      cx,
      cy,
      r: radius,
      class: 'gizmo-ring',
    })
  );

  dom.gizmoLayer.appendChild(
    createSvgEl('circle', {
      cx,
      cy,
      r: 0.085,
      class: 'gizmo-center',
    })
  );

  const rad = ((piece.visRot - 90) * Math.PI) / 180;
  const hx = cx + Math.cos(rad) * radius;
  const hy = cy + Math.sin(rad) * radius;

  const handleGroup = createSvgEl('g', {
    class: 'gizmo-handle-group',
    transform: `translate(${hx.toFixed(4)} ${hy.toFixed(4)})`,
  });

  const handleTitle = createSvgEl('title');
  handleTitle.textContent = '单击旋转 45°，按住拖拽连续旋转';
  handleGroup.appendChild(handleTitle);

  const touchFriendly = isCoarsePointer();
  const hitR = touchFriendly ? 0.84 : 0.60;
  const visR = touchFriendly ? 0.44 : 0.37;

  handleGroup.appendChild(
    createSvgEl('circle', {
      cx: 0,
      cy: 0,
      r: hitR,
      fill: 'transparent',
    })
  );

  handleGroup.appendChild(
    createSvgEl('circle', {
      cx: 0,
      cy: 0,
      r: visR,
      class: 'gizmo-handle-bg',
    })
  );

  const iconScale = touchFriendly ? 1.18 : 1;
  handleGroup.appendChild(
    createSvgEl('path', {
      d: 'M 0.14 -0.05 A 0.15 0.15 0 1 1 0.03 -0.15 M 0.14 -0.17 L 0.15 -0.04 L 0.02 -0.05',
      transform: iconScale !== 1 ? `scale(${iconScale})` : '',
      fill: 'none',
      stroke: 'var(--accent)',
      'stroke-width': '0.06',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'pointer-events': 'none',
    })
  );

  handleGroup.addEventListener('pointerdown', (e) => onRotateHandleDown(e, piece.id));
  handleGroup.addEventListener('dblclick', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  dom.gizmoLayer.appendChild(handleGroup);
}

function updateDockStates() {
  const hasSel = Boolean(state.selectedId) && !state.solved;
  dom.btnRotCCW.disabled = !hasSel;
  dom.btnRotCW.disabled = !hasSel;
  dom.btnFlip.disabled = !hasSel;
  dom.btnUndo.disabled = state.undoStack.length === 0 || state.solved;

  const isPara = state.selectedId === 'parallelogram' && hasSel;
  dom.btnFlip.classList.toggle('highlight-flip', isPara);
}

function updateMatchUI(pct) {
  const rounded = Math.max(0, Math.min(100, Math.round(pct)));
  state.matchPercent = rounded;
  dom.matchPercent.textContent = `${rounded}%`;
  dom.matchBarFill.style.width = `${rounded}%`;
  dom.matchDot.classList.remove('warm', 'hot');
  const matchStat = dom.matchDot.closest('.match-stat');
  if (matchStat) matchStat.classList.toggle('is-hot', rounded >= 85);
  if (rounded >= 85) dom.matchDot.classList.add('hot');
  else if (rounded >= 45) dom.matchDot.classList.add('warm');
}

function refreshDynamicSolution() {
  if (state.mode === 'sandbox' || !state.currentLevel?.solution) {
    state.dynamicResult = null;
    state.dynamicSolution = [];
    return null;
  }
  const res = solveDynamicCompletion(
    state.pieces,
    state.currentLevel.solution,
    state.symmetricSolutions
  );
  state.dynamicResult = res;
  state.dynamicSolution = res.solution;
  return res;
}

function computeOpenDynamicSlots(activePieceId) {
  if (state.mode === 'sandbox' || !state.dynamicSolution?.length) return null;
  const activeType = PIECE_MAP[activePieceId]?.type;
  const others = state.pieces.filter((p) => p.id !== activePieceId);
  const open = [];

  for (const slot of state.dynamicSolution) {
    if (PIECE_MAP[slot.id]?.type !== activeType) continue;
    const sv = getWorldVertices(slot.id, slot.x, slot.y, slot.rot, slot.flip);
    const slotArea = PIECE_MAP[slot.id].area;
    let occupied = false;
    for (const o of others) {
      const ov = getWorldVertices(o.id, o.x, o.y, o.rot, o.flip);
      if (polygonIntersectionArea(sv, ov) > slotArea * 0.45) {
        occupied = true;
        break;
      }
    }
    if (!occupied) open.push(slot);
  }
  return open;
}

// ======================== Piece Manipulation ========================

function bringToFront(pieceId) {
  const idx = state.pieces.findIndex((p) => p.id === pieceId);
  if (idx >= 0 && idx < state.pieces.length - 1) {
    const [item] = state.pieces.splice(idx, 1);
    state.pieces.push(item);
  }
}

function selectPiece(pieceId) {
  state.selectedId = pieceId;
  if (pieceId) {
    bringToFront(pieceId);
    const selNode = state.pieceDomPool?.[pieceId];
    if (selNode && !selNode.inFloat && selNode.topGroup.parentNode === dom.pieceTopsLayer) {
      dom.pieceTopsLayer.appendChild(selNode.topGroup);
      dom.pieceWallsLayer.appendChild(selNode.wallGroup);
    }
  }
  render3DPieces();
  renderGizmo();
  updateDockStates();
}

function triggerBoardBump() {
  dom.boardFrame.classList.remove('impact-bump');
  void dom.boardFrame.offsetWidth;
  dom.boardFrame.classList.add('impact-bump');
}

function rotateSelected(deltaDeg) {
  if (!state.selectedId || state.solved) return;
  const piece = state.pieces.find((p) => p.id === state.selectedId);
  if (!piece) return;

  pushUndoSnapshot();
  piece.rot = normalizeAngle(piece.rot + deltaDeg);
  piece.scale = 1.05;
  sound.playRotate();
  haptic(7);

  const others = state.pieces.filter((p) => p.id !== piece.id);
  const openSlots = computeOpenDynamicSlots(piece.id);
  const snap = computeMagneticSnap(piece, others, state.silhouetteSnapPts, 0.34, openSlots, 0.46);
  if (snap.snapped) {
    piece.x += snap.dx;
    piece.y += snap.dy;
  }

  kickAnimation();
  afterPieceSettled(piece, snap.snapped);
}

function flipSelected() {
  if (!state.selectedId || state.solved) return;
  const piece = state.pieces.find((p) => p.id === state.selectedId);
  if (!piece) return;

  pushUndoSnapshot();
  piece.flip = !piece.flip;
  piece.flipPhase = 0.01;
  sound.playFlip();
  haptic(9);

  const others = state.pieces.filter((p) => p.id !== piece.id);
  const openSlots = computeOpenDynamicSlots(piece.id);
  const snap = computeMagneticSnap(piece, others, state.silhouetteSnapPts, 0.34, openSlots, 0.46);
  if (snap.snapped) {
    piece.x += snap.dx;
    piece.y += snap.dy;
  }

  kickAnimation();
  afterPieceSettled(piece, snap.snapped);
}

function undoMove() {
  if (state.undoStack.length === 0 || state.solved) return;
  const snap = state.undoStack.pop();
  for (const saved of snap) {
    const p = state.pieces.find((it) => it.id === saved.id);
    if (p) {
      p.x = saved.x;
      p.y = saved.y;
      p.rot = saved.rot;
      p.flip = saved.flip;
    }
  }
  sound.playRotate();
  kickAnimation();
  afterPieceSettled(null, false);
}

// ======================== Pointer Interaction ========================

function onPiecePointerDown(e, pieceId) {
  if (e.button === 2) return;
  if (state.solved) return;
  e.preventDefault();
  e.stopPropagation();

  sound.unlock();
  dom.onboardingPill.classList.add('hidden');
  selectPiece(pieceId);
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) return;

  const world = clientToWorld(e.clientX, e.clientY);
  const isTouch = e.pointerType === 'touch';
  piece.targetLift = isTouch ? 0.50 : 0.42;
  piece.lift = isTouch ? 0.22 : 0.16; // immediate tactile lift feedback on frame 0!
  sound.playPickup();
  if (isTouch) haptic(6);

  const otherPieces = state.pieces.filter((p) => p.id !== pieceId);
  state.drag = {
    type: 'move',
    pieceId,
    pointerId: e.pointerId,
    isTouch,
    touchOffsetY: isTouch ? -0.52 : 0,
    touchEase: 0,
    startClient: { x: e.clientX, y: e.clientY },
    startWorld: world,
    pieceStart: { x: piece.x, y: piece.y },
    preDragSnapshot: clonePiecesLogical(),
    openSlots: computeOpenDynamicSlots(pieceId),
    otherPieces,
    cachedNeighbors: buildSnapNeighborsCache(otherPieces, state.silhouetteSnapPts),
    moved: false,
    snapDelta: null,
    lastSnapKey: '',
  };

  dom.boardSvg.setPointerCapture(e.pointerId);
  render3DPieces();
  kickAnimation();
}

function onRotateHandleDown(e, pieceId) {
  if (e.button === 2) return;
  if (state.solved) return;
  e.preventDefault();
  e.stopPropagation();

  sound.unlock();
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) return;

  state.drag = {
    type: 'rotate',
    pieceId,
    pointerId: e.pointerId,
    startClient: { x: e.clientX, y: e.clientY },
    movedPx: 0,
    preDragSnapshot: clonePiecesLogical(),
    lastRot: piece.rot,
    changed: false,
  };

  dom.boardSvg.setPointerCapture(e.pointerId);
}

function processPointerMove(clientX, clientY) {
  if (!state.drag) return;
  const piece = state.pieces.find((p) => p.id === state.drag.pieceId);
  if (!piece) return;

  const world = clientToWorld(clientX, clientY);

  if (state.drag.type === 'move') {
    const travelPx = Math.hypot(
      clientX - state.drag.startClient.x,
      clientY - state.drag.startClient.y
    );
    const pxThresh = state.drag.isTouch ? 6 : 4;
    if (!state.drag.moved && travelPx > pxThresh) {
      state.drag.moved = true;
      dom.gizmoLayer.innerHTML = '';
    }
    if (!state.drag.moved) return;

    const dx = world.x - state.drag.startWorld.x;
    const dy = world.y - state.drag.startWorld.y;

    // Fast smooth finger-offset so touch dragging feels immediately responsive & unobstructed
    if (state.drag.isTouch && state.drag.touchEase < 1) {
      state.drag.touchEase = Math.min(1, state.drag.touchEase + 0.34);
    }
    const fingerOffset = state.drag.touchOffsetY * state.drag.touchEase;
    const cfg = getActiveBoardLayout();

    piece.x = Math.max(cfg.clampX[0], Math.min(cfg.clampX[1], state.drag.pieceStart.x + dx));
    piece.y = Math.max(cfg.clampY[0], Math.min(cfg.clampY[1], state.drag.pieceStart.y + dy + fingerOffset));

    const snap = computeMagneticSnap(
      piece,
      state.drag.otherPieces,
      state.silhouetteSnapPts,
      state.drag.isTouch ? 0.62 : 0.48,
      state.drag.openSlots,
      state.drag.isTouch ? 0.80 : 0.64,
      state.drag.cachedNeighbors
    );
    state.drag.snapDelta = snap;

    // Physical magnetic attraction feel: gently pull visual block toward snap lock while dragging!
    if (snap.snapped) {
      const snapKey = `${Math.round((piece.x + snap.dx) * 10)},${Math.round((piece.y + snap.dy) * 10)}`;
      if (snapKey !== state.drag.lastSnapKey) {
        state.drag.lastSnapKey = snapKey;
        sound.playMagnetTick();
        if (state.drag.isTouch) haptic(4);
      }
      const pull = snap.tier === 1 ? 0.86 : 0.66;
      piece.visX = piece.x + snap.dx * pull;
      piece.visY = piece.y + snap.dy * pull;
    } else {
      state.drag.lastSnapKey = '';
      piece.visX = piece.x;
      piece.visY = piece.y;
    }

    // Real-time live Match % evaluation throttled cleanly to ~9Hz so drag stays locked at 60/120fps!
    const nowMs = performance.now();
    if (state.mode !== 'sandbox' && state.currentLevel?.solution && nowMs - state.lastLiveEvalAt >= 110) {
      state.lastLiveEvalAt = nowMs;
      const livePieces = snap.snapped
        ? state.pieces.map((p) =>
            p.id === piece.id ? { ...p, x: piece.x + snap.dx, y: piece.y + snap.dy } : p
          )
        : state.pieces;
      const liveRes = evaluatePuzzleProgress(livePieces, state.currentLevel.solution);
      state.overlappingIds = liveRes.overlappingIds;
      updateMatchUI(liveRes.iou * 100);
    }

    renderSnapGhost();
    render3DPieces();
    if (state.activeHint?.pieceId === piece.id && nowMs - state.lastLiveEvalAt < 20) renderHints();
  } else if (state.drag.type === 'rotate') {
    const travel = Math.hypot(
      clientX - state.drag.startClient.x,
      clientY - state.drag.startClient.y
    );
    state.drag.movedPx = Math.max(state.drag.movedPx, travel);
    if (state.drag.movedPx <= 10) return;

    const rawAngle =
      (Math.atan2(world.y - piece.y, world.x - piece.x) * 180) / Math.PI + 90;
    const step = getRotationStep();
    const snappedAngle = normalizeAngle(Math.round(rawAngle / step) * step);
    if (Math.abs(snappedAngle - state.drag.lastRot) > 0.1) {
      piece.rot = snappedAngle;
      state.drag.lastRot = snappedAngle;
      state.drag.changed = true;
      sound.playRotate();
      haptic(6);
      kickAnimation();
      if (state.activeHint?.pieceId === piece.id) renderHints();
    }
  }
}

function onBoardPointerMove(e) {
  if (!state.drag || e.pointerId !== state.drag.pointerId) return;
  e.preventDefault();
  state.pendingMoveEvent = { x: e.clientX, y: e.clientY };
  if (!state.moveRafId) {
    state.moveRafId = requestAnimationFrame(() => {
      state.moveRafId = 0;
      if (state.pendingMoveEvent && state.drag) {
        const pt = state.pendingMoveEvent;
        state.pendingMoveEvent = null;
        processPointerMove(pt.x, pt.y);
      }
    });
  }
}

function onBoardPointerUp(e) {
  if (!state.drag || e.pointerId !== state.drag.pointerId) return;

  // Flush any pending RAF drag coordinates before finalizing drop!
  if (state.moveRafId) {
    cancelAnimationFrame(state.moveRafId);
    state.moveRafId = 0;
  }
  if (state.pendingMoveEvent) {
    const pt = state.pendingMoveEvent;
    state.pendingMoveEvent = null;
    processPointerMove(pt.x, pt.y);
  }

  const drag = state.drag;
  state.drag = null;
  try {
    dom.boardSvg.releasePointerCapture(e.pointerId);
  } catch {
    // ignore
  }

  const piece = state.pieces.find((p) => p.id === drag.pieceId);
  if (piece) piece.targetLift = 0;

  if (drag.type === 'move' && drag.moved && piece) {
    state.undoStack.push(drag.preDragSnapshot);
    if (state.undoStack.length > 40) state.undoStack.shift();

    let snapped = false;
    if (drag.snapDelta?.snapped) {
      piece.x += drag.snapDelta.dx;
      piece.y += drag.snapDelta.dy;
      piece.scale = 1.07;
      snapped = true;
    } else {
      piece.scale = 0.97;
      sound.playDrop();
    }

    kickAnimation();
    afterPieceSettled(piece, snapped);
  } else if (drag.type === 'rotate' && piece) {
    // Single click on circular rotate icon immediately rotates +45° clockwise!
    if (!drag.changed) {
      piece.rot = normalizeAngle(piece.rot + getRotationStep());
      piece.scale = 1.05;
      sound.playRotate();
      haptic(8);
    }

    state.undoStack.push(drag.preDragSnapshot);
    if (state.undoStack.length > 40) state.undoStack.shift();

    const others = state.pieces.filter((p) => p.id !== piece.id);
    const openSlots = computeOpenDynamicSlots(piece.id);
    const snap = computeMagneticSnap(piece, others, state.silhouetteSnapPts, 0.36, openSlots, 0.48);
    if (snap.snapped) {
      piece.x += snap.dx;
      piece.y += snap.dy;
    }
    kickAnimation();
    afterPieceSettled(piece, snap.snapped);
  } else {
    // Reliable mobile double-tap to flip piece (native dblclick is often suppressed on touch)
    if (drag.type === 'move' && !drag.moved && drag.isTouch && piece) {
      const now = Date.now();
      if (state.lastTap.pieceId === piece.id && now - state.lastTap.time < 340) {
        state.lastTap = { pieceId: null, time: 0 };
        state.lastTouchFlipTime = now;
        flipSelected();
        return;
      }
      state.lastTap = { pieceId: piece.id, time: now };
    }
    renderSnapGhost();
    kickAnimation();
    updateDockStates();
  }
}

// ======================== Evaluation, Juice & Victory ========================

function computeLockedPieceSet(level) {
  const dyn = refreshDynamicSolution();
  if (!dyn) return new Set();
  const locked = new Set();
  for (const pair of dyn.pairs) {
    if (pair.ratio >= 0.88 && !state.overlappingIds.has(pair.pieceId)) {
      locked.add(pair.pieceId);
    }
  }
  return locked;
}

function afterPieceSettled(movedPiece, didSnap) {
  renderSnapGhost();

  if (state.mode !== 'sandbox') {
    const level = state.currentLevel;
    const res = evaluatePuzzleProgress(state.pieces, level.solution);
    const prevOverlapSize = state.overlappingIds.size;
    state.overlappingIds = res.overlappingIds;
    updateMatchUI(res.iou * 100);

    // Detect newly locked-in pieces for juicy combo feedback!
    const newLocked = computeLockedPieceSet(level);
    let newlyLockedPiece = null;
    if (movedPiece && newLocked.has(movedPiece.id) && !state.lockedPieceIds.has(movedPiece.id)) {
      newlyLockedPiece = movedPiece;
    }
    state.lockedPieceIds = newLocked;

    if (movedPiece && state.overlappingIds.has(movedPiece.id) && res.overlappingIds.size >= prevOverlapSize) {
      sound.playOverlap();
    } else if (newlyLockedPiece) {
      state.comboCount = Math.min(7, state.comboCount + 1);
      const px = worldToFxPixel(newlyLockedPiece.x, newlyLockedPiece.y);
      const color = PALETTES[state.paletteKey].colors[newlyLockedPiece.id];
      boardFx.burstSnap(px.x, px.y, color, true);
      triggerBoardBump();
      newlyLockedPiece.shimmer = 1.0;
      kickAnimation();

      const msg =
        state.comboCount >= 3
          ? `完美嵌入！连击 ×${state.comboCount}`
          : state.comboCount === 2
            ? '精准贴合！连击 ×2'
            : '精准嵌入！';
      boardFx.spawnText(px.x, px.y - 26, msg, '#C9422A');
      sound.playLockIn(state.comboCount);
      haptic(15);
    } else if (movedPiece && didSnap) {
      const px = worldToFxPixel(movedPiece.x, movedPiece.y);
      const color = PALETTES[state.paletteKey].colors[movedPiece.id];
      boardFx.burstSnap(px.x, px.y, color, false);
      sound.playSnap(Math.max(0, state.comboCount));
      haptic(10);
    }

    if (res.solved && !state.solved) {
      handleVictory(level);
      return;
    }

    syncActiveHint();
  } else {
    // Sandbox overlap check + snap FX
    if (movedPiece && didSnap) {
      const px = worldToFxPixel(movedPiece.x, movedPiece.y);
      const color = PALETTES[state.paletteKey].colors[movedPiece.id];
      boardFx.burstSnap(px.x, px.y, color, false);
      sound.playSnap(2);
    }
    const overlapping = new Set();
    const polys = state.pieces.map((p) => ({
      id: p.id,
      verts: getWorldVertices(p.id, p.x, p.y, p.rot, p.flip),
    }));
    for (let i = 0; i < polys.length; i++) {
      for (let j = i + 1; j < polys.length; j++) {
        if (polygonIntersectionArea(polys[i].verts, polys[j].verts) > 0.08) {
          overlapping.add(polys[i].id);
          overlapping.add(polys[j].id);
        }
      }
    }
    state.overlappingIds = overlapping;
  }

  renderHints();
  render3DPieces();
  renderGizmo();
  updateDockStates();
}

function handleVictory(level) {
  state.solved = true;
  state.livingReveal = true;
  state.selectedId = null;
  state.activeHint = null;
  state.overlappingIds = new Set();
  dom.onboardingPill.classList.add('hidden');
  stopTimer();
  updateMatchUI(100);

  // Gently micro-align any tiny hand gap (<= 0.16) onto the matched dynamic solution so living inlay is razor-flush
  const dyn = refreshDynamicSolution();
  if (dyn?.pairs) {
    for (const pair of dyn.pairs) {
      if (pair.ratio >= 0.90) {
        const p = state.pieces.find((it) => it.id === pair.pieceId);
        if (p && Math.hypot(p.x - pair.targetSlot.x, p.y - pair.targetSlot.y) <= 0.18) {
          p.x = pair.targetSlot.x;
          p.y = pair.targetSlot.y;
        }
      }
    }
  }

  // Trigger living semantic color inlay + animated illustration bloom right on the board!
  const baseId = level.baseId || level.id;
  const twistDeg = level.twistDeg || 0;
  dom.livingArtLayer.innerHTML = '';
  dom.livingArtLayer.appendChild(createLivingIllustrationForLevel(level, twistDeg));

  // Trigger golden shimmer wave across all 7 rounded blocks!
  state.pieces.forEach((p, idx) => {
    setTimeout(() => {
      p.shimmer = 1.0;
      p.scale = 1.045;
      kickAnimation();
    }, idx * 55);
  });

  const stars = state.hintsUsed === 0 ? 3 : state.hintsUsed === 1 ? 2 : 1;
  const speedBonus = Math.max(0, 90 - state.elapsedSec);
  let xpGain = stars * 40 + Math.round(speedBonus * 0.5);

  if (state.mode === 'endless') {
    state.endlessStreak += 1;
    const roundScore = 200 + stars * 80 + state.endlessStreak * 50 + speedBonus;
    state.endlessScore += roundScore;
    dom.endlessStreakText.textContent = `连胜 ×${state.endlessStreak}`;
    dom.endlessScoreText.textContent = `${state.endlessScore} 分`;
    state.profile = updateProfileOnWin({
      xpGain,
      endlessStreak: state.endlessStreak,
      endlessScore: state.endlessScore,
    });
  } else if (state.mode === 'daily') {
    xpGain += 120;
    markDailyCompletedToday();
    state.progress = saveLevelRecord(baseId, state.elapsedSec, state.hintsUsed);
    state.profile = updateProfileOnWin({ xpGain });
  } else {
    state.progress = saveLevelRecord(level.id, state.elapsedSec, state.hintsUsed);
    state.profile = updateProfileOnWin({ xpGain });
  }

  // Evaluate & unlock achievements!
  const toUnlock = ['first_clear'];
  if (state.hintsUsed === 0) toUnlock.push('no_hint_master');
  if (state.elapsedSec <= 30) toUnlock.push('speed_demon');
  if (state.comboCount >= 4) toUnlock.push('combo_artist');
  if (state.mode === 'endless' && state.endlessStreak >= 3) toUnlock.push('endless_walker');
  if (state.mode === 'daily') toUnlock.push('daily_checkin');
  const solvedBuiltinCount = BUILTIN_LEVELS.filter((l) => state.progress[l.id]?.solved).length;
  if (solvedBuiltinCount >= 5) toUnlock.push('collector_5');
  if (solvedBuiltinCount >= 25) toUnlock.push('collector_25');
  if (solvedBuiltinCount >= 50) toUnlock.push('collector_50');
  if (solvedBuiltinCount >= BUILTIN_LEVELS.length) toUnlock.push('collector_all');

  const newAchs = unlockAchievements(toUnlock);
  if (newAchs.length > 0) {
    const bonusXp = newAchs.reduce((s, a) => s + a.xp, 0);
    state.profile = updateProfileOnWin({ xpGain: bonusXp });
    showAchievementQueue(newAchs);
  }

  renderHints();
  render3DPieces(true);
  renderGizmo();
  updateDockStates();

  sound.playVictory();
  haptic([18, 40, 26]);
  boardFx.launchVictoryConfetti();
  triggerBoardBump();

  // Populate Victory Modal
  const rank = getRankInfo(state.profile.xp);
  dom.victoryRibbon.textContent =
    state.mode === 'endless'
      ? `无尽连关 · 第 ${state.endlessRound} 关 通关`
      : state.mode === 'daily'
        ? '每日一拼 · 今日打卡达成'
        : level.isCustom
          ? '自创关卡 通关'
          : `第 ${level.stageNum} 关 通关`;

  dom.victoryTitle.textContent =
    stars === 3 ? '巧思天成' : stars === 2 ? '妙手生花' : '大功告成';
  dom.victoryDesc.textContent = `「${level.name}」已点亮动态赋色并收录入七巧图鉴`;
  dom.victoryRankLabel.textContent = `${rank.title} Lv.${rank.level}`;
  dom.victoryXpGain.textContent = `+${xpGain} 经验`;
  dom.victoryXpBar.style.width = `${Math.max(8, rank.pct)}%`;
  dom.victoryTime.textContent = formatTime(state.elapsedSec);
  dom.admireCaption.textContent = `「${level.name}」动态赋色赏析`;

  if (state.mode === 'endless') {
    dom.victoryStat2Label.textContent = '当前连胜 / 总分';
    dom.victoryHints.textContent = `×${state.endlessStreak} · ${state.endlessScore}分`;
    dom.btnVictoryReplay.classList.add('hidden');
    dom.btnVictoryMap.textContent = '返回主页';
    dom.btnVictoryNext.textContent = `继续第 ${state.endlessRound + 1} 关 →`;
  } else if (state.mode === 'daily') {
    const ds = loadDailyState();
    dom.victoryStat2Label.textContent = '连续打卡';
    dom.victoryHints.textContent = `${ds.streak} 天`;
    dom.btnVictoryReplay.classList.add('hidden');
    dom.btnVictoryMap.textContent = '七巧图鉴';
    dom.btnVictoryNext.textContent = '继续闯关 →';
  } else {
    dom.victoryStat2Label.textContent = '使用提示';
    dom.victoryHints.textContent = `${state.hintsUsed} 次`;
    dom.btnVictoryReplay.classList.remove('hidden');
    dom.btnVictoryMap.textContent = '关卡地图';
    const allLevels = getAllLevels();
    const idx = allLevels.findIndex((l) => l.id === level.id);
    const nextLvl = idx >= 0 && idx < allLevels.length - 1 ? allLevels[idx + 1] : null;
    dom.btnVictoryNext.textContent = nextLvl
      ? nextLvl.stageNum
        ? `下一关 · 第 ${nextLvl.stageNum} 关 →`
        : `下一关 · ${nextLvl.name} →`
      : '挑战无尽连关 →';
  }

  // Reset stars for sequential pop-in animation
  const starEls = dom.victoryStars.querySelectorAll('.v-star');
  starEls.forEach((el) => el.classList.remove('earned'));

  // Let the player enjoy the living color-inlay animation for 1.5s before modal slides in!
  setTimeout(() => {
    if (!state.solved || state.screen !== 'game') return;
    dom.victoryModal.classList.remove('hidden');
    for (let i = 0; i < stars; i++) {
      setTimeout(() => {
        if (starEls[i]) {
          starEls[i].classList.add('earned');
          sound.playStarPop(i);
        }
      }, 180 + i * 210);
    }
  }, 1500);
}

// ======================== Guided Next-Step Hint System ========================

function computeUnplacedPairs(level) {
  const dyn = refreshDynamicSolution();
  return dyn ? dyn.unplaced : [];
}

function computeTransformInstruction(piece, targetSlot) {
  const area = PIECE_MAP[piece.id].area;
  const targetVerts = getWorldVertices(targetSlot.id, 0, 0, targetSlot.rot, targetSlot.flip);

  const findBestRot = (flipFlag) => {
    let best = null;
    for (let k = 0; k < 8; k++) {
      const rot = normalizeAngle(piece.rot + k * 45);
      const candVerts = getWorldVertices(piece.id, 0, 0, rot, flipFlag);
      const inter = polygonIntersectionArea(candVerts, targetVerts);
      if (inter > area * 0.96) {
        const signed = k <= 4 ? k : k - 8;
        if (!best || Math.abs(signed) < Math.abs(best.signed)) {
          best = { signed, rot, flip: flipFlag };
        }
      }
    }
    return best;
  };

  let best = findBestRot(piece.flip);
  let needFlip = false;
  if (!best) {
    best = findBestRot(!piece.flip);
    needFlip = true;
  }
  if (!best) {
    best = { signed: 0, rot: targetSlot.rot, flip: targetSlot.flip };
  }

  const actions = [];
  if (needFlip) actions.push('先翻转');
  if (best.signed > 0) {
    actions.push(best.signed === 4 ? '旋转 180°' : `顺转 ${best.signed} 次`);
  } else if (best.signed < 0) {
    actions.push(`逆转 ${Math.abs(best.signed)} 次`);
  }

  const text =
    actions.length === 0
      ? '角度已对齐，直接拖到虚线处'
      : `${actions.join('，再')}，移至虚线处`;

  return {
    needFlip,
    signedSteps: best.signed,
    targetRot: best.rot,
    targetFlip: best.flip,
    text,
  };
}

function syncActiveHint() {
  if (!state.activeHint) return;
  const { pieceId, targetSlot } = state.activeHint;
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) {
    state.activeHint = null;
    return;
  }

  const area = PIECE_MAP[pieceId].area;
  const pv = getWorldVertices(piece.id, piece.x, piece.y, piece.rot, piece.flip);
  const sv = getWorldVertices(targetSlot.id, targetSlot.x, targetSlot.y, targetSlot.rot, targetSlot.flip);
  if (polygonIntersectionArea(pv, sv) >= area * 0.86) {
    state.activeHint = null;
  }
}

function revealNextHint(forceCycle = false) {
  if (state.mode === 'sandbox' || state.solved) return;
  const level = state.currentLevel;
  const unplaced = computeUnplacedPairs(level);

  if (unplaced.length === 0) {
    state.activeHint = null;
    renderHints();
    showToast('所有板块已基本就位，微调对齐即可过关！');
    return;
  }

  let chosen = null;
  if (!forceCycle && state.selectedId && state.activeHint?.pieceId !== state.selectedId) {
    chosen = unplaced.find((u) => u.pieceId === state.selectedId) || null;
  }
  if (!chosen && state.activeHint) {
    const curIdx = unplaced.findIndex((u) => u.pieceId === state.activeHint.pieceId);
    chosen = unplaced[(curIdx + 1) % unplaced.length];
  }
  if (!chosen) chosen = unplaced[0];

  state.activeHint = { pieceId: chosen.pieceId, targetSlot: chosen.targetSlot };
  if (!state.revealedHintIds.includes(chosen.targetSlot.id)) {
    state.revealedHintIds.push(chosen.targetSlot.id);
    state.hintsUsed++;
  }

  selectPiece(chosen.pieceId);
  sound.playHint();
  renderHints();
}

function applyActiveHint() {
  if (!state.activeHint || state.mode === 'sandbox' || state.solved) return;
  const { pieceId, targetSlot } = state.activeHint;
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) return;

  const guide = computeTransformInstruction(piece, targetSlot);
  pushUndoSnapshot();

  piece.x = targetSlot.x;
  piece.y = targetSlot.y;
  piece.rot = guide.targetRot;
  piece.flip = guide.targetFlip;
  piece.lift = 0.55;
  piece.targetLift = 0;
  piece.scale = 1.07;

  state.activeHint = null;
  selectPiece(pieceId);
  kickAnimation();
  afterPieceSettled(piece, true);
}

function dismissActiveHint() {
  state.activeHint = null;
  renderHints();
}

// ======================== Sandbox: Save Custom & Export PNG ========================

function openSaveCustomModal() {
  const polys = state.pieces.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  let totalOverlap = 0;
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      totalOverlap += polygonIntersectionArea(polys[i], polys[j]);
    }
  }
  if (totalOverlap > 0.3) {
    sound.playOverlap();
    showToast('部分木块有重叠，请先分开再保存');
    return;
  }
  dom.customNameInput.value = '';
  dom.saveCustomModal.classList.remove('hidden');
  setTimeout(() => dom.customNameInput.focus(), 50);
}

function confirmSaveCustom() {
  const name = dom.customNameInput.value.trim();
  const created = saveCustomLevel(name, state.pieces);
  state.customLevels = loadCustomLevels();
  dom.saveCustomModal.classList.add('hidden');
  const newAchs = unlockAchievements(['creator_craft']);
  if (newAchs.length > 0) showAchievementQueue(newAchs);
  startPuzzleLevel(created.id);
  showToast(`已保存自创关卡「${created.name}」`);
}

function exportArtworkPng() {
  const canvas = document.createElement('canvas');
  const W = 1200;
  const H = 900;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const isDark = state.paletteKey === 'slate';
  const grad = ctx.createRadialGradient(W * 0.48, H * 0.40, 80, W * 0.5, H * 0.5, W * 0.68);
  grad.addColorStop(0, isDark ? '#2B2F39' : '#FAF7F1');
  grad.addColorStop(1, isDark ? '#1A1D24' : '#E8DFD2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const polys = state.pieces.map((p) => ({
    id: p.id,
    verts: getWorldVertices(p.id, p.x, p.y, p.rot, p.flip),
  }));
  const bbox = getBoundingBox(polys.map((p) => p.verts));
  const scale = Math.min((W - 260) / Math.max(bbox.width, 1), (H - 260) / Math.max(bbox.height, 1));
  const ox = W * 0.5 - bbox.cx * scale;
  const oy = H * 0.47 - bbox.cy * scale;
  const palette = PALETTES[state.paletteKey];

  const mapPt = (dx = 0, dy = 0) => ([x, y]) => [x * scale + ox + dx, y * scale + oy + dy];

  // Pass 1: Soft diffused natural tabletop shadows
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(4, 6, 10, 0.45)' : 'rgba(34, 24, 14, 0.18)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 14;
  for (const p of polys) {
    traceRoundedPolygon(ctx, p.verts, BLOCK_RADIUS, BLOCK_INSET, mapPt(0, 8));
    ctx.fillStyle = isDark ? 'rgba(6, 8, 12, 0.35)' : 'rgba(34, 24, 14, 0.14)';
    ctx.fill();
  }
  ctx.restore();

  // Pass 2: Smooth continuous rounded base lip
  for (const p of polys) {
    const color = palette.colors[p.id];
    traceRoundedPolygon(ctx, p.verts, BLOCK_RADIUS, BLOCK_INSET, mapPt(1.5, 11));
    ctx.fillStyle = shadeHexColor(color, palette.sideShade);
    ctx.fill();
  }

  // Pass 3: Soft satin rounded top faces
  for (const p of polys) {
    const color = palette.colors[p.id];
    traceRoundedPolygon(ctx, p.verts, BLOCK_RADIUS, BLOCK_INSET, mapPt(0, 0));
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.25)';
    ctx.stroke();
  }

  ctx.fillStyle = isDark ? '#D48C56' : '#8C7A66';
  ctx.font = '600 20px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`木韵七巧 · ${palette.name}`, W - 46, H - 38);

  const link = document.createElement('a');
  link.download = `qiqiaoban-${state.paletteKey}-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  sound.playHint();
  showToast('已导出高清圆润质感 PNG 作品图');
}

// ======================== Theme & Audio Controls ========================

function setTheme(key) {
  if (!PALETTES[key]) return;
  state.paletteKey = key;
  document.body.setAttribute('data-theme', key);
  ambientScene.setTheme(key);
  try {
    localStorage.setItem('qiqiaoban_palette', key);
  } catch {
    // ignore
  }
  document.querySelectorAll('.mat-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.theme === key);
  });
  if (dom.mobileThemeDot) {
    dom.mobileThemeDot.style.background = THEME_SWATCH_GRADIENTS[key] || '';
  }
  if (dom.metaThemeColor) {
    dom.metaThemeColor.setAttribute('content', THEME_META_COLORS[key] || '#F7F3EC');
  }

  if (state.screen === 'title') renderHeroEmblem();
  else if (state.screen === 'map') renderStageMap();
  else if (state.screen === 'gallery') renderGalleryScreen();
  else if (state.screen === 'game') {
    renderSilhouette();
    renderHints();
    render3DPieces();
    renderGizmo();
  }
}

function updateAudioIcons() {
  const sfxBtns = [dom.btnSound, dom.btnTitleSfx];
  for (const btn of sfxBtns) {
    btn.classList.toggle('muted', !sound.sfxEnabled);
    btn.querySelector('.ico-sfx-on')?.classList.toggle('hidden', !sound.sfxEnabled);
    btn.querySelector('.ico-sfx-off')?.classList.toggle('hidden', sound.sfxEnabled);
  }

  dom.btnBgm.classList.toggle('muted', !sound.bgmEnabled);
  dom.btnTitleBgm.classList.toggle('muted', !sound.bgmEnabled);
}

// ======================== Event Binding ========================

function bindEvents() {
  // Bulletproof mobile Web Audio + iOS media channel unlock:
  // Stay attached across touchstart/touchend/pointerdown/click/keydown until confirmed running!
  const unlockGestures = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'];
  const tryUnlockAudio = () => {
    sound.unlock();
    if (sound.isRunning()) {
      for (const evt of unlockGestures) {
        window.removeEventListener(evt, tryUnlockAudio, true);
      }
    }
  };
  for (const evt of unlockGestures) {
    window.addEventListener(evt, tryUnlockAudio, { capture: true, passive: true });
  }

  // Title screen actions
  dom.btnStartPlay.addEventListener('click', () => {
    sound.playUiClick();
    startPuzzleLevel(getNextRecommendedStage().id);
  });
  dom.btnDailyChallenge.addEventListener('click', () => {
    sound.playUiClick();
    startDailyChallenge();
  });
  dom.btnOpenMap.addEventListener('click', () => {
    sound.playUiClick();
    showScreen('map');
  });
  dom.btnOpenGallery.addEventListener('click', () => {
    sound.playUiClick();
    state.galleryTab = 'art';
    showScreen('gallery');
  });
  dom.btnStartEndless.addEventListener('click', () => {
    sound.playUiClick();
    startEndlessMode(true);
  });
  dom.btnStartSandbox.addEventListener('click', () => {
    sound.playUiClick();
    startSandboxMode();
  });

  // Gallery screen actions
  dom.btnGalleryBack.addEventListener('click', () => {
    sound.playUiClick();
    showScreen('title');
  });
  dom.tabGalleryArt.addEventListener('click', () => {
    sound.playUiClick();
    state.galleryTab = 'art';
    renderGalleryScreen();
  });
  dom.tabGalleryAch.addEventListener('click', () => {
    sound.playUiClick();
    state.galleryTab = 'ach';
    renderGalleryScreen();
  });

  // Map screen actions
  dom.btnMapBack.addEventListener('click', () => {
    sound.playUiClick();
    showScreen('title');
  });
  dom.btnMapEndless.addEventListener('click', () => {
    sound.playUiClick();
    startEndlessMode(true);
  });

  // Game screen back button
  dom.btnGameBack.addEventListener('click', () => {
    sound.playUiClick();
    if (state.mode === 'puzzle') showScreen('map');
    else showScreen('title');
  });

  // Material / Scene pills (on both Title & Game screens)
  document.querySelectorAll('.mat-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      setTheme(btn.dataset.theme);
      if (state.screen === 'game') showToast(`已切换材质：${PALETTES[btn.dataset.theme].name}`);
    });
  });

  // Compact mobile material cycle button inside game HUD
  if (dom.btnMobileTheme) {
    dom.btnMobileTheme.addEventListener('click', () => {
      sound.playUiClick();
      const idx = THEME_ORDER.indexOf(state.paletteKey);
      const nextKey = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      setTheme(nextKey);
      showToast(`已切换材质：${PALETTES[nextKey].name}`);
    });
  }

  // Adaptive portrait/landscape layout sync on orientation change or resize
  let resizeTimer = null;
  const onViewportResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      syncBoardLayout(true);
    }, 90);
  };
  window.addEventListener('resize', onViewportResize);
  window.addEventListener('orientationchange', onViewportResize);

  // Audio toggles (Title & Game)
  const toggleSfx = () => {
    sound.setEnabled(!sound.sfxEnabled);
    updateAudioIcons();
    if (sound.sfxEnabled) sound.playRotate();
    if (state.screen === 'game') showToast(sound.sfxEnabled ? '木块音效已开启' : '音效已静音');
  };
  const toggleBgm = () => {
    sound.setBgmEnabled(!sound.bgmEnabled);
    updateAudioIcons();
    sound.playUiClick();
    if (state.screen === 'game') showToast(sound.bgmEnabled ? '古筝背景音乐已开启' : '背景音乐已暂停');
  };
  dom.btnSound.addEventListener('click', toggleSfx);
  dom.btnTitleSfx.addEventListener('click', toggleSfx);
  dom.btnBgm.addEventListener('click', toggleBgm);
  dom.btnTitleBgm.addEventListener('click', toggleBgm);

  // Help modal
  dom.btnHelp.addEventListener('click', () => {
    sound.playUiClick();
    dom.helpModal.classList.remove('hidden');
  });
  dom.btnCloseHelp.addEventListener('click', () => dom.helpModal.classList.add('hidden'));
  dom.btnGotIt.addEventListener('click', () => dom.helpModal.classList.add('hidden'));
  dom.helpModal.addEventListener('click', (e) => {
    if (e.target === dom.helpModal) dom.helpModal.classList.add('hidden');
  });

  // Board pointer events
  dom.boardSvg.addEventListener('pointermove', onBoardPointerMove);
  dom.boardSvg.addEventListener('pointerup', onBoardPointerUp);
  dom.boardSvg.addEventListener('pointercancel', onBoardPointerUp);
  dom.boardSvg.addEventListener('pointerdown', (e) => {
    if (e.target === dom.boardSvg || e.target === dom.gridRect) {
      selectPiece(null);
    }
  });
  dom.boardSvg.addEventListener('contextmenu', (e) => e.preventDefault());

  // Sandbox toggles
  dom.chkGrid.addEventListener('change', () => {
    state.showGrid = dom.chkGrid.checked;
    dom.gridRect.setAttribute('opacity', state.showGrid ? '0.82' : '0');
  });
  dom.chkFineAngle.addEventListener('change', () => {
    state.fineAngle = dom.chkFineAngle.checked;
    showToast(state.fineAngle ? '已开启 15° 精细旋转' : '已恢复 45° 标准旋转');
  });

  // Bottom dock buttons
  dom.btnRotCCW.addEventListener('click', () => rotateSelected(-getRotationStep()));
  dom.btnRotCW.addEventListener('click', () => rotateSelected(getRotationStep()));
  dom.btnFlip.addEventListener('click', flipSelected);
  dom.btnUndo.addEventListener('click', undoMove);
  dom.btnReset.addEventListener('click', () => {
    pushUndoSnapshot();
    state.solved = false;
    state.selectedId = null;
    state.activeHint = null;
    state.overlappingIds = new Set();
    state.lockedPieceIds = new Set();
    state.comboCount = 0;
    if (state.mode === 'sandbox') {
      initAssembledSquarePieces();
      showToast('已还原为标准正方形');
    } else {
      initScatteredPieces(true);
      showToast('已重新发牌重置本关');
    }
    afterPieceSettled(null, false);
  });
  dom.btnHint.addEventListener('click', () => revealNextHint(false));
  dom.btnHintNext.addEventListener('click', () => revealNextHint(true));
  dom.btnHintApply.addEventListener('click', applyActiveHint);
  dom.btnHintClose.addEventListener('click', dismissActiveHint);
  dom.btnSaveCustom.addEventListener('click', openSaveCustomModal);
  dom.btnExportPng.addEventListener('click', exportArtworkPng);

  // Victory modal & Admire actions
  dom.btnVictoryAdmire.addEventListener('click', () => {
    sound.playUiClick();
    dom.victoryModal.classList.add('hidden');
    dom.actionDock.classList.add('hidden');
    dom.admireBar.classList.remove('hidden');
  });
  dom.btnAdmireContinue.addEventListener('click', () => {
    sound.playUiClick();
    dom.admireBar.classList.add('hidden');
    dom.actionDock.classList.remove('hidden');
    dom.victoryModal.classList.remove('hidden');
  });
  dom.btnVictoryMap.addEventListener('click', () => {
    sound.playUiClick();
    dom.victoryModal.classList.add('hidden');
    dom.admireBar.classList.add('hidden');
    if (state.mode === 'daily') {
      state.galleryTab = 'art';
      showScreen('gallery');
    } else {
      showScreen(state.mode === 'endless' ? 'title' : 'map');
    }
  });
  dom.btnVictoryReplay.addEventListener('click', () => {
    sound.playUiClick();
    dom.victoryModal.classList.add('hidden');
    dom.admireBar.classList.add('hidden');
    startPuzzleLevel(state.currentLevel.id);
  });
  dom.btnVictoryNext.addEventListener('click', () => {
    sound.playUiClick();
    dom.victoryModal.classList.add('hidden');
    dom.admireBar.classList.add('hidden');
    if (state.mode === 'endless') {
      state.endlessRound += 1;
      startEndlessMode(false);
    } else if (state.mode === 'daily') {
      startPuzzleLevel(getNextRecommendedStage().id);
    } else {
      const allLevels = getAllLevels();
      const idx = allLevels.findIndex((l) => l.id === state.currentLevel.id);
      if (idx >= 0 && idx < allLevels.length - 1) {
        startPuzzleLevel(allLevels[idx + 1].id);
      } else {
        startEndlessMode(true);
      }
    }
  });
  dom.victoryModal.addEventListener('click', (e) => {
    if (e.target === dom.victoryModal) dom.victoryModal.classList.add('hidden');
  });

  // Save custom modal
  dom.btnCancelSaveCustom.addEventListener('click', () =>
    dom.saveCustomModal.classList.add('hidden')
  );
  dom.btnConfirmSaveCustom.addEventListener('click', confirmSaveCustom);
  dom.customNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSaveCustom();
  });
  dom.saveCustomModal.addEventListener('click', (e) => {
    if (e.target === dom.saveCustomModal) dom.saveCustomModal.classList.add('hidden');
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    if (state.screen !== 'game') return;

    const modalOpen =
      !dom.victoryModal.classList.contains('hidden') ||
      !dom.saveCustomModal.classList.contains('hidden') ||
      !dom.helpModal.classList.contains('hidden');

    if (e.key === 'Escape') {
      if (modalOpen) {
        dom.victoryModal.classList.add('hidden');
        dom.saveCustomModal.classList.add('hidden');
        dom.helpModal.classList.add('hidden');
      } else {
        selectPiece(null);
      }
      return;
    }

    if (modalOpen) return;

    const k = e.key.toLowerCase();
    if (k === 'q' || e.key === 'ArrowLeft') {
      e.preventDefault();
      rotateSelected(-getRotationStep());
    } else if (k === 'e' || k === 'r' || e.key === 'ArrowRight') {
      e.preventDefault();
      rotateSelected(getRotationStep());
    } else if (k === 'f' || e.key === ' ') {
      e.preventDefault();
      flipSelected();
    } else if (k === 'h' && state.mode !== 'sandbox') {
      e.preventDefault();
      revealNextHint(false);
    } else if (k === 'z' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
      e.preventDefault();
      undoMove();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const ids = PIECE_DEFS.map((p) => p.id);
      const curIdx = ids.indexOf(state.selectedId);
      selectPiece(ids[(curIdx + 1) % ids.length]);
    }
  });
}

// ======================== Boot ========================

function boot() {
  try {
    const savedPalette = localStorage.getItem('qiqiaoban_palette');
    if (savedPalette && PALETTES[savedPalette]) {
      state.paletteKey = savedPalette;
    }
  } catch {
    // ignore
  }

  document.body.setAttribute('data-theme', state.paletteKey);
  ambientScene.setTheme(state.paletteKey);
  document.querySelectorAll('.mat-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.theme === state.paletteKey);
  });
  if (dom.mobileThemeDot) {
    dom.mobileThemeDot.style.background = THEME_SWATCH_GRADIENTS[state.paletteKey] || '';
  }
  if (dom.metaThemeColor) {
    dom.metaThemeColor.setAttribute('content', THEME_META_COLORS[state.paletteKey] || '#F7F3EC');
  }
  syncBoardLayout(false);
  updateAudioIcons();
  bindEvents();
  showScreen('title');
}

boot();
