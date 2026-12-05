import { expect, test, type Page } from '@playwright/test';

async function openApp(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /الرئيسية/ })).toBeVisible();
}

async function openSettings(page: Page) {
  await page.getByTitle('إعدادات').click();
  await expect(page.getByRole('heading', { name: 'إعدادات' })).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await request.delete('/api/state');
});

test('tabs, items, overview totals and exports', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByTitle('قفل')).toHaveCount(0);

  await page.getByRole('button', { name: /تشطيب/ }).last().click();
  await page.getByRole('button', { name: 'إضافة عنصر' }).click();
  const row = page.locator('.item-row').first();
  await row.locator('input[type="number"]').fill('12.50');
  await row.locator('input[type="text"]').first().fill('اختبار');
  await expect(page.locator('.tab-total strong')).toContainText('12');

  await page.getByRole('button', { name: /الرئيسية/ }).first().click();
  const costCard = page.locator('.card').filter({ hasText: 'اجمالي تكاليف' }).locator('strong');
  await expect(costCard).toContainText('12');

  await openSettings(page);
  await page.getByRole('button', { name: /تصدير/ }).click();
  await expect(page.getByRole('heading', { name: 'تصدير' })).toBeVisible();
  const excelDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /Excel/ }).click();
  expect((await excelDownload).suggestedFilename()).toMatch(/\.xlsx$/);
  await expect(page.getByRole('heading', { name: 'تصدير' })).toBeHidden();

  await page.getByRole('button', { name: /تصدير/ }).click();
  const pdfDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /PDF/ }).click();
  expect((await pdfDownload).suggestedFilename()).toMatch(/\.pdf$/);
  await expect(page.getByRole('heading', { name: 'تصدير' })).toBeHidden();

  await page.getByRole('button', { name: /تصدير/ }).click();
  const wordDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: /Word/ }).click();
  expect((await wordDownload).suggestedFilename()).toMatch(/\.docx$/);
  await expect(page.getByRole('heading', { name: 'تصدير' })).toBeHidden();
});

test('settings can rename a tab, change its labels and add a custom field', async ({ page }) => {
  await openApp(page);

  await openSettings(page);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  const details = page.locator('.tab-settings').nth(2);
  await details.locator('summary').click();
  await details.locator('label').filter({ hasText: 'الاسم' }).locator('input').fill('قصارة محدثة');
  await details.locator('label').filter({ hasText: /^مبلغ/ }).locator('input').fill('القيمة');
  await details.getByPlaceholder('حقل جديد').fill('رقم الفاتورة');
  await details.getByRole('button', { name: 'إضافة حقل' }).click();
  const activitySection = page.locator('.settings-section').filter({ has: page.getByRole('heading', { name: 'نشاط' }) });
  await expect(activitySection.locator('table')).toBeVisible();
  await expect(activitySection).toContainText('تعديل');
  await page.getByRole('button', { name: 'إغلاق' }).click();

  await expect(page.locator('.tabbar')).toContainText('قصارة محدثة');
  await page.locator('.tab-chip').filter({ hasText: 'قصارة محدثة' }).click();
  await expect(page.locator('.item-row')).toHaveCount(0);
  await page.getByRole('button', { name: 'إضافة عنصر' }).click();
  await expect(page.getByPlaceholder('رقم الفاتورة')).toBeVisible();
  await expect(page.locator('.item-head')).toContainText('القيمة');
});

test('restore applies a local backup', async ({ page }) => {
  const backup = {
    version: 7,
    settings: { currency: 'JOD', dateFormat: 'dd/mm/yyyy', theme: 'light', lastSyncAt: null, emailCap: true },
    tabs: [{
      id: 'tab_plaster', name: 'نسخة قديمة', color: '#2563eb', icon: '🎨', order: 0,
      kind: 'normal', fieldLabels: { date: 'التاريخ', cost: 'المبلغ (د.أ)', note: 'الملاحظة' }, extraFields: [],
    }],
    items: [{ id: 'old1', tabId: 'tab_plaster', date: '2026-10-01', cost: 77, note: 'من النسخة', extras: {}, createdAt: '', updatedAt: '' }],
    changeLog: [],
  };
  await page.addInitScript((data) => {
    localStorage.setItem('ft_local_backups', JSON.stringify([{
      id: 'b1',
      name: 'finishing-tracker-20260101-120000.json',
      date: '2026-01-01T12:00:00.000Z',
      url: '',
      data,
    }]));
  }, backup);
  page.on('dialog', (dialog) => void dialog.accept());

  await openApp(page);
  await openSettings(page);
  await page.getByRole('button', { name: /استعادة/ }).click();
  await expect(page.locator('.backups li')).toHaveCount(1);
  await page.getByRole('button', { name: 'استعادة' }).last().click();
  await expect(page.getByRole('heading', { name: 'استعادة' })).toBeHidden();
  await page.getByRole('button', { name: 'رجوع' }).click();
  await expect(page.locator('.tabbar')).toContainText('نسخة قديمة');
  await expect(page.locator('.card').filter({ hasText: 'اجمالي تكاليف' }).locator('strong')).toContainText('77');
});

