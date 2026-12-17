import { expect, test } from "@playwright/test";
test.beforeEach(async ({ page }) => {
	await page.goto("/");
});
test("добавление, выполнение, удаление и повторный вход", async ({ page }) => {
	await page.locator("main").getByText("Добавить задачу").click();
	const field = page.getByRole("textbox");
	for (const name of ["Дом", "Работа", "Покупки"]) {
		await field.fill(name);
		await field.press("Enter");
		await expect(field).toBeFocused();
	}
	await field.press("Escape");
	await page.getByRole("checkbox", { name: "Работа" }).click();
	await page.getByRole("button", { name: "Действия: Покупки" }).click();
	await page.getByText("Удалить", { exact: true }).click();
	await page.reload();
	await expect(page.getByRole("checkbox", { name: "Работа" })).toBeChecked();
	await expect(page.getByRole("checkbox", { name: "Дом" })).not.toBeChecked();
	await expect(page.getByText("Покупки")).toHaveCount(0);
	await page.getByRole("link", { name: "Корзина" }).click();
	await expect(page.getByText("Покупки")).toBeVisible();
	await page.getByRole("link", { name: /Все задачи/ }).click();
	const work = page.getByRole("checkbox", { name: "Работа" });
	for (let i = 0; i < 3; i++) await work.click();
	await page.reload();
	await expect(work).not.toBeChecked();
	await expect(page.locator("main .name")).toHaveCount(2);
	await expect(page.locator(".done")).toHaveCount(0);
	await expect(page.getByText("Покупки")).toHaveCount(0);
});

test("мобильное меню, длинная строка и прямые ссылки", async ({
	page,
}, info) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page
		.getByRole("button", { name: "Добавить задачу", exact: true })
		.filter({ visible: true })
		.click();
	const field = page.getByRole("textbox");
	const long = "а".repeat(255);
	await field.fill(`${long}!`);
	await expect(page.getByRole("alert")).toBeVisible();
	await field.fill(long);
	await page
		.getByRole("button", { name: "Добавить задачу", exact: true })
		.click();
	await field.press("Escape");
	for (const w of [320, 375, 390, 430, 768, 1024, 1440]) {
		await page.setViewportSize({ width: w, height: 660 });
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBe(true);
	}
	await page.setViewportSize({ width: 320, height: 568 });
	await page.getByRole("button", { name: /Действия:/ }).click();
	await expect(page.locator("strong")).toHaveText(long);
	await page.getByText("Удалить", { exact: true }).click();
	await page.getByRole("button", { name: "Открыть разделы" }).click();
	await page.screenshot({
		animations: "disabled",
		path: info.outputPath("drawer.png"),
	});
	await page.getByRole("link", { name: "Корзина" }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole("heading", { name: "Корзина" })).toBeVisible();
	await page.getByRole("button", { name: /Действия:/ }).click();
	await page.getByText("Восстановить", { exact: true }).click();
	await expect(page.getByText("Корзина пуста")).toBeVisible();
});
test("ручной порядок, редактирование и сворачивание", async ({
	page,
}, info) => {
	await page.locator("main .add").click();
	const field = page.getByRole("textbox");
	for (const text of [
		"Оплатить интернет",
		"Отправить документы",
		"Забрать заказ",
		"Записаться к стоматологу",
		"Купить продукты",
		"Подготовить презентацию для встречи с командой и проверить данные за квартал",
	]) {
		await field.fill(text);
		await field.press("Enter");
	}
	await field.press("Escape");
	for (const name of ["Отправить документы", "Оплатить интернет"])
		await page.getByRole("checkbox", { name }).click();
	await page.mouse.move(0, 0);
	await page.screenshot({
		animations: "disabled",
		path: info.outputPath("desktop.png"),
	});
	await page.setViewportSize({ width: 375, height: 720 });
	await page.screenshot({
		animations: "disabled",
		path: info.outputPath("phone.png"),
	});
	const handle = page.getByRole("button", {
		name: "Переместить: Купить продукты",
	});
	await handle.focus();
	await page.keyboard.press("Space");
	await expect(handle).toHaveAttribute("aria-pressed", "true");
	await page.keyboard.press("ArrowUp");
	await expect(page.locator("main .name").first()).toHaveText(
		"Купить продукты",
	);
	await page.keyboard.press("Escape");
	await expect(page.locator("main .name").nth(1)).toHaveText("Купить продукты");
	await handle.focus();
	await page.keyboard.press("Space");
	await page.keyboard.press("ArrowUp");
	await page.keyboard.press("Space");
	await expect(page.locator("main .name").first()).toHaveText(
		"Купить продукты",
	);
	await page.getByText("Купить продукты", { exact: true }).click();
	await field.fill("Купить хлеб");
	await field.press("Enter");
	await page.locator(".group").click();
	await page.reload();
	await expect(page.locator("main .name").first()).toHaveText("Купить хлеб");
	await expect(page.locator(".group")).toHaveAttribute(
		"aria-expanded",
		"false",
	);
});
test("ошибка чтения не приводит к перезаписи данных", async ({ page }) => {
	await page.evaluate(() => localStorage.setItem("task-list:v1", "{"));
	await page.reload();
	await expect(page.getByRole("alert")).toBeVisible();
	await page.locator("main .add").click();
	await page.getByRole("textbox").fill("Новая");
	await page.getByRole("textbox").press("Enter");
	await expect(page.getByText("Новая", { exact: true })).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem("task-list:v1"))).toBe(
		"{",
	);
});
test("перенос мышью, сохранение позиции и восстановление", async ({ page }) => {
	await page.locator("main .add").click();
	const field = page.getByRole("textbox");
	for (const name of ["В", "Б", "А"]) {
		await field.fill(name);
		await field.press("Enter");
	}
	await field.press("Escape");
	const handle = (n: string) =>
		page.getByRole("button", { name: `Переместить: ${n}` });
	const from = await handle("Б").boundingBox();
	const to = await handle("А").boundingBox();
	if (!from || !to) throw new Error("Нет ручек перетаскивания");
	await page.mouse.move(from.x + 12, from.y + 18);
	await page.mouse.down();
	await page.mouse.move(from.x + 12, from.y + 6);
	await expect(page.locator(".dragging")).toBeVisible();
	await page.mouse.move(to.x + 12, to.y + 18, { steps: 10 });
	await page.mouse.up();
	await page.reload();
	await expect(page.locator("main .name")).toHaveText(["Б", "А", "В"]);
});
test("другая вкладка меняет название во время редактирования", async ({
	page,
	context,
}) => {
	await page.locator("main .add").click();
	const field = page.getByRole("textbox");
	await field.fill("Отчёт");
	await field.press("Enter");
	await field.press("Escape");
	const other = await context.newPage();
	await other.goto("/");
	await other.getByText("Отчёт", { exact: true }).click();
	await other.getByRole("textbox").fill("Доклад");
	await page.getByText("Отчёт", { exact: true }).click();
	await field.fill("Презентация");
	await field.press("Enter");
	await other.getByText("Сохранить мою версию").click();
	await expect(page.getByText("Доклад", { exact: true })).toBeVisible();
});

