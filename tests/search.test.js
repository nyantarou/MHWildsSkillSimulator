import test from 'node:test'
import assert from 'node:assert/strict'
import { charms, charmLabel } from '../src/catalog.ts'
import { search } from '../src/search.ts'

const base = {
  type: '大剣', required: {}, extra: {}, fixed: [], excluded: [],
  owned: [], fixedCharm: '', onlyOwned: false
}
test('ホープ一式の合算と上限、武器の固定・除外', () => {
  const fixed = ['ホープブレイドⅤ', 'ホープマスクα', 'ホープメイル', 'ホープアーム', 'ホープコイルα', 'ホープグリーヴ']
  const query = { ...base, fixed, required: { 精霊の加護: 3 } }
  const result = search(query).results[0]
  assert.deepEqual(result.skills, { 精霊の加護: 3, 気絶耐性: 1, 砥石使用高速化: 2, 見切り: 1 })
  assert.equal(result.excess, 3)
  assert.equal(search({ ...query, excluded: [fixed[1]] }).results.length, 0)
  assert.equal(search({ ...query, type: 'チャージアックス' }).results.length, 0)
})

test('武器枠のサイズ・種別と装飾品の所持数', () => {
  const query = { ...base, fixed: ['ホープブレイドⅣ'], required: { 攻撃: 2 }, stock: { '攻撃珠【１】': 1, '攻撃珠Ⅲ【３】': 1 } }
  assert.equal(search(query).reverse, true)
  query.stock['攻撃珠【１】'] = 2
  const result = search(query).results[0]
  assert.deepEqual(result.used, { '攻撃珠【１】': 2 })
  assert.equal(result.charm, undefined)
})

test('逆算は抽選行ごとに別候補を保持し、未登録の護石を固定できない', () => {
  const query = { ...base, required: { ランナー: 3, 攻撃: 5 }, stock: { '攻撃珠Ⅱ【２】': 1 } }
  const { results, reverse, incomplete } = search(query)
  assert.equal(reverse, true)
  assert.equal(incomplete, false)
  assert.equal(results.length, 6)
  const slots = results.map(r => r.charm.slots.map(s => s.kind + s.size).join(',')).sort()
  assert.deepEqual(slots, ['防具1', '防具1,防具1', '防具2', '武器1', '武器1,防具1', '武器1,防具1,防具1'].sort())
  for (const r of results) {
    assert.deepEqual(r.charm.skills, { ランナー: 3, 攻撃: 3 })
    assert.equal(r.skills.攻撃, 5)
  }
  const fixedCharm = charmLabel(results[0].charm)
  assert.equal(search({ ...query, fixedCharm }).results.length, 0)
  assert.equal(search({ ...query, onlyOwned: true }).results.length, 0)
  const owned = search({ ...query, owned: [fixedCharm], fixedCharm })
  assert.equal(owned.reverse, false)
  assert.ok(owned.results.length)
})

test('所持護石と追加スキルの優先順位、探索上限', () => {
  const query = { ...base, owned: [charmLabel(charms[0])], extra: { 睡眠耐性: 1, 毒耐性: 1 } }
  const first = search(query).results[0]
  assert.equal(first.bonus, 2)
  assert.equal(first.charm, charms[0])
  assert.equal(search(query, undefined, 1).incomplete, true)
})
