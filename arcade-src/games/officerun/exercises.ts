/**
 * 工位微练合集：四项训练元数据与姿态常量。
 * 参考自开源项目 dhjz/office-run (MIT License, Copyright (c) 2026 office-run contributors)。
 */

export type ExerciseId = 'kegel' | 'foot' | 'neck' | 'ytwl'
export type YtwlLetter = 'Y' | 'T' | 'W' | 'L'
export type NeckPose = 'idle' | 'tiltL' | 'tiltR' | 'turnL' | 'turnR' | 'stretch' | 'nodDown' | 'nodUp'
export type FootAction = 'L' | 'R' | 'B'
export type FootSubStage = '1a' | '2a' | '2b' | '3a' | '3b'
export type BannerColor = 'cyan' | 'orange' | 'indigo' | 'amber' | 'mint' | 'violet' | 'purple'
export type YtwlPoseKey = 'FWD' | 'Y' | 'T' | 'W1' | 'W2' | 'L0' | 'L1' | 'L2'

export interface StageMeta {
  tag: string
  progLabel?: string
  rhythm?: string
  stageLabel?: string
  letter?: YtwlLetter
  reps: number
  color: string
  shortDesc?: string
  desc: string
}

export interface ExerciseMeta {
  id: ExerciseId
  title: string
  totalReps: number
  padLen: number
  topBadge: string
  accent: string
  iconBg: string
  homeDesc: string
  homeBadge?: string
  tags: readonly string[]
  introPill: string
  introPillClass: string
  benefit: string
  introTip: string
  bottomTip: string
  footerMain: string
  doneTitle: string
  doneSub: string
  doneCta: string
  stages: readonly StageMeta[]
}

export interface YtwlPose {
  ex: number
  ey: number
  wx: number
  wy: number
  hr: number
  fw: number
  caption: string
}

export const KEGEL_META: ExerciseMeta = {
  id: 'kegel',
  title: '工位提肛',
  totalReps: 50,
  padLen: 2,
  topBadge: '50次 · 约1分钟',
  accent: '#22d3ee',
  iconBg: 'rgba(34,211,238,.16)',
  homeBadge: '6 种模式 · 约1分钟起',
  homeDesc: '从慢练、长保持到快闪，也可以随机换个节奏。',
  tags: ['盆底肌充电', '隐蔽强核心', '柔和呼吸音'],
  introPill: '工位终极隐蔽锻炼 · 同事看不出',
  introPillClass: 'or-pill-mint',
  benefit: '久坐护盆底 · 隐蔽强核心',
  introTip: '上半身纹丝不动 · 呼气向上轻提收紧 · 吸气完全放松',
  bottomTip: '短条快收快放 · 长条收紧保持 · 疲劳或不适即停',
  footerMain: '隐蔽提肛：改善久坐循环 · 养护盆底核心 · 未放松就跳过',
  doneTitle: '充电完成',
  doneSub: '小腹深层温热、下半身轻快就对了',
  doneCta: '已记录今日悄悄打卡',
  stages: [
    { tag: '01 唤醒', stageLabel: 'STAGE 1 · 极速唤醒', rhythm: '节奏：第1拍轻提保持 · 第2拍完全放松', reps: 15, color: '#10f5c0', desc: '慢收找盆底上提感' },
    { tag: '02 燃动', stageLabel: 'STAGE 2 · 燃动快提', rhythm: '节奏：每拍干脆一收一放', reps: 25, color: '#818cf8', desc: '干脆一收一放快提' },
    { tag: '03 地狱', stageLabel: 'STAGE 3 · 地狱巩固', rhythm: '节奏：深收保持 1 秒 · 呼气完全放松', reps: 10, color: '#f59e0b', desc: '长保持巩固发力' },
  ],
}

export const FOOT_META: ExerciseMeta = {
  id: 'foot',
  title: '工位勾脚',
  totalReps: 100,
  padLen: 3,
  topBadge: '100次 · 约1分钟',
  accent: '#10f5c0',
  iconBg: 'rgba(16,245,192,.14)',
  homeBadge: '4 种模式 · 约45秒起',
  homeDesc: '脚跟贴地勾脚尖，双脚同勾、左右交替或随机变奏。',
  tags: ['促进血液循环', '餐后稳糖', '3关节奏'],
  introPill: '坐着就能练 · 静音也能跟',
  introPillClass: 'or-pill-mint',
  benefit: '促进血液循环 · 餐后稳糖',
  introTip: '桌子底下偷偷练 · 脚跟贴地 · 脚尖上勾',
  bottomTip: '跟着霓虹方块落线一起勾',
  footerMain: '勾脚尖：促进血液循环 · 餐后稳糖',
  doneTitle: '打卡完成',
  doneSub: '小腿前侧微酸、脚底微热就对了',
  doneCta: '已记录今日打卡',
  stages: [
    { tag: '01 同步', reps: 30, color: '#10f5c0', desc: '双脚同步热身' },
    { tag: '02 交替', reps: 40, color: '#22c1ff', desc: '常规 + 2倍速' },
    { tag: '03 冲刺', reps: 30, color: '#fb923c', desc: '变奏 + 终极冲刺' },
  ],
}

