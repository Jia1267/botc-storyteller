import { describe, expect, it } from 'vitest';
import { ROLES, type RoleId } from './roles';
import { seeded } from './rng';
import { newGame, randomSetup, refreshSetup, startDeal } from './setup';
import { completeSlot, currentSlot, dealNext, golemNominates, nominateVirgin, previewSlayer, previewVirgin, slotActor } from './flow';
import { balloonistChoices } from './info';
import { isPoisoned, lookEvil, tempDrunk } from './core';
import { SCRIPT_LIST, type ScriptId } from './editions';
import { HB_DAY, HB_NIGHT, hbDayUse, isHb, type HbEffect } from './homebrew';
import { setupReasons } from './setup';
import type { GameState } from './types';

function game(script: ScriptId, roles: RoleId[], demonChar: RoleId): GameState {
  const s = newGame();
  s.script = script;
  s.count = roles.length;
  s.seats = roles.map((r, i) => ({ n: i + 1, role: r, startRole: r, alive: true }));
  s.demonChar = demonChar;
  refreshSetup(s, seeded(1));
  startDeal(s);
  for (let i = 0; i < s.count; i++) dealNext(s);
  return s;
}

/** 走到某一步（中途的步骤都给默认答案；中文社区角色按 effects 默认值） */
function runTo(s: GameState, stop: (slot: string) => boolean, fx: (slot: string) => HbEffect[] = () => []) {
  for (let guard = 0; guard < 60; guard++) {
    const slot = currentSlot(s);
    if (stop(slot)) return;
    const a = slotActor(s, slot);
    const other = s.seats.find((x) => x.alive && x.n !== a?.n)!.n;
    if (slot === 'dawn') completeSlot(s, { kind: 'none' });
    else if (isHb(slot)) completeSlot(s, { kind: 'hb', picks: [other], opt: null, open: null, effects: fx(slot) });
    else if (slot === 'imp' || slot === 'vortox') completeSlot(s, { kind: 'imp', target: other });
    else completeSlot(s, { kind: 'target', target: other });
  }
  throw new Error('没走到');
}

