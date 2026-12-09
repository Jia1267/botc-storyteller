// 夜里接到玩家手机上：
// - 要选人的步骤：一进这一步就把"选几个人"（或选角色、是否、写一句话）发到他手机上，他选的人自动填到这一步（说书人可以改），选完才能下一步；
// - 要给信息的步骤：说书人确认后点「发给 N 号」，他点了"看完了"才能下一步；
// - 今晚没有行动的人：在夜里随机某一步收到"今晚你没有行动"，这样谁也看不出谁有行动。天亮要等所有人都点完。
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { demonSeat, seatName, teamOf, wakesAs } from '../../engine/core';
import { currentSlot, minionSeats, pendingActors, shouldRun, slotActor, slotsFor } from '../../engine/flow';
import type { GameState, Seat, SlotId } from '../../engine/types';
import { answerOf, hashUnit, idleMsgId, isNightMsg, msgStatus, nightMsgId, sameBody, type MsgBody, type PickAnswer, type PickAsk } from '../../room/protocol';
import { BottomBar, ConfirmButton, DoLeadCtx, PageStartCtx, PickEditCtx, PickLockCtx, type CardContent } from '../common';
import { useRoom, type HostRoom } from './hostRoom';

/** 房间开着、在游戏中：夜里走手机 */
export const phonesOn = (room: HostRoom) => !!room.code && room.meta?.phase === 'game';
/** 这个座位有人拿手机坐着 */
const phoneOf = (room: HostRoom, n: number, off: number[] = room.offline) => phonesOn(room) && !!room.seats[n] && !off.includes(n);

/** 说书人改成当面处理时，告诉他的手机一声（不算夜里要点完的消息，不挡天亮） */
const inPersonNote = (s: GameState, n: number): [string, MsgBody] => [
  // 中间带上是夜里还是白天：天亮/入夜以后手机上自动收起
  `H${s.night}-${s.phase === 'night' ? 'night' : 'day'}-${s.ns!.slot}-${n}`,
  {
    card: {
      title: '这一步说书人会当面处理',
      big: [],
      // 夜里大家低着头：不能叫他抬头看说书人（会看到别人被叫醒）
      lines: [s.phase === 'night' ? '你不用在手机上操作了。低着头或闭着眼，等说书人轻拍你。' : '你不用在手机上操作了，听说书人的。'],
      ok: '知道了',
    },
  },
];

export function usePhoneOn(n: number | undefined) {
  const room = useRoom();
  const ctx = useContext(StepCtx);
  const p = ctx?.phone;
  const off = useStepOff().off;
  // 房间关了，但他已经在手机上看过这一步的信息：照手机的说法（"已经发给"），不再让说书人当面叫醒他
  return n !== undefined && (phoneOf(room, n, off) || (!phonesOn(room) && !!p?.seen.includes(n)));
}

/*
 * 这一步改成当面处理的座位（点了"他手机不行"/"不等了"）：记在本机，撤销回到这一步还记得，
 * 不会又让说书人发到他手机上
 */
function useStepOff() {
  const room = useRoom();
  const ctx = useContext(StepCtx);
  const k = ctx ? `${STEP_KEY}${ctx.base}:phoneOff` : null;
  let stored: number[] = [];
  try {
    stored = k ? JSON.parse(localStorage.getItem(k) ?? '[]') : [];
  } catch {
    /* 读不到就只看这次的 */
  }
  const off = [...new Set([...room.offline, ...stored])];
  const add = (ns: number[]) => {
    const all = [...new Set([...off, ...ns])];
    try {
      if (k) localStorage.setItem(k, JSON.stringify(all));
    } catch {
      /* 存不了：撤销回来要再点一次 */
    }
    room.setOffline(all);
  };
  return { off, add };
}

/*
 * 这一步他在手机上看过的信息记在本机（按座位记内容）：游戏中关了房间以后，
 * 看过的人不用再当面叫醒一次；关房以后又改了内容的，照当面处理。
 */
function seenKey(ctx: { base: string } | null) {
  return ctx ? `${STEP_KEY}${ctx.base}:phoneSeen` : null;
}
function loadSeen(k: string | null): Record<string, string> {
  if (!k) return {};
  try {
    return JSON.parse(localStorage.getItem(k) ?? '{}');
  } catch {
    return {};
  }
}

type Status = 'none' | 'changed' | 'sent' | 'got' | 'read';

