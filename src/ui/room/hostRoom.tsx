// 说书人这边的房间：开房、看谁入座、把身份发到每个人手机上。
// Firebase 只在开过房间时才加载（import('../../room/api')），不开房的人主页面不变大。
import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { answerOf, metaSeats, msgStatus, roomLink, sameBody, seatLabel, seatTag, tallyMvp, type Acks, type AiPublic, type EndInfo, type MsgBody, type RoomMeta, type RoomMsg, type SeatInfo } from '../../room/protocol';
import type { CardContent } from '../common';
import { BottomBar, ConfirmButton, Sheet, useUi } from '../common';

/** 递二维码之前先说清楚座位号怎么数：错了的话所有"邻座"信息都会错 */
const SEAT_TIP = '递二维码之前先告诉大家：从谁开始是 1 号，然后顺时针 2 号、3 号……坐错号的话，和邻座有关的信息都会错。';

// 二维码也是打开房间面板时才加载
const Qr = lazy(() => import('./Qr').then((m) => ({ default: m.Qr })));

// 房间的程序文件拿不到（网页刚更新、旧文件没了，或者网络不好）：一定要说出来，
// 不然页面会当成没开房间，悄悄改成当面流程
const LOAD_FAIL = '没连上房间：这台设备没拿到房间的程序文件（网页刚更新过，或者网络不好）。刷新一下网页，这一局和已经发出去的信息都还在。';
let onLoadFail: (() => void) | null = null;
const loadApi = () =>
  import('../../room/api').catch((e) => {
    onLoadFail?.();
    throw e;
  });
const KEY = 'botc-room-st';

interface Saved {
  code: string;
  /** 每个座位的"你的角色"消息 id（刷新后还能看到谁看完了） */
  dealt?: Record<string, string>;
  /** 没手机、当面看过身份的座位（刷新后还记得） */
  shown?: number[];
}

const loadSaved = (): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
const store = (x: Saved | null) => {
  try {
    if (x) localStorage.setItem(KEY, JSON.stringify(x));
    else localStorage.removeItem(KEY);
  } catch {
    /* 存不了只是刷新后要重开房间 */
  }
};

export interface HostRoom {
  code: string | null;
  meta: RoomMeta | null;
  seats: Record<string, SeatInfo>;
  acks: Acks;
  /** 每个座位信箱里的消息 */
  msgs: Record<string, Record<string, RoomMsg>>;
  /** 信箱和"已看"都读到了（读到之前不自动发消息，免得把发过的再发一遍） */
  ready: boolean;
  /** 房间、座位、信箱都读到了（刷新后读到之前，座位状态先不显示，免得显示错的） */
  loaded: boolean;
  online: boolean;
  err: string | null;
  busy: boolean;
  dealt: Record<string, string>;
  /** 没手机、当面看过身份的座位 */
  shown: number[];
  markShown(n: number): void;
  open(): Promise<void>;
  close(): Promise<void>;
  free(n: number): Promise<void>;
  /** 把每个人的身份发到手机上；成功返回 true */
  deal(cards: Record<number, CardContent>): Promise<boolean>;
  /** 夜里发一条消息（同一个 id 再发就是覆盖）；fix = 改了他看过的信息又重发 */
  /** 发消息。内容改过、旧的已经到过他手机：标"以这条为准"（以后重发也一直标着），并记进复盘 */
  /** redo：说书人点了"让他重选"（手机上写"重新选一次"） */
  send(n: number, id: string, body: MsgBody, redo?: boolean): Promise<void>;
  /** 改成当面处理的座位（整局有效，撤销也不收回） */
  face: number[];
  setFace(ns: number[]): void;
  /** n 号这局走手机：房间开着、在游戏中、他坐着、身份已经发到他手机上、没改成当面 */
  phone(n: number): boolean;
  /** 游戏中刚用手机坐进来、身份还没给他的座位：说书人确认是本人以后才发 */
  pending: number[];
  /** 同一台设备上另一个页面也开着这个房间（两个页面会互相改） */
  twin: boolean;
  /** 这个座位上的手机之前坐的是几号（换过座位才有） */
  movedFrom: Record<number, number>;
  /** 确认是本人：把身份发到他手机上 */
  admit(n: number): Promise<void>;
  unsend(n: number, id: string): Promise<void>;
  /** 他手机上"看我的角色"换成新角色（红唇女郎接任、小恶魔传刀） */
  setRole(n: number, card: CardContent): Promise<void>;
  /** 游戏结束：复盘发到每个人手机上 */
  publishEnd(end: EndInfo): Promise<void>;
  /** AI 说书人局：更新公开的进度 */
  setAi(ai: AiPublic): Promise<void>;
}

