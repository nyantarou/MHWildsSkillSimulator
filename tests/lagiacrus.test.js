import test from 'node:test'
import assert from 'node:assert/strict'
import { charmLabel } from '../src/catalog.ts'
import { parseCharmFields, wikiSlotMapping } from '../src/charmImport.ts'
import { placements, search } from '../src/search.ts'
import { empty, fromJSON, toJSON } from '../src/db.ts'
import { buildStats } from '../src/buildStats.ts'

test('巨戟スラッシュアックスでラギアβと限界突破した腕の19条件を満たす', () => {
  const fields = '高速変形,3,弱点特効,1,,0,1,1,0,1,0,0'.split(',')
  const { charm } = parseCharmFields(fields, wikiSlotMapping)
  const query = {
    type: 'スラッシュアックス', gogma: { series: '闢獣の力', group: 'ヌシの魂' },
    required: {
      鎖刃刺撃: 2, 属性変換: 3, 連撃: 1, 渾身: 3, 弱点特効: 5, 逆襲: 2, 気絶耐性: 3,
      耳栓: 2, 緩衝: 1, 早食い: 1, 回避距離ＵＰ: 2, 攻撃: 4, 超会心: 3, 達人芸: 1,
      高速変形: 3, 闢獣の力: 1, 海竜の渦雷: 1, ヌシの魂: 1, 属性やられ耐性: 3
    },
    extra: {}, fixed: [], excluded: [], fixedCharm: '', onlyOwned: true, limitBreak: true,
    customCharms: [charm], owned: [charmLabel(charm)]
  }
  const armor = ['ラギアヘルムβ', 'シュバルカメイルγ', 'ドシャグマアームβ', 'ラギアコイルβ', 'シュバルカグリーヴγ']
  // 海竜の渦雷を外すと防具の候補が増える。固定なしでも元の装備が残ることを確認する。
  const relaxed = { ...query, required: { ...query.required } }
  delete relaxed.required.海竜の渦雷
  const broader = search(relaxed, undefined, 1000000, 200)
  assert.equal(broader.incomplete, false)
  assert.ok(broader.results.some(r => armor.every((name, i) => r.gear[i + 1].name.replace('（限界突破）', '') === name)))
  // 追加の早食いLv2が未達でも、必須の早食いLv1を満たす構成を残す。
  const mixed = { ...relaxed, required: { ...relaxed.required }, extra: { 海竜の渦雷: 1, 早食い: 2, 鎖刃刺撃: 1 } }
  delete mixed.required.属性変換
  delete mixed.required.鎖刃刺撃
  const withExtras = search(mixed, undefined, 1000000, 200)
  assert.equal(withExtras.incomplete, false)
  const match = withExtras.results.find(r => armor.every((name, i) => r.gear[i + 1].name.replace('（限界突破）', '') === name))
  assert.ok(match)
  assert.equal(match.skills.早食い, 1)
  assert.equal(match.bonus, 2)
  for (const build of withExtras.results) {
    for (const [name, level] of Object.entries(mixed.required)) assert.ok(build.skills[name] >= level)
  }
  const results = search(query, undefined, 1000000, 200).results
  const result = results.find(r => r.gear[3].name === 'ドシャグマアームβ（限界突破）')
  assert.ok(result)
  assert.deepEqual(result.gear.slice(1).map(item => item.name.replace('（限界突破）', '')), armor)
  for (const [name, level] of Object.entries(query.required)) assert.equal(result.skills[name], level)
  assert.deepEqual(result.used, {
    '達芸珠【３】': 1, '超心珠Ⅲ【３】': 1, '攻撃珠Ⅲ【３】': 1, '攻撃珠【１】': 1,
    '痛撃珠【３】': 3, '逆襲珠【２】': 2, '緩衝珠【１】': 1, '跳躍珠【２】': 2,
    '連撃珠【３】': 1, '防音珠【２】': 2, '早食珠【１】': 1, '耐絶珠【１】': 2
  })
  assert.deepEqual(result.gear[0].sets, ['闢獣の力', 'ヌシの魂'])
  const stats = buildStats(result, query)
  assert.deepEqual(stats.resistance, [-5, 6, 5, -3, -6])
  assert.deepEqual(stats.power, { raw: 248, affinity: 0 })
  assert.equal(stats.attack.normal.value.toFixed(1), '273.6')
  assert.equal(stats.attack.weak.affinity, 60)
  assert.equal(stats.attack.weak.value.toFixed(1), '329.4')
  const active = buildStats(result, query, ['力自慢Ⅰ（相殺・鍔迫り合い成功）', '逆襲（吹き飛ばされた後）', '連撃（5ヒット以上）'])
  assert.equal(active.attack.raw, stats.attack.raw + 10 + 15 + 8)
  assert.equal(active.attack.weak.value.toFixed(1), '369.2')
  const layout = placements(result.gear, result.charm, result.used)
  assert.deepEqual(layout[0].map(slot => slot.size), [3, 3, 3])
  assert.deepEqual(layout[0].map(slot => slot.jewel).sort(), ['達芸珠【３】', '超心珠Ⅲ【３】', '攻撃珠Ⅲ【３】'].sort())
  assert.equal(layout[6].find(slot => slot.kind === '武器').jewel, '攻撃珠【１】')
  const fixed = { ...query, fixed: ['', ...armor] }
  assert.equal(search({ ...fixed, limitBreak: false }).results.length, 0)
  assert.ok(search(fixed).results.length)
  const records = { ...empty(), builds: { test: JSON.stringify({ query: fixed, result }) } }
  assert.deepEqual(fromJSON(toJSON(records)), records)
})