export const NECK_META: ExerciseMeta = {
  id: 'neck',
  title: '工位颈椎舒缓操',
  totalReps: 32,
  padLen: 2,
  topBadge: '32次 · 约1分20秒',
  accent: '#38bdf8',
  iconBg: 'rgba(56,189,248,.16)',
  homeBadge: '4 种模式 · 约40秒起',
  homeDesc: '来一轮侧倾、转头、沉肩拔高和上下俯仰，节奏可以自己选。',
  tags: ['安全慢节拍', '拒绝猛甩绕圈', '4节全放松'],
  introPill: '久坐低头族救星 · 极慢安全护颈',
  introPillClass: 'or-pill-cyan',
  benefit: '安全慢节拍不头晕 · 拒绝猛甩绕圈',
  introTip: '第1关慢侧倾 · 第2关慢转头 · 第3关沉肩拔高 · 第4关慢俯仰',
  bottomTip: '全程极慢丝滑长条 · 慢慢做才最舒服',
  footerMain: '科学护颈四步：慢侧倾松斜方 · 慢转头看肩 · 沉肩拔高 · 慢俯仰',
  doneTitle: '颈椎舒缓完成',
  doneSub: '脖颈温热轻松、转头顺滑不卡顿就对了',
  doneCta: '已记录今日护颈打卡',
  stages: [
    { tag: '01 慢侧倾', reps: 8, color: '#38bdf8', desc: '耳垂微靠肩' },
    { tag: '02 慢转头', reps: 8, color: '#a3e635', desc: '慢转看肩' },
    { tag: '03 沉肩拔高', reps: 8, color: '#10f5c0', desc: '头顶拔高沉肩' },
    { tag: '04 慢俯仰', reps: 8, color: '#a78bfa', desc: '低头仰头舒颈' },
  ],
}

export const YTWL_META: ExerciseMeta = {
  id: 'ytwl',
  title: 'YTWL 开肩美背',
  totalReps: 76,
  padLen: 2,
  topBadge: '76次 · 约3分半',
  accent: '#c084fc',
  iconBg: 'rgba(192,132,252,.16)',
  homeBadge: '4 种模式 · 约1分20秒起',
  homeDesc: '跟着 Y、T、W、L 四个字母动动肩背，也可单练 W 和 L。',
  tags: ['改善圆肩驼背', 'W/L两段式', '肩胛骨透视'],
  introPill: '经典黄金体态操 · 3轮76次',
  introPillClass: 'or-pill-purple',
  benefit: '改善圆肩驼背 · 精准激活肩袖与肩胛',
  introTip: 'Y/T/W 均从胸前水平前平举起步 · W/L 为完整两段式 4 拍节奏',
  bottomTip: '注意脊柱直立切勿塌腰 · 全程沉肩不耸肩 · 拇指朝后',
  footerMain: '注意脊柱直立切勿塌腰 · 体态较严重可贴墙练习',
  doneTitle: 'YTWL 训练完成',
  doneSub: '肩背酸胀发热、胸腔自然打开就对了！',
  doneCta: '已记录今日体态打卡',
  stages: [
    { tag: 'Y · 上举', progLabel: 'Y 字', letter: 'Y', reps: 20, color: '#10f5c0', shortDesc: '前平举→Y', desc: '下斜方激活' },
    { tag: 'T · 平展', progLabel: 'T 字', letter: 'T', reps: 20, color: '#22c1ff', shortDesc: '前平举→T', desc: '中背菱形肌' },
    { tag: 'W · 两段', progLabel: 'W 字', letter: 'W', reps: 18, color: '#c084fc', shortDesc: '后拉→翻W', desc: '后拉+上翻' },
    { tag: 'L · 两段', progLabel: 'L 字', letter: 'L', reps: 18, color: '#fbbf24', shortDesc: '外旋→展臂', desc: '外旋+展臂' },
  ],
}

export const YTWL_POSES: Readonly<Record<YtwlPoseKey, YtwlPose>> = {
  FWD: { ex: 98, ey: 73, wx: 105, wy: 74, hr: 7.4, fw: 8.6, caption: '起势：双臂胸前水平前平举' },
  Y: { ex: 74, ey: 42, wx: 56, wy: 16, hr: 5.0, fw: 7.4, caption: 'Y 字：斜上举过头 · 沉肩夹背' },
  T: { ex: 60, ey: 68, wx: 28, wy: 68, hr: 5.0, fw: 7.4, caption: 'T 字：双臂水平外展 · 拇指朝后' },
  W1: { ex: 60, ey: 68, wx: 64, wy: 76, hr: 7.2, fw: 8.4, caption: 'W ① 水平后拉屈肘 90°' },
  W2: { ex: 60, ey: 68, wx: 54, wy: 33, hr: 5.4, fw: 7.6, caption: 'W ② 小臂向上外旋成 W 夹背' },
  L0: { ex: 88, ey: 98, wx: 106, wy: 98, hr: 7.2, fw: 8.2, caption: 'L 起势：大臂贴身 · 双手腹前合拢' },
  L1: { ex: 88, ey: 98, wx: 54, wy: 96, hr: 5.6, fw: 7.6, caption: 'L ① 大臂贴身 · 小臂外旋成 L' },
  L2: { ex: 60, ey: 84, wx: 28, wy: 76, hr: 5.0, fw: 7.4, caption: 'L ② 双臂向两侧水平伸直展臂' },
}

// 首页沿用卡片的 topBadge，封面仍从项目元数据取原文。
export const EXERCISES: readonly ExerciseMeta[] = [KEGEL_META, FOOT_META, NECK_META, YTWL_META]
  .map((meta) => ({ ...meta, topBadge: meta.homeBadge ?? meta.topBadge }))

export function getExerciseMeta(id: ExerciseId): ExerciseMeta {
  switch (id) {
    case 'kegel':
      return KEGEL_META
    case 'foot':
      return FOOT_META
    case 'neck':
      return NECK_META
    case 'ytwl':
      return YTWL_META
  }
}
