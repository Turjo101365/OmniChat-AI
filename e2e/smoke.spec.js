import { test, expect } from '@playwright/test';

test('the overview page loads and leads to the chat', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Chat' }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
});

test('a first visit starts a private guest session', async ({ page }) => {
  await page.goto('/chat');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('omnichat.session'))).not.toBeNull();
  await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Keep your work' })).toBeVisible();
});

test('dark mode can be switched on', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  const wasDark = await html.evaluate((el) => el.classList.contains('dark'));
  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
  await expect.poll(() => html.evaluate((el) => el.classList.contains('dark'))).toBe(!wasDark);
});
