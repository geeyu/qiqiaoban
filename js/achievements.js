// Daily Challenge (每日一拼) & Achievement Badge System (成就徽章)

import { BUILTIN_LEVELS } from './levels.js';

const ACHIEVEMENTS_KEY = 'qiqiaoban_achievements_v1';
const DAILY_KEY = 'qiqiaoban_daily_v1';

export const ACHIEVEMENTS = [
  {
    id: 'first_clear',
    title: '初试身手',
    desc: '完成第 1 个七巧板关卡',
    xp: 50,
  },
  {
    id: 'no_hint_master',
    title: '零提示巧手',
    desc: '不使用任何提示独立通关',
    xp: 80,
  },
  {
    id: 'speed_demon',
    title: '电光石火',
    desc: '在 30 秒内完成任意关卡',
    xp: 100,
  },
  {
    id: 'combo_artist',
    title: '行云流水',
    desc: '单局达成 4 连击精准嵌入',
    xp: 70,
  },
  {
    id: 'endless_walker',
    title: '无尽行者',
    desc: '在无尽连关模式中达成 3 连胜',
    xp: 120,
  },
  {
    id: 'daily_checkin',
    title: '日积月累',
    desc: '完成 1 次「每日一拼」挑战',
    xp: 90,
  },
  {
    id: 'creator_craft',
    title: '造物工匠',
    desc: '在自由工坊保存 1 个自创关卡',
    xp: 60,
  },
  {
    id: 'collector_5',
    title: '巧思藏家',
    desc: '在七巧图鉴中点亮 5 件作品',
    xp: 100,
  },
  {
    id: 'collector_25',
    title: '匠心初成',
    desc: '在七巧图鉴中点亮 25 件作品',
    xp: 200,
  },
  {
    id: 'collector_50',
    title: '半百芳华',
    desc: '在七巧图鉴中点亮 50 件作品',
    xp: 350,
  },
  {
    id: 'collector_all',
    title: '百关大宗师',
    desc: '点亮全部 100 件七巧图鉴',
    xp: 800,
  },
];

export function loadUnlockedAchievements() {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function unlockAchievements(ids = []) {
  if (!ids.length) return [];
  const map = loadUnlockedAchievements();
  const newlyUnlocked = [];
  for (const id of ids) {
    if (!map[id]) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        map[id] = { unlockedAt: Date.now() };
        newlyUnlocked.push(def);
      }
    }
  }
  if (newlyUnlocked.length > 0) {
    try {
      localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
  return newlyUnlocked;
}

// ======================== Daily Challenge (每日一拼) ========================

export function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadDailyState() {
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { completedDates: [], streak: 0 };
}

export function isDailyCompletedToday() {
  const ds = loadDailyState();
  return ds.completedDates.includes(getTodayKey());
}

export function markDailyCompletedToday() {
  const today = getTodayKey();
  const ds = loadDailyState();
  if (!ds.completedDates.includes(today)) {
    // Check if yesterday was completed to maintain streak
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yKey = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
    ds.streak = ds.completedDates.includes(yKey) ? ds.streak + 1 : 1;
    ds.completedDates.push(today);
    try {
      localStorage.setItem(DAILY_KEY, JSON.stringify(ds));
    } catch {
      // ignore
    }
  }
  return ds;
}

/**
 * Deterministic daily puzzle seeded from today's date (YYYY-MM-DD).
 */
export function createDailyStage() {
  const key = getTodayKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  // Pick among levels 1..15 (more interesting silhouettes than plain square)
  const idx = 1 + (hash % (BUILTIN_LEVELS.length - 1));
  const base = BUILTIN_LEVELS[idx];
  const twistDeg = [0, 90, 270][hash % 3];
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
    id: `daily-${key}`,
    baseId: base.id,
    isDaily: true,
    twistDeg,
    name: `${base.name} · 每日特选`,
    subtitle: `${key} 每日一拼${twistDeg ? ` · 旋转 ${twistDeg}° 挑战` : ''}`,
    solution: rotatedSolution,
  };
}
