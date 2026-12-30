import test from 'node:test'
import assert from 'node:assert/strict'
import initSqlJs from 'sql.js'
import { empty, encode, decode, toJSON, fromJSON } from '../src/db.ts'
import { charms, charmLabel, equipment } from '../src/catalog.ts'
import { search } from '../src/search.ts'
import { addJewel, slotChoices } from '../src/slotChoices.ts'

const sql = await initSqlJs()

test('空き枠に選んだ珠を付けて追加目標・複合効果・所持数を反映し、保存できる', () => {
  const query = {
    type: '大剣', required: { 見切り: 1 }, extra: { 匠: 1 }, excluded: [], owned: [], fixedCharm: '', onlyOwned: false,
    fixed: ['ホープブレイドⅤ', ...equipment('大剣').slice(1).map(items => items[0].name)],
    stock: { '速変・匠珠【３】': 1, '攻撃珠Ⅲ【３】': 1, '攻撃珠Ⅱ【２】': 1, '早食珠【１】': 1 }
  }
  const result = search({ ...query, extra: {} }).results[0]
  const options = slotChoices(result, query)
  const jewel = options.choices.find(item => item.name === '速変・匠珠【３】')
  const updated = addJewel(result, query, jewel)
  assert.equal(updated.bonus, 1)
  assert.equal(updated.skills.匠, 1)
  assert.equal(updated.skills.高速変形, 3)
  assert.equal(result.skills.匠, undefined)
  assert.equal(slotChoices(updated, query).choices.length, 1)
  assert.equal(slotChoices(updated, query).choices[0].name, '攻撃珠Ⅱ【２】')
  assert.equal(addJewel(updated, query, jewel), updated)
  const saved = { ...empty(), builds: { test: JSON.stringify({ query, result: updated }) } }
  assert.deepEqual(decode(sql, encode(sql, saved)), saved)
  assert.deepEqual(fromJSON(toJSON(saved)), saved)
})
const records = empty()
records.charms[charmLabel(charms[0])] = JSON.stringify({ nickname: '護石' })
records.decorations['攻撃珠【１】'] = '2'

test('SQLiteとJSONの往復', () => {
  assert.deepEqual(decode(sql, encode(sql, records)), records)
  assert.deepEqual(fromJSON(toJSON(records)), records)
})
test('旧版を移行し、未知の版・破損・不正データを拒否する', () => {
  const db = new sql.Database(encode(sql, records))
  db.run('PRAGMA user_version=0')
  assert.deepEqual(decode(sql, db.export()), records)
  db.run('PRAGMA user_version=99')
  assert.throws(() => decode(sql, db.export()))
  db.close()
  assert.throws(() => decode(sql, new Uint8Array([1, 2, 3])))
  assert.throws(() => fromJSON(toJSON({ ...records, charms: { unknown: '{}' } })))
  assert.throws(() => fromJSON(toJSON({ ...records, decorations: { '攻撃珠【１】': '-1' } })))
})

test('保存構成の復元時に使用枠・所持数・発動スキルを再検証する', () => {
  const query = {
    type: '大剣', required: { 攻撃: 3 }, extra: {}, excluded: [], owned: [], fixedCharm: '', onlyOwned: false,
    fixed: ['ホープブレイドⅤ', ...equipment('大剣').slice(1).map(items => items[0].name)],
    stock: { '攻撃珠Ⅲ【３】': 1 }
  }
  const result = search(query).results[0]
  const backup = () => toJSON({ ...empty(), builds: { test: JSON.stringify({ query, result }) } })
  assert.doesNotThrow(() => fromJSON(backup()))
  result.used['攻撃珠Ⅲ【３】'] = 2
  assert.throws(() => fromJSON(backup()))
  result.used['攻撃珠Ⅲ【３】'] = 1
  result.skills.攻撃 = 5
  assert.throws(() => fromJSON(backup()))
})
