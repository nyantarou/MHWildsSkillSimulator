import weaponData from './weaponData.json' with { type: 'json' }
import armorData from './armorData.json' with { type: 'json' }
import upgrades from './armorUpgrades.json' with { type: 'json' }
import armorJewels from './armorJewels.json' with { type: 'json' }
import craftedData from './craftedCharms.json' with { type: 'json' }

export type Skills = Record<string, number>
export type Slot = { kind: '武器' | '防具'; size: number }
export type Item = { name: string; skills: Skills; slots: Slot[]; sets?: string[] }
export type Charm = Item & { rule: string }
export const parts = ['武器', '頭', '胴', '腕', '腰', '脚']
export const upgradeSlots: Record<string, number[]> = upgrades
export function upgradedArmor(piece: Item): Item {
  const sizes = upgradeSlots[piece.name]
  return sizes ? { ...piece, name: piece.name + '（限界突破）', slots: sizes.map(size => ({ kind: '防具', size })) } : piece
}
export const skillGroups: Record<string, Record<string, Skills>> = {
  武器スキル: weaponData.groups,
  防具スキル: {
    ...armorData.groups
  },
  'シリーズ・グループスキル': {
    シリーズ: Object.fromEntries(Object.entries(armorData.rules).filter(([, rule]) => rule.kind === 'set').map(([name, rule]) => [name, rule.pieces.length])),
    グループ: Object.fromEntries(Object.entries(armorData.rules).filter(([, rule]) => rule.kind === 'group').map(([name, rule]) => [name, rule.pieces.length]))
  }
}
export const limits: Skills = Object.assign({}, ...Object.values(skillGroups).flatMap(groups => Object.values(groups)))
export const setRules: Record<string, { pieces: number[]; effects: string[] }> = {
  ...armorData.rules,
  闢獣の力: { pieces: [2, 4], effects: ['力自慢Ⅰ', '力自慢Ⅱ'] },
  毛皮の昂揚: { pieces: [3], effects: ['不屈'] },
  毛皮の誘惑: { pieces: [3], effects: ['陽動'] }
}
export type WeaponPower = { raw: number; affinity: number }
export type GogmaConfig = { series: string; group: string; power?: WeaponPower }
export function validPower(power: WeaponPower) {
  return Boolean(power && Number.isInteger(power.raw) && power.raw > 0 && power.raw <= 999 &&
    Number.isInteger(power.affinity) && Math.abs(power.affinity) <= 100)
}
export const gogmaSeries = Object.entries(armorData.rules).filter(([, r]) => r.kind === 'set').map(([name]) => name)
export const gogmaGroups = Object.entries(armorData.rules).filter(([, r]) => r.kind === 'group').map(([name]) => name)
export function validGogma(value: unknown): value is GogmaConfig {
  if (!value || typeof value !== 'object') return false
  const config = value as GogmaConfig
  return gogmaSeries.includes(config.series) && gogmaGroups.includes(config.group) &&
    (config.power === undefined || validPower(config.power))
}
export function gogmaWeapon(type: string, config: GogmaConfig): Item {
  return {
    name: `巨戟アーティア・${type}（${config.series}／${config.group}）`,
    skills: {}, slots: [3, 3, 3].map(size => ({ kind: '武器', size })), sets: [config.series, config.group]
  }
}
export const skillLabel = (name: string, level: number) =>
  setRules[name]?.effects[level - 1] ?? 'Lv' + level
const weaponNames: Record<string, string> = {
  大剣: 'ブレイド', 太刀: 'エッジ', 片手剣: 'ソード', 双剣: 'ダガー',
  ハンマー: 'ハンマー', 狩猟笛: 'ホルン', ランス: 'ランス', ガンランス: 'ガンランス',
  スラッシュアックス: 'アックス', チャージアックス: 'アームズ', 操虫棍: 'ロッド',
  ライトボウガン: 'バレット', ヘビィボウガン: 'キャノン', 弓: 'ボウ'
}
export const types = Object.keys(weaponNames)
const stages = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ']
const weaponSkills: Skills[] = [
  {}, { 砥石使用高速化: 1 }, { 砥石使用高速化: 1, 見切り: 1 },
  { 砥石使用高速化: 2, 見切り: 1 }, { 砥石使用高速化: 2, 見切り: 1 }
]
const weaponSlots = [[], [], [], [2, 1], [3, 2]]
const rangedSkills: Skills[] = [
  {}, { 弾導強化: 1 }, { 弾導強化: 1, 見切り: 1 },
  { 弾導強化: 2, 見切り: 1 }, { 弾導強化: 3, 見切り: 1 }
]

