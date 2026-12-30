import test from 'node:test'
import assert from 'node:assert/strict'
import initSqlJs from 'sql.js'
import { parseCharmFields, previewCharms, importedCharm, wikiSlotMapping } from '../src/charmImport.ts'
import { charmLabel, equipment } from '../src/catalog.ts'
import { search } from '../src/search.ts'
import { empty, encode, decode, toJSON, fromJSON } from '../src/db.ts'

const line = '見切り,3,気絶耐性,3,,0,1,0,0,1,0,0'
const mapping = ['防具枠Lv（値）', '無視', '無視', '武器枠Lv（値）', '無視', '無視']
test('共有画像の防具・武器枠の並びを再現する', () => {
  const lines = [
    '見切り,3,気絶耐性,3,,0,1,0,0,1,0,0',
    '達人芸,1,気絶耐性,3,,0,0,0,0,1,0,0',
    '高速変形,3,弱点特効,1,,0,1,1,0,1,0,0',
    '高速変形,2,業物,1,挑戦者,1,2,0,0,0,0,0',
    '高速変形,3,精霊の加護,2,植生学,2,1,1,0,0,0,0'
  ]
  const slots = previewCharms(lines.join('\n'), wikiSlotMapping).map(r => r.charm.slots.map(s => s.kind + s.size))
  assert.deepEqual(slots, [
    ['防具1', '武器1'], ['武器1'], ['防具1', '防具1', '武器1'], ['防具2'], ['防具1', '防具1']
  ])
})
test('12列を読み取り、元データを保持して検索とバックアップに使用する', async () => {
  const { charm, warnings } = parseCharmFields(line.split(','), mapping)
  assert.deepEqual(charm.skills, { 見切り: 3, 気絶耐性: 3 })
  assert.deepEqual(charm.slots, [{ kind: '防具', size: 1 }, { kind: '武器', size: 1 }])
  assert.equal(warnings.length, 0)
  const row = { spec: charmLabel(charm), nickname: '', source: { fields: line.split(','), mapping } }
  assert.deepEqual(importedCharm(row), charm)
  assert.equal(importedCharm({ ...row, spec: '改変' }), undefined)
  const records = { ...empty(), charms: { test: JSON.stringify(row) } }
  const sql = await initSqlJs()
  assert.deepEqual(decode(sql, encode(sql, records)), records)
  assert.deepEqual(fromJSON(toJSON(records)), records)
  const query = { type: '大剣', required: { 見切り: 3 }, extra: {}, fixed: equipment('大剣').map(items => items[0].name), excluded: [], owned: [row.spec], customCharms: [charm], onlyOwned: true, fixedCharm: row.spec }
  const result = search(query).results[0]
  assert.equal(charmLabel(result.charm), row.spec)
  assert.doesNotThrow(() => fromJSON(toJSON({ ...empty(), builds: { test: JSON.stringify({ query, result }) } })))
})
test('不正行、未指定枠、Lv0、重複行を区別する', () => {
  assert.equal(previewCharms(line, Array(6).fill('未指定'))[0].charm, undefined)
  const rows = previewCharms(line + '\n' + line + '\n攻撃,2,渾身,0,,0,0,0,0,0,0,0\n不正', Array(6).fill('無視'))
  assert.equal(rows.length, 4)
  assert.equal(rows[2].warnings.length, 1)
  assert.deepEqual(rows[2].charm.skills, { 攻撃: 2 })
  assert.ok(rows[3].error)
})
