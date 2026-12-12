import { useMemo, useState } from 'react';
import { HistoryLinks } from './Archive';
import { AI_DEFAULTS, AI_SCRIPTS } from '../engine/ai';
import { FABLED, FABLED_LIST, ROLES, TEAM_NAME, isEvilTeam, isPuppet, roleName, type FabledId, type RoleId, type Team } from '../engine/roles';
import { recommend, setupLabel, balance } from '../engine/balance';
import { actorFor, addLog, inPlay, isEvil, lilMonsta, scriptOf, seatName } from '../engine/core';
import { SCRIPTS, SCRIPT_LIST, type ScriptDef, type ScriptId } from '../engine/editions';
import { defaultRng } from '../engine/rng';
import {
  DISTRIBUTION, F4, MAX_F4, alchemistChoices, amnesiacChoices, bluffChoicesWith, bluffPool, drunkFakeChoices, evilTownsfolkChoices, godfatherChoices, godfatherModFor,
  marionetteFakeChoices, redHerringChoices, replaceDemon, replaceRole, rerollRoles, sentinelChoices, setAlchemistAbility, setCount, setEvilTownsfolk,
  setGodfatherDelta, setScript, setSentinelDelta, setupReasons, shuffleSeats, startDeal, swapSeats, toggleFabled, setTwin, twinChoices,
  puzzleDrunkChoices, boffinChoices, MEZE_WORDS, normalizeOutsiders,
} from '../engine/setup';
import { stepRng, type Game } from '../store';
import { BottomBar, ChoicePanel, ConfirmButton, Sheet, SeatPicker } from './common';
import { AddTravellerSheet } from './Travellers';
import { removeTravellerAtSetup } from '../engine/travellers';
import { GrimoireCircle } from './Grimoire';
import { ScriptSheet } from './End';
import { CustomBoard } from './Custom';
import { Catalog } from './Catalog';
import { Icon } from './icons';
import { dealCard } from './dealCard';
import { RoomCard, RoomHomeNote, useRoom } from './room/hostRoom';

export function SetupScreen({ g, onRules, onRoles, onSheet }: { g: Game; onRules: () => void; onRoles: () => void; onSheet: () => void }) {
  if (g.s.setupStep === 'script') return <ScriptStep g={g} />;
  if (g.s.setupStep === 'count') return <CountStep g={g} onRules={onRules} onRoles={onRoles} onSheet={onSheet} />;
  if (g.s.setupStep === 'roles') return <RolesStep g={g} />;
  return <SeatsStep g={g} onRules={onRules} />;
}

function ScriptStep({ g }: { g: Game }) {
  const [sheet, setSheet] = useState<ScriptDef | null>(null);
  const [mode, setMode] = useState<'list' | 'custom' | 'catalog'>('list');
  if (mode === 'custom') return <CustomBoard g={g} onBack={() => setMode('list')} />;
  return (
    <main className="main home-scene">
      <div className="stack">
        <div className="hero">
          <h1>钟楼说书人</h1>
          <p className="sub">一步一屏带你主持一整局</p>
        </div>
        <HistoryLinks />
        <RoomHomeNote />
        <h2 style={{ fontSize: 22 }}>玩哪个剧本？</h2>
        <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => document.getElementById('community')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          <Icon name="chevronDown" size={18} /> 跳到中文社区剧本（{SCRIPT_LIST.filter((sc) => sc.community).length} 个）
        </button>
        <div className="choices">
          {SCRIPT_LIST.filter((sc) => !sc.community).map((sc) => (
            <div key={sc.id} className="stack" style={{ gap: 4 }}>
              <button className="choice" style={{ padding: '14px 16px' }} onClick={() => g.commit((s) => setScript(s, sc.id as ScriptId))}>
                <div className="top">
                  <span className="lab" style={{ fontFamily: 'var(--serif)', fontSize: 22 }}>
                    {sc.name}
                  </span>
                  <span className="tag tag-mid">
                    {sc.min === sc.max ? sc.min : `${sc.min}–${sc.max}`} 人
                  </span>
                </div>
                <span className="why">{sc.blurb}</span>
                <span className="dim" style={{ fontSize: 13 }}>
                  {sc.roles.length} 个角色{sc.fabled.length ? ` · 传奇角色：${sc.fabled.map((f) => FABLED[f].name).join('、')}` : ''}
                </span>
              </button>
              <button className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-end' }} onClick={() => setSheet(sc)}>
                看{sc.name}的剧本图
              </button>
            </div>
          ))}
        </div>
        <h2 id="community" style={{ fontSize: 22, marginTop: 8, scrollMarginTop: 72 }}>中文社区剧本</h2>
        <p className="dim">玩家圈子里流行的板子，带了不少原创角色。目前只能真人说书人带（AI 说书人还不支持）；原创角色的处理写在每一步的「这个角色怎么处理」里。</p>
        <div className="choices">
          {SCRIPT_LIST.filter((sc) => sc.community).map((sc) => (
            <div key={sc.id} className="stack" style={{ gap: 4 }}>
              <button className="choice" style={{ padding: '14px 16px' }} onClick={() => g.commit((s) => setScript(s, sc.id as ScriptId))}>
                <div className="top">
                  <span className="lab" style={{ fontFamily: 'var(--serif)', fontSize: 22 }}>
                    {sc.name}
                  </span>
                  <span className="tag tag-mid">
                    {sc.min === sc.max ? sc.min : `${sc.min}–${sc.max}`} 人
                  </span>
                </div>
                <span className="why">{sc.blurb}</span>
                <span className="dim" style={{ fontSize: 13 }}>
                  {sc.roles.length} 个角色{sc.fabled.length ? ` · 传奇角色：${sc.fabled.map((f) => FABLED[f].name).join('、')}` : ''}
                </span>
              </button>
              <button className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-end' }} onClick={() => setSheet(sc)}>
                看{sc.name}的剧本图
              </button>
            </div>
          ))}
        </div>
        <h2 style={{ fontSize: 22, marginTop: 8 }}>手上的板子这里没有？</h2>
        <p className="dim">自己挑角色凑一个板子，网页照样一步一步带你主持。</p>
        <div className="row">
          <button className="btn btn-outline grow" onClick={() => setMode('custom')}>
            自由配板
          </button>
          <button className="btn btn-outline grow" onClick={() => setMode('catalog')}>
            角色大全
          </button>
        </div>
        <h2 style={{ fontSize: 22, marginTop: 8 }}>没有说书人？</h2>
        <p className="dim">让网页当说书人：一台平板放在桌子中间念台词、倒计时、数票，大家用自己的手机看身份、夜里选人、白天提名投票。目前支持{AI_SCRIPTS.map((id) => SCRIPTS[id].name).join('、')}。</p>
        <button
          className="btn btn-outline btn-block"
          onClick={() =>
            g.commit((s) => {
              setScript(s, 'tb');
              s.ai = { ...AI_DEFAULTS };
              s.setupStep = 'count';
            })
          }
        >
          AI 说书人
        </button>
      </div>
      {sheet && <ScriptSheet sc={sheet} onClose={() => setSheet(null)} />}
      {mode === 'catalog' && <Catalog onClose={() => setMode('list')} onCustom={() => setMode('custom')} />}
    </main>
  );
}

