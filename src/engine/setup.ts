import { FABLED, ROLES, isEvilTeam, isPuppet, roleName, type FabledId, type RoleId } from './roles';
import { newHb } from './homebrew';
import { balance, recommend, type Choice } from './balance';
import { actorFor, inPlay, isEvil, lilMonsta, notInPlay, scriptOf, scriptRolesOf, seatName } from './core';
import { SCRIPTS, type ScriptDef, type ScriptId } from './editions';
import { pick, sample, seeded, shuffle, type Rng } from './rng';
import { jinxLabel, jinxesIn, makeCustom, playableRange, unhandledClash } from './custom';
import type { GameState, Seat } from './types';

/** 官方人数表：镇民 / 外来者 / 爪牙 / 恶魔 */
export const DISTRIBUTION: Record<number, [number, number, number, number]> = {
  5: [3, 0, 1, 1],
  6: [3, 1, 1, 1],
  7: [5, 0, 1, 1],
  8: [5, 1, 1, 1],
  9: [5, 2, 1, 1],
  10: [7, 0, 2, 1],
  11: [7, 1, 2, 1],
  12: [7, 2, 2, 1],
  13: [9, 0, 3, 1],
  14: [9, 1, 3, 1],
  15: [9, 2, 3, 1],
};

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 15;

/** 首夜信息位（F4）：只在第一晚拿信息，之后没事做 */
export const F4: RoleId[] = ['washerwoman', 'librarian', 'investigator', 'chef'];
/** 随机配板时 F4 最多几个（至少留两个不在场，给邪恶假跳） */
export const MAX_F4 = 2;

/** 从候选镇民里挑 n 个，F4 不超过上限（已在场的 F4 也算） */
function pickTownsfolk(pool: RoleId[], n: number, f4Already: number, rng: Rng, cap = true): RoleId[] {
  const out: RoleId[] = [];
  let f = f4Already;
  for (const r of shuffle(pool, rng)) {
    if (out.length === n) break;
    if (cap && F4.includes(r)) {
      if (f >= MAX_F4) continue;
      f++;
    }
    out.push(r);
  }
  return out;
}

/** 会改外来者人数的镇民：配板增删镇民时不动它们，免得人数又变 */
const SETUP_TOWNS: RoleId[] = ['balloonist', 'alchemist'];

/** 固定剧本写 id，自由配板直接给角色表 */
export type ScriptRef = ScriptId | ScriptDef;
const defOf = (x: ScriptRef): ScriptDef => (typeof x === 'string' ? SCRIPTS[x] : x);

/** 炼金术士拿到的爪牙能力：剧本里不在场的爪牙 */
export function alchemistAbilityFor(script: ScriptRef, roles: RoleId[]): RoleId | null {
  if (!roles.includes('alchemist')) return null;
  return defOf(script).roles.find((r) => ROLES[r].team === 'minion' && !roles.includes(r)) ?? null;
}

/** 教父的能力在场（教父本人，或拿到教父能力的炼金术士）：外来者 ±1。alch = 说书人手动给炼金术士定的能力 */
export const godfatherMod = (script: ScriptRef, roles: RoleId[], alch?: RoleId | null) =>
  roles.includes('godfather') || roles.includes('headless') || (roles.includes('alchemist') && (alch !== undefined ? alch : alchemistAbilityFor(script, roles)) === 'godfather');

/** 按当前局面（含说书人手动换的炼金术士能力）判断教父的能力在不在场 */
export const godfatherModFor = (s: GameState) => godfatherMod(scriptOf(s), s.seats.map((x) => x.role), s.alchemistPicked ? s.alchemistAbility : undefined);

/** 外来者人数的修正：男爵 +2、气球驾驶员 +1、方古 +1、亡骨魔 −1、哨兵 ±1、教父 ±1。roles 要包含恶魔 */
const outsiderDelta = (roles: RoleId[], sentinelDelta: number, script: ScriptRef = 'tb', godfatherDelta = 1, alch?: RoleId | null, hermitDelta = 0) =>
  (roles.includes('baron') ? 2 : 0) + (roles.includes('balloonist') ? 1 : 0) + (roles.includes('fanggu') ? 1 : 0) - (roles.includes('vigormortis') ? 1 : 0) +
  (roles.includes('hypnotist') ? 1 : 0) + (roles.includes('bloodymary') ? 1 : 0) +
  sentinelDelta + (godfatherMod(script, roles, alch) ? godfatherDelta : 0) + (roles.includes('hermit') ? hermitDelta : 0);

export interface RandomSetup {
  /** 每个座位的角色（小怪宝时没有恶魔座位） */
  roles: RoleId[];
  demonChar: RoleId;
  /** 教父：外来者 +1 / −1 */
  godfatherDelta?: number;
  /** 隐士：外来者 0 / −1 */
  hermitDelta?: number;
}

export function randomSetup(script: ScriptRef, count: number, rng: Rng, sentinelDelta = 0): RandomSetup {
  const sc = defOf(script);
  const of = (t: string) => sc.roles.filter((r) => ROLES[r].team === t);
  const [t, o, m] = DISTRIBUTION[count];
  for (let tries = 0; ; tries++) {
    const demon = pick(of('demon'), rng);
    const lil = demon === 'lilmonsta';
    // 卡扎力：开局没有爪牙（第一晚由他指定）；堤丰之首：多一个爪牙
    // 海之子：没有爪牙，空出来的位置给外来者
    const mCount = demon === 'kazali' || demon === 'seaborn' ? 0 : m + (lil ? 1 : 0) + (demon === 'lordoftyphon' ? 1 : 0);
    const minions = sample(of('minion'), mCount, rng);
    // 泰坦配板时占一个爪牙的位置
    if (minions.length && of('outsider').includes('titan') && rng() < 0.3) minions[0] = 'titan';
    let towns = pickTownsfolk(of('townsfolk'), t + (demon === 'kazali' ? m : 0), 0, rng, !!sc.f4Cap);
    const outs = of('outsider').filter((r) => r !== 'titan');
    // 教父：本来没有外来者就只能 +1
    const gfd = o === 0 || rng() < 0.5 ? 1 : -1;
    const hd = rng() < 0.5 ? 0 : -1;
    const outCount = Math.max(0, Math.min(outs.length, o + (demon === 'seaborn' ? m : 0) + outsiderDelta([...towns, ...minions, demon], sentinelDelta, script, gfd, undefined, hd)));
    const tFinal = count - minions.length - (lil ? 0 : 1) - outCount;
    if (tFinal < 1 && tries < 50) continue;
    // 多了就去掉几个（保留气球驾驶员/炼金术士），少了就补（不再补它们，免得外来者人数又变）
    while (towns.length > tFinal) {
      const drop = pick(towns.filter((r) => !SETUP_TOWNS.includes(r)), rng);
      towns = towns.filter((r) => r !== drop);
    }
    if (towns.length < tFinal) {
      const f4 = towns.filter((r) => F4.includes(r)).length;
      const more = pickTownsfolk(of('townsfolk').filter((r) => !towns.includes(r) && !SETUP_TOWNS.includes(r)), tFinal - towns.length, f4, rng, !!sc.f4Cap);
      towns = [...towns, ...more];
    }
    let roles = [...towns, ...sample(outs, outCount, rng), ...minions, ...(lil ? [] : [demon])];
    let demonChar: RoleId = demon;
    const goodPool = (not: RoleId[]) => [...of('townsfolk'), ...of('outsider')].filter((r) => !not.includes(r) && r !== 'drunk' && r !== 'lunatic');
    // 军团：大部分玩家是军团，好人只有"爪牙数 + 1"个
    if (demon === 'legion') {
      const good = shuffle(roles.filter((r) => ROLES[r].team === 'townsfolk' || ROLES[r].team === 'outsider'), rng).slice(0, m + 1);
      roles = [...good, ...Array<RoleId>(count - good.length).fill('legion')];
    }
    // 召唤师：开局没有恶魔，多一个镇民
    if (roles.includes('summoner')) {
      const extra = shuffle(goodPool(roles).filter((r) => ROLES[r].team === 'townsfolk'), rng)[0];
      roles = roles.filter((r) => ROLES[r].team !== 'demon');
      if (extra) roles.push(extra);
      demonChar = 'summoner';
    }
    // 无神论者：没有邪恶角色
    if (roles.includes('atheist')) {
      const evil = roles.filter((r) => isEvilTeam(ROLES[r].team));
      const fill = shuffle(goodPool(roles), rng).slice(0, evil.length);
      roles = [...roles.filter((r) => !isEvilTeam(ROLES[r].team)), ...fill];
      demonChar = 'atheist';
    }
    // 村夫：再加 0–2 个（替换别的镇民）
    if (roles.includes('villageidiot')) {
      const extra = Math.floor(rng() * 3);
      for (let k = 0; k < extra; k++) {
        const i = roles.findIndex((r) => ROLES[r].team === 'townsfolk' && r !== 'villageidiot' && !SETUP_TOWNS.includes(r));
        if (i >= 0) roles[i] = 'villageidiot';
      }
    }
    roles = withRequired(roles, rng);
    // 自由配板：网页没做的相克不让同时上场
    // 召唤师局、无神论者局开局没有恶魔，只看真正上场的角色；小怪宝没人扮演，要单独算上
    if (sc.id === 'custom' && unhandledClash(lil ? [...roles, demon] : roles) && tries < 50) continue;
    if (roles.length === count || tries >= 50) return { roles, demonChar, godfatherDelta: gfd, hermitDelta: hd };
  }
}