/** 一条消息的状态；给了内容就顺便看发出去的是不是现在这份（说书人改了信息要重发） */
function statusOf(room: HostRoom, n: number, id: string, body?: MsgBody): Status {
  const m = room.msgs[n]?.[id];
  if (!m) return 'none';
  if (body && !sameBody(m, body)) return 'changed';
  return msgStatus(room.acks, n, id) as Status;
}

/** 自动发的消息：同一条正在发的时候不重复发（开发模式下效果会跑两遍） */
const inflight = new Set<string>();
async function sendOnce(room: HostRoom, n: number, id: string, body: MsgBody) {
  const k = `${room.code}/${n}/${id}`;
  if (inflight.has(k)) return;
  inflight.add(k);
  try {
    await room.send(n, id, body);
  } finally {
    inflight.delete(k);
  }
}

const stepId = (s: GameState, n: number, tag: string) => nightMsgId(s.night, s.ns!.slot, n, tag);
const names = (ns: number[]) => [...new Set(ns)].map(seatName).join('、');

/* ---------------- 让他在手机上选人 ---------------- */

export interface AskOpts extends Pick<PickAsk, 'count' | 'disabled' | 'why' | 'ordered' | 'opts' | 'optCount' | 'optMin' | 'text' | 'skip'> {
  title: string;
  lines: string[];
  /** 卡片上附带的一段说明（例如他现在拥有什么能力） */
  ability?: string;
  /** 卡片上附带的魔典（寡妇先看魔典再选人） */
  rows?: string[];
  /** 这一步不问他（例如送葬者不用选人） */
  off?: boolean;
  /** 同一步问他第二件事时区分 */
  tag?: string;
}

/** 他的回答念给说书人听：选了谁、选了什么、还是不用 */
const answerText = (o: AskOpts, a: PickAnswer) =>
  a.skip
    ? `点了"${o.skip ?? '不用'}"`
    : `选了 ${[...(a.seats ?? []).map(seatName), ...(a.opts ?? []).map((id) => o.opts?.find((x) => x.id === id)?.label ?? id), ...(a.text ? [`"${a.text}"`] : [])].join('、')}`;

/**
 * 一进这一步就把"选几个人"（或选角色、是否）发到 n 号手机上；他选好了调用 onPick（填到说书人这一步，说书人可以改）。
 * wait：还在等他选（下一步按钮要等）。view：放在选人格子上面的状态条。
 */