function CountStep({ g, onRules, onRoles, onSheet }: { g: Game; onRules: () => void; onRoles: () => void; onSheet: () => void }) {
  const sc = scriptOf(g.s);
  const counts = Array.from({ length: sc.max - sc.min + 1 }, (_, i) => i + sc.min);
  return (
    <main className="main home-scene">
      <div className="stack">
        <div className="step-head">
          <span className="kicker">
            剧本：{sc.name}（{sc.min}–{sc.max} 人）
          </span>
          <h2>几个人玩？</h2>
        </div>
        <p className="dim">不算说书人。选好后网页会自动配一套均衡的角色。超过 {sc.max} 人就选 {sc.max}，多出来的人下一步加成旅行者。</p>
        <div className="count-grid">
          {counts.map((n) => {
            const [t, o, m] = DISTRIBUTION[n];
            return (
              <button key={n} className="btn btn-ghost" onClick={() => g.commit((s) => setCount(s, n, defaultRng))}>
                {n}
                <small>
                  {t}镇 {o}外 {m}爪 1恶
                </small>
              </button>
            );
          })}
        </div>
        <div className="row">
          <button className="btn btn-outline btn-sm grow" onClick={onRules}>
            给新玩家的规则讲稿
          </button>
          <button className="btn btn-outline btn-sm grow" onClick={onRoles}>
            角色速查
          </button>
          <button className="btn btn-outline btn-sm grow" onClick={onSheet}>
            剧本图
          </button>
        </div>
        <button className="btn btn-outline btn-sm" onClick={() => g.commit((s) => (s.setupStep = 'script'))}>
          换剧本
        </button>
      </div>
    </main>
  );
}

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

