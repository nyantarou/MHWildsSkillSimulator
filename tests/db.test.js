import test from 'node:test'
import assert from 'node:assert/strict'
import initSqlJs from 'sql.js'
import { empty, encode, decode, toJSON, fromJSON } from '../src/db.ts'
import { charms, charmLabel } from '../src/catalog.ts'

const sql = await initSqlJs()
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