function item(name: string, skills: Skills, sizes: number[] = [], kind: Slot['kind'] = '防具'): Item {
  return { name, skills, slots: sizes.map(size => ({ size, kind })) }
}

function doshaguma(name: string, skills: Skills, slots: number[]): Item {
  return {
    ...item('ドシャグマ' + name, skills, slots),
    sets: ['闢獣の力', name.endsWith('α') ? '毛皮の昂揚' : '毛皮の誘惑']
  }
}

const additionalWeapons = weaponData.weapons as unknown as Record<string, [string, number[], Skills][]>
const weaponJewels = weaponData.jewels as [string, number, Skills][]
const armorParts = armorData.parts as unknown as Record<string, [string, number[], Skills, string[]][]>
const catalog = new Map<string, Item[][]>()
export function equipment(type: string): Item[][] {
  const cached = catalog.get(type)
  if (cached) return cached
  const prefix = 'ホープ' + weaponNames[type]
  const skills = ['ライトボウガン', 'ヘビィボウガン', '弓'].includes(type) ? rangedSkills : weaponSkills
  const weapons = types.includes(type) ? stages.map((stage, index) =>
    item(prefix + stage, skills[index], weaponSlots[index], '武器')
  ) : []
  for (const [name, sizes, skills] of additionalWeapons[type] ?? []) {
    weapons.push(item(name, skills, sizes, '武器'))
  }
  const gear = [
    weapons,
    [item('ホープマスク', { 気絶耐性: 1 }), item('ホープマスクα', { 精霊の加護: 2 }, [1]),
      item('アロイヘルムα', { 納刀術: 1 }, [1, 1]),
      doshaguma('ヘルムα', { 気絶耐性: 1, 満足感: 2 }, [2, 1]),
      doshaguma('ヘルムβ', { 気絶耐性: 1, 満足感: 1 }, [2, 1, 1])],
    [item('ホープメイル', { 精霊の加護: 1 }), item('ホープメイルα', { 毒耐性: 1 }, [1, 1]),
      item('アロイメイルα', { ひるみ軽減: 2 }, [1]),
      doshaguma('メイルα', { スタミナ急速回復: 1, 力の解放: 1 }, [1]),
      doshaguma('メイルβ', { 力の解放: 1 }, [1, 1, 1])],
    [item('ホープアーム', { 精霊の加護: 1 }), item('ホープアームα', { 睡眠耐性: 1 }, [1, 1]),
      item('アロイアームα', { 耐震: 1 }, [1, 1]),
      doshaguma('アームα', { スタミナ急速回復: 1, 気絶耐性: 2 }, [2]),
      doshaguma('アームβ', { スタミナ急速回復: 1, 気絶耐性: 1 }, [2, 1])],
    [item('ホープコイル', { 気絶耐性: 1 }), item('ホープコイルα', { 精霊の加護: 1, 気絶耐性: 1 }, [1]),
      item('アロイコイルα', { 納刀術: 1, 耐震: 1 }, [1]),
      doshaguma('コイルα', { 力の解放: 2 }, [1]),
      doshaguma('コイルβ', { 力の解放: 1 }, [2, 2])],
    [item('ホープグリーヴ', { 精霊の加護: 1 }), item('ホープグリーヴα', { 気絶耐性: 2 }, [1]),
      item('アロイグリーヴα', { 納刀術: 1, ひるみ軽減: 1 }, [1]),
      doshaguma('グリーヴα', { 体力回復量ＵＰ: 2, 満足感: 1 }, [2, 1]),
      doshaguma('グリーヴβ', { 体力回復量ＵＰ: 1, 満足感: 1 }, [2, 1, 1])]
  ]
  for (const [index, kind] of ['head', 'chest', 'arms', 'waist', 'legs'].entries()) {
    const existing = new Set(gear[index + 1].map(piece => piece.name))
    for (const [name, slots, skills, sets] of armorParts[kind]) {
      if (!existing.has(name)) gear[index + 1].push({ ...item(name, skills, slots), sets })
    }
  }
  catalog.set(type, gear)
  return gear
}

