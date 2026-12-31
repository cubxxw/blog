import { test, expect } from '../helpers/frozen-site';
test.use({
  channel: 'chromium',
  reducedMotion: 'reduce',
  launchOptions: {
    args:
      process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'],
  },
});

test('the seasons clock changes the same river, survives a reload and returns to the original study', async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (message) => {
    if (/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem('space:cafe:theme:v2', 'jiangnan');
    localStorage.setItem('space:cafe:onboarding:v1', 'seen');
    localStorage.setItem('space:cafe:music-enabled:v1', 'no');
  });
  await page.goto('/zh/space/');
  const room = page.locator('[data-bear-workspace]'),
    button = page.locator('.season-visit');
  const state = () => room.evaluate((root: HTMLElement) => JSON.parse(root.dataset.roomTime!));
  const dial = page.locator('[data-clock-dial]');
  await expect(button).toBeVisible({ timeout: 30000 });
  const initial = await room.getAttribute('data-world-pose');
  await button.click();
  await expect(dial).toBeFocused();
  for (const [season, month, weather] of [
    ['spring', 4, 'clear'],
    ['summer', 7, 'clear'],
    ['autumn', 11, 'clear'],
    ['winter', 1, 'snow'],
  ]) {
    await page.locator('[data-clock-season="' + season + '"]').click();
    await expect.poll(state).toMatchObject({ month, season, weather });
  }
  await expect.poll(state).toMatchObject({ daylight: 1, rain: 0, snow: 1 });
  await page.locator('[data-clock-hour]').selectOption('22');
  await page.locator('[data-clock-minute]').selectOption('16');
  await expect.poll(state).toMatchObject({ daylight: 0, rain: 0, snow: 1, stars: 0, label: '22:16' });
  await page.locator('[data-clock-weather="clear"]').click();
  await expect.poll(state).toMatchObject({ stars: 1, snow: 0, rain: 0 });
  const fold = page.locator('[data-clock-fold]');
  await fold.click();
  await expect(dial).toBeHidden();
  await fold.click();
  await expect(dial).toBeVisible();
  await page.locator('[data-clock-month]').selectOption('6');
  await page.locator('[data-clock-weather="rain"]').click();
  await expect.poll(state).toMatchObject({ month: 6, rain: 1, stars: 0 });
  await page.locator('[data-clock-exit]').click();
  await expect(room).toHaveAttribute('data-world-pose', initial!);
  await page.reload();
  await expect(button).toBeVisible({ timeout: 30000 });
  await expect.poll(state).toMatchObject({ month: 6, weatherMode: 'rain', borrowed: true });
  await page.locator('[data-room-object="clock"]').press('Enter');
  await page.locator('[data-clock-present]').click();
  await expect.poll(state).toMatchObject({ weatherMode: 'auto', borrowed: false });
  await dial.press('Escape');
  await expect(room).toHaveAttribute('data-world-mode', 'roam');
  await expect(page.locator('.space-world__canvas')).toBeFocused();
  expect(errors).toEqual([]);
});

test('riverside life follows the dial backwards, weather and the localised folded clock', async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem('space:cafe:theme:v2', 'jiangnan');
    localStorage.setItem('space:cafe:onboarding:v1', 'seen');
    localStorage.setItem('space:cafe:music-enabled:v1', 'no');
  });
  await page.goto('/space/');
  const clock = page.locator('[data-magic-clock]');
  await page.locator('.season-visit').click({ timeout: 40000 });
  const hour = page.locator('[data-clock-hour]');
  const activity = async (name: string) => expect(clock).toHaveAttribute('data-town-scene', name);
  await page.locator('[data-clock-season=summer]').click();
  await activity('fireflies');
  await page.locator('[data-clock-weather=rain]').click();
  await activity('evening');
  await page.locator('[data-clock-weather=clear]').click();
  await activity('fireflies');
  await page.locator('[data-clock-season=winter]').click();
  await activity('snow');
  await hour.selectOption('23');
  await activity('sleep');
  await hour.selectOption('17');
  await activity('home');
  await hour.selectOption('7');
  await activity('market');
  const fold = page.locator('[data-clock-fold]');
  await fold.click();
  await expect(fold).toContainText('Morning market');
  const bounds = await clock.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await fold.click();
  await page.locator('[data-clock-exit]').click();
  await expect(clock).toBeHidden();
  expect(errors).toEqual([]);
});

test('the festival window releases its canvas and returns focus to the study', async ({ page, isMobile }) => {
  test.setTimeout(90000);
  await page.clock.setFixedTime(new Date('2027-01-01T00:15:00+08:00'));
  await page.addInitScript(() => {
    localStorage.setItem('space:cafe:theme:v2', 'jiangnan');
    localStorage.setItem('space:cafe:onboarding:v1', 'seen');
    localStorage.setItem('space:cafe:music-enabled:v1', 'no');
  });
  await page.goto(isMobile ? '/space/' : '/zh/space/', { waitUntil: 'domcontentloaded' });
  const invite = page.locator('[data-ny-invite]');
  const stage = page.locator('[data-ny-stage]');
  await invite.click({ timeout: 45000 });
  await expect(stage.locator('canvas')).toBeVisible({ timeout: 15000 });
  await stage.locator('.ny-launch').click();
  await stage.locator('.ny-tools button').first().click();
  await expect(stage).toHaveAttribute('data-curtains', 'closed');
  await stage.locator('.ny-invitation').click();
  await expect(stage).toHaveAttribute('data-curtains', 'open');
  await page.keyboard.press('Escape');
  await expect(stage.locator('canvas')).toHaveCount(0);
  await expect(invite).toBeFocused();
});
