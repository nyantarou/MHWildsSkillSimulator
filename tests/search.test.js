import test from 'node:test'
import assert from 'node:assert/strict'
import { charms, charmLabel, equipment, types, limits, jewels } from '../src/catalog.ts'
import { equipmentSkills, search } from '../src/search.ts'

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
  const query = { ...base, fixed: ['ホープブレイドⅤ', ...equipment('大剣').slice(1).map(items => items[0].name)], required: { ランナー: 3, 攻撃: 5 }, stock: { '攻撃珠Ⅱ【２】': 1 } }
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

test('14武器種の武器と装備・護石の技能参照が有効', () => {
  assert.equal(types.length, 14)
  const weapons = types.flatMap(type => equipment(type)[0])
  assert.equal(new Set(weapons.map(w => w.name)).size, 1100)
  assert.equal(weapons.filter(w => w.name.startsWith('ホープ')).length, 70)
  assert.equal(new Set(jewels.map(j => j.name)).size, jewels.length)
  assert.deepEqual(equipment('弓')[0][4].skills, { 弾導強化: 3, 見切り: 1 })
  assert.equal(new Set(charms.map(charmLabel)).size, 8160)
  for (const item of [...weapons, ...equipment('大剣').slice(1).flat(), ...charms, ...jewels]) {
    for (const [name, level] of Object.entries(item.skills)) assert.ok(level > 0 && level <= limits[name])
  }
})

test('ドシャグマのシリーズはαとβを合算し、グループは別々に判定する', () => {
  const parts = equipment('大剣').slice(1)
  const alpha = parts.map(items => items[3])
  const beta = parts.map(items => items[4])
  assert.equal(equipmentSkills(alpha.slice(0, 1)).闢獣の力, undefined)
  assert.equal(equipmentSkills(alpha.slice(0, 2)).闢獣の力, 1)
  assert.equal(equipmentSkills(alpha.slice(0, 2)).毛皮の昂揚, undefined)
  const mixed = [alpha[0], beta[1], alpha[2], beta[3], alpha[4]]
  assert.equal(equipmentSkills(mixed).闢獣の力, 2)
  assert.equal(equipmentSkills(mixed).毛皮の昂揚, 1)
  assert.equal(equipmentSkills(mixed).毛皮の誘惑, undefined)
  assert.equal(equipmentSkills(beta).毛皮の誘惑, 1)
  const fixed = ['ホープブレイドⅠ', ...mixed.map(item => item.name)]
  assert.equal(search({ ...base, fixed, required: { 毛皮の誘惑: 1 } }).results.length, 0)
  assert.equal(search({ ...base, fixed, required: { 闢獣の力: 2, 毛皮の昂揚: 1 } }).results.length, 1)
})

test('複合珠の両技能を加算し、同じスキルの追加目標が低くても必須を満たす', () => {
  const fixed = ['ホープブレイドⅤ', ...equipment('大剣').slice(1).map(items => items[0].name)]
  const result = search({
    ...base, fixed, required: { 見切り: 2, 砥石使用高速化: 2 }, extra: { 見切り: 1 },
    stock: { '研磨・達人珠【３】': 1 }
  }).results[0]
  assert.equal(result.skills.見切り, 2)
  assert.equal(result.skills.砥石使用高速化, 2)
  assert.deepEqual(result.used, { '研磨・達人珠【３】': 1 })
})

test('追加防具のシリーズ効果を部位数で判定し、上限を通知する', () => {
  const parts = equipment('大剣').slice(1)
  const gear = parts.map(items => items.find(item => item.name === 'ゴアヘルムα') ?? items[0])
  const gore = parts.map(items => items.find(item => item.sets?.includes('黒蝕竜の力')))
  assert.ok(gore.every(Boolean))
  assert.equal(equipmentSkills(gore.slice(0, 2))['黒蝕竜の力'], 1)
  assert.equal(equipmentSkills(gore)['黒蝕竜の力'], 2)
  const fixed = ['ホープブレイドⅠ', ...gore.map(item => item.name)]
  const result = search({ ...base, fixed, required: { 黒蝕竜の力: 2 } })
  assert.equal(result.results[0].skills.黒蝕竜の力, 2)
  assert.equal(search(base, undefined, 1).incomplete, true)
})
