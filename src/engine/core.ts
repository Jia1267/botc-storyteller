import { ROLES, isEvilTeam, isPuppet, roleName, type RoleId, type Team } from './roles';
import { SCRIPTS, type ScriptDef } from './editions';
import type { GameState, LogEntry, Seat } from './types';

export const scriptOf = (s: GameState): ScriptDef => (s.script === 'custom' ? s.custom! : SCRIPTS[s.script]);

/** 旅行者的座位号从 101 开始，显示成"旅1、旅2"，原来的座位号不变 */
export const TRAVELLER_BASE = 100;
export function seatName(n: number | string | null | undefined): string {
  if (typeof n === 'number' && n > TRAVELLER_BASE) return `旅${n - TRAVELLER_BASE}`;
  return `${n ?? '—'}号`;
}

export const seatOf = (s: GameState, n: number): Seat => (n <= s.count ? s.seats[n - 1] : s.seats.find((x) => x.n === n)!);
export const teamOf = (r: RoleId): Team => ROLES[r].team;
export const isTraveller = (st: Seat) => teamOf(st.role) === 'traveller';
/** 旅行者的阵营由说书人定；邪恶镇民、理发师换过角色的人看 alignment；其他人看角色类型 */
export const isEvil = (st: Seat) =>
  st.traveller ? st.traveller.alignment === 'evil' : st.alignment ? st.alignment === 'evil' : isEvilTeam(teamOf(st.role));
export const aliveSeats = (s: GameState) => s.seats.filter((x) => x.alive);
/** 存活人数（不算旅行者）：红唇女郎、只剩 2 人、镇长都按这个算 */
export const aliveCount = (s: GameState) => s.seats.filter((x) => x.alive && !isTraveller(x)).length;
/** 能投票的存活玩家（算上旅行者）：处决门槛按这个算 */
export const aliveVoters = (s: GameState) => s.seats.filter((x) => x.alive).length;

/** 圆桌顺序：1..N，旅行者插在他左手边那个人的后面；离场的旅行者不在桌上 */
export function circleOrder(s: GameState): number[] {
  const regular = s.seats.filter((x) => !x.traveller).map((x) => x.n);
  const out: number[] = [];
  const insertAfter = (anchor: number) => {
    for (const t of s.seats.filter((x) => x.traveller && !x.left && x.traveller.after === anchor)) {
      out.push(t.n);
      insertAfter(t.n);
    }
  };
  for (const n of regular) {
    out.push(n);
    insertAfter(n);
  }
  return out;
}
export const findRole = (s: GameState, r: RoleId) => s.seats.find((x) => x.role === r);
export const inPlay = (s: GameState, r: RoleId) => s.seats.some((x) => x.role === r) || s.demonChar === r;

/** 小怪宝在场：没有人扮演恶魔，照看者"是恶魔" */
export const lilMonsta = (s: GameState) => s.demonChar === 'lilmonsta';

/** 这个座位现在算不算恶魔 */
export function isDemonSeat(s: GameState, n: number): boolean {
  if (lilMonsta(s)) return s.babysitter === n;
  return teamOf(seatOf(s, n).role) === 'demon';
}

/** 真的活着：假死的僵怖看起来死了，其实还活着 */
export const reallyAlive = (s: GameState, x: Seat) => x.alive || (x.role === 'zombuul' && s.zombuulFake);

/** 活着的恶魔（小怪宝时是照看者；假死的僵怖也算） */
export function demonSeat(s: GameState): Seat | undefined {
  if (lilMonsta(s)) return s.babysitter ? s.seats.find((x) => x.n === s.babysitter && x.alive) : undefined;
  return s.seats.find((x) => reallyAlive(s, x) && teamOf(x.role) === 'demon');
}

export const poisonerAlive = (s: GameState) => s.seats.some((x) => x.alive && x.role === 'poisoner');
const widowAlive = (s: GameState) => s.seats.some((x) => x.alive && x.role === 'widow');

