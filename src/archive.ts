// 本机记录：说书人带完的局、玩家手机上收到的复盘；以及匿名的使用计数。
import { balance } from './engine/balance';
import { scriptOf } from './engine/core';
import type { GameState } from './engine/types';
import type { EndInfo, SeatInfo } from './room/protocol';

/** 最多留多少局（满了删最旧的） */
export const ARCHIVE_MAX = 50;

/** 同一局的标记：剧本 + 每个座位开局时的角色 + 开始发身份的时间（撤销回去再结束一次，算同一局） */
export const gameKey = (s: GameState) => `${s.script}|${s.seats.map((x) => `${x.n}:${x.startRole}`).join(',')}${s.startedAt ? `|${s.startedAt}` : ''}`;

/* ---------------- 说书人：我带过的局 ---------------- */

const ST_KEY = 'botc-archive-v1';

export interface Archived {
  key: string;
  /** 结束时的完整状态（复盘页直接用） */
  s: GameState;
  /** 每天/每夜的局势分（导出时一起存，以后校准用） */
  timeline: { night: number; phase: string; score: number }[];
  /** 开房间打的局：MVP 票数（投票时跟着更新） */
  mvp?: { votes: Record<string, number>; voters: number };
}

function readList<T>(key: string): T[] {
  try {
    const x = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}

/** 写入：存不下就删最旧的再试；一局都存不下返回 false */
function writeList<T>(key: string, list: T[]): boolean {
  for (let xs = list; xs.length; xs = xs.slice(1)) {
    try {
      localStorage.setItem(key, JSON.stringify(xs));
      return true;
    } catch {
      /* 删掉最旧的一局再试 */
    }
  }
  return false;
}

/** 最新的在前 */
export const loadArchive = (): Archived[] => readList<Archived>(ST_KEY).slice().reverse();

/** 局势分时间线：每天/每夜留最后一个分数 */
export function scoreTimeline(s: GameState, hist: GameState[]): Archived['timeline'] {
  const timeline: Archived['timeline'] = [];
  for (const h of [...hist, s]) {
    if (h.phase !== 'night' && h.phase !== 'day') continue;
    const item = { night: h.night, phase: h.phase, score: Math.round(balance(h).score) };
    const last = timeline[timeline.length - 1];
    if (last && last.night === item.night && last.phase === item.phase) timeline[timeline.length - 1] = item;
    else timeline.push(item);
  }
  return timeline;
}

/** 这一局存进"我带过的局"（同一局再结束一次就替换）；存不下返回 false */
export function archiveGame(s: GameState, hist: GameState[]): boolean {
  const key = gameKey(s);
  const all = readList<Archived>(ST_KEY);
  // 同一次结束再存一遍（重新打开结束页）：票数留着
  const mvp = all.find((x) => x.key === key && x.s.endedAt === s.endedAt)?.mvp;
  const list = all.filter((x) => x.key !== key);
  list.push({ key, s, timeline: scoreTimeline(s, hist), ...(mvp ? { mvp } : {}) });
  return writeList(ST_KEY, list.slice(-ARCHIVE_MAX));
}

/** MVP 票数变了：写进这一局的存档 */
export function archiveMvp(s: GameState, votes: Record<string, number>, voters: number) {
  const list = readList<Archived>(ST_KEY);
  const x = list.find((a) => a.key === gameKey(s) && a.s.endedAt === s.endedAt);
  if (!x || JSON.stringify(x.mvp) === JSON.stringify({ votes, voters })) return;
  x.mvp = { votes, voters };
  writeList(ST_KEY, list);
}

/** 这一局存下来的 MVP 票数（关了房间以后说书人还能看） */
export const archivedMvp = (s: GameState) => readList<Archived>(ST_KEY).find((x) => x.key === gameKey(s) && x.s.endedAt === s.endedAt)?.mvp;

export const isArchived =(s: GameState) => readList<Archived>(ST_KEY).some((x) => x.key === gameKey(s) && x.s.endedAt === s.endedAt);

/** 当前这局存不下时让位：删掉最旧的 5 局；没得删返回 false */
export function trimArchive(): boolean {
  const list = readList<Archived>(ST_KEY);
  if (!list.length) return false;
  if (!writeList(ST_KEY, list.slice(5))) localStorage.removeItem(ST_KEY);
  return true;
}

/** 存一份到手机文件：最后的状态 + 局势分时间线 */
export function exportArchived(a: Archived) {
  const s = a.s;
  const date = new Date(s.endedAt ?? Date.now());
  const day = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  const data = { app: '钟楼说书人', version: 1, exportedAt: new Date().toISOString(), script: scriptOf(s).name, count: s.count, winner: s.winner, winReason: s.winReason, timeline: a.timeline, game: s };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `钟楼说书人-${scriptOf(s).name}-${day}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------------- 玩家：我玩过的局 ---------------- */

const PL_KEY = 'botc-played-v1';
const LEGACY = 'botc-room-last-end-';

export interface Played {
  code: string;
  title?: string;
  seat: number;
  end: EndInfo;
  seats: Record<string, SeatInfo>;
}

/** 以前每个房间只存了"上一局"：第一次读时并进列表 */
function migratePlayed(): Played[] {
  const list = readList<Played>(PL_KEY);
  const old: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(LEGACY)) old.push(k);
    }
  } catch {
    return list;
  }
  if (!old.length) return list;
  for (const k of old) {
    try {
      const x = JSON.parse(localStorage.getItem(k) ?? 'null');
      if (x?.end && !list.some((y) => y.end.at === x.end.at)) list.push({ code: k.slice(LEGACY.length), seat: x.seat, end: x.end, seats: x.seats ?? {} });
    } catch {
      /* 坏的就不要了 */
    }
  }
  list.sort((a, b) => a.end.at - b.end.at);
  if (writeList(PL_KEY, list.slice(-ARCHIVE_MAX))) old.forEach((k) => localStorage.removeItem(k));
  return list;
}

/** 最新的在前 */
export const loadPlayed = (): Played[] => migratePlayed().slice().reverse();

/** 收到复盘就存（MVP 票数变了就更新那一条）；存不下返回 false */
export function savePlayed(p: Played): boolean {
  const list = readList<Played>(PL_KEY);
  // 同一个房间的同一局（撤销结束再结束一次，结束时间变了）：替换，不另存一条
  const i = list.findIndex((x) => x.code === p.code && (x.end.at === p.end.at || (!!p.end.game && x.end.game === p.end.game)));
  if (i >= 0 && JSON.stringify(list[i]) === JSON.stringify(p)) return true;
  if (i >= 0) list[i] = p;
  else list.push(p);
  return writeList(PL_KEY, list.slice(-ARCHIVE_MAX));
}

/** 我在这一局里赢了没有（按结束时的阵营） */
export function playedWon(p: Played): boolean | null {
  const me = p.end.seats.find((x) => x.n === p.seat);
  return me ? (me.evil ? 'evil' : 'good') === p.end.winner : null;
}

/* ---------------- 本机数据别被浏览器清掉 ---------------- */

/** 请浏览器别自动清这个网站的本机数据（有的浏览器会同意，有的不理） */
export function askPersist() {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* 不支持就算了 */
  }
}

/* ---------------- 匿名计数 ---------------- */

// 只记某天发生了几次，不带名字、座位、角色、设备身份。用 Firebase 数据库的 REST 接口原子加一，不加载 Firebase。
const DB = 'https://shuoshuren-a38f8-default-rtdb.firebaseio.com';
export type StatEvent = 'start' | 'end' | 'endRoom' | 'room' | 'archive' | 'played';
const COUNTED = 'botc-counted';

/** 记一次；once 填了就是同一件事在这台设备上只记一次（撤销后重来不重复记） */
export function track(ev: StatEvent, once?: string) {
  try {
    if (once) {
      const done = readList<string>(COUNTED);
      const id = `${ev}|${once}`;
      if (done.includes(id)) return;
      localStorage.setItem(COUNTED, JSON.stringify([...done, id].slice(-100)));
    }
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;
    const day = new Date().toISOString().slice(0, 10);
    fetch(`${DB}/stats/${day}/${ev}.json`, { method: 'PUT', body: JSON.stringify({ '.sv': { increment: 1 } }), keepalive: true }).catch(() => {});
  } catch {
    /* 记不上不影响使用 */
  }
}