export function usePhoneAsk(s: GameState, n: number, o: AskOpts, onPick: (seats: number[], ans: PickAnswer) => void) {
  const room = useRoom();
  const ctx = useContext(StepCtx);
  // 关房以前他已经在手机上选好、也看过这一步的结果：他选的人已经填在下面了，不用再当面问一遍
  // （只看他看过没有，不看内容：说书人在下面改来改去时这一行不会一会儿有一会儿没有，选人格子不会上下跳）
  const before = !o.off && !phonesOn(room) && loadSeen(seenKey(ctx))[n] !== undefined;
  const { off, add: addOff } = useStepOff();
  const on = !o.off && phoneOf(room, n, off);
  const id = stepId(s, n, o.tag ?? 'pick');
  const st = on ? statusOf(room, n, id) : 'none';
  const pick = on ? answerOf(room.acks, n, id) : undefined;
  const body = (): MsgBody => ({
    card: { title: o.title, big: [], lines: o.lines, ability: o.ability, rows: o.rows },
    ask: {
      count: o.count,
      seats: s.seats.filter((x) => !x.left).map((x) => x.n),
      // 今晚刚死的人天亮才公布：选人的格子上不能先标出来
      dead: s.seats.filter((x) => !x.alive && !s.ns!.deaths.includes(x.n)).map((x) => x.n),
      // 同理：不能因为今晚刚死的人选不了，就让他猜到谁死了
      disabled: o.disabled?.filter((n) => !s.ns!.deaths.includes(n)),
      why: o.why,
      ordered: o.ordered,
      opts: o.opts,
      optCount: o.optCount,
      optMin: o.optMin,
      text: o.text,
      skip: o.skip,
    },
  });
  const latest = useRef({ room, body, onPick });
  latest.current = { room, body, onPick };

  useEffect(() => {
    if (on && room.ready && st === 'none') sendOnce(latest.current.room, n, id, latest.current.body());
  }, [on, room.ready, st, n, id]);

  const pk = pick ? JSON.stringify(pick) : '';
  const lastPk = useRef('');
  const markEdit = ctx?.markEdit;
  const editedRef = useRef(!!ctx?.edited);
  editedRef.current = !!ctx?.edited;
  useEffect(() => {
    if (!pk) return;
    const changed = !!lastPk.current && lastPk.current !== pk;
    lastPk.current = pk;
    // 说书人改过的，只有他在手机上重新选了才盖掉（刷新/撤销回来不盖）
    if (editedRef.current && !changed) return;
    const a: PickAnswer = JSON.parse(pk);
    latest.current.onPick(a.seats ?? [], a);
    // 他在手机上重新选了：以他新选的为准，不再说"你改过了"
    if (changed) markEdit?.(false);
  }, [pk, markEdit]);

  const who = seatName(n);
  const edited = !!ctx?.edited && o.count > 0;
  const text = pick
    ? edited
      ? `${who} 在手机上${answerText(o, pick)}；你在下面改过了，以下面的为准`
      : `${who} 在手机上${answerText(o, pick)}（已填到下面，可以改）`
    : st === 'got'
        ? `已发到 ${who} 手机上，等他选…`
        : st === 'sent'
          ? `已发出，还没到 ${who} 手机上（他可能锁屏了）`
          : `正在发到 ${who} 手机上…`;
  const view = on && (
    <div className={`card stack${pick ? '' : ' card-warn'}`} style={{ gap: 6 }}>
      <p>{text}</p>
      {!pick && (
        <div className="row" style={{ gap: 8 }}>
          {(st === 'sent' || st === 'got') && (
            <ResendButton className="btn btn-ghost btn-sm" onResend={() => room.send(n, id, body())} />
          )}
          <ConfirmButton
            className="btn btn-ghost btn-sm"
            label="不等了，这一步当面处理"
            confirmLabel="再点一次：从他手机上收回"
            onConfirm={() => {
              room.unsend(n, id);
              room.send(n, ...inPersonNote(s, n));
              addOff([n]);
            }}
          />
        </div>
      )}
    </div>
  );
  // 等他在手机上选人时，说书人这边的选人格子先锁住（免得两边一起选混在一起）
  const waiting = on && !pick && o.count > 0;
  const setAsking = ctx?.setAsking;
  const askId = useId();
  useLayoutEffect(() => {
    if (!setAsking) return;
    setAsking(askId, waiting);
    return () => setAsking(askId, false);
  }, [setAsking, askId, waiting]);
  // 同一个位置只换文字：选人格子不会上下跳
  if (before)
    return {
      on: true,
      view: <p className="dim">{edited ? `${who} 关房间之前在手机上选过人；你在下面改过了，以下面的为准，不用再让他指。` : `${who} 关房间之前已经在手机上选好了（填在下面），不用再让他指。`}</p>,
      ans: undefined,
      wait: null,
    };
  return { on, view, ans: pick, wait: on && !pick ? `等 ${who} 在手机上选` : null };
}

/* ---------------- 发信息给他 ---------------- */

export interface PhoneItem {
  n: number;
  /** 同一步给同一个人发几条时区分（按字母顺序给他看） */
  tag: string;
  body: MsgBody;
  /** 顺便把他手机上"看我的角色"换成这张 */
  role?: CardContent;
}

