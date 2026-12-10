// 中文社区剧本原创角色的夜里、白天怎么走：每个角色一份说明（选几个人、给什么信息、默认有什么效果），
// 夜里用同一个步骤界面（Night.tsx 的 HbStep），说书人可以改网页的建议、勾掉默认效果。
import { ROLES, roleName, type RoleId, type Team } from './roles';
import type { HbId } from './hbRoles';
import { HB_ROLES } from './hbRoles';
import { circleOrder, diedOnDay, inPlay, isEvil, kill, lookEvil, malfunction, scriptOf, seatName, seatOf, teamOf } from './core';
import { pick, shuffle, type Rng } from './rng';
import type { GameState, Seat } from './types';

export const HB_IDS = HB_ROLES.map((r) => r.id) as HbId[];
export const isHb = (r: string): r is HbId => (HB_IDS as string[]).includes(r);

/** 这些角色要记的状态 */
export interface HbState {
  /** 中毒：第 from 夜到第 to 天（第 N 天跟在第 N 夜后面） */
  poison: { seat: number; from: number; to: number; why: string }[];
  /** 暂时获得的能力（变脸师、要糖小孩） */
  tempGain: { seat: number; role: RoleId; from: number; to: number }[];
  /** 游歌者最近一次公开选的人 */
  bard: { day: number; seats: number[] } | null;
  /** 送报童今天要的新闻 */
  news: { day: number; text: string } | null;
  /** 要糖小孩开局得知的镇民和邪恶角色 */
  trick: { tf: RoleId; evil: RoleId } | null;
  /** 浪人今晚选的人 */
  ronin: { seat: number; night: number; actor: number } | null;
  /** 死后触发、已经处理过的（"角色-座位"） */
  done: string[];
}

export const newHb = (): HbState => ({ poison: [], tempGain: [], bard: null, news: null, trick: null, ronin: null, done: [] });

export const hbPoisoned = (s: GameState, n: number) => !!s.hb?.poison.some((p) => p.seat === n && p.from <= s.night && s.night <= p.to);
export const hbGained = (s: GameState, n: number, r: RoleId) => !!s.hb?.tempGain.some((g) => g.seat === n && g.role === r && g.from <= s.night && s.night <= g.to);

/* ---------------- 夜里 ---------------- */

export type HbGive = 'seats' | 'roles' | 'number' | 'yesno' | 'text' | 'dir';

export interface HbEffect {
  seat: number;
  what: 'kill' | 'demonKill' | 'drunk' | 'poison' | 'evil' | 'gain';
  role?: RoleId;
  /** 一直有效（不是到黄昏） */
  long?: boolean;
  /** 默认勾上 */
  on: boolean;
  label: string;
}

export interface HbCtx {
  s: GameState;
  actor: Seat;
  picks: number[];
  /** 他选的选项（角色、左右……） */
  opt: string | null;
  /** 被敲门的人开门了吗 */
  open: boolean | null;
  /** 代号X：每个人被点了几次 */
  counts?: Record<number, number>;
  /** 另外敲的那扇门（血腥玛丽：白天有人提到她） */
  extra?: { seat: number; open: boolean | null } | null;
  /** 他能力失灵（醉酒、中毒） */
  bad: boolean;
}

export interface HbSuggest {
  seats?: number[];
  roles?: RoleId[];
  number?: number;
  yes?: boolean;
  text?: string;
  dir?: 'left' | 'right';
  note?: string;
}

export interface HbNotify {
  seat: number;
  title: string;
  big: string[];
}

export interface HbNight {
  first?: boolean;
  other?: boolean;
  /** 恶魔：按恶魔的规矩叫（驱魔人、麻脸巫婆那些情况不醒） */
  demon?: boolean;
  /** 这一步醒不醒（默认：活着；demon 时不用写） */
  when?: (s: GameState, x: Seat) => boolean;
  /** 他不醒，由说书人自己决定（煞星、酒托） */
  noWake?: boolean;
  /** 效果最多只能勾一个（煞星） */
  oneEffect?: boolean;
  /** 整局一次：可以"今晚不用" */
  once?: boolean;
  /** 这一步可能不用做：两个按钮的字（[做, 不做]） */
  maySkip?: [string, string];
  /** 他选几个人（upTo = 最多这么多） */
  pick?: (s: GameState, x: Seat) => { n: number; upTo?: boolean; self?: boolean; alive?: boolean; dead?: boolean } | null;
  /** 他选一个选项（角色、左右） */
  opts?: (s: GameState, x: Seat) => { id: string; label: string; evil?: boolean }[];
  /** 被选的人要问开不开门 */
  knock?: (s: GameState) => boolean;
  /** 还可以另外敲一个人的门（血腥玛丽：白天有人提到她）：[问题, 是, 否, 选人的标题] */
  extraKnock?: [string, string, string, string];
  /** 说书人给他的信息 */
  give?: (s: GameState) => HbGive[];
  /** 给几个人/几个角色 */
  giveN?: number;
  /** 湖中仙女：说书人先给他看这么多个能力，他挑一个 */
  offer?: number;
  suggest?: (c: HbCtx, rng: Rng) => HbSuggest;
  effects?: (c: HbCtx) => HbEffect[];
  /** 还要叫醒别人告诉他们的 */
  notify?: (c: HbCtx) => HbNotify[];
  /** 这一步说书人要做的事（一句话） */
  todo: (s: GameState, x: Seat) => string;
}

