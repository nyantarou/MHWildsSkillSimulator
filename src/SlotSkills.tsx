import { useMemo, useState } from 'react'
import { limits, skillLabel, type Item } from './catalog'
import { slotChoices } from './slotChoices'
import type { Query, Result } from './search'

export function ExtraGoals({ query, result }: { query: Query; result: Result }) {
  return <div className="extraGoals">{Object.entries(query.extra).map(([name, target]) => {
    const current = result.skills[name] ?? 0
    const met = current >= target
    return <span key={name} className={met ? 'met' : 'missing'}>
      <b>{met ? '達成' : '未達'}</b> {name} {current ? skillLabel(name, current) : 'なし'}
      {!met && <> → {skillLabel(name, target)}</>}
    </span>
  })}</div>
}

type Props = {
  query: Query
  result: Result
  additions: Item[]
  onAdd: (jewel: Item) => void
  onUndo: () => void
  onReset: () => void
}

export function SlotSkills({ query, result, additions, onAdd, onUndo, onReset }: Props) {
  const [selection, setSelection] = useState('')
  const { free, choices } = useMemo(() => slotChoices(result, query), [result, query])
  const selected = choices.find(item => item.name === selection)
  const label = (jewel: Item) => Object.entries(jewel.skills).map(([name, value]) => {
    const current = result.skills[name] ?? 0
    const next = Math.min(limits[name], current + value)
    return name + ' Lv' + current + '→' + next
  }).join('・')
  const helps = (jewel: Item) => Object.keys(jewel.skills).some(name =>
    (result.skills[name] ?? 0) < (query.extra[name] ?? 0))
  const ordered = choices.map(jewel => ({ jewel, text: label(jewel), goal: helps(jewel) }))
    .sort((a, b) => Number(b.goal) - Number(a.goal) || a.text.localeCompare(b.text, 'ja'))
  return <div className="slotSkills">
    <p>空き枠 {free.length ? free.map(slot => slot.kind + 'Lv' + slot.size).join(' / ') : 'なし'}</p>
    {free.length > 0 && (choices.length ? <>
      <label>空き枠で付けるスキル
        <select value={selected?.name ?? ''} onChange={e => setSelection(e.target.value)}>
          <option value="">スキルと装飾品を選択</option>
          {ordered.map(({ jewel, text, goal }) => <option key={jewel.name} value={jewel.name}>
            {goal ? '追加目標・' : ''}{text}（{jewel.name}）
          </option>)}
        </select>
      </label>
      {selected && <p>{label(selected)}　{selected.name}</p>}
      <button disabled={!selected} onClick={() => {
        if (selected) onAdd(selected)
        setSelection('')
      }}>装飾品を付ける</button>
    </> : <p>この枠に装着できる装飾品がありません。</p>)}
    {additions.length > 0 && <>
      <p>空き枠に装着　{additions.map(item => item.name).join('、')}</p>
      <button onClick={onUndo}>1つ戻す</button>
      <button onClick={onReset}>元の構成に戻す</button>
    </>}
  </div>
}