export function usePhoneSend(s: GameState, items: PhoneItem[]) {
  const room = useRoom();
  const ctx = useContext(StepCtx);
  const sk = seenKey(ctx);
  const seen = loadSeen(sk);
  const closed = !phonesOn(room);
  // 房间关了：只有看过、而且内容没改的，算已经给过他了
  const seenNow = (x: PhoneItem) => closed && seen[x.n] !== undefined && sameBody(JSON.parse(seen[x.n]), x.body);
  const { off, add: addOff } = useStepOff();
  const on = items.length > 0 && items.every((x) => phoneOf(room, x.n, off) || seenNow(x));
  const xs = on ? items.map((x) => ({ ...x, id: stepId(s, x.n, x.tag) })) : [];
  const sts = xs.map((x) => (seenNow(x) ? 'read' : statusOf(room, x.n, x.id, x.body)));
  // 他点了看完了：记下来（关房以后用）
  const readKey = closed ? '' : JSON.stringify(Object.fromEntries(xs.filter((_, i) => sts[i] === 'read').map((x) => [x.n, JSON.stringify(x.body)])));
  useEffect(() => {
    if (!sk || !readKey || readKey === '{}') return;
    try {
      localStorage.setItem(sk, JSON.stringify({ ...loadSeen(sk), ...JSON.parse(readKey) }));
    } catch {
      /* 存不了：关房以后照当面处理 */
    }
  }, [sk, readKey]);
  const unsent = xs.filter((_, i) => sts[i] === 'none' || sts[i] === 'changed');
  const unread = xs.filter((_, i) => sts[i] !== 'read');
  const [busy, setBusy] = useState(false);
  // "你要做"的说法和底部按钮用同一份状态：在画面出来之前就交给这一步（不会有一下子对不上）
  const setPhone = useContext(StepCtx)?.setPhone;
  const hookId = useId();
  // 还没选好要给什么（手动指定没填完）：没有可发的
  // 关了房间、改成当面给：他手机上看过的那条和现在要给的不一样（要当面告诉他以这个为准）
  const stale = closed ? items.filter((x) => seen[x.n] !== undefined && !seenNow(x)).map((x) => x.n) : [];
  const ns = (f: (x: (typeof xs)[number], i: number) => boolean) => xs.filter(f).map((x) => x.n).join();
  const pubKey = on
    ? [ns((_, i) => sts[i] !== 'none' && sts[i] !== 'changed'), ns((_, i) => sts[i] === 'changed'), ns((x) => seenNow(x)), ns((_, i) => sts[i] === 'read'), ''].join('|')
    : items.length === 0
      ? 'unready'
      : stale.length
        ? `||||${stale.join()}`
        : '';
  useLayoutEffect(() => {
    if (!setPhone) return;
    if (pubKey === 'unready') setPhone(hookId, { sent: [], changed: [], seen: [], read: [], stale: [], unready: true });
    else {
      const [sent, changed, seen, read, stale] = pubKey.split('|').map((x) => (x ? x.split(',').map(Number) : []));
      setPhone(hookId, pubKey ? { sent, changed, seen, read, stale } : null);
    }
    return () => setPhone(hookId, null);
  }, [pubKey, setPhone, hookId]);
  return {
    on,
    changed: sts.includes('changed'),
    unsent: unsent.map((x) => x.n),
    unread: unread.map((x) => x.n),
    /** 还没送达的（手机锁屏或断网） */
    away: xs.filter((_, i) => sts[i] === 'sent').map((x) => x.n),
    busy,
    sendAll: async () => {
      setBusy(true);
      // 一条一条发：同一个人收到的顺序就是发出的顺序（改过的要不要标"以这条为准"由 room.send 统一判断）
      for (const x of unsent) {
        await room.send(x.n, x.id, x.body);
        if (x.role) await room.setRole(x.n, x.role);
      }
      setBusy(false);
    },
    resend: async () => {
      for (const x of unread) await room.send(x.n, x.id, x.body);
    },
    /** 他手机不行：收回没看的，这一步改成当面给他看 */
    inPerson: () => {
      for (const x of unread) {
        room.unsend(x.n, x.id);
        room.send(x.n, ...inPersonNote(s, x.n));
      }
      addOff(unread.map((x) => x.n));
    },
  };
}

export type PhoneSend = ReturnType<typeof usePhoneSend>;

