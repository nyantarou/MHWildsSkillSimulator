import { useState } from 'react'
import { buildStats, elements, gogmaPower } from './buildStats'
import { validPower, type WeaponPower } from './catalog'
import type { Query, Result } from './search'

type Build = { result: Result; query: Query }

export function WeaponInputs({ query, onChange }: { query: Query; onChange: (power: WeaponPower) => void }) {
  const power = gogmaPower(query)
  return <details className="weaponInputs">
    <summary>巨戟アーティアの武器性能{query.gogma?.power ? '' : '（参考値）'}　攻撃 {power.raw} / 会心 {power.affinity}%</summary>
    <p>生産・復元後の基礎攻撃力と会心率を入力してください。装備スキルの補正は自動で加算します。</p>
    {!query.gogma?.power && <p>{query.type === 'スラッシュアックス'
      ? '初期値は攻撃激化・生産＋15・復元＋33・会心＋10%の例です。'
      : '初期値は攻撃激化の例です。生産・復元ボーナスを含めて調整できます。'}</p>}
    {(['raw', 'affinity'] as const).map(key => <label key={key}>
      {key === 'raw' ? '基礎攻撃力' : '武器会心率（%）'}
      <input type="number" min={key === 'raw' ? 1 : -100} max={key === 'raw' ? 999 : 100} step={1}
        key={power[key]} defaultValue={power[key]} onBlur={event => {
          const next = { ...power, [key]: event.target.valueAsNumber }
          if (validPower(next)) onChange(next)
          else event.target.value = String(power[key])
        }}/>
    </label>)}
  </details>
}

export function BuildMetrics({ result, query }: Build) {
  const [active, setActive] = useState<string[]>([])
  const [wound, setWound] = useState(false)
  const { resistance, attack, power } = buildStats(result, query, active, wound)
  const hasWound = Boolean(result.skills.弱点特効)
  const weakLabel = (hasWound && wound ? '傷口' : '弱点') + (result.skills.渾身 ? '・渾身' : '')
  const rows = attack ? [
    { label: '通常', ...attack },
    ...(attack.infected ? [{ label: '感染中', ...attack.infected }] : []),
    ...(attack.cured ? [{ label: '狂竜症克服', ...attack.cured }] : [])
  ] : []
  return <div className="metrics">
    <div className="resistance" aria-label="属性耐性">
      {elements.map((element, i) => {
        const value = resistance?.[i]
        return <span key={element}>{element} <b className={value && value < 0 ? 'negative' : ''}>
          {value === undefined ? '―' : value > 0 ? '+' + value : value}
        </b></span>
      })}
    </div>
    {attack && power ? <>
      <table className="power">
        <thead><tr><th>物理攻撃期待値</th><th>通常部位</th><th>{weakLabel}</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.label}>
          <th scope="row">{row.label}</th>
          {[row.normal, row.weak].map((value, i) => <td key={i}>
            <b>{value.value.toFixed(1)}</b><small>会心 {value.affinity}%</small>
          </td>)}
        </tr>)}</tbody>
      </table>
      {attack.cured && <p className="frenzy">
        {result.skills.黒蝕竜の力 ? '黒蝕一体' : '外部からの感染を想定'} · 克服時の会心 +{attack.frenzyBonus}%
        {result.skills.無我の境地 ? '（無我の境地込み）' : ''}
      </p>}
      <details>
        <summary>{attack.effects.length || hasWound ? '発動条件の変更・計算内訳' : '計算条件と会心率'}</summary>
        {hasWound && <label><input type="checkbox" checked={wound} onChange={e => setWound(e.target.checked)}/>傷口を攻撃する</label>}
        {attack.effects.map(effect => <label key={effect.name}>
          <input type="checkbox" checked={active.includes(effect.name)} onChange={e => {
            const incompatible = effect.name.startsWith('フルチャージ') ? '逆恨み'
              : effect.name.startsWith('逆恨み') ? 'フルチャージ' : undefined
            setActive(e.target.checked
              ? [...active.filter(name => !incompatible || !name.startsWith(incompatible)), effect.name]
              : active.filter(name => name !== effect.name))
          }}/>
          {effect.name} {effect.affinity ? '会心 +' + effect.affinity + '%' : ''}{effect.attack ? ' 攻撃 +' + effect.attack : ''}
        </label>)}
        <p>武器の基礎攻撃力 {power.raw}・会心率 {power.affinity}%。補正後の基礎攻撃力 {attack.raw.toFixed(2)}。会心倍率 {attack.critical.toFixed(2)} 倍。</p>
        {attack.infected && <p>黒蝕一体Ⅱは感染中に攻撃＋10、克服後に合計＋15です。</p>}
        <p>右列は弱点特効と渾身があれば発動した状態です。攻撃・見切り・超会心と根性【果敢】の発動前の効果を反映します。斬れ味、肉質、属性ダメージ、食事、アイテム、その他の一時効果は含めません。</p>
        <p>耐性は防具5部位に各属性耐性と防御スキルの補正を加えた値です。</p>
      </details>
    </> : <p>武器性能のデータがありません。</p>}
  </div>
}
