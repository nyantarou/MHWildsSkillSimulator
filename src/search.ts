import { charms, charmLabel, equipment, gogmaWeapon, jewels, limits, setRules, skillGroups, type GogmaConfig, type Skills, type Item, type Charm, type Slot } from './catalog.ts'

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
  customCharms?: Charm[]
  gogma?: GogmaConfig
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

const weaponSkills = new Set(Object.values(skillGroups.武器スキル).flatMap(group => Object.keys(group)))
const jewelByName = new Map(jewels.map(jewel => [jewel.name, jewel]))

// 大きい珠から、条件を満たす最小の枠へ入れる。旧保存データも同じ手順で再現する。
export function placements(gear: Item[], charm: Charm | undefined, used: Skills) {
  const items = charm ? [...gear, charm] : gear
  const slots = items.flatMap((item, index) => item.slots.map(slot => ({ ...slot, index, jewel: '' })))
  slots.sort((a, b) => a.size - b.size)
  const requested = Object.entries(used).map(([name, count]) => ({ jewel: jewelByName.get(name), count }))
  if (requested.some(({ jewel, count }) => !jewel || !Number.isInteger(count) || count < 1)) return
  requested.sort((a, b) => b.jewel!.slots[0].size - a.jewel!.slots[0].size)
  for (const { jewel, count } of requested) {
    const need = jewel!.slots[0]
    for (let i = 0; i < count; i++) {
      const slot = slots.find(s => !s.jewel && s.kind === need.kind && s.size >= need.size)
      if (!slot) return
      slot.jewel = jewel!.name
    }
  }
  return items.map((_, index) => slots.filter(slot => slot.index === index))
}

type Half = Omit<Result, 'charm'>
type Gear = { gear: Item[]; total: Skills; slots: Slot[] }

function gearOptions(choices: Item[][], limit = 12000, requiredSets: Skills = {}, initialSets: string[] = []) {
  const options: Gear[] = []
  let truncated = false
  function visit(gear: Item[]) {
    for (const [name, level] of Object.entries(requiredSets)) {
      const needed = setRules[name].pieces[level - 1]
      const count = Number(initialSets.includes(name)) + gear.filter(item => item.sets?.includes(name)).length
      const remaining = choices.slice(gear.length).filter(items => items.some(item => item.sets?.includes(name))).length
      if (count + remaining < needed) return
    }
    if (options.length >= limit) {
      truncated = true
      return
    }
    if (gear.length === choices.length) {
      const carrier: Item = { name: '', skills: {}, slots: [], sets: initialSets }
      options.push({ gear, total: equipmentSkills(initialSets.length ? [carrier, ...gear] : gear), slots: gear.flatMap(item => item.slots) })
      return
    }
    const items = choices[gear.length]
    // 各部位の候補を巡回して、上限時にも特定の頭防具に偏りにくくする。
    const offset = items.length ? gear.reduce((sum, item) => sum + item.name.length, 0) % items.length : 0
    for (let i = 0; i < items.length; i++) {
      const item = items[(i + offset) % items.length]
      visit([...gear, item])
      if (truncated) break
    }
  }
  visit([])
  return { options, truncated }
}

