import { limits, type Skills } from './catalog.ts'

export type SkillSelection = { required: Skills; extra: Skills }
export const skillPreferenceKey = 'MHWildsSkillSimulator.skillSelection.v1'

// 保存形式を検証し、未知の技能や上限を超えた値を復元しない。
export function parseSkillSelection(text: string | null): SkillSelection | undefined {
  if (!text) return
  try {
    const value = JSON.parse(text)
    const valid = (skills: unknown): skills is Skills => Boolean(skills && typeof skills === 'object' && !Array.isArray(skills) &&
      Object.entries(skills).every(([name, level]) => typeof level === 'number' && Number.isInteger(level) && level > 0 && level <= (limits[name] ?? 0)))
    if (valid(value?.required) && valid(value?.extra)) return { required: value.required, extra: value.extra }
  } catch { /* 保存値が壊れている場合は初期値を使う。 */ }
}