export interface BoardRisk {
  /** 网页还没做的相克条数 */
  unhandled: number;
  /** 为了避开相克，几乎上不了场的角色 */
  rare: RoleId[];
  /** 随机试配了几局 */
  tries: number;
  /** 牵扯相克最多的角色 */
  hot: { role: RoleId; n: number }[];
}

/** 自由配板：相克太多、或者有角色因为要避开相克几乎上不了场时，提醒说书人这个板子可能有问题 */
export function boardRisk(roles: RoleId[]): BoardRisk | null {
  const range = playableRange(roles);
  const bad = jinxesIn(roles).filter((j) => !j.handled);
  if (!range || !bad.length) return null;
  const def = makeCustom('', roles);
  const rng = seeded(7);
  const seen = new Map<RoleId, number>();
  let tries = 0;
  for (const c of new Set([range[0], Math.round((range[0] + range[1]) / 2), range[1]]))
    for (let i = 0; i < 100; i++, tries++) {
      const x = randomSetup(def, c, rng);
      for (const r of new Set([...x.roles, x.demonChar])) seen.set(r, (seen.get(r) ?? 0) + 1);
    }
  const jinxed = [...new Set(bad.flatMap((j) => [j.a, j.b]))];
  const rare = jinxed.filter((r) => (seen.get(r) ?? 0) < tries * 0.03);
  if (bad.length < 6 && !rare.length) return null;
  const hot = jinxed
    .map((r) => ({ role: r, n: bad.filter((j) => j.a === r || j.b === r).length }))
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3);
  return { unhandled: bad.length, rare, tries, hot };
}

/** 暗流涌动的旧接口：只要角色列表 */
export const randomRoles = (count: number, rng: Rng) => randomSetup('tb', count, rng).roles;

/** 一定要一起上场的角色：唱诗男孩 → 国王，巡山人 → 落难少女（都是拿掉一个普通镇民换进来，落难少女因此多一个外来者） */
const REQUIRES: Partial<Record<RoleId, RoleId>> = { choirboy: 'king', huntsman: 'damsel' };
const PAIRED = new Set<RoleId>([...Object.keys(REQUIRES), ...Object.values(REQUIRES)] as RoleId[]);

export function withRequired(roles: RoleId[], rng: Rng): RoleId[] {
  const out = [...roles];
  for (const [who, need] of Object.entries(REQUIRES) as [RoleId, RoleId][]) {
    if (!out.includes(who) || out.includes(need)) continue;
    const idx = out.map((_, i) => i).filter((i) => ROLES[out[i]].team === 'townsfolk' && !PAIRED.has(out[i]) && !SETUP_TOWNS.includes(out[i]));
    if (idx.length) out[pick(idx, rng)] = need;
  }
  return out;
}

export const rolesWeight = (roles: RoleId[]) => roles.reduce((a, r) => a + ROLES[r].weight, 0);

const setupWeight = (x: RandomSetup) => rolesWeight(x.roles) + (x.roles.includes(x.demonChar) ? 0 : ROLES[x.demonChar].weight);

const statsCache: Record<string, { mean: number; sd: number }> = {};
function stats(script: ScriptRef, count: number) {
  const sc = defOf(script);
  // 自由配板的角色表会变：按角色表记缓存
  const key = `${sc.id === 'custom' ? sc.roles.join(',') : sc.id}:${count}`;
  if (!statsCache[key]) {
    const rng = seeded(1000 + count + sc.id.length * 97);
    const all = Array.from({ length: 800 }, () => randomSetup(script, count, rng));
    // 无神论者局（全员善良）不算进"平均"：不然它一多，正常的局全被算成偏邪恶，推荐反而老挑无神论者局
    const normal = all.filter((x) => x.demonChar !== 'atheist');
    const xs = (normal.length >= 100 ? normal : all).map(setupWeight);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length) || 1;
    statsCache[key] = { mean, sd };
  }
  return statsCache[key];
}

/** 配板强度标准分：0 = 平均，正数偏善良 */
export function setupZ(roles: RoleId[], count: number, script: ScriptRef = 'tb', demonChar: RoleId = 'imp'): number {
  const { mean, sd } = stats(script, count);
  return (setupWeight({ roles, demonChar }) - mean) / sd;
}

/**
 * 一键生成：先随机定一个"这次一定出场"的角色，再在含它的组合里挑最均衡的。
 * 这样剧本上每个角色都有机会出场（像教父、男爵这种怎么配都不太均衡的角色，也会偶尔出现，配板会标"偏X"）。
 */
export function balancedSetup(script: ScriptRef, count: number, rng: Rng, sentinelDelta = 0): RandomSetup {
  const z = (x: RandomSetup) => Math.abs(setupZ(x.roles, count, script, x.demonChar));
  const anchor = pick(defOf(script).roles, rng);
  const has = (x: RandomSetup) => x.roles.includes(anchor) || x.demonChar === anchor;
  // 无神论者局（全员善良）只在这次定的就是无神论者时才出，不然镇民一多，一半的局都会是它
  const odd = (x: RandomSetup) => x.demonChar === 'atheist' && anchor !== 'atheist';
  let best: RandomSetup | null = null;
  let bestZ = Infinity;
  for (let i = 0; i < 600 && bestZ > 0.5; i++) {
    const r = randomSetup(script, count, rng, sentinelDelta);
    if (!has(r) || odd(r)) continue;
    const rz = z(r);
    if (rz < bestZ) {
      best = r;
      bestZ = rz;
    }
  }
  // 含这个角色怎么配都不均衡（例如 5 人局的男爵）：一半机会照样用，一半换回最均衡的，免得太常见
  if (best && (bestZ < 0.8 || rng() < 0.5)) return best;
  // 这个人数下放不进这个角色：不指定角色，直接挑最均衡的
  best = randomSetup(script, count, rng, sentinelDelta);
  bestZ = odd(best) ? Infinity : z(best);
  for (let i = 0; i < 300 && bestZ > 0.5; i++) {
    const r = randomSetup(script, count, rng, sentinelDelta);
    if (odd(r)) continue;
    const rz = z(r);
    if (rz < bestZ) {
      best = r;
      bestZ = rz;
    }
  }
  return best;
}

