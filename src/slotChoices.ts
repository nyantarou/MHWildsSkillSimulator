import { jewels, limits, type Item, type Skills } from './catalog.ts'
import { placements, type Query, type Result } from './search.ts'

export function slotChoices(result: Result, query: Query) {
  const free = placements(result.gear, result.charm, result.used)?.flat().filter(slot => !slot.jewel) ?? []
  const choices = jewels.filter(jewel => {
    const slot = jewel.slots[0]
    if (!free.some(s => s.kind === slot.kind && s.size >= slot.size)) return false
    if (query.stock && (result.used[jewel.name] ?? 0) >= (query.stock[jewel.name] ?? 0)) return false
    return Object.keys(jewel.skills).some(name => (result.skills[name] ?? 0) < limits[name])
  })
  return { free, choices }
}

export function addJewel(result: Result, query: Query, jewel: Item): Result {
  if (!slotChoices(result, query).choices.includes(jewel)) return result
  const skills = { ...result.skills }
  const used = { ...result.used, [jewel.name]: (result.used[jewel.name] ?? 0) + 1 }
  let excess = result.excess
  for (const [name, level] of Object.entries(jewel.skills)) {
    const current = skills[name] ?? 0
    const target = Math.max(query.required[name] ?? 0, query.extra[name] ?? 0) || limits[name]
    excess += Math.max(0, current + level - target) - Math.max(0, current - target)
    skills[name] = Math.min(limits[name], current + level)
  }
  const bonus = Object.entries(query.extra).filter(([name, level]) => (skills[name] ?? 0) >= level).length
  const layout = placements(result.gear, result.charm, used)!
  const cost = layout.flat().reduce((sum, slot) => sum + (slot.jewel ? slot.size : 0), 0)
  return { ...result, skills, used, bonus, excess, cost }
}
