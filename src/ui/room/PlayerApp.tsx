import { useEffect, useRef, useState } from 'react';
import { ackMsg, answerPick, claimSeat, gotMsg, keepOnline, leaveSeat, roomError, signIn, sweepRooms, voteMvp, watchConnected, watchMeta, watchPrivate, watchSeats } from '../../room/api';
import { metaSeats, seatLabel, sortMsgs, type EndInfo, type PickAnswer, type RoomMeta, type RoomMsg, type SeatInfo } from '../../room/protocol';
import { MIN_PAGE_MS, ShowCard, type CardContent } from '../common';
import { loadPlayed } from '../../archive';
import { Icon } from '../icons';
import { AiDay } from './PlayerAi';
import { EndView, PlayedList } from './EndView';
import { PublicLog, ScriptRoles, SeatRing } from './PlayerInfo';

const NAME_KEY = 'botc-room-name';
/** 看过的消息记在本机：刷新页面不会把看过的再弹一遍（重发的消息发出时间不同，会再弹） */
const seenKey = (code: string, seat: number) => `botc-room-seen-${code}-${seat}`;
const msgKey = (m: RoomMsg) => `${m.id}@${m.sentAt}`;
const loadSeen = (code: string, seat: number): string[] => {
  try {
    return JSON.parse(localStorage.getItem(seenKey(code, seat)) ?? '[]');
  } catch {
    return [];
  }
};
/** 这一局自己的角色也存在本机：游戏中说书人关掉房间（改成当面带），刷新后还能看 */
const LIVE_KEY = 'botc-room-live';
type Live = { code: string; seat: number; role: CardContent; at: number };
const loadLive = (code: string): Live | null => {
  try {
    const x = JSON.parse(localStorage.getItem(LIVE_KEY) ?? 'null') as Live | null;
    // 当面打完一局用不了半天：更早的不算（关房后收不到游戏结束，只能靠时间）
    return x && x.code === code && Date.now() - x.at < 12 * 36e5 ? x : null;
  } catch {
    return null;
  }
};
const saveLive = (x: Live | null) => {
  try {
    if (x) localStorage.setItem(LIVE_KEY, JSON.stringify(x));
    else localStorage.removeItem(LIVE_KEY);
  } catch {
    /* 存不了只是关房后刷新看不到角色 */
  }
};
const loadName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
};