const scriptRoles = (s: GameState, t: Team | Team[]) => scriptOf(s).roles.filter((r) => ([] as Team[]).concat(t).includes(teamOf(r)));
const outOfPlay = (s: GameState, t: Team | Team[]) => scriptRoles(s, t).filter((r) => !inPlay(s, r));
const rolesIn = (s: GameState, t: Team | Team[]) => [...new Set(s.seats.filter((x) => !x.traveller && ([] as Team[]).concat(t).includes(teamOf(x.role))).map((x) => x.role))];

/** 今天白天或今晚死的 */
export const diedJustNow = (s: GameState, x: Seat) =>
  !x.alive && !!x.death && ((x.death.when === 'day' && x.death.night === s.night - 1) || (x.death.when === 'night' && x.death.night === s.night));
const doneKey = (r: RoleId, n: number) => `${r}-${n}`;
const notDone = (s: GameState, r: RoleId, n: number) => !s.hb.done.includes(doneKey(r, n));
const executedDied = (x: Seat) => !x.alive && x.death?.when === 'day' && x.death.cause.includes('处决');

/** 顺时针（dir = 1，面朝桌子是左手边）或逆时针方向上，第一个满足条件的人 */
function nextOnSide(s: GameState, n: number, dir: 1 | -1, ok: (x: Seat) => boolean): Seat | undefined {
  const order = circleOrder(s);
  const i = order.indexOf(n);
  for (let k = 1; k < order.length; k++) {
    const x = seatOf(s, order[(i + dir * k + order.length * 2) % order.length]);
    if (x.n === n) return undefined;
    if (ok(x)) return x;
  }
  return undefined;
}

/** 两边各自最近的、满足条件的人 */
const bothSides = (s: GameState, n: number, ok: (x: Seat) => boolean) => [...new Set([nextOnSide(s, n, 1, ok), nextOnSide(s, n, -1, ok)].filter((x): x is Seat => !!x).map((x) => x.n))];

const distance = (s: GameState, a: number, b: number, dir: 1 | -1) => {
  const order = circleOrder(s);
  const N = order.length;
  return (((order.indexOf(b) - order.indexOf(a)) * dir) % N + N) % N;
};

const DIRS = [
  { id: 'left', label: '左（顺时针方向）' },
  { id: 'right', label: '右（逆时针方向）' },
];
export const dirLabel = (d: 'left' | 'right') => (d === 'left' ? '左边' : '右边');

const killFx = (seat: number, on: boolean, demon = false): HbEffect => ({ seat, what: demon ? 'demonKill' : 'kill', on, label: `${seatName(seat)} 死亡` });
const poisonFx = (seat: number, on: boolean, long = false): HbEffect => ({ seat, what: 'poison', on, long, label: `${seatName(seat)} 中毒${long ? '（一直）' : '到明天黄昏'}` });

/** 说书人要叫醒他的那句 */
const wake = (x: Seat) => `叫醒 ${seatName(x.n)}`;