/** 重发：发完显示"已重发"，看得出点到了 */
function ResendButton({ className, onResend }: { className: string; onResend: () => Promise<unknown> }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  useEffect(() => {
    if (state !== 'done') return;
    const t = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button
      className={className}
      disabled={state === 'busy'}
      onClick={() => {
        setState('busy');
        onResend().finally(() => setState('done'));
      }}
    >
      {state === 'busy' ? '正在重发…' : state === 'done' ? '已重发' : '重发'}
    </button>
  );
}

/** 这一步发到手机上的状态（由 usePhoneSend 交上来）：哪些人已经发了、哪些发了以后又改了 */
type PhonePub = {
  sent: number[];
  changed: number[];
  /** 房间关了、但他已经在手机上看过 */
  seen: number[];
  /** 他点了"看完了" */
  read: number[];
  /** 房间关了、改成当面给，但和他手机上看过的那条不一样 */
  stale: number[];
  unready?: boolean;
};
/** 现在是第几夜第几步，以及这一步的发送状态（"你要做"和底部按钮看的是同一份） */
export const StepCtx = createContext<{ night: number; step: number; key: string; /** 这一步本身（不含 StepScope） */ base: string; setAsking: (id: string, on: boolean) => void; edited: boolean; markEdit: (on: boolean) => void; phone: PhonePub | null; setPhone: (id: string, p: PhonePub | null) => void } | null>(null);

/*
 * 这一步里说书人选了什么（选哪种给法、手动填的数字、点了谁）记在本机：
 * 刷新页面、撤销后回到这一步，看到的还是他自己选的那条，不会退回推荐——
 * 不然手机上已经发出去的那条和页面上的对不上，网页会以为他"改了给法"，让他把没打算给的信息发出去。
 */
const STEP_KEY = 'botc-step:';
const STEP_GAME = 'botc-step-game';
/** 换了一局：上一局记的全部清掉 */
function keepGame(game: string) {
  try {
    if (localStorage.getItem(STEP_GAME) === game) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith(STEP_KEY)) localStorage.removeItem(k);
    localStorage.setItem(STEP_GAME, game);
  } catch {
    /* 存不了就只是刷新后回到推荐 */
  }
}
/** 和 useState 一样，但值记在本机（按这一局、这一夜、这一步、这个名字）。name 要在这一步里唯一 */
export function useStepState<T>(name: string, initial: T): [T, (v: T | ((x: T) => T)) => void] {
  const st = useContext(StepCtx);
  const k = st ? `${STEP_KEY}${st.key}:${name}` : null;
  const [v, setV] = useState<T>(() => {
    if (!k) return initial;
    try {
      const raw = localStorage.getItem(k);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (x: T | ((y: T) => T)) =>
      setV((prev) => {
        const next = typeof x === 'function' ? (x as (y: T) => T)(prev) : x;
        if (k)
          try {
            localStorage.setItem(k, JSON.stringify(next));
          } catch {
            /* 同上 */
          }
        return next;
      }),
    [k],
  );
  return [v, set];
}

/** 这一步里换了对象（例如换了两个人、换了角色）的那一块：里面记的选择另存一份 */
export function StepScope({ scope, children }: { scope: string; children: ReactNode }) {
  const st = useContext(StepCtx);
  if (!st) return <>{children}</>;
  return <StepCtx.Provider value={{ ...st, key: `${st.key}/${scope}` }}>{children}</StepCtx.Provider>;
}

export function StepProvider({ night, step, who, game, children }: { night: number; step: number; who: number; game: string; children: ReactNode }) {
  keepGame(game);
  const [pubs, setPubs] = useState<Record<string, PhonePub>>({});
  const setPhone = useCallback((id: string, p: PhonePub | null) => {
    setPubs((xs) => {
      if (!p) {
        if (!(id in xs)) return xs;
        const { [id]: _, ...rest } = xs; // eslint-disable-line @typescript-eslint/no-unused-vars
        return rest;
      }
      return { ...xs, [id]: p };
    });
  }, []);
  const all = Object.values(pubs);
  const cat = (k: 'sent' | 'changed' | 'seen' | 'read' | 'stale') => all.flatMap((x) => x[k]);
  const phone = all.length ? { sent: cat('sent'), changed: cat('changed'), seen: cat('seen'), read: cat('read'), stale: cat('stale'), unready: all.every((x) => x.unready) } : null;
  const key = `${night}-${step}-${who}`;
  const [asks, setAsks] = useState<string[]>([]);
  const [start] = useState(() => Date.now());
  // 说书人亲手改过选的人（记在本机，刷新/撤销回来还在）：手机那一行改说"你改过了"
  const editKey = `${STEP_KEY}${key}:edited`;
  const [edited, setEdited] = useState(() => {
    try {
      return localStorage.getItem(editKey) === '1';
    } catch {
      return false;
    }
  });
  const markEdit = useCallback(
    (on: boolean) => {
      setEdited(on);
      try {
        if (on) localStorage.setItem(editKey, '1');
        else localStorage.removeItem(editKey);
      } catch {
        /* 存不了只是刷新后不记得 */
      }
    },
    [editKey],
  );
  const onEdit = useCallback(() => markEdit(true), [markEdit]);
  const setAsking = useCallback((id: string, on: boolean) => setAsks((xs) => (on ? (xs.includes(id) ? xs : [...xs, id]) : xs.includes(id) ? xs.filter((x) => x !== id) : xs)), []);
  return (
    <StepCtx.Provider value={{ night, step, key, base: key, setAsking, phone, setPhone, edited, markEdit }}>
      <PageStartCtx.Provider value={start}>
        <PickEditCtx.Provider value={onEdit}>
          <DoLeadCtx.Provider value={phone?.stale.length ? { who: names(phone.stale) } : null}>
            <PickLockCtx.Provider value={asks.length ? '他正在手机上选，选好会自动填到这里。要改成当面处理，用上面那个按钮。' : null}>{children}</PickLockCtx.Provider>
          </DoLeadCtx.Provider>
        </PickEditCtx.Provider>
      </PageStartCtx.Provider>
    </StepCtx.Provider>
  );
}

/**
 * "你要做"里的发送说明。只照着底部按钮那份状态说：
 * 内容变了（改了给法，或者撤销回去改了前面的事）→ "X 手机上那条和现在要给的不一样了，点「改了：重新发给 X」"；都发了 → "已经发给 X"；其余（还没发、还没选好、没用手机）→ "点「发给 X」"，绝不说没发生的"已经发了"。
 */
export function SendLine({ ns, what }: { ns: number[]; what: ReactNode }) {
  const p = useContext(StepCtx)?.phone;
  const changed = !!p && ns.some((n) => p.changed.includes(n));
  const sent = !!p && ns.length > 0 && ns.every((n) => p.sent.includes(n));
  const seen = !!p && ns.length > 0 && ns.every((n) => p.seen.includes(n));
  const read = !!p && ns.length > 0 && ns.every((n) => p.read.includes(n));
  return (
    <>
      {changed
        ? `${names(ns)} 手机上那条和现在要给的不一样了，点「改了：重新发给 ${names(ns)}」：`
        : seen
          ? `${names(ns)} 关房间之前已经在手机上看过了，不用再叫醒他，直接点「完成，下一步」。`
          : read
            ? `${names(ns)} 已经在手机上看完了，直接点「完成，下一步」。`
          : sent
          ? `已经发给 ${names(ns)}：`
          : p?.unready
            ? `先在上面选好给 ${names(ns)} 什么，底部按钮会变成「发给 ${names(ns)}」。`
            : `点「发给 ${names(ns)}」：`}
      {/* 还没选好时不预告他手机上会显示什么 */}
      {!p?.unready && !seen && !read && what}
    </>
  );
}

/** 关了房间、改成当面给的信息和他手机上看过的不一样：提醒说书人当面说清以哪条为准 */
/** 发给 n 号的一张卡（附带"小声说"的话） */
export const infoTo = (n: number, card: CardContent, lines?: string[], tag = 'info', role?: CardContent): PhoneItem => ({
  n,
  tag,
  body: { card: lines?.length ? { ...card, lines } : card },
  role,
});

/**
 * 步骤底部的主按钮：手机模式走 PhoneBar（等他选 → 发给他 → 等他看完 → 完成）；
 * 当面模式照旧，children 放"给他看"之类的按钮。
 */
export function StepBar({ phone, send, wait, ready = true, label = '完成，下一步', onDone, children }: {
  phone: boolean;
  send?: PhoneSend;
  wait?: string | null;
  ready?: boolean;
  label?: string;
  onDone: () => void;
  children?: ReactNode;
}) {
  if (phone) return <PhoneBar send={send} wait={wait} ready={ready} doneLabel={label} onDone={onDone} />;
  return (
    <BottomBar wide>
      {children}
      <button className="btn btn-primary grow" disabled={!ready || !!wait} onClick={onDone}>
        {wait ?? label}
      </button>
    </BottomBar>
  );
}

/**
 * 手机步骤的底部按钮：先等他选 → 发给他 → 等他看完 → 完成，下一步。
 * ready=false 时（还没定下来给什么）按钮显示 doneLabel 但点不了。
 */
export function PhoneBar({ send, wait, ready = true, doneLabel = '完成，下一步', onDone }: { send?: PhoneSend; wait?: string | null; ready?: boolean; doneLabel?: string; onDone: () => void }) {
  const btn = (label: string, onClick?: () => void, disabled = !onClick) => (
    <button className="btn btn-primary btn-block" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
  const extra = send?.on && !send.unsent.length && send.unread.length > 0;
  return (
    <BottomBar wide>
      {/* 主按钮一行，"重发""他手机不行"放下面一行：手机上三个挤一行，字会一个一个往下排 */}
      <div className="stack grow" style={{ gap: 8 }}>
      {wait
        ? btn(wait)
        : !ready
          ? btn(send && !send.on ? '先在上面选好给什么' : doneLabel)
          : send?.on && send.unsent.length
            ? btn(`${send.changed ? '改了：重新发给' : '发给'} ${names(send.unsent)}`, send.sendAll, send.busy)
            : send?.on && send.unread.length
              ? btn(`等 ${names(send.unread)} 看完${send.away.length ? `（${names(send.away)} 还没收到）` : ''}`)
              : btn(doneLabel, onDone)}
      {extra && (
        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <ResendButton className="btn btn-ghost grow" onResend={send.resend} />
          <ConfirmButton className="btn btn-ghost grow" label="他手机不行" confirmLabel="再点一次：改成当面给他看" onConfirm={send.inPerson} />
        </div>
      )}
      </div>
    </BottomBar>
  );
}

/* ---------------- 今晚没有行动 ---------------- */

/** 今晚从第 from 步起，n 号还可能被叫醒吗（爪牙互认、恶魔得知、守鸦人被杀……） */
function mayWakeFrom(s: GameState, n: number, from: number): boolean {
  const order = slotsFor(s);
  for (let j = Math.max(from, 0); j < order.length; j++) if (wakers(s, order[j]).includes(n)) return true;
  return false;
}

function wakers(s: GameState, slot: SlotId): number[] {
  if (slot === 'dusk' || slot === 'dawn') return [];
  if (slot === 'minionInfo' || slot === 'lilmonsta') return shouldRun(s, slot) ? minionSeats(s).filter((x) => x.alive).map((x) => x.n) : [];
  if (slot === 'demonInfo') {
    if (!shouldRun(s, slot)) return [];
    const legion = s.seats.filter((x) => x.role === 'legion').map((x) => x.n);
    return legion.length ? legion : [demonSeat(s)?.n ?? 0];
  }
  // 一次叫醒好几个人的步骤
  if (!shouldRun(s, slot)) return slot === 'ravenkeeper' ? ravens(s) : [];
  const evil = s.seats.filter((x) => x.alive && (teamOf(x.role) === 'minion' || teamOf(x.role) === 'demon')).map((x) => x.n);
  if (slot === 'duchess') return s.duchessVisitors;
  // 哈迪寂亚可能选中任何人（死人也行）：这一步过了才发"今晚你没有行动"
  if (slot === 'alhadikhia') return s.seats.filter((x) => !x.left).map((x) => x.n);
  if (slot === 'damsel' || slot === 'snitch' || slot === 'riot') return minionSeats(s).filter((x) => x.alive).map((x) => x.n);
  if (slot === 'poppygrower' || slot === 'hatter') return evil;
  if (slot === 'eviltwin') return [...pendingActors(s, slot).map((x) => x.n), ...(s.twin ? [s.twin] : [])];
  if (slot === 'boffin' || slot === 'king' || slot === 'marionette') return [...pendingActors(s, slot).map((x) => x.n), demonSeat(s)?.n ?? 0];
  return pendingActors(s, slot).map((x) => x.n);
}

/** 守鸦人今晚被杀才醒：恶魔行动前不知道他会不会醒 */
const ravens = (s: GameState) => s.seats.filter((x) => (x.alive || s.ns!.deaths.includes(x.n)) && wakesAs(s, x, 'ravenkeeper')).map((x) => x.n);

const hasNightMsg = (room: Pick<HostRoom, 'msgs'>, s: GameState, n: number) => Object.keys(room.msgs[n] ?? {}).some((id) => isNightMsg(id, s.night));

/**
 * 今晚之前就死了的人：不用"今晚你没有行动"，天亮也不等他（他手机上夜里什么都不用点）。
 * 他今晚真有事（被哈迪寂亚选中、被亡骨魔杀死的爪牙留着能力……）照样会收到那条消息。
 * 今晚才死的人照常收到，不然天亮前他就知道自己死了。
 */
const deadBefore = (s: GameState, x: Seat) => !x.alive && !(x.death?.when === 'night' && x.death.night === s.night);

/**
 * 今晚有"之前就死了、却还要行动"的人（假死的僵怖、被亡骨魔杀死留着能力的爪牙……）：
 * 所有死人都照常收到"今晚你没有行动"打掩护，不然大家睁着眼，他是唯一在点手机的死人。
 */
function deadCover(s: GameState, r: Pick<HostRoom, 'msgs'>): boolean {
  return s.seats.some(
    (y) => deadBefore(s, y) && (mayWakeFrom(s, y.n, 0) || Object.keys(r.msgs[y.n] ?? {}).some((id) => isNightMsg(id, s.night) && id !== idleMsgId(s.night, y.n))),
  );
}
/** 今晚不用给他发"没有行动"、天亮也不等他 */
const skipDead = (s: GameState, x: Seat, cover: boolean) => deadBefore(s, x) && !cover;

/** 今晚还有谁没点完（天亮前要等他们） */
export function useNightUnread(s: GameState): number[] | null {
  const room = useRoom();
  return phonesOn(room) ? nightUnread(s, room) : null;
}

/** 今晚还有谁没点完（不用 React，AI 说书人和测试也用） */
export function nightUnread(s: GameState, room: Pick<HostRoom, 'seats' | 'msgs' | 'acks'>): number[] {
  const cover = deadCover(s, room);
  return s.seats
    .filter((x) => !x.left && room.seats[x.n])
    .filter((x) => {
      const n = x.n;
      const ids = Object.keys(room.msgs[n] ?? {}).filter((id) => isNightMsg(id, s.night));
      // 还没收到任何东西、也没被当面叫醒过的：马上会收到"今晚你没有行动"（之前就死了的人不发、不等，除非要打掩护）
      if (!ids.length) return !s.ns!.woke.includes(n) && !skipDead(s, x, cover);
      return ids.some((id) => !room.acks[n]?.[id]);
    })
    .map((x) => x.n);
}

/**
 * 还没看完"真信息"的人（不算"今晚你没有行动"）：说书人带局时，只剩没行动的人没点，就可以直接天亮，
 * 他们手机上的"没有行动"进白天后自动收起；有人还没看信息才需要等（或者说书人确认后不等）。
 */
export function infoUnread(s: GameState, room: Pick<HostRoom, 'seats' | 'msgs' | 'acks'>): number[] {
  return nightUnread(s, room).filter((n) =>
    Object.keys(room.msgs[n] ?? {}).some((id) => isNightMsg(id, s.night) && id !== idleMsgId(s.night, n) && !room.acks[n]?.[id]),
  );
}

export function useInfoUnread(s: GameState): number[] | null {
  const room = useRoom();
  return phonesOn(room) ? infoUnread(s, room) : null;
}

/**
 * 夜里一直挂着：
 * - 走到某人随机分到的那一步、并且他今晚已经不可能被叫醒了，就发"今晚你没有行动"；天亮时还没收到任何东西的人全部补发；
 * - 前面步骤里没选完就被跳过的选人请求，从手机上收回。
 */
export function NightPhones({ s }: { s: GameState }) {
  const room = useRoom();
  const live = phonesOn(room) && room.ready;
  const cur = s.ns!.slot;
  const latest = useRef(room);
  latest.current = room;
  const step = `${s.night}-${cur}-${slotActor(s, currentSlot(s))?.n ?? ''}`;
  useEffect(() => {
    if (latest.current.offline.length) latest.current.setOffline([]);
  }, [step]);
  useEffect(() => {
    if (!live) return;
    const r = latest.current;
    for (const [n, id] of stalePicks(s, r)) r.unsend(n, id);
    for (const n of idleDue(s, r)) sendOnce(r, n, idleMsgId(s.night, n), IDLE_BODY(s));
  }, [live, s, cur, room.msgs, room.acks, room.seats]);
  return null;
}

export const IDLE_BODY = (s: GameState): MsgBody => ({ card: { title: `第 ${s.night} 夜：今晚你`, big: ['没有行动'] } });

/** 前面步骤里没选完就被跳过的选人请求：[座位, 消息 id] */
export function stalePicks(s: GameState, r: Pick<HostRoom, 'msgs' | 'acks'>): [number, string][] {
  const out: [number, string][] = [];
  for (const [k, box] of Object.entries(r.msgs))
    for (const id of Object.keys(box)) {
      // 选人请求，以及哈迪寂亚之后三个人的"活还是死"
      const m = /^N(\d+)-(\d+)-\d+-(pick|life\d)$/.exec(id);
      if (m && Number(m[1]) === s.night && Number(m[2]) < s.ns!.slot && !r.acks[k]?.[id]) out.push([Number(k), id]);
    }
  return out;
}

/** 现在该收到"今晚你没有行动"的人 */
export function idleDue(s: GameState, r: Pick<HostRoom, 'code' | 'seats' | 'msgs'>): number[] {
  const order = slotsFor(s);
  const cur = s.ns!.slot;
  const dawn = order[cur] === 'dawn';
  // 今晚走过的和还要走的步骤（不算入夜、天亮），每人随机分到其中一步
  const ran = s.ns!.ran ?? [];
  const steps = order.map((sl, i) => ({ sl, i })).filter(({ sl, i }) => sl !== 'dusk' && sl !== 'dawn' && (i < cur ? ran.includes(i) : shouldRun(s, sl))).map(({ i }) => i);
  const game = s.seats.map((x) => x.startRole).join();
  const cover = deadCover(s, r);
  return s.seats
    .filter((x) => {
      const n = x.n;
      if (x.left || !r.seats[n] || hasNightMsg(r, s, n) || s.ns!.woke.includes(n) || skipDead(s, x, cover)) return false;
      if (dawn) return true;
      const at = steps.length ? steps[Math.floor(hashUnit(`${r.code}|${s.night}|${n}|${game}`) * steps.length)] : cur;
      return cur >= at && !mayWakeFrom(s, n, cur);
    })
    .map((x) => x.n);
}
