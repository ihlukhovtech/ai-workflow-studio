import { expect, test } from '@playwright/test'

/**
 * The Hooks screen on the real backend and PostgreSQL (HOOKS-S1, HOOKS-S2):
 * open it from the menu → read the line of a hook → click it → see why it failed.
 * The hook ran twice and failed once, so a mix-up of runs and errors on the way from the logs to the screen shows.
 */
test('HOOKS-S1 HOOKS-S2 a hook from the logs is listed with its runs and errors, a click shows why it failed', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: /^Hooks/ }).click()

  // HOOKS-S1: event, runs, errors, blocks, median. "Last seen" depends on the date of the run: any text.
  const lines = page.getByLabel('Hooks', { exact: true }).getByRole('button')
  await expect(lines).toHaveCount(1)
  await expect(lines.locator('> span')).toHaveText(['made-up.py', 'PostToolUse', '2', '1', '–', '30 ms', /./])

  // HOOKS-S2: each text is looked up in its own block of the panel.
  await lines.click()
  const details = page.getByRole('complementary', { name: 'Details of made-up.py' })
  await expect(details.getByRole('listitem').filter({ hasText: 'Runs in the logs' })).toContainText('Runs in the logs2, median 30 ms')
  await expect(details.getByRole('listitem').filter({ hasText: 'Errors' })).toContainText('Errors1 (50% of runs)')
  const block = (title: string) => details.locator('.st-why').filter({ hasText: title }).locator('pre')
  await expect(block('Why it failed last time')).toHaveText('made up')
  await expect(block('Command')).toHaveText('python3 ~/hooks/made-up.py')
})