export const balancedRoles = (count: number, rng: Rng) => balancedSetup('tb', count, rng).roles;

/** 配板强度的原因（一两句大白话）。roles 里包含恶魔角色 */
export function setupReasons(roles: RoleId[]): string[] {
  const out: string[] = [];
  const has = (r: RoleId) => roles.includes(r);
  if (has('poisoner') && has('drunk')) out.push('投毒者 + 酒鬼：信息会很乱，偏邪恶');
  else if (has('poisoner')) out.push('有投毒者：信息可能被污染');
  else if (has('drunk')) out.push('有酒鬼：有一个镇民的信息是假的');
  if (has('spy')) out.push('有间谍：邪恶方能看到全部身份');
  if (has('scarletwoman')) out.push('有红唇女郎：恶魔死了可能还能接任');
  if (has('empath') && has('fortuneteller')) out.push('共情者 + 占卜师：好人每晚都有信息，偏善良');
  if (has('monk') && has('soldier')) out.push('僧侣 + 士兵：恶魔不好杀人，偏善良');
  if (has('saint')) out.push('有圣徒：误杀他好人直接输');
  if (has('vortox')) out.push('有涡流：所有镇民的信息都是假的，而且每天必须处决人');
  if (has('lilmonsta')) out.push('小怪宝：没人扮演恶魔，邪恶多一个爪牙，每晚由你定谁死');
  if (has('leviathan')) out.push('利维坦：晚上不杀人，但好人最多只能误杀一次，撑到第 5 天结束也算邪恶赢');
  if (has('widow')) out.push('有寡妇：开局就有一人一直中毒');
  if (has('savant') && has('balloonist')) out.push('博学者 + 气球驾驶员：好人每天都有信息，偏善良');
  if (has('zombuul')) out.push('僵怖：第一次死是假死，白天有人死的晚上不杀人');
  if (has('tealady') && has('fool')) out.push('茶艺师 + 弄臣：好人很难死，偏善良');
  if (has('godfather')) out.push('有教父：外来者死亡当晚他会杀人');
  if (has('alhadikhia')) out.push('哈迪寂亚：每晚点三个人自己决定生死，死人也可能复活');
  if (has('marionette')) out.push('有提线木偶：坐在恶魔旁边的"好人"其实是爪牙');
  if (has('doll')) out.push('有玩偶：坐在恶魔旁边的"好人"其实是爪牙');
  if (has('seaborn')) out.push('海之子：没有爪牙，空出的位置都是外来者');
  if (has('titan')) out.push('有泰坦：他占一个爪牙的位置，第一晚变成邪恶');
  if (has('bountyhunter')) out.push('有赏金猎人：有一名镇民是邪恶的');
  if (has('harpy')) out.push('有鹰身女妖：每天逼一个人疯狂指认别人，做不到可能死');
  if (has('shabaloth')) out.push('沙巴洛斯：每晚杀两个人，但可能吐出一个复活');
  if (has('po')) out.push('珀：可以一晚不杀人，下一晚杀三个');
  if (has('pukka')) out.push('普卡：每晚下毒，被毒的人第二晚才死');
  if (has('mastermind')) out.push('有主谋：恶魔被处决后还要再玩一天');
  if (has('sailor') && has('innkeeper')) out.push('水手 + 旅店老板：好人很难被杀，偏善良');
  if (has('goon')) out.push('有莽夫：谁先用能力选他，谁就醉酒，他还会变成那人的阵营');
  if (has('nodashii')) out.push('诺-达鲺：恶魔左右最近的两个镇民一直中毒');
  if (has('vigormortis')) out.push('亡骨魔：少一个外来者；被他杀死的爪牙照样有能力');
  if (has('fanggu')) out.push('方古：多一个外来者；第一次杀外来者时，外来者变成新恶魔');
  if (has('eviltwin')) out.push('有镜像双子：双子都活着时好人赢不了，处决了善良的双子邪恶直接赢');
  if (has('pithag')) out.push('有麻脸巫婆：每晚给人换角色，可能造出新恶魔');
  if (has('witch')) out.push('有女巫：被诅咒的人提名就会死');
  if (has('mathematician')) out.push('有数学家：每晚知道有几个能力没正常生效，中毒醉酒容易被发现，偏善良');
  // 会改人数的角色（[外来者 +1] 这类）：写出来，免得和上一页的人数表对不上
  for (const r of [...new Set(roles)]) {
    const m = /\[([^\]]*(外来者|镇民|爪牙)[^\]]*)\]/.exec(ROLES[r].ability);
    if (m && !out.some((l) => l.includes(roleName(r)))) out.push(`${roleName(r)}：${m[1]}（所以人数和标准配置不一样）`);
  }
  for (const j of jinxesIn(roles))
    if (!j.handled) out.push(`${jinxLabel(j)} 相克，网页没做这条规则：${j.text}建议换掉其中一个，或者你自己处理。`);
  const f4 = roles.filter((r) => F4.includes(r)).length;
  if (f4 > MAX_F4) out.push(`首夜信息位（洗衣妇/图书管理员/调查员/厨师）有 ${f4} 个：第一晚过后这几个人没事做，邪恶也少了可以假跳的身份`);
  return out;
}

export function newGame(): GameState {
  return {
    v: 1,
    script: 'tb',
    phase: 'setup',
    setupStep: 'script',
    count: 0,
    seats: [],
    demonChar: null,
    fabled: [],
    sentinelDelta: 0,
    drunkFake: null,
    lunaticFake: null,
    amnesiacAbility: null,
    gained: {},
    cannibalPoisoned: false,
    pixieRole: null,
    pixieResolved: false,
    widowPoison: null,
    widowInformed: null,
    fearTarget: null,
    fearAnnounce: false,
    fearNominated: null,
    babysitter: null,
    babysitterLocked: false,
    balloonShown: [],
    klutzResolved: false,
    savantDay: 0,
    duchessVisitors: [],
    goodExecutions: 0,
    voteMods: {},
    noms: [],
    gunslingerDay: 0,
    alchemistAbility: null,
    alchemistPicked: false,
    godfatherDelta: 1,
    zombuulFake: false,
    advocate: null,
    exorcistPick: null,
    demonVotedDay: 0,
    marionetteFake: null,
    harpy: null,
    bountyKnown: [],
    sweetheartDrunk: null,
    sweetheartResolved: false,
    barberResolved: false,
    stAbility: null,
    plagueResolved: false,
    stPoison: null,
    bansheeActive: null,
    alsaahirDay: 0,
    tempDrunk: [],
    hb: newHb(),
    grandchild: null,
    pukkaPoison: null,
    shabalothLast: [],
    shabalothNight: 0,
    poCharged: false,
    gossipTrueDay: 0,
    moonchildPick: null,
    moonchildResolved: false,
    mastermindDay: 0,
    abnormal: [],
    minionNominatedDay: 0,
    juggler: null,
    witchCurse: null,
    cereMad: null,
    twin: null,
    snakePoisoned: [],
    philoDrunk: null,
    fangguJumped: false,
    vigor: [],
    roleSince: {},
    preached: [],
    princessNight: 0,
    poppyResolved: false,
    damselGuessed: false,
    puzzleDrunk: null,
    puzzleGuessed: false,
    qutlerMaster: null,
    hatterResolved: false,
    psychoDay: 0,
    mezeWord: '',
    mezeTarget: null,
    mezeUsed: false,
    boffinAbility: null,
    xaanNight: 0,
    boomPending: false,
    lleechHost: null,
    yaggaPhrase: '',
    yaggaSaid: { day: 0, count: 0 },
    viDrunk: null,
    fauxPaw: null,
    summonDone: false,
    hermitDelta: 0,
    baristaPick: null,
    butcherDay: 0,
    cackleSafe: null,
    gnomeAmigo: null,
    boneRegain: null,
    doomUsed: [],
    fiddlerUsed: false,
    stormRole: null,
    bluffs: [],
    redHerring: null,
    setupZ: 0,
    dealIndex: 0,
    night: 0,
    ns: null,
    poison: null,
    butlerMaster: null,
    pendingNewDemon: null,
    executed: undefined,
    lastExecution: null,
    winner: null,
    winReason: '',
    exposure: {},
    infoTrue: 0,
    infoFalse: 0,
    log: [],
    style: 'simple',
  };
}

