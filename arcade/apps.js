// 三款打包好的 React 小游戏（源码 arcade-src/，构建 npm run build:arcade）：样式先到再挂载，免得闪一下没排版的画面。
const sheets = new Map()
function style(name) {
  if (!sheets.has(name)) {
    sheets.set(name, new Promise((done, fail) => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = new URL(`./apps/${name}.css`, import.meta.url).href
      link.onload = () => done()
      link.onerror = () => { sheets.delete(name); link.remove(); fail(new Error(`样式加载失败：${name}`)) }
      document.head.append(link)
    }))
  }
  return sheets.get(name)
}
export async function loadApp(name) {
  const [module] = await Promise.all([import(`./apps/${name}.js`), style(name)])
  return module
}
