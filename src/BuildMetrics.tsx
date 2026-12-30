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
  const { resistance, attack, power } = buildStats(result, query)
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
      <div className="power">
        <span>物理攻撃期待値</span>
        <span>通常 <b>{attack.normal.value.toFixed(1)}</b></span>
        <span>弱点・渾身 <b>{attack.weak.value.toFixed(1)}</b></span>
      </div>
      <details>
        <summary>計算条件と会心率</summary>
        <p>武器の基礎攻撃力 {power.raw}・会心率 {power.affinity}%。補正後の基礎攻撃力 {attack.raw.toFixed(2)}。会心倍率 {attack.critical.toFixed(2)} 倍。</p>
        <p>通常時の会心率 {attack.normal.affinity}%。「弱点・渾身」は傷口のない弱点への攻撃で、渾身があれば発動した状態です。会心率 {attack.weak.affinity}%。</p>
        <p>攻撃・見切り・超会心と、根性【果敢】の発動前の効果を反映します。武器種別の表示倍率、斬れ味、肉質、属性ダメージ、食事、アイテム、その他の一時効果は含めません。</p>
        <p>耐性は防具5部位に各属性耐性と防御スキルの補正を加えた値です。</p>
      </details>
    </> : <p>武器性能のデータがありません。</p>}
  </div>
}
