import { NewVersionBar } from './ui/NewVersion';
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { currentSlot, slotActor } from './engine/flow';
import { circleOrder, scriptOf, seatName } from './engine/core';
import { aiMissing } from './engine/ai';
import { SLOT_TITLE } from './engine/scripts';
import { useGame } from './store';
import { gameKey, track } from './archive';
import type { GameState } from './engine/types';
import type { MsgBody } from './room/protocol';
import { ConfirmButton, Sheet, ShowCard, TableCtx, UiCtx, useTableState, type CardContent, type Ui } from './ui/common';
import { DayScreen } from './ui/Day';
import { DealPhase } from './ui/Deal';
import { dealCard } from './ui/dealCard';
import { RoomJoinAlert, RoomProvider, RoomSheet, useRoom } from './ui/room/hostRoom';
import { PublicLog } from './ui/room/PlayerInfo';
import { EndScreen, LogView, Overlay, RolesRef, RulesSpeech, ScriptSheet } from './ui/End';
import { GrimoirePanel, SpyView, phaseText } from './ui/Grimoire';
import { Icon } from './ui/icons';
import { MiniGrimoire, NightScreen, nightProgress } from './ui/Night';
import { SetupScreen } from './ui/Setup';
import { Cover, TimerCtx, useTimerState } from './ui/Timer';

type Panel = 'grimoire' | 'cover' | 'menu' | 'roles' | 'rules' | 'log' | 'sheet' | 'room' | 'pub' | null;

// AI 说书人（平板放桌子中间）：用到时才加载
const AiApp = lazy(() => import('./ui/ai/AiApp'));

