import armorResistance from './armorResistance.json' with { type: 'json' }
import weaponPower from './weaponPower.json' with { type: 'json' }
import type { Skills, WeaponPower } from './catalog.ts'
import type { Query, Result } from './search.ts'

export const elements = ['火', '水', '雷', '氷', '龍']
const resistanceData: Record<string, number[]> = armorResistance
const powerData: Record<string, number[]> = weaponPower

export function resistance(result: Result) {
  const skills = result.skills
  const defense = [0, 0, 0, 0, 3, 3, 5, 5][skills.防御 ?? 0]
  const totals = elements.map(element => defense + [0, 6, 12, 20][skills[element + '耐性'] ?? 0])
  for (const item of result.gear.slice(1)) {
    const values = resistanceData[item.name.replace(/（限界突破）$/, '')]
    if (!values) return
    for (let i = 0; i < totals.length; i++) totals[i] += values[i]
  }
  return totals
}

// 武器の生産・復元を含む基礎値。スラアクは実機の攻撃激化 +10、生産 +15、復元 +33。
export function gogmaPower(query: Query): WeaponPower {
  if (query.gogma?.power) return query.gogma.power
  return query.type === 'スラッシュアックス' ? { raw: 248, affinity: 0 } : { raw: 200, affinity: -10 }
}

function conditionalEffects(skills: Skills, type: string) {
  const effects: { name: string; affinity: number; attack: number }[] = []
  function add(name: string, affinity: number, attack = 0) {
    if (affinity || attack) effects.push({ name, affinity, attack })
  }
  const challenger = skills.挑戦者 ?? 0
  const foray = skills.攻勢 ?? 0
  const shot = skills.フォースショット ?? 0
  const strength = skills.闢獣の力 ?? 0
  if (strength) add('力自慢' + (strength === 1 ? 'Ⅰ' : 'Ⅱ') + '（相殺・鍔迫り合い成功）', 0, strength === 1 ? 10 : 25)
  add('逆襲（吹き飛ばされた後）', 0, [0, 10, 15, 25][skills.逆襲 ?? 0])
  add('巧撃（回避成功）', 0, [0, 10, 15, 20, 25, 30][skills.巧撃 ?? 0])
  add('フルチャージ（体力最大）', 0, [0, 3, 6, 10, 15, 20][skills.フルチャージ ?? 0])
  add('逆恨み（赤ゲージ）', 0, 5 * (skills.逆恨み ?? 0))
  if (skills.連撃 && type) {
    const values = ['大剣', '狩猟笛'].includes(type) ? [0, 10, 12, 14, 16, 18]
      : ['弓', 'ライトボウガン', 'ヘビィボウガン'].includes(type) ? [0, 6, 7, 8, 9, 10]
      : [0, 8, 10, 12, 15, 18]
    add('連撃（5ヒット以上）', 0, values[skills.連撃])
  }
  add('挑戦者（怒り）', [0, 3, 5, 7, 10, 15][challenger], [0, 4, 8, 12, 16, 20][challenger])
  add('力の解放', (skills.力の解放 ?? 0) * 10)
  add('攻勢（毒・麻痺）', [0, 0, 5, 10, 15, 20][foray], [0, 6, 8, 10, 12, 15][foray])
  add('蒼雷一閃', skills.海竜の渦雷 ? 15 : 0)
  add('抜刀術【技】', [0, 50, 75, 100][skills['抜刀術【技】'] ?? 0])
  add('滑走強化', skills.革細工の滑性 ? 30 : 0)
  add('濡れ刃紋（水濡れ）', (skills.濡れ刃紋 ?? 0) * 3)
  add('濡れ刃紋（泡）', (skills.濡れ刃紋 ?? 0) * 7)
  add('フォースショット（4・6発目）', [0, 8, 10, 12][shot], [0, 3, 6, 10][shot])
  return effects
}

export function physicalPower(power: WeaponPower, skills: Skills, active: string[] = [], wound = false, type = '') {
  const attackLevel = skills.攻撃 ?? 0
  const attackRate = [1, 1, 1, 1, 1.02, 1.04][attackLevel]
  const attackBonus = [0, 3, 5, 7, 8, 9][attackLevel]
  const fortitude = skills.ヌシの魂 ? 1.05 : 1
  const effects = conditionalEffects(skills, type)
  const enabled = effects.filter(effect => active.includes(effect.name))
  const raw = power.raw * attackRate * fortitude + attackBonus + enabled.reduce((sum, effect) => sum + effect.attack, 0)
  const baseAffinity = power.affinity + 4 * (skills.見切り ?? 0) + enabled.reduce((sum, effect) => sum + effect.affinity, 0)
  const weakness = skills.弱点特効 ?? 0
  const weakSpot = [0, 5, 10, 15, 20, 30][weakness] + (wound ? [0, 3, 5, 10, 15, 20][weakness] : 0)
  const maximumMight = 10 * (skills.渾身 ?? 0)
  const critical = [1.25, 1.28, 1.31, 1.34, 1.37, 1.4][skills.超会心 ?? 0]
  function expected(rate: number, attack: number) {
    const affinity = Math.max(-100, Math.min(100, rate))
    const multiplier = affinity < 0 ? 1 + affinity * 0.25 / 100 : 1 + affinity * (critical - 1) / 100
    return { affinity, value: attack * multiplier }
  }
  function scenario(attack: number, affinity: number) {
    return { raw: attack, normal: expected(affinity, attack), weak: expected(affinity + weakSpot + maximumMight, attack) }
  }
  const black = skills.黒蝕竜の力 ?? 0
  const frenzyBonus = 15 + [0, 3, 6, 10][skills.無我の境地 ?? 0]
  const infected = black === 2 ? scenario(raw + 10, baseAffinity) : undefined
  const cured = black || skills.無我の境地
    ? scenario(raw + (black === 2 ? 15 : 0), baseAffinity + frenzyBonus) : undefined
  return { ...scenario(raw, baseAffinity), critical, effects, infected, cured, frenzyBonus }
}

export function buildStats(result: Result, query: Query, active: string[] = [], wound = false) {
  const values = powerData[result.gear[0].name]
  const power = query.gogma ? gogmaPower(query) : values && { raw: values[0], affinity: values[1] }
  return { resistance: resistance(result), power, attack: power && physicalPower(power, result.skills, active, wound, query.type) }
}
