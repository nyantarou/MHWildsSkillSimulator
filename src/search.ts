import { charms, charmLabel, equipment, jewels, limits, setRules, type Skills, type Item, type Charm } from './catalog.ts'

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
type Score = Pick<Result, 'bonus' | 'excess' | 'cost'>
export function compare(a: Score, b: Score) {
  return b.bonus - a.bonus || a.excess - b.excess || a.cost - b.cost
}

export function equipmentSkills(gear: Item[]) {
  const total: Skills = {}
  const pieces: Skills = {}
  for (const item of gear) {
    for (const [name, level] of Object.entries(item.skills)) {
      total[name] = (total[name] ?? 0) + level
    }
    for (const name of item.sets ?? []) pieces[name] = (pieces[name] ?? 0) + 1
  }
  for (const [name, count] of Object.entries(pieces)) {
    const level = setRules[name].pieces.filter(required => count >= required).length
    if (level) total[name] = level
  }
  return total
}

export function search(query: Query, progress: (count: number) => void = () => {}, limit = 1000000) {
  const choices = equipment(query.type).map((items, index) => items.filter(item =>
    (!query.fixed[index] || item.name === query.fixed[index]) && !query.excluded.includes(item.name)
  ))
  const matches = new Map<string, Result>()
  const owned = charms.filter(c => query.owned.includes(charmLabel(c)))
  const needed = { ...query.required }
  for (const [key, level] of Object.entries(query.extra)) needed[key] = Math.max(needed[key] ?? 0, level)
  const candidates = jewels.filter(j => Object.keys(j.skills).some(k => needed[k]))
  const required = Object.entries(query.required)
  const extra = Object.entries(query.extra)
  const targets = Object.entries(needed)
  const relevant = new Set([...Object.keys(needed), ...candidates.flatMap(j => Object.keys(j.skills))])
  const skillNames = Object.keys(limits)
  const slotOptions = new Map<string, Item[]>()
  for (const kind of ['武器', '防具']) {
    for (const size of [1, 2, 3]) {
      slotOptions.set(kind + size, candidates.filter(j =>
        kind === j.slots[0].kind && size >= j.slots[0].size && (!query.stock || query.stock[j.name] > 0)
      ))
    }
  }
  let visits = 0
  let incomplete = false
  let reverse = false
  const optimal = new Map<string, Pick<Result, 'used' | 'bonus' | 'excess' | 'cost'>>()

  function evaluate(gear: Item[], base: Skills, gearSlots: Item['slots'], charm?: Charm) {
    const slots = charm ? [...gearSlots, ...charm.slots] : gearSlots
    const key = charm ? charmLabel(charm) : ''
    const total = { ...base }
    const used: Skills = {}
    function add(skills: Skills, sign: number) {
      for (const [key, level] of Object.entries(skills)) total[key] = (total[key] ?? 0) + level * sign
    }
    if (charm) add(charm.skills, 1)
    if (required.some(([name, level]) => (total[name] ?? 0) < level && !candidates.some(j => j.skills[name]))) return
    slots.sort((a, b) => Number(b.kind === '武器') - Number(a.kind === '武器') || b.size - a.size)
    const cacheKey = reverse ? [
      slots.map(slot => slot.kind + slot.size).join(','),
      ...Array.from(relevant, name => total[name] ?? 0)
    ].join(':') : ''
    const unusedExcess = reverse ? Object.entries(total).reduce((sum, [name, level]) =>
      sum + (relevant.has(name) ? 0 : Math.max(0, level - limits[name])), 0) : 0
    const cached = optimal.get(cacheKey)
    if (cached) {
      const previous = matches.get(key)
      const score = { ...cached, excess: cached.excess + unusedExcess }
      if (!previous || compare(score, previous) < 0) {
        addJewels(cached.used)
        matches.set(key, { ...score, gear, charm, skills: capped() })
      }
      return
    }
    function addJewels(counts: Skills) {
      for (const jewel of candidates) if (counts[jewel.name]) add(jewel.skills, counts[jewel.name])
    }
    function capped() {
      const skills: Skills = {}
      for (const key of skillNames) if (total[key]) skills[key] = Math.min(limits[key], total[key])
      return skills
    }
    const seen = new Map<string, number>()
    const possible = slots.map(slot => slotOptions.get(slot.kind + slot.size)!)
    const upperBounds = required.map(([key]) => {
      const bounds = [0]
      for (let i = slots.length - 1; i >= 0; i--) {
        bounds.unshift(bounds[0] + Math.max(0, ...possible[i].map(j => j.skills[key] ?? 0)))
      }
      return bounds
    })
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
      if (required.some(([key, level], i) => (total[key] ?? 0) + upperBounds[i][index] < level)) return
      if (index < slots.length && targets.some(([key, level]) => (total[key] ?? 0) < level)) {
        place(index + 1, cost)
        const slot = slots[index]
        for (const jewel of possible[index]) {
          const count = used[jewel.name] ?? 0
          if (query.stock && count >= (query.stock[jewel.name] ?? 0)) continue
          if (Object.keys(jewel.skills).every(k => (total[k] ?? 0) >= (needed[k] ?? 0))) continue
          used[jewel.name] = count + 1
          add(jewel.skills, 1)
          place(index + 1, cost + slot.size)
          add(jewel.skills, -1)
          if (count) used[jewel.name] = count
          else delete used[jewel.name]
        }
        return
      }
      const skills = capped()
      let excess = 0
      for (const key of skillNames) {
        if (!total[key]) continue
        excess += Math.max(0, total[key] - (needed[key] ?? limits[key]))
      }
      const bonus = extra.filter(([k, level]) => (skills[k] ?? 0) >= level).length
      const result = { gear, charm, skills, used: { ...used }, bonus, excess, cost }
      if (reverse) {
        const score = { used: result.used, bonus, excess: excess - unusedExcess, cost }
        const current = optimal.get(cacheKey)
        if (!current || compare(score, current) < 0) optimal.set(cacheKey, score)
      }
      const id = key + (reverse ? '' : JSON.stringify(skills))
      const best = matches.get(id)
      if (!best || compare(result, best) < 0) matches.set(id, result)
    }
    place(0, 0)
  }

  function visit(gear: Item[], options: (Charm | undefined)[]) {
    if (incomplete) return
    if (gear.length === choices.length) {
      const base = equipmentSkills(gear)
      const slots = gear.flatMap(item => item.slots)
      if (required.some(([key, level]) => setRules[key] && (base[key] ?? 0) < level)) return
      for (const charm of options) {
        if (incomplete) break
        evaluate(gear, base, slots, charm)
      }
      return
    }
    for (const item of choices[gear.length]) visit([...gear, item], options)
  }

  // 武器枠だけで決まる条件は、防具を展開する前に判定する。
  const weaponGoals = required.filter(([key]) => candidates.some(j => j.slots[0].kind === '武器' && j.skills[key]))
  function feasibleWeapon(weapon: Item, charm?: Charm) {
    const slots = [...weapon.slots, ...(charm?.slots ?? [])].filter(slot => slot.kind === '武器')
    const used: Skills = {}
    const levels = { ...weapon.skills }
    for (const [name, level] of Object.entries(charm?.skills ?? {})) levels[name] = (levels[name] ?? 0) + level
    function fit(index: number): boolean {
      if (weaponGoals.every(([key, level]) => (levels[key] ?? 0) >= level)) return true
      if (index === slots.length) return false
      for (const jewel of slotOptions.get('武器' + slots[index].size)!) {
        if (query.stock && (used[jewel.name] ?? 0) >= (query.stock[jewel.name] ?? 0)) continue
        used[jewel.name] = (used[jewel.name] ?? 0) + 1
        for (const [key, level] of Object.entries(jewel.skills)) levels[key] = (levels[key] ?? 0) + level
        if (fit(index + 1)) return true
        for (const [key, level] of Object.entries(jewel.skills)) levels[key] -= level
        used[jewel.name]--
      }
      return false
    }
    return fit(0)
  }
  function run(options: (Charm | undefined)[]) {
    for (const weapon of [...choices[0]].reverse()) {
      const valid = options.filter(charm => feasibleWeapon(weapon, charm))
      if (valid.length) visit([weapon], valid)
    }
  }

  if (query.fixedCharm) {
    run(owned.filter(c => charmLabel(c) === query.fixedCharm))
  } else {
    run(query.onlyOwned ? owned : [...owned, undefined])
    if (!matches.size && !incomplete && !query.onlyOwned) {
      reverse = true
      const missing = required.filter(([key, level]) => {
        const maximum = choices.reduce((sum, items) => sum + Math.max(0, ...items.map(item => item.skills[key] ?? 0)), 0)
        return !setRules[key] && maximum < level && !candidates.some(j => j.skills[key])
      })
      run(charms.filter(c => !owned.includes(c) && missing.every(([key, level]) => (c.skills[key] ?? 0) >= level)))
    }
  }
  const results = [...matches.values()].sort((a, b) =>
    Number(Boolean(b.charm)) - Number(Boolean(a.charm)) || compare(a, b)
  )
  return { results, incomplete, reverse, visits }
}
