import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSkillSelection } from '../src/skillPreferences.ts'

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