function RolesStep({ g }: { g: Game }) {
  const s = g.s;
  const sc = scriptOf(s);
  const [edit, setEdit] = useState<number | 'demon' | null>(null);
  const roles = s.seats.map((x) => x.role);
  const reasons = setupReasons(s.demonChar ? [...roles, s.demonChar] : roles);
  const label = setupLabel(s.setupZ);
  const demons = sc.roles.filter((r) => ROLES[r].team === 'demon');
  const editRole = edit === 'demon' ? s.demonChar! : edit !== null ? s.seats[edit - 1].role : null;
  return (
    <main className="main">
      <div className="stack">
        <div className="step-head">
          <span className="kicker">
            {sc.name} · 开局设置 · 第 1 步 / 共 2 步
          </span>
          <h2>{s.count} 人的角色</h2>
        </div>
        <div className={`card${label === '均衡' ? '' : ' card-warn'}`}>
          <b>配板强度：{label}</b>
          {reasons.length > 0 && (
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }} className="muted">
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {label !== '均衡' && <p className="dim" style={{ marginTop: 6 }}>新手建议点「换一套」，选到"均衡"再开。</p>}
        </div>
        {TEAMS.map((t) => {
          const xs = s.seats.filter((x) => ROLES[x.role].team === t);
          const lil = t === 'demon' && lilMonsta(s);
          if (!xs.length && !lil) return null;
          const canEdit = t !== 'demon' || demons.length > 1;
          return (
            <div key={t} className="stack" style={{ gap: 8 }}>
              <div className="dim">
                {TEAM_NAME[t]}（{lil ? '无人扮演' : xs.length}）{canEdit && ' · 点角色可以换'}
              </div>
              <div className="role-grid">
                {lil && (
                  <button className="role-chip evil-c" onClick={() => setEdit('demon')}>
                    小怪宝 <small>没有玩家扮演，多一个爪牙</small>
                  </button>
                )}
                {xs.map((x) => (
                  <button key={x.n} className={`role-chip${isEvilTeam(t) ? ' evil-c' : ''}`} onClick={() => canEdit && setEdit(t === 'demon' ? 'demon' : x.n)}>
                    {roleName(x.role)}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <SpecialGameNotes s={s} />
        <RoomCard seatNs={s.seats.map((x) => x.n)} />
        <FabledCard g={g} />
        {godfatherModFor(s) && <GodfatherCard g={g} />}
        <button className="btn btn-outline btn-sm" onClick={() => g.commit((st) => (st.setupStep = 'count'))}>
          改人数
        </button>
      </div>
      {editRole && (
        <RolePicker
          team={ROLES[editRole].team}
          current={editRole}
          taken={s.demonChar ? [...roles, s.demonChar] : roles}
          pool={sc.roles}
          onPick={(r) => {
            g.commit((st) => (edit === 'demon' ? replaceDemon(st, r, defaultRng) : replaceRole(st, edit as number, r, defaultRng)));
            setEdit(null);
          }}
          onClose={() => setEdit(null)}
        />
      )}
      <BottomBar>
        <button className="btn btn-ghost" onClick={() => g.commit((st) => rerollRoles(st, defaultRng))}>
          <Icon name="shuffle" size={18} /> 换一套
        </button>
        <button className="btn btn-primary grow" onClick={() => g.commit((st) => (st.setupStep = 'seats'))}>
          下一步：排座位
        </button>
      </BottomBar>
    </main>
  );
}

/** 传奇角色：开局时勾选，默认不加 */
function FabledCard({ g }: { g: Game }) {
  const s = g.s;
  const on = (f: FabledId) => s.fabled.includes(f);
  const own = scriptOf(s).fabled;
  const others = FABLED_LIST.filter((f) => !own.includes(f.id)).map((f) => f.id);
  const row = (f: FabledId) => (
    <div key={f} className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <b>
          {FABLED[f].name}
          {FABLED[f].loric && <small className="dim"> · Loric</small>}
        </b>
        <button className={`btn btn-sm ${on(f) ? 'btn-primary' : 'btn-outline'}`} onClick={() => g.commit((st) => toggleFabled(st, f, !on(f), defaultRng))}>
          {on(f) ? '已加入' : '加入'}
        </button>
      </div>
      <p className="dim">{FABLED[f].ability}</p>
      {f === 'sentinel' && on(f) && <SentinelPick g={g} />}
      {f === 'stormcatcher' && on(f) && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="dim">指定一个善良角色：{s.stormRole ? `【${roleName(s.stormRole)}】` : '还没选'}</span>
          <div className="role-grid compact">
            {scriptOf(s).roles.filter((r) => ['townsfolk', 'outsider'].includes(ROLES[r].team)).map((r) => (
              <button key={r} className={`role-chip${s.stormRole === r ? ' sel' : ''}`} aria-pressed={s.stormRole === r} onClick={() => g.commit((st) => (st.stormRole = r))}>
                {roleName(r)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <h3 style={{ margin: 0 }}>传奇角色（说书人用，默认不加）</h3>
      {own.map(row)}
      <details className="more" open={others.some(on)}>
        <summary>
          <Icon name="chevronDown" size={18} /> {own.length ? '其他' : '加'}传奇角色 / Loric（{others.length} 个，可选）
        </summary>
        <div className="stack" style={{ gap: 10, marginTop: 8 }}>{others.map(row)}</div>
      </details>
    </div>
  );
}

/** 教父（或拿到教父能力的炼金术士）：外来者 +1 / −1 */
function GodfatherCard({ g }: { g: Game }) {
  const s = g.s;
  const choices = useMemo(() => godfatherChoices(s), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 4)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.godfatherDelta);
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0 }}>{inPlay(s, 'godfather') ? '教父' : inPlay(s, 'headless') ? '无头南瓜骑士' : '炼金术士拿到了教父的能力'}：外来者 +1 或 −1</h3>
      <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} moreLabel="外来者人数" pickedLabel="现在是" onSel={(i) => i >= 0 && g.commit((st) => setGodfatherDelta(st, choices[i].value, defaultRng))} />
    </div>
  );
}

function SentinelPick({ g }: { g: Game }) {
  const s = g.s;
  const choices = useMemo(() => sentinelChoices(s), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 3)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.sentinelDelta);
  return (
    <ChoicePanel
      s={s}
      choices={choices}
      sel={sel}
      rec={rec}
      moreLabel="外来者人数"
      onSel={(i) => i >= 0 && g.commit((st) => setSentinelDelta(st, choices[i].value, defaultRng))}
    />
  );
}

function RolePicker({
  team, current, taken, pool, onPick, onClose,
}: {
  team: Team;
  current: RoleId;
  taken: RoleId[];
  pool: RoleId[];
  onPick: (r: RoleId) => void;
  onClose: () => void;
}) {
  const opts = pool.filter((r) => ROLES[r].team === team && r !== current && !taken.includes(r));
  const f4Others = taken.filter((r) => r !== current && F4.includes(r)).length;
  const note = (r: RoleId) => {
    if (r === 'baron' || current === 'baron') return '男爵会让外来者 +2、镇民 −2，网页会自动调整。';
    if (r === 'balloonist' || current === 'balloonist') return '气球驾驶员会让外来者 +1、镇民 −1，网页会自动调整。';
    if (r === 'godfather' || current === 'godfather' || r === 'alchemist' || current === 'alchemist') return '教父的能力会让外来者 ±1，网页会自动调整。';
    if (r === 'marionette') return '提线木偶会被安排坐在恶魔旁边。';
    if (r === 'doll') return '玩偶会被安排坐在恶魔旁边。';
    if (r === 'bountyhunter') return '赏金猎人在场时，会有一名镇民变成邪恶。';
    if (r === 'lilmonsta') return '小怪宝没有玩家扮演：原来的恶魔座位会变成一个爪牙。';
    if (current === 'lilmonsta') return '换掉小怪宝：会有一个爪牙座位变成这个恶魔。';
    return '';
  };
  return (
    <Sheet title={`把【${roleName(current)}】换成`} onClose={onClose}>
      <div className="choices">
        {opts.length === 0 && <p className="dim">这个阵营的角色都已经在场了。</p>}
        {opts.map((r) => (
          <button key={r} className="choice" onClick={() => onPick(r)}>
            <span className="lab">{roleName(r)}</span>
            <span className="why">{ROLES[r].ability}</span>
            {note(r) && <span className="why" style={{ color: 'var(--warn)' }}>{note(r)}</span>}
            {F4.includes(r) && f4Others >= MAX_F4 && (
              <span className="why" style={{ color: 'var(--warn)' }}>
                场上已有 {f4Others} 个首夜信息位，换上它就是第 {f4Others + 1} 个（可以，但这几个人第一晚后没事做）。
              </span>
            )}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

type Edit = 'drunk' | 'bluffs' | 'rh' | 'lunatic' | 'amnesiac' | 'traveller' | 'marionette' | 'etf' | 'alchemist' | 'twin' | 'puzzle' | 'boffin' | null;

function SeatsStep({ g, onRules }: { g: Game; onRules: () => void }) {
  const s = g.s;
  const [first, setFirst] = useState<number | null>(null);
  const [edit, setEdit] = useState<Edit>(null);
  const drunk = s.seats.find((x) => x.role === 'drunk');
  const lunatic = s.seats.find((x) => x.role === 'lunatic');
  const amnesiac = s.seats.find((x) => x.role === 'amnesiac');
  const marionette = s.seats.find((x) => isPuppet(x.role));
  const alchemist = s.seats.find((x) => x.role === 'alchemist');
  const etf = s.seats.find((x) => !x.traveller && x.alignment === 'evil');
  const ft = actorFor(s, 'fortuneteller');
  const evilTwin = s.seats.find((x) => x.role === 'eviltwin');

  const tapSeat = (n: number) => {
    // 旅行者的位置由"坐在谁旁边"决定，不参与交换
    if (s.seats.find((x) => x.n === n)?.traveller) return;
    if (first === null) setFirst(n);
    else {
      if (first !== n) g.commit((st) => swapSeats(st, first, n, defaultRng));
      setFirst(null);
    }
  };

  return (
    <main className="main">
      <div className="stack">
        <div className="step-head">
          <span className="kicker">{scriptOf(s).name} · 开局设置 · 第 2 步 / 共 2 步</span>
          <h2>座位与特殊设置</h2>
        </div>
        <p className="muted">
          玩家按顺时针坐成一圈，1 号开始。角色已随机分好。想调换：先点一个座位，再点另一个。
        </p>
        <RoomCard seatNs={s.seats.map((x) => x.n)} />
        <GrimoireCircle
          s={s}
          onSeat={tapSeat}
          selected={first ? [first] : []}
          hub={first ? <b>再点一个座位交换</b> : <small>{s.count} 人{lilMonsta(s) ? ' · 小怪宝' : ''}</small>}
        />
        <button className="btn btn-ghost btn-sm" onClick={() => g.commit((st) => shuffleSeats(st, defaultRng))}>
          <Icon name="shuffle" size={18} /> 重新随机座位
        </button>

        <TravellersCard g={g} onAdd={() => setEdit('traveller')} />

        {drunk && s.drunkFake && (
          <div className="card">
            <h3>酒鬼</h3>
            <p>
              {seatName(drunk.n)} 是酒鬼，他会以为自己是 <b className="good">【{roleName(s.drunkFake)}】</b>
            </p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('drunk')}>
              更换假身份
            </button>
          </div>
        )}
        {lunatic && s.lunaticFake && (
          <div className="card">
            <h3>疯子</h3>
            <p>
              {seatName(lunatic.n)} 是疯子，他会以为自己是恶魔 <b className="evil">【{roleName(s.lunaticFake)}】</b>
            </p>
            {lilMonsta(s) && <p className="dim">小怪宝在场，按你们的规矩给疯子看涡流。</p>}
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('lunatic')}>
              更换
            </button>
          </div>
        )}
        {marionette && s.marionetteFake && (
          <div className="card">
            <h3>{roleName(marionette.role)}</h3>
            <p>
              {seatName(marionette.n)} 是{roleName(marionette.role)}（邪恶），他会以为自己是 <b className="good">【{roleName(s.marionetteFake)}】</b>
            </p>
            <p className="dim">他必须坐在恶魔旁边，网页已经自动安排；你换座位时也会自动调整。</p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('marionette')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {alchemist && s.alchemistAbility && (
          <div className="card">
            <h3>炼金术士</h3>
            <p>
              {seatName(alchemist.n)} 是炼金术士，他拥有 <b className="evil">【{roleName(s.alchemistAbility)}】</b> 的能力（他仍然是善良的）。
            </p>
            <p className="dim">{ROLES[s.alchemistAbility].ability}</p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('alchemist')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {s.boffinAbility && s.seats.some((x) => x.role === 'boffin') && (
          <div className="card">
            <h3>科学怪人</h3>
            <p>
              恶魔拥有 <b className="good">【{roleName(s.boffinAbility)}】</b> 的能力。第一晚告诉科学怪人和恶魔。
            </p>
            <p className="dim">{ROLES[s.boffinAbility].ability}</p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('boffin')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {s.mezeWord && s.seats.some((x) => x.role === 'mezepheles') && (
          <div className="card">
            <h3>灵言师的秘密词</h3>
            <p>
              <b className="evil">「{s.mezeWord}」</b>：第一晚告诉灵言师。善良玩家说出它，当晚就变成邪恶。
            </p>
            <button
              className="btn btn-outline btn-sm"
              style={{ marginTop: 10 }}
              onClick={() => g.commit((st) => (st.mezeWord = MEZE_WORDS[(MEZE_WORDS.indexOf(st.mezeWord) + 1) % MEZE_WORDS.length]))}
            >
              换一个词
            </button>
          </div>
        )}
        {s.seats.some((x) => x.role === 'xaan') && (
          <div className="card">
            <h3>限</h3>
            <p>{s.xaanNight ? `开局有 ${s.xaanNight} 个外来者：第 ${s.xaanNight} 夜到第 ${s.xaanNight} 天黄昏，所有镇民中毒（网页会自动标出）。` : '开局没有外来者：限永远不会下毒。'}</p>
          </div>
        )}
        {s.seats.some((x) => x.role === 'hermit') && (
          <div className="card">
            <h3>隐士</h3>
            <p>隐士在场：外来者 {s.hermitDelta < 0 ? '少一个（−1）' : '不变（−0）'}。他有剧本上所有外来者的能力。</p>
            <button
              className="btn btn-outline btn-sm"
              style={{ marginTop: 10 }}
              onClick={() => g.commit((st) => { st.hermitDelta = st.hermitDelta < 0 ? 0 : -1; normalizeOutsiders(st, defaultRng); })}
            >
              改成{s.hermitDelta < 0 ? '不变（−0）' : '少一个（−1）'}
            </button>
          </div>
        )}
        {s.fauxPaw && s.seats.some((x) => x.role === 'lycanthrope') && (
          <div className="card">
            <h3>半兽人</h3>
            <p>
              <b>{seatName(s.fauxPaw)}（{roleName(s.seats[s.fauxPaw - 1].role)}）</b>被当成邪恶：各种信息里算邪恶，半兽人也杀不死他。
            </p>
          </div>
        )}
        {s.viDrunk && (
          <div className="card">
            <h3>村夫</h3>
            <p>
              有 {s.seats.filter((x) => x.role === 'villageidiot').length} 个村夫，其中 <b>{seatName(s.viDrunk)}</b> 整局醉酒。
            </p>
          </div>
        )}
        <SpecialGameNotes s={s} />
        {s.puzzleDrunk && s.seats.some((x) => x.role === 'puzzlemaster') && (
          <div className="card">
            <h3>解谜大师</h3>
            <p>
              <b className="good">{seatName(s.puzzleDrunk)}（{roleName(s.seats[s.puzzleDrunk - 1].role)}）</b>整局醉酒，他自己不知道。
            </p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('puzzle')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {evilTwin && s.twin && (
          <div className="card">
            <h3>镜像双子</h3>
            <p>
              {seatName(evilTwin.n)} 是镜像双子，他的善良双子是 <b className="good">{seatName(s.twin)}（{roleName(s.seats[s.twin - 1].role)}）</b>。第一晚叫醒两人互认。
            </p>
            <p className="dim">处决善良的双子邪恶直接获胜；两人都活着时善良赢不了。</p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('twin')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {etf && (
          <div className="card">
            <h3>赏金猎人：邪恶的镇民</h3>
            <p>
              {seatName(etf.n)}（{roleName(etf.role)}）是<b className="evil">邪恶</b>的。发身份时会告诉他。
            </p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('etf')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {amnesiac && s.amnesiacAbility && (
          <div className="card">
            <h3>失忆者</h3>
            <p>
              {seatName(amnesiac.n)} 是失忆者，你偷偷给他的能力：<b className="good">像{roleName(s.amnesiacAbility)}一样</b>
            </p>
            <p className="dim">{ROLES[s.amnesiacAbility].ability}</p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('amnesiac')}>
              看理由 / 更换
            </button>
          </div>
        )}
        {s.count >= 7 ? (
          <div className="card">
            <h3>恶魔的 3 个伪装</h3>
            <p>{s.bluffs.map(roleName).join('、') || '（没有）板子上的善良角色都在场，恶魔没有可以伪装的角色。想要伪装，就给板子多加几个善良角色。'}</p>
            <p className="dim">这些角色不在场，第一晚告诉恶魔，他可以假装成这些角色。</p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('bluffs')}>
              看理由 / 更换
            </button>
          </div>
        ) : (
          <p className="dim">5–6 人局：邪恶方互相不认识，恶魔没有伪装角色。</p>
        )}
        {ft && s.redHerring && (
          <div className="card">
            <h3>占卜的干扰项</h3>
            <p>
              {seatName(s.redHerring)}（{roleName(s.seats[s.redHerring - 1].role)}）：查到他也会得到"有恶魔"。
            </p>
            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => setEdit('rh')}>
              看理由 / 更换
            </button>
          </div>
        )}
        <div className="row">
          <button className="btn btn-outline btn-sm grow" onClick={() => g.commit((st) => (st.setupStep = 'roles'))}>
            返回改角色
          </button>
          <button className="btn btn-outline btn-sm grow" onClick={onRules}>
            给新玩家讲规则
          </button>
        </div>
      </div>
      {edit === 'drunk' && <DrunkEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'bluffs' && <BluffEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'rh' && <RedHerringEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'lunatic' && <LunaticEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'amnesiac' && <AmnesiacEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'traveller' && <AddTravellerSheet g={g} onClose={() => setEdit(null)} />}
      {edit === 'marionette' && <MarionetteEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'etf' && <EvilTownsfolkEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'alchemist' && <AlchemistEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'twin' && <TwinEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'puzzle' && <PuzzleEdit g={g} onClose={() => setEdit(null)} />}
      {edit === 'boffin' && <BoffinEdit g={g} onClose={() => setEdit(null)} />}
      <BottomBar>
        <DealButton g={g} />
      </BottomBar>
    </main>
  );
}

/** 开局时加旅行者：剧本人数上限之外的人、或者知道要早退的人 */
function TravellersCard({ g, onAdd }: { g: Game; onAdd: () => void }) {
  const s = g.s;
  const ts = s.seats.filter((x) => x.traveller);
  const sc = scriptOf(s);
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0 }}>旅行者</h3>
      <p className="dim">
        人数超过剧本上限（这个剧本最多 {sc.max} 人），或者有人知道要早退，可以当旅行者。旅行者不占配板人数。
      </p>
      {ts.map((t) => (
        <div key={t.n} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <span>
            <b>{seatName(t.n)}</b>：{roleName(t.role)}
            <span style={{ whiteSpace: 'nowrap' }}>（<span className={t.traveller!.alignment === 'evil' ? 'evil' : 'good'}>{t.traveller!.alignment === 'evil' ? '邪恶' : '善良'}</span>）</span><span style={{ whiteSpace: 'nowrap' }}>，坐在 {seatName(t.traveller!.after)} 旁边</span>
          </span>
          <button className="btn btn-outline btn-sm" style={{ flex: 'none', whiteSpace: 'nowrap' }} onClick={() => g.commit((st) => removeTravellerAtSetup(st, t.n))}>
            删除
          </button>
        </div>
      ))}
      <button className="btn btn-outline btn-sm" onClick={onAdd}>
        加一名旅行者
      </button>
    </div>
  );
}

/** 提线木偶以为自己是哪个善良角色 */
export function MarionetteEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => marionetteFakeChoices(s), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 5)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.marionetteFake);
  return (
    <Sheet title={`${s.seats.some((x) => x.role === 'doll') ? '玩偶' : '提线木偶'}以为自己是`} onClose={onClose}>
      <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} defaultOpen moreLabel="其他角色" onSel={(i) => i >= 0 && g.commit((st) => (st.marionetteFake = choices[i].value))} />
    </Sheet>
  );
}

/** 炼金术士拥有哪个爪牙的能力（默认不在场的那个，说书人可以换） */
function AlchemistEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => alchemistChoices(s), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 8)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.alchemistAbility);
  return (
    <Sheet title="炼金术士拥有的爪牙能力" onClose={onClose}>
      <div className="stack">
        <p className="dim">换成教父会让外来者 ±1，网页会自动调整人数。</p>
        <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} defaultOpen moreLabel="可选的爪牙能力" onSel={(i) => i >= 0 && g.commit((st) => setAlchemistAbility(st, choices[i].value, defaultRng))} />
      </div>
    </Sheet>
  );
}

/** 科学怪人：恶魔拿到哪个善良能力 */
function BoffinEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => boffinChoices(s, stepRng(s, 13)), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 14)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.boffinAbility);
  return (
    <Sheet title="科学怪人：恶魔拥有哪个善良能力" onClose={onClose}>
      <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} defaultOpen moreLabel="其他推荐" onSel={(i) => i >= 0 && g.commit((st) => (st.boffinAbility = choices[i].value))} />
    </Sheet>
  );
}

/** 解谜大师：谁整局醉酒 */
function PuzzleEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => puzzleDrunkChoices(s, stepRng(s, 11)), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 12)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.puzzleDrunk);
  return (
    <Sheet title="解谜大师：谁整局醉酒" onClose={onClose}>
      <div className="stack">
        <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} defaultOpen moreLabel="其他推荐" onSel={(i) => i >= 0 && g.commit((st) => (st.puzzleDrunk = choices[i].value))} />
        <SeatPicker s={s} selected={s.puzzleDrunk ? [s.puzzleDrunk] : []} max={1} onChange={(v) => v.length && g.commit((st) => (st.puzzleDrunk = v[0]))} label="或者直接点一名玩家" />
      </div>
    </Sheet>
  );
}