export function isPoisoned(s: GameState, n: number): boolean {
  if (s.poison && s.poison.seat === n && s.poison.night === s.night && poisonerAlive(s)) return true;
  if (s.widowPoison === n && widowAlive(s)) return true;
  if (s.cannibalPoisoned && seatOf(s, n).role === 'cannibal') return true;
  // 瘟疫医生死后，说书人用投毒者能力毒的人
  if (s.stPoison && s.stPoison.seat === n && s.stPoison.night === s.night) return true;
  // 普卡毒的人：一直中毒到下一次普卡行动（普卡死了就解除）
  if (s.pukkaPoison === n && s.seats.some((x) => x.role === 'pukka' && reallyAlive(s, x))) return true;
  // 被舞蛇人换掉的前恶魔：一直中毒
  if (s.snakePoisoned.includes(n)) return true;
  // 痢蛭的宿主：痢蛭活着就一直中毒
  if (s.lleechHost === n && s.seats.some((x) => x.role === 'lleech' && x.alive && x.n !== n)) return true;
  // 限：第 X 夜到第 X 天黄昏，所有镇民中毒
  if (s.xaanNight && s.night === s.xaanNight && teamOf(seatOf(s, n).role) === 'townsfolk') {
    const xa = s.seats.find((x) => x.role === 'xaan' && x.alive);
    if (xa && xa.n !== n && !malfunction(s, xa.n)) return true;
  }
  // 诺-达鲺左右最近的镇民
  const nd = s.seats.find((x) => x.role === 'nodashii' && x.alive);
  if (nd && nd.n !== n && teamOf(seatOf(s, n).role) === 'townsfolk' && townsfolkNeighbors(s, nd.n).includes(n) && !malfunction(s, nd.n)) return true;
  // 亡骨魔杀死的爪牙让一名镇民中毒
  if (s.vigor.some((v) => v.poisoned === n && teamOf(seatOf(s, v.minion).role) === 'minion') && vigorActive(s, n)) return true;
  // 中文社区角色下的毒（鸩、代号X、蛊雕、无头南瓜骑士……）
  if (s.hb?.poison.some((p) => p.seat === n && p.from <= s.night && s.night <= p.to)) return true;
  return false;
}

/** 今天（到黄昏）被蛊雕选中的人：中毒，并且被当作邪恶的蛊雕 */
export const guodiaoMarked = (s: GameState, n: number) => !!s.hb?.poison.some((p) => p.seat === n && p.why === '蛊雕' && p.from <= s.night && s.night <= p.to);

/**
 * 说书人可以把他当作邪恶的善良玩家（规则允许的误导）：陌客、要糖小孩、今天被蛊雕选中的人。
 * 被当作哪个邪恶角色：要糖小孩是他开局得知的那个，蛊雕选中的人是蛊雕，陌客由说书人挑（返回 null）。
 */
export function lookEvil(s: GameState, x: Seat): { as: RoleId | null; who: string } | null {
  if (x.traveller || isEvil(x)) return null;
  if (x.role === 'recluse') return { as: null, who: '陌客' };
  if (x.role === 'trickortreat') return { as: s.hb?.trick?.evil ?? null, who: '要糖小孩' };
  if (guodiaoMarked(s, x.n)) return { as: 'guodiao', who: '被蛊雕选中的人' };
  return null;
}

/** 他可以被当作恶魔（陌客；要糖小孩得知的是恶魔角色时） */
export const lookDemon = (s: GameState, x: Seat) => {
  const l = lookEvil(s, x);
  return !!l && (l.as === null || teamOf(l.as) === 'demon');
};
/** 他可以被当作爪牙 */
export const lookMinion = (s: GameState, x: Seat) => {
  const l = lookEvil(s, x);
  return !!l && (l.as === null || teamOf(l.as) === 'minion');
};

