import { expect, test, type Page } from '@playwright/test'

/**
 * The Workflow screen on the real backend, PostgreSQL and the real LikeC4 maps (WORKFLOW-S1, WORKFLOW-S2, WORKFLOW-S3):
 * open it from the menu → click a block on a map → pick a suggestion.
 * The screen test (src/flow/WorkflowScreen.test.tsx) replaces the maps with a list of buttons, so only this test sees
 * a map that is not drawn. Every block here is looked up inside the drawn map, never in the lists around it.
 */

const map = (page: Page, name: 'Now' | 'Draft') => page.getByRole('region', { name, exact: true })
const blocks = (page: Page, name: 'Now' | 'Draft') => map(page, name).locator('.react-flow__node')
const arrows = (page: Page, name: 'Now' | 'Draft') => map(page, name).locator('.react-flow__edge')
/** What a person reads on the blocks: name, number, note. */
const read = { useInnerText: true }

const NOW = ['fix-bug 4 calls last 5 Jan', 'acme:lint 1 call last 4 Jan', 'notes 1 call last 3 Jan', 'review 2 calls last 5 Jan']

test('WORKFLOW-S1 WORKFLOW-S2 WORKFLOW-S3 the maps are drawn, a block opens its numbers, an edit changes only the draft', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Workflow', exact: true }).click()

  // WORKFLOW-S1: both maps are drawn with the skills from the logs. The hook is only in the list below.
  for (const name of ['Now', 'Draft'] as const) {
    await expect(blocks(page, name)).toHaveText(NOW, read)
    for (const block of await blocks(page, name).all()) await expect(block).toBeVisible()
    await expect(arrows(page, name)).toHaveCount(2)
  }
  await expect(page.getByRole('region', { name: 'Not on the map' }).getByRole('button')).toHaveText(['made-up.py1 error'])

  // WORKFLOW-S2: a click on the drawn block opens the numbers of this skill, not of another one.
  await blocks(page, 'Now').filter({ hasText: 'acme:lint' }).click()
  const card = page.getByRole('complementary', { name: 'acme:lint', exact: true })
  await expect(card).toContainText('You called it 0×, Claude 1×, 1 failed.')
  await expect(card).toContainText('After it: review')
  await card.getByRole('button', { name: 'All suggestions' }).click()

  // WORKFLOW-S3: both maps shrink to the changed block and its neighbour; only the draft says what changes.
  await page.getByRole('button', { name: /^Fix fix-bug/ }).click()
  await expect(blocks(page, 'Draft')).toHaveText(['fix-bug 4 calls changes: stops failing', 'notes 1 call last 3 Jan'], read)
  await expect(blocks(page, 'Now')).toHaveText(['fix-bug 4 calls last 5 Jan', 'notes 1 call last 3 Jan'], read)

  // With the whole workflow shown again, "Now" is what it was before the edit.
  await page.getByRole('checkbox', { name: /^Show the whole workflow/ }).check()
  await expect(blocks(page, 'Draft')).toHaveText(['fix-bug 4 calls changes: stops failing', ...NOW.slice(1)], read)
  await expect(blocks(page, 'Now')).toHaveText(NOW, read)
})