/** 镜像双子的善良双子 */
function TwinEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => twinChoices(s, stepRng(s, 9)), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 10)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.twin);
  const evil = s.seats.filter((x) => x.traveller || isEvil(x)).map((x) => x.n);
  return (
    <Sheet title="镜像双子的善良双子" onClose={onClose}>
      <div className="stack">
        <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} defaultOpen moreLabel="其他推荐" onSel={(i) => i >= 0 && g.commit((st) => setTwin(st, choices[i].value))} />
        <SeatPicker s={s} selected={s.twin ? [s.twin] : []} max={1} onChange={(v) => v.length && g.commit((st) => setTwin(st, v[0]))} disabled={evil} label="或者直接点一名善良玩家" />
      </div>
    </Sheet>
  );
}

/** 赏金猎人：哪个镇民是邪恶的 */
function EvilTownsfolkEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => evilTownsfolkChoices(s, stepRng(s, 6)), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 7)), [choices, s]);
  const cur = s.seats.find((x) => !x.traveller && x.alignment === 'evil')?.n;
  const sel = choices.findIndex((c) => c.value === cur);
  const notTowns = s.seats.filter((x) => x.traveller || ROLES[x.role].team !== 'townsfolk' || x.role === 'bountyhunter').map((x) => x.n);
  return (
    <Sheet title="哪个镇民是邪恶的" onClose={onClose}>
      <div className="stack">
        {choices.length > 0 && (
          <ChoicePanel s={s} choices={choices} sel={sel} rec={rec} defaultOpen moreLabel="其他推荐" onSel={(i) => i >= 0 && g.commit((st) => setEvilTownsfolk(st, choices[i].value))} />
        )}
        <SeatPicker s={s} selected={cur ? [cur] : []} max={1} onChange={(v) => v.length && g.commit((st) => setEvilTownsfolk(st, v[0]))} disabled={notTowns} label="或者直接点一名镇民" />
      </div>
    </Sheet>
  );
}

