const { test, expect } = require('@playwright/test');

const LOCAL_API_BASE = 'http://127.0.0.1:4174';

test('end-to-end portfolio navigation, theme switching, and 5-question chatbot flow', async ({ page }, testInfo) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  let healthPinged = false;

  // Forward Render backend URL calls in the production bundle to the local Express test server
  await page.route('https://krushnatkhawale-github-io.onrender.com/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const targetUrl = `${LOCAL_API_BASE}${reqUrl.pathname}${reqUrl.search}`;
    if (reqUrl.pathname === '/health') {
      healthPinged = true;
    }

    const headers = { ...route.request().headers() };
    delete headers.host;
    delete headers['content-length'];

    const res = await route.fetch({
      url: targetUrl,
      method: route.request().method(),
      headers,
      postData: route.request().postData() || undefined
    });
    await route.fulfill({ response: res });
  });

  // 1. Home page & wake-up ping
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Krushnat Khawale' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Work Experience' })).toBeVisible();
  expect(healthPinged).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('01-home.jpg'), type: 'jpeg', quality: 72 });

  // Switch appearance themes
  const themePicker = page.getByRole('combobox', { name: /Choose appearance theme/i });
  await themePicker.selectOption('obsidian');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'obsidian');
  await themePicker.selectOption('aurora');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'aurora');

  // 2. Blogs page & year timeline jump
  await page.getByRole('link', { name: 'Blogs' }).click();
  await expect(page.getByRole('heading', { name: 'My Blogs' })).toBeVisible();
  const yearNav = page.getByRole('navigation', { name: 'Browse articles by year' });
  await yearNav.getByRole('button', { name: '2020' }).click();
  await expect(yearNav.getByRole('button', { name: '2020' })).toHaveAttribute('aria-current', 'location');

  // 3. Contact page
  await page.getByRole('link', { name: 'Contact' }).click();
  await expect(page.getByRole('heading', { name: 'Get In Touch' })).toBeVisible();

  // 4. About page & WakaTime chart modal
  await page.getByRole('link', { name: 'About' }).click();
  await expect(page.getByRole('heading', { name: 'Technical strengths' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('02-about.jpg'), type: 'jpeg', quality: 72 });
  await page.getByRole('button', { name: /Enlarge Languages WakaTime chart/i }).click();
  await expect(page.getByRole('dialog', { name: 'Languages' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 5. Chatbot 5-question flow + Q3 reminder + inline contact + Q5 wrap-up
  await page.getByRole('button', { name: 'Open portfolio assistant chat' }).click();
  await expect(page.getByRole('heading', { name: 'Portfolio Assistant' })).toBeVisible();
  await expect(page.getByText('5/5 left')).toBeVisible();

  await page.getByRole('button', { name: 'Expand chat window' }).click();
  await expect(page.locator('.chatbot-window.expanded')).toBeVisible();

  const chatInput = page.getByPlaceholder('Ask me anything...');
  const sendBtn = page.getByRole('button', { name: 'Send' });

  for (let q = 1; q <= 3; q += 1) {
    await chatInput.fill(`Question ${q}: Tell me about Java and Spring Batch`);
    await sendBtn.click();
    await expect(page.getByText(`${5 - q}/5 left`)).toBeVisible();
  }

  // Q3 reminder appears with 2 questions remaining
  await expect(page.getByText('2 questions remaining', { exact: true })).toBeVisible();

  // Submit inline contact details without using remaining quota
  await page.getByRole('button', { name: 'Share Contact Details' }).click();
  await page.getByLabel('Name (optional)').fill('Aarav Mehta');
  await page.getByLabel('Email or LinkedIn *').fill('aarav@example.com');
  await page.screenshot({ path: testInfo.outputPath('03-chat-contact.jpg'), type: 'jpeg', quality: 72 });
  await page.getByRole('button', { name: 'Send Details' }).click();
  await expect(page.getByText(/Krushnat has your contact details/)).toBeVisible();
  await expect(page.getByText('2/5 left')).toBeVisible();

  // Ask final 2 questions and verify post-quota AI wrap-up card
  for (let q = 4; q <= 5; q += 1) {
    await chatInput.fill(`Question ${q}: Microservices and Azure details`);
    await sendBtn.click();
    await expect(page.getByText(`${5 - q}/5 left`)).toBeVisible();
  }

  await expect(page.getByText('Session Summary · Limit Reached (5/5)')).toBeVisible();
  await expect(page.getByPlaceholder(/5-question limit reached/)).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('04-chat-wrapup.jpg'), type: 'jpeg', quality: 72 });

  expect(pageErrors).toEqual([]);
});
