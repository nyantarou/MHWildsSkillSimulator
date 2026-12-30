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

export function physicalPower(power: WeaponPower, skills: Skills) {
  const attackLevel = skills.攻撃 ?? 0
  const attackRate = [1, 1, 1, 1, 1.02, 1.04][attackLevel]
  const attackBonus = [0, 3, 5, 7, 8, 9][attackLevel]
  const fortitude = skills.ヌシの魂 ? 1.05 : 1
  const raw = power.raw * attackRate * fortitude + attackBonus
  const baseAffinity = power.affinity + 4 * (skills.見切り ?? 0)
  const weakSpot = [0, 5, 10, 15, 20, 30][skills.弱点特効 ?? 0]
  const maximumMight = 10 * (skills.渾身 ?? 0)
  const critical = [1.25, 1.28, 1.31, 1.34, 1.37, 1.4][skills.超会心 ?? 0]
  function expected(rate: number) {
    const affinity = Math.max(-100, Math.min(100, rate))
    const multiplier = affinity < 0 ? 1 + affinity * 0.25 / 100 : 1 + affinity * (critical - 1) / 100
    return { affinity, value: raw * multiplier }
  }
  return { raw, critical, normal: expected(baseAffinity), weak: expected(baseAffinity + weakSpot + maximumMight) }
}

export function buildStats(result: Result, query: Query) {
  const values = powerData[result.gear[0].name]
  const power = query.gogma ? gogmaPower(query) : values && { raw: values[0], affinity: values[1] }
  return { resistance: resistance(result), power, attack: power && physicalPower(power, result.skills) }
}