/** 疯子以为自己是哪个恶魔 */
export function LunaticEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const demons = scriptOf(s).roles.filter((r) => ROLES[r].team === 'demon');
  return (
    <Sheet title="疯子以为自己是" onClose={onClose}>
      <div className="choices">
        {demons.map((r) => (
          <button
            key={r}
            className={`choice${s.lunaticFake === r ? ' sel' : ''}`}
            onClick={() =>
              g.commit((st) => {
                st.lunaticFake = r;
                if (st.phase === 'deal') addLog(st, 'setup', `疯子的假身份改为【${roleName(r)}】`);
              })
            }
          >
            <span className="lab">{roleName(r)}</span>
            <span className="why">{ROLES[r].ability}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function AmnesiacEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => amnesiacChoices(s), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 5)), [choices, s]);
  const sel = choices.findIndex((c) => c.value === s.amnesiacAbility);
  return (
    <Sheet title="失忆者的能力" onClose={onClose}>
      <p className="dim" style={{ marginBottom: 10 }}>
        他自己不知道。需要夜里醒的能力，网页会在失忆者那一步叫醒他。
      </p>
      <ChoicePanel
        s={s}
        choices={choices}
        sel={sel}
        rec={rec}
        defaultOpen
        moreLabel="全部能力"
        onSel={(i) => {
          if (i < 0) return;
          g.commit((st) => {
            st.amnesiacAbility = choices[i].value;
            if (choices[i].value === 'fortuneteller' && !st.redHerring) {
              const rh = redHerringChoices(st, stepRng(st, 6));
              st.redHerring = rh.length ? rh[0].value : null;
            }
          });
        }}
      />
    </Sheet>
  );
}

