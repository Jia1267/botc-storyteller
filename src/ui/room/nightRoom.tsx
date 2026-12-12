// 夜里接到玩家手机上：
// - 要选人的步骤：一进这一步就把"选几个人"（或选角色、是否、写一句话）发到他手机上，他选的自动填到这一步。
//   他选的就是他的选择：说书人这边不能替他改，点错了就"让他重选"；
// - 要给信息的步骤：说书人确认后点「发给 N 号」，他点了"看完了"才能下一步；
// - 今晚没有行动的人：在夜里随机某一步收到"今晚你没有行动"，这样谁也看不出谁有行动。天亮要等所有人都点完。
//
// 真相只有两份：说书人的决定在游戏状态里（每一步的选择 s.ns.draft、改成当面的座位 s.face）；
// 玩家那边已经发生的事在房间里（发了什么、到没到、看没看、选了谁）。撤销只退说书人这边，收不回玩家看过、选过的。
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { demonSeat, seatName, teamOf, wakesAs } from '../../engine/core';
import { minionSeats, pendingActors, shouldRun, slotsFor } from '../../engine/flow';
import type { GameState, Seat, SlotId } from '../../engine/types';
import { answerOf, hashUnit, idleMsgId, isNightMsg, msgStatus, nightMsgId, sameBody, type MsgBody, type PickAnswer, type PickAsk } from '../../room/protocol';
import type { Game } from '../../store';
import { BottomBar, ConfirmButton, PageStartCtx, PickLockCtx, type CardContent, type PickLock } from '../common';
import { useRoom, type HostRoom } from './hostRoom';

/** 房间开着、在游戏中：夜里走手机 */
export const phonesOn = (room: HostRoom) => !!room.code && room.meta?.phase === 'game';

