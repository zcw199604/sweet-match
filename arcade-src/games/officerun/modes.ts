import type { StorageLike } from './engine.ts'
import {
  FOOT_META, KEGEL_META, NECK_META, YTWL_META, getExerciseMeta,
  type ExerciseId, type ExerciseMeta, type StageMeta,
} from './exercises.ts'

function makeMode<Id extends string>(
  id: Id,
  name: string,
  durationLabel: string,
  description: string,
  stages?: readonly StageMeta[],
) {
  return {
    id, name, durationLabel, description,
    meta: stages ? modeMeta(stages, durationLabel, description) : {},
  }
}

function modeMeta(stages: readonly StageMeta[], durationLabel: string, introTip: string) {
  const totalReps = stages.reduce((sum, stage) => sum + stage.reps, 0)
  return { stages, totalReps, topBadge: `${totalReps}次 · 约${durationLabel.replace('左右', '')}`, introTip }
}

function withReps(stages: readonly StageMeta[], reps: readonly number[]) {
  return stages.map((stage, i) => ({ ...stage, reps: reps[i] }))
}

function kegelStages(reps: readonly number[], labels: readonly string[], rhythms: readonly string[]) {
  return KEGEL_META.stages.map((stage, i) => ({
    ...stage, reps: reps[i], tag: `0${i + 1} ${labels[i]}`, stageLabel: `STAGE ${i + 1} · ${labels[i]}`,
    desc: rhythms[i], rhythm: `节奏：${rhythms[i]}`,
  }))
}

function footStages(reps: readonly number[], labels: readonly string[], rhythms: readonly string[]) {
  return FOOT_META.stages.map((stage, i) => ({
    ...stage, reps: reps[i], tag: `0${i + 1} ${labels[i]}`, desc: rhythms[i],
  }))
}

const slowKegelStages = (hold: number, rest: number) =>
  kegelStages([3, 4, 3], ['起步', '继续', '收尾'], Array<string>(3).fill(`收 ${hold} 秒 · 放松 ${rest} 秒`))

const neckStages = withReps(NECK_META.stages, [4, 4, 4, 4])
const ytwlShort = withReps(YTWL_META.stages, [8, 8, 6, 6])

export const MODES = {
  kegel: [
    makeMode('classic', '经典三关', '1分钟', '先慢收找节奏，再快提，最后做几次长保持。'),
    makeMode('starter', '新手慢练', '1分12秒', '轻轻收紧 3 秒，再放松 4 秒。', slowKegelStages(3, 4)),
    makeMode('endurance', '耐力长保持', '1分42秒', '收紧和放松各 5 秒，按自己的幅度慢慢做。', slowKegelStages(5, 5)),
    makeMode('ladder', '阶梯挑战', '1分6秒', '从收紧 2 秒加到 8 秒，再慢慢减回来，每次放松一样久。',
      kegelStages([3, 1, 3], ['逐级加长', '最长一拍', '逐级缩短'], ['收 2、4、6 秒', '收 8 秒', '收 6、4、2 秒'])),
    makeMode('burst', '快闪爆发', '56秒', '每组快提 10 次，前两组做完各休息 8 秒。',
      kegelStages([10, 10, 10], ['第一组', '第二组', '第三组'], ['收 0.5 秒 · 放松 0.8 秒 · 组间歇 8 秒', '收 0.5 秒 · 放松 0.8 秒 · 组间歇 8 秒', '收 0.5 秒 · 放松 0.8 秒'])),
    makeMode('random', '随机', '1分钟左右', '每关都有快提、短保持和长保持，顺序每次都会重新打乱。',
      kegelStages([6, 6, 6], ['随机起步', '随机变奏', '随机收尾'], Array<string>(3).fill('快提、短保持和长保持随机出现'))),
  ],
  foot: [
    makeMode('classic', '经典三关', '1分钟', '从双脚同勾开始，再做左右交替和变奏。'),
    makeMode('slow', '慢速稳勾', '50秒', '每 1.2 秒勾一下，中间一关左右交替。',
      footStages([10, 20, 10], ['双脚同勾', '左右交替', '双脚同勾'], ['双脚一起勾', '左脚、右脚轮流勾', '双脚一起勾'])),
    makeMode('alternate', '交替连击', '50秒', '全程左右交替，中间一关提到 2 倍速。',
      footStages([30, 40, 30], ['常速交替', '2 倍速', '常速交替'], ['左右交替', '2 倍速左右交替', '左右交替'])),
    makeMode('random', '随机', '45秒', '跟着随机出现的左右脚和双脚节拍勾，间或加速。',
      footStages([24, 32, 24], ['随机起步', '随机变奏', '随机收尾'], ['常速与快拍交替出现', '留意 2 倍速提示', '跟着节拍勾脚'])),
  ],
  neck: [
    makeMode('classic', '经典四节', '1分20秒', '按顺序慢慢做侧倾、转头、沉肩拔高和俯仰。'),
    makeMode('quick', '精简版', '40秒', '四节各做 4 次，节奏和经典一样。', neckStages),
    makeMode('deep', '深度慢拉', '1分半', '每个动作停 3 秒，再用 2 秒慢慢回正。', neckStages),
    makeMode('random', '随机', '1分钟', '四种动作成对出现，每次停 2 秒，再慢慢回正。', neckStages),
  ],
  ytwl: [
    makeMode('classic', '经典三轮', '3分半', '按经典节奏做三轮，W 和 L 都分两段。'),
    makeMode('single', '单轮快练', '1分20秒', '只做经典的第一轮，四个字母各练一段。', ytwlShort),
    makeMode('wl', '夹背强化', '1分25秒', '只做 W 和 L，两种动作轮流做两轮。', withReps(YTWL_META.stages.slice(2), [12, 12])),
    makeMode('random', '随机', '1分25秒', '四个字母各做两段，顺序打乱，换段前会提示。', ytwlShort),
  ],
} as const

export type ModeId<Id extends ExerciseId = ExerciseId> = (typeof MODES)[Id][number]['id']

function getMode(id: ExerciseId, mode: string | null) {
  const modes = MODES[id]
  return modes.find((item) => item.id === mode) ?? modes[0]
}

export function resolveMeta(id: ExerciseId, mode: string = 'classic'): ExerciseMeta {
  const base = getExerciseMeta(id)
  const selected = getMode(id, mode)
  if (selected.id === 'classic') return base
  return {
    ...base,
    ...selected.meta,
    introPill: selected.name,
    bottomTip: selected.description,
  }
}

export function loadMode(id: ExerciseId, storage?: StorageLike): ModeId {
  try {
    return getMode(id, (storage ?? localStorage).getItem(`pao-officerun.mode.${id}`)).id
  } catch {
    return 'classic'
  }
}

export function saveMode(id: ExerciseId, mode: string, storage?: StorageLike): void {
  const selected = getMode(id, mode).id
  try {
    (storage ?? localStorage).setItem(`pao-officerun.mode.${id}`, selected)
  } catch {
    // 本次选择由组件保留。
  }
}
