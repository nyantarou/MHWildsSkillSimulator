import { search, type Query } from './search'

self.onmessage = (event: MessageEvent<Query>) => {
  const result = search(event.data, count => self.postMessage(count))
  self.postMessage(result)
}
