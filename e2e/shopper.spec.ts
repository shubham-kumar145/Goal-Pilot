import { test, expect } from '@playwright/test';

const STORE = process.env.STORE_URL ?? 'http://localhost:5173';

test('shopper: add to cart, check out, payment fails on purpose, order shows the failure', async ({ page }) => {
  await page.goto(`${STORE}/p/boat-rockerz-450`);
  await expect(page.getByRole('heading', { name: 'boAt Rockerz 450' })).toBeVisible();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.goto(`${STORE}/cart`);
  await page.getByRole('button', { name: 'Log in to check out' }).click();
  await page.getByRole('button', { name: /demo shopper/ }).click();
  await page.waitForURL('**/checkout');
  await page.getByRole('button', { name: /Continue to payment/ }).click();
  await page.waitForURL('**/pay/**');
  await page.locator('button[aria-pressed]', { hasText: 'Card' }).click();
  const newCard = page.getByText('Use a new card');
  if (await newCard.isVisible()) await newCard.click();
  await page.getByPlaceholder('4242 4242 4242 4242').fill('4000 0000 0000 0002');
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await expect(page.getByRole('heading', { name: 'Payment failed' })).toBeVisible();
  await page.getByRole('button', { name: 'View order' }).click();
  await expect(page.getByText('Payment failed.')).toBeVisible();
});
