// 房间里存什么（Firebase 实时数据库）：
//   rooms/{code}/host            开房设备的身份（只有它能改房间里的东西）
//   rooms/{code}/meta            房间信息：几个座位、标题、阶段（所有人可读）
//   rooms/{code}/seats/{n}       谁坐了 n 号（玩家自己占座、改名、离开）
//   rooms/{code}/priv/{n}/role   n 号自己的角色卡（只有坐 n 号的人能读）
//   rooms/{code}/priv/{n}/msgs   发给 n 号的消息（只有坐 n 号的人能读）
//   rooms/{code}/acks/{n}/{id}   n 号点了"看完了"（只有坐 n 号的人能写，开房设备读）
//   rooms/{code}/acks/{n}/{id}_got  消息到了 n 号手机上（自动写，说书人能看到"已送达"）
//   rooms/{code}/acks/{n}/{id}_pick 夜里让他选人：他选的座位
//   rooms/{code}/acks/{n}/mvp    结束后他投的 MVP（只有开房设备读得到，公开的只有票数）
//   rooms/{code}/end             结束后的复盘：胜负、每个人的身份、时间线、MVP 票数（只有开房设备读）
//   rooms/{code}/priv/{n}/end    同一份复盘发给 n 号（只有坐 n 号的人能读）；发的同时收回角色卡和消息
//   roomAge/{code}               开房时间：开了超过两天的房间谁都可以清掉（说书人忘了关的）
//   rooms/{code}/meta/ai         AI 说书人局：白天进行到哪（倒计时、谁提名、投票、谁举手），所有人可读
//   rooms/{code}/acks/{n}/nom|spoke|hand|nomore|slay  AI 局里玩家在手机上的操作（只有开房设备读）
import type { FabledId, RoleId } from '../engine/roles';
import type { CardContent } from '../ui/common';

export interface RoomMeta {
  count: number;
  /** 这局有哪些座位（旅行者是 101、102…）；没有就是 1..count */
  seatNs?: number[];
  title: string;
  phase: 'lobby' | 'game' | 'end';
  /** 游戏中现在是白天还是夜晚（手机上显示；进白天时收起没点的"今晚你没有行动"） */
  time?: 'night' | 'day';
  /** 这局剧本有哪些角色（手机上看角色表）；missing = AI 局一定不会出现的；fabled = 这局的传奇角色；travellers = 在场旅行者的角色 */
  script?: { name?: string; roles: RoleId[]; missing?: RoleId[]; fabled?: FabledId[]; travellers?: RoleId[] };
  /** 手机上的圆桌：顺时针的座位顺序（旅行者插在他坐的位置）和公开的存活座位；夜里不更新，夜里死的人天亮才变 */
  table?: { order: number[]; alive: number[] };
  createdAt: number;
  /** 游戏结束后的复盘：数据库里不在 meta 下（存在 rooms/{code}/end），开房设备读回来合进这里 */
  end?: EndInfo;
  /** AI 说书人局：公开的进度 */
  ai?: AiPublic;
  /** AI 带到一半换成真人说书人的局：AI 那一段的公开记录留在这里，手机上接着能看 */
  log?: PubLog;
}

/** 公开记录的一条：key = 有人死了、被处决（显示得更明显）；up / down = 这次投票谁举了手、谁没举 */
export type PubLog = { day: number; text: string; key?: boolean; up?: number[]; down?: number[] }[];

