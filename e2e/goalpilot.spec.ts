import { test, expect } from '@playwright/test';

const ADMIN = process.env.ADMIN_URL ?? 'http://localhost:5174';

test('GoalPilot: one sentence retries failed payments on the live app', async ({ page }) => {
  await page.goto(`${ADMIN}/login`);
  await page.getByRole('button', { name: /Login as Support/ }).click();
  await page.waitForURL('**/admin');
  await page.locator('[data-gp-id="ask-goalpilot"]').click();
  await page.locator('textarea[aria-label="Your goal"]').fill('Retry all failed payments from the last 7 days above ₹2,000');
  await page.keyboard.press('Enter');
  const panel = page.getByRole('complementary', { name: 'GoalPilot' });
  await expect(panel.getByText('searchPayments')).toBeVisible();
  await panel.getByRole('button', { name: 'Run plan' }).click();
  await expect(page).toHaveURL(/\/admin\/payments\?status=failed/);
  await expect(panel.getByText(/clicks/)).toBeVisible({ timeout: 60_000 });
  await expect(panel.getByText(/Retried \d+ payments/).first()).toBeVisible();
});

test('GoalPilot: Support is blocked above ₹2,000 and a Manager approves', async ({ browser }) => {
  const support = await (await browser.newContext()).newPage();
  await support.goto(`${ADMIN}/login`);
  await support.getByRole('button', { name: /Login as Support/ }).click();
  await support.waitForURL('**/admin');
  await support.locator('[data-gp-id="ask-goalpilot"]').click();
  await support.locator('textarea[aria-label="Your goal"]').fill('Refund order #1042 fully');
  await support.keyboard.press('Enter');
  await expect(support.getByText(/Support can refund up to ₹2,000/)).toBeVisible();
  await support.getByRole('button', { name: 'Send to Manager for approval' }).click();
  await expect(support.getByText(/Sent for approval/).first()).toBeVisible();

  const manager = await (await browser.newContext()).newPage();
  await manager.goto(`${ADMIN}/login`);
  await manager.getByRole('button', { name: /Login as Manager/ }).click();
  await manager.waitForURL('**/admin');
  await manager.goto(`${ADMIN}/admin/goalpilot?tab=approvals`);
  await manager.getByRole('button', { name: 'Approve and run' }).first().click();
  await expect(manager.getByRole('complementary', { name: 'GoalPilot' }).getByText(/Refunded ₹/).first()).toBeVisible({ timeout: 30_000 });
});