export function search(query: Query, progress: (count: number) => void = () => {}, limit = 1000000) {
  const catalog = equipment(query.type)
  const weapon = query.gogma && gogmaWeapon(query.type, query.gogma)
  const choices = catalog.map((items, index) => (index === 0 && weapon ? [weapon] : items).filter(item =>
    (!query.fixed[index] || item.name === query.fixed[index]) && !query.excluded.includes(item.name)
  ))
  const goals = { ...query.required, ...query.extra }
  const relevantSets = new Set(Object.keys(goals).filter(name => setRules[name]))
  const armorChoices = choices.slice(1).map(items => {
    const distinct = new Map<string, Item>()
    for (const item of items) {
      const key = JSON.stringify([item.slots, Object.entries(item.skills).sort(), (item.sets ?? []).filter(name => relevantSets.has(name)).sort()])
      if (!distinct.has(key)) distinct.set(key, item)
    }
    const score = (item: Item) => Object.keys(item.skills).filter(name => goals[name]).length +
      (item.sets ?? []).filter(name => relevantSets.has(name)).length * 3
    return [...distinct.values()].sort((a, b) => score(b) - score(a))
  })
  const weapons = gearOptions([choices[0]]).options
  const requiredSets = Object.fromEntries(Object.entries(query.required).filter(([name]) => setRules[name]))
  const armorSearch = gearOptions(armorChoices, Math.min(12000, Math.max(1, limit)), requiredSets, weapon?.sets ?? [])
  const armor = armorSearch.options
  const matches = new Map<string, Result>()
  const owned = [...new Map([...charms, ...(query.customCharms ?? [])].map(c => [charmLabel(c), c])).values()]
    .filter(c => query.owned.includes(charmLabel(c)))
  let visits = 0
  let incomplete = false
  let reverse = false

  function solve(kind: Slot['kind'], options: Gear[]) {
    const belongs = (key: string) => weaponSkills.has(key) === (kind === '武器')
    const required = Object.entries(query.required).filter(([name]) => belongs(name))
    const extra = Object.entries(query.extra).filter(([name]) => belongs(name))
    const needed: Skills = Object.fromEntries(required)
    for (const [key, level] of extra) needed[key] = Math.max(needed[key] ?? 0, level)
    const goals = Object.entries(needed)
    const candidates = jewels.filter(j => j.slots[0].kind === kind &&
      (!query.stock || query.stock[j.name] > 0) && Object.keys(j.skills).some(k => needed[k]))
    const relevant = new Set([...Object.keys(needed), ...candidates.flatMap(j => Object.keys(j.skills))])
    const slotOptions = [0, 1, 2, 3].map(size => candidates.filter(j => j.slots[0].size <= size))
    const cache = new Map<string, Half[]>()
    const recipes = new Map<string, Pick<Half, 'used' | 'cost'>[]>()
    const maximum: Skills = {}
    for (const [key] of required) {
      maximum[key] = Math.max(0, ...options.map(option => option.total[key] ?? 0))
    }

    function decorate(total: Skills, slots: number[]) {
      const key = slots.join('') + ':' + Array.from(relevant, name => total[name] ?? 0).join(',')
      const cached = recipes.get(key)
      if (cached) return cached
      const found: Pick<Half, 'used' | 'cost'>[] = []
      const used: Skills = {}
      const seen = new Map<string, number>()
      const upper = required.map(([name]) => {
        const bounds = [0]
        for (let i = slots.length - 1; i >= 0; i--) {
          bounds.unshift(bounds[0] + Math.max(0, ...slotOptions[slots[i]].map(j => j.skills[name] ?? 0)))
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
        if (required.some(([name, level], i) => (total[name] ?? 0) + upper[i][index] < level)) return
        const state = index + ':' + Object.keys(used).sort().map(name => name + used[name]).join(',')
        if ((seen.get(state) ?? Infinity) <= cost) return
        seen.set(state, cost)
        if (index === slots.length || goals.every(([name, level]) => (total[name] ?? 0) >= level)) {
          found.push({ used: { ...used }, cost })
          return
        }
        place(index + 1, cost)
        for (const jewel of slotOptions[slots[index]]) {
          const count = used[jewel.name] ?? 0
          if (query.stock && count >= query.stock[jewel.name]) continue
          const effects = Object.entries(jewel.skills)
          if (effects.every(([name]) => (total[name] ?? 0) >= (needed[name] ?? 0))) continue
          used[jewel.name] = count + 1
          for (const [name, level] of effects) total[name] = (total[name] ?? 0) + level
          place(index + 1, cost + slots[index])
          for (const [name, level] of effects) total[name] -= level
          if (count) used[jewel.name] = count
          else delete used[jewel.name]
        }
      }
      place(0, 0)
      recipes.set(key, found)
      return found
    }

    return (charm?: Charm) => {
      const fixed = Object.entries(charm?.skills ?? {}).filter(([name]) => belongs(name))
      const slots = (charm?.slots ?? []).filter(slot => slot.kind === kind).map(slot => slot.size)
      const key = JSON.stringify([fixed, slots, reverse])
      const cached = cache.get(key)
      if (cached) return cached
      if (required.some(([name, level]) => maximum[name] + (charm?.skills[name] ?? 0) < level &&
        !candidates.some(j => j.skills[name]))) return []
      const results = new Map<string, Half>()
      for (const option of options) {
        if (incomplete) break
        const base = { ...option.total }
        for (const [name, level] of fixed) base[name] = (base[name] ?? 0) + level
        if (required.some(([name, level]) => (base[name] ?? 0) < level && !candidates.some(j => j.skills[name]))) continue
        const available = [...option.slots.map(slot => slot.size), ...slots].sort((a, b) => b - a)
        const recipes = decorate({ ...base }, available)
        for (const { used, cost } of recipes) {
          const levels = { ...base }
          for (const [name, count] of Object.entries(used)) {
            for (const [skill, level] of Object.entries(jewelByName.get(name)!.skills)) {
              levels[skill] = (levels[skill] ?? 0) + level * count
            }
          }
          const skills: Skills = {}
          let excess = 0
          for (const name of Object.keys(levels).sort()) {
            skills[name] = Math.min(limits[name], levels[name])
            excess += Math.max(0, levels[name] - (needed[name] ?? limits[name]))
          }
          const bonus = extra.filter(([name, level]) => (skills[name] ?? 0) >= level).length
          const half = { gear: option.gear, skills, used, bonus, excess, cost }
          const id = reverse ? '' : JSON.stringify(skills)
          const best = results.get(id)
          if (!best || compare(half, best) < 0) results.set(id, half)
        }
      }
      const list = [...results.values()]
      cache.set(key, list)
      return list
    }
  }

  const solveWeapons = solve('武器', weapons)
  const solveArmor = solve('防具', armor)
  function run(options: (Charm | undefined)[]) {
    for (const charm of options) {
      if (incomplete) break
      const first = solveWeapons(charm)
      if (!first.length) continue
      const second = solveArmor(charm)
      const key = charm ? charmLabel(charm) : ''
      for (const weapon of first) {
        for (const body of second) {
          if (++visits > limit) {
            incomplete = true
            return
          }
          const result = {
            gear: [...weapon.gear, ...body.gear], charm,
            skills: { ...weapon.skills, ...body.skills }, used: { ...weapon.used, ...body.used },
            bonus: weapon.bonus + body.bonus, excess: weapon.excess + body.excess, cost: weapon.cost + body.cost
          }
          const id = key + (reverse ? '' : JSON.stringify(result.skills))
          const previous = matches.get(id)
          if (!previous || compare(result, previous) < 0) matches.set(id, result)
        }
      }
    }
  }

  if (query.fixedCharm) {
    run(owned.filter(c => charmLabel(c) === query.fixedCharm))
  } else {
    run(query.onlyOwned ? owned : [...owned, undefined])
    if (!matches.size && !incomplete && !query.onlyOwned) {
      reverse = true
      run(charms.filter(c => !owned.includes(c)))
    }
  }
  const results = [...matches.values()].sort((a, b) =>
    Number(Boolean(b.charm)) - Number(Boolean(a.charm)) || compare(a, b)
  )
  return { results, incomplete: incomplete || armorSearch.truncated, reverse, visits }
}
