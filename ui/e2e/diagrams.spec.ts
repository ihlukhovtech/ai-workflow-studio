import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

/**
 * Every Mermaid block in docs/scenarios/ is drawn by the Mermaid of ui/ in a real browser.
 * ui/src/scenarios.test.ts checks which diagram types a screen file has; only a browser can draw them.
 */

const DIR = join(import.meta.dirname, '../../docs/scenarios')
const BLOCK = /^```mermaid\n([\s\S]*?)^```/gm

const blocks = readdirSync(DIR)
  .filter((f) => f.endsWith('.md'))
  .sort()
  .flatMap((file) => [...readFileSync(join(DIR, file), 'utf8').matchAll(BLOCK)].map((m, i) => ({ file, n: i + 1, code: m[1] })))

declare global {
  interface Window {
    drawMermaid: (code: string) => Promise<string>
  }
}

test('docs/scenarios has Mermaid blocks', () => {
  expect(blocks.length).toBeGreaterThan(0)
})

for (const { file, n, code } of blocks) {
  const kind = code.trimStart().split(/\s/, 1)[0]
  test(`${file} diagram ${n} (${kind}) is drawn`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/e2e/mermaid.html')
    await page.waitForFunction(() => typeof window.drawMermaid === 'function')
    const svg = await page.evaluate((c) => window.drawMermaid(c), code)
    expect(svg).toContain('<svg')
    expect(svg).not.toMatch(/Syntax error/i)
    expect(errors).toEqual([])
  })
}