describe('中文社区剧本', () => {
  const community = SCRIPT_LIST.filter((x) => x.community);

  it('8 个剧本都在，角色都做好了，夜晚顺序包含所有会醒的原创角色', () => {
    expect(community.length).toBe(8);
    for (const sc of community) {
      expect(sc.roles.length).toBeGreaterThanOrEqual(21);
      for (const r of sc.roles) expect(ROLES[r], `${sc.name} ${r}`).toBeTruthy();
      for (const r of sc.roles.filter(isHb)) {
        const sp = HB_NIGHT[r];
        if (sp?.first) expect(sc.firstNight, `${sc.name} ${r}`).toContain(r);
        if (sp?.other) expect(sc.otherNights, `${sc.name} ${r}`).toContain(r);
      }
    }
  });

  it('一键配板：每个人数都配得出来，人数对得上', () => {
    for (const sc of community)
      for (let n = sc.min; n <= sc.max; n++)
        for (let k = 0; k < 5; k++) {
          const r = randomSetup(sc.id as ScriptId, n, seeded(n * 31 + k));
          expect(r.roles.length, `${sc.name} ${n}`).toBe(n);
          // 海之子：没有爪牙
          if (r.demonChar === 'seaborn') expect(r.roles.filter((x) => ROLES[x].team === 'minion').length).toBe(0);
        }
  });

  it('无头南瓜骑士：开门就死，拒绝就中毒到明天黄昏', () => {
    const s = game('halloween', ['washerwoman', 'chef', 'empath', 'dreamer', 'trickortreat', 'headless', 'imp'], 'imp');
    runTo(s, (x) => x === 'dawn');
    completeSlot(s, { kind: 'none' });
    // 进入第二夜：直接构造（白天流程不在这里测）
    s.phase = 'night';
    s.night = 2;
    s.ns = { slot: -1, doneActors: [], deaths: [], monk: null, woke: [], lunaticPick: null };
    runTo(s, (x) => x === 'headless');
    completeSlot(s, { kind: 'hb', picks: [1], opt: null, open: false, effects: [{ seat: 1, what: 'poison', on: true, label: '' }] });
    expect(isPoisoned(s, 1)).toBe(true);
    s.night = 3;
    expect(isPoisoned(s, 1)).toBe(false);
  });

  it('浪人：恶魔正好杀他选的人，改由爪牙代替', () => {
    const s = game('babybus', ['ronin', 'empath', 'tuner', 'oracle', 'drunk', 'baron', 'imp'], 'imp');
    runTo(s, (x) => x === 'dawn');
    completeSlot(s, { kind: 'none' });
    s.phase = 'night';
    s.night = 2;
    s.ns = { slot: -1, doneActors: [], deaths: [], monk: null, woke: [], lunaticPick: null };
    runTo(s, (x) => x === 'ronin');
    completeSlot(s, { kind: 'hb', picks: [2], opt: null, open: null, effects: [] });
    runTo(s, (x) => x === 'imp');
    completeSlot(s, { kind: 'imp', target: 2 });
    expect(s.seats[1].alive).toBe(true);
    expect(s.seats[5].alive).toBe(false);
    expect(s.seats[0].used).toBe(false);
  });

  it('泰坦第一晚变成邪恶', () => {
    const s = game('beach', ['librarian', 'noble', 'pixie', 'fortuneteller', 'titan', 'witch', 'fanggu'], 'fanggu');
    runTo(s, (x) => x === 'titan');
    completeSlot(s, { kind: 'hb', picks: [], opt: null, open: null, effects: [{ seat: 5, what: 'evil', on: true, label: '' }] });
    expect(s.seats[4].alignment).toBe('evil');
  });

  it('游歌者死了，他弄醉的人立刻清醒', () => {
    const s = game('beach', ['bard', 'noble', 'pixie', 'fortuneteller', 'titan', 'witch', 'fanggu'], 'fanggu');
    s.tempDrunk.push({ seat: 2, from: 1, to: 999, why: '游歌者' });
    expect(tempDrunk(s, 2)).toBe(true);
    s.seats[0].alive = false;
    expect(tempDrunk(s, 2)).toBe(false);
  });

  it('代号X：只有被点了两次以上的人默认死亡', () => {
    const c = { s: newGame(), actor: { n: 1, role: 'codex' as RoleId, startRole: 'codex' as RoleId, alive: true }, picks: [2, 3], opt: null, open: null, bad: false, counts: { 2: 2, 3: 1 } };
    const fx = HB_NIGHT.codex!.effects!(c as never);
    expect(fx.filter((e) => e.what === 'kill').map((e) => e.seat)).toEqual([2]);
    expect(fx.filter((e) => e.what === 'poison').length).toBe(2);
  });

  it('被敲门的回答记到当晚，同一晚不再问', () => {
    const s = game('halloween', ['washerwoman', 'chef', 'empath', 'dreamer', 'trickortreat', 'headless', 'imp'], 'imp');
    runTo(s, (x) => x === 'dawn');
    completeSlot(s, { kind: 'none' });
    s.phase = 'night';
    s.night = 2;
    s.ns = { slot: -1, doneActors: [], deaths: [], monk: null, woke: [], lunaticPick: null };
    runTo(s, (x) => x === 'headless');
    completeSlot(s, { kind: 'hb', picks: [1], opt: null, open: false, effects: [] });
    expect(s.ns?.knocks?.[1]).toBe(false);
  });

  it('要糖小孩被当作他得知的邪恶角色', () => {
    const s = game('halloween', ['washerwoman', 'chef', 'empath', 'dreamer', 'trickortreat', 'headless', 'imp'], 'imp');
    s.hb = { ...s.hb!, trick: { tf: 'chef', evil: 'headless' } };
    expect(lookEvil(s, s.seats[4])).toEqual({ as: 'headless', who: '要糖小孩' });
    expect(lookEvil(s, s.seats[0])).toBeNull();
  });

  it('血腥玛丽：白天有人提到她，另外敲的门开了就死', () => {
    const s = game('halloween', ['washerwoman', 'chef', 'empath', 'dreamer', 'trickortreat', 'assassin', 'bloodymary'], 'bloodymary');
    const actor = s.seats[6];
    const fx = HB_NIGHT.bloodymary!.effects!({ s, actor, picks: [1], opt: null, open: null, bad: false, extra: { seat: 3, open: true } });
    expect(fx.filter((e) => e.what === 'demonKill').map((e) => e.seat)).toEqual([1, 3]);
    const no = HB_NIGHT.bloodymary!.effects!({ s, actor, picks: [1], opt: null, open: null, bad: false, extra: { seat: 3, open: false } });
    expect(no.map((e) => e.seat)).toEqual([1]);
  });

  it('血腥玛丽高喊：只能选活着的爪牙接任，整局只能喊一次', () => {
    const s = game('halloween', ['washerwoman', 'chef', 'empath', 'dreamer', 'trickortreat', 'assassin', 'bloodymary'], 'bloodymary');
    const d = HB_DAY.bloodymary!;
    expect(d.only!(s, s.seats[6])).toEqual([6]);
    hbDayUse(s, 'bloodymary', 7, { seats: [6], role: null, text: '' }, () => {});
    expect(s.seats[6].alive).toBe(false);
    expect(s.seats[5].role).toBe('bloodymary');
    expect(d.when!(s, s.seats[5])).toBe(false);
  });

  it('要糖小孩得知的是恶魔：猎手和魔像都可以把他当成恶魔', () => {
    const s = game('halloween', ['slayer', 'golem', 'empath', 'dreamer', 'trickortreat', 'headless', 'imp'], 'imp');
    s.hb = { ...s.hb!, trick: { tf: 'chef', evil: 'imp' } };
    const pv = previewSlayer(s, 1, 5);
    expect(pv.askTwist).toBe('recluseDemon');
    expect(pv.reason).toContain('要糖小孩');
    golemNominates(s, 2, 5, true);
    expect(s.seats[4].alive).toBe(true);
    s.hb = { ...s.hb!, trick: { tf: 'chef', evil: 'headless' } };
    expect(previewSlayer(s, 1, 5).askTwist).toBeUndefined();
  });

  it('气球驾驶员可以把要糖小孩当作爪牙指出', () => {
    const s = game('halloween', ['balloonist', 'chef', 'empath', 'dreamer', 'trickortreat', 'headless', 'imp'], 'imp');
    s.hb = { ...s.hb!, trick: { tf: 'chef', evil: 'headless' } };
    const cs = balloonistChoices(s, 1, seeded(2));
    expect(cs.find((c) => c.key === 'look-minion')?.value).toEqual({ seat: 5, team: 'minion' });
    expect(cs.find((c) => c.key === 'look-demon')).toBeUndefined();
  });

  it('被蛊雕选中的镇民提名贞洁者：可以当作邪恶，不被处决', () => {
    const s = game('halloween', ['virgin', 'chef', 'empath', 'dreamer', 'trickortreat', 'guodiao', 'imp'], 'imp');
    s.hb!.poison.push({ seat: 2, from: s.night, to: s.night, why: '蛊雕' });
    expect(previewVirgin(s, 1, 2).askTwist).toBe('townsfolkNot');
    nominateVirgin(s, 1, 2, false);
    expect(s.seats[1].alive).toBe(true);
    expect(previewVirgin(s, 1, 3).applies).toBe(false);
  });

  it('配板说明写出改人数的原创角色', () => {
    expect(setupReasons(['bloodymary', 'chef']).some((l) => l.includes('血腥玛丽') && l.includes('外来者 +1'))).toBe(true);
  });
});
