import { ROLES, TEAM_NAME, isEvilTeam, isPuppet, roleName, rolesOfTeam, type RoleId, type Team } from './roles';
import { balance, type Choice } from './balance';
import {
  aliveCount, aliveNeighbors, circleOrder, deathShield, demonSeat, findRole, inPlay, infoRoles, isDemonSeat, isEvil, malfunction, mustLie, notInPlay, scriptRolesOf,
  seatLabel, seatOf, seatName, teamOf, townsfolkNeighbors,
  lookDemon, lookEvil, lookMinion,
} from './core';
import { pick, shuffle, type Rng } from './rng';
import { F4 } from './setup';
import type { GameState, Seat } from './types';

/** 洗衣妇/图书管理员/调查员的信息：一个角色 + 两名玩家；role 为 null 表示"场上没有外来者" */
export interface PairInfo {
  role: RoleId | null;
  seats: [number, number] | null;
}

export type PairKind = 'washerwoman' | 'librarian' | 'investigator';
const KIND_TEAM: Record<PairKind, Team> = { washerwoman: 'townsfolk', librarian: 'outsider', investigator: 'minion' };

export type Verdict = 'true' | 'twist' | 'false';

const sorted = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);

export function pairLabel(p: PairInfo): string {
  if (p.role === null || !p.seats) return '场上没有外来者';
  return `给他看【${roleName(p.role)}】，指向 ${seatName(p.seats[0])} 和 ${seatName(p.seats[1])}`;
}

function others(s: GameState, exclude: number[]): Seat[] {
  return s.seats.filter((x) => !exclude.includes(x.n));
}
const goodOf = (xs: Seat[]) => xs.filter((x) => !isEvil(x));
const evilOf = (xs: Seat[]) => xs.filter((x) => isEvil(x));
const pickOr = <T,>(xs: T[], rng: Rng): T | undefined => (xs.length ? pick(xs, rng) : undefined);

/** 涡流在场：镇民只能拿假信息，只留假选项 */
function vortoxOnly<T>(s: GameState, ability: RoleId, out: Choice<T>[]): Choice<T>[] {
  if (!mustLie(s, ability)) return out;
  return out
    .filter((c) => !c.truth)
    .map((c) => ({ ...c, reason: `涡流在场，镇民只能拿假信息。${c.reason.replace('中毒的标准用法。', '')}` }));
}

/** 判断一条"角色+两人"信息是真、合规的误导、还是假的 */
export function pairVerdict(s: GameState, kind: PairKind, actorN: number, p: PairInfo): Verdict {
  const team = KIND_TEAM[kind];
  if (p.role === null || !p.seats) {
    if (kind !== 'librarian') return 'false';
    return s.seats.some((x) => x.n !== actorN && ROLES[x.role].team === 'outsider') ? 'false' : 'true';
  }
  const [a, b] = p.seats;
  if (a === b || a === actorN || b === actorN) return 'false';
  if (ROLES[p.role].team !== team) return 'false';
  const pair = [seatOf(s, a), seatOf(s, b)];
  if (pair.some((x) => x.role === p.role)) return 'true';
  if (kind !== 'investigator' && pair.some((x) => x.role === 'spy')) return 'twist';
  if (kind === 'investigator' && pair.some((x) => lookMinion(s, x) && (lookEvil(s, x)!.as ?? p.role) === p.role)) return 'twist';
  return 'false';
}

/* ---------------- 洗衣妇 / 图书管理员 / 调查员 ---------------- */

/**
 * 强神（共情者、占卜师、送葬者、贞洁者、猎手……权重 1.5 以上）：
 * 首夜点名一个镇民的信息（洗衣妇、祖母）不点他们，让大家没法从首夜信息知道强神在不在——稍微帮邪恶。
 * 场上全是强神时，点最弱的那一档。
 */
const STRONG = 1.5;
const notStrong = (xs: Seat[]) => {
  const weak = xs.filter((x) => ROLES[x.role].weight < STRONG);
  if (weak.length) return weak;
  // 全是强神：点最弱的那一档（例如调查员、僧侣），不点共情者、占卜师
  const min = Math.min(...xs.map((x) => ROLES[x.role].weight));
  return xs.filter((x) => ROLES[x.role].weight === min);
};

/** 两种给法算出来是同一条信息（同样的角色、同样两个人）：只留第一种，免得同一条挂两个标签 */
const uniqInfo = <T,>(xs: Choice<T>[]) => xs.filter((c, i) => xs.findIndex((d) => d.label === c.label) === i);

export function pairChoices(s: GameState, kind: PairKind, actorN: number, rng: Rng): Choice<PairInfo>[] {
  const team = KIND_TEAM[kind];
  const healthy = !malfunction(s, actorN) && !mustLie(s, kind);
  const rest = others(s, [actorN]);
  const all = rest.filter((x) => ROLES[x.role].team === team);
  // 洗衣妇只点不是强神的镇民
  const targets = kind === 'washerwoman' ? notStrong(all) : all;
  const out: Choice<PairInfo>[] = [];
  const mk = (key: string, info: PairInfo, lean: number, reason: string, v: Verdict, standard = false): Choice<PairInfo> => ({
    key, label: pairLabel(info), value: info, lean, reason, truth: v !== 'false', twist: v === 'twist', standard,
  });
  const decoyFor = (t: Seat, pool: Seat[]) => pickOr(pool.filter((x) => x.n !== t.n), rng);

  // 真实信息（标准给法：干扰项是善良玩家）
  const truthful = (): PairInfo | null => {
    if (!targets.length) return kind === 'librarian' ? { role: null, seats: null } : null;
    const t = pick(targets, rng);
    const d = decoyFor(t, goodOf(rest)) ?? decoyFor(t, rest);
    return d ? { role: t.role, seats: sorted(t.n, d.n) } : null;
  };

  const spy = rest.find((x) => x.role === 'spy');
  const recluse = rest.find((x) => x.role === 'recluse');
  const fakeRole = (t: Team) =>
    pickOr(notInPlay(s, t, [...s.bluffs, ...(s.drunkFake ? [s.drunkFake] : [])]), rng) ??
    pickOr(notInPlay(s, t), rng) ??
    pickOr(scriptRolesOf(s, t), rng) ??
    pick(rolesOfTeam(t), rng);

  if (healthy) {
    const base = truthful();
    if (base) {
      const zero = base.role === null;
      out.push(mk('std', base, 0, zero ? '场上确实没有外来者。' : '真实信息，干扰项选了一名善良玩家。标准做法。', 'true', true));
    }
    if (targets.length && kind !== 'investigator') {
      const t = pick(targets, rng);
      // 调查员在场时，干扰项用恶魔：调查员一定会点到爪牙，用爪牙当干扰项等于把他点两次
      const demonDecoy = s.seats.some((x) => x.role === 'investigator') ? rest.find((x) => isDemonSeat(s, x.n)) : undefined;
      const d = demonDecoy && demonDecoy.n !== t.n ? demonDecoy : decoyFor(t, evilOf(rest));
      if (d) out.push(mk('evilDecoy', { role: t.role, seats: sorted(t.n, d.n) }, -1, `干扰项选了邪恶玩家 ${seatName(d.n)}：他会显得像个${kind === 'washerwoman' ? '镇民' : '外来者'}，替他打掩护。`, 'true'));
    }
    if (kind === 'investigator' && targets.length) {
      const t = pick(targets, rng);
      const demon = rest.find((x) => isDemonSeat(s, x.n));
      const otherMinion = decoyFor(t, rest.filter((x) => ROLES[x.role].team === 'minion'));
      if (otherMinion) out.push(mk('twoMinions', { role: t.role, seats: sorted(t.n, otherMinion.n) }, 1, '干扰项也是爪牙：两个人都是邪恶，帮善良。', 'true'));
      if (demon) out.push(mk('demonDecoy', { role: t.role, seats: sorted(t.n, demon.n) }, 2, '干扰项是恶魔：好人几乎直接锁定邪恶，大帮善良。', 'true'));
      // 干扰项是最强的镇民（不是首夜信息位，免得和别的首夜信息互相印证）：好人会怀疑自己的强神
      const strong = [...goodOf(rest)]
        .filter((x) => ROLES[x.role].team === 'townsfolk' && !F4.includes(x.role) && x.n !== t.n)
        .sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
      if (strong && ROLES[strong.role].weight >= 1.5)
        out.push(mk('strongDecoy', { role: t.role, seats: sorted(t.n, strong.n) }, -1, `干扰项是${roleName(strong.role)}（${seatName(strong.n)}）：好人会怀疑这个关键好人。帮邪恶。`, 'true'));
    }
    if (spy && kind !== 'investigator') {
      const g = pickOr(goodOf(rest), rng);
      if (g) out.push(mk('spy', { role: fakeRole(team), seats: sorted(spy.n, g.n) }, -2, `把间谍（${seatName(spy.n)}）当成${kind === 'washerwoman' ? '镇民' : '外来者'}给出去（规则允许）：间谍拿到一份"清白证明"，大帮邪恶。`, 'twist'));
    }
    if (recluse && kind === 'investigator') {
      const g = pickOr(goodOf(rest).filter((x) => x.n !== recluse.n), rng);
      const minionRole = pickOr(targets.map((x) => x.role), rng) ?? pick(rolesOfTeam('minion'), rng);
      if (g) out.push(mk('recluse', { role: minionRole, seats: sorted(recluse.n, g.n) }, -1, `把陌客（${seatName(recluse.n)}）当成爪牙给出去（规则允许）：好人会去怀疑两个善良玩家，帮邪恶。`, 'twist'));
    }
    // 要糖小孩、被蛊雕选中的人：被当作一个固定的爪牙
    for (const x of kind === 'investigator' ? rest.filter((y) => y.role !== 'recluse' && lookMinion(s, y) && lookEvil(s, y)!.as) : []) {
      const l = lookEvil(s, x)!;
      const g = pickOr(goodOf(rest).filter((y) => y.n !== x.n), rng);
      if (g) out.push(mk(`look${x.n}`, { role: l.as!, seats: sorted(x.n, g.n) }, -1, `把${l.who}（${seatName(x.n)}）当成【${roleName(l.as!)}】给出去（规则允许）：好人会去怀疑两个善良玩家，帮邪恶。`, 'twist'));
    }
    // 场上根本没有这类角色（无神论者局、卡扎力还没定爪牙等）：只能编一个
    if (!out.length) {
      const two = shuffle(rest, rng).slice(0, 2);
      if (two.length === 2)
        out.push(mk('none', { role: fakeRole(team), seats: sorted(two[0].n, two[1].n) }, 0, `场上没有${TEAM_NAME[team]}可以给：只能编一个（无神论者局里你本来就可以这样做）。`, 'false', true));
    }
    return uniqInfo(out);
  }

  // 中毒 / 酒鬼：什么都可以给
  const base = truthful();
  if (base) out.push(mk('true', base, 1, '中毒/酒鬼也可以给真信息，等于这次投毒没起作用。帮善良。', pairVerdict(s, kind, actorN, base)));
  const g2 = goodOf(rest);
  if (g2.length >= 2) {
    const a = pick(g2, rng);
    const b = pick(g2.filter((x) => x.n !== a.n), rng);
    // 调查员也给不在场的爪牙：给场上真实的爪牙种类等于把它泄露出去（提线木偶更不能看到"提线木偶"）
    const fake = kind === 'investigator' ? (pickOr(notInPlay(s, 'minion', ['marionette', 'doll']), rng) ?? fakeRole('minion')) : fakeRole(team);
    const reason =
      kind === 'investigator'
        ? '假信息：给一个不在场的爪牙，两个好人被冤枉成爪牙嫌疑。中毒的标准用法。'
        : `假信息：给一个不在场的角色，指向两个好人。看起来很正常，不容易被识破。`;
    out.push(mk('fake', { role: fake, seats: sorted(a.n, b.n) }, 0, reason, 'false', true));
    const realMinion = pickOr(s.seats.filter((x) => ROLES[x.role].team === 'minion' && !isPuppet(x.role)).map((x) => x.role), rng);
    if (kind === 'investigator' && realMinion && realMinion !== fake)
      out.push(mk('realMinion', { role: realMinion, seats: sorted(a.n, b.n) }, 1, `假信息，但用场上真实的爪牙【${roleName(realMinion)}】：好人能知道是哪种爪牙。帮善良。`, 'false'));
  }
  if (kind === 'librarian' && targets.length) {
    out.push(mk('fakeZero', { role: null, seats: null }, -1, '假信息：说场上没有外来者。好人会算错外来者人数。', 'false'));
  }
  const demon = rest.find((x) => isDemonSeat(s, x.n));
  const bluff = s.bluffs.find((r) => ROLES[r].team === team);
  const g = pickOr(goodOf(rest), rng);
  if (kind !== 'investigator' && demon && bluff && g) {
    out.push(mk('bluff', { role: bluff, seats: sorted(demon.n, g.n) }, -2, `把恶魔（${seatName(demon.n)}）和他的伪装角色【${roleName(bluff)}】一起给出去：恶魔的伪装被"证实"，大帮邪恶。`, 'false'));
  } else if (kind !== 'investigator') {
    const e = pickOr(evilOf(rest), rng);
    if (e && g) out.push(mk('frameEvil', { role: fakeRole(team), seats: sorted(e.n, g.n) }, -2, `让邪恶玩家 ${seatName(e.n)} 看起来像${kind === 'washerwoman' ? '镇民' : '外来者'}，大帮邪恶。`, 'false'));
  }
  return vortoxOnly(s, kind, uniqInfo(out));
}

