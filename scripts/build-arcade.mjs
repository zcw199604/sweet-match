// 把 arcade-src/ 里三款 React 小游戏打成浏览器直接能加载的模块，产物在 arcade/apps/（随站点发布，要提交）。
//   npm run build:arcade
// three 用站里已有的 vendor/three，图片用 arcade/art，都不打进包里。
import { rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), outdir = join(root, 'arcade/apps');
const games = ['quicktap', 'officerun', 'wordcheck'], entry = (ext) => games.map((g) => join(root, 'arcade-src', `${g}.${ext}`));
const site = {
  name: 'site-files',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: '../../vendor/three/three.module.min.js', external: true }));
    b.onResolve({ filter: /\/art\/.*\.webp$/ }, ({ path }) => ({ path: path.replace(/^.*\/art\//, ''), namespace: 'art' }));
    b.onLoad({ filter: /.*/, namespace: 'art' }, ({ path }) => ({ contents: `export default new URL('../art/${path}', import.meta.url).href`, loader: 'js' }));
  }
};
const common = { outdir, bundle: true, minify: true, target: ['es2022', 'safari16'], charset: 'utf8', logLevel: 'info' };
rmSync(outdir, { recursive: true, force: true });
await build({ ...common, entryPoints: entry('ts'), format: 'esm', splitting: true, chunkNames: 'chunk-[hash]', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' }, legalComments: 'linked', plugins: [site] });
await build({ ...common, entryPoints: entry('css'), external: ['*.woff2', '*.webp'] });
