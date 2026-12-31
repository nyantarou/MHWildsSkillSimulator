import { charmByLabel, charms, craftedCharms, charmLabel, equipment, upgradedArmor, gogmaWeapon, jewels, limits, setRules, skillGroups, type GogmaConfig, type Skills, type Item, type Charm, type Slot } from './catalog.ts'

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
  limitBreak?: boolean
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
export type CharmSuggestion = { result: Result; gained: string[] }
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

// 武器候補全体の楽観的な上界で、必須の武器スキルを満たせない護石を除く。
function possibleWeaponCharms(weapons: Item[], candidates: (Charm | undefined)[], required: Skills, stock?: Skills) {
  const goals = Object.entries(required).filter(([name]) => weaponSkills.has(name))
  if (!goals.length) return new Set(candidates)
  const maxSlots = Array.from({ length: Math.max(0, ...weapons.map(w => w.slots.filter(s => s.kind === '武器').length)) }, (_, i) =>
    Math.max(0, ...weapons.map(w => w.slots.filter(s => s.kind === '武器').map(s => s.size).sort((a, b) => b - a)[i] ?? 0)))
  const base: Skills = Object.fromEntries(goals.map(([name]) => [name, Math.max(0, ...weapons.map(w => w.skills[name] ?? 0))]))
  const decorations = jewels.filter(j => j.slots[0].kind === '武器' && (!stock || stock[j.name] > 0) && goals.some(([name]) => j.skills[name]))
  const cache = new Map<string, boolean>()
  function possible(charm?: Charm) {
    const slots = [...maxSlots, ...(charm?.slots ?? []).filter(s => s.kind === '武器').map(s => s.size)].sort((a, b) => b - a)
    const levels = goals.map(([name]) => (base[name] ?? 0) + (charm?.skills[name] ?? 0))
    const key = JSON.stringify([slots, levels])
    const cached = cache.get(key)
    if (cached !== undefined) return cached
    let nodes = 0
    const memo = new Set<string>()
    function visit(values: number[], sizes: number[]): boolean {
      if (goals.every(([, level], i) => values[i] >= level)) return true
      if (!sizes.length) return false
      if (++nodes > 10000) return true // 判定しきれない場合は候補を残す。
      const state = sizes.join('') + ':' + values.map((v, i) => Math.min(v, goals[i][1])).join(',')
      if (memo.has(state)) return false
      memo.add(state)
      const missing = goals.map(([name, level], i) => ({ name, level, i })).filter(g => values[g.i] < g.level)
      const choices = missing.map(g => decorations.filter(j => j.skills[g.name] && sizes.some(s => s >= j.slots[0].size)))
        .sort((a, b) => a.length - b.length)[0]
      for (const j of choices) {
        const slot = sizes.findLastIndex(s => s >= j.slots[0].size)
        if (slot < 0) continue
        const next = values.map((v, i) => v + (j.skills[goals[i][0]] ?? 0))
        if (visit(next, sizes.filter((_, i) => i !== slot))) return true
      }
      return false
    }
    const result = visit(levels, slots)
    cache.set(key, result)
    return result
  }
  return new Set(candidates.filter(possible))
}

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

class Heap<T> {
  private items: T[] = []
  private before: (a: T, b: T) => boolean
  constructor(before: (a: T, b: T) => boolean) { this.before = before }
  get size() { return this.items.length }
  push(value: T) {
    const items = this.items
    let i = items.length
    items.push(value)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (!this.before(value, items[parent])) break
      items[i] = items[parent]
      i = parent
    }
    items[i] = value
  }
  pop() {
    const items = this.items
    const first = items[0], last = items.pop()!
    if (items.length) {
      let i = 0
      while (i * 2 + 1 < items.length) {
        let child = i * 2 + 1
        if (child + 1 < items.length && this.before(items[child + 1], items[child])) child++
        if (!this.before(items[child], last)) break
        items[i] = items[child]
        i = child
      }
      items[i] = last
    }
    return first
  }
}
type Gear = { gear: Item[]; total: Skills; slots: Slot[] }

function distinctGear(options: Gear[]) {
  const distinct = new Map<string, Gear>()
  for (const option of options) {
    const key = JSON.stringify([
      Object.entries(option.total).sort(([a], [b]) => a.localeCompare(b)),
      option.slots.map(s => s.kind + s.size).sort()
    ])
    if (!distinct.has(key)) distinct.set(key, option)
  }
  return [...distinct.values()]
}

