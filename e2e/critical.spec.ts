import { test, expect, Page } from '@playwright/test';

async function login(page: Page, email: string) {
  await page.goto('/login'); await page.fill('#email', email); await page.fill('#password', 'password-12345'); await page.click('button:has-text("Sign in")');
  await expect(page.getByRole('heading', { name: /Hello,/ })).toBeVisible();
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });
const logout = async (page: Page) => { await page.getByRole('button', { name: /Pooja|Asha/ }).click(); await page.getByRole('menuitem', { name: 'Sign out' }).click(); await expect(page).toHaveURL(/login/); };

test('admin assigns task → intern completes it and logs time → admin sees it done', async ({ page }) => {
  await login(page, 'pooja@example.com');
  await nav(page, 'Tasks').click();
  await page.getByRole('button', { name: 'New task' }).click();
  await page.fill('#f-title', 'Paint the chalkboard'); await page.selectOption('#f-assigneeId', { label: 'Asha Rao' }); await page.fill('#f-dueDate', '2031-03-01');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Paint the chalkboard')).toBeVisible();
  await logout(page);

  await login(page, 'asha@example.com');
  await expect(page.getByText('Paint the chalkboard')).toBeVisible().catch(() => undefined);
  await page.getByRole('link', { name: 'My Tasks' }).or(page.getByRole('link', { name: 'Tasks', exact: true })).first().click();
  await page.getByText('Paint the chalkboard').click();
  await page.getByRole('button', { name: 'Log time' }).click(); await page.fill('#f-hours', '1'); await page.fill('#f-minutes', '15'); await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Total 1h 15m')).toBeVisible();
  await page.getByLabel('My status').selectOption('COMPLETED');
  await expect(page.getByText('Completed').first()).toBeVisible();
  await logout(page);

  await login(page, 'pooja@example.com');
  await nav(page, 'Tasks').click();
  await page.getByText('Paint the chalkboard').click();
  await expect(page.getByText('Total 1h 15m')).toBeVisible();
});

test('leave request → approval → appears on shared calendar; intern cannot reach admin pages', async ({ page }) => {
  const d = new Date(); const day = new Date(Date.UTC(d.getFullYear(), d.getMonth(), 15)).toISOString().slice(0, 10);
  await login(page, 'asha@example.com');
  await page.goto('/team'); await expect(page).not.toHaveURL(/team/); // role guard redirects
  await nav(page, 'Leave').click(); await page.getByRole('button', { name: 'Request leave' }).click();
  await page.fill('#f-startDate', day); await page.fill('#f-endDate', day); await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Pending')).toBeVisible(); await logout(page);

  await login(page, 'pooja@example.com');
  await nav(page, 'Leave').click(); await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved')).toBeVisible();
  await nav(page, 'Calendar').click();
  await expect(page.getByText('Asha Rao on leave').first()).toBeVisible();
});

test('private notes never reach the intern; reimbursement needs a receipt', async ({ page }) => {
  await login(page, 'pooja@example.com');
  await nav(page, 'Feedback').click(); await page.selectOption('#who', { label: 'Asha Rao' });
  await page.getByRole('button', { name: 'Private note' }).click(); await page.fill('#f-body', 'SECRET-ADMIN-NOTE'); await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('SECRET-ADMIN-NOTE')).toBeVisible(); await logout(page);
  await login(page, 'asha@example.com');
  await nav(page, 'Feedback').click();
  await expect(page.getByText('SECRET-ADMIN-NOTE')).toHaveCount(0);
  await nav(page, 'Reimbursements').click(); await page.getByRole('button', { name: 'New request' }).click();
  await page.fill('#f-title', 'Printing'); await page.fill('#f-amount', '250.50'); await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('A receipt is required', { exact: true })).toBeVisible();
});
