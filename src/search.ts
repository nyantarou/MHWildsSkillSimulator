import { charms, charmLabel, equipment, jewels, limits, type Skills, type Item, type Charm } from './catalog.ts'

export type Query = {
  type: string
  required: Skills
  extra: Skills
  fixed: string[]
  excluded: string[]
  owned: string[]
  onlyOwned: boolean
  fixedCharm: string
  stock?: Skills
}
export type Result = {
  gear: Item[]
  charm?: Charm
  skills: Skills
  used: Skills
  bonus: number
  excess: number
  cost: number
}
export function compare(a: Result, b: Result) {
  return b.bonus - a.bonus || a.excess - b.excess || a.cost - b.cost
}

export function search(query: Query, progress: (count: number) => void = () => {}, limit = 1000000) {
  const choices = equipment(query.type).map((items, index) => items.filter(item =>
    (!query.fixed[index] || item.name === query.fixed[index]) && !query.excluded.includes(item.name)
  ))
  const matches = new Map<string, Result>()
  const owned = charms.filter(c => query.owned.includes(charmLabel(c)))
  const needed = { ...query.required, ...query.extra }
  const candidates = jewels.filter(j => Object.keys(j.skills).some(k => needed[k]))
  let visits = 0
  let incomplete = false
  let reverse = false

  function evaluate(gear: Item[], charm?: Charm) {
    const all = charm ? [...gear, charm] : gear
    const slots = all.flatMap(item => item.slots)
    const total: Skills = {}
    const used: Skills = {}
    function add(skills: Skills, sign: number) {
      for (const [key, level] of Object.entries(skills)) total[key] = (total[key] ?? 0) + level * sign
    }
    for (const item of all) add(item.skills, 1)
    const seen = new Map<string, number>()
    const possible = slots.map(slot => candidates.filter(j =>
      slot.kind === j.slots[0].kind && slot.size >= j.slots[0].size
    ))
    function place(index: number, cost: number) {
      if (incomplete) return
      if (++visits > limit) {
        incomplete = true
        return
      }
      if (visits % 5000 === 0) progress(visits)
      const state = index + ':' + candidates.map(j => used[j.name] ?? 0).join(',')
      if ((seen.get(state) ?? Infinity) <= cost) return
      seen.set(state, cost)
      for (const [key, level] of Object.entries(query.required)) {
        let upper = total[key] ?? 0
        for (let i = index; i < slots.length && upper < level; i++) {
          upper += Math.max(0, ...possible[i].map(j => j.skills[key] ?? 0))
        }
        if (upper < level) return
      }
      if (index < slots.length) {
        place(index + 1, cost)
        const slot = slots[index]
        for (const jewel of possible[index]) {
          const count = used[jewel.name] ?? 0
          if (query.stock && count >= (query.stock[jewel.name] ?? 0)) continue
          if (Object.keys(jewel.skills).every(k => (total[k] ?? 0) >= needed[k])) continue
          used[jewel.name] = count + 1
          add(jewel.skills, 1)
          place(index + 1, cost + slot.size)
          add(jewel.skills, -1)
          if (count) used[jewel.name] = count
          else delete used[jewel.name]
        }
        return
      }
      if (Object.entries(query.required).some(([k, level]) => (total[k] ?? 0) < level)) return
      const skills: Skills = {}
      let excess = 0
      for (const key of Object.keys(limits)) {
        if (!total[key]) continue
        skills[key] = Math.min(limits[key], total[key])
        excess += Math.max(0, total[key] - (needed[key] ?? limits[key]))
      }
      const bonus = Object.entries(query.extra).filter(([k, level]) => (skills[k] ?? 0) >= level).length
      const result = { gear, charm, skills, used: { ...used }, bonus, excess, cost }
      const key = (charm ? charmLabel(charm) : '') + (reverse ? '' : JSON.stringify(skills))
      const best = matches.get(key)
      if (!best || compare(result, best) < 0) matches.set(key, result)
    }
    place(0, 0)
  }

  function visit(gear: Item[], options: (Charm | undefined)[]) {
    if (incomplete) return
    if (gear.length === choices.length) {
      for (const charm of options) evaluate(gear, charm)
      return
    }
    for (const item of choices[gear.length]) visit([...gear, item], options)
  }

  if (query.fixedCharm) {
    visit([], owned.filter(c => charmLabel(c) === query.fixedCharm))
  } else {
    visit([], query.onlyOwned ? owned : [...owned, undefined])
    if (!matches.size && !incomplete && !query.onlyOwned) {
      reverse = true
      visit([], charms.filter(c => !owned.includes(c)))
    }
  }
  const results = [...matches.values()].sort((a, b) =>
    Number(Boolean(b.charm)) - Number(Boolean(a.charm)) || compare(a, b)
  )
  return { results, incomplete, reverse, visits }
}