/* ---------------- 厨师 / 共情者（数字） ---------------- */

interface Variant {
  spyEvil: boolean;
  recluseEvil: boolean;
  desc: string;
}

function variants(s: GameState, relevant: Seat[]): Variant[] {
  const hasSpy = relevant.some((x) => x.role === 'spy');
  const looks = relevant.filter((x) => lookEvil(s, x));
  const hasRec = looks.length > 0;
  const lookWho = [...new Set(looks.map((x) => lookEvil(s, x)!.who))].join('、');
  const out: Variant[] = [];
  for (const spyEvil of hasSpy ? [true, false] : [true])
    for (const recluseEvil of hasRec ? [false, true] : [false]) {
      const d: string[] = [];
      if (!spyEvil) d.push('间谍算作善良');
      if (recluseEvil) d.push(`${lookWho}算作邪恶`);
      out.push({ spyEvil, recluseEvil, desc: d.join('，') });
    }
  return out;
}

const evilUnder = (s: GameState, x: Seat, v: Variant) => (x.role === 'spy' ? v.spyEvil : lookEvil(s, x) ? v.recluseEvil : isEvil(x));

export function chefCount(s: GameState, v: Variant = { spyEvil: true, recluseEvil: false, desc: '' }): number {
  // 按圆桌顺序数（旅行者坐在中间也算）
  const order = circleOrder(s);
  let c = 0;
  for (let i = 0; i < order.length; i++) {
    const a = seatOf(s, order[i]);
    const b = seatOf(s, order[(i + 1) % order.length]);
    if (evilUnder(s, a, v) && evilUnder(s, b, v)) c++;
  }
  return c;
}

export function empathCount(s: GameState, n: number, v: Variant = { spyEvil: true, recluseEvil: false, desc: '' }): number {
  return aliveNeighbors(s, n).filter((m) => evilUnder(s, seatOf(s, m), v)).length;
}

/** 某个数字是否合规（健康时只能给这些） */
export function legalNumbers(s: GameState, kind: 'chef' | 'empath', actorN: number): number[] {
  const relevant = kind === 'chef' ? s.seats : aliveNeighbors(s, actorN).map((m) => seatOf(s, m));
  const set = new Set(variants(s, relevant).map((v) => (kind === 'chef' ? chefCount(s, v) : empathCount(s, actorN, v))));
  return [...set].sort((a, b) => a - b);
}

export function numberChoices(s: GameState, kind: 'chef' | 'empath', actorN: number): Choice<number>[] {
  const relevant = kind === 'chef' ? s.seats : aliveNeighbors(s, actorN).map((m) => seatOf(s, m));
  const vs = variants(s, relevant);
  const count = (v: Variant) => (kind === 'chef' ? chefCount(s, v) : empathCount(s, actorN, v));
  const base = count(vs[0]);
  const lbl = (n: number) => `比 ${n}`;

  if (!malfunction(s, actorN) && !mustLie(s, kind)) {
    const byNum = new Map<number, string[]>();
    for (const v of vs) {
      const c = count(v);
      if (!byNum.has(c)) byNum.set(c, []);
      if (v.desc) byNum.get(c)!.push(v.desc);
    }
    if (byNum.size === 1) return [{ key: `n${base}`, label: lbl(base), value: base, lean: 0, truth: true, standard: true, reason: '真实答案。' }];
    return [...byNum.entries()].map(([n, descs]) =>
      n === base
        ? { key: `n${n}`, label: lbl(n), value: n, lean: 1, truth: true, reason: '按真实阵营算，帮善良。' }
        : { key: `n${n}`, label: lbl(n), value: n, lean: -1, truth: true, twist: true, reason: `${descs[0]}（规则允许），帮邪恶。` },
    );
  }

  const max = kind === 'empath' ? Math.min(2, aliveNeighbors(s, actorN).length) : Math.min(4, Math.max(1, s.seats.filter(isEvil).length));
  const out: Choice<number>[] = [{ key: `n${base}`, label: lbl(base), value: base, lean: 1, truth: true, reason: '中毒/酒鬼也可以给真数字，等于这次没被影响。帮善良。' }];
  for (let n = 0; n <= max; n++) {
    if (n === base) continue;
    const d = Math.abs(n - base);
    if (d === 1 && n > base)
      out.push({ key: `n${n}`, label: lbl(n), value: n, lean: 0, truth: false, standard: true, reason: '多报一个：冤枉一个好人。中毒的标准用法。' });
    else if (d === 1)
      out.push({ key: `n${n}`, label: lbl(n), value: n, lean: -1, truth: false, standard: true, reason: '少报一个：替一个邪恶玩家打掩护，帮邪恶。' });
    else out.push({ key: `n${n}`, label: lbl(n), value: n, lean: -2, truth: false, reason: '和真实差得多，误导很强，大帮邪恶。' });
  }
  return vortoxOnly(s, kind, out);
}

/* ---------------- 占卜师 ---------------- */

export function fortuneTruth(s: GameState, picks: number[]): boolean {
  return picks.some((n) => isDemonSeat(s, n) || n === s.redHerring);
}

export function fortuneChoices(s: GameState, actorN: number, picks: number[]): Choice<boolean>[] {
  const yes = fortuneTruth(s, picks);
  const demonIn = picks.some((n) => isDemonSeat(s, n));
  const rec = picks.find((n) => lookDemon(s, seatOf(s, n)));
  const Y = (lean: number, reason: string, truth: boolean, extra: Partial<Choice<boolean>> = {}): Choice<boolean> => ({ key: 'yes', label: '点头：有恶魔', value: true, lean, reason, truth, ...extra });
  const N = (lean: number, reason: string, truth: boolean, extra: Partial<Choice<boolean>> = {}): Choice<boolean> => ({ key: 'no', label: '摇头：没有恶魔', value: false, lean, reason, truth, ...extra });

  if (!malfunction(s, actorN) && !mustLie(s, 'fortuneteller')) {
    if (yes) return [Y(0, demonIn ? '恶魔就在这两人里。' : `${seatName(s.redHerring)}是干扰项，所以也是"有"。`, true, { standard: true })];
    if (rec) return [N(1, '按真实情况：两人都不是恶魔。帮善良。', true), Y(-1, `把${lookEvil(s, seatOf(s, rec))!.who}（${seatName(rec)}）当成恶魔（规则允许），帮邪恶。`, true, { twist: true })];
    return [N(0, '两人都不是恶魔。', true, { standard: true })];
  }
  if (yes) {
    const t = Y(1, '中毒/酒鬼也可以给真答案。帮善良。', true);
    const f = demonIn
      ? N(-1, '假答案：替恶魔打掩护。中毒的标准用法。', false, { standard: true })
      : N(0, '假答案：干扰项不起作用。', false, { standard: true });
    return vortoxOnly(s, 'fortuneteller', [t, f]);
  }
  return vortoxOnly(s, 'fortuneteller', [N(1, '中毒/酒鬼也可以给真答案。帮善良。', true), Y(0, '假答案：冤枉这两人之一。中毒的标准用法。', false, { standard: true })]);
}

/* ---------------- 送葬者 / 守鸦人（看角色） ---------------- */

export function revealVerdict(s: GameState, subjectN: number, r: RoleId): Verdict {
  const sub = seatOf(s, subjectN);
  if (sub.role === r) return 'true';
  const t = ROLES[r].team;
  if (sub.role === 'spy' && (t === 'townsfolk' || t === 'outsider')) return 'twist';
  const l = lookEvil(s, sub);
  if (l && (t === 'minion' || t === 'demon') && (l.as ?? r) === r) return 'twist';
  return 'false';
}

export function revealChoices(
  s: GameState, actorN: number, subjectN: number, rng: Rng, ability: 'undertaker' | 'ravenkeeper' = 'undertaker',
): Choice<RoleId>[] {
  const sub = seatOf(s, subjectN);
  const r = sub.role;
  const mk = (role: RoleId, lean: number, reason: string, v: Verdict, standard = false): Choice<RoleId> => ({
    key: role, label: `给他看【${roleName(role)}】`, value: role, lean, reason, truth: v !== 'false', twist: v === 'twist', standard,
  });
  // 他之前说过的：谎话要前后说得通（不重复同一个角色，说成爪牙的人数不超过场上爪牙数）
  const said = (s.reveals ?? []).filter((x) => x.by === actorN).map((x) => x.role);
  const goodFake = () =>
    pickOr(notInPlay(s, 'townsfolk', [...s.bluffs, ...(s.drunkFake ? [s.drunkFake] : []), ...said]), rng) ??
    pickOr(scriptRolesOf(s, 'townsfolk').filter((x) => !said.includes(x)), rng) ??
    pick(rolesOfTeam('townsfolk'), rng);
  // 编爪牙用不在场的种类：场上真实的爪牙种类不能白送出去
  const minionFake = () =>
    pickOr(notInPlay(s, 'minion', ['marionette', 'doll', ...said]), rng) ?? pickOr(scriptRolesOf(s, 'minion').filter((x) => !said.includes(x)), rng) ?? pick(rolesOfTeam('minion'), rng);

  if (!malfunction(s, actorN) && !mustLie(s, ability)) {
    if (r === 'spy') return [mk('spy', 1, '按真实身份给，帮善良。', 'true'), mk(goodFake(), -1, '把间谍当成善良角色给出去（规则允许），帮邪恶。', 'twist')];
    if (r === 'recluse') return [mk('recluse', 1, '按真实身份给，帮善良。', 'true'), mk(minionFake(), -1, '把陌客当成爪牙给出去（规则允许），帮邪恶。', 'twist')];
    const look = lookEvil(s, sub);
    if (look?.as) return [mk(r, 1, '按真实身份给，帮善良。', 'true'), mk(look.as, -1, `把${look.who}当成【${roleName(look.as)}】给出去（规则允许），帮邪恶。`, 'twist')];
    return [mk(r, 0, r === 'drunk' ? '他就是酒鬼，直接给看"酒鬼"。' : '真实角色。', 'true', true)];
  }
  const out = [mk(r, 1, '中毒/酒鬼也可以给真角色。帮善良。', 'true')];
  const minions = s.seats.filter((x) => ROLES[x.role].team === 'minion').length;
  const accused = said.filter((x) => ROLES[x].team === 'minion').length;
  // 被贞洁者当众处决的人大家都知道是镇民：不能说成爪牙
  const proven = !!sub.death?.cause.includes('贞洁者');
  if (isEvil(sub)) out.push(mk(goodFake(), -1, '假信息：把邪恶玩家说成善良角色，替他洗白。', 'false', true));
  else if (!proven && accused < minions) out.push(mk(minionFake(), 0, '假信息：把好人说成一个不在场的爪牙。中毒的标准用法。', 'false', true));
  else
    out.push(
      mk(goodFake(), 0, proven ? '假信息：他被贞洁者当众证实是镇民，只能说成另一个镇民。' : '假信息：他已经"认出"过够多爪牙了，再说就对不上人数，改成另一个镇民。', 'false', true),
    );
  return vortoxOnly(s, ability, out);
}

/* ---------------- 小恶魔相关 ---------------- */

/** 红唇女郎此刻能否接任（恶魔死亡前存活 ≥ 5 且她健康） */
export function scarletCanTakeOver(s: GameState): Seat | undefined {
  const sw = findRole(s, 'scarletwoman');
  if (!sw || !sw.alive || malfunction(s, sw.n)) return undefined;
  return aliveCount(s) >= 5 ? sw : undefined;
}

export function mayorBounceChoices(s: GameState, mayorN: number, rng: Rng): Choice<number>[] {
  const monk = s.ns?.monk ?? null;
  const ok = (x: Seat) =>
    x.alive && x.n !== mayorN && !isDemonSeat(s, x.n) && x.n !== monk && !(x.role === 'soldier' && !malfunction(s, x.n));
  const good = s.seats.filter((x) => ok(x) && !isEvil(x));
  const minions = s.seats.filter((x) => ok(x) && ROLES[x.role].team === 'minion');
  const out: Choice<number>[] = [
    { key: 'mayor', label: `就让镇长（${seatName(mayorN)}）死`, value: mayorN, lean: -1, truth: true, reason: '镇长死了，善良少了一条胜利路线，帮邪恶。' },
  ];
  const g = pickOr(good, rng);
  if (g) out.push({ key: 'good', label: `改成 ${seatName(g.n)}（${roleName(g.role)}）替他死`, value: g.n, lean: 1, truth: true, reason: '镇长活下来，好人会更信任他，帮善良。' });
  const m = pickOr(minions, rng);
  if (m) out.push({ key: 'minion', label: `改成 ${seatName(m.n)}（${roleName(m.role)}）替他死`, value: m.n, lean: 2, truth: true, reason: '等于帮好人除掉一个爪牙，大帮善良。' });
  return out;
}

