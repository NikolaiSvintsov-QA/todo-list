import { expect, test, type Page } from "@playwright/test";

async function seed(page: Page, count: number) {
	await page.goto("/");
	await page.evaluate((n) => {
		const tasks = Array.from({ length: n }, (_, i) => ({
			id: crypto.randomUUID(),
			name: `Задача ${i + 1}`,
			done: null,
			deleted: null,
		}));
		localStorage.setItem(
			"task-list:v1",
			JSON.stringify({ tasks, collapsed: false }),
		);
	}, count);
	await page.reload();
	await expect(page.locator("main .name")).toHaveCount(count);
}

test("250 задач, добавление 251-й, изменение и перезагрузка", async ({
	page,
}) => {
	await seed(page, 250);
	await page.locator("main .add").click();
	const input = page.getByRole("textbox");
	await input.fill("Задача 251");
	await input.press("Enter");
	await input.press("Escape");
	await expect(page.locator("main .name").first()).toHaveText("Задача 251");
	await page.getByRole("checkbox", { name: "Задача 250", exact: true }).click();
	await page.reload();
	await expect(page.locator("main .name")).toHaveCount(251);
	await expect(
		page.getByRole("checkbox", { name: "Задача 250", exact: true }),
	).toBeChecked();
	await expect(page.getByRole("alert")).toHaveCount(0);
});

test("восстановление двух статусов, отмена и подтверждение очистки", async ({
	page,
}) => {
	await seed(page, 5);
	await page.getByRole("checkbox", { name: "Задача 2" }).click();
	for (const n of [1, 2, 3, 4]) {
		await page.getByRole("button", { name: `Действия: Задача ${n}` }).click();
		await page.getByText("Удалить", { exact: true }).click();
	}
	await page.goto("/trash");
	for (const n of [1, 2])
		await page
			.getByRole("button", { name: `Восстановить: Задача ${n}` })
			.click();
	const clear = page.getByRole("button", { name: "Очистить корзину" });
	await clear.click();
	await page.getByRole("dialog").getByText("Отмена").click();
	await expect(page.locator("main .name")).toHaveCount(2);
	await clear.click();
	await page.getByRole("dialog").getByText("Удалить навсегда").click();
	await page.reload();
	await expect(page.getByText("Корзина пуста")).toBeVisible();
	await expect(clear).toHaveCount(0);
	await page.goto("/");
	await expect(page.locator("main .name")).toHaveCount(3);
	await expect(
		page.getByRole("checkbox", { name: "Задача 1" }),
	).not.toBeChecked();
	await expect(page.getByRole("checkbox", { name: "Задача 2" })).toBeChecked();
	await expect(
		page.getByRole("checkbox", { name: "Задача 5" }),
	).not.toBeChecked();
});

test("при нехватке места сохранённый список остаётся целым", async ({
	page,
}) => {
	await seed(page, 2);
	await page.evaluate(() => {
		Storage.prototype.setItem = () => {
			throw new DOMException("full", "QuotaExceededError");
		};
	});
	await page.getByRole("checkbox", { name: "Задача 1" }).click();
	await expect(page.getByRole("alert")).toContainText("В хранилище нет места");
	await page.reload();
	await expect(page.locator("main .name")).toHaveCount(2);
	await expect(
		page.getByRole("checkbox", { name: "Задача 1" }),
	).not.toBeChecked();
});
