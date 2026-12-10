import { isEvil, scriptOf, seatName } from '../engine/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ROLES, TEAM_NAME, TRAVELLER_ROLES, isEvilTeam, roleName, type FabledId, type Team } from '../engine/roles';
import { SCRIPT_LIST, type ScriptDef } from '../engine/editions';
import { endLines } from '../engine/scripts';
import { rulesFor } from '../engine/rulesSpeech';
import type { GameState, LogEntry, Seat } from '../engine/types';
import type { Game } from '../store';
import { BottomBar, ConfirmButton, SayBox, useEscape } from './common';
import { useRoom } from './room/hostRoom';
import type { EndInfo } from '../room/protocol';
import { GrimoireCircle } from './Grimoire';
import { Icon } from './icons';
import { Emblem } from './Emblem';
import { drawResult, drawScriptSheet, endWhen, keyMoments } from './result';
import { archiveGame, archiveMvp, archivedMvp, askPersist, exportArchived, gameKey, loadArchive, scoreTimeline, track } from '../archive';

/** 记录按"开局 / 第N夜 / 第N天"分组 */
function logGroups(log: LogEntry[]) {
  const groups: { title: string; items: LogEntry[] }[] = [];
  for (const e of log) {
    const title = e.phase === 'setup' ? '开局' : e.phase === 'night' ? `第 ${e.night} 夜` : e.phase === 'day' ? `第 ${e.night} 天` : '结束';
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(e);
    else groups.push({ title, items: [e] });
  }
  return groups;
}

