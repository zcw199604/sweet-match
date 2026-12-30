import { test, expect } from '@playwright/test';

// 隔墙狙击（ARCADE 41）：单机对电脑 + 联机（连 playwright.config.js 里起的本机房间服务）。
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('pao-pw', 'e2eTestPass1'); localStorage.setItem('pao-name', '测试员'); });
});

const kit = (page, fn, arg) => page.evaluate(([source, value]) => new Function('kit', 'arg', `return (${source})(kit, arg)`)(window.__arcade.kit, value), [fn.toString(), arg]);
async function open(page) {
  await page.goto('/');
  await page.locator('body[data-ready]').waitFor();
  await page.locator('.arcade-card[data-mode="wallshot"]').click();
  await expect(page.locator('#score-text')).toContainText('回合');
}

test('隔墙狙击 单机：躲的时候按钮能走、能换姿势；狙的时候照着头打一枪就赢；换难度会重开', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await expect(page.locator('.mode-tab[data-tab="online"]')).toBeVisible();
  // 先轮到谁是随机的：轮到电脑狙就先当一回躲的人
  if (await kit(page, (k) => k.view.sniper !== k.view.seat)) {
    const x0 = await kit(page, (k) => k.view.body.x);
    const right = await kit(page, (k) => k.locate('right'));
    await page.mouse.move(right.x, right.y);
    await page.mouse.down();
    await expect.poll(() => kit(page, (k) => k.view.body.x)).toBeGreaterThan(x0 + 10);
    await page.mouse.up();
    const crouch = await kit(page, (k) => k.locate('crouch'));
    await page.mouse.click(crouch.x, crouch.y);
    await expect.poll(() => kit(page, (k) => k.view.body.pose)).toBe('crouch');
    // 快进到电脑开枪那几秒：准星在哪、怎么移动的都画给躲的人看
    await kit(page, (k) => k.skip());
    await expect.poll(() => kit(page, (k) => k.trail.length)).toBeGreaterThan(3);
    expect(await kit(page, (k) => ({ x: typeof k.rivalAim?.x, y: typeof k.rivalAim?.y }))).toEqual({ x: 'number', y: 'number' });
    // 然后到换边
    await expect.poll(() => kit(page, (k) => k.view.phase), { timeout: 16_000 }).not.toBe('aim');
    if (await kit(page, (k) => k.view.status === 'playing')) {
      await kit(page, (k) => k.skip());
      await expect.poll(() => kit(page, (k) => k.view.sniper === k.view.seat)).toBe(true);
    }
  }
  if (await kit(page, (k) => k.view.status === 'playing')) {
    await kit(page, (k) => k.skip());
    await expect.poll(() => kit(page, (k) => k.view.phase)).toBe('aim');
    // 电脑还在跑动：读位置和开枪放在同一步里
    expect(await kit(page, (k) => k.fireAt(k.headSpot.x, k.headSpot.y))).toBe(true);
  }
  await expect(page.locator('.kit-card')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.kit-card')).toContainText(/你赢了|电脑赢了|平局/);
  await page.locator('.kit-again').first().click();
  await expect(page.locator('.kit-card')).toBeHidden();
  expect(await kit(page, (k) => k.view.turn)).toBe(1);
  await page.locator('[data-kit-action="level"]').click();
  await expect(page.locator('[data-kit-action="level"]')).toHaveText('电脑：困难');
  expect(errors).toEqual([]);
});

async function player(browser, name) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 900, height: 1200 } });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(`${name}: ${error.message}`));
  page.on('dialog', (dialog) => dialog.accept());
  await page.addInitScript(() => { localStorage.setItem('pao-pw', 'e2eTestPass1'); localStorage.setItem('pao-name', '测试员'); });
  return page;
}
const game = (page, fn, arg) => page.evaluate(([source, value]) => new Function('g', 'arg', `return (${source})(g, arg)`)(window.__arcade.kit.game, value), [fn.toString(), arg]);

