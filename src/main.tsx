import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { isRoomCode } from './room/protocol';
import { ErrorBoundary } from './ui/ErrorBoundary';
import './styles.css';

// 房间页面（玩家手机、开房测试）用到 Firebase，按需加载，说书人主页面不变大
const PlayerApp = lazy(() => import('./ui/room/PlayerApp'));
const HostTest = lazy(() => import('./ui/room/HostTest'));

// 程序已经跑起来了：index.html 里"文件没了就刷新/换成错误提示"那段从此不再管
(window as unknown as { botcUp: boolean }).botcUp = true;
// 打开成功了：过一会儿把记号清掉，下次网页更新还可以自动刷新一次（见 index.html）。
// 不马上清：真断网时按需加载一直失败，不会一直刷新
setTimeout(() => {
  try {
    sessionStorage.removeItem('botc-reload');
  } catch {
    /* 没关系 */
  }
}, 10000);
// 按需加载的部分也一样：网页刚更新、旧文件没了，刷新一次拿新的
addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('botc-reload')) return;
    sessionStorage.setItem('botc-reload', '1');
  } catch {
    return;
  }
  e.preventDefault();
  // 先让浏览器重新拿一次网页本身（不然刷新后可能还是缓存里的旧网页，要的还是那些没了的文件）
  fetch(location.href, { cache: 'reload' })
    .catch(() => {})
    .finally(() => location.reload());
});

const params = new URLSearchParams(location.search);
const room = params.get('room')?.toUpperCase() ?? null;
const page = isRoomCode(room) ? <PlayerApp code={room} /> : params.has('roomtest') ? <HostTest /> : <App />;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary player={isRoomCode(room)}>
      <Suspense fallback={<p className="dim" style={{ padding: 24 }}>正在打开房间…</p>}>{page}</Suspense>
    </ErrorBoundary>
  </StrictMode>,
);
