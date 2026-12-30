import test from 'node:test'
import assert from 'node:assert/strict'
import { equipment, gogmaWeapon, validGogma } from '../src/catalog.ts'
import { equipmentSkills, search } from '../src/search.ts'
import { empty, fromJSON, toJSON } from '../src/db.ts'

test('巨戟アーティアのシリーズ・グループを各1部位加算する', () => {
  const gogma = { series: '黒蝕竜の力', group: 'ヌシの魂' }
  assert.ok(validGogma(gogma))
  assert.equal(validGogma({ series: 'ヌシの魂', group: '黒蝕竜の力' }), false)
  const armor = equipment('大剣').slice(1)
  const names = [
    armor[0].find(x => x.sets?.includes(gogma.series)).name,
    armor[1].find(x => x.sets?.includes(gogma.group)).name,
    armor[2].find(x => x.sets?.includes(gogma.group)).name,
    armor[3][0].name, armor[4][0].name
  ]
  const weapon = gogmaWeapon('大剣', gogma)
  const query = { type: '大剣', gogma, required: { [gogma.series]: 1, [gogma.group]: 1 }, extra: {},
    fixed: [weapon.name, ...names], excluded: [], owned: [], fixedCharm: '', onlyOwned: false }
  const result = search(query).results[0]
  assert.ok(result)
  assert.equal(result.skills[gogma.series], 1)
  assert.equal(result.skills[gogma.group], 1)
  assert.equal(equipmentSkills(result.gear)[gogma.group], 1)
  assert.doesNotThrow(() => fromJSON(toJSON({ ...empty(), builds: { test: JSON.stringify({ query, result }) } })))
  assert.equal(search({ ...query, gogma: undefined, fixed: ['', ...names] }).results.length, 0)
})