/** 选酒鬼的假身份：所有不在场的镇民都列出来，直接点 */
export function DrunkEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => drunkFakeChoices(s), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 1)), [choices, s]);
  const [sel, setSel] = useState(() => choices.findIndex((c) => c.value === s.drunkFake));
  return (
    <Sheet title="酒鬼以为自己是" onClose={onClose}>
      <p className="dim" style={{ marginBottom: 10 }}>
        只能选不在场的镇民。点一个就换好了。
      </p>
      <ChoicePanel
        s={s}
        choices={choices}
        sel={sel}
        rec={rec}
        defaultOpen
        moreLabel="所有可选的假身份"
        onSel={(i) => {
          if (i < 0) return;
          setSel(i);
          g.commit((st) => {
            st.drunkFake = choices[i].value;
            if (st.phase === 'deal') addLog(st, 'setup', `酒鬼假身份改为【${roleName(choices[i].value)}】`);
          });
        }}
      />
    </Sheet>
  );
}

function BluffEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  // 选项按打开面板时的局面算一次，选来选去列表不会变
  const [orig] = useState(s.bluffs);
  const choices = useMemo(() => bluffChoicesWith(s, stepRng(s), orig), []); // eslint-disable-line react-hooks/exhaustive-deps
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 1)), [choices]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (rs: RoleId[]) => [...rs].sort().join();
  const [sel, setSel] = useState(() => choices.findIndex((c) => key(c.value) === key(s.bluffs)));
  const pool = bluffPool(s);
  const [manual, setManual] = useState<RoleId[]>(s.bluffs);
  return (
    <Sheet title="恶魔的 3 个伪装" onClose={onClose}>
      <ChoicePanel
        s={s}
        choices={choices}
        sel={sel}
        rec={rec}
        onSel={(i) => {
          setSel(i);
          if (i >= 0) g.commit((st) => (st.bluffs = choices[i].value));
        }}
        manual={
          <div className="stack" style={{ gap: 8 }}>
            <p className="dim">点选 3 个不在场的善良角色（已选 {manual.length}/3）</p>
            <div className="role-grid">
              {pool.map((r) => (
                <button
                  key={r}
                  className="role-chip"
                  style={manual.includes(r) ? { borderColor: 'var(--gold)', background: 'rgba(209,173,102,.18)' } : undefined}
                  onClick={() => setManual((m) => (m.includes(r) ? m.filter((x) => x !== r) : m.length < 3 ? [...m, r] : m))}
                >
                  {roleName(r)}
                </button>
              ))}
            </div>
            <button className="btn btn-primary btn-sm" disabled={manual.length !== 3} onClick={() => g.commit((st) => (st.bluffs = manual))}>
              用这 3 个
            </button>
          </div>
        }
        manualLabel="自己挑 3 个"
        pickedLabel="现在用的"
      />
      <p className="dim" style={{ marginTop: 8 }}>当前：{s.bluffs.map(roleName).join('、')}</p>
    </Sheet>
  );
}

