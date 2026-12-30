type Report = (board: string, score: number) => Promise<string>
let report: Report = async () => ''

/** 本站的榜单提交由舞台传进来（app.js 的 reportScore），挂载时接上。 */
export function connectScore(next: Report | undefined): void {
  report = next ?? (async () => '')
}
export function reportScore(board: string, score: number): Promise<string> {
  return score > 0 ? report(board, Math.round(score)) : Promise.resolve('')
}
