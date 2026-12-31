import test from 'node:test'
import assert from 'node:assert/strict'
import { charmLabel, equipment, gogmaWeapon, validGogma } from '../src/catalog.ts'
import { equipmentSkills, placements, search } from '../src/search.ts'
import { empty, fromJSON, toJSON } from '../src/db.ts'
import { parseCharmFields, wikiSlotMapping } from '../src/charmImport.ts'

test('黒蝕竜の力・ヌシの魂のスラアクで、達人芸と無我の境地を持つ護石の枠を区別する', () => {
  const { charm } = parseCharmFields('達人芸,1,無我の境地,3,,0,0,0,0,1,0,0'.split(','), wikiSlotMapping)
  const query = {
    type: 'スラッシュアックス', gogma: { series: '黒蝕竜の力', group: 'ヌシの魂' },
    required: {
      渾身: 3, 連撃: 1, 逆襲: 3, 気絶耐性: 3, 耳栓: 2, 無我の境地: 3, 回避距離ＵＰ: 1,
      超会心: 5, 達人芸: 1, 高速変形: 3, 黒蝕竜の力: 1, ヌシの魂: 1, 属性やられ耐性: 3,
      緩衝: 1, 弱点特効: 5, 鎖刃刺撃: 2
    },
    extra: {}, fixed: [], excluded: [], customCharms: [charm], owned: [charmLabel(charm)],
    fixedCharm: '', onlyOwned: false
  }
  const found = search(query, undefined, 1000000, 200)
  assert.equal(found.incomplete, false)
  assert.equal(found.reverse, true)
  const label = 'レア7・達人芸 Lv1・無我の境地 Lv3（防具1 / 防具1）'
  assert.ok(found.results.some(result => charmLabel(result.charm) === label))
  const fixed = ['', 'ラギアヘルムβ', 'シュバルカメイルγ', 'クイーンアームα', 'ラギアコイルβ', 'シュバルカグリーヴγ']
  const stock = {
    '超心珠Ⅲ【３】': 2, '速変・破龍珠【３】': 1, '痛撃珠【３】': 4, '逆襲珠【２】': 3,
    '防音珠【２】': 2, '耐絶珠【１】': 3, '緩衝珠【１】': 1
  }
  const exact = search({ ...query, fixed, stock })
  const result = exact.results.find(r => charmLabel(r.charm) === label)
  assert.ok(result)
  assert.deepEqual(result.used, stock)
  assert.ok(placements(result.gear, result.charm, result.used))
  assert.equal(search({ ...query, fixed, stock, onlyOwned: true }).results.length, 0)
  assert.deepEqual(search({ ...query, fixed, stock, owned: [label], onlyOwned: true }).results[0].used, stock)
})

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
