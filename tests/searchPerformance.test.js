import test from 'node:test'
import assert from 'node:assert/strict'
import { search, compare } from '../src/search.ts'
import { equipment, craftedCharms } from '../src/catalog.ts'

const base = { type: '大剣', required: {}, extra: {}, fixed: [], excluded: [], owned: [], fixedCharm: '', onlyOwned: false }

test('高速検索は全件検索の上位と同じ評価を返す', () => {
  const fixed = ['ホープブレイドⅤ', ...equipment('大剣').slice(1).map(items => items[0].name)]
  const query = { ...base, fixed, required: { 攻撃: 2 }, extra: { 見切り: 1 } }
  const full = search(query).results
  const fast = search(query, undefined, 1000000, 3)
  assert.ok(full.length > 3)
  assert.equal(fast.results.length, 3)
  for (let i = 0; i < 3; i++) assert.equal(compare(fast.results[i], full[i]), 0)
  assert.equal(fast.limited, true)
})

test('生産護石を所持品未登録でも検索候補にできる', () => {
  assert.ok(craftedCharms.some(c => c.name === '耐属の護石Ⅲ'))
  const fixed = ['ホープブレイドⅠ', ...equipment('大剣').slice(1).map(items => items[0].name)]
  const result = search({ ...base, fixed, required: { 属性やられ耐性: 3 } }, undefined, 1000000, 200)
  assert.ok(result.results.some(r => r.charm?.name === '耐属の護石Ⅲ'))
  assert.equal(search({ ...base, fixed, required: { 属性やられ耐性: 3 }, onlyOwned: true }).results.length, 0)
})
