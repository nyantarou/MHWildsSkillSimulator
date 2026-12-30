import { useState, useRef, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { charmLabel, charmSpec, charms, equipment, jewels, limits, parts, slotLabel, types, type Skills } from './catalog'
import { openStore } from './storage'
import { empty, type Records, type Table } from './db'
import type { Query, Result } from './search'
import './style.css'

const pages = ['装備検索', '所持品', '保存済み', 'バックアップ', 'データ情報']
const defaults: Query = {
  type: types[0], required: { 攻撃: 5, ランナー: 3 }, extra: { 気絶耐性: 3 },
  fixed: [], excluded: [], owned: [], fixedCharm: '', onlyOwned: false
}
type Build = { result: Result; query: Query }
type Store = Awaited<ReturnType<typeof openStore>>
const storePromise = openStore()

function SkillList({ skills }: { skills: Skills }) {
  return <div className="skills">{Object.entries(skills).map(([name, level]) =>
    <span key={name}>{name} <b>Lv{level}</b></span>
  )}</div>
}

function Details({ build }: { build: Build }) {
  const { result, query } = build
  return <>
    <dl>{result.gear.map((item, i) => <div key={item.name}><dt>{parts[i]}</dt><dd>{item.name}</dd></div>)}
      <div><dt>護石</dt><dd>{result.charm ? charmLabel(result.charm) : 'なし'}</dd></div>
      <div><dt>装飾品</dt><dd>{Object.entries(result.used).map(([n, count]) => n + ' ×' + count).join('、') || 'なし'}</dd></div>
    </dl>
    <h3>発動スキル</h3><SkillList skills={result.skills}/>
    {Object.entries(query.extra).map(([name, level]) =>
      <p key={name}>{(result.skills[name] ?? 0) >= level ? '達成' : '未達'}　{name} Lv{result.skills[name] ?? 0} / 目標 {level}</p>
    )}
  </>
}

function App() {
  const [page, setPage] = useState(0)
  const [store, setStore] = useState<Store>()
  const [data, setData] = useState<Records>(empty)
  const [status, setStatus] = useState('データを読み込んでいます')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState(defaults)
  const [stock, setStock] = useState(false)
  const [filter, setFilter] = useState('')
  const [choice, setChoice] = useState('')
  const [editing, setEditing] = useState('')
  const [nickname, setNickname] = useState('')
  const [results, setResults] = useState<Build[]>([])
  const [message, setMessage] = useState('')
  const [all, setAll] = useState(false)
  const [selected, setSelected] = useState<Build[]>([])
  const worker = useRef<Worker | null>(null)
  const [running, setRunning] = useState(false)
  const inventory = Object.entries(data.charms).map(([id, value]) => ({
    id, spec: charmSpec(id, value), nickname: JSON.parse(value).nickname
  }))
  const owned = [...new Set(inventory.map(item => item.spec))]
  const savedBuilds = useMemo(() => Object.entries(data.builds).map(([name, json]) => ({
    name, build: JSON.parse(json) as Build
  })), [data.builds])
  useEffect(() => {
    storePromise.then(db => {
      setStore(db)
      setData(db.initial)
      setStatus('')
    }).catch(() => setStatus('DBを開けません。ブラウザの保存設定とデータの整合性を確認してください。'))
    return () => worker.current?.terminate()
  }, [])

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
    setNickname('')
  }

  async function registerCharm() {
    const id = editing || crypto.randomUUID()
    const value = JSON.stringify({ spec: choice, nickname })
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
    setRunning(false)
    setMessage(text)
  }
  function search() {
    const request = {
      ...query, owned, stock: stock ? Object.fromEntries(Object.entries(data.decorations).map(([k, v]) => [k, Number(v)])) : undefined
    }
    const task = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.current = task
    setResults([])
    setAll(false)
    setRunning(true)
    setMessage('検索中…')
    task.onerror = () => stop('検索に失敗しました')
    task.onmessage = ({ data }) => {
      if (typeof data === 'number') {
        setMessage('検索中… ' + data.toLocaleString() + ' 回の探索')
        return
      }
      setResults(data.results.map((result: Result) => ({ result, query: request })))
      const label = data.reverse ? '入手候補の護石' : '装備構成'
      stop(label + ' ' + data.results.length + ' 件' + (data.incomplete ? '・探索上限に達しました。結果は一部です。' : ''))
    }
    task.postMessage(request)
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
      setResults([])
      setSelected([])
      setQuery(defaults)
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
    <aside>検証版　大剣・チャージアックスのホープ武器、防具と鑑定護石36種が対象です。<button onClick={() => setPage(4)}>収録範囲</button></aside>
    {status && <p role="status">{status}</p>}
    {selected.length > 0 && <section><h2>装備比較</h2><div className="comparison">{selected.map((item, i) =>
      <article key={i}><Details build={item}/>{compare(item)}</article>
    )}</div></section>}
    {page === 0 && <div className="layout">
      <section><h2>検索条件</h2>
        <label>武器種<select value={query.type} onChange={e => setQuery({ ...query, type: e.target.value, fixed: [] })}>
          {types.map(type => <option key={type}>{type}</option>)}
        </select></label>
        <div className="row"><b>スキル</b><b>必須</b><b>追加</b></div>
        {Object.entries(limits).map(([name, max]) => <div className="row" key={name}>{name}
          {(['required', 'extra'] as const).map(group =>
            <select key={group} aria-label={name + (group === 'required' ? ' 必須' : ' 追加')}
              value={query[group][name] ?? 0} onChange={e => target(group, name, +e.target.value)}>
              <option value={0}>―</option>
              {Array.from({ length: max }, (_, i) => <option value={i + 1} key={i}>Lv{i + 1}</option>)}
            </select>
          )}
        </div>)}
        <details><summary>装備の固定・除外</summary>
          {equipment(query.type).map((items, i) => <div key={i}>
            <label>{parts[i]}<select value={query.fixed[i] ?? ''} onChange={e => {
              const fixed = [...query.fixed]
              fixed[i] = e.target.value
              setQuery({ ...query, fixed })
            }}><option value="">指定なし</option>{items.map(item => <option key={item.name}>{item.name}</option>)}</select></label>
            {items.map(({ name }) => <label key={name}><input type="checkbox" checked={query.excluded.includes(name)}
              onChange={e => setQuery({ ...query, excluded: e.target.checked ? [...query.excluded, name] : query.excluded.filter(n => n !== name) })}/>除外　{name}</label>)}
          </div>)}
        </details>
        <label>護石固定<select value={query.fixedCharm} onChange={e => setQuery({ ...query, fixedCharm: e.target.value })}>
          <option value="">指定なし</option>{owned.map(id => <option key={id}>{id}</option>)}
        </select></label>
        <label><input type="checkbox" checked={query.onlyOwned} onChange={e => setQuery({ ...query, onlyOwned: e.target.checked })}/>登録済みの護石のみ</label>
        <label><input type="checkbox" checked={stock} onChange={e => setStock(e.target.checked)}/>所持装飾品のみ</label>
        {running ? <button className="primary" onClick={() => stop('検索を中止しました')}>中止</button> :
          <button className="primary" disabled={!store || busy} onClick={search}>検索する</button>}
        <button disabled={!store || busy} onClick={() => saveItem('searches', { query, stock })}>条件を保存</button>
      </section>
      <section><h2>検索結果</h2><p role="status">{message || '必須スキルを選んで検索してください。'}</p>
        {results.length > 10 && <button onClick={() => setAll(!all)}>{all ? '上位10件' : '全件を表示'}</button>}
        {results.slice(0, all ? undefined : 10).map((build, index) =>
          <article key={index}><h3>{build.result.charm ? charmLabel(build.result.charm) : '護石なし'}</h3>
            <p>必須 {Object.keys(build.query.required).length} 件達成 · 追加 {build.result.bonus} / {Object.keys(build.query.extra).length}</p>
            <details open={index === 0}><summary>装備とスキル</summary><Details build={build}/></details>
            <button disabled={busy} onClick={() => saveItem('builds', build)}>構成を保存</button>{compare(build)}
          </article>
        )}
      </section>
    </div>}
    {page === 1 && <div className="layout"><section><h2>所持護石</h2>
      <input placeholder="スキル・名前で検索" value={filter} onChange={e => setFilter(e.target.value)}/>
      <select aria-label="護石" value={choice} onChange={e => setChoice(e.target.value)}>
        <option value="">護石を選択</option>
        {charms.map(charmLabel).filter(id => id.includes(filter)).map(id => <option key={id}>{id}</option>)}
      </select>
      <input placeholder="名前（任意）" value={nickname} onChange={e => setNickname(e.target.value)}/>
      <button disabled={!store || busy || !choice} onClick={registerCharm}>{editing ? '更新' : '登録'}</button>
      {editing && <button onClick={clearCharm}>編集を中止</button>}
      {inventory.filter(item => (item.spec + item.nickname).includes(filter)).map(item =>
        <article key={item.id}><b>{item.nickname}</b><p>{item.spec}</p>
          <button onClick={() => {
            setEditing(item.id)
            setChoice(item.spec)
            setNickname(item.nickname)
            setFilter('')
          }}>編集</button>
          <button disabled={busy} onClick={() => update('charms', crypto.randomUUID(),
            JSON.stringify({ spec: item.spec, nickname: item.nickname }))}>複製</button>
          <button disabled={busy} onClick={() => {
            if (editing === item.id) clearCharm()
            update('charms', item.id)
          }}>削除</button>
        </article>
      )}
    </section><section><h2>所持装飾品</h2>
      {jewels.map(jewel => <article key={jewel.name}><b>{jewel.name}　{slotLabel(jewel.slots)}</b><SkillList skills={jewel.skills}/>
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
            setResults([])
            setQuery(saved.query)
            setStock(saved.stock)
            setPage(0)
          }}>条件を読み込む</button>
          <button disabled={busy} onClick={() => update('searches', name)}>削除</button>
        </article>
      )}
      {savedBuilds.map(({ name, build }) =>
        <article key={'build-' + name}><h3>{name}</h3>
          <Details build={build}/>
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
      <p>ホープ武器10点、防具10点、装飾品7点、鑑定護石のレア7・8（C＋G）の一部を収録。最新版の実機照合、他の装備や特殊発動条件は未確認です。</p>
      <p>出典　<a href="https://github.com/EXXXI/WildsSim">WildsSim</a> · <a href="https://docs.wilds.mhdb.io/">MHDB</a> · <a href="https://gamerch.com/mhwilds/937094">抽選表</a> · <a href="https://mhwilds.wiki-db.com/sim/">MH Wildsスキルシミュ(泣)</a></p>
      <p>非公式のファンツールです。</p>
      {types.map(type => <details key={type}><summary>{type}と防具</summary>
        {equipment(type).flat().map(item => <article key={item.name}>{item.name}　{slotLabel(item.slots)}<SkillList skills={item.skills}/></article>)}
      </details>)}
    </section>}
  </main>
}

createRoot(document.getElementById('root')!).render(<App/>)
