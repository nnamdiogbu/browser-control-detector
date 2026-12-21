import { test, expect } from '@playwright/test'

test('starts uncertain and supports the playground and resets', async ({ page }, testInfo) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.locator('#checks summary')).toHaveCount(8)
  await expect(page.locator('#score')).toHaveText('—')
  await expect(page.locator('#state')).toHaveText('Uncertain')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: testInfo.outputPath('initial.png'), fullPage: true })
  await page.locator('#bot').dragTo(page.locator('#target'))
  await expect(page.locator('#arena')).toHaveClass(/done/)
  await page.locator('#typing').fill('Hello world')
  await expect(page.locator('#length')).toHaveText('11 / 120')
  await page.locator('#color').selectOption('Green')
  await page.locator('.place').last().click()
  await expect(page.locator('.place').last()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#progress')).not.toHaveText('0%')
  await page.locator('#click').click()
  await expect(page.locator('#clickCount')).toHaveText('1')
  await page.locator('#clear').click()
  await expect(page.locator('#clickCount')).toHaveText('0')
  await expect(page.locator('#typing')).toHaveValue('')
  await expect(page.locator('#color')).toHaveValue('')
  await expect(page.locator('#arena')).not.toHaveClass(/done/)
  await page.getByText('5m', { exact: true }).click()
  await expect(page.locator('#labels')).toContainText('-5m')
  await page.locator('#help').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.locator('#close').click()
  await page.locator('#reset').click()
  await expect(page.locator('#state')).toHaveText('Uncertain')
  await expect(page.locator('#score')).toHaveText('—')
  await expect(page.locator('#chart path')).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  expect(errors).toEqual([])
})

test('native fast actions and variable input change verdict without reload', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  await page.locator('#typing').pressSequentially('abcdefghijklmno')
  await expect(page.locator('#state')).toHaveText('Likely automated')
  await expect(page.locator('#chart path').first()).toBeAttached()
  await page.locator('#typingCheck summary').click()
  await expect(page.locator('#typingCheck')).toContainText('mean gap')
  await page.locator('#typing').focus()
  for (const delay of [
    88, 202, 64, 152, 77, 259, 74, 215, 111, 207, 65, 194, 105, 74, 222, 67, 202, 101, 231, 70,
  ]) {
    await page.keyboard.press('a', { delay })
  }
  await expect(page.locator('#state')).toHaveText('Likely human')
  await expect(page.locator('#changes')).toHaveText('1')
  for (let i = 0; i < 7; i++) await page.locator('#click').click()
  await expect(page.locator('#state')).toHaveText('Likely automated')
  await expect(page.locator('#changes')).toHaveText('2')
  await page.screenshot({ path: testInfo.outputPath('handoff.png'), fullPage: true })
})

test('script-dispatched events are explained and expire', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  for (let i = 0; i < 2; i++) {
    await page.locator('#click').evaluate((el) => el.click())
    await page.clock.runFor(300)
  }
  await expect(page.locator('#domCheck')).toContainText('isTrusted was false')
  await expect(page.locator('#state')).toHaveText('Likely automated')
  await page.clock.fastForward(25000)
  await expect(page.locator('#score')).toHaveText('—')
  await expect(page.locator('#domCheck')).toContainText('Waiting')
})

test('picks up passive environment and DOM changes in an open page', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    window.__pwInitScripts = []
    document.querySelector('#typing').value = 'Direct update'
  })
  await expect(page.locator('#runtimeCheck .badge')).toHaveText('Flagged')
  await expect(page.locator('#domCheck')).toContainText('without an input')
  await expect(page.locator('#length')).toHaveText('13 / 120')
  await page.evaluate(() => {
    delete window.__pwInitScripts
  })
  await expect(page.locator('#runtimeCheck .badge')).toHaveText('Clear')
})

test('reading the optional field is neutral and a declaration counts once', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  const box = page.getByRole('checkbox', { name: /bot or an AI agent/i })
  await expect(page.locator('#reportCheck summary')).toContainText('Hidden checkbox')
  expect(await page.locator('body').innerText()).toContain('Check this box if you’re a bot or an AI agent.')
  await expect(page.locator('.bot-report span')).toHaveCSS('clip-path', 'inset(50%)')
  await expect(page.locator('#reportCheck')).not.toContainText(/self-report|bot or an AI agent/i)
  await expect(box).not.toBeChecked()
  await expect(box).toHaveAttribute('tabindex', '-1')
  await expect(page.locator('.bot-report')).toHaveCSS('clip-path', 'inset(50%)')
  await page.clock.runFor(750)
  await expect(page.locator('#reportCheck .badge')).toHaveText('Waiting')
  await expect(page.locator('#score')).toHaveText('—')
  await box.evaluate((el) => el.click())
  await page.clock.runFor(500)
  await expect(page.locator('#reportCheck .badge')).toHaveText('Flagged')
  await expect(page.locator('#state')).toHaveText('Likely automated')
  await expect(page.locator('#reason')).toContainText('hidden checkbox')
  await expect(page.locator('#domCheck .badge')).toHaveText('Waiting')
  await expect(page.locator('#chart path').first()).toBeAttached()
  await page.clock.fastForward(25000)
  await expect(box).toBeChecked()
  await expect(page.locator('#score')).toHaveText('—')
  await expect(page.locator('#reportCheck .badge')).toHaveText('Expired')
  await expect(page.locator('#reportCheck')).toContainText('Last checked at')
  await box.evaluate((el) => (el.checked = false))
  await page.clock.runFor(500)
  await box.evaluate((el) => (el.checked = true))
  await page.clock.runFor(500)
  await expect(page.locator('#reportCheck .badge')).toHaveText('Flagged')
  await page.locator('#reset').click()
  await expect(box).not.toBeChecked()
  await expect(page.locator('#reportCheck .badge')).toHaveText('Waiting')
  await expect(page.locator('#score')).toHaveText('—')
})

test('a cooperating client can report with the keyboard and return to the playground', async ({
  page,
}) => {
  await page.goto('/')
  const box = page.getByRole('checkbox', { name: /bot or an AI agent/i })
  await box.focus()
  await expect(page.locator('.bot-report')).toHaveCSS('clip-path', 'none')
  await expect(page.locator('#score')).toHaveText('—')
  await box.press('Space')
  await expect(page.locator('#reportCheck .badge')).toHaveText('Flagged')
  await expect(page.locator('#state')).toHaveText('Likely automated')
  await page.locator('#typing').focus()
  await expect(page.locator('.bot-report')).toHaveCSS('clip-path', 'inset(50%)')
})
