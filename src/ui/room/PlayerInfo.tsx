// 玩家手机上随时能看的公开信息：剧本角色表、谁还活着的圆桌。
import { ROLES, TEAM_NAME, roleName, type RoleId, type Team } from '../../engine/roles';
import { fabledSection } from '../../engine/rulesSpeech';
import { seatLabel, seatTag, type PubLog, type RoomMeta, type SeatInfo } from '../../room/protocol';
import { Sheet } from '../common';

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon'];

/** 剧本角色表：按镇民、外来者、爪牙、恶魔分组，每个角色的能力（AI 局标出一定不会出现的）；后面是在场的旅行者、这局的传奇角色和相克 */
export function ScriptRoles({ script, title, onClose }: { script: NonNullable<RoomMeta['script']>; title: string; onClose: () => void }) {
  const roles = script.roles.filter((r) => ROLES[r]);
  const travellers = [...new Set(script.travellers ?? [])].filter((r) => ROLES[r]);
  const role = (r: RoleId) => (
    <div key={r}>
      <b>{roleName(r)}</b>
      {script.missing?.includes(r) && <span className="dim">（这局一定不会出现）</span>}
      <p className="dim" style={{ margin: '2px 0 0' }}>
        {ROLES[r].ability}
      </p>
    </div>
  );
  return (
    <Sheet title={`${script.name ?? title} · 角色表`} onClose={onClose}>
      {TEAMS.map((t) => {
        const rs = roles.filter((r) => ROLES[r].team === t);
        if (!rs.length) return null;
        return (
          <div key={t} className="stack" style={{ gap: 8, marginBottom: 14 }}>
            <h3 className={t === 'minion' || t === 'demon' ? 'evil' : 'good'}>
              {TEAM_NAME[t]}（{rs.length}）
            </h3>
            {rs.map(role)}
          </div>
        );
      })}
      {travellers.length > 0 && (
        <div className="stack" style={{ gap: 8, marginBottom: 14 }}>
          <h3 style={{ color: 'var(--gold)' }}>这局的{TEAM_NAME.traveller}</h3>
          {travellers.map(role)}
        </div>
      )}
      {fabledSection(script.fabled ?? [], script.roles).map((sec) => (
        <div key={sec.title} className="stack" style={{ gap: 8, marginBottom: 14 }}>
          <h3 style={{ color: 'var(--gold)' }}>{sec.title}</h3>
          {sec.lines.map((l) => (
            <p key={l} className="dim" style={{ margin: 0 }}>
              {l}
            </p>
          ))}
        </div>
      ))}
    </Sheet>
  );
}

/** AI 局的公开记录：按天列出死讯、每次提名的票数和谁举了手谁没举、开枪、处决；有人死了、被处决的那几条更明显 */
export function PublicLog({ log, onClose }: { log: PubLog; onClose: () => void }) {
  const names = (ns?: number[]) => (ns?.length ? ns.map(seatTag).join('、') : '没有人');
  const days = [...new Set(log.map((x) => x.day))];
  return (
    <Sheet title="公开记录" onClose={onClose}>
      {!log.length && <p className="dim">还没有公开发生过的事。</p>}
      {days.map((d) => (
        <div key={d} className="stack" style={{ gap: 6, marginBottom: 14 }}>
          <h3 style={{ color: 'var(--gold)' }}>第 {d} 天</h3>
          {log
            .filter((x) => x.day === d)
            .map((x, i) => (
              <div key={i} className={`pub-item${x.key ? ' key' : ''}`}>
                <p>{x.text}</p>
                {(x.up || x.down) && (
                  <>
                    <small>✋ 举手：{names(x.up)}</small>
                    <small>没举手：{names(x.down)}</small>
                  </>
                )}
              </div>
            ))}
        </div>
      ))}
    </Sheet>
  );
}

/** 圆桌：1 号在最上面，顺时针排；死了的虚线变暗（名字还在），你自己金色框；AI 局死了还有一票的角上有个金点 */
export function SeatRing({ order: seatNs, alive, ghost = [], me, seats }: { order: number[]; alive: number[]; ghost?: number[]; me: number; seats: Record<string, SeatInfo> }) {
  const N = seatNs.length;
  // 座位方块的边长跟着人数变：人越多方块越小，斜着排的地方也不会压在一起
  const size = `${Math.min(18, 57 * Math.sin(Math.PI / N))}%`;
  return (
    <>
      <div className={`seat-ring${N > 12 ? ' tight' : ''}${N > 16 ? ' tighter' : ''}`} role="list" aria-label="座位：谁还活着">
        <div className="seat-ring-mid">
          {/* 和说书人白天算票时说的一样：存活人数含旅行者（座位号 100 以上），另外写出含几个 */}
          存活 {seatNs.filter((n) => alive.includes(n)).length} / {N}
          {seatNs.some((n) => n >= 100 && alive.includes(n)) && <><br /><small>含旅行者 {seatNs.filter((n) => n >= 100 && alive.includes(n)).length} 人</small></>}
        </div>
        {seatNs.map((n, i) => {
          const a = (i / N) * 2 * Math.PI - Math.PI / 2;
          const dead = !alive.includes(n);
          const name = n === me ? (dead ? '你 · 已死' : '你') : (seats[n]?.name ?? '');
          return (
            <div
              key={n}
              role="listitem"
              className={`ring-seat${dead ? ' dead' : ''}${n === me ? ' me' : ''}${dead && ghost.includes(n) ? ' vote' : ''}`}
              style={{ left: `${50 + 41 * Math.cos(a)}%`, top: `${50 + 41 * Math.sin(a)}%`, width: size }}
              aria-label={`${seatLabel(n)}${n === me ? ' 你' : name ? ` ${name}` : ''}${dead ? (ghost.includes(n) ? '，已死，还有一票' : '，已死') : ''}`}
            >
              <b>{N > 16 && n < 100 ? n : seatLabel(n)}</b>
              <small>{name || (dead ? '已死' : '')}</small>
            </div>
          );
        })}
      </div>
      {ghost.some((n) => seatNs.includes(n)) && (
        <p className="dim" style={{ margin: 0, textAlign: 'center', fontSize: 13 }}>
          虚线是已经死了的人；角上有金点的还有一票。
        </p>
      )}
    </>
  );
}