const RoomCtx = createContext<HostRoom | null>(null);
export const useRoom = () => useContext(RoomCtx)!;

type GamePhase = 'setup' | 'deal' | 'night' | 'day' | 'end';
const roomPhase = (p: GamePhase): RoomMeta['phase'] => (p === 'setup' ? 'lobby' : p === 'end' ? 'end' : 'game');

export function RoomProvider({ seatNs, title, phase, ai, roleCards, script, table, onCorrect, face = [], onFace, children }: {
  /** 改成当面处理的座位（存在游戏里） */
  face?: number[];
  onFace?: (ns: number[]) => void;
  /** 他看过的信息被改掉了：记进复盘（先发了什么、后来改成什么） */
  onCorrect?: (n: number, before: MsgBody, after: MsgBody) => void;
  seatNs: number[];
  title: string;
  phase: GamePhase;
  /** 这局是不是 AI 在带 */
  ai?: boolean;
  /** 游戏中每个座位现在的角色卡：有人被"空出"后坐回来，自动把角色还给他 */
  roleCards?: Record<number, CardContent>;
  /** 剧本角色表（公开） */
  script?: RoomMeta['script'];
  /** 圆桌（座位顺序、存活）：只在白天、发身份、结束时给（夜里死的人天亮才公布） */
  table?: RoomMeta['table'];
  children: ReactNode;
}) {
  const [saved, setSaved] = useState<Saved | null>(loadSaved);
  const code = saved?.code ?? null;
  const [rawMeta, setMeta] = useState<RoomMeta | null>(null);
  const [end, setEnd] = useState<EndInfo | null>(null);
  // 复盘不在公开的房间信息里（只有开房设备和坐着的人读得到）：这边读回来合在一起用
  const meta = useMemo(() => (rawMeta && end ? { ...rawMeta, end } : rawMeta), [rawMeta, end]);
  const [seats, setSeats] = useState<Record<string, SeatInfo>>({});
  const [seatsIn, setSeatsIn] = useState(false);
  const [acks, setAcks] = useState<Acks | null>(null);
  const [msgs, setMsgs] = useState<Record<string, Record<string, RoomMsg>> | null>(null);
  const [hasRole, setHasRole] = useState<Record<string, boolean>>({});
  const [online, setOnline] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = useCallback((x: Saved | null) => {
    store(x);
    setSaved(x);
  }, []);
  useEffect(() => {
    onLoadFail = () => {
      setErr(LOAD_FAIL);
      setBusy(false);
    };
    return () => {
      onLoadFail = null;
    };
  }, []);

  // 打开网页时接着用原来的房间；房间被关了就忘掉
  useEffect(() => {
    if (!code) return;
    let offs: (() => void)[] = [];
    let alive = true;
    loadApi().then(async (api) => {
      if (!(await api.ownsRoom(code).catch(() => false))) {
        if (alive) save(null);
        return;
      }
      if (!alive) return;
      const fail = (e: Error) => setErr(api.roomError(e));
      offs = [
        api.watchMeta(code, (m) => (m ? setMeta(m) : save(null)), fail),
        api.watchEnd(code, setEnd),
        api.watchSeats(
          code,
          (x) => {
            setSeats(x);
            setSeatsIn(true);
          },
          fail,
        ),
        api.watchAcks(code, setAcks),
        api.watchMsgs(code, (m, r) => {
          setMsgs(m);
          setHasRole(r);
        }),
        api.watchConnected(setOnline),
      ];
    }).catch(() => {});
    return () => {
      alive = false;
      offs.forEach((off) => off());
      setMeta(null);
      setEnd(null);
      setSeats({});
      setSeatsIn(false);
      setAcks(null);
      setMsgs(null);
    };
  }, [code, save]);

  // 人数、旅行者、剧本变了：房间里的座位跟着变
  const nsKey = seatNs.join(',');
  useEffect(() => {
    if (!code || !meta || !nsKey) return;
    if (metaSeats(meta).join(',') === nsKey && meta.title === title) return;
    loadApi().then((api) => api.setSeats(code, nsKey ? nsKey.split(',').map(Number) : [], title).catch((e) => setErr(api.roomError(e))));
  }, [code, meta, nsKey, title]);

  // 游戏阶段：开局设置时玩家可以换座位；新开一局时收回上一局的角色
  const want = roomPhase(phase);
  useEffect(() => {
    if (!code || !meta || meta.phase === want) return;
    loadApi().then(async (api) => {
      try {
        if (want === 'lobby') {
          await api.clearPrivate(code);
          save({ code });
        }
        await api.setPhase(code, want);
      } catch (e) {
        setErr(api.roomError(e));
      }
    });
  }, [code, meta, want, save]);

  // 白天还是夜晚：手机上跟着显示
  const time = phase === 'night' ? 'night' : phase === 'day' ? 'day' : null;
  useEffect(() => {
    // 开局、发身份时还没有白天黑夜：把上一局留下的清掉，免得手机上写"现在是白天"
    if (!code || !meta || (meta.time ?? null) === time) return;
    loadApi().then((api) => api.setMetaKey(code, 'time', time ?? undefined).catch((e) => setErr(api.roomError(e))));
  }, [code, meta, time]);

  // 改成当面/改回手机的通知只管到这个白天或夜晚：换了白天黑夜就收起，不挡着手机上新的一段
  const lastTime = useRef(time);
  useEffect(() => {
    if (lastTime.current === time) return;
    lastTime.current = time;
    if (!code || !msgs) return;
    const stale = Object.keys(msgs).filter((n) => msgs[n]?.[`F-${n}`]);
    if (stale.length) loadApi().then((api) => stale.forEach((n) => api.clearMsg(code, Number(n), `F-${n}`).catch(() => {})));
  }, [code, msgs, time]);

  // AI 带到一半换成真人说书人：收掉 AI 的公开进度，公开记录留给手机；死人的票真人局不记，在记录里写清楚谁用掉了
  const aiLeft = !ai && !!meta?.ai;
  useEffect(() => {
    if (!code || !aiLeft || !meta?.ai) return;
    const old = meta.ai;
    const spent = old.spent ?? [];
    const log = [...(old.log ?? []), { day: old.day, key: true, text: `第 ${old.day} ${old.stage === 'night' ? '夜' : '天'}，从这里开始换成真人说书人带。${spent.length ? `死后那一票已经用掉的：${spent.map(seatTag).join('、')}。` : '还没有死人用掉过票。'}` }];
    loadApi().then((api) => api.endAi(code, log).catch((e) => setErr(api.roomError(e))));
  }, [code, aiLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  // 剧本角色表、圆桌：手机上看（数据库读回来的字段顺序会变、空数组会没有，所以用拼起来的字符串比）
  const keyOf = (x: RoomMeta['script']) => x && [x.name, x.roles, x.missing, x.fabled, x.travellers].map((v) => (Array.isArray(v) ? v.join() : (v ?? ''))).join('|');
  const scriptKey = keyOf(script);
  useEffect(() => {
    if (!code || !meta || !script || keyOf(meta.script) === scriptKey) return;
    loadApi().then((api) => api.setMetaKey(code, 'script', script).catch((e) => setErr(api.roomError(e))));
  }, [code, meta, scriptKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const tableKey = table && `${table.order.join()}|${table.alive.join()}`;
  useEffect(() => {
    if (!code || !meta || !table || (meta.table && `${(meta.table.order ?? []).join()}|${(meta.table.alive ?? []).join()}`) === tableKey) return;
    loadApi().then((api) => api.setMetaKey(code, 'table', table).catch((e) => setErr(api.roomError(e))));
  }, [code, meta, tableKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 游戏中有人坐进一个还没有身份的座位（被"空出"后坐回来、换了一个人坐、原来没用手机的座位）：
  // 真人说书人局要说书人确认是本人才发身份（不然谁都能扫码坐进去看别人的角色）；AI 局没有说书人，直接补上
  const latestCorrect = useRef(onCorrect);
  latestCorrect.current = onCorrect;
  const latestCards = useRef(roleCards);
  latestCards.current = roleCards;
  const missing = code && msgs && meta?.phase === 'game' && roleCards ? Object.keys(seats).filter((n) => !hasRole[n] && roleCards[Number(n)]).map(Number) : [];
  const missKey = missing.join();
  useEffect(() => {
    const cards = latestCards.current;
    if (!ai || !code || !cards || !missKey) return;
    loadApi().then((api) => Promise.all(missKey.split(',').map((n) => api.setRoleCard(code, Number(n), cards[Number(n)]))).catch(() => {}));
  }, [ai, code, missKey]);
  const pending = !ai && (phase === 'night' || phase === 'day') ? missing : [];
  // 同一台设备上开了两个说书人页面、都连着这个房间：互相报一声，提醒关掉一个
  const [twin, setTwin] = useState(false);
  useEffect(() => {
    if (!code || typeof BroadcastChannel === 'undefined') return;
    const me = Math.random().toString(36).slice(2);
    const ch = new BroadcastChannel('botc-host');
    let last = 0;
    ch.onmessage = (e) => {
      if (e.data?.code === code && e.data.id !== me) {
        last = Date.now();
        setTwin(true);
      }
    };
    const ping = () => ch.postMessage({ code, id: me });
    ping();
    const t = setInterval(() => {
      ping();
      if (last && Date.now() - last > 5000) setTwin(false);
    }, 2000);
    return () => {
      clearInterval(t);
      ch.close();
    };
  }, [code]);
  // 每个座位拿到身份时是哪台手机（匿名身份）：中途有人坐进来，拿它比——坐回自己原来的座位不提醒，坐到别人的座位才提醒
  const owner = useRef<Record<number, string>>({});
  for (const [k, x] of Object.entries(seats)) if (hasRole[k]) owner.current[Number(k)] = x.uid;
  const movedFrom: Record<number, number> = {};
  for (const n of pending) {
    const uid = seats[n]?.uid;
    if (!uid || owner.current[n] === uid) continue;
    const m = Object.entries(owner.current).find(([k, u]) => u === uid && Number(k) !== n);
    if (m) movedFrom[n] = Number(m[0]);
  }

  // 结束后：数 MVP 票，只公开票数（已经点了新开一局就不再写：那时正在清上一局，写回去会给玩家留下残缺的复盘）
  useEffect(() => {
    if (!code || want !== 'end' || meta?.phase !== 'end' || !meta.end || !acks) return;
    const { mvp, voters } = tallyMvp(acks, metaSeats(meta));
    if (JSON.stringify(mvp) === JSON.stringify(meta.end.mvp ?? {}) && voters === (meta.end.voters ?? 0)) return;
    const seated = metaSeats(meta).filter((n) => seats[n]);
    loadApi().then((api) => api.setMvp(code, mvp, voters, seated).catch((e) => setErr(api.roomError(e))));
  }, [code, want, meta, acks, seats]);

  const value = useMemo<HostRoom>(
    () => ({
      code,
      meta,
      seats,
      acks: acks ?? {},
      msgs: msgs ?? {},
      ready: !!acks && !!msgs,
      loaded: !!acks && !!msgs && seatsIn && !!rawMeta,
      online,
      err,
      busy,
      dealt: saved?.dealt ?? {},
      shown: saved?.shown ?? [],
      markShown: (n) => {
        if (code) save({ ...saved, code, shown: [...new Set([...(saved?.shown ?? []), n])] });
      },
      face,
      setFace: (ns) => {
        const next = [...new Set(ns)].sort((a, b) => a - b);
        onFace?.(next);
        // 告诉他本人：手机上的消息收走了也知道为什么，接下来等说书人当面找他
        if (!code || meta?.phase !== 'game') return;
        const add = next.filter((n) => !face.includes(n) && seats[n] && hasRole[n]);
        const back = face.filter((n) => !next.includes(n) && seats[n] && hasRole[n]);
        loadApi().then((api) => {
          for (const n of add)
            api.sendMsg(code, n, `F-${n}`, { card: { title: '说书人改成当面找你', big: [], ability: '这局接下来说书人会当面处理你的事：夜里低着头或闭着眼，等他轻拍你。手机上还没看完的消息已经收回，他会当面给你。' } }, false).catch(() => {});
          for (const n of back)
            api.sendMsg(code, n, `F-${n}`, { card: { title: '改回手机了', big: [], ability: '接下来说书人会把消息发到你的手机上。' } }, false).catch(() => {});
        });
      },
      phone: (n) => !!code && meta?.phase === 'game' && !!seats[n] && !!hasRole[n] && !face.includes(n),
      pending,
      twin,
      movedFrom,
      admit: async (n) => {
        const card = latestCards.current?.[n];
        if (!code || !card) throw new Error('no card');
        const api = await loadApi();
        await api.setRoleCard(code, n, card).catch((e) => {
          setErr(api.roomError(e));
          throw e;
        });
        // 确认是他本人：这台手机就是这个座位的了；改成当面过的也改回手机
        owner.current[n] = seats[n]?.uid ?? owner.current[n];
        if (face.includes(n)) onFace?.(face.filter((x) => x !== n));
      },
      open: async () => {
        setBusy(true);
        setErr(null);
        const api = await loadApi();
        try {
          save({ code: await api.createRoom(seatNs, title) });
        } catch (e) {
          setErr(api.roomError(e));
        }
        setBusy(false);
      },
      close: async () => {
        if (!code) return;
        const api = await loadApi();
        await api.closeRoom(code).catch(() => {});
        save(null);
      },
      free: async (n) => {
        if (!code) return;
        const api = await loadApi();
        await api.freeSeat(code, n).catch((e) => setErr(api.roomError(e)));
      },
      deal: async (cards) => {
        if (!code) return false;
        setBusy(true);
        setErr(null);
        const api = await loadApi();
        try {
          // 房间阶段不在这里改：等游戏进入发身份阶段，由上面的同步统一改成"游戏中"
          const ids = await api.dealRoles(code, cards);
          // 只重发给部分人时，其他人的记录保留
          save({ ...saved, code, dealt: { ...(saved?.dealt ?? {}), ...Object.fromEntries(Object.entries(ids).map(([n, id]) => [n, id])) } });
          setBusy(false);
          return true;
        } catch (e) {
          setErr(api.roomError(e));
          setBusy(false);
          return false;
        }
      },
      send: async (n, id, body, redo) => {
        if (!code) return;
        const old = msgs?.[n]?.[id];
        const reached = !!old && ['got', 'read'].includes(msgStatus(acks ?? {}, n, id));
        const changed = !!old && !sameBody(old, body);
        if (old && changed && reached && !old.ask) latestCorrect.current?.(n, old, body);
        const api = await loadApi();
        // 改了已经到他手机上的信息、或者让他重选：手机上标出来（"以这条为准" / "说书人请你重新选一次"）
        const fix = redo || (old?.ask ? !!answerOf(acks ?? {}, n, id) : !!old?.fix || (changed && reached));
        // 改成当面/改回手机的说明只是通知：说书人发来新消息就收起，不挡在新消息前面
        if (id !== `F-${n}` && msgs?.[n]?.[`F-${n}`]) api.clearMsg(code, n, `F-${n}`).catch(() => {});
        await api.sendMsg(code, n, id, body, fix).catch((e) => setErr(api.roomError(e)));
      },
      unsend: async (n, id) => {
        if (!code) return;
        const api = await loadApi();
        await api.clearMsg(code, n, id).catch(() => {});
      },
      setRole: async (n, card) => {
        if (!code) return;
        const api = await loadApi();
        await api.setRoleCard(code, n, card).catch((e) => setErr(api.roomError(e)));
      },
      publishEnd: async (end) => {
        if (!code) return;
        const api = await loadApi();
        const seated = meta ? metaSeats(meta).filter((n) => seats[n]) : [];
        await api.setEnd(code, end, seated).catch((e) => setErr(api.roomError(e)));
      },
      setAi: async (ai) => {
        if (!code) return;
        const api = await loadApi();
        await api.setAi(code, ai).catch((e) => setErr(api.roomError(e)));
      },
    }),
    [code, meta, rawMeta, seats, seatsIn, acks, msgs, online, err, busy, saved, seatNs, title, save, face, onFace, hasRole, pending.join(), twin], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return <RoomCtx.Provider value={value}>{children}</RoomCtx.Provider>;
}

/** 开局设置页上的房间卡片：没开房时问要不要开；开了显示入座情况 */
export function RoomCard({ seatNs }: { seatNs: number[] }) {
  const room = useRoom();
  const [sheet, setSheet] = useState(false);
  // 刚开好房间：直接把二维码弹出来
  const opened = useRef(false);
  useEffect(() => {
    if (room.code && opened.current) {
      opened.current = false;
      setSheet(true);
    }
  }, [room.code]);
  if (!room.code)
    return (
      <div className="card stack" style={{ gap: 8 }}>
        <b>玩家用自己的手机看身份？</b>
        <p className="dim">开一个房间，大家扫码选好自己的座位。发身份时每个人的角色直接出现在自己手机上，不用传手机。</p>
        <button
          className="btn btn-outline btn-block"
          disabled={room.busy}
          onClick={() => {
            opened.current = true;
            room.open();
          }}
        >
          开房间（扫码入座）
        </button>
        {room.err && <p className="card card-warn">{room.err}</p>}
      </div>
    );
  const sat = seatNs.filter((n) => room.seats[n]);
  if (!room.loaded)
    return (
      <div className="card stack" style={{ gap: 8 }}>
        <b>房间 {room.code}</b>
        {room.err ? <p className="card card-warn">{room.err}</p> : <p className="dim">正在读取房间里的座位…</p>}
      </div>
    );
  return (
    <div className={`card stack${sat.length < seatNs.length ? ' card-warn' : ''}`} style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <b>
          房间 {room.code} · 已入座 {sat.length} / {seatNs.length}
        </b>
        <button className="btn btn-sm btn-outline" onClick={() => setSheet(true)}>
          二维码和座位
        </button>
      </div>
      {sat.length < seatNs.length && (
        <p className="dim">
          还没入座：{seatNs.filter((n) => !room.seats[n]).map(seatLabel).join('、')}。让他们扫码选座。有人没手机或手机没电也可以不等：他的身份当面给他看，夜里当面叫醒他。
        </p>
      )}
      {sat.length < seatNs.length && <p className="dim">{SEAT_TIP}</p>}
      {!room.online && <p className="dim">这台设备断线了，正在重连…</p>}
      {room.err && <p className="card card-warn">{room.err}</p>}
      {sheet && <RoomSheet seatNs={seatNs} onClose={() => setSheet(false)} />}
    </div>
  );
}

/** 首页：房间还开着就提醒（玩家还坐在里面）；没开过就说一声有这个功能 */
export function RoomHomeNote() {
  const room = useRoom();
  const [sheet, setSheet] = useState(false);
  if (!room.code) return <p className="dim">想让玩家用自己的手机看身份、夜里在手机上选人？选好剧本和人数后可以开房间，大家扫码入座。</p>;
  const sat = Object.keys(room.seats).length;
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <b>
        房间 {room.code} 还开着{sat ? `（${sat} 人在座）` : ''}
      </b>
      <p className="dim">同一桌接着玩就选剧本开下一局，大家不用重新扫码。不玩了记得关掉房间。</p>
      <button className="btn btn-outline btn-sm" onClick={() => setSheet(true)}>
        二维码、座位、关闭房间
      </button>
      {sheet && <RoomSheet seatNs={[]} onClose={() => setSheet(false)} />}
    </div>
  );
}

/** 扫码入座：二维码、链接、每个座位谁坐了（AI 局的平板直接摆在桌上给大家扫） */
export function RoomJoin({ seatNs }: { seatNs: number[] }) {
  const room = useRoom();
  if (!room.code) return null;
  const link = roomLink(room.code);
  return (
    <div className="stack">
      <div className="stack" style={{ alignItems: 'center', gap: 8 }}>
        <Suspense fallback={<div style={{ width: 220, height: 220 }} />}>
          <Qr text={link} />
        </Suspense>
        <b style={{ fontSize: 22, letterSpacing: '0.1em' }}>房间 {room.code}</b>
        <input className="input" readOnly aria-label="房间链接" value={link} onFocus={(e) => e.target.select()} />
        {/^(localhost|127\.)/.test(location.hostname) && <p className="card card-warn">这台设备是用 localhost 打开的，手机扫码进不来。</p>}
      </div>
      <p className="card card-warn">{SEAT_TIP}</p>
      <SeatList seatNs={seatNs} />
    </div>
  );
}

/** 二维码、每个座位谁在线、空出座位、关房间 */
export function RoomSheet({ seatNs, onClose }: { seatNs: number[]; onClose: () => void }) {
  const room = useRoom();
  const ui = useUi();
  if (!room.code) return null;
  const inGame = room.meta?.phase === 'game';
  // 开局以后（游戏中、结束后）不用再讲怎么数座位
  const started = !!room.meta && room.meta.phase !== 'lobby';
  // 首页还没定人数：显示房间里上一局的座位
  const list = seatNs.length ? seatNs : room.meta ? metaSeats(room.meta) : [];
  const link = roomLink(room.code);
  return (
    <Sheet title={`房间 ${room.code}`} onClose={onClose}>
      <div className="stack">
        <div className="stack" style={{ alignItems: 'center', gap: 8 }}>
          <Suspense fallback={<div style={{ width: 220, height: 220 }} />}>
            <Qr text={link} />
          </Suspense>
          <input className="input" readOnly aria-label="房间链接" value={link} onFocus={(e) => e.target.select()} />
          {/^(localhost|127\.)/.test(location.hostname) && <p className="card card-warn">这台设备是用 localhost 打开的，手机扫码进不来。</p>}
        </div>
        {/* 还没读到房间：座位先不显示（不然全写"没人"） */}
        {!room.loaded ? (
          room.err ? <p className="card card-warn">{room.err}</p> : <p className="dim">正在读取房间里的座位…</p>
        ) : (
          <>
            {/* 游戏中不用再讲怎么数座位：只看谁在线 */}
            <p className="dim">{started ? '绿点是在线，灰点是手机断线。没用手机、改成当面的人夜里轻拍叫醒。' : SEAT_TIP}</p>
            <SeatList seatNs={list} />
          </>
        )}
        {/* 游戏中不关房间（复盘要发到手机上）：不想用手机了就全部改成当面，打完以后再关 */}
        {inGame ? (
          list.some((n) => room.seats[n] && !room.face.includes(n)) && (
            <ConfirmButton
              label="所有人改成当面"
              confirmLabel="再点一次：这局剩下的全部当面进行"
              onConfirm={() => {
                room.setFace([...room.face, ...list]);
                onClose();
                ui.toast('已改成全部当面');
              }}
            />
          )
        ) : (
          <ConfirmButton
            label="关闭房间"
            confirmLabel="再点一次：关闭房间，所有玩家退出"
            onConfirm={() =>
              room.close().then(() => {
                onClose();
                ui.toast('房间已关');
              })
            }
          />
        )}
      </div>
    </Sheet>
  );
}

function SeatList({ seatNs, status }: { seatNs: number[]; status?: (n: number) => ReactNode }) {
  const room = useRoom();
  return (
    <div className="stack" style={{ gap: 6 }}>
      {seatNs.map((n) => {
        const x = room.seats[n];
        return (
          <div key={n} className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, flex: 'none', background: x ? (x.online ? 'var(--good)' : 'var(--text-3)') : 'transparent', border: '1px solid var(--text-3)' }} />
            <span className="grow">
              {seatLabel(n)} {x ? x.name || '' : <span className="dim">{room.meta && room.meta.phase !== 'lobby' ? '没用手机（当面）' : '没人'}</span>}
              {x && (
                <span className="dim">
                  {room.pending.includes(n) ? ' · 刚坐进来，等你确认是本人' : room.meta?.phase === 'game' && room.face.includes(n) ? ' · 改成当面了' : x.online ? ' · 在线' : ' · 断线'}
                </span>
              )}
              {room.meta?.phase === 'game' && room.meta.table && !(room.meta.table.alive ?? []).includes(n) && <span className="dim"> · 已死</span>}
            </span>
            {status?.(n)}
            {x && !status && room.meta?.phase === 'game' && !room.pending.includes(n) && (
              <button className="btn btn-ghost btn-sm" onClick={() => room.setFace(room.face.includes(n) ? room.face.filter((y) => y !== n) : [...room.face, n])}>
                {room.face.includes(n) ? '改回手机' : '改成当面'}
              </button>
            )}
            {/* 游戏结束了，空出座位没有用 */}
            {x && !status && room.meta?.phase !== 'end' &&
              (room.meta?.phase === 'game' ? (
                <ConfirmButton className="btn btn-ghost btn-sm" label="空出" ariaLabel={`空出 ${seatLabel(n)}`} confirmLabel="确认空出" onConfirm={() => room.free(n)} />
              ) : (
                <button className="btn btn-ghost btn-sm" aria-label={`空出 ${seatLabel(n)}`} onClick={() => room.free(n)}>
                  空出
                </button>
              ))}
          </div>
        );
      })}
    </div>
  );
}

const STATUS_TEXT = { none: '没发出', sent: '发出了，还没到', got: '已送达，还没看', read: '已看' } as const;

/** 房间发身份：所有人同时在自己手机上看，全部看完才入夜 */
export function RoomDealScreen({ seatNs, hand = [], fakes, onResend, onDone }: {
  seatNs: number[];
  /** 没手机的人：当面给他看 */
  hand?: { n: number; shown: boolean; show: () => void }[];
  fakes: { n: number; role: string; shown: string }[];
  onResend: () => void;
  onDone: () => void;
}) {
  const room = useRoom();
  const st = (n: number) => msgStatus(room.acks, n, room.dealt[n]);
  const left = [...seatNs.filter((n) => st(n) !== 'read'), ...hand.filter((h) => !h.shown).map((h) => h.n)].sort((a, b) => a - b);
  return (
    <main className="main">
      <div className="stack">
        <div className="step-head">
          <span className="kicker">发身份 · 房间 {room.code}</span>
          <h2>{left.length ? `等大家看身份（还剩 ${left.length} 人）` : '大家都看完了'}</h2>
        </div>
        {seatNs.length > 0 && <p className="muted">
          {hand.length ? '用手机的人' : '每个人'}的角色已经发到自己手机上。看完点"看完了"，这里会变成"已看"。之后他们随时能在手机上再看自己的角色。有人手机没电或断线，点他旁边的"改成当面"，当面给他看。
        </p>}
        {fakes.length > 0 && (
          <div className="card card-warn stack" style={{ gap: 4 }}>
            <b>这些人手机上看到的不是真实身份，别说漏：</b>
            {fakes.map((f) => (
              <p key={f.n}>
                {seatLabel(f.n)} 是{f.role}，看到的是【{f.shown}】
              </p>
            ))}
          </div>
        )}
        {seatNs.length > 0 && <div className="card">
          {!room.loaded ? (
            <p className="dim">正在读取谁看过了…</p>
          ) : (
          <SeatList
            seatNs={seatNs}
            status={(n) => (
              <>
                <span className={st(n) === 'read' ? 'good' : 'dim'}>{STATUS_TEXT[st(n)]}</span>
                {/* 手机没电、断线：不用等，改成当面给他看（之后在房间里还能改回手机） */}
                {st(n) !== 'read' && (
                  <button className="btn btn-ghost btn-sm" style={{ flex: 'none', whiteSpace: 'nowrap' }} aria-label={`${seatLabel(n)} 手机不行：改成当面给他看`} onClick={() => room.setFace([...room.face, n])}>
                    改成当面
                  </button>
                )}
              </>
            )}
          />
          )}
        </div>}
        {hand.length > 0 && (
          <div className="card stack" style={{ gap: 8 }}>
            <b>没用手机的人：叫到一边，当面给他看</b>
            {hand.map((h) => (
              <div key={h.n} className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
                <span className="grow">{seatLabel(h.n)}</span>
                {h.shown && <span className="good">已看</span>}
                <button className={`btn btn-sm ${h.shown ? 'btn-ghost' : 'btn-outline'}`} aria-label={`${h.shown ? '再给他看一次' : '给他看'}：${seatLabel(h.n)}的身份`} onClick={h.show}>
                  {h.shown ? '再给他看一次' : '给他看'}
                </button>
              </div>
            ))}
          </div>
        )}
        {room.err && <p className="card card-warn">{room.err}</p>}
        {seatNs.some((n) => st(n) !== 'read') && (
          <ConfirmButton
            className="btn btn-outline btn-block"
            label="有人没收到？重发给还没看的人"
            confirmLabel={`再点一次：重新发给 ${seatNs.filter((n) => st(n) !== 'read').map(seatLabel).join('、')}`}
            onConfirm={onResend}
          />
        )}
      </div>
      <BottomBar>
        <button className="btn btn-primary btn-block" disabled={!room.loaded || left.length > 0} onClick={onDone}>
          {!room.loaded ? '正在读取…' : left.length ? `还有 ${left.map(seatLabel).join('、')} 没看完` : '入夜'}
        </button>
      </BottomBar>
    </main>
  );
}

/** 游戏中有人刚用手机坐进来：确认是本人再把身份发给他 */
export function RoomJoinAlert() {
  const room = useRoom();
  const ui = useUi();
  // 说书人往下滚着看步骤时看不到上面的提醒：底部多一条，点了回到上面
  const box = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const has = room.pending.length > 0;
  useEffect(() => {
    const el = box.current;
    if (!has || !el || typeof IntersectionObserver === 'undefined') return setAway(false);
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [has]);
  if (!room.pending.length && !room.twin) return null;
  return (
    <div ref={box} className="stack" style={{ gap: 8, padding: '8px 16px' }}>
      {has && away && (
        <button className="btn btn-primary btn-sm join-pill" onClick={() => window.scrollTo({ top: 0 })}>
          {room.pending.map((n) => seatLabel(n)).join('、')} 刚坐进来，等你确认：点这里回到上面
        </button>
      )}
      {room.twin && <p className="card card-warn">这台设备上还有另一个页面也开着房间 {room.code}，两个页面会互相改。两个页面都会显示这句：留下你手上正在用的这个页面，关掉另一个（其它标签页里的）。</p>}
      {room.pending.map((n) => (
        <div key={n} className="card card-warn stack" style={{ gap: 8 }}>
          <p>
            {seatLabel(n)} 刚用手机坐进了房间{room.seats[n]?.name ? `（${room.seats[n].name}）` : ''}。确认是 {seatLabel(n)} 本人，再把他的身份发到这台手机上。
          </p>
          {room.movedFrom[n] !== undefined && room.movedFrom[n] !== n && (
            <p className="evil">注意：这台手机开局时坐的是 {seatLabel(room.movedFrom[n])}。看清楚是不是 {seatLabel(n)} 本人。</p>
          )}
          <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            {/* 发身份收不回来：要点两下；让他离座随时可以重来，点一下就行 */}
            <ConfirmButton
              className="btn btn-primary grow"
              label="是他：发身份"
              confirmLabel="再点：发身份"
              onConfirm={() =>
                room.admit(n).then(
                  () => ui.toast(`已把身份发到 ${seatLabel(n)} 手机上`),
                  () => ui.toast(`没发出去：看看网络，再点一次`),
                )
              }
            />
            <button className="btn btn-ghost grow" onClick={() => room.free(n)}>
              不是他：离座
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
