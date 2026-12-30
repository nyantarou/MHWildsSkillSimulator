import { search } from '../src/search.ts'

const base = { type: '大剣', required: {}, extra: {}, fixed: [], excluded: [], owned: [], fixedCharm: '', onlyOwned: false }
const cases = [
  ['初期条件', { ...base, required: { 攻撃: 5, ランナー: 3 }, extra: { 気絶耐性: 3 } }],
  ['武器技能', { ...base, required: { 見切り: 5, 攻撃: 4 }, extra: { 超会心: 3 } }],
  ['シリーズ', { ...base, required: { 黒蝕竜の力: 2, 弱点特効: 5 }, extra: { 挑戦者: 5 } }]
]
for (const [name, query] of cases) {
  for (const limit of process.argv.includes('--full') ? [200, Infinity] : [200]) {
    const start = performance.now()
    const result = search(query, undefined, 1000000, limit)
    console.log(JSON.stringify({ name, mode: String(limit), ms: Math.round(performance.now() - start),
      count: result.results.length, visits: result.visits, incomplete: result.incomplete }))
  }
}
