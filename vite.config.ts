import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 每次构建一个编号：写进程序，也单独放一个 version.json。开着的旧网页去拿 version.json，对不上就知道网页更新了
const BUILD_ID = String(Date.now());

// GitHub Pages 部署在 /<仓库名>/ 下，用相对路径最省事
export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    react(),
    {
      name: 'version-json',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) });
      },
    },
  ],
});