function seatsFrom(roles: RoleId[]): Seat[] {
  return roles.map((r, i) => ({ n: i + 1, role: r, startRole: r, alive: true }));
}

/** 自由配板：用说书人挑的角色表开局 */
export function setCustomScript(s: GameState, def: ScriptDef) {
  s.script = 'custom';
  s.custom = def;
  s.fabled = [];
  s.sentinelDelta = 0;
  s.setupStep = 'count';
}

export function setScript(s: GameState, script: ScriptId) {
  s.script = script;
  delete s.custom;
  s.fabled = [];
  s.sentinelDelta = 0;
  s.setupStep = 'count';
}

/** 重新配板时保留已经加进来的旅行者 */
function withTravellers(s: GameState, seats: Seat[]): Seat[] {
  const tr = s.seats.filter((x) => x.traveller);
  for (const t of tr) if (t.traveller!.after <= 100 && t.traveller!.after > seats.length) t.traveller!.after = seats.length;
  return [...seats, ...tr];
}

function applySetup(s: GameState, x: RandomSetup, rng: Rng) {
  s.seats = withTravellers(s, seatsFrom(shuffle(x.roles, rng)));
  s.demonChar = x.demonChar;
  s.godfatherDelta = x.godfatherDelta ?? 1;
  s.hermitDelta = x.hermitDelta ?? 0;
  s.alchemistPicked = false;
  refreshSetup(s, rng);
}

/** 说书人给炼金术士换一个爪牙能力（默认是不在场的那个） */
export function setAlchemistAbility(s: GameState, r: RoleId, rng: Rng) {
  s.alchemistAbility = r;
  s.alchemistPicked = true;
  normalize(s, rng);
  refreshSetup(s, rng);
}

export function alchemistChoices(s: GameState): Choice<RoleId>[] {
  const roles = s.seats.map((x) => x.role);
  const auto = alchemistAbilityFor(scriptOf(s), roles.includes('alchemist') ? roles : [...roles, 'alchemist']);
  return scriptRolesOf(s, 'minion').map((r): Choice<RoleId> =>
    r === auto
      ? { key: r, label: roleName(r), value: r, lean: 0, truth: true, standard: true, reason: `标准做法：剧本里不在场的爪牙。${ROLES[r].ability}` }
      : { key: r, label: roleName(r), value: r, lean: 1, truth: true, reason: `和在场的爪牙重复：好人也拥有这个能力，帮善良。${ROLES[r].ability}` },
  );
}

/** 选好人数后：生成均衡组合、随机落座、填好推荐的特殊设置 */
export function setCount(s: GameState, count: number, rng: Rng) {
  s.count = count;
  s.setupStep = 'roles';
  applySetup(s, balancedSetup(scriptOf(s), count, rng, s.sentinelDelta), rng);
}

export function rerollRoles(s: GameState, rng: Rng) {
  applySetup(s, balancedSetup(scriptOf(s), s.count, rng, s.sentinelDelta), rng);
}

/** 把某个座位换成同阵营的另一个角色；人数修正（男爵、气球驾驶员）自动调整 */
export function replaceRole(s: GameState, n: number, to: RoleId, rng: Rng) {
  const st = s.seats[n - 1];
  if (st.role === to || inPlay(s, to)) return;
  st.role = st.startRole = to;
  // 唱诗男孩要国王：换一个普通镇民
  const need = withRequired(s.seats.map((x) => x.role), rng);
  s.seats.forEach((x, i) => {
    if (i < need.length && x.role !== need[i] && x.n !== n) x.role = x.startRole = need[i];
  });
  if (ROLES[to].team === 'demon') s.demonChar = to;
  normalize(s, rng, n);
  refreshSetup(s, rng);
}

/** 换恶魔：小怪宝没有座位，要在恶魔座位和爪牙座位之间转换 */
export function replaceDemon(s: GameState, to: RoleId, rng: Rng) {
  const from = s.demonChar;
  if (!from || from === to) return;
  if (from === 'lilmonsta') {
    const m = pick(s.seats.filter((x) => ROLES[x.role].team === 'minion'), rng);
    m.role = m.startRole = to;
  } else {
    const d = s.seats.find((x) => x.role === from)!;
    const r = to === 'lilmonsta' ? pick(notInPlay(s, 'minion'), rng) : to;
    d.role = d.startRole = r;
  }
  s.demonChar = to;
  normalize(s, rng);
  refreshSetup(s, rng);
}

/** 让外来者人数符合人数表 + 修正（男爵、气球驾驶员、哨兵） */
function normalize(s: GameState, rng: Rng, keep?: number) {
  const sc = scriptOf(s);
  const [, o] = DISTRIBUTION[s.count];
  const roles = s.seats.map((x) => x.role);
  // 本来没有外来者时教父只能 +1
  if (o === 0) s.godfatherDelta = 1;
  const alch = s.alchemistPicked ? s.alchemistAbility : undefined;
  const seaborn = roles.includes('seaborn') ? DISTRIBUTION[s.count][2] : 0;
  const target = Math.max(0, Math.min(scriptRolesOf(s, 'outsider').filter((r) => r !== 'titan').length, o + seaborn + outsiderDelta([...roles, ...(s.demonChar ? [s.demonChar] : [])], s.sentinelDelta, scriptOf(s), s.godfatherDelta, alch, s.hermitDelta)));
  // 泰坦配板时算爪牙
  const team = (x: Seat) => (x.role === 'titan' ? 'minion' : ROLES[x.role].team);
  // 巡山人带进来的落难少女是拿掉一个镇民换的：允许多一个外来者，也不把她换走
  const damsel = roles.includes('huntsman') && roles.includes('damsel');
  for (let guard = 0; guard < 6; guard++) {
    const outs = s.seats.filter((x) => team(x) === 'outsider');
    if (outs.length > target + (damsel ? 1 : 0)) {
      const v = pick(outs.filter((x) => x.n !== keep && !(damsel && x.role === 'damsel')), rng);
      const f4 = s.seats.filter((x) => F4.includes(x.role)).length;
      const r = pickTownsfolk(notInPlay(s, 'townsfolk').filter((x) => !SETUP_TOWNS.includes(x)), 1, f4, rng, !!sc.f4Cap)[0];
      if (!v || !r) break;
      v.role = v.startRole = r;
    } else if (outs.length < target) {
      const v = pick(s.seats.filter((x) => team(x) === 'townsfolk' && x.n !== keep && !SETUP_TOWNS.includes(x.role)), rng);
      const r = pick(notInPlay(s, 'outsider', ['titan']), rng);
      if (!v || !r) break;
      v.role = v.startRole = r;
    } else break;
  }
}

