import { useMemo, useState } from 'react'
import { charmLabel } from './catalog'
import { previewCharms, slotMappings, type ImportedCharm, type SlotMapping } from './charmImport'

export function CharmImporter({ disabled, onImport }: { disabled: boolean; onImport: (rows: ImportedCharm[]) => Promise<boolean | undefined> }) {
  const [text, setText] = useState('')
  const [mapping, setMapping] = useState<SlotMapping[]>(Array(6).fill('未指定'))
  const rows = useMemo(() => previewCharms(text, mapping), [text, mapping])
  const ready = rows.filter(row => row.charm)
  const errors = rows.filter(row => row.error)
  const warnings = rows.filter(row => row.warnings.length)
  async function submit() {
    const values = ready.map(row => ({ spec: charmLabel(row.charm!), nickname: '', source: { fields: row.fields, mapping } }))
    if (await onImport(values)) { setText(''); setMapping(Array(6).fill('未指定')) }
  }
  return <details className="importer"><summary>護石をCSVで一括インポート</summary>
    <p>スキル名・Lvを3組、その後に枠情報6列の計12列を1行ずつ入力してください。重複行も別の所持品として登録します。</p>
    <label>CSV・テキストファイル<input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async e => {
      const file = e.target.files?.[0]
      if (file) setText(await file.text())
      e.target.value = ''
    }}/></label>
    <label>貼り付けデータ<textarea rows={6} value={text} onChange={e => setText(e.target.value)} placeholder="見切り,3,気絶耐性,3,,0,1,0,0,1,0,0"/></label>
    <p>末尾6列の意味を指定してください。値が枠Lvなら「枠Lv（値）」、枠数なら対応するLvを選びます。枠に反映しない列は「無視」を選びます。元の値は保存します。</p>
    <button onClick={() => setMapping(Array(6).fill('無視'))}>全列を無視（スキルのみ）</button>
    <div className="charmFilter">{mapping.map((value, i) => <label key={i}>末尾 {i + 1} 列目
      <select value={value} onChange={e => setMapping(mapping.map((v, n) => n === i ? e.target.value as SlotMapping : v))}>
        {slotMappings.map(m => <option key={m}>{m}</option>)}
      </select></label>)}</div>
    {!!rows.length && <><p>入力 {rows.length} 行 · 登録可能 {ready.length} 行 · エラー {errors.length} 行</p>
      {!!warnings.length && <p>Lv0のスキルは発動に含めません。元の値は保持します。</p>}
      <details><summary>行ごとの確認</summary>{rows.map(row => <p key={row.line}>
        {row.line} 行目　{row.charm ? charmLabel(row.charm) : row.error}　{row.warnings.join(' / ')}
      </p>)}</details></>}
    <button className="primary" disabled={disabled || !ready.length || !!errors.length} onClick={submit}>所持護石に登録</button>
  </details>
}
