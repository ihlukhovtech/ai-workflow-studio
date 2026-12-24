import { expect, test, type Page } from '@playwright/test'

/**
 * The key user path of slice 1 on the real backend and PostgreSQL (SKILLS-S1, SKILLS-S3, SKILLS-S6):
 * open the studio → filter "With failures" → open a skill's details.
 * Data: the made-up logs in e2e/fixtures/logs, loaded by e2e/backend.sh. All calls are in January 2026,
 * so every skill without failures is "No calls for 30+ days" whatever the date of the run.
 */

const allSkills = (page: Page) => page.getByRole('region', { name: 'All skills' })
const list = (page: Page) => page.getByLabel('Skills by group')
/** Skill names in the List, top to bottom; group headers are left out. */
const skillLines = (page: Page) => list(page).locator('button:not([aria-expanded]) .st-mono')

test('SKILLS-S1 SKILLS-S3 SKILLS-S6 open the studio, keep the failing skills, open one', async ({ page }) => {
  await page.goto('/')

  // SKILLS-S1: the logs went through the parser, the database and the API into the groups.
  await expect(page.getByRole('heading', { name: 'Skills', exact: true })).toBeVisible()
  await expect(allSkills(page).getByRole('heading', { name: /^All skills/ })).toHaveText('All skills 4')
  await expect(skillLines(page)).toHaveText(['fix-bug', 'acme:lint', 'review', 'notes'])

  // SKILLS-S3: only skills whose model call ended in an error stay.
  await allSkills(page).getByRole('button', { name: 'With failures' }).click()
  await expect(allSkills(page).getByRole('heading', { name: /^All skills/ })).toHaveText('All skills 2')
  await expect(skillLines(page)).toHaveText(['fix-bug', 'acme:lint'])

  // SKILLS-S6: the details show what the logs hold for this skill.
  await list(page).getByRole('button', { name: /^acme:lint/ }).click()
  const details = page.getByRole('complementary', { name: 'Details of acme:lint' })
  await expect(details).toContainText('0 by me, 1 by the model')
  await expect(details).toContainText('Failed model calls1')
  await expect(details).toContainText('plugin: cannot be deleted here')
})