/** 玩家手机：选座位 → 等说书人 → 收到消息就弹出来，点"看完了"就消失；自己的角色随时能看 */
export default function PlayerApp({ code }: { code: string }) {
  const [uid, setUid] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [meta, setMeta] = useState<RoomMeta | null | undefined>(undefined);
  const [seats, setSeats] = useState<Record<string, SeatInfo>>({});
  const [online, setOnline] = useState(true);
  const [showPlayed, setShowPlayed] = useState(false);
  const [showLive, setShowLive] = useState(false);

  useEffect(() => {
    signIn().then(
      (u) => {
        setUid(u);
        sweepRooms();
      },
      (e) => setErr(roomError(e)),
    );
  }, []);
  useEffect(() => {
    if (!uid) return;
    const fail = (e: Error) => setErr(roomError(e));
    const offs = [watchMeta(code, setMeta, fail), watchSeats(code, setSeats, fail), watchConnected(setOnline)];
    return () => offs.forEach((off) => off());
  }, [uid, code]);

  // 说书人改了人数，原来的座位可能不在这局里了：要重新选
  const list = meta ? metaSeats(meta) : [];
  const claimed = uid ? Object.entries(seats).filter(([, x]) => x.uid === uid).map(([k, x]) => [Number(k), x] as const) : [];
  const mine = claimed.find(([n]) => list.includes(n));
  const seat = mine ? mine[0] : null;
  const stray = claimed.find(([n]) => !list.includes(n))?.[0] ?? null;
  // 刚才还坐着、现在座位没了（说书人点了"空出"）：在选座页说一声
  const was = useRef<number | null>(null);
  if (seat !== null) was.current = seat;
  // 本机记住被让离座这件事：刷新以后那句提醒还在
  const kickKey = `botc-kicked:${code}`;
  const [keptKick] = useState(() => {
    try {
      const v = sessionStorage.getItem(kickKey);
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  });
  const kicked = seat === null && stray === null && meta?.phase === 'game' ? (was.current ?? keptKick) : null;
  useEffect(() => {
    try {
      if (seat !== null || (meta && meta.phase !== 'game')) sessionStorage.removeItem(kickKey);
      else if (kicked !== null) sessionStorage.setItem(kickKey, String(kicked));
    } catch {
      /* 存不了就算了 */
    }
  }, [seat, kicked, kickKey, meta]);

  // 上一局的复盘（本机存的）：房间里已经没有了的时候拿出来
  const showList = () => setShowPlayed(true);
  const played = loadPlayed();
  const last = meta?.phase === 'end' && seat !== null ? null : (played.find((p) => p.code === code) ?? null);
  const lastView = last && <EndView code={code} seat={last.seat} end={last.end} seats={last.seats} title={last.title} closed onList={showList} />;

  // 游戏进行中房间被关：说书人改成当面带了，这一局没结束（刷新后靠本机存的这一局角色认出来）
  const inGame = useRef(false);
  if (meta) inGame.current = meta.phase === 'game';
  const live = meta === null ? loadLive(code) : null;

  let body;
  if (err) body = <p className="card card-warn">{err}</p>;
  else if (meta === undefined || !uid) body = <p className="dim">正在连接房间 {code}…</p>;
  else if (meta === null && showLive && live) body = <ShowCard c={{ ...live.role, title: '你的角色' }} onDone={() => setShowLive(false)} quiet />;
  else if (meta === null && (inGame.current || live))
    body = (
      <div className="stack">
        <p className="card card-warn">
          {inGame.current
            ? `说书人关掉了房间 ${code}：这一局还没结束，接下来改成当面进行。放下手机：夜里低着头或闭着眼，等说书人轻拍你；白天听说书人的。`
            : `说书人在游戏中关掉了房间 ${code}，这一局后面改成了当面进行。还在玩的话：夜里低着头或闭着眼，等说书人轻拍你；白天听说书人的。已经打完了就不用管这一页。`}
        </p>
        {live && (
          <button className="btn btn-outline btn-block" onClick={() => setShowLive(true)}>
            看我的角色（{seatLabel(live.seat)}）
          </button>
        )}
        <a className="btn btn-ghost btn-block" href={location.pathname}>
          去首页
        </a>
      </div>
    );
  else if (meta === null)
    body = last ? (
      <div className="stack">
        <p className="card card-warn">房间 {code} 已经关了。下面是上一局的复盘。</p>
        {lastView}
      </div>
    ) : (
      <div className="stack">
        <p className="card card-warn">
          房间 {code} 不存在，或者已经关了。
          {code.length === 4 ? '房间号现在是 6 个字母，这是以前的旧链接：' : ''}找说书人要新的二维码或链接。
        </p>
        {played.length > 0 && (
          <button className="btn btn-outline btn-block" onClick={showList}>
            我玩过的局（{played.length}）
          </button>
        )}
        <a className="btn btn-ghost btn-block" href={location.pathname}>
          去首页（自己当说书人）
        </a>
      </div>
    );
  else {
    body = seat === null ? <PickSeat code={code} uid={uid} meta={meta} seats={seats} stray={stray} kicked={kicked} /> : <Seated code={code} seat={seat} name={mine![1].name} meta={meta} seats={seats} onList={showList} />;
    // 开新局之前（还在选座、等开始）可以翻一翻上一局
    if (last && meta.phase === 'lobby')
      body = (
        <div className="stack">
          {body}
          <details className="more">
            <summary>
              <Icon name="chevronDown" size={18} /> 看上一局的复盘
            </summary>
            {last && <EndView code={code} seat={last.seat} end={last.end} seats={last.seats} title={last.title} closed />}
          </details>
          <button className="btn btn-ghost btn-sm" onClick={showList}>
            我玩过的局（{played.length}）
          </button>
        </div>
      );
    else if (played.length && meta.phase === 'lobby')
      body = (
        <div className="stack">
          {body}
          <button className="btn btn-ghost btn-sm" onClick={showList}>
            我玩过的局（{played.length}）
          </button>
        </div>
      );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="title">
          <b>{meta?.title || '钟楼说书人'}</b>
          <small>
            房间 {code}
            {seat !== null && ` · 你是 ${seatLabel(seat)}`}
            {!online && ' · 断线了，正在重连…'}
          </small>
        </div>
      </header>
      <main className="main">{body}</main>
      {showPlayed && <PlayedList onClose={() => setShowPlayed(false)} />}
    </div>
  );
}

function PickSeat({ code, uid, meta, seats, stray, kicked }: { code: string; uid: string; meta: RoomMeta; seats: Record<string, SeatInfo>; stray: number | null; kicked: number | null }) {
  const [name, setName] = useState(loadName);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const take = async (n: number) => {
    setBusy(true);
    setMsg(null);
    try {
      localStorage.setItem(NAME_KEY, name.trim());
    } catch {
      /* 存不了名字也不影响坐下 */
    }
    try {
      if (stray !== null) await leaveSeat(code, stray);
      if (!(await claimSeat(code, n, uid, name))) setMsg(`${seatLabel(n)}刚被别人坐了，换一个。`);
    } catch (e) {
      setMsg(roomError(e));
    }
    setBusy(false);
  };
  const lobby = meta.phase === 'lobby';
  // 这局拿到身份时坐的座位（本机记的）
  const home = loadLive(code)?.seat ?? null;
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>你坐在几号？</h2>
      {kicked !== null && (
        <p className="card card-warn">
          说书人让你离开了 {seatLabel(kicked)}（可能是你的手机断线太久，或者说书人没认出是你）。
          {home !== null && home !== kicked
            ? `这台手机开局时坐的是 ${seatLabel(home)}：先当面跟说书人说一声，再点 ${seatLabel(home)}坐回去。`
            : '确实是你的座位的话，先当面跟说书人说一声，再点它坐回去。'}
        </p>
      )}
      <p className="muted">
        {stray !== null
          ? `说书人改了人数，你原来的 ${seatLabel(stray)}这局没有了，重新选一个。`
          : lobby
            ? '先商量好从谁开始是 1 号，然后顺时针数。点你自己的座位。'
            : '游戏已经开始了，只能坐空着的座位（比如说书人给你空出来的、新加的旅行者座位）。'}
      </p>
      <label className="stack" style={{ gap: 6 }}>
        <span className="dim">你的名字（可以不填）</span>
        <input className="input" value={name} maxLength={12} placeholder="比如：小王" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="pick-grid">
        {metaSeats(meta).map((n) => {
          const x = seats[n];
          // 已经死了的座位也标出来（死了的人也可能要坐回自己的座位，所以照样能点）
          const dead = meta.phase === 'game' && !!meta.table && !(meta.table.alive ?? []).includes(n);
          const note = x ? x.name || '有人了' : dead ? '已死' : '';
          return (
            <button key={n} className="pick-seat" disabled={busy || !!x} aria-label={`${seatLabel(n)}${note ? `，${note}` : ''}`} onClick={() => take(n)}>
              <b>{seatLabel(n)}</b>
              <small>{note}</small>
            </button>
          );
        })}
      </div>
      {msg && <p className="card card-warn">{msg}</p>}
    </div>
  );
}

