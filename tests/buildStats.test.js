import test from 'node:test'
import assert from 'node:assert/strict'
import { equipment, types } from '../src/catalog.ts'
import { buildStats, physicalPower, resistance } from '../src/buildStats.ts'

test('固定武器と防具の性能データが全件存在する', () => {
  const armor = equipment('大剣').slice(1)
  for (const part of armor) for (const item of part) {
    assert.ok(resistance({ gear: [null, item], skills: {} })?.every(Number.isInteger))
  }
  for (const type of types) for (const weapon of equipment(type)[0]) {
    const stats = buildStats({ gear: [weapon], skills: {} }, { type })
    assert.ok(stats.power.raw > 0 && Number.isFinite(stats.attack.normal.value))
  }
})

test('耐性の加算と防御の閾値、会心率の上下限を反映する', () => {
  const gear = [null, { name: 'ラギアヘルムβ' }]
  assert.deepEqual(resistance({ gear, skills: { 火耐性: 3, 防御: 4 } }), [20, 5, 7, 2, 1])
  assert.deepEqual(resistance({ gear, skills: { 雷耐性: 2, 防御: 6 } }), [2, 7, 21, 4, 3])
  const negative = physicalPower({ raw: 200, affinity: -20 }, { 超会心: 5 })
  assert.equal(negative.normal.value, 190)
  const capped = physicalPower({ raw: 200, affinity: 50 }, { 見切り: 5, 渾身: 3, 弱点特効: 5, 超会心: 5 })
  assert.equal(capped.weak.affinity, 100)
  assert.equal(capped.weak.value, 280)
})