export function toggleFabled(s: GameState, f: FabledId, on: boolean, rng: Rng) {
  s.fabled = on ? [...new Set([...s.fabled, f])] : s.fabled.filter((x) => x !== f);
  if (f === 'sentinel') {
    const cs = sentinelChoices(s);
    s.sentinelDelta = on ? cs[recommend(cs, balance(s).score, rng)].value : 0;
    normalize(s, rng);
    refreshSetup(s, rng);
  }
}

export function setSentinelDelta(s: GameState, d: number, rng: Rng) {
  s.sentinelDelta = d;
  normalize(s, rng);
  refreshSetup(s, rng);
}

/** 外来者修正改了（隐士）：重新调外来者人数 */
export function normalizeOutsiders(s: GameState, rng: Rng) {
  normalize(s, rng);
  refreshSetup(s, rng);
}

export function setGodfatherDelta(s: GameState, d: number, rng: Rng) {
  s.godfatherDelta = d;
  normalize(s, rng);
  refreshSetup(s, rng);
}

/** 教父：外来者 +1 / −1（本来没有外来者时只能 +1） */
export function godfatherChoices(s: GameState): Choice<number>[] {
  const gf = godfatherMod(scriptOf(s), s.seats.map((x) => x.role).filter((r) => r !== 'headless'), s.alchemistPicked ? s.alchemistAbility : undefined);
  const out: Choice<number>[] = [
    { key: 'plus', label: '外来者 +1', value: 1, lean: -1, truth: true, standard: true, reason: gf ? '多一个外来者、少一个镇民，外来者死了教父才能杀人，帮邪恶。' : '多一个外来者、少一个镇民，好人的能力少了，帮邪恶。' },
  ];
  if (DISTRIBUTION[s.count][1] > 0)
    out.push({ key: 'minus', label: '外来者 −1', value: -1, lean: 1, truth: true, reason: gf ? '少一个外来者、多一个镇民，教父更难杀人，帮善良。' : '少一个外来者、多一个镇民，帮善良。' });
  return out;
}

/** 交换两个座位上的角色 */
export function swapSeats(s: GameState, a: number, b: number, rng: Rng) {
  const A = s.seats[a - 1];
  const B = s.seats[b - 1];
  [A.role, B.role] = [B.role, A.role];
  A.startRole = A.role;
  B.startRole = B.role;
  refreshSeating(s, rng);
}

export function shuffleSeats(s: GameState, rng: Rng) {
  const roles = shuffle(s.seats.filter((x) => !x.traveller).map((x) => x.role), rng);
  s.seats = withTravellers(s, seatsFrom(roles));
  refreshSeating(s, rng);
}

/** 提线木偶必须和恶魔相邻：不相邻就和恶魔下一位换角色 */
export function fixMarionette(s: GameState) {
  const m = s.seats.find((x) => isPuppet(x.role));
  const d = s.seats.find((x) => !x.traveller && ROLES[x.role].team === 'demon');
  if (!m || !d) return;
  const N = s.count;
  if ((m.n - d.n + N) % N === 1 || (d.n - m.n + N) % N === 1) return;
  const next = s.seats[d.n % N];
  [m.role, next.role] = [next.role, m.role];
  m.startRole = m.role;
  next.startRole = next.role;
}

/** 堤丰之首：所有邪恶玩家挨着坐成一排，恶魔在中间（爪牙左右交替排开） */
export function fixTyphon(s: GameState) {
  const d = s.seats.find((x) => !x.traveller && x.role === 'lordoftyphon');
  if (!d) return;
  const N = s.count;
  const minions = s.seats.filter((x) => !x.traveller && ROLES[x.role].team === 'minion');
  // 目标座位：d 两边交替 +1、-1、+2、-2……
  const targets: number[] = [];
  for (let k = 1; targets.length < minions.length; k++) {
    targets.push(((d.n - 1 + k) % N) + 1);
    if (targets.length < minions.length) targets.push(((d.n - 1 - k + N * 2) % N) + 1);
  }
  for (const tgt of targets) {
    const cur = s.seats[tgt - 1];
    if (ROLES[cur.role].team === 'minion') continue;
    const m = s.seats.find((x) => !x.traveller && ROLES[x.role].team === 'minion' && !targets.includes(x.n));
    if (!m) break;
    [m.role, cur.role] = [cur.role, m.role];
    m.startRole = m.role;
    cur.startRole = cur.role;
  }
}

/** 座位变了：提线木偶归位、重选邪恶镇民、占卜干扰项和镜像双子的双子 */
function refreshSeating(s: GameState, rng: Rng) {
  fixMarionette(s);
  fixTyphon(s);
  refreshEvilTownsfolk(s, rng);
  refreshRedHerring(s, rng);
  refreshTwin(s, rng);
}

/** 镜像双子在场：选一名善良玩家当他的双子 */
function refreshTwin(s: GameState, rng: Rng) {
  const cs = twinChoices(s, rng);
  s.twin = cs.length ? cs[recommend(cs, balance(s).score, rng)].value : null;
}

export function twinChoices(s: GameState, rng: Rng): Choice<number>[] {
  if (!s.seats.some((x) => x.role === 'eviltwin')) return [];
  const good = s.seats.filter((x) => !x.traveller && !isEvil(x));
  if (!good.length) return [];
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）`;
  const strong = [...good].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  // 标准做法挑一名镇民：外来者当双子容易分辨（下面单独作为帮善良的选项）
  const towns = good.filter((x) => x.n !== strong.n && ROLES[x.role].team === 'townsfolk');
  const mid = towns.length ? pick(towns, rng) : good.length > 1 ? pick(good.filter((x) => x.n !== strong.n), rng) : strong;
  const out: Choice<number>[] = [{ key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便一名善良玩家，标准做法。' }];
  if (strong.n !== mid.n)
    out.push({ key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}能力强：两人都说自己是${roleName(strong.role)}时，好人不敢轻易处决，帮邪恶。` });
  const outsider = good.find((x) => ROLES[x.role].team === 'outsider' && x.n !== mid.n && x.n !== strong.n);
  if (outsider)
    out.push({ key: 'out', label: lbl(outsider), value: outsider.n, lean: 1, truth: true, reason: '外来者当双子：他能说的信息少，容易分辨谁是镜像双子，帮善良。' });
  return out;
}

export function setTwin(s: GameState, n: number) {
  s.twin = n;
}

