// 全量审查（2026-12）找出来的规则问题：每条一个用例，防止以后改回去
import { describe, expect, it } from 'vitest';
import type { RoleId } from './roles';
import { newGame, startDeal } from './setup';
import { butcherAgain, dealNext, execute, nomResults } from './flow';
import { seatsVerdict } from './info';
import { fishermanChoices } from './daytime';
import { mustLie, vortoxActive } from './core';
import { removeTravellerAtSetup } from './travellers';
import { seeded } from './rng';
import type { GameState } from './types';

function game(roles: RoleId[]): GameState {
  const s = newGame();
  s.count = roles.length;
  s.seats = roles.map((r, i) => ({ n: i + 1, role: r, startRole: r, alive: true }));
  s.setupZ = 0;
  startDeal(s);
  for (let i = 0; i < s.count; i++) dealNext(s);
  return s;
}

describe('审查修复', () => {
  it('屠夫再提名：之前的提名不再比，够一半就上处决台', () => {
    const s = game(['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'poisoner', 'imp']);
    s.noms.push({ day: s.night, seat: 1, votes: 5, need: 4 });
    expect(nomResults(s).block).toBe(1);
    butcherAgain(s);
    s.noms.push({ day: s.night, seat: 2, votes: 4, need: 4 });
    const r = nomResults(s);
    expect(r.block).toBe(2);
    expect(r.rows.map((x) => x.seat)).toEqual([2]);
  });

  it('屠夫再提名没人上台：今天的处决照旧，不算"今天没人被处决"', () => {
    const s = game(['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'poisoner', 'imp']);
    execute(s, 3);
    butcherAgain(s);
    expect(s.executed).toBeUndefined();
    execute(s, null);
    expect(s.executed).toBe(3);
    expect(s.seats[2].alive).toBe(false);
    expect(s.butcherNone).toBe(s.night);
  });

  it('开局删旅行者：换号以后正好等于被删的号，也不会被挪错位置', () => {
    const s = game(['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'poisoner', 'imp']);
    s.seats.push(
      { n: 101, role: 'beggar', startRole: 'beggar', alive: true, traveller: { alignment: 'good', after: 3 } },
      { n: 102, role: 'thief', startRole: 'thief', alive: true, traveller: { alignment: 'evil', after: 101 } },
      { n: 103, role: 'gunslinger', startRole: 'gunslinger', alive: true, traveller: { alignment: 'good', after: 102 } },
    );
    removeTravellerAtSetup(s, 101);
    const t = (n: number) => s.seats.find((x) => x.n === n)!.traveller!.after;
    expect(t(101)).toBe(s.count); // 原 102：挨着的人被删了
    expect(t(102)).toBe(101); // 原 103：挨着原 102（现在的 101）
  });

  it('红唇女郎能接任时，处决恶魔不走主谋的额外一天', () => {
    const s = game(['washerwoman', 'librarian', 'investigator', 'chef', 'scarletwoman', 'mastermind', 'imp']);
    execute(s, 7);
    expect(s.seats[4].role).toBe('imp');
    expect(s.mastermindDay).toBeFalsy();
  });

  it.each<[string, RoleId[], number[], string]>([
    ['两个邪恶加陌客：凑不成 1 个', ['recluse', 'poisoner', 'imp'], [1, 2, 3], 'false'],
    ['两个邪恶里有间谍：间谍可以被当成善良', ['washerwoman', 'spy', 'imp'], [1, 2, 3], 'twist'],
    ['没有邪恶但有陌客：陌客可以被当成邪恶', ['washerwoman', 'recluse', 'chef'], [1, 2, 3], 'twist'],
    ['正好一个邪恶', ['washerwoman', 'chef', 'imp'], [1, 2, 3], 'true'],
  ])('贵族：%s', (_, roles, picks, want) => {
    const s = game([...roles, 'empath', 'librarian', 'investigator'] as RoleId[]);
    expect(seatsVerdict(s, 'noble', picks)).toBe(want);
  });

  it('涡流醉酒（不只是中毒）时也失效', () => {
    const s = game(['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'poisoner', 'vortox']);
    expect(vortoxActive(s)).toBe(true);
    s.tempDrunk.push({ seat: 7, from: s.night, to: s.night + 1, why: '测试' });
    expect(vortoxActive(s)).toBe(false);
    expect(mustLie(s, 'washerwoman')).toBe(false);
  });

  it('渔夫"你可以相信 X"不会选到被变成邪恶的镇民', () => {
    const s = game(['fisherman', 'librarian', 'investigator', 'chef', 'empath', 'poisoner', 'imp']);
    for (const x of s.seats) if (x.n !== 1 && x.n !== 2 && x.n !== 6 && x.n !== 7) x.alive = false;
    s.seats[1].alignment = 'evil';
    for (let k = 0; k < 20; k++) expect(fishermanChoices(s, 1, seeded(k)).some((c) => c.key === 'trust')).toBe(false);
  });
});
