import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const address = server.httpServer.address()
const url = 'http://127.0.0.1:' + address.port
const profile = await mkdtemp(join(tmpdir(), 'wilds-test-'))
let context
async function launch() {
  const engine = process.env.TEST_WEBKIT ? webkit : chromium
  context = await engine.launchPersistentContext(profile, {
    ...(process.env.TEST_WEBKIT ? {} : { channel: process.env.BROWSER_CHANNEL || 'chrome' }),
    viewport: { width: 390, height: 844 }
  })
  const page = context.pages()[0]
  if (process.env.TEST_IDB) {
    await page.addInitScript(() => Object.defineProperty(StorageManager.prototype, 'getDirectory', { value: undefined }))
  }
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => console.error(error.message))
  page.on('console', event => { if (event.type() === 'error') console.error(event.text()) })
  await page.goto(url)
  await page.getByRole('button', { name: '検索する' }).waitFor()
  await page.locator('button.primary:enabled').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  return page
}

try {
  let page = await launch()
  const gogma = page.getByLabel('巨戟アーティア武器を使用')
  assert.ok(await gogma.isChecked())
  await page.getByLabel('武器種').selectOption('スラッシュアックス')
  await page.getByLabel('武器のシリーズスキル').selectOption('闢獣の力')
  await page.getByLabel('武器のグループスキル').selectOption('毛皮の昂揚')
  await gogma.uncheck()
  await gogma.check()
  await page.reload()
  assert.ok(await gogma.isChecked())
  assert.equal(await page.getByLabel('武器種').inputValue(), 'スラッシュアックス')
  assert.equal(await page.getByLabel('武器のシリーズスキル').inputValue(), '闢獣の力')
  assert.equal(await page.getByLabel('武器のグループスキル').inputValue(), '毛皮の昂揚')
  await gogma.uncheck()
  await page.getByLabel('武器種').selectOption('大剣')
  const weapon = page.getByRole('group', { name: '武器スキル', exact: true })
  const armor = page.getByRole('group', { name: '防具スキル', exact: true })
  assert.equal(await weapon.getByLabel('見切り 必須').count(), 1)
  assert.equal(await armor.getByLabel('力の解放 必須').count(), 1)
  assert.equal(await weapon.getByLabel('力の解放 必須').count(), 0)
  await page.getByLabel('スキル検索').fill('防具スキル')
  assert.equal(await weapon.count(), 0)
  assert.equal(await armor.getByLabel('気絶耐性 追加').inputValue(), '3')
  await page.getByText('選択スキルをリセット').click()
  await page.getByLabel('スキル検索').fill('攻撃・会心')
  await page.getByLabel('見切り 必須').selectOption('5')
  await page.getByLabel('スキル検索').fill('')
  await page.getByText('装備の固定・除外').click()
  await page.getByLabel('装備検索').fill('ザンシュトウ')
  assert.equal(await page.getByLabel('武器の固定', { exact: true }).locator('option').count(), 4)
  await page.getByLabel('装備検索').fill('')
  await page.getByLabel('武器の固定').selectOption('ホープブレイドⅢ')
  await page.getByText('装備の固定・除外').click()
  await page.getByText('検索する').click()
  await page.getByText(/入手候補の護石 .*件/).waitFor({ timeout: 60000 })
  await page.getByText('次へ', { exact: true }).click()
  await page.locator('.pager').getByText(/^2 \/ /).waitFor()
  await page.getByText('前へ', { exact: true }).click()
  await page.locator('.pager').getByText(/^1 \/ /).waitFor()
  await page.getByLabel('見切り 必須').selectOption('0')
  await page.getByText('検索する').click()
  await page.getByText('護石なし', { exact: true }).first().waitFor()
  await page.getByText('発動スキル', { exact: true }).first().waitFor()
  await page.getByLabel('表示件数').selectOption('20')
  await page.getByText('保存しました', { exact: true }).waitFor()
  await page.getByText('所持品', { exact: true }).click()
  await page.getByLabel('装飾品検索').fill('研磨・達人珠')
  await page.getByText(/研磨・達人珠【３】/).waitFor()
  await page.getByLabel('スキル1').selectOption('攻撃')
  await page.getByLabel('スキル2').selectOption('体術')
  assert.equal(await page.getByLabel('護石', { exact: true }).locator('option').count(), 7)
  await page.getByLabel('護石', { exact: true }).selectOption({ index: 1 })
  await page.getByPlaceholder('名前（任意）').fill('テスト護石')
  await page.getByText('登録', { exact: true }).click()
  await page.getByText('保存しました', { exact: true }).waitFor()
  await context.close()
  page = await launch()
  await page.getByText('検索する').click()
  await page.getByLabel('表示件数').waitFor()
  await page.getByText('発動スキル', { exact: true }).first().waitFor()
  assert.equal(await page.getByLabel('表示件数').inputValue(), '20')
  await page.getByText('所持品', { exact: true }).click()
  await page.getByText('テスト護石', { exact: true }).waitFor()
  await page.getByText('複製', { exact: true }).click()
  await page.getByText('テスト護石', { exact: true }).nth(1).waitFor()
  await page.getByText('削除', { exact: true }).last().click()
  await page.getByText('テスト護石', { exact: true }).nth(1).waitFor({ state: 'hidden' })
  await page.getByText('バックアップ', { exact: true }).click()
  await page.getByText(process.env.TEST_IDB ? /保存先　IndexedDB/ : /保存先　(OPFS|IndexedDB)/).waitFor()
  page.on('dialog', dialog => dialog.accept())
  for (const format of ['SQLite', 'JSON']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByText(format + 'を出力').click()
    ])
    const path = join(profile, download.suggestedFilename())
    await download.saveAs(path)
    await page.getByText('データ初期化').click()
    await page.getByText('未出力').waitFor()
    await page.locator('input[type=file]').setInputFiles(path)
    await page.getByText('未出力').waitFor({ state: 'hidden' })
    await page.getByText('所持品', { exact: true }).click()
    await page.getByText('テスト護石', { exact: true }).waitFor()
    await page.getByText('バックアップ', { exact: true }).click()
  }
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.db', mimeType: 'application/octet-stream', buffer: Buffer.from('bad') })
  await page.getByText(/保存・復元に失敗/).waitFor()
  await page.getByText('所持品', { exact: true }).click()
  await page.getByText('テスト護石', { exact: true }).waitFor()
  console.log('検索、再起動、SQLite・JSON復元、破損ファイル拒否を確認')
} finally {
  await context?.close()
  server.httpServer.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
