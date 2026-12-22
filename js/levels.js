// 100 mathematically verified Tangram (七巧板) levels across 10 chapters
// plus Endless Mode generator, Craftsman Rank/XP profile, and custom levels persistence.

import { getWorldVertices, getBoundingBox } from './geometry.js';
import { LEVELS_100 } from './levels_data.js';

export const DIFFICULTIES = {
  beginner: { label: '入门', stars: 1, color: '#3F8A6C' },
  intermediate: { label: '进阶', stars: 2, color: '#C98A3A' },
  master: { label: '挑战', stars: 3, color: '#B85D3B' },
};

export const BUILTIN_LEVELS = LEVELS_100;

export const CHAPTERS = [
  { id: 1,  short: '第1章',  title: '第一章 · 经典启蒙', subtitle: '第 1 – 10 关 · 传世名形', badge: '入门', color: '#3F8A6C' },
  { id: 2,  short: '第2章',  title: '第二章 · 匠心雅器', subtitle: '第 11 – 20 关 · 几何器物', badge: '入门', color: '#4A8F7D' },
  { id: 3,  short: '第3章',  title: '第三章 · 萌宠乐园', subtitle: '第 21 – 30 关 · 猫犬兔熊', badge: '入门', color: '#568B8C' },
  { id: 4,  short: '第4章',  title: '第四章 · 飞禽百鸟', subtitle: '第 31 – 40 关 · 翎羽翱翔', badge: '进阶', color: '#C98A3A' },
  { id: 5,  short: '第5章',  title: '第五章 · 旷野走兽', subtitle: '第 41 – 50 关 · 骏马驼鹿', badge: '进阶', color: '#C47D3E' },
  { id: 6,  short: '第6章',  title: '第六章 · 水族奇虫', subtitle: '第 51 – 60 关 · 游鱼龟蟹', badge: '进阶', color: '#4A88A8' },
  { id: 7,  short: '第7章',  title: '第七章 · 虫蛇飞羽', subtitle: '第 61 – 70 关 · 灵蛇蝠鹰', badge: '进阶', color: '#7D6A96' },
  { id: 8,  short: '第8章',  title: '第八章 · 器物百工', subtitle: '第 71 – 80 关 · 锤剑灯钻', badge: '挑战', color: '#B85D3B' },
  { id: 9,  short: '第9章',  title: '第九章 · 建筑舟车', subtitle: '第 81 – 90 关 · 屋桥舟机', badge: '挑战', color: '#AD4D3E' },
  { id: 10, short: '第10章', title: '第十章 · 人物华饰', subtitle: '第 91 – 100 关 · 百态冠裳', badge: '巅峰', color: '#8E3E4C' },
];

/**
 * Generate an Endless Streak (无尽连关) stage from the 100-level pool.
 */
export function createEndlessStage(roundNum, recentIds = []) {
  const pool = BUILTIN_LEVELS.filter((l) => !recentIds.includes(l.id));
  const candidates = pool.length > 0 ? pool : BUILTIN_LEVELS;
  const base = candidates[Math.floor(Math.random() * candidates.length)];

  const rotOptions = roundNum <= 3 ? [0] : roundNum <= 8 ? [0, 90, 270] : [0, 90, 180, 270];
  const twistDeg = rotOptions[Math.floor(Math.random() * rotOptions.length)];
  const rad = (twistDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatedSolution = base.solution.map((p) => ({
    ...p,
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
    rot: (p.rot + twistDeg) % 360,
  }));

  return {
    ...base,
    id: `endless-${roundNum}-${base.id}`,
    baseId: base.id,
    twistDeg,
    stageNum: roundNum,
    isEndless: true,
    name: twistDeg === 0 ? base.name : `${base.name}·旋`,
    subtitle: `无尽连关 · 第 ${roundNum} 关${twistDeg ? `（旋转 ${twistDeg}° 变体）` : ''}`,
    solution: rotatedSolution,
  };
}

// ======================== Player Profile & Rank ========================

const PROFILE_KEY = 'qiqiaoban_profile_v1';

const RANKS = [
  { minXp: 0, title: '初学巧童', level: 1 },
  { minXp: 250, title: '木艺学徒', level: 2 },
  { minXp: 650, title: '巧思工匠', level: 3 },
  { minXp: 1200, title: '榫卯巧手', level: 4 },
  { minXp: 2000, title: '玲珑巧师', level: 5 },
  { minXp: 3200, title: '丹青画师', level: 6 },
  { minXp: 4800, title: '文房国手', level: 7 },
  { minXp: 7000, title: '百巧宗师', level: 8 },
  { minXp: 10000, title: '七巧圣手', level: 9 },
  { minXp: 14000, title: '天工开物', level: 10 },
];

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        xp: parsed.xp || 0,
        endlessBest: parsed.endlessBest || 0,
        endlessHighScore: parsed.endlessHighScore || 0,
        totalSolved: parsed.totalSolved || 0,
      };
    }
  } catch {
    // ignore
  }
  return { xp: 0, endlessBest: 0, endlessHighScore: 0, totalSolved: 0 };
}

