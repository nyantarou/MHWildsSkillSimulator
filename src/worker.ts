import { search, type Query, type Result, type CharmSuggestion } from './search'

let results: Result[] = []
let suggestions: CharmSuggestion[] = []
type Request = { query?: Query; page: number; size: number; resultLimit?: number; suggestions?: boolean }
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { query, page, size } = data
  if (query) {
    const result = search(query, count => self.postMessage(count), 1000000, data.resultLimit ?? Infinity)
    results = result.results
    suggestions = result.suggestions
    self.postMessage({ count: results.length, reverse: result.reverse, incomplete: result.incomplete,
      limited: result.limited, suggestionCount: suggestions.length, baseline: result.baseline })
  }
  const start = page * size
  const entries = data.suggestions ? suggestions.slice(start, start + size) :
    results.slice(start, start + size).map(result => ({ result }))
  self.postMessage({ page, entries, suggestions: Boolean(data.suggestions) })
}