/** n 号这一步走手机（改成当面以前已经在手机上看完这一步的，也照手机上看过算） */
export function usePhoneOn(n: number | undefined) {
  const room = useRoom();
  const p = useContext(StepCtx)?.phone;
  return n !== undefined && (room.phone(n) || !!p?.read.includes(n) || !!p?.done?.includes(n) || !!p?.admit?.includes(n));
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

const resent = new Set<string>();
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
 * 一进这一步就把"选几个人"（或选角色、是否）发到 n 号手机上；他选好了调用 onPick（填到说书人这一步）。
 * 他的回答就是他的选择：每次进这一步都照他的回答填，说书人这边只读，要换就"让他重选"。
 * wait：还在等他选（下一步按钮要等）。view：放在选人格子上面的状态条。locked：回答以后，填着他回答的那些控件写这句话、点不了。
 */
export function usePhoneAsk(s: GameState, n: number, o: AskOpts, onPick: (seats: number[], ans: PickAnswer) => void) {
  const room = useRoom();
  const ctx = useContext(StepCtx);
  // live：这一步真的走手机。prior：他改成当面以前已经在手机上选过了——照他选的，不再让他指
  const live = !o.off && room.phone(n);
  const id = stepId(s, n, o.tag ?? 'pick');
  // 这一步的结果已经给过他（记在这一步里，不跟着座位走）：之后座位被空出、他坐回来，房间里他的回答没了，也照这一步记下的回答
  const [toldOnce, setToldOnce] = useStepState<boolean>(`told:${id}`, false);
  const [applied, setApplied] = useStepState<string>(`ask:${id}`, '');
  // 说书人点了"让他重选"：他原来的回答作废（等他重新选好才算）
  const [redo, setRedo] = useStepState<boolean>(`redo:${id}`, false);
  const ledger = room.code && !o.off ? answerOf(room.acks, n, id) : undefined;
  // 房间里他的回答没了（座位被空出会清掉）：照这一步记下的回答，坐回来也不再让他重选
  const kept: PickAnswer | undefined = !ledger && applied && (toldOnce || !redo) ? JSON.parse(applied) : undefined;
  const prior = !live && !o.off && !!room.code ? (ledger ?? kept) : undefined;
  // 他刚用手机坐回来、说书人还没确认是本人：先确认，别先去拍他；确认后照手机走（还没选的，确认后在手机上选）
  const waitAdmit = !o.off && !!room.code && room.pending.includes(n);
  const on = live || !!prior || waitAdmit;
  const pick = on ? (ledger ?? kept) : undefined;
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
  // 还没答的请求内容变了（例如撤销回去改了前面的事，能选的人不一样了）：重新发；答过的照他的回答
  // （同一份内容只重发一次：万一房间里存回来的样子和发出去的对不上，也不会一直发）
  const bodyKey = live ? `${room.code}/${n}/${id}:${JSON.stringify(body())}` : '';
  const raw = live ? statusOf(room, n, id, body()) : 'none';
  const st = raw === 'changed' ? (pick || resent.has(bodyKey) ? 'got' : 'none') : raw;
  const latest = useRef({ room, body, onPick });
  latest.current = { room, body, onPick };

  useEffect(() => {
    if (!live || !room.ready || st !== 'none' || kept) return;
    if (raw === 'changed') resent.add(bodyKey);
    sendOnce(latest.current.room, n, id, latest.current.body());
  }, [live, room.ready, st, raw, bodyKey, n, id]);

  // 他的回答：新的回答来了才填一次（记下填过哪一份，刷新、撤销回来不再重填，免得把这一步里跟着它的其它选择清掉）
  const pk = pick ? JSON.stringify(pick) : '';
  // 他的回答没了（说书人点了"让他重选"）：先清空填进去的，等他重新选，免得下面还照旧的回答说"发给他"
  const ready = room.ready;
  useEffect(() => {
    if (!on || !ready || pk === applied) return;
    const a: PickAnswer = pk ? JSON.parse(pk) : {};
    latest.current.onPick(a.seats ?? [], a);
    setApplied(pk);
    if (pk) setRedo(false);
  }, [on, ready, pk, applied, setApplied, setRedo]);

  const who = seatName(n);
  // 这一步的结果已经发给他了：不能再重选（不然一夜能拿两次信息）
  // 记在这一步里：发出去以后又收回（他手机不行）、再改回手机，也不能再重选
  const toldNow = !!ctx?.phone && (ctx.phone.sent.includes(n) || ctx.phone.read.includes(n));
  useEffect(() => {
    if (live && toldNow && !toldOnce) setToldOnce(true);
  }, [live, toldNow, toldOnce, setToldOnce]);
  const told = toldNow || toldOnce;
  const seen = !!ctx?.phone?.read.includes(n);
  // 改成当面以后这一步还要当面给他结果（没有要给的就不用叫醒他）
  const faceGive = !!ctx?.phone?.face?.includes(n);
  // 他选过了、这一步也没有要当面给他的：标题写"轮到"，不叫醒
  const setPhone = ctx?.setPhone;
  const pubId = useId();
  const noWake = !!prior && !faceGive && !waitAdmit;
  useLayoutEffect(() => {
    if (!setPhone) return;
    setPhone(pubId, waitAdmit ? { sent: [], changed: [], read: [], admit: [n] } : noWake ? { sent: [], changed: [], read: [], done: [n] } : null);
    return () => setPhone(pubId, null);
  }, [setPhone, pubId, noWake, waitAdmit, n]);
  const locked = pick
    ? waitAdmit
      ? `${who} 在手机上选的。`
      : prior
      ? `${who} ${room.face.includes(n) ? '改成当面以前' : '座位被空出以前'}在手机上选的。`
      : told
      ? `${who} 在手机上选的，结果${toldNow ? '已经发给他了' : '给过他一次了'}。`
      : `${who} 在手机上选的。要换，点上面的「让他重选」。`
    : waitAdmit
      ? `确认是 ${who} 本人以后，他在手机上选，选好会自动填到这里。`
      : live
      ? `${who} 正在手机上选，选好会自动填到这里。`
      : null;
  const before = room.face.includes(n) ? '改成当面以前' : '座位被空出以前';
  const text = waitAdmit
    ? `${who} 刚用手机坐回来，还没确认是他本人。先在页面最上面确认，确认后这一步会接着走。`
    : prior
    ? faceGive
      ? `${who} ${before}已经在手机上${answerText(o, prior)}（已填到下面）。轻拍 ${who} 的肩膀叫醒他，不用再让他指，直接给他下面的结果。`
      : `${who} ${before}已经在手机上${answerText(o, prior)}${seen ? '，也看完了结果' : ''}。不用再叫醒他，直接点最下面的按钮进下一步。`
    : pick
    ? `${who} 在手机上${answerText(o, pick)}（已填到下面）`
    : st === 'got'
        ? `已发到 ${who} 手机上，等他选…`
        : st === 'sent'
          ? `已发出，还没到 ${who} 手机上（他可能锁屏了）`
          : `正在发到 ${who} 手机上…`;
  const view = on && (
    <div className={`card stack${pick && !(prior && faceGive) && !waitAdmit ? '' : ' card-warn'}`} style={{ gap: 6 }}>
      <p>{text}</p>
      {live && <div className="row" style={{ gap: 8 }}>
        {pick ? (
          told ? (
            <span className="dim">{toldNow ? '结果已经发给他了，这一夜不能再重选。' : '结果给过他一次了，这一夜不能再重选。他手机上已经没有那条结果了（收回过或座位被空出过），用下面的「发给」把同一个结果再发一次。'}</span>
          ) : (
            <ConfirmButton className="btn btn-ghost btn-sm" label="让他重选" confirmLabel="再点一次：重选" onConfirm={() => {
              setRedo(true);
              room.send(n, id, body(), true);
            }} />
          )
        ) : (
          <>
            {(st === 'sent' || st === 'got') && <ResendButton className="btn btn-ghost btn-sm" onResend={() => room.send(n, id, body())} />}
            <ConfirmButton
              className="btn btn-ghost btn-sm"
              label="不等了，改成当面"
              confirmLabel="再点一次：当面"
              onConfirm={() => {
                room.unsend(n, id);
                room.setFace([...room.face, n]);
              }}
            />
          </>
        )}
      </div>}
    </div>
  );
  // 等他在手机上选人时，说书人这边的选人格子先锁住；他选好以后，填着他选的人的格子也锁住（他的选择说书人不能改）
  const waiting = (live || waitAdmit) && !pick;
  // 开始等他在手机上选：说书人这边先前点的（当面时点的、确认本人以前点的）清掉，免得下面先照它给结果
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (waiting && !wasWaiting.current && ready) latest.current.onPick([], {});
    wasWaiting.current = waiting && ready;
  }, [waiting, ready]);
  const seats = pick && o.count > 0 ? (pick.skip ? [] : (pick.seats ?? [])) : null;
  const setLock = ctx?.setLock;
  const lockId = useId();
  const lockKey = JSON.stringify([waiting && o.count > 0, seats, locked]);
  useLayoutEffect(() => {
    if (!setLock) return;
    const [w, ss, t] = JSON.parse(lockKey) as [boolean, number[] | null, string | null];
    setLock(lockId, w || ss ? { wait: w, seats: ss, text: t } : null);
    return () => setLock(lockId, null);
  }, [setLock, lockId, lockKey]);
  return { on, view, ans: pick, locked, wait: waitAdmit ? `先在最上面确认 ${who} 是本人` : waiting ? `等 ${who} 在手机上选` : null };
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
  const all = items.map((x) => ({ ...x, id: stepId(s, x.n, x.tag) }));
  // 改成当面以前他已经在手机上看完了这一条（内容没变）：照手机上看过算，不再叫醒他
  const seenBefore = (x: (typeof all)[number]) => !!room.code && statusOf(room, x.n, x.id, x.body) === 'read';
  const on = items.length > 0 && all.every((x) => room.phone(x.n) || seenBefore(x));
  const xs = on ? all : [];
  const sts = xs.map((x) => statusOf(room, x.n, x.id, x.body));
  const unsent = xs.filter((_, i) => sts[i] === 'none' || sts[i] === 'changed');
  const unread = xs.filter((_, i) => sts[i] !== 'read');
  const [busy, setBusy] = useState(false);
  // "你要做"的说法和底部按钮用同一份状态：在画面出来之前就交给这一步（不会有一下子对不上）
  const setPhone = useContext(StepCtx)?.setPhone;
  const hookId = useId();
  const ns = (f: (i: number) => boolean) => xs.filter((_, i) => f(i)).map((x) => x.n);
  // 还没选好要给什么（手动指定没填完）：没有可发的
  const pub: PhonePub = on
    ? { sent: ns((i) => sts[i] !== 'none' && sts[i] !== 'changed'), changed: ns((i) => sts[i] === 'changed'), read: ns((i) => sts[i] === 'read') }
    : items.length === 0
      ? { sent: [], changed: [], read: [], unready: true }
      : { sent: [], changed: [], read: [], face: items.map((x) => x.n) };
  const pubKey = JSON.stringify(pub);
  useLayoutEffect(() => {
    if (!setPhone) return;
    setPhone(hookId, JSON.parse(pubKey));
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
    /** 他手机不行：收回没看的，他这局剩下的都当面 */
    inPerson: () => {
      for (const x of unread) room.unsend(x.n, x.id);
      room.setFace([...room.face, ...unread.map((x) => x.n)]);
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

/** 这一步发到手机上的状态（由 usePhoneSend 交上来）：哪些人已经发了、哪些发了以后又改了、哪些看完了 */
type PhonePub = {
  sent: number[];
  changed: number[];
  /** 他点了"看完了" */
  read: number[];
  /** 还没选好要给什么 */
  unready?: boolean;
  /** 这一步要当面给他结果的人（改成当面了、手机上也没看过） */
  face?: number[];
  /** 改成当面了，但这一步在手机上已经做完（选过人、没有结果要给）：不用叫醒 */
  done?: number[];
  /** 刚用手机坐回来、等说书人确认是本人的（这一步先照手机算，确认前不能完成） */
  admit?: number[];
};
/** 现在是第几夜第几步，以及这一步的发送状态（"你要做"和底部按钮看的是同一份） */
export const StepCtx = createContext<{
  night: number;
  step: number;
  key: string;
  phone: PhonePub | null;
  setPhone: (id: string, p: PhonePub | null) => void;
  setLock: (id: string, l: AskLock | null) => void;
  draft: Record<string, unknown>;
  setDraft: (k: string, v: unknown, initial: unknown) => void;
} | null>(null);

type AskLock = { wait: boolean; seats: number[] | null; text: string | null };

/**
 * 和 useState 一样，但值记在游戏状态里（按这一夜、这一步、这个名字）：
 * 刷新页面、撤销后回到这一步，看到的还是说书人自己选的那条，不会退回推荐——
 * 不然手机上已经发出去的那条和页面上的对不上，网页会以为他"改了给法"，让他把没打算给的信息发出去。name 要在这一步里唯一
 */
export function useStepState<T>(name: string, initial: T): [T, (v: T | ((x: T) => T)) => void] {
  const st = useContext(StepCtx);
  const k = st ? `${st.key}:${name}` : null;
  const [local, setLocal] = useState<T>(initial);
  const v = k ? (k in st!.draft ? (st!.draft[k] as T) : initial) : local;
  const latest = useRef({ st, initial });
  latest.current = { st, initial };
  const set = useCallback(
    (x: T | ((y: T) => T)) => {
      const { st, initial } = latest.current;
      if (!k || !st) setLocal(x);
      else st.setDraft(k, x, initial);
    },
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

export function StepProvider({ g, who, children }: { g: Game; who: number; children: ReactNode }) {
  const night = g.s.night;
  const step = g.s.ns!.slot;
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
  const cat = (k: 'sent' | 'changed' | 'read') => all.flatMap((x) => x[k]);
  const phone = all.length
    ? { sent: cat('sent'), changed: cat('changed'), read: cat('read'), unready: all.every((x) => x.unready), face: all.flatMap((x) => x.face ?? []), done: all.flatMap((x) => x.done ?? []), admit: all.flatMap((x) => x.admit ?? []) }
    : null;
  const key = `${night}-${step}-${who}`;
  const [locks, setLocks] = useState<Record<string, AskLock>>({});
  const setLock = useCallback((id: string, l: AskLock | null) => {
    setLocks((xs) => {
      if (!l) {
        if (!(id in xs)) return xs;
        const { [id]: _, ...rest } = xs; // eslint-disable-line @typescript-eslint/no-unused-vars
        return rest;
      }
      return { ...xs, [id]: l };
    });
  }, []);
  const [start] = useState(() => Date.now());
  const tweak = g.tweak;
  const setDraft = useCallback(
    (k: string, x: unknown, initial: unknown) =>
      tweak((st) => {
        if (!st.ns) return;
        const d = (st.ns.draft ??= {});
        const prev = k in d ? d[k] : initial;
        d[k] = typeof x === 'function' ? (x as (y: unknown) => unknown)(prev) : x;
      }),
    [tweak],
  );
  const ls = Object.values(locks);
  const lock: PickLock | null = ls.length
    ? {
        wait: ls.some((l) => l.wait) ? '他正在手机上选，选好会自动填到这里。要改成当面处理，用上面那个按钮。' : null,
        answered: ls.filter((l) => l.seats).map((l) => ({ seats: l.seats!, text: l.text ?? '' })),
      }
    : null;
  return (
    <StepCtx.Provider value={{ night, step, key, phone, setPhone, setLock, draft: g.s.ns!.draft ?? {}, setDraft }}>
      <PageStartCtx.Provider value={start}>
        <PickLockCtx.Provider value={lock}>{children}</PickLockCtx.Provider>
      </PageStartCtx.Provider>
    </StepCtx.Provider>
  );
}

/**
 * "你要做"里的发送说明。只照着底部按钮那份状态说：
 * 内容变了（撤销回去改了前面的事、他重选了）→ "X 手机上那条和现在要给的不一样了，点「改了：重新发给 X」"；都看完了 → "已经看完了"；
 * 都发了 → "已经发给 X"；还没选好 → "先选好"；其余 → "点「发给 X」"，绝不说没发生的"已经发了"。
 */
export function SendLine({ ns, what }: { ns: number[]; what: ReactNode }) {
  const p = useContext(StepCtx)?.phone;
  const has = (xs: number[] | undefined) => !!xs && ns.length > 0 && ns.every((n) => xs.includes(n));
  const changed = !!p && ns.some((n) => p.changed.includes(n));
  const read = has(p?.read);
  const sent = has(p?.sent);
  return (
    <>
      {changed
        ? `${names(ns)} 手机上那条和现在要给的不一样了，点「改了：重新发给 ${names(ns)}」：`
        : read
          ? `${names(ns)} 已经在手机上看完了，直接点最下面的按钮进下一步。`
          : sent
            ? `已经发给 ${names(ns)}：`
            : p?.unready
              ? `先在上面选好给 ${names(ns)} 什么，底部按钮会变成「发给 ${names(ns)}」。`
              : `点「发给 ${names(ns)}」：`}
      {/* 还没选好时不预告他手机上会显示什么 */}
      {!p?.unready && !read && what}
    </>
  );
}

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
          <ConfirmButton className="btn btn-ghost grow" label="他手机不行" confirmLabel="再点：整局当面" onConfirm={send.inPerson} />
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
/** 走手机的座位（测试里的假房间没有 phone，就看坐没坐） */
const usesPhone = (r: Pick<HostRoom, 'seats'> & Partial<Pick<HostRoom, 'phone'>>, n: number) => (r.phone ? r.phone(n) : !!r.seats[n]);

export function nightUnread(s: GameState, room: Pick<HostRoom, 'seats' | 'msgs' | 'acks'> & Partial<Pick<HostRoom, 'phone'>>): number[] {
  const cover = deadCover(s, room);
  return s.seats
    .filter((x) => !x.left && usesPhone(room, x.n))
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
export function infoUnread(s: GameState, room: Pick<HostRoom, 'seats' | 'msgs' | 'acks'> & Partial<Pick<HostRoom, 'phone'>>): number[] {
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
export function idleDue(s: GameState, r: Pick<HostRoom, 'code' | 'seats' | 'msgs'> & Partial<Pick<HostRoom, 'phone'>>): number[] {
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
      if (x.left || !usesPhone(r, n) || hasNightMsg(r, s, n) || s.ns!.woke.includes(n) || skipDead(s, x, cover)) return false;
      if (dawn) return true;
      const at = steps.length ? steps[Math.floor(hashUnit(`${r.code}|${s.night}|${n}|${game}`) * steps.length)] : cur;
      return cur >= at && !mayWakeFrom(s, n, cur);
    })
    .map((x) => x.n);
}

