import { charmLabel, limits, setRules, skillGroups, type Charm, type Slot } from './catalog.ts'

export const slotMappings = ['未指定', '無視', '武器枠Lv（値）', '防具枠Lv（値）', '武器1', '武器2', '武器3', '防具1', '防具2', '防具3'] as const
export type SlotMapping = typeof slotMappings[number]
// 共有されたシミュレーター画面と照合した順序。各値は枠のLvで、0は空欄。
export const wikiSlotMapping: SlotMapping[] = [
  '防具枠Lv（値）', '防具枠Lv（値）', '防具枠Lv（値）',
  '武器枠Lv（値）', '武器枠Lv（値）', '武器枠Lv（値）'
]
export type ImportedCharm = { spec: string; nickname: string; source: { fields: string[]; mapping: SlotMapping[] } }

const normal = (s: string) => s.trim().normalize('NFKC')
const allowed = new Map(Object.values(skillGroups).slice(0, 2).flatMap(groups =>
  Object.values(groups).flatMap(group => Object.keys(group).map(name => [normal(name), name] as const))))

export type CharmDraft = { skills: { name: string; level: number }[]; slots: string[] }

export function charmDraft(charm?: Charm): CharmDraft {
  const entries = Object.entries(charm?.skills ?? {})
  return {
    skills: Array.from({ length: 3 }, (_, i) => ({ name: entries[i]?.[0] ?? '', level: entries[i]?.[1] ?? 1 })),
    slots: Array.from({ length: 3 }, (_, i) => {
      const slot = charm?.slots[i]
      return slot ? slot.kind + slot.size : ''
    })
  }
}

export function manualCharm(draft: CharmDraft, nickname: string): ImportedCharm | undefined {
  if (!draft.skills.some(skill => skill.name)) return
  const fields = draft.skills.flatMap(({ name, level }) => [name, name ? String(level) : '0'])
  for (const kind of ['防具', '武器']) {
    const sizes = draft.slots.filter(slot => slot.startsWith(kind)).map(slot => slot.slice(-1))
    fields.push(...sizes, ...Array(3 - sizes.length).fill('0'))
  }
  const { charm } = parseCharmFields(fields, wikiSlotMapping)
  return { spec: charmLabel(charm), nickname, source: { fields, mapping: wikiSlotMapping } }
}

// 入力は名前・Lvの3組と枠情報6列。元の列を保存して後から確認できるようにする。
export function parseCharmFields(fields: string[], mapping: SlotMapping[]): { charm: Charm; warnings: string[] } {
  if (fields.length !== 12 || mapping.length !== 6 || mapping.some(m => !slotMappings.includes(m) || m === '未指定')) {
    throw new Error('12列と6列分の枠の解釈が必要です')
  }
  const skills: Record<string, number> = {}
  const warnings: string[] = []
  for (let i = 0; i < 6; i += 2) {
    const name = fields[i].trim(), raw = fields[i + 1].trim()
    if (!/^\d+$/.test(raw)) throw new Error('スキルLvが整数ではありません')
    const level = Number(raw)
    if (!level) {
      if (name) warnings.push(name + ' Lv0は発動スキルに含めません')
      continue
    }
    const skill = allowed.get(normal(name))
    if (!skill || setRules[skill]) throw new Error('未対応のスキル ' + name)
    if (level > limits[skill] || skills[skill]) throw new Error('スキルLvまたは重複が不正 ' + name)
    skills[skill] = level
  }
  if (!Object.keys(skills).length) throw new Error('有効なスキルがありません')
  const slots: Slot[] = []
  for (let i = 0; i < 6; i++) {
    const raw = fields[i + 6].trim()
    if (!/^\d+$/.test(raw)) throw new Error('枠情報が整数ではありません')
    const count = Number(raw), meaning = mapping[i]
    if (meaning === '無視') continue
    if (meaning === '武器枠Lv（値）' || meaning === '防具枠Lv（値）') {
      if (count > 3) throw new Error('枠Lvが不正です')
      if (count) slots.push({ kind: meaning.startsWith('武器') ? '武器' : '防具', size: count })
      continue
    }
    if (count > 3) throw new Error('枠数が多すぎます')
    const kind = meaning.startsWith('武器') ? '武器' : '防具'
    for (let n = 0; n < count; n++) slots.push({ kind, size: Number(meaning.slice(-1)) })
  }
  if (slots.length > 3) throw new Error('枠の合計が3を超えています')
  const name = '持込・' + Object.entries(skills).map(([n, lv]) => n + ' Lv' + lv).join('・')
  return { charm: { name, skills, slots, rule: 'ユーザー登録・生成未検証' }, warnings }
}

