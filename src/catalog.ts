export type Skills = Record<string, number>
export type Slot = { kind: '武器' | '防具'; size: number }
export type Item = { name: string; skills: Skills; slots: Slot[] }
export type Charm = Item & { rule: string }
export const parts = ['武器', '頭', '胴', '腕', '腰', '脚']
export const limits: Skills = {
  攻撃: 5, 見切り: 5, 砥石使用高速化: 2, 気絶耐性: 3,
  精霊の加護: 3, ランナー: 3, 毒耐性: 3, 睡眠耐性: 3
}
export const types = ['大剣', 'チャージアックス']
const stages = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ']
const weaponSkills: Skills[] = [
  {}, { 砥石使用高速化: 1 }, { 砥石使用高速化: 1, 見切り: 1 },
  { 砥石使用高速化: 2, 見切り: 1 }, { 砥石使用高速化: 2, 見切り: 1 }
]
const weaponSlots = [[], [], [], [2, 1], [3, 2]]

function item(name: string, skills: Skills, sizes: number[] = [], kind: Slot['kind'] = '防具'): Item {
  return { name, skills, slots: sizes.map(size => ({ size, kind })) }
}

export function equipment(type: string): Item[][] {
  const prefix = type === '大剣' ? 'ホープブレイド' : 'ホープアームズ'
  const weapons = types.includes(type) ? stages.map((stage, index) =>
    item(prefix + stage, weaponSkills[index], weaponSlots[index], '武器')
  ) : []
  return [
    weapons,
    [item('ホープマスク', { 気絶耐性: 1 }), item('ホープマスクα', { 精霊の加護: 2 }, [1])],
    [item('ホープメイル', { 精霊の加護: 1 }), item('ホープメイルα', { 毒耐性: 1 }, [1, 1])],
    [item('ホープアーム', { 精霊の加護: 1 }), item('ホープアームα', { 睡眠耐性: 1 }, [1, 1])],
    [item('ホープコイル', { 気絶耐性: 1 }), item('ホープコイルα', { 精霊の加護: 1, 気絶耐性: 1 }, [1])],
    [item('ホープグリーヴ', { 精霊の加護: 1 }), item('ホープグリーヴα', { 気絶耐性: 2 }, [1])]
  ]
}

export const jewels = [
  item('攻撃珠【１】', { 攻撃: 1 }, [1], '武器'),
  item('攻撃珠Ⅱ【２】', { 攻撃: 2 }, [2], '武器'),
  item('攻撃珠Ⅲ【３】', { 攻撃: 3 }, [3], '武器'),
  item('研磨珠【１】', { 砥石使用高速化: 1 }, [1], '武器'),
  item('研磨珠Ⅱ【２】', { 砥石使用高速化: 2 }, [2], '武器'),
  item('耐絶珠【１】', { 気絶耐性: 1 }, [1]),
  item('強走珠【１】', { ランナー: 1 }, [1])
]

// WildsSim 3,7,0 と Gamerch C,G の一致行のみ。各行はレア度と枠を一体で保持する。
const rows = [
  { rarity: 7, weapon: [], armor: [1] },
  { rarity: 7, weapon: [], armor: [1, 1] },
  { rarity: 7, weapon: [], armor: [2] },
  { rarity: 8, weapon: [1], armor: [] },
  { rarity: 8, weapon: [1], armor: [1] },
  { rarity: 8, weapon: [1], armor: [1, 1] }
]
export const charms: Charm[] = []
for (const row of rows) {
  for (const first of ['攻撃', '見切り']) {
    for (const second of ['気絶耐性', '精霊の加護', 'ランナー']) {
      const name = `レア${row.rarity}・${first} Lv3・${second} Lv3`
      const slots = [...item('', {}, row.weapon, '武器').slots, ...item('', {}, row.armor).slots]
      charms.push({ name, slots, skills: { [first]: 3, [second]: 3 }, rule: `R${row.rarity} C+G` })
    }
  }
}

export const slotLabel = (slots: Slot[]) => slots.map(s => s.kind + s.size).join(' / ') || 'なし'
export const charmLabel = (charm: Charm) => charm.name + '（' + slotLabel(charm.slots) + '）'
export const ownedCharms = (records: Record<string, string>) => charms.filter(c => Object.hasOwn(records, charmLabel(c)))