// 防具の必須スキルを単独の珠で1Lvずつ補える場合は、必要な珠が一意に決まる。
function armorRequirements(query: Query) {
  const requirements = []
  for (const [name, level] of Object.entries(query.required)) {
    if (weaponSkills.has(name) || setRules[name]) continue
    const candidates = jewels.filter(jewel => jewel.slots[0].kind === '防具' && jewel.skills[name] &&
      (!query.stock || query.stock[jewel.name] > 0))
    const jewel = candidates[0]
    if (candidates.length > 1 || (jewel && (Object.keys(jewel.skills).length !== 1 || jewel.skills[name] !== 1))) return
    requirements.push({ name, level, jewel, size: jewel?.slots[0].size ?? 4 })
  }
  return requirements.sort((a, b) => b.size - a.size)
}

type Requirement = NonNullable<ReturnType<typeof armorRequirements>>[number]

function armorSupply(item: Item | undefined, requirements: Requirement[], minSize = 1) {
  const slots = item?.slots.filter(slot => slot.kind === '防具' && slot.size >= minSize).length ?? 0
  return requirements.reduce((sum, { name, level }) => sum + Math.min(level, item?.skills[name] ?? 0), slots)
}

// 必要な枠数と、残りの防具・護石が提供できる枠数をLv別に比較する。
// 各技能で別の防具を仮定するため、成立する構成を除外しない。
function armorFeasibility(choices: Item[][], requirements: Requirement[], charms: (Charm | undefined)[]) {
  // 1部位のスキルと枠を同時に数え、別々の装備の最大値を足した場合より上界を絞る。
  // Lv別に必要な技能と使用可能な枠を合算し、残りの部位で届かない候補を除く。
  const bounds = [1, 2, 3, 4].map(size => {
    const relevant = requirements.filter(req => req.size >= size)
    const needed = relevant.reduce((sum, { level }) => sum + level, 0)
    const supply = (item: Item | undefined) => armorSupply(item, relevant, size)
    const values = new Map(choices.flat().map(item => [item, supply(item)]))
    const remaining = Array(choices.length + 1).fill(0) as number[]
    remaining[choices.length] = Math.max(0, ...charms.map(supply))
    for (let i = choices.length - 1; i >= 0; i--) {
      remaining[i] = remaining[i + 1] + Math.max(0, ...choices[i].map(item => values.get(item)!))
    }
    choices.forEach((items, index) => {
      const other = remaining[0] - (remaining[index] - remaining[index + 1])
      choices[index] = items.filter(item => other + values.get(item)! >= needed)
    })
    return { needed, values, remaining }
  })
  const remaining = choices.map((_, index) => choices.slice(index))
  remaining.push([])
  const ceilings = remaining.map(parts => ({
    levels: requirements.map(({ name }) => parts.reduce((sum, items) =>
      sum + Math.max(0, ...items.map(item => item.skills[name] ?? 0)), 0)),
    slots: [1, 2, 3].map(size => parts.reduce((sum, items) =>
      sum + Math.max(0, ...items.map(item => item.slots.filter(slot => slot.size >= size).length)), 0))
  }))
  const contributions = charms.map(charm => ({
    levels: requirements.map(({ name }) => charm?.skills[name] ?? 0),
    slots: [1, 2, 3].map(size => charm?.slots.filter(slot => slot.kind === '防具' && slot.size >= size).length ?? 0)
  }))
  const levels = new Int16Array(requirements.length)
  return (gear: Item[]) => {
    const ceiling = ceilings[gear.length]
    for (const { needed, values, remaining } of bounds) {
      let possible = remaining[gear.length]
      for (const item of gear) possible += values.get(item)!
      if (possible < needed) return false
    }
    levels.set(ceiling.levels)
    let one = ceiling.slots[0], two = ceiling.slots[1], three = ceiling.slots[2]
    for (const item of gear) {
      for (let i = 0; i < requirements.length; i++) levels[i] += item.skills[requirements[i].name] ?? 0
      for (const slot of item.slots) {
        one++
        if (slot.size >= 2) two++
        if (slot.size >= 3) three++
      }
    }
    for (const charm of contributions) {
      let needed = 0
      let possible = true
      for (let i = 0; i < requirements.length; i++) {
        const { size, level } = requirements[i]
        const missing = level - levels[i] - charm.levels[i]
        if (missing <= 0) continue
        needed += missing
        if (size === 4 || needed > (size === 3 ? three : size === 2 ? two : one) + charm.slots[size - 1]) {
          possible = false
          break
        }
      }
      if (possible) return true
    }
    return false
  }
}