type PreviewRow = { line: number; fields: string[]; charm?: Charm; warnings: string[]; error: string }

// Wikiの表をコピーした際のタブ・改行区切りと LV1-0-0 表記を読み取る。
function previewTableText(text: string): PreviewRow[] {
  const input = text.replace(/^\uFEFF/, '').normalize('NFKC')
  const pattern = /LV\s*([0-3])\s*[-‐‑–—ー]\s*([0-3])\s*[-‐‑–—ー]\s*([0-3])/gi
  const matches = [...input.matchAll(pattern)]
  const rows: PreviewRow[] = []
  let end = 0
  const lineAt = (position: number) => input.slice(0, position).split('\n').length
  for (let i = 0; i < matches.length; i += 2) {
    const first = matches[i], second = matches[i + 1]
    const start = first.index!
    try {
      if (!second || input.slice(start + first[0].length, second.index).replace(/[\s,×]/g, '').replace(/武器(スロット|枠)?/g, '')) {
        throw new Error('防具・武器のLV枠を1組ずつ入力してください')
      }
      const prefix = input.slice(end, start).replace(/[×✖✕]/g, ' ')
        .replace(/防具(?:スロット|枠)?/g, ' ').trim()
      const tokens = prefix.split(/[\s,]+/).filter(Boolean)
      if (tokens.length < 2 || tokens.length > 6 || tokens.length % 2) throw new Error('スキル名とLvの組を読み取れません')
      const fields: string[] = []
      for (let n = 0; n < tokens.length; n += 2) {
        const skill = allowed.get(normal(tokens[n]))
        const level = tokens[n + 1].replace(/^Lv/i, '')
        if (!skill || !/^\d+$/.test(level)) throw new Error('スキル名またはLvを読み取れません')
        fields.push(skill, level)
      }
      while (fields.length < 6) fields.push('', '0')
      fields.push(...first.slice(1, 4), ...second.slice(1, 4))
      const { charm, warnings } = parseCharmFields(fields, wikiSlotMapping)
      rows.push({ line: lineAt(end), fields, charm, warnings, error: '' })
    } catch (error) {
      rows.push({ line: lineAt(end), fields: [], warnings: [], error: error instanceof Error ? error.message : String(error) })
    }
    if (second) end = second.index! + second[0].length
  }
  if (input.slice(end).replace(/[\s×✖✕]/g, '')) {
    rows.push({ line: lineAt(end), fields: [], warnings: [], error: '末尾に読み取れない内容があります' })
  }
  return rows
}

export function previewCharms(text: string, mapping: SlotMapping[]): PreviewRow[] {
  if (/LV\s*[0-3]\s*[-－‐‑–—ー]/i.test(text.normalize('NFKC'))) return previewTableText(text)
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).flatMap<{ line: number; fields: string[]; charm?: Charm; warnings: string[]; error: string }>((line, index) => {
    if (!line.trim()) return []
    const fields = line.split(',').map(s => s.trim())
    try {
      const { charm, warnings } = parseCharmFields(fields, mapping)
      return [{ line: index + 1, fields, charm, warnings, error: '' }]
    } catch (error) {
      return [{ line: index + 1, fields, charm: undefined, warnings: [], error: error instanceof Error ? error.message : String(error) }]
    }
  })
}

export function importedCharm(value: unknown): Charm | undefined {
  if (!value || typeof value !== 'object') return
  const record = value as ImportedCharm
  if (!record.source || !Array.isArray(record.source.fields) || !record.source.fields.every(s => typeof s === 'string') ||
    !Array.isArray(record.source.mapping)) return
  try {
    const { charm } = parseCharmFields(record.source.fields, record.source.mapping)
    return charmLabel(charm) === record.spec ? charm : undefined
  } catch { return }
}