export function starpassChoices(s: GameState, impN: number): Choice<number>[] {
  const sw = scarletCanTakeOver(s);
  if (sw) return [{ key: 'sw', label: `${seatName(sw.n)}（红唇女郎）`, value: sw.n, lean: 0, truth: true, standard: true, reason: '红唇女郎的能力：存活 ≥ 5 人时由她接任，规则规定。' }];
  const minions = s.seats.filter((x) => x.alive && x.n !== impN && ROLES[x.role].team === 'minion');
  if (!minions.length) return [];
  // 对善良有多大好处 = 他被信息指向的次数 + 他变成恶魔后邪恶失去的爪牙能力
  const LOSS: Partial<Record<RoleId, number>> = { poisoner: 2, spy: 1.5, scarletwoman: 1, baron: 0 };
  const why = (x: Seat) => {
    const e = s.exposure[x.n] ?? 0;
    const parts = [e ? `被信息指向过 ${e} 次` : '没被信息指向过'];
    parts.push((LOSS[x.role] ?? 0) > 0 ? `变成恶魔后邪恶会失去${roleName(x.role)}的能力` : `${roleName(x.role)}变成恶魔，邪恶不损失任何能力`);
    return parts.join('；');
  };
  const v = (x: Seat) => (s.exposure[x.n] ?? 0) + (LOSS[x.role] ?? 0);
  const lo = Math.min(...minions.map(v));
  const hi = Math.max(...minions.map(v));
  return minions.map((x) => {
    const base = { key: `m${x.n}`, label: `${seatName(x.n)}（${roleName(x.role)}）`, value: x.n, truth: true };
    if (lo === hi) return { ...base, lean: 0, reason: `${why(x)}。几个爪牙差不多，随便选。` };
    if (v(x) === lo) return { ...base, lean: -1, reason: `${why(x)}。新恶魔更安全，帮邪恶。` };
    if (v(x) === hi) return { ...base, lean: 1, reason: `${why(x)}。好人更容易抓到新恶魔，帮善良。` };
    return { ...base, lean: 0, reason: `${why(x)}。` };
  });
}

/* ---------------- 幽灵茶会 / 窃窃私语 ---------------- */

/** 通用的"比数字"选项：健康给真数字；中毒/酒鬼/涡流给假数字 */
export function countChoices(s: GameState, ability: RoleId, actorN: number, base: number, max: number, sick = false): Choice<number>[] {
  const lbl = (n: number) => `比 ${n}`;
  if (!sick && !malfunction(s, actorN) && !mustLie(s, ability))
    return [{ key: `n${base}`, label: lbl(base), value: base, lean: 0, truth: true, standard: true, reason: '真实答案。' }];
  const out: Choice<number>[] = [{ key: `n${base}`, label: lbl(base), value: base, lean: 1, truth: true, reason: '中毒/醉酒也可以给真数字。帮善良。' }];
  for (let n = 0; n <= max; n++) {
    if (n === base) continue;
    if (n === base + 1) out.push({ key: `n${n}`, label: lbl(n), value: n, lean: 0, truth: false, standard: true, reason: '多报一个：看起来正常的假信息。' });
    else if (n === base - 1) out.push({ key: `n${n}`, label: lbl(n), value: n, lean: -1, truth: false, standard: true, reason: '少报一个：帮邪恶藏一下。' });
    else out.push({ key: `n${n}`, label: lbl(n), value: n, lean: -2, truth: false, reason: '和真实差得多，误导很强，大帮邪恶。' });
  }
  return vortoxOnly(s, ability, out);
}

/** 侍女：她选的两人今晚有几个因为自己的能力醒过 */
export const chambermaidCount = (s: GameState, picks: number[]) => picks.filter((n) => s.ns?.woke.includes(n)).length;

export function chambermaidChoices(s: GameState, actorN: number, picks: number[], sick = false): Choice<number>[] {
  return countChoices(s, 'chambermaid', actorN, chambermaidCount(s, picks), 2, sick);
}

/** 小精灵：第一晚给他看一个在场的镇民 */
export function pixieChoices(s: GameState, actorN: number, rng: Rng): Choice<RoleId>[] {
  const mk = (r: RoleId, lean: number, reason: string, truth: boolean, standard = false): Choice<RoleId> => ({
    key: r, label: `给他看【${roleName(r)}】`, value: r, lean, reason, truth, standard,
  });
  const inPlayTowns = s.seats.filter((x) => x.n !== actorN && ROLES[x.role].team === 'townsfolk').map((x) => x.role);
  const fakes = notInPlay(s, 'townsfolk').filter((r) => r !== 'pixie');
  if (!malfunction(s, actorN) && !mustLie(s, 'pixie')) {
    return inPlayTowns.map((r) => mk(r, 0, `${roleName(r)}在场，真实信息。`, true, true));
  }
  const out = inPlayTowns.slice(0, 1).map((r) => mk(r, 1, '中毒也可以给真信息。帮善良。', true));
  const f = pickOr(fakes, rng);
  if (f) out.push(mk(f, 0, '假信息：这个角色其实不在场，他会去冒充一个不存在的身份。', false, true));
  return vortoxOnly(s, 'pixie', out);
}

/** 气球驾驶员：每晚一名玩家，类型和之前给过的都不同 */
export interface BalloonInfo {
  seat: number;
  team: Team;
}
export const BALLOON_TYPES: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

/** 场上存在、还没给过的类型 */
export function balloonRemaining(s: GameState, actorN: number): Team[] {
  const typeOf = (x: Seat): Team => (isDemonSeat(s, x.n) ? 'demon' : ROLES[x.role].team);
  const present = new Set(s.seats.filter((x) => x.n !== actorN).map(typeOf));
  return BALLOON_TYPES.filter((t) => present.has(t) && !s.balloonShown.includes(t));
}

export function balloonistChoices(s: GameState, actorN: number, rng: Rng): Choice<BalloonInfo>[] {
  const typeOf = (x: Seat): Team => (isDemonSeat(s, x.n) ? 'demon' : ROLES[x.role].team);
  const rest = s.seats.filter((x) => x.n !== actorN);
  const NAME: Record<Team, string> = { townsfolk: '镇民', outsider: '外来者', minion: '爪牙', demon: '恶魔', traveller: '旅行者' };
  const out: Choice<BalloonInfo>[] = [];
  for (const t of balloonRemaining(s, actorN)) {
    const x = pick(rest.filter((y) => typeOf(y) === t), rng);
    out.push({
      key: t, label: `指向 ${seatName(x.n)}（${NAME[t]}）`, value: { seat: x.n, team: t }, truth: true,
      lean: t === 'demon' ? 1 : 0, standard: t !== 'demon',
      reason: t === 'demon' ? '直接把恶魔指给他，帮善良。' : `给他一个${NAME[t]}，标准做法。`,
    });
  }
  // 陌客、要糖小孩、被蛊雕选中的人可以被当作爪牙/恶魔（规则允许）
  if (!malfunction(s, actorN))
    for (const t of ['minion', 'demon'] as Team[]) {
      if (s.balloonShown.includes(t)) continue;
      const x = rest.find((y) => (t === 'minion' ? lookMinion(s, y) : lookDemon(s, y)));
      if (x) out.push({ key: `look-${t}`, label: `指向 ${seatName(x.n)}（当作${NAME[t]}）`, value: { seat: x.n, team: t }, truth: true, twist: true, lean: -1, reason: `把${lookEvil(s, x)!.who}当作${NAME[t]}（规则允许）：他其实是好人，帮邪恶。` });
    }
  if (malfunction(s, actorN)) {
    const shown = s.balloonShown.length ? s.balloonShown : (['townsfolk'] as Team[]);
    const x = pickOr(rest.filter((y) => shown.includes(typeOf(y))), rng);
    if (x) out.push({ key: 'fake', label: `指向 ${seatName(x.n)}（${NAME[typeOf(x)]}，其实是之前给过的类型）`, value: { seat: x.n, team: typeOf(x) }, truth: false, lean: 0, standard: true, reason: '假信息：类型和之前重复了，他会推错。' });
    for (const c of out)
      if (c.truth) {
        c.lean = 1;
        c.standard = false;
      }
  }
  return out;
}

/** 小怪宝：每晚（第一晚除外）由说书人决定谁死 */
export function lilKillChoices(s: GameState, rng: Rng): Choice<number>[] {
  // 受保护死不了的人不推荐（茶艺师、旅店老板、水手、弄臣）
  const cands = s.seats.filter((x) => x.alive && x.n !== s.babysitter && !deathShield(s, x.n));
  const good = cands.filter((x) => !isEvil(x)).sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight);
  if (!good.length) return cands.map((x) => ({ key: `k${x.n}`, label: `${seatName(x.n)}（${roleName(x.role)}）`, value: x.n, lean: 0, truth: true, reason: '只剩这些人可选。' }));
  const strong = good[0];
  const weak = good[good.length - 1];
  const mid = pick(good, rng);
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）死亡`;
  const out: Choice<number>[] = [
    { key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}对善良最有用，杀他帮邪恶。` },
    { key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便一名善良玩家，标准做法。' },
  ];
  if (weak.n !== strong.n) out.push({ key: 'weak', label: lbl(weak), value: weak.n, lean: 1, truth: true, reason: `${roleName(weak.role)}对善良用处最小，杀他帮善良。` });
  return out;
}

/** 寡妇：告诉一名善良玩家"寡妇在场" */
export function widowInformChoices(s: GameState, rng: Rng): Choice<number>[] {
  const good = s.seats.filter((x) => x.alive && !isEvil(x));
  const out: Choice<number>[] = [];
  const victim = good.find((x) => x.n === s.widowPoison);
  const others = good.filter((x) => x.n !== s.widowPoison);
  const r = pickOr(others, rng);
  if (r) out.push({ key: 'rand', label: `告诉 ${seatName(r.n)}（${roleName(r.role)}）`, value: r.n, lean: 0, truth: true, standard: true, reason: '随便一名善良玩家，标准做法。' });
  if (victim) out.push({ key: 'victim', label: `告诉 ${seatName(victim.n)}（被毒的人）`, value: victim.n, lean: 1, truth: true, reason: '被毒的人知道寡妇在场，会怀疑自己的信息，帮善良。' });
  return out;
}

/** 公爵夫人：拜访者中几个邪恶，其中一人拿到假数字 */
export interface DuchessInfo {
  falseFor: number;
  falseNum: number;
}
export const duchessCount = (s: GameState) => s.duchessVisitors.filter((n) => isEvil(seatOf(s, n))).length;

export function duchessChoices(s: GameState, rng: Rng): Choice<DuchessInfo>[] {
  const vs = s.duchessVisitors;
  if (!vs.length) return [];
  const c = duchessCount(s);
  const out: Choice<DuchessInfo>[] = [];
  const who = pick(vs, rng);
  if (c + 1 <= vs.length) out.push({ key: 'up', label: `${seatName(who)} 拿到假数字 ${c + 1}`, value: { falseFor: who, falseNum: c + 1 }, lean: 0, truth: false, standard: true, reason: '多报一个：冤枉一名拜访者，标准做法。' });
  if (c - 1 >= 0) out.push({ key: 'down', label: `${seatName(who)} 拿到假数字 ${c - 1}`, value: { falseFor: who, falseNum: c - 1 }, lean: -1, truth: false, reason: '少报一个：替邪恶拜访者打掩护，帮邪恶。' });
  const evilVisitor = vs.find((n) => isEvil(seatOf(s, n)));
  if (evilVisitor && c + 1 <= vs.length)
    out.push({ key: 'evil', label: `${seatName(evilVisitor)} 拿到假数字 ${c + 1}`, value: { falseFor: evilVisitor, falseNum: c + 1 }, lean: 1, truth: false, reason: '假数字给邪恶玩家：真话都在好人手里，帮善良。' });
  return out;
}

/* ---------------- 残阳高照 ---------------- */

/** 某人被杀会怎样：死人、茶艺师/弄臣挡下、僵怖假死 */
export function killPreview(s: GameState, n: number): { dies: boolean; text: string } {
  const x = seatOf(s, n);
  if (!x.alive && !(x.role === 'zombuul' && s.zombuulFake)) return { dies: false, text: `${seatName(n)} 已经死了，什么都不会发生。` };
  const sh = deathShield(s, n);
  if (sh) return { dies: false, text: `${seatName(n)} ${sh}。天亮时没有人因此死亡。` };
  if (x.role === 'zombuul' && !s.zombuulFake && !x.used && !malfunction(s, n))
    return { dies: true, text: `${seatName(n)} 是僵怖：第一次死亡是假死。公开宣布他死了，但他其实还活着。` };
  if (x.role === 'zombuul' && s.zombuulFake) return { dies: true, text: `${seatName(n)} 是假死的僵怖：这次是真的死了，善良获胜。` };
  return { dies: true, text: `${seatLabel(s, n)} 死亡。` };
}