/** 角色变了以后重新算配板强度和各项推荐 */
export function refreshSetup(s: GameState, rng: Rng) {
  fixMarionette(s);
  fixTyphon(s);
  s.setupZ = setupZ(s.seats.map((x) => x.role), s.count, scriptOf(s), s.demonChar ?? 'imp');
  const score = balance(s).score;
  const df = drunkFakeChoices(s);
  s.drunkFake = df.length ? df[recommend(df, score, rng)].value : null;
  const mf = marionetteFakeChoices(s);
  s.marionetteFake = mf.length ? mf[recommend(mf, score, rng)].value : null;
  // 以为自己是炼金术士的酒鬼也会被告知一个爪牙能力
  const roles = s.seats.map((x) => x.role);
  // 说书人手动换过且炼金术士还在场，就保留他的选择
  const hasAlch = roles.includes('alchemist') || s.drunkFake === 'alchemist';
  if (!s.alchemistPicked || !hasAlch) {
    s.alchemistPicked = false;
    s.alchemistAbility = alchemistAbilityFor(scriptOf(s), s.drunkFake === 'alchemist' ? [...roles, 'alchemist'] : roles);
  }
  // 疯子看到在场的恶魔；小怪宝时给他看剧本上别的恶魔（没有就小恶魔）
  s.lunaticFake = inPlay(s, 'lunatic')
    ? lilMonsta(s)
      ? (scriptRolesOf(s, 'demon').find((r) => r !== 'lilmonsta') ?? 'imp')
      : s.demonChar && ROLES[s.demonChar].team === 'demon'
        ? s.demonChar
        : (scriptRolesOf(s, 'demon')[0] ?? 'imp')
    : null;
  const am = amnesiacChoices(s);
  s.amnesiacAbility = am.length ? am[recommend(am, score, rng)].value : null;
  // 5–6 人局官方规则：恶魔没有伪装
  const bl = s.count >= 7 ? bluffChoices(s, rng) : [];
  s.bluffs = bl.length ? bl[recommend(bl, score, rng)].value : [];
  refreshEvilTownsfolk(s, rng);
  refreshRedHerring(s, rng);
  refreshTwin(s, rng);
  const pz = puzzleDrunkChoices(s, rng);
  s.puzzleDrunk = pz.length ? pz[recommend(pz, balance(s).score, rng)].value : null;
  const bf = boffinChoices(s, rng);
  s.boffinAbility = bf.length ? bf[recommend(bf, balance(s).score, rng)].value : null;
  // 限：开局有几个外来者就在第几夜下毒
  s.xaanNight = s.seats.some((x) => x.role === 'xaan') ? s.seats.filter((x) => !x.traveller && ROLES[x.role].team === 'outsider').length : 0;
  if (s.seats.some((x) => x.role === 'mezepheles') && !s.mezeWord) s.mezeWord = pick(MEZE_WORDS, rng);
  if (s.demonChar === 'yaggababble' && !s.yaggaPhrase) s.yaggaPhrase = pick(YAGGA_PHRASES, rng);
  // 村夫不止一个：多出来的里有一个整局醉酒
  const vis = s.seats.filter((x) => x.role === 'villageidiot');
  s.viDrunk = vis.length >= 2 ? pick(vis, rng).n : null;
  const fp = fauxPawChoices(s, rng);
  s.fauxPaw = fp.length ? fp[recommend(fp, balance(s).score, rng)].value : null;
}

/** 半兽人：哪个善良玩家被当成邪恶 */
export function fauxPawChoices(s: GameState, rng: Rng): Choice<number>[] {
  if (!s.seats.some((x) => x.role === 'lycanthrope')) return [];
  const good = s.seats.filter((x) => !x.traveller && !isEvil(x) && x.role !== 'lycanthrope');
  if (!good.length) return [];
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）`;
  const strong = [...good].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  const mid = good.length > 1 ? pick(good.filter((x) => x.n !== strong.n), rng) : strong;
  const out: Choice<number>[] = [{ key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便一名善良玩家，标准做法。' }];
  if (strong.n !== mid.n) out.push({ key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}被当成邪恶，好人会怀疑一个得力的人，帮邪恶。` });
  return out;
}

/** 牙噶巴卜的秘密短语：平常说话会用到的 */
export const YAGGA_PHRASES = ['说实话', '我觉得有道理', '这事有点怪', '我们想一想', '好问题', '我不太确定', '有可能', '我同意'];

/** 灵言师的秘密词：平时不会随口说出来的词 */
export const MEZE_WORDS = ['蒲公英', '棉花糖', '灯塔', '企鹅', '风铃', '火烈鸟', '万花筒', '橡皮鸭', '仙人掌', '热气球', '章鱼', '跷跷板', '霓虹灯', '鹦鹉螺', '彩虹糖'];

/** 科学怪人：恶魔拿到哪个不在场的善良能力（剧本上的，夜里才有它的位置） */
export function boffinChoices(s: GameState, rng: Rng): Choice<RoleId>[] {
  if (!s.seats.some((x) => x.role === 'boffin')) return [];
  // 相克：恶魔不能拿到酒鬼、异端分子、食人魔、政客的能力
  const pool = notInPlay(s, ['townsfolk', 'outsider'], ['drunk', 'lunatic', 'boffin', 'heretic', 'ogre', 'politician']);
  if (!pool.length) return [];
  const mk = (key: string, r: RoleId, lean: number, reason: string, standard = false): Choice<RoleId> => ({ key, label: roleName(r), value: r, lean, reason, truth: true, standard });
  const out: Choice<RoleId>[] = [];
  const info = pick(pool.filter((r) => ROLES[r].info).length ? pool.filter((r) => ROLES[r].info) : pool, rng);
  out.push(mk('info', info, 0, `${roleName(info)}：恶魔也能拿信息，标准做法。`, true));
  const out2 = pool.find((r) => ROLES[r].team === 'outsider' && r !== info);
  if (out2) out.push(mk('outsider', out2, 1, `外来者的能力对恶魔用处不大（甚至是拖累），帮善良。`));
  const strong = [...pool].sort((a, b) => ROLES[b].weight - ROLES[a].weight)[0];
  if (strong && strong !== info) out.push(mk('strong', strong, -1, `${roleName(strong)}能力很强，恶魔拿到大有用处，帮邪恶。`));
  return out;
}

/** 解谜大师：哪个玩家整局醉酒（一般是镇民） */
export function puzzleDrunkChoices(s: GameState, rng: Rng): Choice<number>[] {
  if (!s.seats.some((x) => x.role === 'puzzlemaster')) return [];
  const towns = s.seats.filter((x) => !x.traveller && ROLES[x.role].team === 'townsfolk' && !isEvil(x));
  if (!towns.length) return [];
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）`;
  const strong = [...towns].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  const weak = [...towns].sort((a, b) => ROLES[a.role].weight - ROLES[b.role].weight)[0];
  const mid = towns.length > 2 ? pick(towns.filter((x) => x.n !== strong.n && x.n !== weak.n), rng) : strong;
  const out: Choice<number>[] = [{ key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便一名镇民整局醉酒，标准做法。' }];
  if (strong.n !== mid.n) out.push({ key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}能力强，他醉酒整局，帮邪恶。` });
  if (weak.n !== mid.n && weak.n !== strong.n) out.push({ key: 'weak', label: lbl(weak), value: weak.n, lean: 1, truth: true, reason: `${roleName(weak.role)}能力弱，他醉酒影响小，帮善良。` });
  return out;
}

/** 赏金猎人在场：选一名镇民变成邪恶 */
function refreshEvilTownsfolk(s: GameState, rng: Rng) {
  for (const x of s.seats) if (!x.traveller) delete x.alignment;
  const cs = evilTownsfolkChoices(s, rng);
  if (cs.length) setEvilTownsfolk(s, cs[recommend(cs, balance(s).score, rng)].value);
}

export function setEvilTownsfolk(s: GameState, n: number) {
  for (const x of s.seats) if (!x.traveller) delete x.alignment;
  s.seats[n - 1].alignment = 'evil';
}