/** AI 说书人局：所有人都能看到的进度（开房的平板写，手机读） */
export interface AiPublic {
  /** 私聊、公聊、每人投票的秒数 */
  settings: { priv: number; pub: number; vote: number };
  stage: 'wait' | 'night' | 'private' | 'public' | 'nominate' | 'speech1' | 'speech2' | 'vote' | 'result';
  day: number;
  /** 倒计时到什么时候（服务器时间，毫秒） */
  until?: number;
  /** 刚念的话（手机上也显示，听不清的人看字） */
  say?: string;
  /** 今天天亮时公布的（死讯等）：后面念了别的也一直留在屏幕上 */
  dawn?: string;
  alive: number[];
  /** 死了、还剩一票的人（数据库会去掉空数组，可能没有这一项） */
  ghost?: number[];
  /** 死人已经用掉那一票的 */
  spent?: number[];
  /** 今天提名过的人、被提名过的人 */
  nominators?: number[];
  nominees?: number[];
  /** 现在这次提名（i = 今天第几次） */
  nom?: { i: number; by: number; target: number };
  /** 投票：顺序、轮到第几个、谁举了手 */
  vote?: { order: number[]; at: number; hands?: Record<string, boolean>; need: number };
  /** 今天点了"不再提名"的人 */
  noMore?: number[];
  /** 今天宣称猎手开过枪的人 */
  shots?: number[];
  /** 今天宣称戏法师公开猜过的人 */
  guesses?: number[];
  /** 整局公开发生过的事（死讯、提名和谁举了手、开枪、处决）：手机上点"公开记录"看 */
  log?: PubLog;
  /** 今天每次提名的结果 */
  results?: { by: number; target: number; votes: number; text: string }[];
  /** 剧本上有的、谁都可以公开宣称的角色：手机上才给对应的按钮 */
  claims?: ('slayer' | 'alsaahir')[];
  /** 能力生效的报丧女妖（已经公开宣布过）：每天提名两次，投票算两票 */
  banshee?: number;
}

/**
 * 这次投票的目标：已经有人待处决（或最高票打平）时，要比最高票多一票才能顶替，
 * 只写"需要 N 票"会让人以为够 N 票就能换人。
 */
/** 这次投票要几票才有用（够数上处决台，或者顶替现在待处决的人） */
export const goalVotes = (need: number, results: AiPublic['results'] = []) => {
  const top = Math.max(0, ...results.map((r) => r.votes));
  return top < need ? need : top + 1;
};

export function voteGoal(need: number, results: AiPublic['results'] = []): string {
  const top = Math.max(0, ...results.map((r) => r.votes));
  if (top < need) return `需要 ${need} 票`;
  const tops = results.filter((r) => r.votes === top);
  return tops.length === 1
    ? `要 ${top + 1} 票才能顶替 ${tops[0].target}号（${top} 票打平，就没人被处决）`
    : `要 ${top + 1} 票才能上处决台（现在 ${tops.map((r) => `${r.target}号`).join('、')} 打平，没人待处决）`;
}

/** 现在举手的票数（报丧女妖算两票） */
export const handVotes = (ai: AiPublic) => Object.entries(ai.vote?.hands ?? {}).reduce((a, [k, v]) => a + (v ? (Number(k) === ai.banshee ? 2 : 1) : 0), 0);

/** AI 局里玩家的操作：都写在自己座位下面（acks/{n}/…），只有开房的平板读得到 */
export interface AiActs {
  nom?: { day: number; target: number; at: number };
  spoke?: { day: number; i: number };
  /** sure = 再点一次确认了：平板不用等倒计时，直接轮到下一个人 */
  hand?: { day: number; i: number; up: boolean; sure?: boolean };
  nomore?: number;
  slay?: { day: number; target: number };
  /** 宣称戏法师：公开猜谁是爪牙、谁是恶魔（数据库会去掉空数组） */
  guess?: { day: number; minions?: number[]; demons?: number[] };
}

/** 结束后发到每个人手机上的复盘（都是写好的文字，手机上不用再算） */
export interface EndInfo {
  /** 这一局结束的时间：用来区分是哪一局的投票 */
  at: number;
  winner: 'good' | 'evil';
  reason: string;
  /** 每个座位：角色（变过的写"A → B"）、阵营、死活 */
  seats: { n: number; role: string; evil: boolean; fate: string; note?: string }[];
  moments: { when: string; text: string }[];
  /** 按"开局 / 第N夜 / 第N天"分好组的记录；f = 假信息 */
  log: { title: string; items: { text: string; f?: boolean }[] }[];
  /** MVP 票数：{ 座位: 票数 }；只公开票数，不公开谁投了谁 */
  mvp?: Record<string, number>;
  voters?: number;
  /** 哪一局（剧本 + 开局角色）：撤销结束再结束一次，手机上还算同一局 */
  game?: string;
}

