import test from 'node:test'
import assert from 'node:assert/strict'
import { search, compare, placements } from '../src/search.ts'
import { equipment, craftedCharms, charms, charmLabel } from '../src/catalog.ts'

const base = { type: '大剣', required: {}, extra: {}, fixed: [], excluded: [], owned: [], fixedCharm: '', onlyOwned: false }

test('必須達成済みでも、追加達成数が伸びる未所持護石を構成付きで提案する', () => {
  const fixed = ['ホープブレイドⅤ', ...equipment('大剣').slice(1).map(items => items[0].name)]
  const owned = [charmLabel(charms.find(c => c.skills.攻撃 && c.skills.気絶耐性))]
  const query = { ...base, fixed, owned, required: { 攻撃: 2 }, extra: { 攻撃: 5, ランナー: 3 }, stock: { '攻撃珠Ⅱ【２】': 1 } }
  const found = search(query, undefined, 1000000, 200)
  assert.equal(found.reverse, false)
  assert.equal(found.baseline.bonus, 1)
  assert.equal(found.suggestions.length, 6)
  for (const { result, gained } of found.suggestions) {
    assert.ok(!owned.includes(charmLabel(result.charm)))
    assert.equal(result.bonus, 2)
    assert.deepEqual(gained, ['ランナー'])
    assert.equal(result.skills.攻撃, 5)
    assert.equal(result.skills.ランナー, 3)
    assert.ok(placements(result.gear, result.charm, result.used))
    assert.deepEqual(result.used, { '攻撃珠Ⅱ【２】': 1 })
  }
  assert.ok(found.results.every(r => !r.charm || owned.includes(charmLabel(r.charm))))
  assert.equal(search({ ...query, onlyOwned: true }).suggestions.length, 0)
  assert.equal(search({ ...query, fixedCharm: owned[0] }).suggestions.length, 0)
  assert.equal(search({ ...query, extra: { 攻撃: 5 } }).suggestions.length, 0)
  const noJewels = search({ ...query, stock: {} })
  assert.ok(noJewels.suggestions.length > 0)
  assert.ok(noJewels.suggestions.every(({ result }) => result.bonus === 1 && !Object.keys(result.used).length))
})

test('護石なしで成立しても生産護石で追加スキルを満たせる場合は提案する', () => {
  const fixed = equipment('大剣').map(items => items[0].name)
  const query = { ...base, fixed, required: { 気絶耐性: 1 }, extra: { 属性やられ耐性: 3 } }
  const found = search(query)
  assert.equal(found.baseline.charm, undefined)
  assert.ok(found.suggestions.some(s => s.result.charm.name === '耐属の護石Ⅲ'))
})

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