export function evilTownsfolkChoices(s: GameState, rng: Rng): Choice<number>[] {
  if (!inPlay(s, 'bountyhunter')) return [];
  const towns = s.seats.filter((x) => !x.traveller && ROLES[x.role].team === 'townsfolk' && x.role !== 'bountyhunter');
  if (!towns.length) return [];
  const byWeight = [...towns].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight);
  const strong = byWeight[0];
  const weak = byWeight[byWeight.length - 1];
  const mid = pick(towns, rng);
  const lbl = (x: Seat) => `${seatName(x.n)}（${roleName(x.role)}）`;
  const out: Choice<number>[] = [
    { key: 'mid', label: lbl(mid), value: mid.n, lean: 0, truth: true, standard: true, reason: '随便一名镇民变成邪恶，标准做法。' },
  ];
  if (strong.n !== mid.n) out.push({ key: 'strong', label: lbl(strong), value: strong.n, lean: -1, truth: true, reason: `${roleName(strong.role)}能力强，他变成邪恶，好人少了一个得力的人，帮邪恶。` });
  if (weak.n !== mid.n && weak.n !== strong.n) out.push({ key: 'weak', label: lbl(weak), value: weak.n, lean: 1, truth: true, reason: `${roleName(weak.role)}能力弱，他变成邪恶影响小，帮善良。` });
  return out;
}

/** 提线木偶以为自己是的善良角色（不在场；不给气球驾驶员，免得牵扯外来者人数） */
export function marionetteFakeChoices(s: GameState): Choice<RoleId>[] {
  if (!inPlay(s, 'marionette') && !inPlay(s, 'doll')) return [];
  const pool = notInPlay(s, 'townsfolk', ['balloonist', ...(s.drunkFake ? [s.drunkFake] : [])]);
  return pool.map((r): Choice<RoleId> => {
    const def = ROLES[r];
    if (def.info) return { key: r, label: roleName(r), value: r, lean: -1, truth: true, reason: `他以为自己是${def.name}，会拿着假信息替邪恶说话，帮邪恶。` };
    return { key: r, label: roleName(r), value: r, lean: 0, truth: true, standard: true, reason: `${def.name}没有夜间信息，他不容易发现自己不对劲，影响适中。` };
  });
}

/** 干扰项跟座位走，换座位后只重算它 */
function refreshRedHerring(s: GameState, rng: Rng) {
  const rh = redHerringChoices(s, rng);
  s.redHerring = rh.length ? rh[recommend(rh, balance(s).score, rng)].value : null;
}

/* ---------- 特殊设置的推荐 ---------- */

export function drunkFakeChoices(s: GameState): Choice<RoleId>[] {
  if (!inPlay(s, 'drunk')) return [];
  return notInPlay(s, 'townsfolk').map((r): Choice<RoleId> => {
    const def = ROLES[r];
    const clash = s.bluffs.includes(r) ? '注意：这个角色也在恶魔的伪装里，两人可能撞身份。' : '';
    if (r === 'virgin' || r === 'slayer')
      return { key: r, label: roleName(r), value: r, lean: 1, truth: true, reason: `${clash}${def.name}能当众验证，酒鬼身份容易暴露，帮善良。` };
    if (def.info)
      return { key: r, label: roleName(r), value: r, lean: -1, truth: true, reason: `${clash}他以为自己是${def.name}，会把假信息带进小镇，帮邪恶。` };
    return { key: r, label: roleName(r), value: r, lean: 0, truth: true, standard: true, reason: `${clash}${def.name}是被动型角色，影响适中。` };
  });
}

/** 失忆者能力清单：每个能力网页都会算 */
export const AMNESIAC_ABILITIES: RoleId[] = ['empath', 'fortuneteller', 'washerwoman', 'investigator', 'chef', 'undertaker', 'virgin', 'slayer'];

export function amnesiacChoices(s: GameState): Choice<RoleId>[] {
  if (!inPlay(s, 'amnesiac')) return [];
  return AMNESIAC_ABILITIES.map((r): Choice<RoleId> => {
    const name = roleName(r);
    const base = { key: r, label: `像${name}一样`, value: r, truth: true };
    if (r === 'empath' || r === 'fortuneteller') return { ...base, lean: 1, reason: `每晚都有信息（${ROLES[r].ability}），帮善良。` };
    if (r === 'virgin' || r === 'slayer') return { ...base, lean: -1, reason: `被动/白天能力，他不知道自己有，很难用上，帮邪恶。（${ROLES[r].ability}）` };
    return { ...base, lean: 0, standard: true, reason: `${ROLES[r].ability}` };
  });
}

/** 哨兵：外来者 -1 / 0 / +1 */
export function sentinelChoices(s: GameState): Choice<number>[] {
  void s;
  return [
    { key: 'plus', label: '外来者 +1', value: 1, lean: -1, truth: true, reason: '多一个外来者、少一个镇民，帮邪恶。' },
    { key: 'zero', label: '不变', value: 0, lean: 0, truth: true, standard: true, reason: '按人数表，标准做法。' },
    { key: 'minus', label: '外来者 −1', value: -1, lean: 1, truth: true, reason: '少一个外来者、多一个镇民，帮善良。' },
  ];
}

/** 恶魔能冒充的不在场善良角色。酒鬼、疯子、月之子没人会自称，不给。 */
export function bluffPool(s: GameState): RoleId[] {
  return notInPlay(s, ['townsfolk', 'outsider'], ['drunk', 'lunatic', 'moonchild', ...(s.drunkFake ? [s.drunkFake] : []), ...(s.marionetteFake ? [s.marionetteFake] : [])]);
}

export function bluffChoices(s: GameState, rng: Rng): Choice<RoleId[]>[] {
  const pool = bluffPool(s);
  if (pool.length < 3) return pool.length ? [{ key: 'all', label: pool.map(roleName).join('、'), value: pool, lean: 0, truth: true, reason: '能用的不在场角色只有这些。' }] : [];
  const byStrength = shuffle(pool, rng).sort((a, b) => ROLES[b].bluff - ROLES[a].bluff);
  const strong = byStrength.slice(0, 3);
  const weak = byStrength.slice(-3);
  const towns = pool.filter((r) => ROLES[r].team === 'townsfolk');
  const outs = pool.filter((r) => ROLES[r].team === 'outsider');
  const f4Free = towns.filter((r) => F4.includes(r));
  const otherTowns = towns.filter((r) => !F4.includes(r));
  // 标准搭配里放一个不在场的首夜信息位，邪恶最好假跳；外来者都在场时第三个用镇民补
  const withF4 = f4Free.length > 0 && otherTowns.length > 0;
  let normal: RoleId[];
  if (withF4) {
    const a = pick(f4Free, rng);
    const b = pick(otherTowns, rng);
    normal = [a, b, pick(outs.length ? outs : pool.filter((r) => r !== a && r !== b), rng)];
  } else normal = outs.length && towns.length >= 2 ? [...sample(towns, 2, rng), pick(outs, rng)] : sample(pool, 3, rng);
  const fmt = (rs: RoleId[]) => rs.map(roleName).join('、');
  const k = (rs: RoleId[]) => [...rs].sort().join();
  const all: Choice<RoleId[]>[] = [
    { key: 'strong', label: fmt(strong), value: strong, lean: -1, truth: true, reason: '这几个角色很难被当场拆穿，恶魔好伪装，帮邪恶。' },
    {
      key: 'normal', label: fmt(normal), value: normal, lean: 0, truth: true, standard: true,
      reason: withF4 ? '标准搭配：含一个不在场的首夜信息位（邪恶最好假跳），伪装难度适中。' : '普通搭配：两个镇民加一个外来者，伪装难度适中。',
    },
    { key: 'weak', label: fmt(weak), value: weak, lean: 1, truth: true, reason: '这几个角色容易被验证或拆穿，恶魔不好装，帮善良。' },
  ];
  // 三组可能撞成同一组角色：只留一个，优先留标准搭配
  return all.filter((c) => c.key === 'normal' || (k(c.value) !== k(normal) && (c.key !== 'weak' || k(c.value) !== k(strong))));
}