function RedHerringEdit({ g, onClose }: { g: Game; onClose: () => void }) {
  const s = g.s;
  const choices = useMemo(() => redHerringChoices(s, stepRng(s)), [s]);
  const rec = useMemo(() => recommend(choices, balance(s).score, stepRng(s, 1)), [choices, s]);
  const [sel, setSel] = useState(() => choices.findIndex((c) => c.value === s.redHerring));
  // 被变成邪恶的镇民（例如赏金猎人）也不能当干扰项
  const evilSeats = s.seats.filter((x) => isEvilTeam(ROLES[x.role].team) || isEvil(x)).map((x) => x.n);
  return (
    <Sheet title="占卜的干扰项" onClose={onClose}>
      <ChoicePanel
        s={s}
        choices={choices}
        sel={sel}
        rec={rec}
        onSel={(i) => {
          setSel(i);
          if (i >= 0) g.commit((st) => (st.redHerring = choices[i].value));
        }}
        manual={
          <SeatPicker s={s} selected={s.redHerring ? [s.redHerring] : []} max={1} disabled={evilSeats} label="点一名善良玩家" onChange={(v) => v[0] && g.commit((st) => (st.redHerring = v[0]))} />
        }
        manualLabel="自己选一名善良玩家"
      />
      {!inPlay(s, 'fortuneteller') && !actorFor(s, 'fortuneteller') && <p className="dim">场上没有占卜的人。</p>}
    </Sheet>
  );
}

