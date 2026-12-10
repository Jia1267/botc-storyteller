// 首页的"我带过的局"：打完自动存在本机的局，点进去就是那一局的复盘。
import { useEffect, useState } from 'react';
import { ARCHIVE_MAX, exportArchived, loadArchive, loadPlayed, track, type Archived } from '../archive';
import { scriptOf } from '../engine/core';
import { Overlay, Replay } from './End';
import { PlayedList } from './room/EndView';

const when = (at?: number) => {
  if (!at) return '';
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const mvpText = (votes: Record<string, number>) =>
  Object.entries(votes)
    .sort((a, b) => b[1] - a[1])
    .map(([n, v]) => `${n} 号 ${v} 票`)
    .join('，');

/** 本机存的记录变了（例如另一个标签页结束了一局）：重新读 */
function useStorageTick() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    addEventListener('storage', f);
    return () => removeEventListener('storage', f);
  }, []);
}

export function StoryArchive({ onClose }: { onClose: () => void }) {
  useStorageTick();
  const list = loadArchive();
  const [open, setOpen] = useState<Archived | null>(null);
  useEffect(() => track('archive'), []);
  if (open) {
    const s = open.s;
    return (
      <Overlay title={`${scriptOf(s).name} · ${when(s.endedAt)}`} onClose={onClose}>
        <div className="stack">
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(null)}>
            回到我带过的局
          </button>
          <div className={`card${s.winner === 'evil' ? ' card-evil' : ''}`} style={{ textAlign: 'center' }}>
            <h2 className={s.winner === 'evil' ? 'evil' : 'good'} style={{ margin: 0 }}>
              {s.winner === 'evil' ? '邪恶阵营获胜' : '善良阵营获胜'}
            </h2>
            <p>{s.winReason}</p>
            {open.mvp && <p className="dim">MVP 投票（{open.mvp.voters} 人投）：{mvpText(open.mvp.votes)}</p>}
          </div>
          <Replay s={s} />
          <button className="btn btn-ghost btn-sm" onClick={() => exportArchived(open)}>
            存一份到手机文件（换手机或清浏览器后还能找回）
          </button>
        </div>
      </Overlay>
    );
  }
  return (
    <Overlay title={`我带过的局（${list.length}）`} onClose={onClose}>
      <div className="stack">
        <p className="dim">打完的局自动存在这台手机的浏览器里，最多留最近 {ARCHIVE_MAX} 局。</p>
        <div className="choices">
          {list.map((a) => (
            <button key={`${a.key}|${a.s.endedAt}`} className="choice" onClick={() => setOpen(a)}>
              <div className="top">
                <span className="lab">{scriptOf(a.s).name}</span>
                <span className={`tag ${a.s.winner === 'evil' ? 'tag-evil' : 'tag-good'}`}>{a.s.winner === 'evil' ? '邪恶胜' : '善良胜'}</span>
              </div>
              <span className="why">{a.s.winReason}</span>
              <span className="dim" style={{ fontSize: 13 }}>
                {when(a.s.endedAt)} · {a.s.count} 人局
              </span>
            </button>
          ))}
        </div>
      </div>
    </Overlay>
  );
}

/** 首页：我带过的局、这个手机上玩过的局（有才显示） */
export function HistoryLinks() {
  useStorageTick();
  const [open, setOpen] = useState<'story' | 'played' | null>(null);
  const story = loadArchive().length;
  const played = loadPlayed().length;
  if (!story && !played) return null;
  return (
    <div className="row" style={{ gap: 8 }}>
      {story > 0 && (
        <button className="btn btn-outline grow" onClick={() => setOpen('story')}>
          我带过的局（{story}）
        </button>
      )}
      {played > 0 && (
        <button className="btn btn-outline grow" onClick={() => setOpen('played')}>
          我玩过的局（{played}）
        </button>
      )}
      {open === 'story' && <StoryArchive onClose={() => setOpen(null)} />}
      {open === 'played' && <PlayedList onClose={() => setOpen(null)} />}
    </div>
  );
}
