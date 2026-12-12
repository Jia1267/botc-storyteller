import { useEffect, useState } from 'react';
import { msgStatus } from '../room/protocol';
import { DrunkEdit, LunaticEdit, MarionetteEdit } from './Setup';
import { ROLES, TEAM_NAME, isPuppet, roleName } from '../engine/roles';
import { believedRole, lilMonsta, seatName } from '../engine/core';
import { dealNext, finishDeal } from '../engine/flow';
import { dealCard, fakeShown } from './dealCard';
import { RoomDealScreen, useRoom } from './room/hostRoom';
import type { Game } from '../store';
import type { GameState } from '../engine/types';
import { BottomBar, useUi } from './common';
import { Icon } from './icons';

/** 发身份时房间被关（改成当面）：已经看过身份的人记在本机，当面发时不用再叫他 */
const SEEN_KEY = 'botc-deal-seen';
const dealSig = (s: GameState) => s.seats.map((x) => `${x.n}:${x.role}`).join();
const loadDealSeen = (s: GameState): number[] => {
  try {
    const x = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as { sig: string; ns: number[] } | null;
    return x?.sig === dealSig(s) ? x.ns : [];
  } catch {
    return [];
  }
};
const saveDealSeen = (s: GameState | null, ns: number[] = []) => {
  try {
    if (s && ns.length) localStorage.setItem(SEEN_KEY, JSON.stringify({ sig: dealSig(s), ns }));
    else localStorage.removeItem(SEEN_KEY);
  } catch {
    /* 存不了只是要再当面给他看一次 */
  }
};