function gearOptions(parts: Item[][], limit = 12000, requiredSets: Skills = {}, initialSets: string[] = [], hardGoals: Skills = {},
  requirements?: Requirement[], charms: (Charm | undefined)[] = [], extra: Skills = {}) {
  const options: Gear[] = []
  let truncated = false
  // 珠で補えない技能を多く持つ部位から調べ、残りの部位で届かない候補を早く除く。
  const order = parts.map((items, index) => ({
    index, items,
    priority: Object.keys(hardGoals).reduce((sum, name) =>
      sum + Math.max(0, ...items.map(item => item.skills[name] ?? 0)), 0)
  })).sort((a, b) => b.priority - a.priority)
  const choices = order.map(part => part.items)
  const feasible = requirements && armorFeasibility(choices, requirements, charms)
  if (requirements) {
    // 制約が多い場合、スキルを補える枠が多く、発動条件にも寄与する防具から調べる。
    for (const items of choices) {
      const scores = new Map(items.map(item => {
        const supply = armorSupply(item, requirements)
        const slotValue = item.slots.reduce((sum, slot) => sum + slot.size, 0)
        const sets = (item.sets ?? []).filter(name => requiredSets[name] || extra[name]).length
        const bonus = Object.keys(item.skills).filter(name => extra[name]).length
        return [item, supply + slotValue * 0.25 + sets + bonus * 0.25]
      }))
      items.sort((a, b) => scores.get(b)! - scores.get(a)!)
    }
  }
  let checked = 0
  const sets = Object.entries(requiredSets).map(([name, level]) => {
    const remaining = Array(choices.length + 1).fill(0) as number[]
    for (let i = choices.length - 1; i >= 0; i--) {
      remaining[i] = remaining[i + 1] + Number(choices[i].some(piece => piece.sets?.includes(name)))
    }
    return { name, needed: setRules[name].pieces[level - 1] - Number(initialSets.includes(name)), remaining }
  })
  const bounds = Object.entries(hardGoals).map(([name, level]) => {
    const remaining = Array(choices.length + 1).fill(0) as number[]
    for (let i = choices.length - 1; i >= 0; i--) {
      remaining[i] = remaining[i + 1] + Math.max(0, ...choices[i].map(item => item.skills[name] ?? 0))
    }
    return { name, level, remaining }
  })
  function visit(gear: Item[]) {
    if (feasible && ++checked > 5000000) {
      truncated = true
      return
    }
    for (const { name, level, remaining } of bounds) {
      const have = gear.reduce((sum, item) => sum + (item.skills[name] ?? 0), 0)
      if (have + remaining[gear.length] < level) return
    }
    for (const { name, needed, remaining } of sets) {
      if (gear.filter(item => item.sets?.includes(name)).length + remaining[gear.length] < needed) return
    }
    if (feasible && !feasible(gear)) return
    if (options.length >= limit) {
      truncated = true
      return
    }
    if (gear.length === choices.length) {
      const carrier: Item = { name: '', skills: {}, slots: [], sets: initialSets }
      const ordered = gear.slice()
      order.forEach(({ index }, i) => { ordered[index] = gear[i] })
      options.push({ gear: ordered, total: equipmentSkills(initialSets.length ? [carrier, ...ordered] : ordered), slots: ordered.flatMap(item => item.slots) })
      return
    }
    const items = choices[gear.length]
    // 各部位の候補を巡回して、上限時にも特定の頭防具に偏りにくくする。
    const offset = !requirements && items.length ? gear.reduce((sum, item) => sum + item.name.length, 0) % items.length : 0
    for (let i = 0; i < items.length; i++) {
      const item = items[(i + offset) % items.length]
      visit([...gear, item])
      if (truncated) break
    }
  }
  visit([])
  return { options, truncated }
}

