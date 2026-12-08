import { describe, expect, it } from 'vitest';
import { newGame } from './engine/setup';
import { stepRng } from './store';

describe('推荐的随机种子', () => {
  it('记一条说书人更正（fix）不会让这一步的推荐换掉', () => {
    const s = newGame();
    const before = [stepRng(s)(), stepRng(s, 3)()];
    s.log.push({ night: s.night, phase: 'night', fix: true, text: '说书人改了发给 1号 的信息' });
    expect([stepRng(s)(), stepRng(s, 3)()]).toEqual(before);
    // 真正发生的事还是会换种子
    s.log.push({ night: s.night, phase: 'night', text: '发生了一件事' });
    expect(stepRng(s)()).not.toEqual(before[0]);
  });
});
