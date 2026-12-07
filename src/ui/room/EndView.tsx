// 玩家手机上的复盘（MVP 投票），和"这个手机上记下的局"列表。不加载 Firebase：首页也能用。
import { useEffect, useState } from 'react';
import { loadPlayed, playedWon, savePlayed, track, type Played } from '../../archive';
import { seatLabel, type EndInfo, type SeatInfo } from '../../room/protocol';
import { Overlay } from '../End';

/** 这台手机上记下的局：点进去看那一局的复盘 */
export function PlayedList({ onClose }: { onClose: () => void }) {
  const [list] = useState(loadPlayed);
  const [open, setOpen] = useState<Played | null>(null);
  useEffect(() => track('played'), []);
  const date = (at: number) => {
    const d = new Date(at);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  if (open)
    return (
      <Overlay title={`${open.title ?? '复盘'} · ${date(open.end.at)}`} onClose={onClose}>
        <div className="stack">
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(null)}>
            回到列表
          </button>
          <EndView code={open.code} seat={open.seat} end={open.end} seats={open.seats} closed />
        </div>
      </Overlay>
    );
  return (
    <Overlay title={`我玩过的局（${list.length}）`} onClose={onClose}>
      <div className="stack">
        <p className="dim">扫码进房间玩完的局，复盘自动存在这台手机的浏览器里。</p>
        {list.length === 0 && <p>还没有。下次扫码进房间玩完一局，复盘会出现在这里。</p>}
        <div className="choices">
          {list.map((p) => {
            const won = playedWon(p);
            const me = p.end.seats.find((x) => x.n === p.seat);
            return (
              <button key={`${p.code}|${p.end.at}`} className="choice" onClick={() => setOpen(p)}>
                <div className="top">
                  <span className="lab">{me ? me.role : seatLabel(p.seat)}</span>
                  {won !== null && <span className={`tag ${won ? 'tag-good' : 'tag-evil'}`}>{won ? '赢了' : '输了'}</span>}
                </div>
                <span className="why">{p.end.winner === 'evil' ? '邪恶阵营获胜' : '善良阵营获胜'}：{p.end.reason}</span>
                <span className="dim" style={{ fontSize: 13 }}>
                  {date(p.end.at)}{p.title ? ` · ${p.title}` : ''} · {seatLabel(p.seat)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Overlay>
  );
}

export function EndView({ code, seat, end, seats, title, closed = false, onVote, onList }: {
  code: string;
  seat: number;
  end: EndInfo;
  seats: Record<string, SeatInfo>;
  title?: string;
  closed?: boolean;
  /** 投 MVP（房间还开着时才有） */
  onVote?: (n: number) => Promise<void>;
  /** 打开"这个手机上记下的局" */
  onList?: () => void;
}) {
  // 存进"我玩过的局"：说书人关了房间或者开了新的一局，手机上还能看
  const [stored, setStored] = useState(true);
  // 存完再数一遍：按钮上的局数要算上刚存进去的这一局
  const [count, setCount] = useState(() => loadPlayed().length);
  useEffect(() => {
    if (!closed) setStored(savePlayed({ code, title, seat, end, seats }));
    setCount(loadPlayed().length);
  }, [closed, code, title, end, seat, seats]);
  // 自己投了谁只记在本机（数据库里的票别人看不到，自己也读不回来）
  const key = `botc-room-mvp-${code}-${end.at}`;
  const [vote, setVote] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem(key);
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  });
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cast = async (n: number) => {
    setBusy(true);
    try {
      await onVote?.(n);
      setVote(n);
      setPick(null);
      try {
        localStorage.setItem(key, String(n));
      } catch {
        /* 存不了只是刷新后要重新投 */
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const name = (n: number) => `${seatLabel(n)}${n === seat ? '（你）' : seats[n]?.name ? `（${seats[n].name}）` : ''}`;
  const ranked = Object.entries(end.mvp ?? {}).sort((a, b) => b[1] - a[1]);
  const evil = end.winner === 'evil';
  return (
    <div className="stack">
      <div className={`card stack${evil ? ' card-evil' : ''}`} style={{ gap: 6, textAlign: 'center' }}>
        <h2 style={{ margin: 0 }} className={evil ? 'evil' : 'good'}>
          {evil ? '邪恶阵营获胜' : '善良阵营获胜'}
        </h2>
        <p>{end.reason}</p>
      </div>
      <div className="card stack" style={{ gap: 4 }}>
        <h3>所有人的身份</h3>
        {end.seats.map((x) => (
          <div key={x.n} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 8, borderBottom: '1px solid var(--line)', padding: '6px 0' }}>
            <span>
              <b>{name(x.n)}</b> <span className={x.evil ? 'evil' : 'good'}>{x.role}</span>
              {x.note && <span className="dim">（{x.note}）</span>}
            </span>
            <span className="dim" style={{ flex: 'none' }}>
              {x.fate}
            </span>
          </div>
        ))}
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <h3>{closed || !onVote ? 'MVP 投票' : '选 MVP（匿名，不能投自己）'}</h3>
        {closed || !onVote ? (
          <p className="dim">
            {vote !== null ? (end.mvp?.[vote] ? `你投给了 ${name(vote)}。` : `你投给了 ${name(vote)}，但这一票没来得及算进去。`) : ''}
            {ranked.length > 0 ? `票数：${ranked.map(([n, v]) => `${seatLabel(Number(n))} ${v} 票`).join('，')}。这是这台手机最后收到的票数。` : vote === null ? '这台手机没有收到任何票数。' : ''}
          </p>
        ) : vote !== null && pick === null ? (
          <>
            <p>
              你投给了 <b>{name(vote)}</b>。谁投了谁不会公开，只公开票数。
            </p>
            <p className="dim">
              {end.voters ?? 0} 人已投{ranked.length > 0 && `：${ranked.map(([n, v]) => `${seatLabel(Number(n))} ${v} 票`).join('，')}`}
            </p>
            <button className="btn btn-ghost btn-sm" onClick={() => setPick(vote)}>
              改票
            </button>
          </>
        ) : (
          <>
            <div className="pick-grid">
              {end.seats
                .filter((x) => x.n !== seat)
                .map((x) => (
                  <button key={x.n} className={`pick-seat${pick === x.n ? ' sel' : ''}`} aria-pressed={pick === x.n} aria-label={name(x.n)} onClick={() => setPick(x.n)}>
                    <b>{seatLabel(x.n)}</b>
                    <small>{seats[x.n]?.name ?? ''}</small>
                  </button>
                ))}
            </div>
            <button className="btn btn-primary btn-block" disabled={pick === null || busy} onClick={() => pick !== null && cast(pick)}>
              {pick === null ? '点一个人' : `投给 ${name(pick)}`}
            </button>
          </>
        )}
        {err && <p className="card card-warn">{err}</p>}
      </div>
      <div className="card">
        <h3>这一局的关键时刻</h3>
        <ul className="moments">
          {end.moments.map((m, i) => (
            <li key={i}>
              <span>{m.when}</span>
              <span>{m.text}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h3>复盘：每晚发生了什么</h3>
        <p className="dim" style={{ marginBottom: 8 }}>
          红色的是假信息。
        </p>
        <div className="timeline">
          {end.log.map((g, i) => (
            <div key={i}>
              <h4>{g.title}</h4>
              <ul>
                {g.items.map((e, j) => (
                  <li key={j} className={e.f ? 'f' : ''}>
                    {e.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {!stored && <p className="card card-warn">这台手机的浏览器空间满了，这一局没能存下来：房间关了以后就看不到了。</p>}
      {onList && (
        <button className="btn btn-ghost btn-sm" onClick={onList}>
          我玩过的局（{count}）
        </button>
      )}
    </div>
  );
}