/** 左右两边各自最近的镇民（死人也算，中间的外来者、爪牙、旅行者跳过）：诺-达鲺、亡骨魔 */
export function townsfolkNeighbors(s: GameState, n: number): number[] {
  const order = circleOrder(s);
  const N = order.length;
  const i = order.indexOf(n);
  const out: number[] = [];
  if (i < 0) return out;
  for (const dir of [-1, 1]) {
    for (let k = 1; k < N; k++) {
      const m = order[(i + dir * k + N * 2) % N];
      if (m === n) break;
      const x = seatOf(s, m);
      if (!x.traveller && teamOf(x.role) === 'townsfolk') {
        if (!out.includes(m)) out.push(m);
        break;
      }
    }
  }
  return out;
}

/** 亡骨魔活着且健康（except = 正在判断的座位，免得互相递归） */
export function vigorActive(s: GameState, except?: number): boolean {
  const v = s.seats.find((x) => x.role === 'vigormortis' && x.alive);
  return !!v && v.n !== except && !malfunction(s, v.n);
}

/** 这个爪牙死了但被亡骨魔杀死、保留能力 */
export const keepsAbility = (s: GameState, n: number) =>
  s.vigor.some((v) => v.minion === n) && teamOf(seatOf(s, n).role) === 'minion' && vigorActive(s, n);

/** 集骨者让这个死人今晚到明天黄昏有能力 */
export const boneRegained = (s: GameState, n: number) => s.boneRegain?.seat === n && s.boneRegain.night === s.night && s.seats.some((x) => x.role === 'bonecollector' && x.alive);

/** 能力还在：活着，或被亡骨魔杀死的爪牙，或集骨者让他暂时有能力 */
export const abilityAlive = (s: GameState, x: Seat) => x.alive || keepsAbility(s, x.n) || boneRegained(s, x.n);

/** 醉酒到黄昏（水手、旅店老板、侍臣、吟游诗人、莽夫） */
/** 这条"醉酒到黄昏"现在还有效（游歌者弄醉的：游歌者死了就清醒） */
export const drunkActive = (s: GameState, d: GameState['tempDrunk'][number]) =>
  d.from <= s.night && s.night <= d.to && (d.why !== '游歌者' || s.seats.some((x) => x.alive && x.role === 'bard'));
export const tempDrunk = (s: GameState, n: number) => s.tempDrunk.some((d) => d.seat === n && drunkActive(s, d));

/** 能力失灵：酒鬼、提线木偶（以为自己是好人）、被心上人弄醉的人，或正在中毒 */
export function malfunction(s: GameState, n: number): boolean {
  const r = seatOf(s, n).role;
  // 咖啡师：今晚到明天黄昏清醒健康
  if (s.baristaPick?.mode === 'sober' && s.baristaPick.seat === n && s.baristaPick.night === s.night) return false;
  return (
    r === 'drunk' || isPuppet(r) || s.sweetheartDrunk === n || philoDrunk(s, n) || tempDrunk(s, n) || isPoisoned(s, n) || preachedNow(s, n) ||
    puzzleDrunkNow(s, n) || (s.viDrunk === n && r === 'villageidiot')
  );
}

/**
 * 他这次为什么可以拿到假信息（写进记录和复盘：每条假信息都要有规则上的理由）。
 * 清醒健康、也没有涡流时返回空：这种人不该拿到假信息。
 */
export function falseWhy(s: GameState, n: number, ability: RoleId | null): string {
  const r = seatOf(s, n).role;
  if (r === 'drunk') return '他其实是酒鬼';
  if (r === 'marionette') return '他其实是提线木偶';
  if (r === 'doll') return '他其实是玩偶';
  if (isPoisoned(s, n)) return '他中毒了';
  if (s.sweetheartDrunk === n) return '被心上人弄醉';
  if (philoDrunk(s, n)) return '哲学家拿了他的能力，他醉酒';
  if (tempDrunk(s, n)) return '他醉酒';
  if (malfunction(s, n)) return '他醉酒或中毒';
  if (ability && mustLie(s, ability)) return '涡流在场，镇民的信息都是假的';
  return '';
}

