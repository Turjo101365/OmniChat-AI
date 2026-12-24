import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PDF = path.resolve(here, '../skills/cited-doc-qa/assets/sample/vendor-agreement.pdf');

async function askDocument(page, question) {
  await page.goto('/chat');
  await page.getByRole('radio', { name: 'LangChain' }).click();
  await page.getByLabel('LangChain task').selectOption('rag');

  await page.getByRole('button', { name: 'Upload a document' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[type="file"]').setInputFiles(PDF);
  await expect(dialog.getByText('vendor-agreement.pdf').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.getByLabel('Message', { exact: true }).fill(question);
  await page.getByRole('button', { name: 'Send message' }).click();
}

test('a document answer streams with a clickable citation that opens the page', async ({ page }) => {
  await askDocument(page, 'When are invoices due?');

  const citation = page.getByRole('button', { name: /^Source 1: vendor-agreement\.pdf, page 2$/ });
  await expect(citation).toBeVisible();
  await expect(page.getByText(/Invoices are due within 30 days/)).toBeVisible();
  await expect(page.getByText(/Citations checked: 1 of 1 statements match their sources/)).toBeVisible();

  await citation.click();
  const viewer = page.getByRole('dialog', { name: /Source 1: vendor-agreement\.pdf, page 2/ });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText('Passage given to the model')).toBeVisible();
  await expect(viewer.locator('iframe')).toHaveAttribute('src', /^blob:.*#page=2$/);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});

test('asking for a new answer replaces the old one', async ({ page }) => {
  await askDocument(page, 'When are invoices due?');
  const answers = page.getByText(/Citations checked: 1 of 1/);
  await expect(answers).toHaveCount(1);

  const removed = Promise.all(
    [1, 2].map((n) => {
      let seen = 0;
      return page.waitForResponse((r) => r.request().method() === 'DELETE' && r.ok() && ++seen === n);
    })
  );
  await page.getByRole('button', { name: 'Regenerate' }).click();
  await removed;
  const question = page.getByRole('main').getByText('When are invoices due?', { exact: true });
  await expect(answers).toHaveCount(1);
  await expect(question).toHaveCount(1);

  await page.reload();
  await page.getByRole('button', { name: /When are invoices due/ }).first().click();
  await expect(answers).toHaveCount(1);
  await expect(question).toHaveCount(1);
});

test('the usage page counts the answer', async ({ page }) => {
  await askDocument(page, 'When are invoices due?');
  await expect(page.getByText(/Citations checked/)).toBeVisible();
  // The chat page has no top bar: its sidebar links to the usage page
  await page.getByRole('link', { name: 'Usage' }).click();
  await expect(page.getByRole('heading', { name: 'Tokens and cost' })).toBeVisible();
  await expect(page.getByRole('main').getByText('Answers', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Show table' }).click();
  await expect(page.getByRole('columnheader', { name: 'Tokens' })).toBeVisible();
});

test("a guest's documents are not visible to another visitor", async ({ page, browser }) => {
  await askDocument(page, 'When are invoices due?');
  await expect(page.getByText(/Citations checked/)).toBeVisible();

  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto('/chat');
  await stranger.getByRole('radio', { name: 'LangChain' }).click();
  await stranger.getByLabel('LangChain task').selectOption('rag');
  await expect(stranger.getByText('Upload a document to ask questions about it.')).toBeVisible();
  await other.close();
});

test('a guest can create an account and keep the session', async ({ page }) => {
  await page.goto('/account');
  await page.getByLabel('Name').fill('E2E Tester');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('a-long-password');
  await page.getByRole('button', { name: 'Create account' }).last().click();
  await expect(page).toHaveURL(/\/chat$/);
  await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Signed in' })).toBeVisible();
  await expect(page.getByRole('main').getByText('E2E Tester')).toBeVisible();
});
