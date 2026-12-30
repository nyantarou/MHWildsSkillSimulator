import { useMemo, useState } from 'react'
import { charmLabel } from './catalog'
import { previewCharms, slotMappings, wikiSlotMapping, type ImportedCharm, type SlotMapping } from './charmImport'

export function CharmImporter({ disabled, onImport }: { disabled: boolean; onImport: (rows: ImportedCharm[]) => Promise<boolean | undefined> }) {
  const [text, setText] = useState('')
  const [mapping, setMapping] = useState<SlotMapping[]>([...wikiSlotMapping])
  const rows = useMemo(() => previewCharms(text, mapping), [text, mapping])
  const ready = rows.filter(row => row.charm)
  const errors = rows.filter(row => row.error)
  const warnings = rows.filter(row => row.warnings.length)
  async function submit() {
    const values = ready.map(row => ({ spec: charmLabel(row.charm!), nickname: '', source: { fields: row.fields, mapping } }))
    if (await onImport(values)) { setText(''); setMapping([...wikiSlotMapping]) }
  }
  return <details className="importer" open><summary>護石を貼り付けて一括登録</summary>
    <p>MH Wildsスキルシミュの表をコピーして、そのまま下の欄に貼り付けられます。12列CSVにも対応しています。重複行も別の所持品として登録します。</p>
    <label>貼り付けデータ<textarea rows={6} value={text} onChange={e => setText(e.target.value)} placeholder={'見切り\t3\t気絶耐性\t3\tLV1-0-0\tLV1-0-0'}/></label>
    <label>CSV・テキストファイル<input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async e => {
      const file = e.target.files?.[0]
      if (file) setText(await file.text())
      e.target.value = ''
    }}/></label>
    <details><summary>CSVの枠列設定</summary>
    <p>共有画像に合わせ、末尾6列を防具枠Lv 3列、武器枠Lv 3列として設定しています。0は空き枠なしです。別形式の場合は変更できます。表のLV表記は防具、武器の順で読み込みます。</p>
    <button onClick={() => setMapping([...wikiSlotMapping])}>共有画像の設定に戻す</button>
    <button onClick={() => setMapping(Array(6).fill('無視'))}>全列を無視（スキルのみ）</button>
    <div className="charmFilter">{mapping.map((value, i) => <label key={i}>末尾 {i + 1} 列目
      <select value={value} onChange={e => setMapping(mapping.map((v, n) => n === i ? e.target.value as SlotMapping : v))}>
        {slotMappings.map(m => <option key={m}>{m}</option>)}
      </select></label>)}</div></details>
    {!!rows.length && <><p>入力 {rows.length} 行 · 登録可能 {ready.length} 行 · エラー {errors.length} 行</p>
      {!!warnings.length && <p>Lv0のスキルは発動に含めません。元の値は保持します。</p>}
      <details><summary>行ごとの確認</summary>{rows.map(row => <p key={row.line}>
        {row.line} 行目　{row.charm ? charmLabel(row.charm) : row.error}　{row.warnings.join(' / ')}
      </p>)}</details></>}
    <button className="primary" disabled={disabled || !ready.length || !!errors.length} onClick={submit}>所持護石に登録</button>
  </details>
}