/** 查看/更换伪装时：打开面板时用的那组如果不在这次算出来的选项里，也列进来并给出理由 */
export function bluffChoicesWith(s: GameState, rng: Rng, cur: RoleId[]): Choice<RoleId[]>[] {
  const cs = bluffChoices(s, rng);
  const k = (rs: RoleId[]) => [...rs].sort().join();
  const pool = bluffPool(s);
  if (cur.length !== 3 || pool.length < 3 || cs.some((c) => k(c.value) === k(cur)) || !cur.every((r) => pool.includes(r))) return cs;
  const avg = (rs: RoleId[]) => rs.reduce((a, r) => a + ROLES[r].bluff, 0) / rs.length;
  const sorted = [...pool].sort((a, b) => ROLES[b].bluff - ROLES[a].bluff);
  const hi = avg(sorted.slice(0, 3));
  const lo = avg(sorted.slice(-3));
  const v = avg(cur);
  const lean = v >= (2 * hi + lo) / 3 ? -1 : v <= (hi + 2 * lo) / 3 ? 1 : 0;
  const why = lean < 0 ? '这几个角色比较难被当场拆穿，恶魔好伪装，偏帮邪恶。' : lean > 0 ? '这几个角色比较容易被验证或拆穿，恶魔不好装，偏帮善良。' : '伪装难度适中。';
  return [{ key: 'cur', label: cur.map(roleName).join('、'), value: cur, lean, truth: true, standard: lean === 0, reason: `现在用的这组：${why}` }, ...cs];
}

export function redHerringChoices(s: GameState, rng: Rng): Choice<number>[] {
  const ft = actorFor(s, 'fortuneteller');
  if (!ft || ft.role === 'drunk') return [];
  const good = s.seats.filter((x) => !isEvil(x));
  const out: Choice<number>[] = [];
  const plain = good.filter((x) => x.n !== ft.n && ROLES[x.role].team === 'townsfolk');
  if (plain.length) {
    const p = pick(plain, rng);
    out.push({ key: 'plain', label: `${seatName(p.n)}（${roleName(p.role)}）`, value: p.n, lean: 0, truth: true, standard: true, reason: '随便一名善良镇民，标准做法。' });
  }
  const saint = good.find((x) => x.role === 'saint');
  if (saint)
    out.push({ key: 'saint', label: `${seatName(saint.n)}（圣徒）`, value: saint.n, lean: -2, truth: true, reason: '干扰项放在圣徒身上：好人可能把圣徒当恶魔处决，直接输。大帮邪恶。' });
  out.push({ key: 'self', label: `${seatName(ft.n)}（${roleName(ft.role)}自己）`, value: ft.n, lean: 0, truth: true, reason: '占卜的人自己当干扰项：只要不带上自己，他查谁都没有干扰。影响不大。' });
  // 干扰项放在最强的镇民身上：占卜师会怀疑他，好人可能冤枉自己的强神
  const strong = [...plain].sort((a, b) => ROLES[b.role].weight - ROLES[a.role].weight)[0];
  if (strong && ROLES[strong.role].weight >= 1.5)
    out.push({ key: 'strong', label: `${seatName(strong.n)}（${roleName(strong.role)}）`, value: strong.n, lean: -1, truth: true, reason: `干扰项放在${roleName(strong.role)}身上：占卜师会怀疑这个关键好人。帮邪恶。` });
  const recluse = good.find((x) => x.role === 'recluse');
  if (recluse)
    out.push({ key: 'recluse', label: `${seatName(recluse.n)}（陌客）`, value: recluse.n, lean: 1, truth: true, reason: '陌客本来就可能被当成恶魔，干扰集中在一个人身上，帮善良。' });
  return out;
}

export function startDeal(s: GameState) {
  s.phase = 'deal';
  s.startedAt = Date.now();
  s.dealIndex = 0;
  const lines = [`开局：${scriptOf(s).name}，${s.count} 人。${s.seats.map((x) => `${seatName(x.n)}${roleName(x.role)}`).join('、')}`];
  if (lilMonsta(s)) lines.push('恶魔是小怪宝（无人扮演，每晚由爪牙照看）');
  if (s.drunkFake && inPlay(s, 'drunk')) lines.push(`酒鬼以为自己是【${roleName(s.drunkFake)}】`);
  if (s.lunaticFake) lines.push(`疯子以为自己是【${roleName(s.lunaticFake)}】`);
  if (s.marionetteFake) lines.push(`${inPlay(s, 'doll') ? '玩偶' : '提线木偶'}以为自己是【${roleName(s.marionetteFake)}】`);
  if (s.alchemistAbility) lines.push(`炼金术士拥有【${roleName(s.alchemistAbility)}】的能力`);
  if (godfatherModFor(s)) lines.push(`${s.seats.some((x) => x.role === 'headless') ? '无头南瓜骑士' : '教父'}：外来者 ${s.godfatherDelta > 0 ? '+1' : '−1'}`);
  const etf = s.seats.find((x) => x.alignment === 'evil');
  if (etf) lines.push(`邪恶镇民（赏金猎人）：${seatName(etf.n)}${roleName(etf.role)}`);
  if (s.amnesiacAbility) lines.push(`失忆者的能力：像${roleName(s.amnesiacAbility)}一样`);
  if (s.bluffs.length) lines.push(`恶魔伪装：${s.bluffs.map(roleName).join('、')}`);
  if (s.redHerring) lines.push(`占卜干扰项：${seatName(s.redHerring)}`);
  if (s.twin) lines.push(`镜像双子的善良双子：${seatName(s.twin)}${roleName(s.seats[s.twin - 1].role)}`);
  if (s.puzzleDrunk) lines.push(`解谜大师：${seatName(s.puzzleDrunk)}${roleName(s.seats[s.puzzleDrunk - 1].role)}整局醉酒`);
  if (s.boffinAbility) lines.push(`科学怪人：恶魔拥有【${roleName(s.boffinAbility)}】的能力`);
  if (s.xaanNight) lines.push(`限：第 ${s.xaanNight} 夜所有镇民中毒到黄昏`);
  if (s.mezeWord && inPlay(s, 'mezepheles')) lines.push(`灵言师的秘密词：「${s.mezeWord}」`);
  if (s.yaggaPhrase && s.demonChar === 'yaggababble') lines.push(`牙噶巴卜的秘密短语：「${s.yaggaPhrase}」`);
  if (s.fabled.includes('sentinel')) lines.push(`传奇角色哨兵：外来者 ${s.sentinelDelta > 0 ? '+1' : s.sentinelDelta < 0 ? '−1' : '不变'}`);
  for (const f of s.fabled) if (f !== 'sentinel') lines.push(`${FABLED[f].loric ? 'Loric' : '传奇角色'}：${FABLED[f].name}`);
  if (s.stormRole && s.fabled.includes('stormcatcher')) lines.push(`暴风捕手指定：【${roleName(s.stormRole)}】`);
  for (const text of lines) s.log.push({ night: 0, phase: 'setup', text });
}