test("ошибочная правка защищена, валидная сохраняется по клику вне", async ({
	page,
}) => {
	await page.locator("main .add").click();
	const field = page.getByRole("textbox");
	for (const name of ["Дом", "Клуб"]) {
		await field.fill(name);
		await field.press("Enter");
	}
	await field.press("Escape");
	await page.getByText("Клуб", { exact: true }).click();
	await field.fill(" ");
	await page.getByRole("checkbox", { name: "Дом" }).click();
	await expect(page.getByRole("checkbox", { name: "Дом" })).not.toBeChecked();
	await expect(field).toBeFocused();
	await field.fill("Парк");
	await page.getByRole("heading").click();
	await page.reload();
	await expect(page.getByText("Парк", { exact: true })).toBeVisible();
});
test("окончательное удаление требует подтверждения", async ({ page }) => {
	await page.locator("main .add").click();
	await page.getByRole("textbox").fill("Доклад");
	await page.getByRole("textbox").press("Enter");
	await page.getByRole("textbox").press("Escape");
	await page.getByRole("button", { name: "Действия: Доклад" }).click();
	await page.getByText("Удалить", { exact: true }).click();
	await page.getByRole("link", { name: "Корзина" }).click();
	await page
		.getByRole("button", { name: "Очистить корзину", exact: true })
		.click();
	await page.getByRole("dialog").getByText("Отмена").click();
	await expect(page.getByText("Доклад", { exact: true })).toBeVisible();
	await page
		.getByRole("button", { name: "Очистить корзину", exact: true })
		.click();
	await page.getByRole("dialog").getByText("Удалить навсегда").click();
	await page.reload();
	await expect(page.getByText("Корзина пуста")).toBeVisible();
});