/** 卖花女孩：今天恶魔有没有投过票 */
export function flowergirlChoices(s: GameState, actorN: number): Choice<boolean>[] {
  const voted = s.demonVotedDay === s.night - 1;
  const yes = (lean: number, reason: string, truth: boolean, standard = false): Choice<boolean> => ({ key: 'yes', label: '点头：恶魔投过票', value: true, lean, reason, truth, standard });
  const no = (lean: number, reason: string, truth: boolean, standard = false): Choice<boolean> => ({ key: 'no', label: '摇头：恶魔没投票', value: false, lean, reason, truth, standard });
  if (!malfunction(s, actorN)) return [voted ? yes(0, '恶魔今天举手投过票。', true, true) : no(0, '恶魔今天没有投票。', true, true)];
  return voted
    ? [yes(1, '中毒/醉酒也可以给真答案。帮善良。', true), no(-1, '假答案：替恶魔打掩护。', false, true)]
    : [no(1, '中毒/醉酒也可以给真答案。帮善良。', true), yes(0, '假答案：让他去怀疑今天投过票的人。', false, true)];
}

/* ---------------- 王不见王 ---------------- */

export interface DreamInfo {
  good: RoleId;
  evil: RoleId;
}
export const dreamLabel = (d: DreamInfo) => `【${roleName(d.good)}】和【${roleName(d.evil)}】`;

/** 筑梦师：一个善良角色 + 一个邪恶角色，其中一个是他的真实角色 */
export function dreamerChoices(s: GameState, actorN: number, target: number, rng: Rng): Choice<DreamInfo>[] {
  const real = seatOf(s, target).role;
  const pool = infoRoles(s);
  const goods = pool.filter((r) => !isEvilTeam(ROLES[r].team));
  const evils = pool.filter((r) => isEvilTeam(ROLES[r].team));
  // 另一个角色优先挑不在场、也不改配板人数的（"[外来者 +1]"这类和场上人数对不上，一眼就能排除）
  const plain = (r: RoleId) => !/\[/.test(ROLES[r].ability);
  const other = (rs: RoleId[], not: RoleId[]) => {
    const ok = rs.filter((r) => r !== real && !not.includes(r));
    return pickOr(ok.filter((r) => !inPlay(s, r) && plain(r)), rng) ?? pickOr(ok.filter((r) => !inPlay(s, r)), rng) ?? pickOr(ok, rng) ?? rs[0];
  };
  const otherGood = (not: RoleId[] = []) => other(goods, not);
  const otherEvil = (not: RoleId[] = []) => other(evils, not);
  const realGood = !isEvilTeam(teamOf(real));
  // 同一个筑梦师再查同一个人：他角色没变，就给和上次一样的一对（换来换去一对照就出答案）
  const prev = s.dreams?.[target];
  const samePair = prev && (prev.good === real || prev.evil === real) ? prev : null;
  const truthful: DreamInfo = samePair ?? (realGood ? { good: real, evil: otherEvil() } : { good: otherGood(), evil: real });
  const mk = (key: string, d: DreamInfo, lean: number, reason: string, truth: boolean, extra: Partial<Choice<DreamInfo>> = {}): Choice<DreamInfo> => ({
    key, label: dreamLabel(d), value: d, lean, reason, truth, ...extra,
  });
  if (!malfunction(s, actorN) && !mustLie(s, 'dreamer')) {
    const out = [
      mk('std', truthful, 0, `${realGood ? `他真实角色是善良角色【${roleName(real)}】${isEvil(seatOf(s, target)) ? '（他现在是邪恶阵营，但角色还是善良角色）' : ''}` : `他真实角色是邪恶角色【${roleName(real)}】${!isEvil(seatOf(s, target)) ? '（他现在是善良阵营，但角色还是邪恶角色）' : ''}`}${samePair ? '，和上次查他给的一样' : '，另一个挑不在场的角色'}。`, true, {
        standard: true,
      }),
    ];
    // 查到邪恶玩家：善良那一项用恶魔的伪装，他跳这个身份时筑梦师的结果对得上
    const bluff = s.bluffs.find((r) => r !== real && !isEvilTeam(ROLES[r].team));
    if (!realGood && bluff && !samePair)
      out.push(mk('cover', { good: bluff, evil: real }, -1, `善良那一项给恶魔的伪装【${roleName(bluff)}】：他跳这个身份时，筑梦师的结果看起来对得上。帮邪恶。`, true));
    // 查到善良双子：邪恶那一项给"镜像双子"，两个双子谁真谁假不会被一下拆穿
    if (realGood && s.twin === target && !samePair && pool.includes('eviltwin'))
      out.push(mk('twin', { good: real, evil: 'eviltwin' }, -1, '邪恶那一项给【镜像双子】：两个双子谁真谁假还得靠大家判断。帮邪恶。', true));
    // 查到好人：邪恶那一项给场上真实的恶魔种类，帮善良（善良明显落后时用）
    const demon = demonSeat(s);
    if (realGood && demon && !samePair && demon.role !== truthful.evil)
      out.push(mk('demon', { good: real, evil: demon.role }, 1, `邪恶那一项给场上真实的恶魔【${roleName(demon.role)}】：好人能知道是哪种恶魔。帮善良。`, true));
    if (real === 'spy') out.push(mk('spy', { good: otherGood(), evil: otherEvil(['spy']) }, -1, '把间谍当成善良角色（规则允许）：两个角色都不是间谍，替他打掩护，帮邪恶。', true, { twist: true }));
    if (real === 'recluse') out.push(mk('recluse', { good: otherGood(['recluse']), evil: otherEvil() }, -1, '把陌客当成邪恶角色（规则允许）：好人会怀疑他，帮邪恶。', true, { twist: true }));
    const look = real !== 'recluse' ? lookEvil(s, seatOf(s, target)) : null;
    if (look?.as) out.push(mk('look', { good: otherGood([real]), evil: look.as }, -1, `把${look.who}当成【${roleName(look.as)}】（规则允许）：好人会怀疑他，帮邪恶。`, true, { twist: true }));
    return out;
  }
  const out = [mk('true', truthful, 1, '中毒/醉酒也可以给真信息。帮善良。', true)];
  out.push(mk('fake', { good: otherGood(), evil: otherEvil() }, 0, '假信息：两个角色都不是他。中毒的标准用法。', false, { standard: true }));
  return vortoxOnly(s, 'dreamer', out);
}

/** 女裁缝：两人是不是同一阵营 */
export function seamstressChoices(s: GameState, actorN: number, picks: [number, number]): Choice<boolean>[] {
  const [a, b] = picks.map((n) => seatOf(s, n));
  const same = isEvil(a) === isEvil(b);
  const twistable = [a, b].some((x) => x.role === 'spy' || !!lookEvil(s, x));
  const Y = (lean: number, reason: string, truth: boolean, extra: Partial<Choice<boolean>> = {}): Choice<boolean> => ({ key: 'same', label: '点头：同一阵营', value: true, lean, reason, truth, ...extra });
  const N = (lean: number, reason: string, truth: boolean, extra: Partial<Choice<boolean>> = {}): Choice<boolean> => ({ key: 'diff', label: '摇头：不同阵营', value: false, lean, reason, truth, ...extra });
  if (!malfunction(s, actorN) && !mustLie(s, 'seamstress')) {
    const t = same ? Y(twistable ? 1 : 0, '真实答案。', true, { standard: !twistable }) : N(twistable ? 1 : 0, '真实答案。', true, { standard: !twistable });
    if (!twistable) return [t];
    const f = same
      ? N(-1, '间谍、陌客、要糖小孩、被蛊雕选中的人可以被当成另一阵营（规则允许），帮邪恶。', true, { twist: true })
      : Y(-1, '间谍、陌客、要糖小孩、被蛊雕选中的人可以被当成另一阵营（规则允许），帮邪恶。', true, { twist: true });
    return [t, f];
  }
  const t = same ? Y(1, '中毒/醉酒也可以给真答案。帮善良。', true) : N(1, '中毒/醉酒也可以给真答案。帮善良。', true);
  const f = same ? N(0, '假答案。中毒的标准用法。', false, { standard: true }) : Y(-1, '假答案：把邪恶说成和好人一伙，帮邪恶。', false, { standard: true });
  return vortoxOnly(s, 'seamstress', [t, f]);
}

/** 赏金猎人：指出一名（还没给过的）邪恶玩家 */
export function bountyChoices(s: GameState, actorN: number, rng: Rng): Choice<number>[] {
  const pool = s.seats.filter((x) => x.alive && x.n !== actorN && isEvil(x) && !s.bountyKnown.includes(x.n));
  const lbl = (x: Seat) => `指向 ${seatName(x.n)}（${roleName(x.role)}）`;
  const out: Choice<number>[] = [];
  const minion = pickOr(pool.filter((x) => ROLES[x.role].team === 'minion'), rng);
  const demon = pool.find((x) => isDemonSeat(s, x.n));
  const etf = pool.find((x) => ROLES[x.role].team === 'townsfolk');
  const recluse = s.seats.find((x) => x.alive && !!lookEvil(s, x) && x.n !== actorN && !s.bountyKnown.includes(x.n));
  if (!malfunction(s, actorN) && !mustLie(s, 'bountyhunter')) {
    // 提线木偶一定挨着恶魔：指出他等于把恶魔圈到两个座位里，帮善良
    if (minion)
      out.push(
        minion.role === 'marionette'
          ? { key: 'minion', label: lbl(minion), value: minion.n, lean: 1, truth: true, standard: true, reason: '一名爪牙（提线木偶）：他一定挨着恶魔，等于把恶魔圈到两个座位里。帮善良。' }
          : { key: 'minion', label: lbl(minion), value: minion.n, lean: 0, truth: true, standard: true, reason: '一名爪牙，标准做法。' },
      );
    if (etf) out.push({ key: 'etf', label: lbl(etf), value: etf.n, lean: minion ? -1 : 0, truth: true, standard: !minion, reason: '邪恶镇民：他有真能力，好人不容易相信他是邪恶的。' });
    if (demon) out.push({ key: 'demon', label: lbl(demon), value: demon.n, lean: 2, truth: true, reason: '直接指出恶魔，大帮善良。' });
    if (recluse) out.push({ key: 'recluse', label: lbl(recluse), value: recluse.n, lean: -1, truth: true, twist: true, reason: `把${lookEvil(s, recluse)!.who}当成邪恶（规则允许）：好人会冤枉他，帮邪恶。` });
    if (!out.length) out.push(...pool.map((x) => ({ key: `e${x.n}`, label: lbl(x), value: x.n, lean: 0, truth: true, reason: '只剩这些人。' })));
    return out;
  }
  const good = pickOr(s.seats.filter((x) => x.alive && x.n !== actorN && !isEvil(x) && !s.bountyKnown.includes(x.n)), rng);
  if (good) out.push({ key: 'good', label: lbl(good), value: good.n, lean: 0, truth: false, standard: true, reason: '假信息：指向一名好人。他死了以后赏金猎人才会得到下一个人。' });
  const t = minion ?? demon ?? etf;
  if (t) out.push({ key: 'true', label: lbl(t), value: t.n, lean: 1, truth: true, reason: '中毒/醉酒也可以给真信息。帮善良。' });
  return vortoxOnly(s, 'bountyhunter', out);
}

export type GeneralAnswer = 'good' | 'evil' | 'neither';
const GENERAL_LABEL: Record<GeneralAnswer, string> = { good: '拇指向上：善良占优', evil: '拇指向下：邪恶占优', neither: '拇指横着：都不占优' };

/** 将军：说书人认为哪边占优，按局势条判断 */
export function generalTruth(s: GameState): GeneralAnswer {
  const score = balance(s).score;
  return score >= 12 ? 'good' : score <= -12 ? 'evil' : 'neither';
}

export function generalChoices(s: GameState, actorN: number): Choice<GeneralAnswer>[] {
  const t = generalTruth(s);
  const mk = (a: GeneralAnswer, lean: number, reason: string, truth: boolean, standard = false): Choice<GeneralAnswer> => ({ key: a, label: GENERAL_LABEL[a], value: a, lean, reason, truth, standard });
  if (!malfunction(s, actorN) && !mustLie(s, 'general')) return [mk(t, 0, `局势条现在是 ${balance(s).score}，按它回答。`, true, true)];
  const others = (['good', 'evil', 'neither'] as GeneralAnswer[]).filter((a) => a !== t);
  return vortoxOnly(s, 'general', [
    mk(t, 1, '中毒/醉酒也可以给真答案。帮善良。', true),
    ...others.map((a) => mk(a, a === 'good' ? -1 : 0, a === 'good' ? '假装善良占优，让好人放松警惕，帮邪恶。' : '假答案。', false, a !== 'good')),
  ]);
}

/** 心上人死了：选一名玩家从此醉酒 */
export function sweetheartChoices(s: GameState, rng: Rng): Choice<number>[] {
  const alive = s.seats.filter((x) => x.alive);
  const good = alive.filter((x) => !isEvil(x)).sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight);
  const minion = pickOr(alive.filter((x) => isEvil(x) && !isDemonSeat(s, x.n)), rng);
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）醉酒`;
  const out: Choice<number>[] = [];
  const mid = pickOr(good, rng);
  if (mid) out.push({ key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便一名善良玩家，标准做法。' });
  if (good[0] && good[0].n !== mid?.n) out.push({ key: 'strong', label: lbl(good[0]), value: good[0].n, lean: -1, truth: true, reason: `${roleName(good[0].role)}对善良最有用，让他醉酒帮邪恶。` });
  if (minion) out.push({ key: 'minion', label: lbl(minion), value: minion.n, lean: 1, truth: true, reason: '让爪牙醉酒，他的能力失效，帮善良。' });
  return out;
}

/**
 * 瘟疫医生死了：说书人拿剧本里任意一个爪牙的能力（官方规则），有相克规则的按相克规则：
 * 间谍 → 由一名活着的爪牙获得；男爵 → 至多两名玩家变成不在场的外来者；
 * 提线木偶 → 恶魔旁边一名活着的好人变成提线木偶（邪恶已经比开局多就无事发生）。
 */
export interface PlagueInfo {
  ability: RoleId;
  to?: number;
  baron?: { seat: number; role: RoleId }[];
  marionette?: number;
}
export function plagueChoices(s: GameState, rng: Rng): Choice<PlagueInfo>[] {
  const minions = scriptRolesOf(s, 'minion');
  const out: Choice<PlagueInfo>[] = [];
  const minion = pickOr(s.seats.filter((x) => x.alive && ROLES[x.role].team === 'minion' && !isPuppet(x.role)), rng);
  if (minions.includes('spy') && minion)
    out.push({ key: 'spy', label: `间谍能力给 ${seatName(minion.n)}（${roleName(minion.role)}）`, value: { ability: 'spy', to: minion.n }, lean: 0, truth: true, standard: true, reason: '相克规则：由一名活着的爪牙获得间谍能力，每晚看魔典。影响适中。' });
  if (minions.includes('harpy'))
    out.push({ key: 'harpy', label: '说书人获得鹰身女妖的能力', value: { ability: 'harpy' }, lean: -1, truth: true, reason: '每晚由你选两个人，逼第一个人疯狂指认第二个人，帮邪恶。' });
  if (minions.includes('poisoner'))
    out.push({ key: 'poisoner', label: '说书人获得投毒者的能力', value: { ability: 'poisoner' }, lean: -2, truth: true, reason: '每晚由你毒一个人，信息会被污染，大帮邪恶。' });
  if (minions.includes('baron')) {
    // 相克：至多两名玩家变成不在场的外来者（不给酒鬼，免得还要给他假身份）
    const outs = shuffle(notInPlay(s, 'outsider', ['drunk']), rng);
    const towns = shuffle(s.seats.filter((x) => x.alive && !x.traveller && ROLES[x.role].team === 'townsfolk' && !isEvil(x)), rng);
    const k = Math.min(2, outs.length, towns.length);
    if (k > 0) {
      const baron = towns.slice(0, k).map((x, j) => ({ seat: x.n, role: outs[j] }));
      out.push({
        key: 'baron', label: `男爵：${baron.map((b) => `${seatName(b.seat)} 变成${roleName(b.role)}`).join('，')}`, value: { ability: 'baron', baron }, lean: -2, truth: true,
        reason: '相克规则：至多两名玩家变成不在场的外来者。好人少了镇民能力，大帮邪恶。',
      });
    }
  }
  if (minions.includes('marionette') && !inPlayRole(s, 'marionette')) {
    const d = s.seats.find((x) => isDemonSeat(s, x.n) && x.alive);
    const start = s.seats.filter((x) => !x.traveller && (isEvilTeam(ROLES[x.startRole].team) || x.startRole === 'bountyhunter')).length;
    const now = s.seats.filter((x) => !x.traveller && isEvil(x)).length;
    const nb = d ? aliveNeighbors(s, d.n).map((n) => seatOf(s, n)).filter((x) => !isEvil(x) && ['townsfolk', 'outsider'].includes(ROLES[x.role].team)) : [];
    const m = pickOr(nb, rng);
    if (m && now <= start)
      out.push({
        key: 'marionette', label: `提线木偶：${seatName(m.n)}（${roleName(m.role)}）变成提线木偶`, value: { ability: 'marionette', marionette: m.n }, lean: -2, truth: true,
        reason: '相克规则：恶魔旁边一名好人变成邪恶的提线木偶，他自己不知道，大帮邪恶。',
      });
  }
  // 板子上没有网页能代办的爪牙能力（自由配板）：就用投毒者的
  if (!out.length)
    out.push({ key: 'poisoner', label: '说书人获得投毒者的能力', value: { ability: 'poisoner' }, lean: -2, truth: true, reason: '这个板子上没有网页能代办的其他爪牙能力，就用投毒者的：每晚由你毒一个人。' });
  if (!out.some((c) => c.standard) && out.length) out[0] = { ...out[0], standard: true };
  return out;
}

const inPlayRole = (s: GameState, r: RoleId) => s.seats.some((x) => x.role === r);

/** 瘟疫医生死后，说书人用投毒者能力毒谁（今晚和明天白天） */
export function stPoisonChoices(s: GameState, rng: Rng): Choice<number>[] {
  const alive = s.seats.filter((x) => x.alive);
  const lbl = (x: Seat) => `毒 ${seatName(x.n)}（${roleName(x.role)}）`;
  const good = alive.filter((x) => !isEvil(x));
  const strong = [...good].filter((x) => ROLES[x.role].info).sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  const mid = pickOr(good.filter((x) => x.n !== strong?.n), rng) ?? strong;
  const minion = pickOr(alive.filter((x) => isEvil(x) && !isDemonSeat(s, x.n)), rng);
  const demon = alive.find((x) => isDemonSeat(s, x.n));
  const out: Choice<number>[] = [];
  if (mid) out.push({ key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便毒一名善良玩家，标准做法。' });
  if (strong && strong.n !== mid?.n)
    out.push({ key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}拿信息最有用，毒他今晚的信息会变成假的，帮邪恶。` });
  if (minion) out.push({ key: 'minion', label: lbl(minion), value: minion.n, lean: 1, truth: true, reason: '毒爪牙：他今晚和明天的能力失效，帮善良。' });
  if (demon) out.push({ key: 'demon', label: lbl(demon), value: demon.n, lean: 2, truth: true, reason: '毒恶魔：今晚恶魔的能力无效，大帮善良。' });
  return out;
}

