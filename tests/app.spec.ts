import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/sync', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
  );
});

test('PIN, tabs, items, overview totals and exports', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('إنشاء رمز الدخول')).toBeVisible();
  const pins = page.locator('input[type="password"]');
  await pins.nth(0).fill('1234');
  await pins.nth(1).fill('1234');
  await page.getByRole('button', { name: 'إنشاء ودخول' }).click();
  await expect(page.getByRole('button', { name: /الملخص/ })).toBeVisible();

  await page.getByRole('button', { name: /تبويب/ }).last().click();
  await page.getByRole('button', { name: '＋ إضافة عنصر' }).click();
  const row = page.locator('.item-row').first();
  await row.locator('input[type="number"]').fill('12.50');
  await row.locator('input[type="text"]').first().fill('اختبار');
  await expect(page.locator('.tab-total strong')).toContainText('12.50');

  await page.getByRole('button', { name: /الملخص/ }).first().click();
  const costCard = page.locator('.card').filter({ hasText: 'إجمالي تكاليف التشطيب' }).locator('strong');
  await expect(costCard).toContainText('12.50');

  await page.getByTitle('تصدير').click();
  await expect(page.getByRole('heading', { name: 'تصدير البيانات' })).toBeVisible();
  const excelDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /Excel/ }).click();
  expect((await excelDownload).suggestedFilename()).toMatch(/\.xlsx$/);

  await page.getByTitle('تصدير').click();
  const pdfDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /PDF/ }).click();
  expect((await pdfDownload).suggestedFilename()).toMatch(/\.pdf$/);

  await page.getByTitle('تصدير').click();
  const wordDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /Word/ }).click();
  expect((await wordDownload).suggestedFilename()).toMatch(/\.docx$/);
});

test('settings can rename a tab, change its labels and add a custom field', async ({ page }) => {
  await page.goto('/');
  const pins = page.locator('input[type="password"]');
  await pins.nth(0).fill('1234');
  await pins.nth(1).fill('1234');
  await page.getByRole('button', { name: 'إنشاء ودخول' }).click();

  await page.getByTitle('إعدادات').click();
  const details = page.locator('.tab-settings').nth(2);
  await details.locator('summary').click();
  await details.locator('label').filter({ hasText: 'الاسم' }).locator('input').fill('قصارة محدثة');
  await details.locator('label').filter({ hasText: 'عنوان المبلغ' }).locator('input').fill('القيمة');
  await details.getByPlaceholder('اسم حقل جديد').fill('رقم الفاتورة');
  await details.getByRole('button', { name: 'إضافة حقل' }).click();
  await page.locator('.modal-head .icon-btn').click();

  await expect(page.locator('.tabbar')).toContainText('قصارة محدثة');
  await page.locator('.tab-chip').filter({ hasText: 'قصارة محدثة' }).click();
  await expect(page.locator('.item-row')).toHaveCount(0);
  await page.getByRole('button', { name: '＋ إضافة عنصر' }).click();
  await expect(page.getByPlaceholder('رقم الفاتورة')).toBeVisible();
  await expect(page.locator('.item-head')).toContainText('القيمة');
});

test('restore applies a backup fetched from Drive', async ({ page }) => {
  await page.unroute('**/api/sync');
  const backup = {
    version: 2,
    settings: { pinHash: '', salt: '', currency: 'JOD', dateFormat: 'dd/mm/yyyy', theme: 'light', lastSyncAt: null, emailCap: true },
    tabs: [{
      id: 'tab_plaster', name: 'نسخة قديمة', color: '#2563eb', icon: '🎨', order: 0,
      kind: 'normal', fieldLabels: { date: 'التاريخ', cost: 'المبلغ (د.أ)', note: 'الملاحظة' }, extraFields: [],
    }],
    items: [{ id: 'old1', tabId: 'tab_plaster', date: '2026-10-01', cost: 77, note: 'من النسخة', extras: {}, createdAt: '', updatedAt: '' }],
    changeLog: [],
  };
  await page.route('**/api/sync', (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    if (body.action === 'list') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, backups: [{ id: 'b1', name: 'finishing-tracker-20260101-120000.json', date: '', url: '' }] }) });
    }
    if (body.action === 'get') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: backup }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  page.on('dialog', (dialog) => void dialog.accept());

  await page.goto('/');
  const pins = page.locator('input[type="password"]');
  await pins.nth(0).fill('1234');
  await pins.nth(1).fill('1234');
  await page.getByRole('button', { name: 'إنشاء ودخول' }).click();
  await page.getByTitle('استعادة').click();
  await expect(page.locator('.backups li')).toHaveCount(1);
  await page.getByRole('button', { name: 'استعادة' }).last().click();
  await expect(page.locator('.tabbar')).toContainText('نسخة قديمة');
  await expect(page.locator('.card').filter({ hasText: 'إجمالي تكاليف التشطيب' }).locator('strong')).toContainText('77.00');
});

test('shows the requested default tab list', async ({ page }) => {
  await page.goto('/');
  const pins = page.locator('input[type="password"]');
  await pins.nth(0).fill('1234');
  await pins.nth(1).fill('1234');
  await page.getByRole('button', { name: 'إنشاء ودخول' }).click();

  const names = [
    'بناء العظم', 'القصارة', 'البلاط الداخلي', 'البلاط الخارجي',
    'التمديدات الصحية', 'الكهرباء', 'الدهان', 'المنيوم الشبابيك',
    'المنيوم المطابخ', 'الأبواب', 'أخرى',
  ];
  for (const name of names) await expect(page.locator('.tabbar')).toContainText(name);
  await expect(page.locator('.tabbar')).not.toContainText('مدفوعات علي');
  await expect(page.locator('.tab-chip')).toHaveCount(names.length + 3);
  await expect(page.locator('.card')).toHaveCount(4);
});

test('local dev proxy saves a backup and lists it for restore', async ({ page }) => {
  await page.unroute('**/api/sync');
  await page.goto('/');
  const pins = page.locator('input[type="password"]');
  await pins.nth(0).fill('1234');
  await pins.nth(1).fill('1234');
  await page.getByRole('button', { name: 'إنشاء ودخول' }).click();

  await page.getByRole('button', { name: /مزامنة/ }).click();
  await expect(page.locator('.sync-badge')).toHaveClass(/sync-saved/);
  await expect(page.locator('.sync-badge')).toHaveAttribute('title', /الوضع التجريبي/);

  await page.getByTitle('استعادة').click();
  await expect(page.locator('.backups li').first()).toBeVisible();
});

test('small phone layout has no page-level horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const pins = page.locator('input[type="password"]');
  await pins.nth(0).fill('1234');
  await pins.nth(1).fill('1234');
  await page.getByRole('button', { name: 'إنشاء ودخول' }).click();
  await expect(page.getByTitle('إعدادات')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(2);
});
