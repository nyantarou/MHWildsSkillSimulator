import { useState, useRef, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { allCharms, charmLabel, charmSpec, charms, equipment, gogmaWeapon, gogmaSeries, gogmaGroups, jewels, parts, setRules, skillGroups, skillLabel, slotLabel, types, type Item, type Skills } from './catalog'
import { openStore } from './storage'
import { empty, type Records, type Table } from './db'
import { placements, type Query, type Result } from './search'
import { charmDraft, importedCharm, manualCharm } from './charmImport'
import { CharmFields } from './CharmFields'
import { CharmImporter } from './CharmImporter'
import { ExtraGoals, SlotSkills } from './SlotSkills'
import { BuildMetrics, WeaponInputs } from './BuildMetrics'
import { addJewel } from './slotChoices'
import { defaultGogma, gogmaPreferenceKey, parseGogmaSelection, parseSkillSelection, parseWeaponType, skillPreferenceKey, weaponTypeKey } from './skillPreferences'
import './style.css'

const pages = ['装備検索', '所持品', '保存済み', 'バックアップ', 'データ情報']
const defaults: Query = {
  type: types[0], required: { 攻撃: 5, ランナー: 3 }, extra: { 気絶耐性: 3 },
  gogma: defaultGogma,
  fixed: [], excluded: [], owned: [], fixedCharm: '', onlyOwned: false, limitBreak: true
}
type Build = { result: Result; query: Query }
type SearchEntry = Build & { gained?: string[] }
type Store = Awaited<ReturnType<typeof openStore>>
const storePromise = openStore()
const weaponCount = types.reduce((sum, type) => sum + equipment(type)[0].length, 0)
const armorCount = equipment(types[0]).slice(1).flat().length
const charmSkillChoices = [0, 1].map(index =>
  [...new Set(allCharms.map(charm => Object.keys(charm.skills)[index]).filter(Boolean))]
)

function matchesItem(item: Item, filter: string) {
  const names = [item.name, ...Object.keys(item.skills), ...(item.sets ?? [])]
  const term = filter.trim().normalize('NFKC')
  return names.some(name => name.normalize('NFKC').includes(term))
}

function weaponLabel(query: Query, name: string) {
  return query.gogma && query.type === 'スラッシュアックス' ? '邪執のコンキエレガン　' + name : name
}

function SkillList({ skills }: { skills: Skills }) {
  return <div className="skills">{Object.entries(skills).map(([name, level]) =>
    <span key={name}>{name} <b>{skillLabel(name, level)}</b></span>
  )}</div>
}

function Details({ build }: { build: Build }) {
  const { result, query } = build
  const layout = placements(result.gear, result.charm, result.used)
  function slots(index: number) {
    return layout?.[index]?.map((slot, i) =>
      <small key={i}>{slot.kind} Lv{slot.size}　{slot.jewel || '空き'}</small>
    )
  }
  return <>
    <dl>{result.gear.map((item, i) => <div key={item.name}><dt>{parts[i]}</dt><dd>{i === 0 ? weaponLabel(query, item.name) : item.name}{slots(i)}</dd></div>)}
      <div><dt>護石</dt><dd>{result.charm ? charmLabel(result.charm) : 'なし'}{slots(6)}</dd></div>
      <div><dt>装飾品</dt><dd>{Object.entries(result.used).map(([n, count]) => n + ' ×' + count).join('、') || 'なし'}</dd></div>
    </dl>
    <h3>発動スキル</h3><SkillList skills={result.skills}/>
    {(['required', 'extra'] as const).map(group => Object.entries(query[group]).map(([name, level]) =>
      <p key={group + name}>{group === 'required' ? '必須' : '追加'}　{(result.skills[name] ?? 0) >= level ? '達成' : '未達'}　{name} {result.skills[name] ? skillLabel(name, result.skills[name]) : 'なし'} / 目標 {skillLabel(name, level)}</p>
    ))}
  </>
}

function App() {
  const [page, setPage] = useState(0)
  const [store, setStore] = useState<Store>()
  const [data, setData] = useState<Records>(empty)
  const [status, setStatus] = useState('データを読み込んでいます')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState<Query>(() => {
    try {
      const gogma = parseGogmaSelection(localStorage.getItem(gogmaPreferenceKey))
      const type = parseWeaponType(localStorage.getItem(weaponTypeKey))
      return { ...defaults, ...parseSkillSelection(localStorage.getItem(skillPreferenceKey)), type, gogma }
    }
    catch { return defaults }
  })
  const lastGogma = useRef(query.gogma ?? defaultGogma)
  const [stock, setStock] = useState(false)
  const [fastSearch, setFastSearch] = useState(true)
  const [filter, setFilter] = useState('')
  const [choice, setChoice] = useState('')
  const [draft, setDraft] = useState<ReturnType<typeof charmDraft> | undefined>(charmDraft)
  const [charmSkills, setCharmSkills] = useState(['', ''])
  const [editing, setEditing] = useState('')
  const [nickname, setNickname] = useState('')
  const [results, setResults] = useState<SearchEntry[]>([])
  const [suggestionCount, setSuggestionCount] = useState(0)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [baseline, setBaseline] = useState<Build>()
  const [additions, setAdditions] = useState<Record<number, Item[]>>({})
  const [resultCount, setResultCount] = useState(0)
  const [equipmentFilter, setEquipmentFilter] = useState('')
  const [jewelFilter, setJewelFilter] = useState('')
  const [message, setMessage] = useState('')
  const [resultPage, setResultPage] = useState(0)
  const [skillFilter, setSkillFilter] = useState('')
  const pageSize = Number(data.settings.pageSize ?? 10)
  const pageCount = Math.ceil((showSuggestions ? suggestionCount : resultCount) / pageSize)
  const [selected, setSelected] = useState<Build[]>([])
  const worker = useRef<Worker | null>(null)
  const [running, setRunning] = useState(false)
  const inventory = Object.entries(data.charms).map(([id, value]) => ({
    id, spec: charmSpec(id, value), nickname: JSON.parse(value).nickname as string,
    record: JSON.parse(value)
  }))
  const owned = [...new Set(inventory.map(item => item.spec))]
  const matchingCharms = useMemo(() => allCharms.filter(charm => charmSkills.every(name => !name || charm.skills[name])), [charmSkills])
  const visibleCharms = matchingCharms.length > 500 ? matchingCharms.filter(c => c.rule === '生産護石') : matchingCharms
  const manual = draft && manualCharm(draft, nickname)
  const spec = draft ? manual?.spec : choice
  const savedBuilds = useMemo(() => Object.entries(data.builds).map(([name, json]) => ({
    name, build: JSON.parse(json) as Build
  })), [data.builds])
  useEffect(() => {
    storePromise.then(db => {
      setStore(db)
      setData(db.initial)
      setStatus('')
    }).catch(error => setStatus('DBを開けません。' + (error instanceof Error ? error.message : String(error))))
    return () => worker.current?.terminate()
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(skillPreferenceKey, JSON.stringify({ required: query.required, extra: query.extra }))
    } catch { /* ブラウザが保存を禁止している場合も検索は利用できる。 */ }
  }, [query.required, query.extra])
  useEffect(() => {
    try {
      localStorage.setItem(weaponTypeKey, query.type)
    } catch { /* 保存が禁止されている場合も武器種は選択できる。 */ }
  }, [query.type])
  useEffect(() => {
    if (!query.gogma) return
    const { series, group } = query.gogma
    lastGogma.current = { series, group }
    try {
      localStorage.setItem(gogmaPreferenceKey, JSON.stringify(lastGogma.current))
    } catch { /* 保存できない場合も同じ画面での切り替えには対応する。 */ }
  }, [query.gogma])

  async function save(task: (db: Store) => Promise<Records>, success = '保存しました') {
    if (!store || busy) return
    setBusy(true)
    setStatus('保存中…')
    try {
      setData(await task(store))
      setStatus(success)
      return true
    } catch (error) {
      setStatus('保存・復元に失敗しました。' + (error instanceof Error ? error.message : ''))
    } finally {
      setBusy(false)
    }
  }

  function update(table: Table, id: string, value?: string) {
    void save(db => db.update(table, id, value))
  }

  function clearCharm() {
    setEditing('')
    setChoice('')
    setDraft(charmDraft())
    setNickname('')
    setCharmSkills(['', ''])
  }

  async function registerCharm() {
    if (!spec) return
    const id = editing || crypto.randomUUID()
    const old = editing && inventory.find(item => item.id === editing)
    const value = JSON.stringify({ ...(old && old.spec === spec ? old.record : manual), spec, nickname })
    if (await save(db => db.update('charms', id, value))) clearCharm()
  }

  function download(json: boolean) {
    void save(async db => {
      const { records, content } = await db.backup(json)
      const url = URL.createObjectURL(new Blob([content], { type: json ? 'application/json' : 'application/vnd.sqlite3' }))
      const link = document.createElement('a')
      link.href = url
      link.download = json ? 'monster-hunter.json' : 'monster-hunter.db'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      return records
    }, 'バックアップのダウンロードを開始しました')
  }

  function stop(text: string) {
    worker.current?.terminate()
    worker.current = null
    setResultCount(0)
    setSuggestionCount(0)
    setShowSuggestions(false)
    setBaseline(undefined)
    setResults([])
    setAdditions({})
    setRunning(false)
    setMessage(text)
  }
  function search() {
    stop('検索中…')
    const request = {
      ...query, owned, customCharms: [...new Map(inventory.flatMap(item => {
        const charm = importedCharm(item.record)
        return charm ? [[charmLabel(charm), charm] as const] : []
      })).values()], stock: stock ? Object.fromEntries(Object.entries(data.decorations).map(([k, v]) => [k, Number(v)])) : undefined
    }
    const task = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.current = task
    setResultPage(0)
    setRunning(true)
    task.onerror = () => stop('検索に失敗しました')
    task.onmessage = ({ data }) => {
      if (typeof data === 'number') {
        setMessage('検索中… ' + data.toLocaleString() + ' 回の探索')
        return
      }
      if (data.entries) {
        setResults(data.entries.map((entry: Omit<SearchEntry, 'query'>) => ({ ...entry, query: request })))
        setShowSuggestions(data.suggestions)
        setResultPage(data.page)
        return
      }
      setResultCount(data.count)
      setSuggestionCount(data.suggestionCount)
      setBaseline(data.baseline && { result: data.baseline, query: request })
      setRunning(false)
      const label = data.reverse ? '入手候補の護石' : '装備構成'
      const emptyMessage = data.incomplete ? '探索上限に達し、成立する構成を確認できませんでした。'
        : '指定条件の成立例が収録データ内で見つかりませんでした。'
      const headline = data.suggestionCount ? '追加スキルをさらに満たせる未所持護石が見つかりました。'
        : data.count ? label + ' ' + data.count + ' 件' : emptyMessage
      setMessage(headline +
        (data.limited ? '・高速検索の上位表示です。全件表示は高速検索を解除してください。' : '') +
        (data.count && data.incomplete ? '・探索上限に達しました。結果は一部です。護石の必要性も未確定です。' : '') +
        (!data.count && !request.owned.length ? ' このブラウザの登録済み護石は0件です。所持品で登録してください。' : '') +
        (!data.count ? ' 実際の装備がある場合は、装備の固定・除外から各部位を指定して確認できます。' : ''))
    }
    task.postMessage({ query: request, page: 0, size: pageSize, resultLimit: fastSearch ? 200 : undefined })
  }

  function showPage(page: number, size = pageSize, suggestions = showSuggestions) {
    worker.current?.postMessage({ page, size, suggestions })
  }

  function target(group: 'required' | 'extra', name: string, value: number) {
    const next = { ...query[group] }
    if (value) next[name] = value
    else delete next[name]
    setQuery({ ...query, [group]: next })
  }

  function saveItem(table: 'searches' | 'builds', value: unknown) {
    const name = prompt('保存名を入力してください')?.trim()
    if (name && (!Object.hasOwn(data[table], name) || confirm('同名のデータを上書きしますか？'))) {
      update(table, name, JSON.stringify(value))
    }
  }

  function restore(file?: File, undo = false) {
    if (!confirm('現在のデータを退避して、' + (undo ? '前の状態に戻しますか？' : file ? 'ファイルから復元しますか？' : '初期化しますか？'))) return
    void save(async db => {
      const records = await db.replace(file, undo)
      stop('')
      setSelected([])
      setQuery(file || undo ? { ...defaults, type: query.type, gogma: lastGogma.current } : defaults)
      clearCharm()
      return records
    }, 'データを更新しました')
  }

  function compare(build: Build) {
    const included = selected.some(item => JSON.stringify(item) === JSON.stringify(build))
    return <button disabled={!included && selected.length >= 2} onClick={() =>
      setSelected(included ? selected.filter(item => JSON.stringify(item) !== JSON.stringify(build)) : [...selected, build])
    }>{included ? '比較から外す' : '比較に追加'}</button>
  }

  return <main>
    <header><strong>MH WILDS</strong><h1>スキルシミュレーター</h1></header>
    <nav>{pages.map((name, index) => <button key={name} aria-current={index === page} onClick={() => setPage(index)}>{name}</button>)}</nav>
    <aside>全14武器種・武器{weaponCount}点・防具{armorCount}点・鑑定護石{charms.length}種を収録。<button onClick={() => setPage(4)}>収録範囲</button></aside>
    {status && <p role="status">{status}</p>}
    {selected.length > 0 && <section><h2>装備比較</h2><div className="comparison">{selected.map((item, i) =>
      <article key={i}><BuildMetrics {...item}/><Details build={item}/>{compare(item)}</article>
    )}</div></section>}
    {page === 0 && <div className="layout">
      <section><h2>検索条件</h2>
        <p>このブラウザの所持護石 {inventory.length} 件 <button onClick={() => setPage(1)}>所持品を確認</button></p>
        <label>武器種<select value={query.type} onChange={e => setQuery({ ...query, type: e.target.value,
          gogma: query.gogma && { series: query.gogma.series, group: query.gogma.group }, fixed: ['', ...query.fixed.slice(1)] })}>
          {types.map(type => <option key={type}>{type}</option>)}
        </select></label>
        <label><input type="checkbox" checked={Boolean(query.gogma)} onChange={e => setQuery({ ...query,
          gogma: e.target.checked ? lastGogma.current : undefined,
          fixed: ['', ...query.fixed.slice(1)]
        })}/>巨戟アーティア武器を使用</label>
        {query.gogma && <>
          <label>武器のシリーズスキル<select value={query.gogma.series} onChange={e => setQuery({ ...query,
            gogma: { ...query.gogma!, series: e.target.value }, fixed: ['', ...query.fixed.slice(1)]
          })}>{gogmaSeries.map(name => <option key={name}>{name}</option>)}</select></label>
          <label>武器のグループスキル<select value={query.gogma.group} onChange={e => setQuery({ ...query,
            gogma: { ...query.gogma!, group: e.target.value }, fixed: ['', ...query.fixed.slice(1)]
          })}>{gogmaGroups.map(name => <option key={name}>{name}</option>)}</select></label>
          <p>選択した2種類を各1部位として加算します。武器枠はLv3×3で計算します。付与可能な組合せは実機で確認してください。</p>
          <WeaponInputs query={query} onChange={power => setQuery({ ...query, gogma: { ...query.gogma!, power } })}/>
        </>}
        <div className="skillTools">
          <input type="search" aria-label="スキル検索" placeholder="スキル名・効果で絞り込み" value={skillFilter} onChange={e => setSkillFilter(e.target.value)}/>
          <button onClick={() => setQuery({ ...query, required: {}, extra: {} })}>選択スキルをリセット</button>
        </div>
        <p className="goalHint">必須は最低Lv、追加は優先する目標Lvです。同じスキルに両方を指定できます。</p>
        <div className="skills">{(['required', 'extra'] as const).map(group => Object.entries(query[group]).map(([name, level]) =>
          <button key={group + name} className={group} onClick={() => target(group, name, 0)} aria-label={name + 'の' + (group === 'required' ? '必須' : '追加') + 'を解除'}>
            {group === 'required' ? '必須' : '追加'} {name} {skillLabel(name, level)} ×
          </button>
        ))}</div>
        {(['防具スキル', '武器スキル', 'シリーズ・グループスキル'] as const).map(category => {
          const groups = skillGroups[category]
          const fields = Object.entries(groups).flatMap(([title, entries]) => {
            const rows = Object.entries(entries).filter(([name]) =>
              (category + title + name + (setRules[name]?.effects.join('') ?? '')).normalize('NFKC').includes(skillFilter.trim().normalize('NFKC'))
            )
            if (!rows.length) return []
            return <fieldset key={title}><legend>{title}</legend>
              {rows.map(([name, max]) => <div className="row" key={name}>
                <span>{name}{setRules[name] && <small>{setRules[name].pieces.join(' / ')} 部位</small>}</span>
                {(['required', 'extra'] as const).map(group =>
                  <select key={group} aria-label={name + (group === 'required' ? ' 必須' : ' 追加')}
                    value={query[group][name] ?? 0} onChange={e => target(group, name, +e.target.value)}>
                    <option value={0}>―</option>
                    {Array.from({ length: max }, (_, i) => <option value={i + 1} key={i}>{skillLabel(name, i + 1)}</option>)}
                  </select>
                )}
              </div>)}
            </fieldset>
          })
          if (!fields.length) return null
          return <div className="skillCategory" role="group" aria-label={category} key={category}>
            <div className="row"><h3>{category}</h3><b>必須</b><b>追加</b></div>
            {fields}
          </div>
        })}
        <label><input type="checkbox" checked={query.limitBreak !== false} onChange={e => setQuery({ ...query, limitBreak: e.target.checked })}/>防具の限界突破を反映（レア5・6）</label>
        <details><summary>装備の固定・除外</summary>
          <input type="search" placeholder="装備名・スキルで絞り込み" aria-label="装備検索" value={equipmentFilter} onChange={e => setEquipmentFilter(e.target.value)}/>
          {equipment(query.type).map((items, i) => {
            if (i === 0 && query.gogma) items = [gogmaWeapon(query.type, query.gogma)]
            const label = (item: Item) => i === 0 ? weaponLabel(query, item.name) : item.name
            const visible = items.filter(item => matchesItem({ ...item, name: label(item) }, equipmentFilter) || item.name === query.fixed[i])
            if (!visible.length) return null
            return <div key={i}>
            <label>{parts[i]}<select aria-label={parts[i] + 'の固定'} value={query.fixed[i] ?? ''} onChange={e => {
              const fixed = [...query.fixed]
              fixed[i] = e.target.value
              setQuery({ ...query, fixed, excluded: query.excluded.filter(name => name !== e.target.value) })
            }}><option value="">指定なし</option>{visible.map(item => <option key={item.name} value={item.name}>{label(item)}</option>)}</select></label>
            <details><summary>{parts[i]}の除外設定</summary>
            {visible.map(({ name }) => <label key={name}><input type="checkbox" disabled={query.fixed[i] === name} checked={query.excluded.includes(name)}
              onChange={e => setQuery({ ...query, excluded: e.target.checked ? [...query.excluded, name] : query.excluded.filter(n => n !== name) })}/>除外　{i === 0 ? weaponLabel(query, name) : name}</label>)}
            </details>
          </div>})}
        </details>
        <label>護石固定<select value={query.fixedCharm} onChange={e => setQuery({ ...query, fixedCharm: e.target.value })}>
          {query.fixedCharm && !owned.includes(query.fixedCharm) && <option value={query.fixedCharm}>未登録の護石</option>}
          <option value="">指定なし</option>{owned.map(id => <option key={id}>{id}</option>)}
        </select></label>
        <label><input type="checkbox" checked={query.onlyOwned} onChange={e => setQuery({ ...query, onlyOwned: e.target.checked })}/>登録済みの護石のみ</label>
        {!query.onlyOwned && !query.fixedCharm && Object.keys(query.extra).length > 0 &&
          <p className="goalHint">追加の達成数が増える未所持護石があれば、装備例と一緒に提案します。</p>}
        <label><input type="checkbox" checked={stock} onChange={e => setStock(e.target.checked)}/>所持装飾品のみ</label>
        <label><input type="checkbox" checked={fastSearch} onChange={e => setFastSearch(e.target.checked)}/>高速検索（上位200件）</label>
        {running ? <button className="primary" onClick={() => stop('検索を中止しました')}>中止</button> :
          <button className="primary" disabled={!store || busy || Boolean(query.fixedCharm && !owned.includes(query.fixedCharm))} onClick={search}>検索する</button>}
        {query.fixedCharm && !owned.includes(query.fixedCharm) && <p>固定する護石を選び直してください。</p>}
        <button disabled={!store || busy} onClick={() => saveItem('searches', { query, stock })}>条件を保存</button>
      </section>
      <section><h2>検索結果</h2><p role="status">{message || '必須スキルを選んで検索してください。'}</p>
        {suggestionCount > 0 && baseline && <>
          <div className="resultTabs" role="group" aria-label="検索結果の切り替え">
            <button aria-pressed={!showSuggestions} onClick={() => showPage(0, pageSize, false)}>装備構成 {resultCount} 件</button>
            <button aria-pressed={showSuggestions} onClick={() => showPage(0, pageSize, true)}>追加を伸ばせる護石 {suggestionCount} 件</button>
          </div>
          {showSuggestions && <div className="suggestionBase">
            <p>所持護石・護石なしで見つかった構成の最高達成数は追加 {baseline.result.bonus} / {Object.keys(baseline.query.extra).length} 件です。</p>
            <details><summary>比較元の構成を見る</summary><ExtraGoals {...baseline}/><Details build={baseline}/></details>
            {compare(baseline)}
          </div>}
        </>}
        {resultCount > 0 && <div className="pager">
          <label>表示件数<select value={pageSize} disabled={busy} onChange={e => {
            showPage(0, Number(e.target.value))
            update('settings', 'pageSize', e.target.value)
          }}>{[10, 20, 50].map(n => <option key={n} value={n}>{n}件</option>)}</select></label>
          {pageCount > 1 && <>
            <button disabled={!resultPage} onClick={() => showPage(resultPage - 1)}>前へ</button>
            <span>{resultPage + 1} / {pageCount}</span>
            <button disabled={resultPage + 1 >= pageCount} onClick={() => showPage(resultPage + 1)}>次へ</button>
          </>}
        </div>}
        {results.map((original, index) => {
          const id = resultPage * pageSize + index + (showSuggestions ? resultCount : 0)
          const added = additions[id] ?? []
          const build = { query: original.query, result: added.reduce(
            (result, jewel) => addJewel(result, original.query, jewel), original.result
          ) }
          const change = (items: Item[]) => setAdditions(previous => ({ ...previous, [id]: items }))
          return <article key={id}><h3>{build.result.charm ? charmLabel(build.result.charm) : '護石なし'}</h3>
            {original.gained && <p className="gain">
              {build.result.charm?.rule === '生産護石' ? '生産護石' : '鑑定護石'} · 新たに達成　
              {original.gained.map(name => name + ' ' + skillLabel(name, build.query.extra[name])).join('、')}
            </p>}
            <p>必須 {Object.keys(build.query.required).length} 件達成 · 追加 {build.result.bonus} / {Object.keys(build.query.extra).length}</p>
            <ExtraGoals {...build}/>
            <BuildMetrics {...build}/>
            <SlotSkills {...build} additions={added} onAdd={jewel => change([...added, jewel])}
              onUndo={() => change(added.slice(0, -1))} onReset={() => change([])}/>
            <details open={index === 0}><summary>装備とスキル</summary><Details build={build}/></details>
            <button disabled={busy} onClick={() => saveItem('builds', build)}>構成を保存</button>{compare(build)}
          </article>
        })}
      </section>
    </div>}
    {page === 1 && <div className="layout"><section><h2 id="charmEditor">所持護石</h2>
      <div className="resultTabs" role="group" aria-label="護石の登録方法">
        <button aria-pressed={!!draft} onClick={() => {
          if (!draft) setDraft(charmDraft(allCharms.find(c => charmLabel(c) === choice)))
        }}>手動入力（最大3スキル）</button>
        <button aria-pressed={!draft} onClick={() => setDraft(undefined)}>一覧から選択</button>
      </div>
      {draft ? <CharmFields draft={draft} onChange={setDraft}/> : <>
      <div className="charmFilter">
        {charmSkills.map((name, index) => <label key={index}>スキル{index + 1}
          <select value={name} onChange={e => {
            setCharmSkills(charmSkills.map((value, i) => i === index ? e.target.value : value))
            setChoice('')
          }}>
            <option value="">指定なし</option>
            {charmSkillChoices[index].map(skill => <option key={skill}>{skill}</option>)}
          </select>
        </label>)}
      </div>
      {matchingCharms.length > 500 && <p className="goalHint">鑑定護石はスキル1とスキル2を指定して絞り込めます。</p>}
      <select aria-label="護石" value={choice} onChange={e => setChoice(e.target.value)}>
        <option value="">{matchingCharms.length > 500 ? '生産護石を選択' : '護石を選択'}（{visibleCharms.length}件）</option>
        {choice && !visibleCharms.some(c => charmLabel(c) === choice) && <option value={choice}>{choice}</option>}
        {visibleCharms.map(charmLabel).map(id => <option key={id}>{id}</option>)}
      </select>
      </>}
      {manual && <p>{manual.spec}</p>}
      <input placeholder="名前（任意）" value={nickname} onChange={e => setNickname(e.target.value)}/>
      <button disabled={!store || busy || !spec} onClick={registerCharm}>{editing ? '更新' : '登録'}</button>
      {editing && <button onClick={clearCharm}>編集を中止</button>}
      <CharmImporter disabled={!store || busy} onImport={rows => save(db => db.addCharms(Object.fromEntries(
        rows.map(row => [crypto.randomUUID(), JSON.stringify(row)])
      )), rows.length + ' 件の護石を登録しました')}/>
      <h3>登録済みの護石</h3>
      <input placeholder="スキル・名前で検索" value={filter} onChange={e => setFilter(e.target.value)}/>
      {inventory.filter(item => (item.spec + item.nickname).includes(filter)).map(item =>
        <article key={item.id}><b>{item.nickname}</b><p>{item.spec}</p>
          <button onClick={() => {
            setEditing(item.id)
            const custom = importedCharm(item.record)
            setDraft(custom ? charmDraft(custom) : undefined)
            setChoice(custom ? '' : item.spec)
            setNickname(item.nickname)
            setFilter('')
            setCharmSkills(['', ''])
            document.getElementById('charmEditor')?.scrollIntoView()
          }}>編集</button>
          <button disabled={busy} onClick={() => update('charms', crypto.randomUUID(),
            JSON.stringify(item.record))}>複製</button>
          <button disabled={busy} onClick={() => {
            if (editing === item.id) clearCharm()
            update('charms', item.id)
          }}>削除</button>
        </article>
      )}
    </section><section><h2>所持装飾品</h2>
      <input type="search" aria-label="装飾品検索" placeholder="装飾品名・スキルで絞り込み" value={jewelFilter} onChange={e => setJewelFilter(e.target.value)}/>
      {jewels.filter(jewel => matchesItem(jewel, jewelFilter)).map(jewel => <article key={jewel.name}><b>{jewel.name}　{slotLabel(jewel.slots)}</b><SkillList skills={jewel.skills}/>
        <label>所持数<input type="number" min={0} max={999} key={data.decorations[jewel.name]} defaultValue={data.decorations[jewel.name] ?? 0}
          disabled={!store || busy} onBlur={e => {
            const count = e.target.valueAsNumber
            if (count === Number(data.decorations[jewel.name] ?? 0)) return
            if (Number.isInteger(count) && count >= 0 && count <= 999) update('decorations', jewel.name, count ? String(count) : undefined)
            else e.target.value = data.decorations[jewel.name] ?? '0'
          }}/></label>
      </article>)}
    </section></div>}
    {page === 2 && <section><h2>保存済みの条件と構成</h2>
      {Object.entries(data.searches).map(([name, json]) =>
        <article key={name}><h3>{name}</h3>
          <button onClick={() => {
            const saved = JSON.parse(json)
            stop('')
            setQuery({ limitBreak: true, ...saved.query })
            setStock(saved.stock)
            setSkillFilter('')
            setPage(0)
          }}>条件を読み込む</button>
          <button disabled={busy} onClick={() => update('searches', name)}>削除</button>
        </article>
      )}
      {savedBuilds.map(({ name, build }) =>
        <article key={'build-' + name}><h3>{name}</h3>
          <BuildMetrics {...build}/><Details build={build}/>
          {compare(build)}
          <button disabled={busy} onClick={() => update('builds', name)}>削除</button>
        </article>
      )}
    </section>}
    {page === 3 && <section><h2>バックアップと復元</h2>
      <p>保存先　{store?.name}　{store?.persistent ? '永続化許可済み' : '永続化未確認'}</p>
      <p>最終出力　{data.settings.backupAt ? new Date(data.settings.backupAt).toLocaleString('ja-JP') : '未出力'}</p>
      <p>サイトデータを消す前に、ファイルを別の場所に保管してください。</p>
      <button disabled={!store || busy} onClick={() => download(false)}>SQLiteを出力</button>
      <button disabled={!store || busy} onClick={() => download(true)}>JSONを出力</button>
      <h3>ファイルから復元</h3>
      <input type="file" accept=".db,.json,.sqlite" disabled={!store || busy} onChange={e => {
        const file = e.target.files?.[0]
        if (file) restore(file)
        e.target.value = ''
      }}/>
      <button disabled={!store || busy} onClick={() => restore(undefined, true)}>前回の復元・初期化を取り消す</button>
      <button disabled={!store || busy} onClick={() => restore()}>データ初期化</button>
    </section>}
    {page === 4 && <section><h2>ゲームデータ</h2>
      <p>調査対象 Ver.1.043.00.00　資料照合日 2026-12-30</p>
      <p>固定性能の武器{weaponCount}点、防具{armorCount}点、装飾品{jewels.length}点、生産護石{allCharms.length - charms.length}点、鑑定護石のレア7・8（C＋G）{charms.length}種を収録。対象ブラウザはChromeとSafariです。実機照合、可変武器、特殊発動条件には未確認の範囲があります。</p>
      <p>防具一覧は強化前の枠を表示します。検索では上位レア5・6の限界突破後の枠を標準で使用します。<a href="https://gamewith.jp/mhwilds/536246">限界突破のスロット増加表</a></p>
      <p>属性耐性と物理攻撃期待値の参照資料　<a href="https://wilds.mhdb.io/ja/armor">防具</a> · <a href="https://wilds.mhdb.io/ja/weapons">武器</a> · <a href="https://wilds.mhdb.io/ja/skills">スキル</a> · <a href="https://hyperwiki.jp/gamedb/mhwilds-attack-crit/">会心補正</a> · <a href="https://gamepedia.jp/mh-wilds/skill/11784">根性【果敢】</a></p>
      <p>出典　<a href="https://github.com/EXXXI/WildsSim">WildsSim</a> · <a href="https://docs.wilds.mhdb.io/">MHDB</a> · <a href="https://gamerch.com/mhwilds/937094">抽選表</a> · <a href="https://mhwilds.wiki-db.com/sim/">MH Wildsスキルシミュ(泣)</a></p>
      <p>非公式のファンツールです。</p>
      {['防具', ...types].map(type => <details key={type}><summary>{type}</summary>
        {(type === '防具' ? equipment(types[0]).slice(1).flat() : equipment(type)[0]).map(item => <article key={item.name}>{item.name}　{slotLabel(item.slots)}<SkillList skills={item.skills}/>{item.sets?.join(' / ')}</article>)}
      </details>)}
    </section>}
  </main>
}

createRoot(document.getElementById('root')!).render(<App/>)
