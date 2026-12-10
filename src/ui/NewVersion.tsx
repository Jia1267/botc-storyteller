import { useEffect, useState } from 'react';

/**
 * 网页更新了（开着的是旧网页）：在首页/开局前说一声，点一下刷新。
 * 游戏进行中不提示——刷新也不影响这一局，但半夜弹一条提示只会打断说书人。
 */
export function NewVersionBar() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD || typeof __BUILD_ID__ === 'undefined') return;
    let alive = true;
    const check = () =>
      fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((v: { id?: string } | null) => {
          if (alive && v?.id && v.id !== __BUILD_ID__) setStale(true);
        })
        .catch(() => {
          /* 没网就下次再看 */
        });
    check();
    const t = setInterval(check, 5 * 60e3);
    const onShow = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, []);
  if (!stale) return null;
  return (
    <div className="card card-warn row" style={{ gap: 8, alignItems: 'center', margin: '8px 12px 0' }}>
      <span className="grow">网页有新版本了。刷新一下用新的（存着的东西都还在）。</span>
      <button
        className="btn btn-primary btn-sm"
        onClick={() =>
          fetch(location.href, { cache: 'reload' })
            .catch(() => {})
            .finally(() => location.reload())
        }
      >
        刷新
      </button>
    </div>
  );
}