/** 瘟疫医生死后，说书人用鹰身女妖能力选两个人：第一个人要疯狂地证明第二个人是邪恶的 */
export interface HarpyPick {
  mad: number;
  second: number;
}
export function stHarpyChoices(s: GameState, rng: Rng): Choice<HarpyPick>[] {
  const alive = s.seats.filter((x) => x.alive);
  const good = alive.filter((x) => !isEvil(x));
  const lbl = (p: HarpyPick) => `${seatName(p.mad)} 要证明 ${seatName(p.second)} 是邪恶的`;
  const out: Choice<HarpyPick>[] = [];
  const mad = pickOr(good, rng);
  if (!mad) return out;
  const others = alive.filter((x) => x.n !== mad.n);
  const anyone = pickOr(others, rng);
  if (anyone)
    out.push({ key: 'mid', label: lbl({ mad: mad.n, second: anyone.n }), value: { mad: mad.n, second: anyone.n }, lean: 0, truth: true, standard: true, reason: '随便两个人，标准做法。' });
  // 拿信息最有用的好人去指认另一个好人：要么冤枉好人，要么自己可能死
  const strong = [...good].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  const victim = pickOr(good.filter((x) => x.n !== strong.n), rng);
  if (victim)
    out.push({
      key: 'frame', label: lbl({ mad: strong.n, second: victim.n }), value: { mad: strong.n, second: victim.n }, lean: -1, truth: true,
      reason: `${roleName(strong.role)}被逼着指认好人 ${seatName(victim.n)}：要么冤枉好人，要么自己可能死，帮邪恶。`,
    });
  const minion = pickOr(others.filter((x) => isEvil(x) && !isDemonSeat(s, x.n)), rng);
  if (minion)
    out.push({ key: 'minion', label: lbl({ mad: mad.n, second: minion.n }), value: { mad: mad.n, second: minion.n }, lean: 1, truth: true, reason: `${seatName(minion.n)} 真的是爪牙：等于逼好人去指认真凶，帮善良。` });
  const demon = others.find((x) => isDemonSeat(s, x.n));
  if (demon)
    out.push({ key: 'demon', label: lbl({ mad: mad.n, second: demon.n }), value: { mad: mad.n, second: demon.n }, lean: 2, truth: true, reason: `${seatName(demon.n)} 就是恶魔：等于逼好人去指认恶魔，大帮善良。` });
  return out;
}

/**
 * 鹰身女妖：第一个人没做到疯狂，谁死。
 * 标准做法是只罚要疯狂的那个人；两人都死是重罚，算帮邪恶。
 */
export function harpyPunishChoices(s: GameState): Choice<number[]>[] {
  const h = s.harpy!;
  const alive = (n: number) => seatOf(s, n).alive;
  const side = (n: number) => `${seatLabel(s, n)}${isEvil(seatOf(s, n)) ? '是邪恶的' : '是善良的'}`;
  const evil = (n: number) => isEvil(seatOf(s, n));
  const out: Choice<number[]>[] = [];
  if (alive(h.mad))
    out.push({ key: 'mad', label: `${seatName(h.mad)} 死亡`, value: [h.mad], lean: 0, truth: true, standard: true, reason: `标准做法：谁没做到疯狂就罚谁。${side(h.mad)}。` });
  if (alive(h.second))
    out.push({
      key: 'second', label: `${seatName(h.second)} 死亡`, value: [h.second], lean: evil(h.second) ? 1 : -1, truth: true, standard: !alive(h.mad),
      reason: `${side(h.second)}，${evil(h.second) ? '罚他帮善良' : '罚他帮邪恶'}。`,
    });
  if (alive(h.mad) && alive(h.second)) {
    const bothEvil = evil(h.mad) && evil(h.second);
    out.push({
      key: 'both', label: `${seatName(h.mad)} 和 ${seatName(h.second)} 都死亡`, value: [h.mad, h.second], lean: bothEvil ? 2 : -1, truth: true,
      reason: bothEvil ? '两人都是邪恶的，一下少两个邪恶玩家，大帮善良。' : `一天死两个人是重罚，小镇人数掉得快，帮邪恶。${side(h.mad)}；${side(h.second)}。`,
    });
  }
  out.push({
    key: 'none', label: '算了，谁都不死', value: [], lean: alive(h.mad) ? (evil(h.mad) ? -1 : 1) : 0, truth: true, standard: !out.length,
    reason: alive(h.mad) ? `放他一马。${side(h.mad)}，${evil(h.mad) ? '放过他帮邪恶' : '放过他帮善良'}。` : '放他一马。',
  });
  return out;
}

/* ---------------- 暗月初升 ---------------- */

/** 祖母：第一晚得知一名善良玩家（孙子）和他的角色 */
export interface GrandchildInfo {
  seat: number;
  role: RoleId;
}
export function grandmotherChoices(s: GameState, actorN: number, rng: Rng): Choice<GrandchildInfo>[] {
  const good = s.seats.filter((x) => x.n !== actorN && !x.traveller && !isEvil(x));
  const lbl = (g: GrandchildInfo) => `指向 ${seatName(g.seat)}，给她看【${roleName(g.role)}】`;
  const out: Choice<GrandchildInfo>[] = [];
  // 标准给法不点强神（和洗衣妇一样）；"认证强神"只在善良明显落后时作为帮善良的选项
  const mid = pickOr(notStrong(good), rng);
  if (!malfunction(s, actorN) && !mustLie(s, 'grandmother')) {
    if (mid) out.push({ key: 'mid', label: lbl({ seat: mid.n, role: mid.role }), value: { seat: mid.n, role: mid.role }, lean: 0, truth: true, standard: true, reason: '随便一名不是强神的善良玩家，标准做法。' });
    const strong = [...good].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
    if (strong && strong.n !== mid?.n)
      out.push({ key: 'strong', label: lbl({ seat: strong.n, role: strong.role }), value: { seat: strong.n, role: strong.role }, lean: 1, truth: true, reason: `${roleName(strong.role)}是关键角色，被祖母"认证"后好人更信任他，帮善良。` });
    const weak = [...good].sort((a, b) => ROLES[a.role].weight - ROLES[b.role].weight)[0];
    if (weak && weak.n !== mid?.n && weak.n !== strong?.n)
      out.push({ key: 'weak', label: lbl({ seat: weak.n, role: weak.role }), value: { seat: weak.n, role: weak.role }, lean: -1, truth: true, reason: `${roleName(weak.role)}能力弱，认证他用处不大，帮邪恶。` });
    return out;
  }
  if (mid) out.push({ key: 'true', label: lbl({ seat: mid.n, role: mid.role }), value: { seat: mid.n, role: mid.role }, lean: 1, truth: true, reason: '中毒/醉酒也可以给真信息。帮善良。' });
  const g2 = pickOr(good.filter((x) => x.n !== mid?.n), rng);
  const wrong = pickOr(scriptRolesOf(s, 'townsfolk').filter((r) => r !== g2?.role && r !== 'grandmother'), rng);
  if (g2 && wrong) out.push({ key: 'wrongRole', label: lbl({ seat: g2.n, role: wrong }), value: { seat: g2.n, role: wrong }, lean: 0, truth: false, standard: true, reason: '假信息：人是好人，但角色说错了。中毒的标准用法。' });
  const evil = pickOr(s.seats.filter((x) => x.n !== actorN && isEvil(x)), rng);
  const fake = pickOr(notInPlay(s, 'townsfolk'), rng);
  if (evil && fake) out.push({ key: 'evil', label: lbl({ seat: evil.n, role: fake }), value: { seat: evil.n, role: fake }, lean: -2, truth: false, reason: `把邪恶玩家 ${seatName(evil.n)} 当成好人给她，替他洗白，大帮邪恶。` });
  return vortoxOnly(s, 'grandmother', out);
}