/** 发身份：开了房间就同时发到每个人手机上，不然一个一个传手机看 */
export function DealPhase({ g }: { g: Game }) {
  const room = useRoom();
  const ui = useUi();
  const s = g.s;
  // 发到手机上、但没看就改成当面的（手机没电、断线）：挪到当面那一组，当面给他看
  const read = (n: number) => !!room.dealt[n] && msgStatus(room.acks, n, room.dealt[n]) === 'read';
  // （改成当面以后他又在手机上看完了的：在当面那一组记成已看）
  const onPhone = s.seats.filter((x) => room.dealt[x.n] && !room.face.includes(x.n));
  const seenKey = room.code ? s.seats.filter((x) => (room.dealt[x.n] ? msgStatus(room.acks, x.n, room.dealt[x.n]) === 'read' : room.shown.includes(x.n))).map((x) => x.n).join() : null;
  useEffect(() => {
    if (seenKey !== null && room.loaded) saveDealSeen(s, seenKey ? seenKey.split(',').map(Number) : []);
  }, [seenKey, room.loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!room.code) return <DealScreen g={g} />;
  // 没手机的人（发身份时没坐进房间）：当面给他看；看过的记在本机，刷新也还在
  return (
    <RoomDealScreen
      seatNs={onPhone.map((x) => x.n)}
      hand={s.seats
        .filter((x) => !onPhone.includes(x))
        .map((x) => ({ n: x.n, shown: room.shown.includes(x.n) || read(x.n), show: () => ui.showCard({ ...dealCard(s, x), title: `${seatName(x.n)} 的身份` }, () => room.markShown(x.n)) }))}
      fakes={fakeShown(s)}
      onResend={() => room.deal(Object.fromEntries(onPhone.filter((x) => msgStatus(room.acks, x.n, room.dealt[x.n]) !== 'read').map((x) => [x.n, dealCard(s, x)])))}
      onDone={() => {
        saveDealSeen(null);
        g.commit((st) => finishDeal(st));
      }}
    />
  );
}

function DealScreen({ g }: { g: Game }) {
  const s = g.s;
  const ui = useUi();
  const seat = s.seats[s.dealIndex];
  const shown = believedRole(s, seat);
  // 酒鬼、疯子看到的是假身份
  const fake = shown !== seat.role;
  const [edit, setEdit] = useState(false);

  const tv = seat.traveller;
  // 房间关掉之前已经看过身份的人：不用再叫，直接跳到下一个没看过的
  const seenNs = loadDealSeen(s);
  const seen = seenNs.includes(seat.n);
  let to = s.dealIndex + 1;
  while (to < s.seats.length && seenNs.includes(s.seats[to].n)) to++;
  // 这一屏一起跳过的人（从他开始连着看过的）
  const skipped = s.seats.slice(s.dealIndex, to);
  const last = to >= s.seats.length;
  const next = () => {
    if (last) saveDealSeen(null);
    g.commit((st) => {
      while (st.dealIndex < to && st.phase !== 'night') dealNext(st);
    });
  };
  const show = () => ui.showCard(dealCard(s, seat), next);
  if (seen)
    return (
      <main className="main" key={s.dealIndex}>
        <div className="stack">
          <div className="step-head">
            <span className="kicker">
              发身份 · {s.dealIndex + 1}{to - s.dealIndex > 1 ? `–${to}` : ''} / {s.seats.length}
            </span>
            <h2 style={{ marginTop: 8 }}>{skipped.map((x) => seatName(x.n)).join('、')} 已经看过身份了</h2>
          </div>
          <p className="muted">关房间之前{skipped.length > 1 ? '他们' : '他'}已经看过自己的身份（在手机上或当面），不用再叫过来。忘了的话，可以再给他看一次。</p>
          {skipped.map((x) => (
            <button key={x.n} className="btn btn-outline btn-block" onClick={() => ui.showCard(dealCard(s, x))}>
              {seatName(x.n)} 忘了，再给他看一次
            </button>
          ))}
        </div>
        <BottomBar>
          <button className="btn btn-primary btn-block" onClick={next}>
            {last ? '都看过了，入夜' : `下一位：${seatName(s.seats[to].n)}`}
          </button>
        </BottomBar>
      </main>
    );

  return (
    <main className="main" key={s.dealIndex}>
      <div className="stack">
        <div className="step-head">
          <span className="kicker">
            发身份 · {s.dealIndex + 1} / {s.seats.length}
          </span>
          <div className="progress">
            {s.seats.map((x, i) => (
              <i key={x.n} className={i <= s.dealIndex ? 'on' : ''} />
            ))}
          </div>
          <h2 style={{ marginTop: 8 }}>请 {seatName(seat.n)} 过来</h2>
        </div>
        <div className="do">
          <div className="lbl">你要做</div>
          <ol>
            <li>
              把 <b>{seatName(seat.n)}</b> 单独叫到一边，别让其他人看到屏幕。
            </li>
            <li>点下面的「给他看」，把屏幕举给他看。</li>
            <li>他看完自己点「看完了」，然后叫下一位。</li>
          </ol>
        </div>
        {fake ? (
          <div className="card card-warn stack" style={{ gap: 8 }}>
            <div className="row" style={{ color: 'var(--warn)' }}>
              <Icon name="alert" /> <b>他是{roleName(seat.role)}</b>
            </div>
            <p>
              {seatName(seat.n)} 的真实身份是【{roleName(seat.role)}】，但他会看到自己是{' '}
              <b className={seat.role === 'lunatic' ? 'evil' : 'good'}>【{roleName(shown)}】</b>。
            </p>
            <p>
              千万别说漏。
              {seat.role === 'lunatic'
                ? `他夜里选的人不会死，${lilMonsta(s) ? '爪牙们' : '真恶魔'}会被告知他是谁、选了谁。`
                : isPuppet(seat.role)
                  ? `他其实是邪恶的爪牙，但他不知道。${seat.role === 'marionette' ? '第一晚恶魔会被告知他是谁；' : ''}之后夜里按【${roleName(shown)}】叫醒他，信息可以是假的。`
                  : `之后夜里也按【${roleName(shown)}】叫醒他。`}
            </p>
            {seat.role === 'lunatic' && lilMonsta(s) && <p className="dim">小怪宝在场，按你们的规矩给他看涡流。</p>}
            <button className="btn btn-outline btn-sm" onClick={() => setEdit(true)}>
              换一个假身份
            </button>
          </div>
        ) : (
          <p className="dim">
            他的身份：{roleName(seat.role)}（{TEAM_NAME[ROLES[seat.role].team]}{tv ? `，${tv.alignment === 'evil' ? '邪恶' : '善良'}` : ''}{seat.alignment === 'evil' ? '，邪恶阵营' : ''}）
            {tv?.alignment === 'evil' && '。卡片上会告诉他恶魔是谁。'}
            {seat.alignment === 'evil' && '。赏金猎人在场：他是邪恶的镇民，卡片上会告诉他。'}
          </p>
        )}
        {last && <p className="dim">这是最后一位，看完后直接入夜。</p>}
      </div>
      {edit && seat.role === 'drunk' && <DrunkEdit g={g} onClose={() => setEdit(false)} />}
      {edit && seat.role === 'lunatic' && <LunaticEdit g={g} onClose={() => setEdit(false)} />}
      {edit && isPuppet(seat.role) && <MarionetteEdit g={g} onClose={() => setEdit(false)} />}
      <BottomBar>
        <button className="btn btn-primary btn-block" onClick={show}>
          <Icon name="eye" /> {fake ? `我知道了，给他看【${roleName(shown)}】` : '给他看'}
        </button>
      </BottomBar>
    </main>
  );
}
