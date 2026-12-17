import { expect, test } from '@playwright/test';

test('the portrait responds to the pointer and switches back from the photograph', async ({ page }) => {
	await page.goto('/');
	const portrait = page.getByRole('button', { name: 'Switch between portrait and points' });
	await expect(page.locator('main canvas')).toBeVisible();
	await portrait.hover();
	await expect(page.locator('.xy')).toHaveText(/face\s+x \d+\s+y \d+/);
	await portrait.click();
	await expect(page.locator('.gesture')).toContainText('return to points');
	await portrait.press('Enter');
	await expect(page.locator('.gesture')).toContainText('Move through');
});

test('cities, skill icons and projects share one p5 canvas', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('main canvas')).toBeVisible();
	const select = (name: string) => page.getByRole('button', { name, exact: true }).click();
	const stage = page.getByRole('main');
	await select('about');
	await expect(stage).toHaveAttribute('data-shape', 'Rabat');
	await select('Milan');
	await expect(stage).toHaveAttribute('data-shape', 'Milan');
	await select('skills');
	await expect(stage).toHaveAttribute('data-shape', 'React');
	await select('Svelte');
	await expect(stage).toHaveAttribute('data-shape', 'Svelte');
	await select('projects');
	await expect(stage).toHaveAttribute('data-shape', 'Tuts');
	await select('Tobito');
	await expect(stage).toHaveAttribute('data-shape', 'Tobito');
	await page.keyboard.press('Escape');
	await expect(stage).toHaveAttribute('data-shape', 'portrait');
	await expect(page.locator('main canvas')).toHaveCount(1);
});

test('a phone tap advances the project without horizontal overflow', async ({ browser }) => {
	const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true });
	await page.goto('/');
	await expect(page.locator('main canvas')).toBeVisible();
	await page.getByRole('button', { name: 'projects', exact: true }).tap();
	await page.locator('.hit').tap();
	await expect(page.getByText('Tobito', { exact: true })).toBeVisible();
	await expect(page.locator('.picks:visible')).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
	await page.close();
});