export function getRankInfo(xp) {
  let cur = RANKS[0];
  let next = RANKS[1];
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].minXp) {
      cur = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  const pct = next
    ? Math.min(100, Math.round(((xp - cur.minXp) / (next.minXp - cur.minXp)) * 100))
    : 100;
  return {
    ...cur,
    xp,
    nextXp: next ? next.minXp : cur.minXp,
    pct,
  };
}

export function updateProfileOnWin({ xpGain, endlessStreak = 0, endlessScore = 0 }) {
  const profile = loadProfile();
  profile.xp += xpGain;
  profile.totalSolved += 1;
  if (endlessStreak > profile.endlessBest) profile.endlessBest = endlessStreak;
  if (endlessScore > profile.endlessHighScore) profile.endlessHighScore = endlessScore;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
  return profile;
}

// ======================== Persistence ========================

const PROGRESS_KEY = 'qiqiaoban_progress_v1';
const CUSTOM_LEVELS_KEY = 'qiqiaoban_custom_levels_v1';

export function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLevelRecord(levelId, timeSeconds, hintsUsed) {
  const progress = loadProgress();
  const prev = progress[levelId];
  const stars = hintsUsed === 0 ? 3 : hintsUsed === 1 ? 2 : 1;
  progress[levelId] = {
    solved: true,
    bestTime: prev ? Math.min(prev.bestTime, timeSeconds) : timeSeconds,
    stars: prev ? Math.max(prev.stars, stars) : stars,
    solvedAt: Date.now(),
  };
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
  return progress;
}

export function loadCustomLevels() {
  try {
    const raw = localStorage.getItem(CUSTOM_LEVELS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomLevel(name, pieces) {
  const polys = pieces.map((p) =>
    getWorldVertices(p.id, p.x, p.y, p.rot, p.flip)
  );
  const bbox = getBoundingBox(polys);
  const centered = pieces.map((p) => ({
    id: p.id,
    x: p.x - bbox.cx,
    y: p.y - bbox.cy,
    rot: p.rot,
    flip: p.flip,
  }));

  const custom = loadCustomLevels();
  const level = {
    id: `custom-${Date.now()}`,
    name: name.trim() || `我的创意 #${custom.length + 1}`,
    category: '自创',
    difficulty: 'intermediate',
    subtitle: '来自自由工坊的自创关卡',
    isCustom: true,
    solution: centered,
  };
  custom.unshift(level);
  try {
    localStorage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify(custom));
  } catch {
    // Ignore
  }
  return level;
}

export function deleteCustomLevel(levelId) {
  const custom = loadCustomLevels().filter((l) => l.id !== levelId);
  try {
    localStorage.setItem(CUSTOM_LEVELS_KEY, JSON.stringify(custom));
  } catch {
    // Ignore
  }
  return custom;
}