export default function App() {
  const g = useGame();
  const s = g.s;
  const timer = useTimerState();
  const [panel, setPanel] = useState<Panel>(null);
  const [card, setCard] = useState<{ c: CardContent; onDone?: () => void } | null>(null);
  const [spy, setSpy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const lastUndo = useRef(0);
  const table = useTableState();

  // 翻到新的一步（夜里换步骤、天亮、处决之后、发下一张身份……）就回到页面顶部，标题和关键提醒一打开就在眼前
  const screenKey = [
    s.phase, s.setupStep, s.dealIndex, s.night, s.ns?.slot ?? '',
    s.phase === 'night' && s.ns ? slotActor(s, currentSlot(s))?.n ?? '' : '',
    s.executed === undefined ? '' : 'x', s.winner ?? '',
  ].join('|');
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [screenKey]);

  useEffect(() => {
    if (!toast) return;
    // 字多的停久一点，来得及读完
    const t = setTimeout(() => setToast(null), Math.max(2200, toast.length * 150));
    return () => clearTimeout(t);
  }, [toast]);

  // 匿名计数：开了一局（同一局撤销重来只记一次）
  useEffect(() => {
    if (s.phase === 'deal') track('start', gameKey(s));
  }, [s.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // 每个白天的讨论计时都从头开始（新开一局、入夜时也清零）
  useEffect(() => timer.syncDay(s.phase === 'day' ? s.night : 0), [s.phase, s.night]); // eslint-disable-line react-hooks/exhaustive-deps

  const ui = useMemo<Ui>(
    () => ({
      showCard: (c, onDone) => setCard({ c, onDone }),
      openSpy: () => setSpy(true),
      toast: setToast,
    }),
    [],
  );

  const sub =
    s.phase === 'night'
      ? SLOT_TITLE[currentSlot(s)]
      : s.phase === 'day'
        ? '白天'
        : s.phase === 'deal'
          ? `${s.dealIndex + 1} / ${s.seats.length}`
          : s.phase === 'setup'
            ? '开局设置'
            : '复盘';
  // 手机上夜晚的步数写在顶栏（页面里那一行让给迷你魔典）
  const prog = s.phase === 'night' && s.ns ? nightProgress(s) : null;
  const hasSeats = s.seats.length > 0 && !(s.phase === 'setup' && s.setupStep === 'count');
  // 首页（选剧本）没有可撤销、可计时的东西
  const home = s.phase === 'setup' && s.setupStep === 'script';

  // 首页、选人数页还没定座位：房间先保留上一局的座位，别让玩家以为座位没了
  const seatNs = hasSeats ? s.seats.map((x) => x.n) : [];
  // 游戏中每个座位现在的角色卡：有人被"空出"后坐回来，房间自动把角色还给他
  const roleCards = s.phase === 'night' || s.phase === 'day' ? Object.fromEntries(s.seats.map((x) => [x.n, dealCard(s, x)])) : undefined;
  // 手机上的剧本角色表（AI 局写出一定不会出现的角色）
  const missing = s.ai ? aiMissing(s) : [];
  const travellers = s.seats.filter((x) => x.traveller && !x.left).map((x) => x.role);
  const script = hasSeats
    ? { name: scriptOf(s).name, roles: scriptOf(s).roles, ...(missing.length ? { missing } : {}), ...(s.fabled?.length ? { fabled: s.fabled } : {}), ...(travellers.length ? { travellers } : {}) }
    : undefined;
  // 手机上的圆桌：夜里死的人天亮才公布——夜里照"今晚死的人还活着"算
  // （撤销回到夜里时也跟着改回去，不留着白天公布过、现在已经不算数的死亡）
  // 天亮那一步说书人在念死讯：手机上也算白天、公布死亡
  const dawn = !s.ai && s.phase === 'night' && !!s.ns && currentSlot(s) === 'dawn';
  const ring =
    s.phase === 'setup'
      ? undefined
      : { order: circleOrder(s), alive: s.seats.filter((x) => x.alive || (s.phase === 'night' && !dawn && !!s.ns?.deaths.includes(x.n))).map((x) => x.n) };

  // 说书人改了已经发到玩家手机上的信息：复盘里写清楚他先看到什么、后来改成什么
  // 记成注记（fix）：不算游戏里发生的事，不改变推荐的随机种子
  // 只有数字的大字（例如"0"、厨师的数字）：有标题就只写标题（"场上没有外来者"），没标题写"数字 N"
  const cardText = (b: MsgBody) => {
    const big = (b.card.big ?? []).join('、');
    if (/^\d+$/.test(big)) return b.card.title ?? `数字 ${big}`;
    return [b.card.title, big].filter(Boolean).join('：');
  };
  const onCorrect = (n: number, before: MsgBody, after: MsgBody) =>
    g.tweak((st) =>
      st.log.push({ night: st.night, phase: st.phase === 'day' ? 'day' : 'night', fix: true, text: `说书人改了发给 ${seatName(n)} 的信息：先发的是「${cardText(before)}」，后来改成「${cardText(after)}」（手机上标了"以这条为准"）` }),
    );

  // AI 说书人局：平板是公共屏幕，不显示魔典、菜单这些说书人自己看的东西
  if (s.ai)
    return (
      <RoomProvider seatNs={seatNs} title={`${scriptOf(s).name} · AI 说书人`} phase={s.phase} ai roleCards={roleCards} script={script} table={ring}>
        <UiCtx.Provider value={ui}>
          <TableCtx.Provider value={table}>
            <TimerCtx.Provider value={timer}>
              <Suspense fallback={<p className="dim" style={{ padding: 24 }}>正在打开 AI 说书人…</p>}>
                <AiApp g={g} onExit={() => g.tweak((st) => delete st.ai)} onTakeover={g.dropAi} />
              </Suspense>
              {toast && <div className="toast" role="status">{toast}</div>}
            </TimerCtx.Provider>
          </TableCtx.Provider>
        </UiCtx.Provider>
      </RoomProvider>
    );

  let screen;
  if (s.phase === 'setup') screen = <SetupScreen g={g} onRules={() => setPanel('rules')} onRoles={() => setPanel('roles')} onSheet={() => setPanel('sheet')} />;
  else if (s.phase === 'deal') screen = <DealPhase g={g} />;
  else if (s.phase === 'night') screen = <NightScreen g={g} />;
  else if (s.phase === 'day') screen = <DayScreen g={g} />;
  else screen = <EndScreen g={g} />;

  return (
    <RoomProvider seatNs={seatNs} title={scriptOf(s).name} phase={dawn ? 'day' : s.phase} roleCards={roleCards} script={script} table={ring} onCorrect={onCorrect} face={s.face} onFace={(ns) => g.pin((st) => void (st.face = ns))}>
    <UiCtx.Provider value={ui}>
      <TableCtx.Provider value={table}>
      <TimerCtx.Provider value={timer}>
        <div className="app">
          <header className="topbar">
            <div className="title">
              <b>{s.phase === 'setup' ? '钟楼说书人' : phaseText(s)}</b>
              <small>
                {s.phase === 'deal' ? <DealSub fallback={sub} /> : sub}
                {prog && <span className="phone-only">{` · 第 ${prog.pos} 步 / 共约 ${prog.visible.length} 步`}</span>}
              </small>
            </div>
            {!home && <button
              className="icon-btn"
              aria-label="撤销上一步"
              title="撤销上一步"
              disabled={!g.canUndo}
              onClick={() => {
                // 防连点：快速点两下只撤销一步
                const now = Date.now();
                if (now - lastUndo.current < 700) return;
                lastUndo.current = now;
                const back = g.prev;
                g.undo();
                // 回到那一步的开头：标题看得见，提示条也不会压着正在读的那几行
                window.scrollTo({ top: 0 });
                setToast(back ? `已撤销，回到：${whereText(back)}` : '已撤销一步');
              }}
            >
              <Icon name="undo" />
            </button>}
            {hasSeats && (
              <button className="icon-btn" aria-label="魔典" title="魔典" onClick={() => setPanel('grimoire')}>
                <Icon name="book" />
              </button>
            )}
            {!home && (
              <button className="icon-btn" aria-label="一键盖屏，只显示计时器" title="一键盖屏，只显示计时器" onClick={() => setPanel('cover')}>
                <Icon name="timer" />
              </button>
            )}
            <button className="icon-btn" aria-label="菜单" title="菜单" onClick={() => setPanel('menu')}>
              <Icon name="menu" />
            </button>
            {prog && <MiniGrimoire s={s} onOpen={() => setPanel('grimoire')} />}
          </header>
          <RoomJoinAlert />
          {s.phase === 'setup' && <NewVersionBar />}
          {screen}
        </div>

        {panel === 'grimoire' && (
          <Overlay title="魔典" onClose={() => setPanel(null)}>
            <GrimoirePanel s={s} detail />
          </Overlay>
        )}
        {panel === 'roles' && <RolesRef sc={scriptOf(s)} onClose={() => setPanel(null)} />}
        {panel === 'rules' && <RulesSpeech sc={scriptOf(s)} fabled={s.fabled} onClose={() => setPanel(null)} />}
        {panel === 'log' && <LogView s={s} onClose={() => setPanel(null)} />}
        {panel === 'sheet' && <ScriptSheet sc={scriptOf(s)} onClose={() => setPanel(null)} />}
        {panel === 'room' && <RoomSheet seatNs={seatNs} onClose={() => setPanel(null)} />}
        {panel === 'pub' && <PubLogSheet onClose={() => setPanel(null)} />}
        {panel === 'menu' && (
          <Sheet title="菜单" onClose={() => setPanel(null)}>
            <div className="stack">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>台词风格</span>
                <div className="seg">
                  <button className={s.style === 'simple' ? 'on' : ''} onClick={() => g.tweak((st) => (st.style = 'simple'))}>
                    简洁
                  </button>
                  <button className={s.style === 'atmo' ? 'on' : ''} onClick={() => g.tweak((st) => (st.style = 'atmo'))}>
                    氛围
                  </button>
                </div>
              </div>
              <RoomMenuItem onOpen={() => setPanel('room')} />
              <PubLogItem onOpen={() => setPanel('pub')} />
              <button className="btn btn-ghost btn-block" onClick={() => setPanel('log')}>
                本局记录
              </button>
              <button className="btn btn-ghost btn-block" onClick={() => setPanel('sheet')}>
                剧本图（可以发给玩家）
              </button>
              <button className="btn btn-ghost btn-block" onClick={() => setPanel('roles')}>
                角色速查
              </button>
              <button className="btn btn-ghost btn-block" onClick={() => setPanel('rules')}>
                规则讲稿
              </button>
              <ConfirmButton
                label="新开一局"
                confirmLabel="再点一次：清空本局，重新开始"
                onConfirm={() => {
                  g.reset();
                  setPanel(null);
                }}
              />
            </div>
          </Sheet>
        )}
        {panel === 'cover' && <Cover onBack={() => setPanel(null)} />}
        {spy && <SpyView s={s} onDone={() => setSpy(false)} />}
        {card && (
          <ShowCard
            c={card.c}
            onDone={() => {
              const f = card.onDone;
              setCard(null);
              f?.();
            }}
          />
        )}
        {toast && <div className="toast" role="status">{toast}</div>}
      </TimerCtx.Provider>
      </TableCtx.Provider>
    </UiCtx.Provider>
    </RoomProvider>
  );
}

/** 开着房间时，菜单里能看二维码、谁在线，也在这里关房间 */
function RoomMenuItem({ onOpen }: { onOpen: () => void }) {
  const room = useRoom();
  if (!room.code) return null;
  return (
    <button className="btn btn-ghost btn-block" onClick={onOpen}>
      房间 {room.code}（二维码、谁在线、{room.meta?.phase === 'game' ? '改成当面' : '关闭房间'}）
    </button>
  );
}

/** 这局前面是 AI 带的：菜单里能看那一段的公开记录（谁举了手、谁的票用掉了） */
function PubLogItem({ onOpen }: { onOpen: () => void }) {
  const room = useRoom();
  if (!room.meta?.log) return null;
  return (
    <button className="btn btn-ghost btn-block" onClick={onOpen}>
      公开记录（AI 带的那一段）
    </button>
  );
}

function PubLogSheet({ onClose }: { onClose: () => void }) {
  const room = useRoom();
  return <PublicLog log={room.meta?.log ?? []} onClose={onClose} />;
}

/** 发身份时的顶栏：开着房间是大家同时看，不是一个一个传 */
function DealSub({ fallback }: { fallback: string }) {
  const room = useRoom();
  // 发了身份、又都改成当面的：不再说"发到手机上"
  const phones = Object.keys(room.dealt).filter((n) => !room.face.includes(Number(n))).length;
  return <>{!room.code ? fallback : phones ? '发到手机上，没手机的当面看' : '都当面看'}</>;
}

/** 撤销提示里说回到了哪一步 */
function whereText(s: GameState): string {
  if (s.phase === 'night') return `${phaseText(s)} · ${SLOT_TITLE[currentSlot(s)]}`;
  if (s.phase === 'deal') return `发身份（${s.dealIndex + 1} / ${s.seats.length}）`;
  if (s.phase === 'setup') return '开局设置';
  return phaseText(s);
}