test('隔墙狙击 联机：两人进房后自动开局，一人狙一人躲，狙击的人看不到藏好的人，爆头分出胜负', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', '联机流程只在桌面跑一遍');
  test.setTimeout(45_000);   // 光是等躲藏阶段就要 5 秒，机器忙时默认的 20 秒不够
  const a = await player(browser, 'A'), b = await player(browser, 'B');
  for (const p of [a, b]) { await p.goto('/'); await p.locator('body[data-ready]').waitFor(); await p.locator('.arcade-card[data-mode="wallshot"]').click(); await p.locator('.mode-tab[data-tab="online"]').click(); }
  await a.locator('.online-primary').click();
  const code = (await a.locator('.online-code').innerText()).trim();
  await b.locator('.online-join input').fill(code);
  await b.locator('.online-join .online-secondary').click();
  for (const p of [a, b]) await expect.poll(() => p.evaluate(() => window.__arcade.kit?.game?.view?.phase ?? null), { timeout: 8000 }).toBe('hide');
  const sniperSeat = await game(a, (g) => g.view.sniper);
  const [shooter, hider] = (await game(a, (g) => g.view.seat)) === sniperSeat ? [a, b] : [b, a];
  expect(await game(shooter, (g) => g.view.body)).toBeNull();
  const body = await game(hider, (g) => g.view.body);
  expect(body).not.toBeNull();
  await expect.poll(() => game(shooter, (g) => g.view.phase), { timeout: 9000 }).toBe('aim');
  // 狙击的人挪准星，躲的人那边看到同一个位置，并且留下走过的轨迹
  const from = await game(shooter, (g) => g.aim);
  const box = await shooter.locator('.kit-wrap canvas').boundingBox();
  const spot = await game(shooter, (g) => g.spot(60, 150));
  expect(spot.y).toBeGreaterThan(box.y);
  await shooter.mouse.move(spot.x, spot.y, { steps: 6 });
  await expect.poll(() => game(hider, (g) => Math.hypot(g.rivalAim.x - 60, g.rivalAim.y - 150))).toBeLessThan(3);
  const trail = await game(hider, (g) => g.trail);
  expect(trail.length).toBeGreaterThan(3);
  // 起点那个点可能刚好满 1.8 秒被清掉，剩下的第一个点是平滑跟随迈出的第一步（全程约 150，一步约 40）
  expect(Math.hypot(trail[0].x - from.x, trail[0].y - from.y)).toBeLessThan(75);
  await game(shooter, (g, p) => g.fireAt(p.x, p.y), await game(hider, (g) => g.headSpot));
  await expect(shooter.locator('.kit-card')).toContainText('你赢了', { timeout: 8000 });
  await expect(hider.locator('.kit-card')).toContainText('对手获胜');
  await expect(shooter.locator('.online-after')).toContainText('再来一局');
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test('隔墙狙击 直连：对方的准星直接传过来；藏好的位置不发给对方；命中仍由服务端判', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', '联机流程只在桌面跑一遍');
  test.setTimeout(45_000);
  const a = await player(browser, 'A'), b = await player(browser, 'B');
  for (const p of [a, b]) {
    await p.addInitScript(() => {
      window.__direct = [];
      const send = RTCDataChannel.prototype.send;
      RTCDataChannel.prototype.send = function (data) { const [type, m] = JSON.parse(data); if (type === 'peer') window.__direct.push(m); return send.call(this, data); };
      // 服务端转来的准星一律改成角落里的固定点：下面看到的准星只可能来自直连
      const get = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data').get;
      Object.defineProperty(MessageEvent.prototype, 'data', { configurable: true, get() {
        const data = get.call(this);
        if (!(this.target instanceof WebSocket) || typeof data !== 'string' || !data.startsWith('["state"')) return data;
        const m = JSON.parse(data);
        if (m[1].view?.aim) m[1].view.aim = { x: 1, y: 1 };
        return JSON.stringify(m);
      } });
    });
    await p.goto('/'); await p.locator('body[data-ready]').waitFor(); await p.locator('.arcade-card[data-mode="wallshot"]').click(); await p.locator('.mode-tab[data-tab="online"]').click();
  }
  await a.locator('.online-primary').click();
  const code = (await a.locator('.online-code').innerText()).trim();
  await b.locator('.online-join input').fill(code);
  await b.locator('.online-join .online-secondary').click();
  for (const p of [a, b]) await expect(p.locator('#game-stage')).toHaveAttribute('data-latency', /^直连 \d+ ms$/, { timeout: 10_000 });
  const [shooter, hider] = (await game(a, (g) => g.view.seat)) === (await game(a, (g) => g.view.sniper)) ? [a, b] : [b, a];
  const box = await shooter.locator('.kit-wrap canvas').boundingBox(), spot = await game(shooter, (g) => g.spot(60, 150));
  expect(spot.y).toBeGreaterThan(box.y);
  await shooter.mouse.move(spot.x, spot.y, { steps: 6 });
  await expect.poll(() => game(hider, (g) => Math.hypot(g.rivalAim.x - 60, g.rivalAim.y - 150))).toBeLessThan(3);
  // 开局的位置都藏得住：发给对方的只有「看不见」，没有坐标
  const sent = await hider.evaluate(() => window.__direct);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((m) => m.body === null && !('x' in m) && !('pose' in m))).toBe(true);
  expect(await game(shooter, (g) => g.view.body)).toBeNull();
  await expect.poll(() => game(shooter, (g) => g.view.phase), { timeout: 9000 }).toBe('aim');
  await game(shooter, (g, p) => g.fireAt(p.x, p.y), await game(hider, (g) => g.headSpot));
  await expect(shooter.locator('.kit-card')).toContainText('你赢了', { timeout: 8000 });
  await expect(hider.locator('.kit-card')).toContainText('对手获胜');
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.context().close(); await b.context().close();
});