/** 数据库读回来的复盘：座位号做键的票数会被读成数组（[null, 1]），换回 { 座位: 票数 }，空位去掉 */
export function readEnd<T extends EndInfo | null | undefined>(e: T): T {
  if (!e?.mvp) return e;
  const mvp = Object.fromEntries(Object.entries(e.mvp).filter(([, v]) => typeof v === 'number' && v > 0));
  return { ...e, mvp };
}

export interface SeatInfo {
  uid: string;
  name?: string;
  online?: boolean;
}

/** 夜里让玩家在手机上选人（也可以选角色、选是或否） */
export interface PickAsk {
  /** 要选几个人（0 = 不选人） */
  count: number;
  /** 能看到的座位（按座位顺序） */
  seats: number[];
  dead?: number[];
  /** 按规则不能选的（例如僧侣不能选自己） */
  disabled?: number[];
  /** 不能选的原因，显示在灰掉的座位下面（例如"昨晚选过"）；没写的按"你自己/已死"显示 */
  why?: Record<string, string>;
  /** 选人要分先后（例如鹰身女妖：第一个是要疯狂的人） */
  ordered?: boolean;
  /** 还要选的选项（角色、是或否……），选 optCount 个（默认 1） */
  opts?: { id: string; label: string; evil?: boolean }[];
  optCount?: number;
  /** 选项最少选几个（默认和 optCount 一样） */
  optMin?: number;
  /** 要他写一句话（例如巫师的愿望）：输入框里的提示 */
  text?: string;
  /** 可以不选（例如一次性能力今晚不用）：按钮上的字 */
  skip?: string;
}

/** 玩家的回答 */
export interface PickAnswer {
  seats?: number[];
  opts?: string[];
  text?: string;
  /** 点了"不用" */
  skip?: boolean;
}

export interface RoomMsg {
  id: string;
  /** 给他看的卡片；选人时卡片上是角色名和"小声说"的话 */
  card: CardContent;
  ask?: PickAsk;
  sentAt: number;
  /** 说书人改了已经看过的信息又重发：手机上标"以这条为准" */
  fix?: boolean;
}

/** 说书人这边一条消息的内容（id 和发出时间由发送时定） */
export type MsgBody = Pick<RoomMsg, 'card' | 'ask'>;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** 房间号：6 个大写字母（去掉容易看混的 I、O）。玩家扫码进，不用手打；太短的话别人能一个个试出来 */
export function newRoomCode(rng: () => number = Math.random): string {
  return Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rng() * CODE_CHARS.length)]).join('');
}

/** 以前的房间号是 4 个字母，旧链接也认 */
export const isRoomCode = (x: string | null): x is string => !!x && /^([A-Z]{4}|[A-Z]{6})$/.test(x);

/** 房间开了多久算过期（和数据库规则里的 172800000 一致）：过期后谁都可以清掉 */
export const ROOM_TTL = 2 * 24 * 3600_000;

export const roomPath = (code: string, ...rest: (string | number)[]) => ['rooms', code, ...rest].join('/');

/** 发给玩家的链接：当前网页地址 + ?room=房间号 */
export const roomLink = (code: string, loc: { origin: string; pathname: string } = location) => `${loc.origin}${loc.pathname}?room=${code}`;

export const gotKey = (id: string) => `${id}_got`;
export const pickKey = (id: string) => `${id}_pick`;