export const HB_NIGHT: Partial<Record<HbId, HbNight>> = {
  ladyoflake: {
    first: true, other: true, offer: 2,
    suggest: (c, rng) => ({ roles: shuffle(outOfPlay(c.s, 'townsfolk'), rng).slice(0, 2), note: '网页先挑了两个不在场的镇民，可以换成别的善良角色。' }),
    effects: (c) => (c.opt ? [{ seat: c.actor.n, what: 'gain', role: c.opt as RoleId, on: true, label: `${seatName(c.actor.n)} 的能力换成【${roleName(c.opt as RoleId)}】` }] : []),
    todo: (_s, x) => `${wake(x)}，给他看你挑的两个能力，让他选一个。`,
  },
  bard: {
    other: true,
    when: (s, x) => x.alive && s.hb.bard?.day === s.night - 1,
    give: () => ['number'],
    suggest: (c) => ({ number: (c.s.hb.bard?.seats ?? []).filter((n) => teamOf(seatOf(c.s, n).role) === 'townsfolk').length, note: '今天他选的人里有几个镇民。' }),
    todo: (_s, x) => `${wake(x)}，用手指比出有几个人因他醉酒。`,
  },
  yinyang: {
    first: true,
    give: () => ['roles'], giveN: 4,
    suggest: (c, rng) => {
      const s = c.s;
      const gIn = shuffle(rolesIn(s, ['townsfolk', 'outsider']).filter((r) => r !== 'yinyang'), rng);
      const eIn = shuffle(rolesIn(s, ['minion', 'demon']), rng);
      const gOut = shuffle(outOfPlay(s, ['townsfolk', 'outsider']), rng);
      const eOut = shuffle(outOfPlay(s, ['minion', 'demon']), rng);
      // 恰好两个在场：一善一恶各一个在场，再各配一个不在场的
      const roles = [gIn[0], gOut[0], eIn[0], eOut[0]].filter((r): r is RoleId => !!r);
      return { roles, note: '两个善良、两个邪恶，恰好两个在场。' };
    },
    todo: (_s, x) => `${wake(x)}，给他看四个角色（两善两恶，恰好两个在场）。`,
  },
  zhifu: {
    other: true,
    give: () => ['yesno'],
    suggest: (c) => ({ yes: diedOnDay(c.s, c.s.night - 1).some((x) => !x.traveller && teamOf(x.role) !== 'townsfolk'), note: '今天白天死的人里有没有不是镇民（也不是旅行者）的。' }),
    todo: (_s, x) => `${wake(x)}，点头（有）或摇头（没有）。`,
  },
  zhen: {
    other: true, once: true,
    opts: (s) => scriptRoles(s, 'townsfolk').map((r) => ({ id: r, label: roleName(r) })),
    effects: (c) => {
      const t = c.opt ? c.s.seats.find((x) => x.alive && x.role === c.opt) : undefined;
      return t ? [killFx(t.n, !c.bad), poisonFx(t.n, !c.bad)] : [];
    },
    todo: (_s, x) => `${wake(x)}，问他今晚要不要用能力（整局一次）；要用就让他在角色表上指一个镇民角色。`,
  },
  bingbi: {
    other: true,
    when: (s, x) => diedJustNow(s, x) && notDone(s, 'bingbi', x.n),
    give: () => ['seats'], giveN: 1,
    suggest: (c, rng) => {
      const day = c.actor.death?.when === 'day';
      const pool = c.s.seats.filter((x) => x.n !== c.actor.n && !x.traveller && (day ? !isEvil(x) : isEvil(x))).map((x) => x.n);
      const looks = day ? [] : c.s.seats.filter((x) => x.n !== c.actor.n && lookEvil(c.s, x)).map((x) => `${seatName(x.n)}（${lookEvil(c.s, x)!.who}）`);
      const tail = looks.length ? `${looks.join('、')}也可以算作邪恶（规则允许），指他会误导好人。` : '';
      return { seats: pool.length ? [pick(pool, rng)] : [], note: day ? '他白天死的：指一名善良玩家。' : `他夜里死的：指一名邪恶玩家。${tail}` };
    },
    todo: (_s, x) => `${wake(x)}（他已经死了），用手指向一名${x.death?.when === 'day' ? '善良' : '邪恶'}玩家。`,
  },
  tuner: {
    first: true,
    give: () => ['roles'], giveN: 2,
    suggest: (c, rng) => {
      const s = c.s;
      const oIn = rolesIn(s, 'outsider');
      const mIn = rolesIn(s, 'minion');
      const oOut = outOfPlay(s, 'outsider');
      const mOut = outOfPlay(s, 'minion');
      // 恰好一个在场：随机决定在场的是外来者还是爪牙
      const outsiderIn = oIn.length && mOut.length && (!mIn.length || !oOut.length || rng() < 0.5);
      const roles = outsiderIn ? [pick(oIn, rng), pick(mOut, rng)] : mIn.length && oOut.length ? [pick(oOut, rng), pick(mIn, rng)] : [];
      return { roles, note: roles.length ? '一个外来者、一个爪牙，恰好一个在场。' : '凑不出"恰好一个在场"的组合，你自己选两个。' };
    },
    todo: (_s, x) => `${wake(x)}，给他看一个外来者角色和一个爪牙角色（恰好一个在场）。`,
  },
  perfumer: {
    first: true, other: true, once: true,
    pick: () => ({ n: 1, upTo: true }),
    opts: (s) => scriptRoles(s, ['minion', 'demon']).map((r) => ({ id: r, label: roleName(r), evil: true })),
    notify: (c) => {
      if (c.bad) return [];
      const n = c.picks[0] ?? c.s.seats.find((x) => x.role === c.opt)?.n;
      return n ? [{ seat: n, title: '有人想让你知道', big: ['调香师在场'] }] : [];
    },
    todo: (_s, x) => `${wake(x)}，问他今晚要不要用能力（整局一次）；要用就让他指一名玩家，或在角色表上指一个邪恶角色。`,
  },
  ronin: {
    other: true, once: true,
    pick: () => ({ n: 1 }),
    todo: (_s, x) => `${wake(x)}，问他今晚要不要用能力（整局一次）；要用就让他指一名玩家。`,
  },
  newsboy: {
    other: true,
    when: (s, x) => x.alive && s.hb.news?.day === s.night - 1,
    maySkip: ['他白天公开宣读了', '他没有宣读（不叫醒）'],
    give: () => ['yesno'],
    suggest: (c) => ({ note: `今天的新闻："${c.s.hb.news?.text || '（没记）'}"。是真的点"是"。` }),
    todo: (_s, x) => `${wake(x)}，点头（新闻是真的）或摇头（假的）。`,
  },
  chongming: {
    first: true,
    give: () => ['dir', 'roles'], giveN: 1,
    suggest: (c, rng) => {
      const s = c.s;
      const minion = (x: Seat) => teamOf(x.role) === 'minion';
      const l = nextOnSide(s, c.actor.n, 1, minion);
      const r = nextOnSide(s, c.actor.n, -1, minion);
      if (!l && !r) return { note: '场上没有爪牙：你随便给一个方向和爪牙角色。' };
      const dl = l ? distance(s, c.actor.n, l.n, 1) : 99;
      const dr = r ? distance(s, c.actor.n, r.n, -1) : 99;
      const left = dl < dr || (dl === dr && rng() < 0.5);
      const x = left ? l! : r!;
      return { dir: left ? 'left' : 'right', roles: [x.role], note: `最近的爪牙是 ${seatName(x.n)}（${dl === dr ? '两边一样近，你定' : `${left ? '左' : '右'}边近`}）。` };
    },
    todo: (_s, x) => `${wake(x)}，用手指向左边或右边，再给他看那个爪牙的角色。`,
  },
  langzhong: {
    first: true, other: true,
    pick: () => ({ n: 1 }),
    give: () => ['text'],
    suggest: (c) => {
      const t = c.picks[0] ? seatOf(c.s, c.picks[0]) : null;
      return t ? { note: `${seatName(t.n)} 是${roleName(t.role)}：${ROLES[t.role].ability}` } : {};
    },
    todo: (_s, x) => `${wake(x)}，让他指一名玩家，你小声告诉他一个和那人能力有关的词。`,
  },
  huguan: {
    other: true,
    when: (s, x) => !x.alive && x.death?.when === 'night' && x.death.night === s.night && notDone(s, 'huguan', x.n),
    pick: () => ({ n: 2 }),
    notify: (c) => {
      const [a, b] = c.picks;
      if (!a || !b) return [];
      return [
        { seat: a, title: `${seatName(b)} 的角色是`, big: [roleName(seatOf(c.s, b).role)] },
        { seat: b, title: `${seatName(a)} 的角色是`, big: [roleName(seatOf(c.s, a).role)] },
      ];
    },
    todo: (_s, x) => `${wake(x)}（他今晚死了），让他指两名其他玩家；再分别叫醒那两人，给他们看对方的角色。`,
  },
  titan: {
    first: true,
    give: () => ['roles'], giveN: 6,
    suggest: (c) => ({ roles: outOfPlay(c.s, 'minion'), note: '他获得剧本上所有不在场的爪牙的能力。再告诉他恶魔是谁。' }),
    effects: (c) => [{ seat: c.actor.n, what: 'evil', on: true, label: `${seatName(c.actor.n)} 变成邪恶` }],
    todo: (_s, x) => `${wake(x)}，告诉他：你现在是邪恶的，恶魔是谁；再给他看他获得的爪牙能力。`,
  },
  shaxing: {
    other: true, noWake: true, oneEffect: true,
    when: (s, x) => diedJustNow(s, x) && notDone(s, 'shaxing', x.n),
    effects: (c) => bothSides(c.s, c.actor.n, (x) => x.alive).map((n) => killFx(n, false)),
    todo: (_s, x) => `煞星（${seatName(x.n)}）死了，他不醒：你决定要不要让他左右最近的一个活人死亡（最多一个，也可以没人死）。`,
  },
  trickortreat: {
    first: true, other: true,
    pick: (s) => (s.night === 1 ? null : { n: 1, alive: true }),
    knock: (s) => s.night > 1,
    give: (s) => (s.night === 1 ? ['roles'] : []), giveN: 2,
    suggest: (c, rng) => {
      if (c.s.night === 1) return { roles: [pick(outOfPlay(c.s, 'townsfolk'), rng), pick(outOfPlay(c.s, ['minion', 'demon']), rng)].filter(Boolean), note: '一个镇民角色、一个邪恶角色（建议都不在场）。' };
      const t = c.s.hb.trick;
      if (c.open === false) return { note: `对方拒绝开门：恶魔今晚获得【${t ? roleName(t.evil) : '那个邪恶角色'}】的能力（网页不加步骤，你手动处理）。` };
      return {};
    },
    effects: (c) => {
      const s = c.s;
      const t = c.picks[0] ? seatOf(s, c.picks[0]) : null;
      if (s.night === 1 || !t || c.open !== true || c.bad) return [];
      if (teamOf(t.role) === 'townsfolk' && s.hb.trick)
        return [{ seat: c.actor.n, what: 'gain', role: s.hb.trick.tf, on: true, label: `${seatName(c.actor.n)} 获得开局给他看的【${roleName(s.hb.trick.tf)}】的能力，到明天黄昏` }];
      return [poisonFx(c.actor.n, false)];
    },
    todo: (s, x) => (s.night === 1 ? `${wake(x)}，给他看一个镇民角色和一个邪恶角色。` : `${wake(x)}，让他指一名活着的玩家去敲门（被敲的人怎么问在下面）。`),
  },
  jiutuo: {
    other: true, noWake: true,
    when: (s, x) => executedDied(x) && x.death!.night === s.night - 1 && notDone(s, 'jiutuo', x.n),
    effects: (c) => bothSides(c.s, c.actor.n, (x) => x.alive && !isEvil(x)).map((n) => ({ seat: n, what: 'drunk', long: true, on: !c.actor.death?.sick, label: `${seatName(n)} 醉酒（一直）` })),
    todo: (_s, x) => `酒托（${seatName(x.n)}）被处决死了，他不醒：他左右最近的两名善良玩家从现在起醉酒。`,
  },
  codex: {
    first: true, other: true, once: true,
    pick: (s) => ({ n: s.night, upTo: true }),
    effects: (c) => [
      ...c.picks.map((n) => poisonFx(n, !c.bad)),
      ...c.picks.filter((n) => (c.counts?.[n] ?? 0) >= 2).map((n) => ({ ...killFx(n, !c.bad), label: `${seatName(n)} 被点了 ${c.counts![n]} 次：死亡` })),
    ],
    todo: (s, x) => `${wake(x)}，问他今晚要不要用能力（整局一次）。要用就让他点人，一共点 ${s.night} 次（可以重复点同一个人），他每点一次你在下面点一下那个座位。`,
  },
  guodiao: {
    first: true, other: true,
    opts: () => DIRS,
    give: () => ['roles'], giveN: 1,
    suggest: (c) => {
      if (!c.opt) return {};
      const t = nextOnSide(c.s, c.actor.n, c.opt === 'left' ? 1 : -1, (x) => x.alive && !isEvil(x));
      return t ? { roles: [t.role], seats: [t.n], note: `那个方向下一个活着的善良玩家是 ${seatName(t.n)}（${roleName(t.role)}）。` } : { note: '那个方向没有活着的善良玩家。' };
    },
    effects: (c) => {
      if (!c.opt) return [];
      const t = nextOnSide(c.s, c.actor.n, c.opt === 'left' ? 1 : -1, (x) => x.alive && !isEvil(x));
      return t ? [poisonFx(t.n, !c.bad)] : [];
    },
    todo: (_s, x) => `${wake(x)}，让他指左边或右边，再给他看那个方向下一个活着的善良玩家的角色。`,
  },
  headless: {
    other: true,
    pick: () => ({ n: 1 }),
    knock: () => true,
    effects: (c) => {
      const t = c.picks[0];
      if (!t || c.open === null) return [];
      return c.open ? [killFx(t, !c.bad)] : [poisonFx(t, !c.bad)];
    },
    todo: (_s, x) => `${wake(x)}，让他指一名玩家去敲门（被敲的人怎么问在下面）。`,
  },
  hypnotist: {
    other: true,
    pick: () => ({ n: 1 }),
    knock: () => true,
    effects: (c) => {
      const t = c.picks[0] ? seatOf(c.s, c.picks[0]) : null;
      if (!t || t.role !== 'trickortreat' || c.actor.used) return [];
      return [{ seat: t.n, what: 'evil', on: !c.bad, label: `${seatName(t.n)}（要糖小孩）变成邪恶` }, poisonFx(c.actor.n, !c.bad, true)];
    },
    notify: (c) => {
      const t = c.picks[0] ? seatOf(c.s, c.picks[0]) : null;
      if (!t || t.role !== 'trickortreat' || c.actor.used || c.bad) return [];
      return [{ seat: t.n, title: '你的阵营变了', big: ['你现在是邪恶阵营'] }];
    },
    todo: (_s, x) => `${wake(x)}，让他指一名玩家去敲门（被敲的人怎么问在下面）。`,
  },
  qingyilou: {
    other: true,
    when: (_s, x) => executedDied(x),
    pick: () => ({ n: 1 }),
    effects: (c) => (c.picks[0] ? [killFx(c.picks[0], !c.bad)] : []),
    todo: (_s, x) => `${wake(x)}（他已经被处决），让他指一名玩家：那人死亡。`,
  },
  seaborn: {
    other: true, demon: true,
    pick: () => ({ n: 1 }),
    effects: (c) => (c.picks[0] ? [killFx(c.picks[0], !c.bad, true)] : []),
    todo: (_s, x) => `${wake(x)}，让他指一名玩家：那人死亡。`,
  },
  bloodymary: {
    other: true, demon: true,
    pick: () => ({ n: 1 }),
    extraKnock: ['今天白天有人提到血腥玛丽吗？', '有人提到', '没有', '是谁提到的？他还可以去敲那人的门'],
    effects: (c) => [
      ...(c.picks[0] ? [killFx(c.picks[0], !c.bad, true)] : []),
      ...(c.extra?.seat && c.extra.open && c.extra.seat !== c.picks[0] ? [{ ...killFx(c.extra.seat, !c.bad, true), label: `${seatName(c.extra.seat)} 开了门：死亡` }] : []),
    ],
    todo: (_s, x) => `${wake(x)}，让他指一名玩家：那人死亡。`,
  },
  tyrant: {
    other: true, demon: true,
    pick: () => ({ n: 2, upTo: true }),
    effects: (c) => c.picks.map((n) => killFx(n, !c.bad, true)),
    todo: (s, x) => `${wake(x)}，让他指至多两名玩家：他们死亡。今晚不能选 ${tyrantBan(s)} 个人。`,
  },
};

