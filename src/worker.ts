import { search, type Query, type Result } from './search'

let results: Result[] = []
type Request = { query?: Query; page: number; size: number }
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { query, page, size } = data
  if (query) {
    const result = search(query, count => self.postMessage(count))
    results = result.results
    self.postMessage({ count: results.length, reverse: result.reverse, incomplete: result.incomplete })
  }
  self.postMessage({ page, results: results.slice(page * size, (page + 1) * size) })
}
