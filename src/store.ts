import { useCallback, useEffect, useState } from 'react';
import { trimArchive } from './archive';
import { clone, eventCount } from './engine/core';
import { aiSetCount } from './engine/ai';
import { newGame, setScript } from './engine/setup';
import { seeded, type Rng } from './engine/rng';
import type { GameState } from './engine/types';

const KEY = 'botc-storyteller-v1';
export const STORE_KEY = KEY;
const MAX_HISTORY = 300;

interface Saved {
  cur: GameState;
  hist: GameState[];
}

/** 老版本的存档（只有暗流涌动）补上新字段 */
function migrate(x: GameState): GameState {
  const base = newGame();
  return {
    ...base,
    ...x,
    script: x.script ?? 'tb',
    demonChar: x.demonChar ?? (x.seats.length ? 'imp' : null),
    gained: x.gained ?? {},
    ns: x.ns ? { ...{ doneActors: [], woke: [], lunaticPick: null }, ...x.ns } : null,
  };
}

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Saved;
    if (d?.cur?.v !== 1) return null;
    return { cur: migrate(d.cur), hist: d.hist.map(migrate) };
  } catch {
    return null;
  }
}

function save(d: Saved) {
  // 存不下（手机浏览器空间有限，撤销历史最多 300 份）：少留一些撤销记录再存，当前这一步一定要存住
  for (const keep of [d.hist.length, 50, 10, 0]) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ cur: d.cur, hist: keep ? d.hist.slice(-keep) : [] }));
      return;
    } catch {
      /* 再少留一些试一次 */
    }
  }
  // 还是存不下：当前这局优先，"我带过的局"删掉最旧的几局让位
  while (trimArchive()) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ cur: d.cur, hist: [] }));
      return;
    } catch {
      /* 再删几局 */
    }
  }
}

/** 游戏状态 + 撤销 + 自动存档（刷新/锁屏/没电后回到原来那一步） */
export function useGame() {
  const [data, setData] = useState<Saved>(() => load() ?? { cur: newGame(), hist: [] });

  useEffect(() => save(data), [data]);

  /** 每次改动都存一份旧状态，用来撤销 */
  const commit = useCallback((fn: (s: GameState) => void) => {
    setData((d) => {
      const next = clone(d.cur);
      fn(next);
      return { cur: next, hist: [...d.hist.slice(-(MAX_HISTORY - 1)), d.cur] };
    });
  }, []);

  /** 不进撤销历史的改动（例如切换台词风格） */
  const tweak = useCallback((fn: (s: GameState) => void) => {
    setData((d) => {
      const next = clone(d.cur);
      fn(next);
      return { cur: next, hist: d.hist };
    });
  }, []);

  /** 不随撤销回退的改动（例如某个座位改成当面）：现在和撤销历史里每一份一起改 */
  const pin = useCallback((fn: (s: GameState) => void) => {
    setData((d) => {
      const each = (x: GameState) => {
        const next = clone(x);
        fn(next);
        return next;
      };
      return { cur: each(d.cur), hist: d.hist.map(each) };
    });
  }, []);

  const undo = useCallback(() => {
    setData((d) => {
      if (!d.hist.length) return d;
      const back = d.hist[d.hist.length - 1];
      // 同一夜里撤销：说书人在每一步的选择留着（回到那一步还是他自己选的那条，不会退回推荐）
      const keep = back.ns && d.cur.ns && back.night === d.cur.night && back.phase === d.cur.phase && d.cur.ns.draft;
      const cur = keep ? { ...back, ns: { ...back.ns!, draft: { ...(back.ns!.draft ?? {}), ...d.cur.ns!.draft } } } : back;
      return { cur, hist: d.hist.slice(0, -1) };
    });
  }, []);

  /** AI 带到一半换成真人说书人：撤销历史里也去掉 AI，撤销上一步不会又变回 AI 带 */
  const dropAi = useCallback(() => {
    const strip = (x: GameState): GameState => {
      const next = { ...x };
      delete next.ai;
      return next;
    };
    setData((d) => ({ cur: strip(d.cur), hist: d.hist.map(strip) }));
  }, []);

  const reset = useCallback(() => {
    setData((d) => {
      const s: GameState = { ...newGame(), style: d.cur.style };
      // AI 局：留在 AI 设置页，剧本、人数、时长照旧（同一桌人接着玩，座位不用重选）
      if (d.cur.ai && d.cur.script !== 'custom') {
        s.ai = d.cur.ai;
        setScript(s, d.cur.script);
        aiSetCount(s, d.cur.count, seeded(Date.now()));
      }
      return { cur: s, hist: [] };
    });
  }, []);

  return { s: data.cur, hist: data.hist, prev: data.hist[data.hist.length - 1] ?? null, canUndo: data.hist.length > 0, commit, tweak, pin, undo, reset, dropAi };
}

export type Game = ReturnType<typeof useGame>;

/** 每一步的推荐用固定种子：刷新页面后推荐不会变 */
export function stepRng(s: GameState, extra = 0): Rng {
  return seeded(eventCount(s) * 7919 + s.night * 131 + (s.ns?.slot ?? 0) * 17 + extra);
}