/** 暴君今晚不能选几个人：上一晚死了几个（多于两个算两个） */
export const tyrantBan = (s: GameState) => Math.min(2, s.seats.filter((x) => x.death?.when === 'night' && x.death.night === s.night - 1).length);

/** 这一步要处理的人 */
export function hbCandidates(s: GameState, r: HbId, wakesAs: (x: Seat, r: RoleId) => boolean): Seat[] {
  const spec = HB_NIGHT[r];
  if (!spec) return [];
  if ((s.night === 1 && !spec.first) || (s.night > 1 && !spec.other)) return [];
  if (spec.demon) {
    if (s.ns?.exorcised || s.ns?.noDemonKill) return [];
    return s.seats.filter((x) => x.alive && teamOf(x.role) === 'demon' && x.role === r);
  }
  return s.seats.filter((x) => {
    // 死后触发的只看本人；其他的酒鬼、获得能力的人也醒
    if (spec.when && !spec.when(s, x)) return false;
    if (!spec.when && !(x.alive && wakesAs(x, r))) return false;
    if (spec.when && x.role !== r && !wakesAs(x, r)) return false;
    if (spec.once && x.used) return false;
    return true;
  });
}

/** 夜里这一步的结果 */
export interface HbPayload {
  kind: 'hb';
  /** 他今晚不用能力 */
  skip?: boolean;
  picks: number[];
  opt: string | null;
  open: boolean | null;
  /** 给出去的信息（写进记录） */
  info?: string;
  truth?: boolean;
  /** 要糖小孩第一晚的两个角色 */
  roles?: RoleId[];
  /** 另外敲的门（血腥玛丽） */
  extra?: { seat: number; open: boolean } | null;
  effects: HbEffect[];
}