const existingArmorJewels = [
  ...weaponJewels.map(([name, size, skills]) => item(name, skills, [size], '武器')),
  item('耐絶珠【１】', { 気絶耐性: 1 }, [1]),
  item('強走珠【１】', { ランナー: 1 }, [1]),
  item('防御珠【１】', { 防御: 1 }, [1]),
  item('耐毒珠【１】', { 毒耐性: 1 }, [1]),
  item('耐眠珠【１】', { 睡眠耐性: 1 }, [1]),
  item('体術珠【１】', { 体術: 1 }, [1]),
  item('早食珠【１】', { 早食い: 1 }, [1]),
  item('回避珠【２】', { 回避性能: 1 }, [2]),
  item('跳躍珠【２】', { 回避距離ＵＰ: 1 }, [2]),
  item('防音珠【２】', { 耳栓: 1 }, [2]),
  item('治癒珠【１】', { 体力回復量ＵＰ: 1 }, [1]),
  item('速納珠【１】', { 納刀術: 1 }, [1]),
  item('耐震珠【１】', { 耐震: 1 }, [1]),
  item('耐衝珠【１】', { ひるみ軽減: 1 }, [1]),
  item('節食珠【１】', { 満足感: 1 }, [1]),
  item('早気珠【２】', { スタミナ急速回復: 1 }, [2]),
  item('全開珠【３】', { 力の解放: 1 }, [3])
]
export const jewels = [
  ...existingArmorJewels.filter(jewel => !armorJewels.some(([name]) => name === jewel.name)),
  ...armorJewels.map(entry => {
    const [name, size, skills] = entry as unknown as [string, number, Skills]
    return item(name, skills, [size])
  })
]

// WildsSim 3,7,0 と Gamerch C,G の一致行のみ。各行はレア度と枠を一体で保持する。
const groupC: Skills = {
  砲術: 3, 攻撃: 3, 弾導強化: 3, 爆破属性強化: 3, 鈍器使い: 3, チャージマスター: 3,
  '抜刀術【技】': 3, '会心撃【属性】': 3, 見切り: 3, '会心撃【特殊】': 3, 龍属性攻撃強化: 3,
  火属性攻撃強化: 3, 集中: 3, ガード性能: 3, ガード強化: 3, 匠: 3, 氷属性攻撃強化: 3,
  達人芸: 1, 心眼: 3, '通常弾・通常矢強化': 1, 攻めの守勢: 3, ファーストショット: 3,
  麻痺ビン追加: 1, 麻痺属性強化: 3, '貫通弾・竜の矢強化': 1, 毒属性強化: 3, 強化持続: 3,
  剛刃研磨: 3, '抜刀術【力】': 3, 速射強化: 1, 高速変形: 3, 業物: 3, 睡眠属性強化: 3,
  睡眠ビン追加: 1, ＫＯ術: 3, '散弾・剛射強化': 1, スタミナ奪取: 3, フォースショット: 3,
  雷属性攻撃強化: 3, 水属性攻撃強化: 3
}
const groupG: Skills = {
  無我の境地: 3, 拘束耐性: 3, 爆破やられ耐性: 3, 裂傷耐性: 3, ボマー: 3, 植生学: 4,
  体術: 4, 防御: 4, 精霊の加護: 3, 龍耐性: 3, 火耐性: 3, ひるみ軽減: 3, 満足感: 3,
  地質学: 3, 腹減り耐性: 3, 氷耐性: 3, 威嚇: 3, 防御力ＤＯＷＮ耐性: 3, アイテム使用強化: 3,
  ランナー: 3, 麻痺耐性: 3, 毒耐性: 3, 納刀術: 3, 回復速度: 3, 体力回復量ＵＰ: 3,
  睡眠耐性: 3, 早食い: 3, 気絶耐性: 3, 環境利用の知識: 3, 雷耐性: 3, 耐震: 3,
  水耐性: 3, 広域化: 4, 風圧耐性: 3
}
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
  for (const [first, firstLevel] of Object.entries(groupC)) {
    for (const [second, level] of Object.entries(groupG)) {
      const name = `レア${row.rarity}・${first} Lv${firstLevel}・${second} Lv${level}`
      const slots = [...item('', {}, row.weapon, '武器').slots, ...item('', {}, row.armor).slots]
      charms.push({ name, slots, skills: { [first]: firstLevel, [second]: level }, rule: `R${row.rarity} C+G` })
    }
  }
}

export const slotLabel = (slots: Slot[]) => slots.map(s => s.kind + s.size).join(' / ') || 'なし'
export const charmLabel = (charm: Charm) => charm.name + '（' + slotLabel(charm.slots) + '）'
export const craftedCharms: Charm[] = craftedData.flatMap(row => {
  const skills = row.skills as unknown as Skills
  return Object.entries(skills).every(([name, lv]) => lv > 0 && lv <= (limits[name] ?? 0))
    ? [{ name: row.name, skills, slots: [], rule: '生産護石' }] : []
})
export const allCharms = [...charms, ...craftedCharms]
export const charmByLabel = new Map(allCharms.map(charm => [charmLabel(charm), charm]))
export function charmSpec(id: string, data: string) {
  return JSON.parse(data).spec ?? id
}
