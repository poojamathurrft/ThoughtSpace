import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function login(page: Page, email: string) { await page.goto('/login'); await page.fill('#email', email); await page.fill('#password', 'password-12345'); await page.click('button:has-text("Sign in")'); await expect(page.getByRole('heading', { name: /Hello,/ })).toBeVisible(); }
async function scan(page: Page, label: string) {
  await page.waitForTimeout(600); // let entrance animations settle so contrast is measured on final colours
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.html.slice(0, 120)}`), label).toEqual([]);
}

test('login page', async ({ page }) => { await page.goto('/login'); await expect(page.getByText('Sign in').first()).toBeVisible(); await scan(page, 'login'); });
test('admin pages', async ({ page }) => {
  await login(page, 'pooja@example.com'); await scan(page, 'admin dashboard');
  for (const p of ['tasks', 'team', 'points', 'reimbursements', 'calendar', 'growth', 'settings', 'reports']) { await page.goto('/' + p); await page.waitForLoadState('networkidle'); await scan(page, p); }
});
test('intern pages', async ({ page }) => {
  await login(page, 'asha@example.com'); await scan(page, 'intern dashboard');
  for (const p of ['tasks', 'points', 'growth', 'learning', 'ideas', 'leave', 'knowledge']) { await page.goto('/' + p); await page.waitForLoadState('networkidle'); await scan(page, p); }
});
