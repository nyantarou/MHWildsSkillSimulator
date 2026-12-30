import { writeFileSync } from 'node:fs'
import { equipment, types } from '../src/catalog.ts'

async function load(kind) {
  const response = await fetch('https://wilds.mhdb.io/ja/' + kind)
  if (!response.ok) throw new Error(kind + ' ' + response.status)
  return response.json()
}

function collect(items, source, values) {
  const lines = items.map(({ name }) => {
    const matches = source.filter(row => row.name === name)
    if (matches.length !== 1) throw new Error('名前が一意ではありません ' + name)
    const stats = values(matches[0])
    if (!stats.every(Number.isInteger)) throw new Error('数値が不正です ' + name)
    return [name, stats]
  }).sort(([a], [b]) => a.localeCompare(b, 'ja'))
  return '{\n' + lines.map(([name, stats]) => '  ' + JSON.stringify(name) + ': ' + JSON.stringify(stats)).join(',\n') + '\n}\n'
}

const [armor, weapons] = await Promise.all([load('armor'), load('weapons')])
const resistance = collect(equipment('大剣').slice(1).flat(), armor,
  row => ['fire', 'water', 'thunder', 'ice', 'dragon'].map(name => row.resistances[name]))
const power = collect(types.flatMap(type => equipment(type)[0]), weapons, row => [row.damage.raw, row.affinity])
writeFileSync('src/armorResistance.json', resistance)
writeFileSync('src/weaponPower.json', power)