/** 被传教士选中的爪牙：传教士活着且健康时没有能力 */
export function preachedNow(s: GameState, n: number): boolean {
  if (!s.preached.includes(n) || teamOf(seatOf(s, n).role) !== 'minion') return false;
  const p = s.seats.find((x) => x.role === 'preacher' && x.alive);
  return !!p && p.n !== n && !malfunction(s, p.n);
}

/** 解谜大师在场：他定下的那个人整局醉酒（解谜大师死了也一样） */
export const puzzleDrunkNow = (s: GameState, n: number) => s.puzzleDrunk === n && s.seats.some((x) => x.role === 'puzzlemaster');

/** 醉酒或中毒（杂技演员看这个；提线木偶、被传教士选中不算） */
export const drunkOrPoisoned = (s: GameState, n: number) =>
  seatOf(s, n).role === 'drunk' || s.sweetheartDrunk === n || philoDrunk(s, n) || tempDrunk(s, n) || isPoisoned(s, n) || puzzleDrunkNow(s, n);

/** 被恶魔杀死（贤者、唱诗男孩、公主用） */
export const demonCause = (cause: string) => cause.startsWith('被恶魔杀死') || cause === '被普卡的毒杀死' || cause === '被小怪宝杀死';

/** 哲学家选了在场的角色：那个人醉酒，哲学家死了或失灵就恢复 */
export function philoDrunk(s: GameState, n: number): boolean {
  if (s.philoDrunk !== n) return false;
  const p = s.seats.find((x) => x.role === 'philosopher' && s.gained[x.n]);
  return !!p && p.alive && p.n !== n && !malfunction(s, p.n);
}

/** 涡流活着且没中毒：镇民能力只给假信息 */
export function vortoxActive(s: GameState): boolean {
  const v = s.seats.find((x) => x.alive && x.role === 'vortox');
  return !!v && !malfunction(s, v.n);
}

/** 这条信息必须是假的：涡流在场，且这是镇民能力 */
export const mustLie = (s: GameState, ability: RoleId) => vortoxActive(s) && teamOf(ability) === 'townsfolk';

/**
 * 这个人在夜里按某个能力的位置被叫醒吗：
 * 真角色、以为自己是它的酒鬼、食人族/小精灵获得了它
 */
export function wakesAs(s: GameState, st: Seat, r: RoleId): boolean {
  if (st.role === r) return true;
  if (st.role === 'drunk' && s.drunkFake === r) return true;
  if (isPuppet(st.role) && s.marionetteFake === r) return true;
  // 炼金术士（或以为自己是炼金术士的酒鬼）在那个爪牙的位置醒
  if (s.alchemistAbility === r && believedRole(s, st) === 'alchemist') return true;
  // 科学怪人：恶魔在那个善良角色的位置醒（科学怪人活着且健康）
  if (s.boffinAbility === r && teamOf(st.role) === 'demon' && boffinActive(s)) return true;
  // 隐士：剧本上所有外来者的能力
  if (st.role === 'hermit' && r !== 'hermit' && teamOf(r) === 'outsider' && scriptOf(s).roles.includes(r)) return true;
  // 变脸师、要糖小孩暂时获得的能力
  if (s.hb?.tempGain.some((g) => g.seat === st.n && g.role === r && g.from <= s.night && s.night <= g.to)) return true;
  return s.gained[st.n] === r;
}

/** 科学怪人活着且健康：恶魔有那个善良能力 */
export function boffinActive(s: GameState): boolean {
  const b = s.seats.find((x) => x.role === 'boffin' && x.alive);
  return !!b && !malfunction(s, b.n);
}

/** 白天能力也算上失忆者被定下的能力 */
export function hasAbility(s: GameState, st: Seat, r: RoleId): boolean {
  return wakesAs(s, st, r) || (st.role === 'amnesiac' && s.amnesiacAbility === r);
}

/** 以某个能力行动的人（第一个） */
export function actorFor(s: GameState, r: RoleId): Seat | undefined {
  return s.seats.find((x) => hasAbility(s, x, r));
}

