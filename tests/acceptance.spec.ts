import { test, expect, type Page } from "@playwright/test";

async function create(page: Page, ...names: string[]) {
	await page.locator("main .add").click();
	const input = page.getByRole("textbox");
	for (const name of names) {
		await input.fill(name);
		await input.press("Enter");
	}
	await input.press("Escape");
}
test.beforeEach(async ({ page }) => {
	await page.goto("/");
});

test("дубликаты с переносами строк и разметкой редактируются независимо", async ({
	page,
}) => {
	const text = "  <b>Тест</b>\n🌿 ";
	await create(page, text, text);
	const rows = page.locator(".name");
	await expect(rows).toHaveText(["<b>Тест</b> 🌿", "<b>Тест</b> 🌿"]);
	await rows.first().click();
	await page.getByRole("textbox").fill("Я");
	await page.keyboard.press("Enter");
	await page.locator(".more").last().click();
	await page.getByText("Удалить", { exact: true }).click();
	await page.reload();
	await expect(rows).toHaveText(["Я"]);
	await page.goto("/trash");
	await expect(rows).toHaveText(["<b>Тест</b> 🌿"]);
});

test("клавиатура на 320 px, полный цикл для длинной задачи", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	const input = page.getByRole("textbox");
	await page.locator("main .add").press("Enter");
	await expect(input).toBeFocused();
	await input.fill("   ");
	await input.press("Enter");
	await expect(page.locator(".name")).toHaveCount(0);
	await input.fill("я".repeat(255));
	await input.press("Enter");
	await input.press("Escape");
	await page.getByRole("checkbox").press("Space");
	await page.locator(".more").press("Enter");
	await expect(page.getByText("Редактировать")).toBeFocused();
	await page.keyboard.press("ArrowDown");
	await expect(page.getByText("Удалить", { exact: true })).toBeFocused();
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
	await page.keyboard.press("Enter");
	await expect(page.locator(".name")).toHaveCount(0);
	await page.goto("/trash");
	await expect(page.locator(".name")).toHaveText("я".repeat(255));
});

test("сворачивание, добавление из выполненных и сохранение статуса после правки", async ({
	page,
}) => {
	await create(page, "Обед", "Тренировка");
	await page.getByRole("checkbox", { name: "Обед" }).click();
	await page.locator(".group").click();
	await page.getByRole("checkbox", { name: "Тренировка" }).click();
	await page.reload();
	await expect(page.locator(".group")).toHaveAttribute(
		"aria-expanded",
		"false",
	);
	await expect(page.locator(".group")).toContainText("(2)");
	await page.goto("/completed");
	await page.locator(".name").last().click();
	await page.getByRole("textbox").fill("Ужин");
	await page.keyboard.press("Enter");
	await expect(page.locator(".done")).toHaveText(["Тренировка", "Ужин"]);
	await create(page, "Душ");
	await expect(page).toHaveURL("/");
	await expect(page.locator(".name").first()).toHaveText("Душ");
});

test("пять удалений, восстановление средней задачи и отмена обоих подтверждений", async ({
	page,
}) => {
	await create(page, "А", "Б", "В", "Г", "Д");
	for (let i = 0; i < 5; i++) {
		await page.locator(".more").first().click();
		await page.getByText("Удалить", { exact: true }).click();
	}
	await page.goto("/trash");
	await page
		.getByRole("button", { name: "Восстановить: В", exact: true })
		.click();
	await page.locator(".more").first().click();
	await page.getByRole("button", { name: "Удалить навсегда" }).click();
	await page.keyboard.press("Escape");
	await page.locator(".clear-trash").click();
	await page.getByRole("dialog").getByText("Отмена").click();
	await expect(page.locator(".name")).toHaveText(["А", "Б", "Г", "Д"]);
	await page.locator(".clear-trash").click();
	await page.getByRole("dialog").getByText("Удалить навсегда").click();
	await page.reload();
	await expect(page.locator(".empty h2")).toHaveText("Корзина пуста");
	await page.goto("/");
	await expect(page.locator(".name")).toHaveText(["В"]);
});

test("перенос в активных, отмена и общий порядок после перезагрузки", async ({
	page,
}) => {
	await page.goto("/active");
	await create(page, "В", "Б", "А");
	await page.locator(".grip").last().press("Space");
	for (const key of [
		"ArrowUp",
		"ArrowUp",
		"Space",
		"Space",
		"ArrowDown",
		"Escape",
	])
		await page.keyboard.press(key);
	await page.getByRole("link", { name: /Все задачи/ }).click();
	await page.reload();
	await expect(page.locator(".name")).toHaveText(["В", "А", "Б"]);
});

test("конфликт правок с выбором уже сохранённой версии", async ({
	page,
	context,
}) => {
	await create(page, "До");
	const other = await context.newPage();
	await other.goto("/");
	await page.locator(".name").click();
	await page.getByRole("textbox").fill("Мой вариант");
	await other.locator(".name").click();
	await other.getByRole("textbox").fill("После");
	await other.keyboard.press("Enter");
	await expect(page.locator(".conflict")).toContainText("Мой вариант");
	await expect(page.locator(".conflict")).toContainText("После");
	await page.getByText("Оставить сохранённую").click();
	for (const tab of [page, other]) {
		await tab.reload();
		await expect(tab.locator(".name")).toHaveText("После");
	}
});
