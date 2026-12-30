import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultGogma, parseGogmaSelection, parseSkillSelection, parseWeaponType } from '../src/skillPreferences.ts'

test('武器種を復元し、未保存や未知の値は大剣に戻す', () => {
  assert.equal(parseWeaponType('スラッシュアックス'), 'スラッシュアックス')
  assert.equal(parseWeaponType(null), '大剣')
  assert.equal(parseWeaponType('未知の武器'), '大剣')
})

test('巨戟アーティアの付与スキルだけを復元し、無効な組み合わせは初期値に戻す', () => {
  const pair = { series: '闢獣の力', group: 'ヌシの魂' }
  assert.deepEqual(parseGogmaSelection(JSON.stringify({ ...pair, power: { raw: 248, affinity: 0 } })), pair)
  for (const value of [null, '{', '{}', '{"series":"ヌシの魂","group":"闢獣の力"}']) {
    assert.deepEqual(parseGogmaSelection(value), defaultGogma)
  }
})

test('必須・追加スキルと空の選択を復元する', () => {
  const selected = { required: { 攻撃: 5 }, extra: { 気絶耐性: 3 } }
  assert.deepEqual(parseSkillSelection(JSON.stringify(selected)), selected)
  assert.deepEqual(parseSkillSelection('{"required":{},"extra":{}}'), { required: {}, extra: {} })
})
test('壊れた設定や未知のスキルを拒否する', () => {
  for (const text of [null, '{', '{}', '{"required":{"未知":1},"extra":{}}',
    '{"required":{"攻撃":999},"extra":{}}', '{"required":[],"extra":{}}']) {
    assert.equal(parseSkillSelection(text), undefined)
  }
})