export function search(query: Query, progress: (count: number) => void = () => {}, limit = 1000000, resultLimit = Infinity) {
  const catalog = equipment(query.type)
  const weapon = query.gogma && gogmaWeapon(query.type, query.gogma)
  const choices = catalog.map((items, index) => (index === 0 && weapon ? [weapon] : items).filter(item =>
    (!query.fixed[index] || item.name === query.fixed[index]) && !query.excluded.includes(item.name)
  ).map(item => index && query.limitBreak !== false ? upgradedArmor(item) : item))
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
  const weapons = distinctGear(gearOptions([choices[0]]).options)
  const requiredSets = Object.fromEntries(Object.entries(query.required).filter(([name]) => setRules[name]))
  const armorLimit = Math.min(12000, Math.max(1, limit))
  const inventory = new Map(charmByLabel)
  for (const charm of query.customCharms ?? []) inventory.set(charmLabel(charm), charm)
  const owned = [...new Set(query.owned)].flatMap(label => {
    const charm = inventory.get(label)
    return charm ? [charm] : []
  })
  // 指定スキルと枠が等しい未所持護石は代表を1件だけ検索する。所持護石は個別に扱う。
  const appraised = new Map<string, Charm>()
  if (!query.onlyOwned && !query.fixedCharm) {
    const registered = new Set(owned)
    for (const charm of charms) {
      if (registered.has(charm)) continue
      const skills = Object.entries(charm.skills).filter(([name]) => goals[name])
      const key = JSON.stringify([skills, charm.slots])
      if (!appraised.has(key)) appraised.set(key, charm)
    }
  }
  const unowned = [...appraised.values()]
  const candidates = query.fixedCharm ? owned.filter(c => charmLabel(c) === query.fixedCharm)
    : query.onlyOwned ? owned : [...owned, ...unowned, ...craftedCharms, undefined]
  const feasibleCharms = possibleWeaponCharms(choices[0], candidates, query.required, query.stock)
  const availableCharms = [...feasibleCharms].filter(c => c !== undefined)
  const armorJewelSkills = new Set(jewels.filter(j => j.slots[0].kind === '防具' && (!query.stock || query.stock[j.name] > 0))
    .flatMap(j => Object.keys(j.skills)))
  // 装飾品で補えない必須技能だけを枝刈りに使う。護石の最大寄与は楽観的に見積もる。
  const hardGoals: Skills = {}
  for (const [name, level] of Object.entries(query.required)) {
    if (weaponSkills.has(name) || setRules[name] || armorJewelSkills.has(name)) continue
    const charmMax = Math.max(0, ...availableCharms.map(c => c.skills[name] ?? 0))
    if (level > charmMax) hardGoals[name] = level - charmMax
  }
  const requirements = armorRequirements(query)
  const armorSearch = gearOptions(armorChoices, armorLimit, requiredSets, weapon?.sets ?? [], hardGoals,
    requirements && requirements.length >= 4 ? requirements : undefined, [...feasibleCharms], query.extra)
  const armor = distinctGear(armorSearch.options)
  const matches = new Map<string, Result>()
  let visits = 0
  let incomplete = false
  let reverse = false
  let limited = false
  const rank = (a: Result, b: Result) => Number(Boolean(b.charm)) - Number(Boolean(a.charm)) || compare(a, b)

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
    const direct = kind === '防具' && !extra.length && requirements

    function fillRequired(total: Skills, slots: number[]) {
      const used: Skills = {}
      let cost = 0
      for (const { name, level, jewel } of requirements!) {
        const count = level - (total[name] ?? 0)
        if (count <= 0) continue
        if (!jewel || count > (query.stock?.[jewel.name] ?? Infinity)) return []
        for (let i = 0; i < count; i++) {
          const index = slots.findLastIndex(size => size >= jewel.slots[0].size)
          if (index < 0) return []
          cost += slots[index]
          slots.splice(index, 1)
        }
        used[jewel.name] = count
      }
      return [{ used, cost }]
    }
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

    return (charm?: Charm, bestOnly = false) => {
      const fixed = Object.entries(charm?.skills ?? {}).filter(([name]) => belongs(name))
      const slots = (charm?.slots ?? []).filter(slot => slot.kind === kind).map(slot => slot.size)
      const key = JSON.stringify([fixed, slots, bestOnly])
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
        const recipes = direct ? fillRequired(base, available) : decorate({ ...base }, available)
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
          const id = bestOnly ? '' : JSON.stringify(skills)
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
  function combine(weapon: Half, body: Half, charm?: Charm): Result {
    return {
      gear: [...weapon.gear, ...body.gear], charm,
      skills: { ...weapon.skills, ...body.skills }, used: { ...weapon.used, ...body.used },
      bonus: weapon.bonus + body.bonus, excess: weapon.excess + body.excess, cost: weapon.cost + body.cost
    }
  }

  // 武器と防具の評価は加算できるため、各側の最良構成を1件ずつ結合する。
  function bestForCharm(charm: Charm) {
    if (incomplete || !feasibleCharms.has(charm)) return
    const weapon = solveWeapons(charm, true)[0]
    if (!weapon) return
    const body = solveArmor(charm, true)[0]
    if (!body) return
    if (++visits > limit) {
      incomplete = true
      return
    }
    return combine(weapon, body, charm)
  }

  function run(options: (Charm | undefined)[]) {
    let best: Result | undefined
    for (const charm of options) {
      if (incomplete) break
      // 逆算候補も武器条件の上界を確認する。
      if (!feasibleCharms.has(charm)) continue
      const first = solveWeapons(charm)
      if (!first.length) continue
      const second = solveArmor(charm)
      const key = charm ? charmLabel(charm) : ''
      function add(weapon: Half, body: Half) {
          if (++visits > limit) {
            incomplete = true
            return undefined
          }
          const result = combine(weapon, body, charm)
          // 表示件数の上限や所持護石優先の並び順に左右されず、追加達成数の最高値を記録する。
          if (!best || compare(result, best) < 0) best = result
          const id = key + JSON.stringify(result.skills)
          const previous = matches.get(id)
          if (!previous || compare(result, previous) < 0) matches.set(id, result)
          return id
      }
      if (!Number.isFinite(resultLimit)) {
        for (const weapon of first) for (const body of second) {
          if (!add(weapon, body)) return best
        }
        continue
      }
      // 両側を評価順に並べ、良い組合せから必要な数だけ取り出す。
      const left = [...first].sort(compare), right = [...second].sort(compare)
      type Pair = Score & { i: number; j: number }
      const heap = new Heap<Pair>((a, b) => compare(a, b) < 0 || (compare(a, b) === 0 && (a.i < b.i || (a.i === b.i && a.j < b.j))))
      const seen = new Set<number>()
      const push = (i: number, j: number) => {
        if (i >= left.length || j >= right.length || seen.has(i * right.length + j)) return
        seen.add(i * right.length + j)
        heap.push({ i, j, bonus: left[i].bonus + right[j].bonus, excess: left[i].excess + right[j].excess, cost: left[i].cost + right[j].cost })
      }
      const distinct = new Set<string>()
      const take = Math.max(1, Math.floor(resultLimit))
      push(0, 0)
      while (heap.size && distinct.size < take && !incomplete) {
        const { i, j } = heap.pop()
        const id = add(left[i], right[j])
        if (id !== undefined) distinct.add(id)
        push(i + 1, j)
        push(i, j + 1)
      }
      if (heap.size) limited = true
      if (matches.size > resultLimit) {
        const top = [...matches.entries()].sort((a, b) => rank(a[1], b[1])).slice(0, resultLimit)
        matches.clear()
        for (const [id, result] of top) matches.set(id, result)
        limited = true
      }
    }
    return best
  }

  const suggestions: CharmSuggestion[] = []
  let baseline: Result | undefined
  if (query.fixedCharm) {
    run(owned.filter(c => charmLabel(c) === query.fixedCharm))
  } else {
    const bestOwned = run(query.onlyOwned ? owned : [...owned, undefined])
    baseline = bestOwned
    if (!matches.size && !query.onlyOwned && !incomplete) {
      const craftable = craftedCharms.filter(c => !owned.includes(c) && Object.keys(c.skills).some(name => goals[name]))
      run(craftable)
    }
    if (!matches.size && !incomplete && !query.onlyOwned) {
      reverse = true
      for (const charm of unowned) {
        const result = bestForCharm(charm)
        if (result) matches.set(charmLabel(charm), result)
      }
    }
    if (bestOwned && !query.onlyOwned && !incomplete && bestOwned.bonus < Object.keys(query.extra).length) {
      const targets = Object.entries(query.extra)
      for (const charm of [...unowned, ...craftedCharms]) {
        if (owned.includes(charm) || (!charm.slots.length && !Object.keys(charm.skills).some(name => goals[name]))) continue
        const result = bestForCharm(charm)
        if (!result || result.bonus <= bestOwned.bonus) continue
        const gained = targets.filter(([name, level]) =>
          (bestOwned.skills[name] ?? 0) < level && (result.skills[name] ?? 0) >= level
        ).map(([name]) => name)
        suggestions.push({ result, gained })
      }
      suggestions.sort((a, b) => compare(a.result, b.result))
    }
  }
  const results = [...matches.values()].sort(rank)
  return { results, suggestions, baseline, incomplete: incomplete || armorSearch.truncated, reverse, visits, limited }
}