/** 让某人醉酒的推荐：醉的是邪恶玩家帮善良，醉的是善良玩家帮邪恶 */
function drunkChoice(s: GameState, n: number, extra = ''): Choice<number> {
  const x = seatOf(s, n);
  const evil = isEvil(x);
  return {
    key: `d${n}`, label: `${seatName(n)}（${roleName(x.role)}）醉酒`, value: n, lean: evil ? 1 : -1, truth: true,
    reason: `${extra}${evil ? '邪恶玩家的能力今晚失效，帮善良。' : `${roleName(x.role)}的能力失效到明天黄昏，帮邪恶。`}`,
  };
}

/** 水手：他或他选的人醉酒（标准做法：选的人醉） */
export function sailorDrunkChoices(s: GameState, sailorN: number, target: number): Choice<number>[] {
  if (target === sailorN) return [{ ...drunkChoice(s, sailorN), standard: true, reason: '他选了自己：只能是他自己醉酒。' }];
  const t = drunkChoice(s, target);
  const self: Choice<number> = { key: 'self', label: `水手自己（${seatName(sailorN)}）醉酒`, value: sailorN, lean: -1, truth: true, reason: '水手醉酒后失去保护，今晚可能被杀，帮邪恶。' };
  return [{ ...t, lean: isEvil(seatOf(s, target)) ? 1 : 0, standard: true, reason: `标准做法：他选的人醉。${t.reason}` }, self];
}

/** 旅店老板：保护的两人中谁醉酒 */
export function innkeeperDrunkChoices(s: GameState, picks: number[]): Choice<number>[] {
  const cs = picks.map((n) => drunkChoice(s, n));
  // 两个都一样时第一个当标准
  if (cs.length === 2 && cs[0].lean === cs[1].lean) cs[0] = { ...cs[0], lean: 0, standard: true, reason: `两人差不多，随便挑一个，标准做法。${cs[0].reason}` };
  return cs;
}

/** 沙巴洛斯：上一晚选的人里死了的，要不要吐出一个复活 */
export function shabalothReviveChoices(s: GameState): Choice<number | null>[] {
  if (s.shabalothNight !== s.night - 1) return [];
  const dead = s.shabalothLast.map((n) => seatOf(s, n)).filter((x) => !x.alive);
  if (!dead.length) return [];
  const out: Choice<number | null>[] = [{ key: 'none', label: '不复活任何人', value: null, lean: 0, truth: true, standard: true, reason: '标准做法：吃掉的就吃掉了。' }];
  for (const x of dead)
    out.push({
      key: `r${x.n}`, label: `让 ${seatName(x.n)}（${roleName(x.role)}）复活`, value: x.n, lean: isEvil(x) ? -1 : 1, truth: true,
      reason: isEvil(x) ? '邪恶玩家回来了，帮邪恶。' : '好人回来了，帮善良。',
    });
  return out;
}

/** 修补匠：今晚要不要让他死 */
export function tinkerChoices(s: GameState): Choice<boolean>[] {
  void s;
  return [
    { key: 'live', label: '不死', value: false, lean: 0, truth: true, standard: true, reason: '标准做法：大多数晚上不动他。' },
    { key: 'die', label: '让修补匠今晚死亡', value: true, lean: -1, truth: true, reason: '好人少一个，帮邪恶。' },
  ];
}

/** 和平主义者：被处决的善良玩家要不要不死 */
export function pacifistChoices(s: GameState, n: number): Choice<boolean>[] {
  return [
    { key: 'die', label: `照常：${seatName(n)} 死亡`, value: false, lean: 0, truth: true, standard: true, reason: '按正常流程走。' },
    { key: 'save', label: `和平主义者：${seatName(n)} 不死`, value: true, lean: 1, truth: true, reason: `${seatLabel(s, n)}是善良的，留住他帮善良。` },
  ];
}

/* ---------------- 梦殒春宵 ---------------- */

/** 圆桌上两个座位隔几步（左右取近的） */
function steps(s: GameState, a: number, b: number): number {
  const order = circleOrder(s);
  const d = Math.abs(order.indexOf(a) - order.indexOf(b));
  return Math.min(d, order.length - d);
}

/** 钟表匠：恶魔到最近的爪牙几步。spyMinion = 间谍算不算爪牙，recluse = 陌客被当成什么 */
export function clockmakerCount(s: GameState, spyMinion = true, recluse: 'none' | 'minion' | 'demon' = 'none', who: RoleId = 'recluse'): number {
  const d = recluse === 'demon' ? s.seats.find((x) => x.role === who) : demonSeat(s) ?? s.seats.find((x) => !x.traveller && teamOf(x.role) === 'demon');
  if (!d) return 0;
  const minions = s.seats.filter(
    (x) => !x.traveller && x.n !== d.n && ((teamOf(x.role) === 'minion' && (spyMinion || x.role !== 'spy')) || (recluse === 'minion' && x.role === who)),
  );
  if (!minions.length) return 0;
  return Math.min(...minions.map((m) => steps(s, d.n, m.n)));
}

export function clockmakerChoices(s: GameState, actorN: number): Choice<number>[] {
  const base = clockmakerCount(s);
  const max = Math.max(1, Math.floor(circleOrder(s).length / 2));
  // 间谍、陌客、要糖小孩被"当成"别的时的数字：按规则也算真话
  const alt = new Map<number, string>();
  if (s.seats.some((x) => x.role === 'spy')) alt.set(clockmakerCount(s, false), '间谍不算爪牙（规则允许）');
  if (s.seats.some((x) => x.role === 'recluse')) {
    alt.set(clockmakerCount(s, true, 'minion'), '陌客被当成爪牙（规则允许）');
    alt.set(clockmakerCount(s, true, 'demon'), '陌客被当成恶魔（规则允许）');
  }
  const tt = s.seats.find((x) => x.role === 'trickortreat');
  const tl = tt && lookEvil(s, tt);
  if (tl?.as) alt.set(clockmakerCount(s, true, teamOf(tl.as) === 'demon' ? 'demon' : 'minion', 'trickortreat'), `要糖小孩被当成【${roleName(tl.as)}】（规则允许）`);
  alt.delete(base);
  if (!malfunction(s, actorN) && !mustLie(s, 'clockmaker')) {
    const out: Choice<number>[] = [{ key: `n${base}`, label: `比 ${base}`, value: base, lean: alt.size ? 1 : 0, truth: true, standard: !alt.size, reason: '真实答案。' }];
    for (const [n, why] of alt) out.push({ key: `n${n}`, label: `比 ${n}`, value: n, lean: -1, truth: true, twist: true, reason: `${why}，帮邪恶。` });
    return out;
  }
  // 涡流在场只能给假的：按规则算真话的数字不能给；只是中毒时，它们标成真话
  return countChoices(s, 'clockmaker', actorN, base, max)
    .filter((c) => !(alt.has(c.value) && mustLie(s, 'clockmaker')))
    .map((c) => (alt.has(c.value) ? { ...c, truth: true, twist: true, reason: `${alt.get(c.value)}，按规则也算真话。` } : c));
}

/** 数学家：从天亮到现在有几名玩家的能力没正常生效（他自己不算） */
export function mathCount(s: GameState, actorN: number): number {
  return new Set(s.abnormal.filter((a) => a.seat !== actorN).map((a) => a.seat)).size;
}

export function mathChoices(s: GameState, actorN: number): Choice<number>[] {
  const base = mathCount(s, actorN);
  return countChoices(s, 'mathematician', actorN, base, base + 2);
}

/** 神谕者：死去的玩家中有几个邪恶的 */
export const oracleCount = (s: GameState) => s.seats.filter((x) => !x.alive && !x.left && isEvil(x)).length;

export function oracleChoices(s: GameState, actorN: number): Choice<number>[] {
  const base = oracleCount(s);
  const dead = s.seats.filter((x) => !x.alive && !x.left);
  if (!malfunction(s, actorN) && !mustLie(s, 'oracle')) {
    const out: Choice<number>[] = [{ key: `n${base}`, label: `比 ${base}`, value: base, lean: 0, truth: true, standard: true, reason: '真实答案。' }];
    const looks = dead.filter((x) => lookEvil(s, x));
    if (looks.length)
      out.push({ key: `n${base + 1}`, label: `比 ${base + 1}`, value: base + 1, lean: -1, truth: true, twist: true, reason: `死去的${lookEvil(s, looks[0])!.who}被当成邪恶（规则允许），帮邪恶。` });
    if (dead.some((x) => x.role === 'spy'))
      out.push({ key: `n${base - 1}`, label: `比 ${base - 1}`, value: base - 1, lean: -1, truth: true, twist: true, reason: '死去的间谍被当成善良（规则允许），帮邪恶。' });
    if (out.length > 1) out[0] = { ...out[0], lean: 1, standard: false, reason: '按真实阵营算，帮善良。' };
    return out;
  }
  return countChoices(s, 'oracle', actorN, base, Math.max(base + 2, 2));
}

/** 杂耍艺人：今天公开猜对了几个 */
export function jugglerChoices(s: GameState, actorN: number): Choice<number>[] {
  const j = s.juggler;
  const base = j?.correct ?? 0;
  return countChoices(s, 'juggler', actorN, base, Math.max(1, j?.guesses?.length ?? 1));
}

/** 城镇公告员：今天有没有爪牙提名过 */
export function towncrierChoices(s: GameState, actorN: number): Choice<boolean>[] {
  const yesTruth = s.minionNominatedDay === s.night - 1;
  const yes = (lean: number, reason: string, truth: boolean, standard = false): Choice<boolean> => ({ key: 'yes', label: '点头：有爪牙提名过', value: true, lean, reason, truth, standard });
  const no = (lean: number, reason: string, truth: boolean, standard = false): Choice<boolean> => ({ key: 'no', label: '摇头：没有爪牙提名', value: false, lean, reason, truth, standard });
  if (!malfunction(s, actorN) && !mustLie(s, 'towncrier')) return [yesTruth ? yes(0, '今天有爪牙提名过。', true, true) : no(0, '今天没有爪牙提名。', true, true)];
  const out = yesTruth
    ? [yes(1, '中毒/醉酒也可以给真答案。帮善良。', true), no(-1, '假答案：替爪牙打掩护。', false, true)]
    : [no(1, '中毒/醉酒也可以给真答案。帮善良。', true), yes(0, '假答案：让他去怀疑今天提名过的人。', false, true)];
  return vortoxOnly(s, 'towncrier', out);
}