/** 按"开局 / 第N夜 / 第N天"分组的时间线 */
export function Timeline({ log }: { log: LogEntry[] }) {
  const groups = logGroups(log);
  if (!groups.length) return <p className="dim">还没有记录。开局以后，每晚谁做了什么、白天谁被提名和处决，都会按顺序记在这里，复盘时可以对着看。</p>;
  return (
    <div className="timeline">
      {groups.map((g, i) => (
        <div key={i}>
          <h4>{g.title}</h4>
          <ul>
            {g.items.map((e, j) => (
              <li key={j} className={e.truth === 'false' ? 'f' : ''}>
                {e.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function EndScreen({ g }: { g: Game }) {
  const s = g.s;
  const win = s.winner ?? 'good';
  const [result, setResult] = useState(false);
  const w = endWhen(s);
  return (
    <main className={`main endv3${win === 'evil' ? ' win-evil' : ''}`}>
      <div className="endv3-bg" />
      <div className="stack">
        <div className="hero">
          <Emblem team={win} size={96} />
          <div className="winner">{win === 'good' ? '善良阵营获胜' : '邪恶阵营获胜'}</div>
          <p className="why">{s.winReason}</p>
          <div className="facts">
            <div>
              <b>{s.count}</b>
              <small>人局</small>
            </div>
            <div>
              <b>{w.n}</b>
              <small>{w.unit}</small>
            </div>
            <div>
              <b>{s.seats.filter((x) => x.alive && !x.traveller).length}</b>
              <small>人存活</small>
            </div>
          </div>
        </div>
        <SayBox lines={endLines(win, s.style)} title="对所有人说" />
        <EndRoom s={s} />
        {(() => {
          const pol = s.seats.find((x) => x.role === 'politician');
          if (!pol || (isEvil(pol) ? 'evil' : 'good') === win) return null;
          return (
            <div className="card card-warn">
              <b>政客（{seatName(pol.n)}）：他的阵营输了</b>
              <p className="dim">如果你判断他是让自己阵营输掉的最大责任人（而且他没中毒醉酒），宣布他改换阵营，也算获胜。</p>
            </div>
          );
        })()}
        <Replay s={s} />
        <Saved s={s} hist={g.hist} />
        <p className="legal">钟楼说书人 · 非官方桌游辅助工具，与任何桌游发行方无关</p>
      </div>
      <BottomBar>
        <button className="btn btn-ghost" onClick={() => setResult(true)}>
          <Icon name="share" size={18} /> 结果图
        </button>
        <ConfirmButton className="btn btn-primary grow" label="新开一局" confirmLabel="再点一次：新开一局" onConfirm={g.reset} />
      </BottomBar>
      {result && <ResultImage s={s} onClose={() => setResult(false)} />}
    </main>
  );
}

/** 打完自动存进"我带过的局"；存不上要说出来。另外可以存一份到手机文件 */
function Saved({ s, hist }: { s: GameState; hist: GameState[] }) {
  const [ok] = useState(() => archiveGame(s, hist));
  useEffect(askPersist, []);
  useEffect(() => {
    const key = `${gameKey(s)}|${s.endedAt}`;
    track('end', key);
    if (localStorage.getItem('botc-room-st')) track('endRoom', key);
  }, [s]);
  const n = loadArchive().length;
  return (
    <div className="card stack" style={{ gap: 8 }}>
      {ok ? (
        <p>
          这一局已经存在这台手机上（首页「我带过的局」，现在共 {n} 局），新开一局也还在。
        </p>
      ) : (
        <p className="card card-warn">这台手机的浏览器空间满了，这一局没能存进「我带过的局」。想留着就用下面的按钮存一份到手机文件。</p>
      )}
      <p className="dim">只存在这个浏览器里：清浏览器数据、换手机就没了（iPhone 的 Safari 长时间不打开这个网站也可能被清掉）。</p>
      <button className="btn btn-ghost btn-sm" onClick={() => exportArchived({ key: gameKey(s), s, timeline: scoreTimeline(s, hist) })}>
        存一份到手机文件（换手机或清浏览器后还能找回）
      </button>
    </div>
  );
}

/** 复盘：完整魔典、关键时刻、每晚发生了什么（结束页和"我带过的局"共用） */
export function Replay({ s }: { s: GameState }) {
  return (
    <>
    <div className="card">
      <h3>复盘：完整魔典</h3>
      <p className="dim" style={{ marginBottom: 8 }}>
        可以把屏幕给大家传着看。
      </p>
      <GrimoireCircle s={s} readOnly hub={<b>{s.count} 人局{s.seats.length > s.count && <small><br />+{s.seats.length - s.count} 旅行者</small>}</b>} />
      <div className="rlegend">
        <span><i className="lg-good" />善良</span>
        <span><i className="lg-evil" />邪恶</span>
        <span><i className="lg-dead" />已死亡</span>
      </div>
      <div className="stack" style={{ gap: 4, marginTop: 12 }}>
        {s.seats.map((x) => (
          <div key={x.n} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', padding: '6px 0' }}>
            <span>
              <b>{seatName(x.n)}</b>{' '}
              <span className={isEvil(x) ? 'evil' : 'good'}>{roleText(x)}</span>
              {seatNote(s, x) && <span className="dim">（{seatNote(s, x)}）</span>}
            </span>
            <span className="dim">{fateText(x)}</span>
          </div>
        ))}
      </div>
    </div>
    <div className="card">
      <h3>这一局的关键时刻</h3>
      <ul className="moments">
        {keyMoments(s).map((m, i) => (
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
      <Timeline log={s.log} />
    </div>
    </>
  );
}

/** 复盘里一个座位的角色：中途换过的写"原来 → 现在" */
const roleText = (x: Seat) => (x.startRole !== x.role ? `${roleName(x.startRole)} → ${roleName(x.role)}` : roleName(x.role));
/** 复盘里的补充：以为自己是谁、阵营和角色类型不同、旅行者的阵营 */
function seatNote(s: GameState, x: Seat): string {
  if (x.role === 'drunk' && s.drunkFake) return `以为是${roleName(s.drunkFake)}`;
  if (x.role === 'lunatic' && s.lunaticFake) return `以为是${roleName(s.lunaticFake)}`;
  if ((x.role === 'marionette' || x.role === 'doll') && s.marionetteFake) return `以为是${roleName(s.marionetteFake)}`;
  if (x.traveller) return `旅行者，${x.traveller.alignment === 'evil' ? '邪恶' : '善良'}`;
  if (x.alignment) return `${x.alignment === 'evil' ? '邪恶' : '善良'}阵营`;
  return '';
}
const fateText = (x: Seat) => (x.alive ? '存活' : `第${x.death?.night}${x.death?.when === 'night' ? '夜' : '天'} ${x.death?.cause}`);

/** 发到每个玩家手机上的复盘 */
export function endInfo(s: GameState): EndInfo {
  return {
    at: s.endedAt ?? 0,
    game: gameKey(s),
    winner: s.winner ?? 'good',
    reason: s.winReason ?? '',
    seats: s.seats.map((x) => ({ n: x.n, role: roleText(x), evil: isEvil(x), fate: fateText(x), note: seatNote(s, x) || undefined })),
    moments: keyMoments(s),
    log: logGroups(s.log).map((g) => ({ title: g.title, items: g.items.map((e) => ({ text: e.text, f: e.truth === 'false' || undefined })) })),
  };
}

/** 房间开着：结束时把复盘发到每个人手机上，并显示 MVP 票数 */
function EndRoom({ s }: { s: GameState }) {
  const room = useRoom();
  const live = !!room.code && room.meta?.phase === 'end';
  const at = s.endedAt ?? 0;
  const published = room.meta?.end?.at;
  const latest = useRef({ room, s });
  latest.current = { room, s };
  useEffect(() => {
    if (live && published !== at) latest.current.room.publishEnd(endInfo(latest.current.s));
  }, [live, published, at]);
  const end = room.meta?.end;
  // 票数写进「我带过的局」：以后回看也知道 MVP 是谁
  const mvpKey = end?.at === at ? JSON.stringify([end.mvp ?? {}, end.voters ?? 0]) : '';
  useEffect(() => {
    if (mvpKey) {
      const [votes, voters] = JSON.parse(mvpKey);
      if (voters) archiveMvp(latest.current.s, votes, voters);
    }
  }, [mvpKey]);
  if (!room.code) return <ClosedMvp s={s} />;
  const ranked = Object.entries(end?.mvp ?? {}).sort((a, b) => b[1] - a[1]);
  // 已经离场的旅行者不算（他们不在房间里了）
  const present = s.seats.filter((x) => !x.left);
  const total = present.filter((x) => room.seats[x.n]).length;
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <b>房间 {room.code}：{end ? '复盘已经发到每个人手机上' : '正在把复盘发到每个人手机上…'}</b>
      <p className="dim">每个人手机上能看到所有人的身份、关键时刻和每晚发生了什么，还可以匿名投一票 MVP（不能投自己）。</p>
      <p>
        MVP 投票：{end?.voters ?? 0} / {total} 人已投
        {ranked.length > 0 && <>　{ranked.map(([n, v]) => `${seatName(Number(n))} ${v} 票`).join('，')}</>}
      </p>
      {total > 0 && (end?.voters ?? 0) >= total && ranked.length > 0 && (
        <p className="card" style={{ textAlign: 'center' }}>
          {total < present.length ? `用手机的 ${total} 人都投完了` : '大家都投完了'}：本局 MVP 是 <b>{topOf(ranked)}</b>（{ranked[0][1]} 票）
        </p>
      )}
    </div>
  );
}

const topOf = (ranked: [string, number][]) =>
  ranked
    .filter(([, v]) => v === ranked[0][1])
    .map(([n]) => seatName(Number(n)))
    .join('、');

/** 房间关了：票数从「我带过的局」里拿（关房前收到的最后一次），宣布 MVP 时还看得到 */
function ClosedMvp({ s }: { s: GameState }) {
  const mvp = archivedMvp(s);
  if (!mvp?.voters) return null;
  const ranked = Object.entries(mvp.votes).filter(([, v]) => typeof v === 'number' && v > 0).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <b>MVP 投票（房间已关，这是关房前收到的票）</b>
      <p>
        {mvp.voters} 人投了：{ranked.map(([n, v]) => `${seatName(Number(n))} ${v} 票`).join('，')}
      </p>
      <p className="card" style={{ textAlign: 'center' }}>
        票最多的是 <b>{topOf(ranked)}</b>（{ranked[0][1]} 票）
      </p>
    </div>
  );
}

/** 结果图：发到群里用（图上只有座位号、角色和胜负，写明非官方工具） */
function ResultImage({ s, onClose }: { s: GameState; onClose: () => void }) {
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    drawResult(s).then(setImg, () => setMsg('生成失败，请关掉再试一次。'));
  }, [s]);
  const name = `钟楼说书人-${scriptOf(s).name}-${s.winner === 'evil' ? '邪恶' : '善良'}获胜.png`;
  const share = async () => {
    if (!img) return;
    setMsg('');
    try {
      const file = new File([img.blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: '这一局的结果' });
      else setMsg('这个浏览器不能直接分享图片：长按上面的图片，选"发送给朋友"或"保存图片"。');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setMsg('分享失败：长按上面的图片，选"发送给朋友"或"保存图片"。');
    }
  };
  return (
    <Overlay title="结果图" onClose={onClose}>
      {img ? <img className="result-img" src={img.url} alt="这一局的结果图" /> : <p className="dim">正在生成……</p>}
      {/* 图比屏幕高时，分享和保存也一直在底部看得见 */}
      <div className="row sticky-actions">
        <button className="btn btn-primary grow" disabled={!img} onClick={share}>
          分享到群里
        </button>
        <a className="btn btn-outline grow" href={img?.url} download={name}>
          保存图片
        </a>
      </div>
      {msg && <p className="dim" style={{ marginTop: 8 }}>{msg}</p>}
      <p className="dim" style={{ marginTop: 8 }}>在微信里打开时，长按图片就能直接发给朋友或保存。</p>
    </Overlay>
  );
}

/* ---------------- 参考页 ---------------- */

export function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEscape(onClose, box);
  return (
    <div ref={box} tabIndex={-1} className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="obody">
        <div className="ohead">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="关闭" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function RolesRef({ sc, onClose }: { sc: ScriptDef; onClose: () => void }) {
  const teams: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];
  return (
    <Overlay title={`角色速查 · ${sc.name}`} onClose={onClose}>
      {teams.map((t) => (
        <div key={t} style={{ marginBottom: 18 }}>
          <h3 style={{ fontSize: 18, color: isEvilTeam(t) ? 'var(--evil)' : 'var(--good)', margin: '8px 0 0' }}>{TEAM_NAME[t]}</h3>
          {sc.roles.map((id) => ROLES[id]).filter((r) => r.team === t).map((r) => (
            <div key={r.id} className="ref-role">
              <h3>{r.name}</h3>
              <p>{r.ability}</p>
              <ul>
                {r.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
      <div style={{ marginBottom: 18 }}>
        <h3 style={{ fontSize: 18, color: 'var(--gold)', margin: '8px 0 0' }}>{TEAM_NAME.traveller}（人多或有人早退时用）</h3>
        {TRAVELLER_ROLES.map((id) => ROLES[id]).map((r) => (
          <div key={r.id} className="ref-role">
            <h3>{r.name}</h3>
            <p>{r.ability}</p>
            <ul>
              {r.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Overlay>
  );
}

/** 剧本图：给不熟这个剧本的人看，也可以发给玩家。没有现成图片的（梦殒春宵、自由配板）由网页画一张 */
export function ScriptSheet({ sc: start, onClose }: { sc: ScriptDef; onClose: () => void }) {
  const [sc, setSc] = useState<ScriptDef>(start);
  const [msg, setMsg] = useState('');
  const [drawn, setDrawn] = useState<{ id: string; url: string; blob: Blob } | null>(null);
  const tabs = start.id === 'custom' ? [start, ...SCRIPT_LIST] : SCRIPT_LIST;
  useEffect(() => {
    if (sc.image) return;
    let live = true;
    drawScriptSheet(sc).then((r) => live && setDrawn({ id: sc.name, ...r }));
    return () => {
      live = false;
    };
  }, [sc]);
  const gen = !sc.image ? (drawn?.id === sc.name ? drawn : null) : null;
  const src = sc.image ? `${import.meta.env.BASE_URL}scripts/${sc.image}` : (gen?.url ?? '');
  const ext = sc.image ? 'jpg' : 'png';
  const share = async () => {
    setMsg('');
    try {
      const blob = gen ? gen.blob : await (await fetch(src)).blob();
      const file = new File([blob], `${sc.name}.${ext}`, { type: gen ? 'image/png' : 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `血染钟楼剧本：${sc.name}` });
      else setMsg('这个浏览器不能直接分享图片：长按上面的图片，选"发送给朋友"或"保存图片"。');
    } catch (e) {
      // 用户自己取消分享不算出错
      if ((e as Error)?.name !== 'AbortError') setMsg('分享失败：长按上面的图片，选"发送给朋友"或"保存图片"。');
    }
  };
  return (
    <Overlay title={`剧本图 · ${sc.name}`} onClose={onClose}>
      {/* 剧本多：横着一行滑动，官方和中文社区分开，不占半屏 */}
      <div className="tab-strip" role="tablist" aria-label="换一个剧本">
        {[
          { name: '官方', xs: tabs.filter((x) => !x.community) },
          { name: '中文社区', xs: tabs.filter((x) => x.community) },
        ].map((grp) => (
          <div key={grp.name} className="row" style={{ gap: 6, flexWrap: 'nowrap', alignItems: 'center' }}>
            <span className="dim" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{grp.name}</span>
            {grp.xs.map((x) => (
              <button
                key={x.id}
                role="tab"
                aria-selected={x.id === sc.id}
                className={`btn btn-sm ${x.id === sc.id ? 'btn-primary' : 'btn-outline'}`}
                style={{ whiteSpace: 'nowrap' }}
                ref={(el) => {
                  if (el && x.id === sc.id) el.scrollIntoView({ block: 'nearest', inline: 'center' });
                }}
                onClick={() => { setSc(x); setMsg(''); }}
              >
                {x.name}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="row" style={{ margin: '10px 0 8px' }}>
        <button className="btn btn-primary grow" onClick={share}>
          分享给玩家
        </button>
        <a className="btn btn-outline grow" href={src} download={`${sc.name}.${ext}`}>
          保存图片
        </a>
      </div>
      {msg && <p className="dim" style={{ marginBottom: 8 }}>{msg}</p>}
      <p className="dim" style={{ marginBottom: 8 }}>
        {sc.min}–{sc.max} 人 · {sc.roles.length} 个角色。双指可以放大看。屏幕上调暗了一点，免得夜里晃到玩家；分享和保存的是原图。
      </p>
      {src ? (
        <img src={src} alt={`${sc.name}剧本图`} style={{ width: '100%', borderRadius: 8, display: 'block', filter: 'brightness(0.8)' }} />
      ) : (
        <p className="dim">正在画剧本图……</p>
      )}
      <p className="dim" style={{ marginTop: 8 }}>在微信里打开时，长按图片就能直接发给朋友或保存。</p>
    </Overlay>
  );
}

export function RulesSpeech({ sc, fabled = [], onClose }: { sc: ScriptDef; fabled?: FabledId[]; onClose: () => void }) {
  return (
    <Overlay title="规则讲稿（约 5 分钟）" onClose={onClose}>
      <p className="dim" style={{ marginBottom: 12 }}>
        开局前念给新玩家听。照着读就行。
      </p>
      <div className="stack">
        {rulesFor(sc, fabled).map((sec) => (
          <div key={sec.title} className="say">
            <div className="lbl">{sec.title}</div>
            {sec.lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        ))}
      </div>
    </Overlay>
  );
}

export function LogView({ s, onClose }: { s: GameState; onClose: () => void }) {
  return (
    <Overlay title="本局记录" onClose={onClose}>
      <Timeline log={s.log} />
    </Overlay>
  );
}
