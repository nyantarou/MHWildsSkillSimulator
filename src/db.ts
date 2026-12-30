import type { Database, SqlJsStatic } from 'sql.js'
import { charms, charmLabel, charmSpec, jewels, types, limits } from './catalog.ts'

export const tables = ['charms', 'decorations', 'builds', 'searches', 'settings'] as const
export type Table = typeof tables[number]
export type Records = Record<Table, Record<string, string>>
export const empty = (): Records => ({ charms: {}, decorations: {}, builds: {}, searches: {}, settings: {} })

const schema = tables.map(name =>
  `CREATE TABLE ${name} (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL)`
)
const version = 1

function validQuery(query: any) {
  return query && types.includes(query.type) && typeof query.onlyOwned === 'boolean' &&
    typeof query.fixedCharm === 'string' &&
    [query.fixed, query.excluded, query.owned].every(list =>
      Array.isArray(list) && list.every(item => item === null || typeof item === 'string')
    ) && [query.required, query.extra].every(skills =>
      skills && typeof skills === 'object' && !Array.isArray(skills) &&
      Object.entries(skills).every(([name, level]) =>
        typeof level === 'number' && Number.isInteger(level) && level > 0 && level <= limits[name]
      )
    )
}

export function encode(sql: SqlJsStatic, records: Records) {
  validate(records)
  const db = new sql.Database()
  try {
    db.run('BEGIN')
    db.run('PRAGMA user_version = 1')
    for (const [index, name] of tables.entries()) {
      db.run(schema[index])
      for (const [id, data] of Object.entries(records[name])) {
        db.run(`INSERT INTO ${name} VALUES (?, ?)`, [id, data])
      }
    }
    db.run('COMMIT')
    return db.export()
  } finally {
    db.close()
  }
}

function validate(value: unknown): Records {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== tables.length) {
    throw new Error('バックアップの形式が異なります')
  }
  const records = value as Records
  for (const name of tables) {
    const rows = records[name]
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) throw new Error('テーブルが不正です')
    for (const [id, data] of Object.entries(rows)) {
      if (!id || typeof data !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(id)) {
        throw new Error('レコードが不正です')
      }
      if (name === 'settings') {
        if (id === 'pageSize' && ['10', '20', '50'].includes(data)) continue
        if (id !== 'backupAt' || !Number.isFinite(Date.parse(data))) throw new Error('設定が不正です')
      } else if (name === 'decorations') {
        if (!jewels.some(j => j.name === id) || !Number.isSafeInteger(Number(data)) || Number(data) < 1) {
          throw new Error('装飾品のデータが不正です')
        }
      } else {
        const item = JSON.parse(data)
        if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('保存データが不正です')
        if (name === 'charms' && (!charms.some(c => charmLabel(c) === charmSpec(id, data)) || typeof item.nickname !== 'string')) {
          throw new Error('護石のデータが不正です')
        }
        if (name === 'searches' && (!validQuery(item.query) || typeof item.stock !== 'boolean')) {
          throw new Error('検索条件が不正です')
        }
        if (name === 'builds' && (!validQuery(item.query) || !Array.isArray(item.result?.gear) ||
          item.result.gear.length !== 6 || !item.result.gear.every((gear: any) => typeof gear?.name === 'string') ||
          !item.result.skills || !item.result.used || (item.result.charm && !Array.isArray(item.result.charm.slots)))) {
          throw new Error('装備構成が不正です')
        }
      }
    }
  }
  return records
}

export function fromJSON(text: string) {
  const backup = JSON.parse(text)
  if (backup.version !== version) throw new Error('未対応のバックアップ版です')
  return validate(backup.records)
}

export function toJSON(records: Records) {
  return JSON.stringify({ version, records }, null, 2)
}

function check(db: Database) {
  db.run('PRAGMA trusted_schema = OFF')
  const objects = db.exec("SELECT sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'")[0]?.values ?? []
  const definitions = objects.map(row => row[0])
  if (definitions.length !== schema.length || !schema.every(sql => definitions.includes(sql))) {
    throw new Error('DBの構造が異なります')
  }
  const result = db.exec('PRAGMA integrity_check')[0].values
  if (result.length !== 1 || result[0][0] !== 'ok') throw new Error('DBの整合性エラー')
  const current = db.exec('PRAGMA user_version')[0].values[0][0]
  if (current === 0) db.run('PRAGMA user_version = 1')
  else if (current !== version) throw new Error('未対応のDB版です')
}

export function decode(sql: SqlJsStatic, bytes: Uint8Array) {
  const db = new sql.Database(bytes)
  try {
    check(db)
    const records = empty()
    for (const name of tables) {
      const rows = db.exec(`SELECT id, data FROM ${name}`)[0]?.values ?? []
      records[name] = Object.fromEntries(rows)
    }
    return validate(records)
  } finally {
    db.close()
  }
}