/* ---------------- 白天 ---------------- */

export interface HbDay {
  label: (s: GameState, x: Seat) => string;
  when?: (s: GameState, x: Seat) => boolean;
  pick?: { n: number; upTo?: boolean; alive?: boolean };
  /** 选角色（变脸师） */
  roles?: (s: GameState) => RoleId[];
  /** 记一句话（送报童的新闻） */
  text?: string;
  /** 只能选这些人（不写 = 按 pick.alive） */
  only?: (s: GameState, x: Seat) => number[];
  /** 选人那一行的标题 */
  pickLabel?: string;
  note: (s: GameState, x: Seat) => string;
  /** 主按钮上写的结果（点了会发生什么）；也作为点完后的提示 */
  result: (s: GameState, x: Seat, a: { seats: number[]; role: RoleId | null; text: string }) => string;
}

const listSeats = (ns: number[]) => ns.map(seatName).join('、');

export const HB_DAY: Partial<Record<HbId, HbDay>> = {
  bard: {
    label: (s, x) => `游歌者（${seatName(x.n)}）公开选人${s.hb.bard?.day === s.night ? '（今天选过了，改）' : ''}`,
    pick: { n: 20, upTo: true, alive: true },
    pickLabel: '他公开选了谁？（可以不选）',
    note: () => '点出他公开选的活着的玩家：其中的镇民从现在起醉酒，直到他下次再选。上一次选的人清醒了。',
    result: (s, x, a) => {
      const tf = a.seats.filter((m) => teamOf(seatOf(s, m).role) === 'townsfolk');
      if (malfunction(s, x.n)) return '记下：他能力无效，没人醉酒';
      return tf.length ? `${listSeats(tf)} 醉酒` : '记下：选的人里没有镇民，没人醉酒';
    },
  },
  riddler: {
    label: (_s, x) => `谜语人（${seatName(x.n)}）来要谜语`,
    text: '你给他的谜语（记进本局记录，可以不写）',
    result: () => '记下谜语',
    note: (s) => `谜底指向一个在场的角色，例如：${shuffle([...new Set(s.seats.filter((x) => !x.traveller).map((x) => x.role))], Math.random).slice(0, 4).map(roleName).join('、')}。`,
  },
  facechanger: {
    label: (_s, x) => `变脸师（${seatName(x.n)}）证明自己是某个善良角色`,
    roles: (s) => scriptRoles(s, ['townsfolk', 'outsider']).filter((r) => r !== 'facechanger'),
    note: () => '你觉得他认真"疯狂"地证明了（而且和之前证明的不同），就点那个角色：今晚到明天黄昏他有这个能力。',
    result: (_s, x, a) => (a.role ? `${seatName(x.n)} 今晚到明天黄昏有【${roleName(a.role)}】的能力` : '先选一个角色'),
  },
  truelover: {
    label: (_s, x) => `真心人（${seatName(x.n)}）发起互换`,
    when: (_s, x) => !x.used,
    note: () => '大家来找你口头互换角色后，他私下问"有没有人说谎"：按每个人真实的角色回答。点下面的按钮后这个能力用掉。',
    result: () => '记下：他的能力用掉了',
  },
  newsboy: {
    label: (s, x) => `送报童（${seatName(x.n)}）来要新闻${s.hb.news?.day === s.night ? '（改）' : ''}`,
    text: '你给他的新闻',
    note: () => '新闻可真可假。他公开宣读了的话，今晚网页会叫醒他告诉他真假。',
    result: () => '记下新闻：他宣读了今晚会叫醒他',
  },
  silversmith: {
    label: (_s, x) => `银匠（${seatName(x.n)}）：最后一个白天`,
    pick: { n: 1, alive: true },
    pickLabel: '他选了谁？',
    result: (s, x, a) => (malfunction(s, x.n) ? `记下：他选了 ${seatName(a.seats[0])}（能力无效，不处决）` : `处决 ${seatName(a.seats[0])}`),
    note: (s, x) => `你觉得这是最后一个白天时，在处决前让他选一名活着的玩家：那人立即被处决，今天就结束了。${malfunction(s, x.n) ? '他现在能力无效：记下他选了谁，但不会处决。' : ''}`,
  },
  bloodymary: {
    label: (_s, x) => `血腥玛丽（${seatName(x.n)}）高喊`,
    when: (s, x) => !x.used && !s.hb.done.includes('bloodymary-shout') && s.seats.filter((y) => y.alive).length > 5,
    pick: { n: 1, upTo: true, alive: true },
    only: (s) => s.seats.filter((y) => y.alive && teamOf(y.role) === 'minion').map((y) => y.n),
    pickLabel: '让谁接任血腥玛丽？（只能选活着的爪牙；不选 = 他没事）',
    note: (s) =>
      `他在提名发言时高喊「血腥玛丽！」（整局一次）。你决定他死不死：要他死，就点一名活着的爪牙接任血腥玛丽。${s.seats.some((y) => y.alive && teamOf(y.role) === 'minion') ? '' : '现在没有活着的爪牙，只能当他没事。'}`,
    result: (_s, x, a) => (a.seats[0] ? `${seatName(x.n)} 死亡，${seatName(a.seats[0])} 变成血腥玛丽` : '他没事，什么都不发生'),
  },
};

