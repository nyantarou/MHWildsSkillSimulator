import { limits, skillGroups } from './catalog'
import type { CharmDraft } from './charmImport'

const categories = ['武器スキル', '防具スキル']
const slots = ['防具1', '防具2', '防具3', '武器1', '武器2', '武器3']

export function CharmFields({ draft, onChange }: { draft: CharmDraft; onChange: (next: CharmDraft) => void }) {
  return <>
    {draft.skills.map(({ name, level }, index) => {
      const label = 'スキル' + (index + 1)
      const change = (name: string, level: number) => onChange({
        ...draft, skills: draft.skills.map((skill, i) => i === index ? { name, level } : skill)
      })
      return <div className="charmSkill" key={label}>
        <label>{label}<select aria-label={label} value={name} onChange={e => change(e.target.value, 1)}>
          <option value="">なし</option>
          {categories.map(category => <optgroup key={category} label={category}>
            {Object.values(skillGroups[category]).flatMap(group => Object.keys(group)).map(skill =>
              <option key={skill} disabled={draft.skills.some((s, i) => i !== index && s.name === skill)}>{skill}</option>
            )}
          </optgroup>)}
        </select></label>
        <select aria-label={label + 'のLv'} disabled={!name} value={name ? level : 0} onChange={e => change(name, Number(e.target.value))}>
          {!name && <option value={0}>―</option>}
          {Array.from({ length: limits[name] ?? 0 }, (_, i) => <option key={i} value={i + 1}>Lv{i + 1}</option>)}
        </select>
      </div>
    })}
    <div className="charmSlots">{draft.slots.map((slot, index) =>
      <label key={index}>枠{index + 1}
        <select aria-label={'枠' + (index + 1)} value={slot} onChange={e => onChange({
          ...draft, slots: draft.slots.map((value, i) => i === index ? e.target.value : value)
        })}>
          <option value="">なし</option>
          {slots.map(value => <option key={value} value={value}>{value.slice(0, 2)} Lv{value.slice(-1)}</option>)}
        </select>
      </label>
    )}</div>
  </>
}