test('shows the requested default tab list', async ({ page }) => {
  await openApp(page);

  const now = new Date();
  const today = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  await expect(page.locator('.overview .foot-note')).toContainText(`تاريخ ${today}`);

  const names = [
    'عظم', 'قصارة', 'بلاط داخلي', 'بلاط خارجي',
    'سباكة', 'كهرباء', 'دهان', 'شبابيك',
    'مطابخ', 'أبواب', 'أخرى',
  ];
  for (const name of names) await expect(page.locator('.tabbar')).toContainText(name);
  await expect(page.locator('.tabbar')).toContainText('متعهد');
  await expect(page.locator('.tabbar')).not.toContainText('المبلغ المرسل للمتعهد');
  await expect(page.locator('.tabbar')).not.toContainText('المبلغ المرسل لعلي');
  await expect(page.locator('.tabbar')).not.toContainText('مدفوعات المتعهد');
  await expect(page.locator('.card.cost')).toContainText('اجمالي تكاليف');
  await expect(page.locator('.card.balance')).toContainText('رصيد متبقي');
  await expect(page.locator('.card.sent')).toContainText('مرسل للمتعهد');
  await expect(page.locator('.card.cost small')).toHaveCount(0);
  await expect(page.locator('.card.balance small')).toHaveCount(0);
  await expect(page.locator('.card.sent small')).toHaveCount(0);
  await expect(page.locator('.overview .panel table')).not.toContainText('متعهد');
  await expect(page.locator('.overview')).not.toContainText('نشاط');
  await expect(page.locator('.tab-chip')).toHaveCount(names.length + 3);
  await expect(page.locator('.card')).toHaveCount(3);
  await expect(page.locator('.cards')).not.toContainText('إجمالي');

  const costBox = await page.locator('.card.cost').boundingBox();
  const balanceBox = await page.locator('.card.balance').boundingBox();
  const sentBox = await page.locator('.card.sent').boundingBox();
  expect(costBox && balanceBox && sentBox).toBeTruthy();
  expect(costBox!.y).toBeLessThan(balanceBox!.y);
  expect(balanceBox!.x).toBeGreaterThan(sentBox!.x);

  await page.getByRole('button', { name: 'فتح متعهد' }).click();
  await expect(page).toHaveURL(/#\/tab\/ali_sent/);
  await expect(page.locator('.tabview')).toContainText('متعهد');
  await page.goBack();
  await expect(page.locator('.overview')).toBeVisible();
});

test('browser back and menu back stay inside the app', async ({ page }) => {
  await openApp(page);

  await page.locator('.tab-chip').filter({ hasText: 'عظم' }).click();
  await expect(page).toHaveURL(/#\/tab\//);
  await expect(page.locator('.tabview')).toContainText('عظم');

  await openSettings(page);
  await expect(page).toHaveURL(/#\/settings$/);

  await page.getByRole('button', { name: 'رجوع' }).click();
  await expect(page.getByRole('heading', { name: 'إعدادات' })).toBeHidden();
  await expect(page.locator('.tabview')).toContainText('عظم');

  await page.goBack();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.locator('.overview')).toBeVisible();

  await page.goForward();
  await expect(page.locator('.tabview')).toContainText('عظم');
});

test('local backup saves and lists it for restore', async ({ page }) => {
  await openApp(page);

  await page.getByRole('button', { name: /تحديث/ }).click();
  await expect(page.locator('.toast')).toContainText('محفوظ');

  await openSettings(page);
  await page.getByRole('button', { name: /استعادة/ }).click();
  await expect(page.locator('.backups li').first()).toBeVisible();
});

test('two browsers share changes without a refresh', async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  const pageA = await first.newPage();
  const pageB = await second.newPage();

  try {
    const firstPull = (page: Page) =>
      page.waitForResponse((r) => r.url().includes('/api/state') && r.request().method() === 'GET' && r.ok());
    const readyA = firstPull(pageA);
    await openApp(pageA);
    await readyA;
    const readyB = firstPull(pageB);
    await openApp(pageB);
    await readyB;

    await pageA.locator('.tab-chip').filter({ hasText: 'أخرى' }).click();
    await pageA.getByRole('button', { name: 'إضافة عنصر' }).click();
    const row = pageA.locator('.item-row').first();
    await row.locator('input[type="number"]').fill('41.75');
    await row.locator('input[type="text"]').first().fill('مشترك');

    await pageB.locator('.tab-chip').filter({ hasText: 'أخرى' }).click();
    await expect(pageB.locator('.item-row').first().locator('input[type="number"]')).toHaveValue('41.75', {
      timeout: 20000,
    });
  } finally {
    await first.close();
    await second.close();
  }
});

test('small phone layout has no page-level horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openApp(page);
  await expect(page.getByTitle('إعدادات')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(2);
});