/** 白天能力用了：改状态、记一笔 */
export function hbDayUse(s: GameState, r: HbId, n: number, a: { seats: number[]; role: RoleId | null; text: string }, log: (t: string) => void) {
  const x = seatOf(s, n);
  const who = `${roleName(r)}（${seatName(n)}）`;
  switch (r) {
    case 'bard': {
      s.tempDrunk = s.tempDrunk.filter((d) => d.why !== '游歌者');
      s.hb.bard = { day: s.night, seats: a.seats };
      const tf = a.seats.filter((m) => teamOf(seatOf(s, m).role) === 'townsfolk');
      if (!malfunction(s, n)) for (const m of tf) s.tempDrunk.push({ seat: m, from: s.night, to: 9999, why: '游歌者' });
      log(`${who}公开选了 ${a.seats.map(seatName).join('、') || '没有人'}${malfunction(s, n) ? '（他醉酒/中毒，没人醉酒）' : `：其中的镇民 ${tf.map(seatName).join('、') || '（无）'} 醉酒`}`);
      break;
    }
    case 'riddler':
      log(`${who}来要谜语${a.text ? `：${a.text}` : ''}`);
      break;
    case 'facechanger':
      if (!a.role) return;
      s.hb.tempGain.push({ seat: n, role: a.role, from: s.night + 1, to: s.night + 1 });
      log(`${who}证明自己是${roleName(a.role)}：今晚到明天黄昏有这个能力${malfunction(s, n) ? '（他现在醉酒/中毒）' : ''}`);
      break;
    case 'truelover':
      x.used = true;
      log(`${who}发起了互换，问过"有没有人说谎"`);
      break;
    case 'newsboy':
      s.hb.news = { day: s.night, text: a.text };
      log(`${who}今天的新闻：${a.text || '（没记）'}`);
      break;
    case 'silversmith':
      log(`${who}在最后一个白天选了 ${a.seats.map(seatName).join('、') || '（没选）'}`);
      break;
    case 'bloodymary': {
      // 整局一次：接任的人也不能再喊
      x.used = true;
      if (!s.hb.done.includes('bloodymary-shout')) s.hb.done.push('bloodymary-shout');
      const heir = a.seats[0];
      if (heir) {
        kill(s, n, 'day', '高喊「血腥玛丽」后死亡');
        const h = seatOf(s, heir);
        const from = h.role;
        h.role = 'bloodymary';
        s.roleSince[heir] = s.night;
        log(`${who}高喊「血腥玛丽」：他死了，${seatName(heir)}（原${roleName(from)}）变成血腥玛丽`);
      } else log(`${who}高喊「血腥玛丽」：什么都没有发生`);
      break;
    }
  }
}

/** 今晚死后触发的那几个处理过了 */
export const hbMarkDone = (s: GameState, r: RoleId, n: number) => {
  if (!s.hb.done.includes(doneKey(r, n))) s.hb.done.push(doneKey(r, n));
};

/** 浪人：恶魔今晚要杀的正好是他选的人，改为一名邪恶玩家代替；返回替死的人 */
/** 浪人：不改状态，只算替死的人 */
export function roninSub(s: GameState, n: number): number | null {
  const r = s.hb?.ronin;
  if (!r || r.night !== s.night || r.seat !== n) return null;
  const minions = s.seats.filter((x) => x.alive && teamOf(x.role) === 'minion').map((x) => x.n);
  const demons = s.seats.filter((x) => x.alive && teamOf(x.role) === 'demon').map((x) => x.n);
  return minions[0] ?? demons[0] ?? null;
}

export function roninSwap(s: GameState, n: number): number | null {
  const sub = roninSub(s, n);
  const r = s.hb?.ronin;
  if (!r || r.night !== s.night || r.seat !== n) return null;
  s.hb.ronin = null;
  const ro = seatOf(s, r.actor);
  ro.used = false;
  return sub;
}