function Seated({ code, seat, name, meta, seats, onList }: { code: string; seat: number; name?: string; meta: RoomMeta; seats: Record<string, SeatInfo>; onList: () => void }) {
  const [role, setRole] = useState<CardContent | undefined>();
  const [end, setEnd] = useState<EndInfo | undefined>();
  const [msgs, setMsgs] = useState<RoomMsg[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [seen, setSeen] = useState<string[]>(() => loadSeen(code, seat));
  const [showRole, setShowRole] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const got = useRef(new Set<string>());

  useEffect(() => keepOnline(code, seat), [code, seat]);
  // 游戏中坐进来、说书人确认以后身份才到：到了就直接弹出来（他在等"自动出现"）
  const hadRole = useRef<boolean | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (hadRole.current === false && role && meta.phase === 'game') setShowRole(true);
    hadRole.current = !!role;
  }, [loaded, role, meta.phase]);
  // 游戏中把自己的角色存在本机；开新局或结束了就删掉
  useEffect(() => {
    if (meta.phase === 'game' && role) saveLive({ code, seat, role, at: Date.now() });
    else if (meta.phase !== 'game') saveLive(null);
  }, [code, seat, role, meta.phase]);
  // 刚坐下时服务器可能还没认这个座位（读不到自己的信箱）：过一秒再读，读几次都不行才报错
  const [tries, setTries] = useState(0);
  useEffect(
    () =>
      watchPrivate(
        code,
        seat,
        (p) => {
          setErr(null);
          setLoaded(true);
          setRole(p.role);
          setEnd(p.end);
          const ms = sortMsgs(p.msgs);
          setMsgs(ms);
          // 收到就回一声"已送达"（每条只回一次；重发的算新的一条）
          for (const m of ms)
            if (!got.current.has(msgKey(m))) {
              got.current.add(msgKey(m));
              gotMsg(code, seat, m.id).catch(() => got.current.delete(msgKey(m)));
            }
        },
        (e) => {
          if (tries < 5) setTimeout(() => setTries((x) => x + 1), 1000);
          else setErr(roomError(e));
        },
      ),
    [code, seat, tries],
  );

  const markSeen = (keys: string[]) =>
    setSeen((xs) => {
      const ys = [...xs, ...keys].slice(-300);
      try {
        localStorage.setItem(seenKey(code, seat), JSON.stringify(ys));
      } catch {
        /* 存不了只是刷新后会再弹一遍 */
      }
      return ys;
    });
  // 进白天了还没点的"今晚你没有行动"直接收起（当成看过了，下一夜也不会再弹）：说书人不用等他点完
  const isIdle = (m: RoomMsg) => /^N\d+-idle-/.test(m.id);
  const staleIdle = msgs.filter((m) => !seen.includes(msgKey(m)) && meta.time === 'day' && isIdle(m)).map(msgKey);
  useEffect(() => {
    if (staleIdle.length) markSeen(staleIdle);
  }, [staleIdle.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // 一条一条看：看完的在本机藏起来（记在本机，刷新也不再弹）
  const next = msgs.find((m) => !seen.includes(msgKey(m)) && !staleIdle.includes(msgKey(m)));
  // 他在手机上选好、送到了：回到等待页时说一声"已经发给说书人了"。记的是答的哪一条（刷新也还在），
  // 只在它还是最新一条、还是夜里时显示；天亮就忘掉
  const sentKey = `botc-room-sent-${code}-${seat}`;
  const [sentId, setSentId] = useState(() => sessionStorage.getItem(sentKey) ?? '');
  const markSent = (k: string) => {
    sessionStorage.setItem(sentKey, k);
    setSentId(k);
  };
  useEffect(() => {
    if (meta.time !== 'night') {
      sessionStorage.removeItem(sentKey);
      setSentId('');
    }
  }, [meta.time, sentKey]);
  const lastMsg = msgs.reduce<RoomMsg | null>((a, m) => (!a || m.sentAt > a.sentAt ? m : a), null);
  const sent = !next && meta.time === 'night' && !!sentId && !!lastMsg && msgKey(lastMsg) === sentId;
  const finish = (m: RoomMsg, send: Promise<unknown>) => {
    markSeen([msgKey(m)]);
    send.catch((e) => setErr(roomError(e)));
  };
  // 游戏结束：复盘和 MVP 投票（没看完的夜里消息不用再看了）
  // 只认完整的复盘（说书人新开一局时可能读到不全的）
  if (meta.phase === 'end' && end && Array.isArray(end.seats))
    return (
      <EndView
        code={code}
        seat={seat}
        end={end}
        seats={seats}
        title={meta.title}
        onVote={(n) => voteMvp(code, seat, n).catch((e) => Promise.reject(new Error(roomError(e))))}
        onList={onList}
      />
    );
  if (next?.ask) return <PickCard key={msgKey(next)} m={next} me={seat} seats={seats} onPick={(ans) => finish(next, answerPick(code, seat, next.id, ans).then(() => markSent(msgKey(next))))} />;
  if (next)
    return (
      <ShowCard
        key={msgKey(next)}
        c={next.fix ? { ...next.card, lines: ['说书人更正了刚才的信息：以这条为准。', ...(next.card.lines ?? [])] } : next.card}
        onDone={() => finish(next, ackMsg(code, seat, next.id))}
        quiet
      />
    );
  if (showRole && role) return <ShowCard c={{ ...role, title: '你的角色' }} onDone={() => setShowRole(false)} quiet />;

  // 圆桌：AI 局用 AI 公布的存活（它念完死讯才更新），说书人局用白天公布的
  const order = meta.table?.order ?? metaSeats(meta);
  const alive = meta.ai?.alive ?? meta.table?.alive ?? order;
  // 公开记录：AI 在带时看 AI 的；AI 带到一半换成真人说书人，留下的那一段也还能看
  const pubLog = meta.ai ? (meta.ai.log ?? []) : meta.log;

  return (
    <div className="stack">
      {meta.ai && meta.phase === 'game' && <AiDay code={code} seat={seat} ai={meta.ai} seats={seats} />}
      <h2 style={{ margin: 0 }}>
        你是 {seatLabel(seat)}
        {name ? `（${name}）` : ''}
      </h2>
      <p className="muted">
        {meta.phase === 'lobby'
          ? '等其他人坐好，说书人开始以后你的角色会自动出现在这里。'
          : meta.phase === 'end'
            ? '游戏结束了，复盘马上发过来……'
            : !meta.ai && meta.time === 'day'
              ? '现在是白天：听说书人的。有消息会自动弹出来。'
              : !meta.ai && meta.time === 'night'
                ? '现在是夜晚：低着头或闭着眼。有消息会自动弹出来，看完点"看完了"；说书人也可能轻拍你，当面处理。'
                : '有消息会自动弹出来。看完点"看完了"。'}
      </p>
      {sent && <p className="card">你选的已经发给说书人了。</p>}
      {loaded && !role && !meta.ai && meta.phase === 'game' && <p className="card card-warn">游戏已经开始了：等说书人确认是你本人坐在 {seatLabel(seat)}，你的身份会自动出现在这里。</p>}
      {meta.phase === 'game' && !meta.ai && !alive.includes(seat) && (
        <p className="card">你已经死了：还能说话、参与讨论，但不能再提名；整局只剩一次投票，用掉就没有了。</p>
      )}
      {meta.phase === 'game' && <SeatRing order={order} alive={alive} ghost={meta.ai?.ghost} me={seat} seats={seats} />}
      {pubLog && meta.phase === 'game' && (
        <button className="btn btn-ghost btn-sm" onClick={() => setShowLog(true)}>
          {meta.ai ? '公开记录（谁提名了谁、谁举了手谁没举、谁开了枪）' : '公开记录（AI 带的那一段）'}
        </button>
      )}
      {(role || meta.script) && (
        <div className="row" style={{ gap: 8 }}>
          {role && (
            <button className="btn btn-ghost btn-sm grow" onClick={() => setShowRole(true)}>
              看我的角色
            </button>
          )}
          {meta.script && (
            <button className="btn btn-ghost btn-sm grow" onClick={() => setShowScript(true)}>
              剧本角色表
            </button>
          )}
        </div>
      )}
      {err && <p className="card card-warn">{err}</p>}
      {meta.phase === 'lobby' && (
        <button className="btn btn-outline btn-sm" onClick={() => leaveSeat(code, seat).catch((e) => setErr(roomError(e)))}>
          坐错了，换座位
        </button>
      )}
      {showLog && pubLog && <PublicLog log={pubLog} onClose={() => setShowLog(false)} />}
      {showScript && meta.script && <ScriptRoles script={meta.script} title={meta.title} onClose={() => setShowScript(false)} />}
    </div>
  );
}

/** 点一下选中、再点取消；只能选一个时点别的就换过去 */
const toggle = <T,>(xs: T[], x: T, max: number) => (xs.includes(x) ? xs.filter((y) => y !== x) : max === 1 ? [x] : xs.length < max ? [...xs, x] : xs);

/** 夜里选人（有的还要选角色或是/否）：选够了点确定；一次性能力可以点"不用" */
function PickCard({ m, me, seats, onPick }: { m: RoomMsg; me: number; seats: Record<string, SeatInfo>; onPick: (ans: PickAnswer) => void }) {
  const a = m.ask!;
  const optCount = a.opts?.length ? (a.optCount ?? 1) : 0;
  const optMin = a.opts?.length ? (a.optMin ?? optCount) : 0;
  const [sel, setSel] = useState<number[]>([]);
  const [opts, setOpts] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [ready, setReady] = useState(false);
  // 和看卡片一样：至少停 1 秒，免得上一张"看完了"连点到这里
  useEffect(() => {
    const t = setTimeout(() => setReady(true), MIN_PAGE_MS);
    return () => clearTimeout(t);
  }, []);
  const full = sel.length === a.count && opts.length >= optMin && opts.length <= optCount && (!a.text || !!text.trim());
  const label = (id: string) => a.opts?.find((o) => o.id === id)?.label ?? id;
  const need = [a.count > sel.length ? `选 ${a.count - sel.length} 个人` : '', optMin > opts.length ? `选 ${optMin - opts.length} 项` : '', a.text && !text.trim() ? '写一句话' : '']
    .filter(Boolean)
    .join('、');
  return (
    <div className="showcard pick quiet" role="dialog" aria-label="选人">
      {m.fix && <div className="ab say-line">说书人请你重新选一次（刚才选的不算）。</div>}
      {m.card.lines?.map((l, i) => (
        <div key={i} className="ab say-line">
          {l}
        </div>
      ))}
      {m.card.title && <div className="ttl">{m.card.title}</div>}
      {m.card.ability && <div className="ab">{m.card.ability}</div>}
      {m.card.rows && (
        <div className="rows">
          {m.card.rows.map((r) => (
            <div key={r}>{r}</div>
          ))}
        </div>
      )}
      {a.count > 0 && (
        <div className="pick-grid">
          {a.seats.map((n) => {
            const note = [n === me ? '你' : seats[n]?.name, a.dead?.includes(n) && '已死', a.disabled?.includes(n) && a.why?.[n]].filter(Boolean).join(' · ');
            return (
              <button
                key={n}
                className={`pick-seat${sel.includes(n) ? ' sel' : ''}`}
                disabled={a.disabled?.includes(n)}
                aria-pressed={sel.includes(n)}
                // 读屏要读出"几号、是谁、能不能选"
                aria-label={`${seatLabel(n)}${note ? `，${note}` : ''}`}
                onClick={() => setSel((xs) => toggle(xs, n, a.count))}
              >
                {a.ordered && sel.includes(n) && <i className="ord">{sel.indexOf(n) + 1}</i>}
                <b>{seatLabel(n)}</b>
                <small>{note}</small>
              </button>
            );
          })}
        </div>
      )}
      {a.opts && a.opts.length > 0 && (
        <div className="pick-grid opts">
          {a.opts.map((o) => (
            <button key={o.id} className={`pick-seat${opts.includes(o.id) ? ' sel' : ''}${o.evil ? ' evil' : ''}`} aria-pressed={opts.includes(o.id)} onClick={() => setOpts((xs) => toggle(xs, o.id, optCount))}>
              <b>{o.label}</b>
            </button>
          ))}
        </div>
      )}
      {a.text && <input className="input pick-ok" value={text} maxLength={60} placeholder={a.text} onChange={(e) => setText(e.target.value)} />}
      <button className="btn btn-primary btn-block pick-ok" disabled={!full || !ready} onClick={() => onPick({ seats: sel, opts, text: text.trim() || undefined })}>
        {full ? `确定${sel.length || opts.length ? `：${[...sel.map(seatLabel), ...opts.map(label)].join('、')}` : ''}` : `还要${need}`}
      </button>
      {a.skip && (
        <button className="btn btn-ghost btn-block pick-ok" disabled={!ready} onClick={() => onPick({ skip: true })}>
          {a.skip}
        </button>
      )}
    </div>
  );
}

/** 结束后：胜负、所有人的身份、匿名选 MVP、关键时刻、每晚发生了什么 */