/** 没有恶魔 / 没有爪牙 / 大部分是军团的局：配角色时就说清楚，免得以为配错了 */
function SpecialGameNotes({ s }: { s: Game['s'] }) {
  return (
    <>
      {s.demonChar === 'summoner' && <p className="dim">召唤师在场：开局没有恶魔，多一个镇民。召唤师第三晚召唤恶魔。</p>}
      {s.demonChar === 'atheist' && (
        <p className="dim">无神论者在场：这局没有爪牙和恶魔，所有人都是善良的（规则就是这样）。你可以打破规则假装有邪恶；说书人被处决善良获胜。</p>
      )}
      {s.demonChar === 'kazali' && <p className="dim">卡扎力在场：开局没有爪牙，爪牙的位置先放镇民；第一晚由卡扎力指定谁变成哪个爪牙。</p>}
      {s.seats.some((x) => x.role === 'legion') && (
        <p className="dim">军团：除了 {s.seats.filter((x) => !x.traveller && x.role !== 'legion').length} 个好人，其余都是军团。</p>
      )}
    </>
  );
}

/** 开始发身份：开了房间就发到每个人手机上（要所有座位都有人），不然一个一个传手机 */
function DealButton({ g }: { g: Game }) {
  const s = g.s;
  const room = useRoom();
  if (!room.code)
    return (
      <button className="btn btn-primary btn-block" onClick={() => g.commit((st) => startDeal(st))}>
        开始发身份
      </button>
    );
  const missing = s.seats.filter((x) => !room.seats[x.n]).map((x) => seatName(x.n));
  // 只发给坐进房间的人；没手机的人发身份时当面给他看，夜里也当面叫醒
  const send = async () => {
    const ok = await room.deal(Object.fromEntries(s.seats.filter((x) => room.seats[x.n]).map((x) => [x.n, dealCard(s, x)])));
    if (ok) g.commit((st) => startDeal(st));
  };
  if (missing.length && missing.length < s.seats.length) {
    const who = missing.length > 3 ? `没入座的 ${missing.length} 人` : missing.join('、');
    const seated = s.seats.filter((x) => room.seats[x.n]).map((x) => seatName(x.n));
    const phones = seated.length > 3 ? `入座的 ${seated.length} 人` : seated.join('、');
    return (
      <ConfirmButton
        className="btn btn-primary btn-block"
        label={`${who}不用手机，开始发身份`}
        confirmLabel={`再点一次：${phones}发到手机，${who}当面看`}
        onConfirm={send}
        busyLabel="正在发…"
      />
    );
  }
  return (
    <button className="btn btn-primary btn-block" disabled={missing.length > 0 || room.busy} onClick={send}>
      {missing.length ? `还没人入座：让大家扫码` : room.busy ? '正在发…' : '把身份发到每个人手机上'}
    </button>
  );
}