/** 这个人以为自己是什么 */
export function believedRole(s: GameState, st: Seat): RoleId {
  if (st.role === 'drunk' && s.drunkFake) return s.drunkFake;
  if (st.role === 'lunatic' && s.lunaticFake) return s.lunaticFake;
  if (isPuppet(st.role) && s.marionetteFake) return s.marionetteFake;
  return st.role;
}

/** 左右两边最近的存活玩家（不含自己） */
export function aliveNeighbors(s: GameState, n: number): number[] {
  const order = circleOrder(s);
  const N = order.length;
  const i = order.indexOf(n);
  const out: number[] = [];
  if (i < 0) return out;
  for (const dir of [-1, 1]) {
    for (let k = 1; k < N; k++) {
      const m = order[(i + dir * k + N * 2) % N];
      if (m === n) break;
      if (seatOf(s, m).alive) {
        if (!out.includes(m)) out.push(m);
        break;
      }
    }
  }
  return out;
}

/** 圆桌上紧挨着的左右两个人（不管死活） */
export function seatNeighbors(s: GameState, n: number): number[] {
  const order = circleOrder(s);
  const i = order.indexOf(n);
  if (i < 0) return [];
  return [order[(i - 1 + order.length) % order.length], order[(i + 1) % order.length]];
}

export const seatLabel = (s: GameState, n: number) => `${seatName(n)}（${roleName(seatOf(s, n).role)}）`;

/** 推荐用的随机种子按"发生过几件事"算：说书人的更正注记不算，记一条更正不会让推荐的内容自己换掉 */
export const eventCount = (s: GameState) => s.log.reduce((k, e) => k + (e.fix ? 0 : 1), 0);

export function addLog(s: GameState, phase: LogEntry['phase'], text: string, truth?: boolean) {
  s.log.push({ night: s.night, phase, text, truth: truth === undefined ? undefined : truth ? 'true' : 'false' });
}

/** 这个人现在死不了的原因（茶艺师保护、弄臣第一次），没有就是 null */
export function deathShield(s: GameState, n: number): string | null {
  const st = seatOf(s, n);
  for (const t of s.seats) {
    if (t.role !== 'tealady' || !t.alive || malfunction(s, t.n)) continue;
    const nb = aliveNeighbors(s, t.n);
    if (nb.length === 2 && nb.includes(n) && nb.every((m) => !isEvil(seatOf(s, m)))) return `受茶艺师（${seatName(t.n)}）保护，不会死`;
  }
  if (st.role === 'fool' && !st.used && !malfunction(s, n)) return '是弄臣，第一次将要死亡时不会死';
  if (st.role === 'sailor' && !malfunction(s, n)) return '是水手，健康时不会死';
  if (s.phase === 'night' && s.ns?.innkeeper?.includes(n)) return '今晚受旅店老板保护，不会死';
  return null;
}

/**
 * 让某人死亡，返回他是不是（看起来）死了。
 * 茶艺师、弄臣会挡下；僵怖第一次死亡是假死。force = 放逐，任何能力都挡不住。
 */