/** 贤者：指两个人，其中一个是杀死他的恶魔 */
export function sageChoices(s: GameState, actorN: number, rng: Rng): Choice<[number, number]>[] {
  const d = demonSeat(s);
  const pair = (a: number, b: number): [number, number] => sorted(a, b);
  const lbl = (pr: [number, number]) => `指向 ${seatName(pr[0])} 和 ${seatName(pr[1])}`;
  const aliveOthers = s.seats.filter((x) => x.alive && x.n !== actorN && x.n !== d?.n);
  const deadOthers = s.seats.filter((x) => !x.alive && x.n !== actorN && x.n !== d?.n);
  const out: Choice<[number, number]>[] = [];
  if (!d) return out;
  if (!malfunction(s, actorN) && !mustLie(s, 'sage')) {
    const a = pickOr(aliveOthers.filter((x) => !isEvil(x)), rng) ?? pickOr(aliveOthers, rng);
    if (a) out.push({ key: 'alive', label: lbl(pair(d.n, a.n)), value: pair(d.n, a.n), lean: 0, truth: true, standard: true, reason: '恶魔 + 一名活着的善良玩家：二选一，标准做法。' });
    const m = pickOr(aliveOthers.filter((x) => isEvil(x)), rng);
    if (m) out.push({ key: 'evil', label: lbl(pair(d.n, m.n)), value: pair(d.n, m.n), lean: 1, truth: true, reason: '恶魔 + 一名爪牙：两个都是邪恶，好人怎么选都不亏，帮善良。' });
    const dd = pickOr(deadOthers, rng);
    if (dd) out.push({ key: 'dead', label: lbl(pair(d.n, dd.n)), value: pair(d.n, dd.n), lean: 2, truth: true, reason: '恶魔 + 一名死人：等于直接点出恶魔，大帮善良（最后一晚可以这样给）。' });
    return out;
  }
  const g2 = shuffle(aliveOthers.filter((x) => !isEvil(x)), rng).slice(0, 2);
  if (g2.length === 2) out.push({ key: 'fake', label: lbl(pair(g2[0].n, g2[1].n)), value: pair(g2[0].n, g2[1].n), lean: -1, truth: false, standard: true, reason: '假信息：两个都是好人，替恶魔打掩护。' });
  const a = pickOr(aliveOthers, rng);
  if (a) out.push({ key: 'true', label: lbl(pair(d.n, a.n)), value: pair(d.n, a.n), lean: 1, truth: true, reason: '中毒/醉酒也可以给真信息。帮善良。' });
  return vortoxOnly(s, 'sage', out);
}

/** 亡骨魔杀死爪牙：他两边最近的镇民里选一个中毒 */
export function vigorPoisonChoices(s: GameState, minionN: number): Choice<number>[] {
  const ns = townsfolkNeighbors(s, minionN);
  return ns.map((n): Choice<number> => {
    const x = seatOf(s, n);
    const lbl = `${seatName(n)}（${roleName(x.role)}${x.alive ? '' : '，已死'}）`;
    if (!x.alive) return { key: `p${n}`, label: lbl, value: n, lean: 1, truth: true, reason: '他已经死了，中毒影响小，帮善良。' };
    if (ROLES[x.role].info) return { key: `p${n}`, label: lbl, value: n, lean: -1, truth: true, reason: `${roleName(x.role)}靠信息吃饭，中毒后信息全是假的，帮邪恶。` };
    return { key: `p${n}`, label: lbl, value: n, lean: 0, truth: true, standard: true, reason: '一名活着的镇民中毒，标准做法。' };
  });
}

/** 麻脸巫婆造出了恶魔：今晚怎么死人 */
export interface PithagNight {
  noKill: boolean;
}
export function pithagNightChoices(s: GameState, target: number): Choice<PithagNight>[] {
  const typeChange = isDemonSeat(s, target);
  if (typeChange)
    return [
      { key: 'quiet', label: '今晚没人死', value: { noKill: true }, lean: 0, truth: true, standard: true, reason: '恶魔换了类型：平安夜给好人一个提示，标准做法。' },
      { key: 'kill', label: '新恶魔照常杀人', value: { noKill: false }, lean: -1, truth: true, reason: '好人很难察觉恶魔变了，帮邪恶。' },
    ];
  return [
    { key: 'kill', label: '原来的恶魔死，新恶魔照常杀人', value: { noKill: false }, lean: 0, truth: true, standard: true, reason: '天亮死两个人，好人能猜到恶魔换人了，标准做法。' },
    { key: 'quiet', label: '原来的恶魔死，新恶魔今晚不杀人', value: { noKill: true }, lean: 1, truth: true, reason: '只死原来的恶魔：好人可能以为恶魔自杀或被杀，帮善良。' },
  ];
}

/* ---------------- 实验性角色：镇民 ---------------- */

const lblSeats = (ns: number[]) => ns.map((n) => seatName(n)).join('、');
const sortN = (ns: number[]) => [...ns].sort((a, b) => a - b);

/** 事务官：一名善良玩家 */
export function stewardChoices(s: GameState, actorN: number, rng: Rng): Choice<number[]>[] {
  const others = s.seats.filter((x) => x.n !== actorN && !x.traveller);
  const good = others.filter((x) => !isEvil(x));
  const evil = others.filter((x) => isEvil(x));
  const mk = (key: string, x: Seat, lean: number, reason: string, truth: boolean, extra: Partial<Choice<number[]>> = {}): Choice<number[]> => ({
    key, label: `指向 ${seatName(x.n)}（${roleName(x.role)}）`, value: [x.n], lean, reason, truth, ...extra,
  });
  const out: Choice<number[]>[] = [];
  if (!malfunction(s, actorN) && !mustLie(s, 'steward')) {
    const mid = pickOr(good, rng);
    if (mid) out.push(mk('mid', mid, 0, '随便一名善良玩家，标准做法。', true, { standard: true }));
    const info = pickOr(good.filter((x) => ROLES[x.role].info && x.n !== mid?.n), rng);
    if (info) out.push(mk('info', info, 1, `${roleName(info.role)}有信息：确认他是好人，好人的信息更可信，帮善良。`, true));
    const spy = evil.find((x) => x.role === 'spy');
    if (spy) out.push(mk('spy', spy, -1, '把间谍当成善良（规则允许）：好人会信任他，帮邪恶。', true, { twist: true }));
    return out;
  }
  const e = pickOr(evil.filter((x) => !isDemonSeat(s, x.n)), rng) ?? pickOr(evil, rng);
  if (e) out.push(mk('evil', e, -1, '假信息：把一名邪恶玩家说成善良的。中毒的标准用法。', false, { standard: true }));
  const g = pickOr(good, rng);
  if (g) out.push(mk('true', g, 1, '中毒/醉酒也可以给真信息。帮善良。', true));
  return vortoxOnly(s, 'steward', out);
}

/** 骑士：两名不是恶魔的玩家 */
export function knightChoices(s: GameState, actorN: number, rng: Rng): Choice<number[]>[] {
  const others = s.seats.filter((x) => x.n !== actorN && !x.traveller);
  const nonDemon = others.filter((x) => !isDemonSeat(s, x.n));
  const good = nonDemon.filter((x) => !isEvil(x));
  const minions = nonDemon.filter((x) => isEvil(x));
  const d = others.find((x) => isDemonSeat(s, x.n));
  const mk = (key: string, ns: number[], lean: number, reason: string, truth: boolean, standard = false): Choice<number[]> => ({
    key, label: `指向 ${lblSeats(sortN(ns))}`, value: sortN(ns), lean, reason, truth, standard,
  });
  const out: Choice<number[]>[] = [];
  if (!malfunction(s, actorN) && !mustLie(s, 'knight')) {
    const two = shuffle(nonDemon, rng).slice(0, 2);
    if (two.length === 2) out.push(mk('std', two.map((x) => x.n), 0, '随便两名不是恶魔的玩家，标准做法。', true, true));
    const g2 = shuffle(good, rng).slice(0, 2);
    if (g2.length === 2) out.push(mk('good', g2.map((x) => x.n), 1, '两个都是好人：好人能互相信任，帮善良。', true));
    const m = pickOr(minions, rng);
    const g = pickOr(good, rng);
    if (m && g) out.push(mk('minion', [m.n, g.n], -1, '里面有一个爪牙：爪牙被"证明不是恶魔"更好藏身，帮邪恶。', true));
    return out;
  }
  const g = pickOr(good, rng);
  if (d && g) out.push(mk('demon', [d.n, g.n], -1, '假信息：两人里藏着恶魔，好人会放过他。中毒的标准用法。', false, true));
  const t = shuffle(nonDemon, rng).slice(0, 2);
  if (t.length === 2) out.push(mk('true', t.map((x) => x.n), 1, '中毒/醉酒也可以给真信息。帮善良。', true));
  return vortoxOnly(s, 'knight', out);
}

/** 贵族：三名玩家，恰好一个邪恶 */
export function nobleChoices(s: GameState, actorN: number, rng: Rng): Choice<number[]>[] {
  const others = s.seats.filter((x) => x.n !== actorN && !x.traveller);
  const good = others.filter((x) => !isEvil(x));
  const evil = others.filter((x) => isEvil(x));
  const mk = (key: string, ns: number[], lean: number, reason: string, truth: boolean, extra: Partial<Choice<number[]>> = {}): Choice<number[]> => ({
    key, label: `指向 ${lblSeats(sortN(ns))}`, value: sortN(ns), lean, reason, truth, ...extra,
  });
  const g2 = shuffle(good, rng).slice(0, 2).map((x) => x.n);
  const out: Choice<number[]>[] = [];
  if (!malfunction(s, actorN) && !mustLie(s, 'noble')) {
    const m = pickOr(evil.filter((x) => !isDemonSeat(s, x.n)), rng);
    const d = evil.find((x) => isDemonSeat(s, x.n));
    if (g2.length === 2 && m) out.push(mk('minion', [...g2, m.n], 0, '两个好人 + 一个爪牙，标准做法。', true, { standard: true }));
    if (g2.length === 2 && d) out.push(mk('demon', [...g2, d.n], 1, '两个好人 + 恶魔：好人有机会直接找到恶魔，帮善良。', true, { standard: !m }));
    const rec = good.find((x) => !!lookEvil(s, x));
    const g2r = shuffle(good.filter((x) => !lookEvil(s, x)), rng).slice(0, 2).map((x) => x.n);
    if (rec && g2r.length === 2) out.push(mk('recluse', [...g2r, rec.n], -1, `把${lookEvil(s, rec)!.who}当成那个邪恶的（规则允许）：三个其实都是好人，帮邪恶。`, true, { twist: true }));
    return out;
  }
  const g3 = shuffle(good, rng).slice(0, 3).map((x) => x.n);
  if (g3.length === 3) out.push(mk('allgood', g3, -1, '假信息：三个都是好人，好人会冤枉其中一个。中毒的标准用法。', false, { standard: true }));
  const e = pickOr(evil, rng);
  if (g2.length === 2 && e) out.push(mk('true', [...g2, e.n], 1, '中毒/醉酒也可以给真信息。帮善良。', true));
  return vortoxOnly(s, 'noble', out);
}

/** 修行者：最近的邪恶玩家在顺时针（座位号变大的方向）还是逆时针 */
export function shugenjaSteps(s: GameState, actorN: number, evilOf: (x: Seat) => boolean = isEvil): { cw: number; ccw: number } {
  const order = circleOrder(s);
  const N = order.length;
  const i = order.indexOf(actorN);
  const find = (dir: 1 | -1) => {
    for (let k = 1; k < N; k++) if (evilOf(seatOf(s, order[(i + dir * k + N * 2) % N]))) return k;
    return Infinity;
  };
  return { cw: find(1), ccw: find(-1) };
}

export function shugenjaChoices(s: GameState, actorN: number): Choice<boolean>[] {
  const { cw, ccw } = shugenjaSteps(s, actorN);
  const lbl = (c: boolean) => (c ? '指向顺时针方向' : '指向逆时针方向');
  const mk = (c: boolean, lean: number, reason: string, truth: boolean, extra: Partial<Choice<boolean>> = {}): Choice<boolean> => ({ key: c ? 'cw' : 'ccw', label: lbl(c), value: c, lean, reason, truth, ...extra });
  if (!malfunction(s, actorN) && !mustLie(s, 'shugenja')) {
    if (cw === ccw) return [mk(true, 0, `两边一样近（都是 ${cw} 步）：你随便指一边。`, true, { standard: true }), mk(false, 0, `两边一样近（都是 ${cw} 步）：你随便指一边。`, true)];
    // 间谍/陌客会改变最近的那个人
    const alt = shugenjaSteps(s, actorN, (x) => (x.role === 'spy' ? false : lookEvil(s, x) ? true : isEvil(x)));
    const truthCw = cw < ccw;
    const out = [mk(truthCw, 0, `${truthCw ? '顺时针' : '逆时针'}方向 ${Math.min(cw, ccw)} 步就有邪恶玩家，另一边要 ${Math.max(cw, ccw)} 步。`, true, { standard: true })];
    if (alt.cw !== alt.ccw && alt.cw < alt.ccw !== truthCw)
      out.push(mk(!truthCw, -1, '间谍可以算善良，陌客、要糖小孩、被蛊雕选中的人可以算邪恶（规则允许）：反过来指，帮邪恶。', true, { twist: true }));
    return out;
  }
  const truthCw = cw <= ccw;
  return vortoxOnly(s, 'shugenja', [mk(!truthCw, 0, '假信息：指向邪恶玩家更远的那边。中毒的标准用法。', false, { standard: true }), mk(truthCw, 1, '中毒/醉酒也可以给真信息。帮善良。', true)]);
}

