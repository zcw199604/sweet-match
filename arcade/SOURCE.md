# arcade 的来源

- 来源：作者自己的项目 AnonChat，`frontend/src/features/games/`，提交 `49faaea6`。
- 封面、场景、图集（`art/`）、八款单人游戏和五子棋的画面，以及 `arcade-src/` 里三款 React 游戏都取自那里（`art/covers/wallshot.webp` 除外，它是用本站的 `wallshot-art.js` 画的）。

## 改动

- Vite 的资源引用改成 `new URL(…, import.meta.url)`；图集 JSON 合并进 `art/manifest.js`；去掉只在开发环境才有的判断，调试接口常驻（端到端测试用）。
- 样式从 `games.css` 里抽出用到的部分，作用域从 `.games-app` / `.online-page` / `.online-frame` 换成本站的 `:root` / `main` / `#game`。
- `kit.js` 的存档键改为 `pao-arcade-<游戏>`，没有新存档时读旧存档（`legacy.js`）。
- 数独鸭的音效默认打开，竖屏时按剩余高度收窄；全屏时退出按钮固定在最左边。
- 五子棋加了本地对局和联机的适配（`gomoku.js` 末尾）。
- 三款 React 游戏：品牌字样换成泡姆街机厅，本机键名前缀换成 `pao-`，榜单改走本站的 `reportScore`，「老板键」换成空替身；审核科加了手机横屏布局。

## 第三方

- 工位微练的动作编排和音效参考 [dhjz/office-run](https://github.com/dhjz/office-run)（MIT License），部分代码改编自它；界面里保留了出处，许可全文见 `third_party/office-run/LICENSE`。
- `fonts/`：Baloo 2，SIL Open Font License 1.1，全文见 `fonts/baloo-2-LICENSE`。
- `apps/` 打包进了 React 19.3.1（MIT License），声明见同目录的 `*.LEGAL.txt`。
