import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm.wasm?url'
import { decode, empty, encode, fromJSON, toJSON, type Records, type Table } from './db'

const filename = 'monster-hunter.db'
const previous = 'before-restore.db'
const namespace = 'MHWildsSkillSimulator'

async function indexedStore() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(namespace, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return {
    name: 'IndexedDB',
    read(key: string) {
      return new Promise<Uint8Array | undefined>((resolve, reject) => {
        const request = db.transaction('files').objectStore('files').get(key)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    },
    write(key: string, bytes: Uint8Array) {
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        tx.objectStore('files').put(bytes, key)
      })
    }
  }
}

async function storage() {
  if (!navigator.storage?.getDirectory || !globalThis.FileSystemFileHandle?.prototype.createWritable) {
    return indexedStore()
  }
  const root = await navigator.storage.getDirectory()
  const dir = await root.getDirectoryHandle(namespace, { create: true })
  // 既存DBがある場合は保存先を切り替えず、書き込み失敗を呼び出し元に返す。
  let existing = false
  try {
    await dir.getFileHandle(filename)
    existing = true
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error
  }
  if (!existing) {
    const fallback = await indexedStore()
    if (await fallback.read(filename)) return fallback
    const probe = 'probe-' + crypto.randomUUID()
    try {
      const handle = await dir.getFileHandle(probe, { create: true })
      const stream = await handle.createWritable()
      await stream.write(new Uint8Array([1]))
      await stream.close()
    } catch {
      return fallback
    } finally {
      await dir.removeEntry(probe).catch(() => {})
    }
  }
  return {
    name: 'OPFS',
    async read(key: string) {
      try {
        const handle = await dir.getFileHandle(key)
        return new Uint8Array(await (await handle.getFile()).arrayBuffer())
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') return undefined
        throw error
      }
    },
    async write(key: string, bytes: Uint8Array) {
      const handle = await dir.getFileHandle(key, { create: true })
      const stream = await handle.createWritable()
      try {
        await stream.write(Uint8Array.from(bytes))
        await stream.close()
      } catch (error) {
        await stream.abort().catch(() => {})
        throw error
      }
    }
  }
}

export async function openStore() {
  const sql = await initSqlJs({ locateFile: () => wasm })
  const files = await storage()
  const locked = <T>(task: () => Promise<T>) => navigator.locks.request(namespace, task)
  async function read() {
    const bytes = await files.read(filename)
    return bytes ? decode(sql, bytes) : empty()
  }
  const initial = await locked(async () => {
    const records = await read()
    if (!await files.read(filename)) await files.write(filename, encode(sql, records))
    return records
  })
  const persistent = await navigator.storage?.persist?.().catch(() => false)
  return {
    initial, persistent, name: files.name,
    async update(table: Table, id: string, value?: string) {
      return locked(async () => {
        const records = await read()
        if (value) records[table][id] = value
        else delete records[table][id]
        await files.write(filename, encode(sql, records))
        return records
      })
    },
    async addCharms(values: Record<string, string>) {
      return locked(async () => {
        const records = await read()
        Object.assign(records.charms, values)
        await files.write(filename, encode(sql, records))
        return records
      })
    },
    async backup(json: boolean) {
      return locked(async () => {
        const records = await read()
        records.settings.backupAt = new Date().toISOString()
        const bytes = encode(sql, records)
        await files.write(filename, bytes)
        return { records, content: json ? toJSON(records) : Uint8Array.from(bytes).buffer }
      })
    },
    async replace(file?: File, undo = false) {
      return locked(async () => {
        const original = await files.read(filename)
        if (!original) throw new Error('現在のDBが見つかりません')
        let records: Records
        if (undo) {
          const saved = await files.read(previous)
          if (!saved) throw new Error('復元前のデータがありません')
          records = decode(sql, saved)
        } else if (!file) {
          records = empty()
        } else if (file.name.toLowerCase().endsWith('.json')) {
          records = fromJSON(await file.text())
        } else {
          records = decode(sql, new Uint8Array(await file.arrayBuffer()))
        }
        const bytes = encode(sql, records)
        await files.write(previous, original)
        await files.write(filename, bytes)
        return records
      })
    }
  }
}