/** 女祭司：说书人觉得他最该去聊的人 */
export function priestessChoices(s: GameState, actorN: number, rng: Rng): Choice<number[]>[] {
  const others = s.seats.filter((x) => x.n !== actorN && !x.traveller);
  const lbl = (x: Seat) => `指向 ${seatName(x.n)}（${roleName(x.role)}${x.alive ? '' : '，已死'}）`;
  const mk = (key: string, x: Seat, lean: number, reason: string, truth = true, standard = false): Choice<number[]> => ({ key, label: lbl(x), value: [x.n], lean, reason, truth, standard });
  const out: Choice<number[]>[] = [];
  const info = pickOr(others.filter((x) => !isEvil(x) && ROLES[x.role].info), rng);
  if (info) out.push(mk('info', info, 0, `${roleName(info.role)}手上有信息，值得去聊，标准做法。`, true, true));
  const d = others.find((x) => isDemonSeat(s, x.n) && x.alive);
  if (d) out.push(mk('demon', d, 2, '直接指恶魔：他们聊多了好人可能识破，大帮善良。'));
  const m = pickOr(others.filter((x) => isEvil(x) && !isDemonSeat(s, x.n)), rng);
  if (m) out.push(mk('minion', m, 1, '指一个爪牙：好人有机会从他的说法里找出破绽，帮善良。'));
  const sick = pickOr(others.filter((x) => !isEvil(x) && malfunction(s, x.n)), rng);
  if (sick) out.push(mk('sick', sick, 1, `${roleName(sick.role)}的信息是坏的：让女祭司去帮他校准，帮善良。`));
  const plain = pickOr(others.filter((x) => !isEvil(x) && !ROLES[x.role].info && x.n !== info?.n), rng);
  if (plain) out.push(mk('plain', plain, -1, '指一个没什么信息的好人：这次帮助不大，帮邪恶。', !malfunction(s, actorN)));
  if (!out.some((c) => c.standard) && out.length) out[0] = { ...out[0], standard: true };
  return out;
}

/** 国王：一个还活着的角色 */
export function kingChoices(s: GameState, actorN: number, rng: Rng): Choice<RoleId>[] {
  const alive = s.seats.filter((x) => x.alive && x.n !== actorN && !x.traveller);
  const mk = (key: string, r: RoleId, lean: number, reason: string, truth: boolean, standard = false): Choice<RoleId> => ({ key, label: `给他看【${roleName(r)}】`, value: r, lean, reason, truth, standard });
  const out: Choice<RoleId>[] = [];
  if (!malfunction(s, actorN) && !mustLie(s, 'king')) {
    const m = pickOr(alive.filter((x) => teamOf(x.role) === 'minion'), rng);
    if (m) out.push(mk('minion', m.role, 0, '一个还活着的爪牙角色：好人知道要找它，标准做法。', true, true));
    const d = alive.find((x) => isDemonSeat(s, x.n));
    if (d) out.push(mk('demon', d.role, 1, '恶魔的角色：好人知道是哪种恶魔，帮善良。', true, !m));
    const g = pickOr(alive.filter((x) => !isEvil(x)), rng);
    if (g) out.push(mk('good', g.role, -1, '一个善良角色：信息用处不大，帮邪恶。', true));
    return out;
  }
  const fake = pickOr(notInPlay(s, ['townsfolk', 'outsider', 'minion']), rng);
  if (fake) out.push(mk('fake', fake, -1, '假信息：这个角色其实不在场。中毒的标准用法。', false, true));
  const t = pickOr(alive, rng);
  if (t) out.push(mk('true', t.role, 1, '中毒/醉酒也可以给真信息。帮善良。', true));
  return vortoxOnly(s, 'king', out);
}

/** 唱诗男孩：杀死国王的恶魔 */
export function choirboyChoices(s: GameState, actorN: number, rng: Rng): Choice<number[]>[] {
  const d = demonSeat(s);
  const out: Choice<number[]>[] = [];
  if (!d) return out;
  const mk = (key: string, n: number, lean: number, reason: string, truth: boolean, standard = false): Choice<number[]> => ({ key, label: `指向 ${seatName(n)}`, value: [n], lean, reason, truth, standard });
  if (!malfunction(s, actorN) && !mustLie(s, 'choirboy')) return [mk('demon', d.n, 0, '真实答案：恶魔。', true, true)];
  const g = pickOr(s.seats.filter((x) => x.alive && !isEvil(x) && x.n !== actorN), rng);
  if (g) out.push(mk('fake', g.n, -1, '假信息：指一名好人，好人会冤枉他。中毒的标准用法。', false, true));
  out.push(mk('true', d.n, 1, '中毒/醉酒也可以给真信息。帮善良。', true));
  return vortoxOnly(s, 'choirboy', out);
}

/** 农夫死了：谁变成新农夫（活着的善良玩家） */
export function farmerChoices(s: GameState, rng: Rng): Choice<number>[] {
  const good = s.seats.filter((x) => x.alive && !x.traveller && !isEvil(x) && x.role !== 'farmer');
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）变成农夫`;
  const out: Choice<number>[] = [];
  const mid = pickOr(good.filter((x) => teamOf(x.role) === 'townsfolk' && !ROLES[x.role].info), rng) ?? pickOr(good, rng);
  if (mid) out.push({ key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '一个没什么夜间信息的镇民换成农夫，影响不大，标准做法。' });
  const strong = [...good].filter((x) => ROLES[x.role].info && x.n !== mid?.n).sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  if (strong) out.push({ key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}的信息能力没了，帮邪恶。` });
  const outsider = pickOr(good.filter((x) => teamOf(x.role) === 'outsider'), rng);
  if (outsider) out.push({ key: 'out', label: lbl(outsider), value: outsider.n, lean: 1, truth: true, reason: `外来者的拖累没了，还多了一个农夫，帮善良。` });
  return out;
}

export type SeatsKind = 'steward' | 'knight' | 'noble' | 'highpriestess' | 'choirboy';
/** 每种"指几个人"的信息要指几个人 */
export const SEATS_COUNT: Record<SeatsKind, number> = { steward: 1, knight: 2, noble: 3, highpriestess: 1, choirboy: 1 };

/** 说书人手动指的人：真信息、规则允许的误导，还是假信息 */
export function seatsVerdict(s: GameState, kind: SeatsKind, seats: number[]): Verdict {
  const xs = seats.map((n) => seatOf(s, n));
  switch (kind) {
    case 'steward':
      return !isEvil(xs[0]) ? 'true' : xs[0].role === 'spy' ? 'twist' : 'false';
    case 'knight':
      return xs.every((x) => !isDemonSeat(s, x.n)) ? 'true' : 'false';
    case 'noble': {
      const evil = xs.filter((x) => isEvil(x)).length;
      if (evil === 1) return 'true';
      // 间谍可以被当成善良（少一个）、陌客等可以被当成邪恶（多一个）：能凑成正好 1 个才算合规
      const lo = evil - xs.filter((x) => x.role === 'spy').length;
      const hi = evil + xs.filter((x) => !!lookEvil(s, x)).length;
      return lo <= 1 && 1 <= hi ? 'twist' : 'false';
    }
    case 'choirboy':
      return xs.some((x) => isDemonSeat(s, x.n)) ? 'true' : 'false';
    default:
      return 'true';
  }
}

/* ---------------- 实验性角色：外来者 ---------------- */

/** 巡山人找到落难少女：她变成哪个不在场的镇民 */
export function huntsmanBecomeChoices(s: GameState, rng: Rng): Choice<RoleId>[] {
  const pool = notInPlay(s, 'townsfolk', ['huntsman']);
  const mk = (key: string, r: RoleId, lean: number, reason: string, standard = false): Choice<RoleId> => ({ key, label: `变成【${roleName(r)}】`, value: r, lean, reason, truth: true, standard });
  const out: Choice<RoleId>[] = [];
  const info = pickOr(pool.filter((r) => ROLES[r].info), rng);
  if (info) out.push(mk('info', info, 1, `${roleName(info)}有信息，好人多一个帮手，帮善良。`));
  const plain = pickOr(pool.filter((r) => !ROLES[r].info), rng);
  if (plain) out.push(mk('plain', plain, 0, '一个普通镇民，标准做法。', true));
  if (!out.some((c) => c.standard) && out.length) out[0] = { ...out[0], standard: true };
  return out;
}

/** 解谜大师猜完：告诉他谁（猜对 = 恶魔；猜错 = 别人，假信息） */
export function puzzleShowChoices(s: GameState, puzzleN: number, guess: number, rng: Rng): Choice<number>[] {
  const d = demonSeat(s);
  const right = guess === s.puzzleDrunk && !malfunction(s, puzzleN);
  const lbl = (n: number) => `告诉他 ${seatName(n)}`;
  if (right && d) return [{ key: 'demon', label: lbl(d.n), value: d.n, lean: 0, truth: true, standard: true, reason: '他猜对了：告诉他恶魔是谁。' }];
  const out: Choice<number>[] = [];
  const g = pickOr(s.seats.filter((x) => x.alive && !isEvil(x) && x.n !== puzzleN && x.n !== guess), rng);
  if (g) out.push({ key: 'good', label: lbl(g.n), value: g.n, lean: -1, truth: false, standard: true, reason: '猜错了：指一名好人，他会以为那是恶魔，帮邪恶。' });
  const m = pickOr(s.seats.filter((x) => x.alive && isEvil(x) && !isDemonSeat(s, x.n)), rng);
  if (m) out.push({ key: 'minion', label: lbl(m.n), value: m.n, lean: 1, truth: false, reason: '猜错了：指一个爪牙，好人追过去也不亏，帮善良。' });
  return out;
}

/* ---------------- 实验性角色：其他 ---------------- */

/** 村夫：他选的人是善良还是邪恶（value = 邪恶） */
export function viChoices(s: GameState, actorN: number, target: number): Choice<boolean>[] {
  const x = seatOf(s, target);
  const evil = isEvil(x) || s.fauxPaw === target;
  const twistable = x.role === 'spy' || !!lookEvil(s, x);
  const mk = (e: boolean, lean: number, reason: string, truth: boolean, extra: Partial<Choice<boolean>> = {}): Choice<boolean> => ({
    key: e ? 'evil' : 'good', label: e ? '拇指向下：邪恶' : '拇指向上：善良', value: e, lean, reason, truth, ...extra,
  });
  if (!malfunction(s, actorN) && !mustLie(s, 'villageidiot')) {
    const out = [mk(evil, twistable ? 1 : 0, s.fauxPaw === target ? '他被半兽人的能力当成邪恶。' : '真实答案。', true, { standard: !twistable })];
    if (twistable) out.push(mk(!evil, -1, '间谍、陌客、要糖小孩、被蛊雕选中的人可以被当成另一阵营（规则允许），帮邪恶。', true, { twist: true }));
    return out;
  }
  return vortoxOnly(s, 'villageidiot', [mk(evil, 1, '中毒/醉酒也可以给真答案。帮善良。', true), mk(!evil, evil ? -1 : 0, '假答案。中毒的标准用法。', false, { standard: true })]);
}

/** 军团：今晚死谁（说书人决定） */
export function legionChoices(s: GameState, rng: Rng): Choice<number | null>[] {
  const alive = s.seats.filter((x) => x.alive);
  const out: Choice<number | null>[] = [];
  const lg = pickOr(alive.filter((x) => x.role === 'legion'), rng);
  if (lg) out.push({ key: 'legion', label: `${seatName(lg.n)}（军团）死亡`, value: lg.n, lean: 0, truth: true, standard: true, reason: '大多数晚上杀一个军团：好人的推理空间不变，标准做法。' });
  out.push({ key: 'none', label: '今晚没人死', value: null, lean: 1, truth: true, reason: '平安夜：好人多一天时间，帮善良。' });
  const g = pickOr(alive.filter((x) => !isEvil(x)), rng);
  if (g) out.push({ key: 'good', label: `${seatName(g.n)}（${roleName(g.role)}）死亡`, value: g.n, lean: -2, truth: true, reason: '杀一个好人：好人本来就少，通常不公平，只在最后一晚用。' });
  return out;
}

/** 贞洁者被间谍提名、猎手射中陌客：要不要把他"当成"镇民/恶魔 */
export function twistChoices(kind: 'spyTownsfolk' | 'recluseDemon' | 'townsfolkNot'): Choice<boolean>[] {
  if (kind === 'townsfolkNot')
    return [
      { key: 'yes', label: '照常当他是镇民：他被处决', value: true, lean: -1, truth: true, standard: true, reason: '好人白白少一个人，帮邪恶。' },
      { key: 'no', label: '把他当作邪恶：什么都不发生', value: false, lean: 1, truth: true, twist: true, reason: '他活下来，帮善良。' },
    ];
  if (kind === 'spyTownsfolk')
    return [
      { key: 'yes', label: '把间谍当成镇民：他被处决', value: true, lean: 1, truth: true, twist: true, reason: '邪恶少一个爪牙，帮善良。' },
      { key: 'no', label: '不当成镇民：什么都不发生', value: false, lean: -1, truth: true, reason: '间谍活下来，帮邪恶。' },
    ];
  return [
    { key: 'yes', label: '把他当成恶魔：他死亡', value: true, lean: -1, truth: true, twist: true, reason: '好人白白少一个人，帮邪恶。' },
    { key: 'no', label: '不当成恶魔：什么都不发生', value: false, lean: 1, truth: true, reason: '他活下来，帮善良。' },
  ];
}
