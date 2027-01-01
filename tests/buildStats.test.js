import test from 'node:test'
import assert from 'node:assert/strict'
import { equipment, types } from '../src/catalog.ts'
import { buildStats, physicalPower, resistance } from '../src/buildStats.ts'

test('力自慢は発動時だけ加算し、連撃の補正は武器種によって変わる', () => {
  const power = { raw: 200, affinity: 0 }
  const skills = { 闢獣の力: 2, 連撃: 1 }
  const active = ['力自慢Ⅱ（相殺・鍔迫り合い成功）', '連撃（5ヒット以上）']
  assert.equal(physicalPower(power, skills).raw, 200)
  assert.equal(physicalPower(power, skills, active, false, '大剣').raw, 235)
  assert.equal(physicalPower(power, skills, active, false, 'スラッシュアックス').raw, 233)
  assert.equal(physicalPower(power, skills, active, false, '弓').raw, 231)
})

test('狂竜症の克服と無我の境地は克服後だけ会心率に加算する', () => {
  const power = { raw: 248, affinity: 0 }
  const skills = { 黒蝕竜の力: 1, ヌシの魂: 1, 渾身: 3, 弱点特効: 5, 超会心: 5 }
  for (const [index, rate] of [15, 18, 21, 25].entries()) {
    const attack = physicalPower(power, { ...skills, 無我の境地: index })
    assert.equal(attack.normal.affinity, 0)
    assert.equal(attack.weak.affinity, 60)
    assert.equal(attack.cured.normal.affinity, rate)
    assert.equal(attack.cured.weak.affinity, rate + 60)
  }
  const build = { ...skills, 無我の境地: 3, 海竜の渦雷: 1 }
  assert.equal(physicalPower(power, build).cured.weak.value.toFixed(1), '348.9')
  assert.equal(physicalPower(power, build, ['蒼雷一閃']).cured.weak.affinity, 100)
  assert.equal(physicalPower(power, build, [], true).cured.weak.affinity, 100)
  assert.equal(physicalPower(power, {}).cured, undefined)
})

test('黒蝕一体Ⅱの攻撃力と条件付きの会心率を状態別に計算する', () => {
  const power = { raw: 200, affinity: -10 }
  const skills = { 黒蝕竜の力: 2, 挑戦者: 5, 力の解放: 2, 攻勢: 3 }
  const attack = physicalPower(power, skills, ['挑戦者（怒り）', '力の解放', '攻勢（毒・麻痺）'])
  assert.equal(attack.normal.affinity, 35)
  assert.equal(attack.raw, 230)
  assert.equal(attack.infected.raw, 240)
  assert.equal(attack.cured.raw, 245)
  assert.equal(attack.cured.normal.affinity, 50)
})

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