/** 夜里的消息 id：第几夜、第几步、发给谁、哪一条。同一步重发用同一个 id（覆盖原来那条） */
export const nightMsgId = (night: number, step: number, n: number, tag: string) => `N${night}-${step}-${n}-${tag}`;
/** "今晚你没有行动" */
export const idleMsgId = (night: number, n: number) => `N${night}-idle-${n}`;
export const isNightMsg = (id: string, night: number) => id.startsWith(`N${night}-`);

export type Acks = Record<string, Record<string, number | number[] | PickAnswer>>;

/** 房间里的座位号 */
export const metaSeats = (m: RoomMeta): number[] => m.seatNs ?? Array.from({ length: m.count }, (_, i) => i + 1);

/** 座位怎么叫：旅行者是"旅1"（和说书人那边的 seatName 一致） */
export const seatLabel = (n: number) => (n > 100 ? `旅${n - 100}` : `${n} 号`);
/** 公开记录里的写法：和平板念的话一样，中间不空格 */
export const seatTag = (n: number) => seatLabel(n).replace(' ', '');
/** 今天天亮时公布的那句话里有没有人死（有就显示得更明显） */
export const dawnKey = (ai: AiPublic) => !!ai.log?.some((x) => x.day === ai.day && x.key && x.text === ai.dawn);

/** n 号的身份卡现在什么状态：没发 / 已发出 / 已送达 / 已看 */
export function msgStatus(acks: Acks, n: number, id: string | undefined): 'none' | 'sent' | 'got' | 'read' {
  if (!id) return 'none';
  const a = acks[n] ?? {};
  return a[id] ? 'read' : a[gotKey(id)] ? 'got' : 'sent';
}

/** 他在手机上的回答（还没选是 undefined）。数据库会去掉空数组，缺的当成空的 */
export function answerOf(acks: Acks, n: number, id: string): PickAnswer | undefined {
  const v = acks[n]?.[pickKey(id)];
  if (Array.isArray(v)) return { seats: v.map(Number), opts: [] };
  if (v && typeof v === 'object') return { seats: (v.seats ?? []).map(Number), opts: v.opts ?? [], text: v.text, skip: !!v.skip };
  return undefined;
}

/** 他在手机上选的座位（还没选是 undefined） */
export const pickOf = (acks: Acks, n: number, id: string): number[] | undefined => answerOf(acks, n, id)?.seats;

/** 比较两条消息内容是否一样：数据库会去掉空数组、空字段，键的顺序也可能变 */
export function sameBody(a: MsgBody | undefined, b: MsgBody | undefined): boolean {
  return !!a && !!b && stable({ card: a.card, ask: a.ask }) === stable({ card: b.card, ask: b.ask });
}
const stable = (x: unknown): string => {
  if (Array.isArray(x)) return `[${x.map(stable).join(',')}]`;
  if (x && typeof x === 'object')
    return `{${Object.keys(x)
      .filter((k) => !empty((x as Record<string, unknown>)[k]))
      .sort()
      .map((k) => `${k}:${stable((x as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(x);
};
const empty = (v: unknown) => v === undefined || v === null || (Array.isArray(v) && v.length === 0);

/** 0..1 的随机数，由一串字算出来（同一局同一晚同一人每次算都一样，刷新页面不会变） */
export function hashUnit(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/** 数 MVP 票：每人一票，投自己、投不存在的座位都不算 */
export function tallyMvp(acks: Acks, seatNs: number[]): { mvp: Record<string, number>; voters: number } {
  const mvp: Record<string, number> = {};
  let voters = 0;
  for (const n of seatNs) {
    const v = acks[n]?.mvp;
    if (typeof v !== 'number' || v === n || !seatNs.includes(v)) continue;
    mvp[v] = (mvp[v] ?? 0) + 1;
    voters++;
  }
  return { mvp, voters };
}

/** 按消息发出的先后排：玩家一条一条看 */
export const sortMsgs = (msgs: Record<string, RoomMsg> | null | undefined): RoomMsg[] =>
  Object.values(msgs ?? {}).sort((a, b) => a.sentAt - b.sentAt || a.id.localeCompare(b.id));