export function kill(s: GameState, n: number, when: 'night' | 'day', cause: string, force = false): boolean {
  const st = seatOf(s, n);
  const fake = st.role === 'zombuul' && s.zombuulFake;
  if (!st.alive && !fake) return false;
  // 暴风捕手：指定的善良角色只会被处决而死
  if (!force && s.fabled.includes('stormcatcher') && s.stormRole && st.role === s.stormRole && !cause.includes('处决')) {
    addLog(s, when, `${seatName(n)} 是暴风捕手指定的角色，只会被处决而死`);
    return false;
  }
  // 痢蛭：宿主活着就死不了
  if (!force && st.role === 'lleech' && s.lleechHost && seatOf(s, s.lleechHost).alive && !malfunction(s, n)) {
    addLog(s, when, `${seatName(n)} 是痢蛭，宿主 ${seatName(s.lleechHost)} 还活着，他不会死`);
    return false;
  }
  // 维齐尔白天不会死
  if (when === 'day' && !force && st.role === 'vizier' && !malfunction(s, n)) {
    addLog(s, when, `${seatName(n)} 是维齐尔，白天不会死`);
    return false;
  }
  // 公主：今晚恶魔杀不死人
  if (when === 'night' && s.ns?.demonNoKill && demonCause(cause)) {
    addLog(s, when, `${seatName(n)} 被恶魔选中，但${s.ns.demonNoKill}`);
    return false;
  }
  if (!force) {
    const shield = deathShield(s, n);
    if (shield) {
      if (st.role === 'fool' && shield.startsWith('是弄臣')) st.used = true;
      addLog(s, when, `${seatName(n)} ${shield}`);
      return false;
    }
  }
  if (st.role === 'zombuul' && !fake && !st.used && !malfunction(s, n)) {
    st.used = true;
    s.zombuulFake = true;
    addLog(s, when, `僵怖（${seatName(n)}）第一次死亡：看起来死了，其实还活着`);
  } else if (fake) s.zombuulFake = false;
  // 游歌者死了：他弄醉的人清醒（drunkActive 自动算），这里记一笔
  const bardFreed = st.role === 'bard' ? s.tempDrunk.filter((d) => d.why === '游歌者' && drunkActive(s, d)).map((d) => d.seat) : [];
  st.alive = false;
  st.death = { night: s.night, when, cause, sick: malfunction(s, n) };
  if (bardFreed.length && !s.seats.some((y) => y.alive && y.role === 'bard')) addLog(s, when, `游歌者（${seatName(n)}）死了：${bardFreed.map(seatName).join('、')} 恢复清醒`);
  if (when === 'night' && s.ns && !s.ns.deaths.includes(n)) s.ns.deaths.push(n);
  // 痢蛭的宿主死了：痢蛭跟着死
  if (s.lleechHost === n) {
    const l = s.seats.find((x) => x.role === 'lleech' && x.alive);
    if (l && !malfunction(s, l.n)) {
      addLog(s, when, `宿主 ${seatName(n)} 死了：痢蛭（${seatName(l.n)}）跟着死亡`);
      kill(s, l.n, when, '宿主死了，痢蛭跟着死亡', true);
    }
  }
  return true;
}

/** 某一天白天死亡的人（第 N 天跟在第 N 夜后面；夜里问"今天白天"就是 s.night - 1） */
export const diedOnDay = (s: GameState, day: number) => s.seats.filter((x) => x.death?.when === 'day' && x.death.night === day);

/** 本剧本里不在场的角色 */
export function notInPlay(s: GameState, team: Team | Team[], exclude: RoleId[] = []): RoleId[] {
  const teams = Array.isArray(team) ? team : [team];
  return infoRoles(s).filter((r) => teams.includes(ROLES[r].team) && !inPlay(s, r) && !exclude.includes(r));
}

/** 本剧本里某个阵营的全部角色 */
export const scriptRolesOf = (s: GameState, team: Team): RoleId[] => infoRoles(s).filter((r) => ROLES[r].team === team);

/**
 * AI 局不配的角色：要靠人判断的（造谣者的话是不是真的、"疯狂"像不像、艺术家/渔夫白天找说书人、
 * 瘟疫医生死后说书人自己用爪牙能力……），以及网页还没接到 AI 白天流程里的。
 * 窃窃私语的镇民几乎都在这里，所以 AI 不带窃窃私语。
 */
export const AI_EXCLUDED: RoleId[] = ['gossip', 'mutant', 'cerenovus', 'artist', 'savant', 'juggler', 'pixie', 'harpy', 'plaguedoctor', 'fisherman'];

/**
 * 编信息、编伪装时能用的角色：AI 局里不算 AI 带不了的那些
 * （开局页公开说过它们"一定不会出现"，再拿来当信息，谁都知道是假的）
 */
export const infoRoles = (s: GameState): RoleId[] => (s.ai ? scriptOf(s).roles.filter((r) => !AI_EXCLUDED.includes(r)) : scriptOf(s).roles);

export function clone<T>(x: T): T {
  return structuredClone(x);
}
