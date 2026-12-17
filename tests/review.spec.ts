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
	await expect(page.locator("main .name")).toHaveCount(Math.min(count, 300));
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

test("свёрнутая группа не скрывает редактор при завершении в другой вкладке", async ({
	page,
	context,
}) => {
	await seed(page, 2);
	await page.getByRole("checkbox", { name: "Задача 1" }).click();
	const group = page.locator(".group");
	await group.click();
	await expect(group).toHaveAttribute("aria-expanded", "false");
	const other = await context.newPage();
	await other.goto("/");
	await page.getByText("Задача 2", { exact: true }).click();
	const field = page.getByRole("textbox");
	await field.fill("");
	await other.getByRole("checkbox", { name: "Задача 2" }).click();
	await expect(group).toContainText("(2)");
	await expect(field).toBeVisible();
	await expect(field).toHaveValue("");
	await field.press("Escape");
	await expect(field).toHaveCount(0);
	await group.click();
	await expect(page.getByRole("checkbox", { name: "Задача 2" })).toBeChecked();
	await page.getByRole("link", { name: "Корзина" }).click();
	await expect(page).toHaveURL(/\/trash$/);
});

test("две вкладки сохраняют независимые правки по очереди", async ({
	page,
	context,
}) => {
	await seed(page, 2);
	const other = await context.newPage();
	await other.goto("/");
	await other.getByRole("checkbox", { name: "Задача 2" }).waitFor();
	// Удерживаем блокировку, чтобы обе вкладки начали с одной версии списка.
	await page.evaluate(
		() =>
			new Promise<void>((ready) => {
				navigator.locks.request(
					"task-list:v1",
					() =>
						new Promise<void>((release) => {
							window.addEventListener("unlock", () => release(), {
								once: true,
							});
							ready();
						}),
				);
			}),
	);
	await Promise.all(
		[page, other].map((tab, i) =>
			tab.getByRole("checkbox", { name: `Задача ${i + 1}` }).click(),
		),
	);
	await expect
		.poll(() =>
			page.evaluate(
				async () =>
					(await navigator.locks.query()).pending?.filter(
						(lock) => lock.name === "task-list:v1",
					).length,
			),
		)
		.toBe(2);
	// Перезагрузка до выдачи блокировки не должна терять вторую правку.
	await other.reload();
	await expect(other.getByRole("checkbox", { name: "Задача 2" })).toBeChecked();
	await page.evaluate(() => window.dispatchEvent(new Event("unlock")));
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					JSON.parse(localStorage.getItem("task-list:v1") ?? "{}").tasks.filter(
						(t: { done: number | null }) => t.done,
					).length,
			),
		)
		.toBe(2);
	for (const tab of [page, other]) {
		await expect(tab.locator("input:checked")).toHaveCount(2);
		await expect(tab.getByRole("alert")).toHaveCount(0);
		await tab.reload();
		await expect(tab.locator("input:checked")).toHaveCount(2);
	}
});

test("при пустой правке ручки заблокированы до отмены", async ({ page }) => {
	await seed(page, 3);
	await page.getByText("Задача 1", { exact: true }).click();
	const field = page.getByRole("textbox");
	await field.fill("");
	const grip = page.locator(".grip").first();
	await expect(grip).toBeDisabled();
	await grip.dragTo(page.locator(".grip").last());
	await expect(page.locator(".dragging")).toHaveCount(0);
	await field.press("Escape");
	await expect(grip).toBeEnabled();
	await expect(page.locator("main .name")).toHaveText([
		"Задача 1",
		"Задача 2",
		"Задача 3",
	]);
});

test("индикатор привязан к цели и исчезает вне списка", async ({ page }) => {
	await seed(page, 3);
	const grips = page.locator(".grip");
	const start = await grips.first().boundingBox();
	const end = await grips.last().boundingBox();
	if (!start || !end) throw Error("Нет ручек");
	await page.mouse.move(start.x + 10, start.y + 15);
	await page.mouse.down();
	await page.mouse.move(start.x + 10, start.y + 5);
	await expect(page.locator(".dragging")).toBeVisible();
	await page.mouse.move(end.x + 10, end.y + 14, { steps: 10 });
	const marker = page.locator(".drop-after");
	await expect(marker).toHaveText("Задача 3");
	const box = await marker.boundingBox();
	await page.mouse.move(end.x + 15, end.y + 22);
	await expect.poll(() => marker.boundingBox()).toEqual(box);
	await page.mouse.move(2, 2);
	await expect(page.locator(".drop-after,.drop-before")).toHaveCount(0);
	await page.mouse.up();
	await expect(page.locator("main .name")).toHaveText([
		"Задача 1",
		"Задача 2",
		"Задача 3",
	]);
});

test("разделы сохраняют положение заголовка и формы", async ({ page }) => {
	await seed(page, 24);
	await page.getByRole("checkbox", { name: "Задача 1", exact: true }).click();
	await page
		.getByRole("button", { name: "Действия: Задача 2", exact: true })
		.click();
	await page.getByText("Удалить", { exact: true }).click();
	for (const width of [1280, 881, 768, 761, 601, 461, 430, 375, 320]) {
		await page.setViewportSize({ width, height: 640 });
		for (const open of [false, true]) {
			if (open) {
				await page.locator("main .add").click();
				await page.getByRole("textbox").fill("Мой черновик");
			}
			const positions = () =>
				page.evaluate(() => {
					const point = (selector: string) => {
						const element = document.querySelector(selector);
						if (!element) throw new Error(selector);
						const { x, y } = element.getBoundingClientRect();
						return [x, y];
					};
					return {
						heading: point("h1"),
						action: point("main .add,main > .editor"),
						row: point("main .name"),
						nav: Array.from(
							document.querySelectorAll("aside nav a span"),
							(node) => node.getBoundingClientRect().x,
						),
					};
				});
			const initial = await positions();
			for (const name of ["Активные", "Выполненные", "Корзина", "Все задачи"]) {
				if (width <= 760)
					await page.getByRole("button", { name: "Открыть разделы" }).click();
				await page.getByRole("link", { name: new RegExp(name) }).click();
				await expect(
					page.getByRole("heading", { name, exact: true }),
				).toBeVisible();
				if (open)
					await expect(page.getByRole("textbox")).toHaveValue("Мой черновик");
				expect.soft(await positions(), `${width} ${name}`).toEqual(initial);
			}
			if (open)
				await page
					.getByText("Отмена", { exact: true })
					.filter({ visible: true })
					.click();
		}
	}
});

test("порядок выполненных общий для двух разделов, мыши, меню и клавиатуры", async ({
	page,
}) => {
	await seed(page, 4);
	for (const i of [1, 2, 3])
		await page.getByRole("checkbox", { name: `Задача ${i}` }).click();
	const done = page.locator(".name.done");
	const grip = (n: number) =>
		page.getByRole("button", { name: `Переместить: Задача ${n}` });
	await expect(done).toHaveText(["Задача 3", "Задача 2", "Задача 1"]);
	const start = await grip(1).boundingBox();
	const end = await grip(3).boundingBox();
	if (!start || !end) throw Error("Нет ручек выполненных задач");
	await page.mouse.move(start.x + 12, start.y + 18);
	await page.mouse.down();
	await page.mouse.move(start.x + 12, start.y + 6);
	await expect(page.locator(".dragging")).toBeVisible();
	await page.mouse.move(end.x + 12, end.y + 18, { steps: 10 });
	await expect(page.locator(".drop-before")).toHaveText("Задача 3");
	await page.mouse.up();
	await expect(done).toHaveText(["Задача 1", "Задача 3", "Задача 2"]);
	await expect(page.locator("main .name").first()).toHaveText("Задача 4");
	await page.getByRole("link", { name: /Выполненные/ }).click();
	await page.reload();
	await expect(done).toHaveText(["Задача 1", "Задача 3", "Задача 2"]);
	await grip(3).press("Space");
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("Space");
	await expect(done).toHaveText(["Задача 1", "Задача 2", "Задача 3"]);
	await page.setViewportSize({ width: 320, height: 640 });
	await page.getByRole("button", { name: "Действия: Задача 1" }).click();
	await expect(page.getByText("Переместить выше")).toHaveCount(0);
	await page.getByText("Переместить ниже").click();
	await page.goto("/");
	await expect(done).toHaveText(["Задача 2", "Задача 1", "Задача 3"]);
	await page.getByRole("button", { name: "Действия: Задача 3" }).click();
	await page.getByText("Переместить выше").click();
	await expect(done).toHaveText(["Задача 2", "Задача 3", "Задача 1"]);
});

test("одинаковый номер версии в разных вкладках не затирает соседнюю задачу", async ({
	page,
	context,
}) => {
	await seed(page, 2);
	const other = await context.newPage();
	await other.goto("/");
	const key = "task-list:v1";
	const initial = await other.evaluate(
		(k) => JSON.parse(localStorage.getItem(k) ?? "{}"),
		key,
	);
	await page.getByRole("checkbox", { name: "Задача 1" }).click();
	const saved = () =>
		page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), key);
	await expect.poll(async () => (await saved()).revision).toBe(1);
	// Имитируем запись второй вкладки до получения первой версии.
	initial.tasks[1].name = "Новая запись";
	await other.evaluate(
		({ key, initial }) =>
			localStorage.setItem(key, JSON.stringify({ ...initial, revision: 1 })),
		{ key, initial },
	);
	await expect.poll(async () => (await saved()).revision).toBe(2);
	await page.reload();
	await expect(page.getByRole("checkbox", { name: "Задача 1" })).toBeChecked();
	await expect(
		page.getByRole("checkbox", { name: "Новая запись" }),
	).toBeVisible();
});

test("подсказка восстановления и подтверждение удаления одной задачи", async ({
	page,
}, info) => {
	await seed(page, 2);
	for (const n of [1, 2]) {
		await page.getByRole("button", { name: `Действия: Задача ${n}` }).click();
		await page.getByText("Удалить", { exact: true }).click();
	}
	await page.goto("/trash");
	const restore = page.getByRole("button", { name: "Восстановить: Задача 1" });
	const hint = page.getByRole("tooltip");
	await restore.hover();
	await expect(hint).toHaveText("Восстановить");
	await page.screenshot({ path: info.outputPath("restore.png") });
	await page.keyboard.press("Escape");
	await expect(hint).toHaveCount(0);
	await page.mouse.move(0, 0);
	await page.keyboard.press("Tab");
	await restore.focus();
	await expect(hint).toBeVisible();
	await page.keyboard.press("Tab");
	await expect(hint).toHaveCount(0);
	await page.getByRole("button", { name: "Очистить корзину" }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Отмена")).toBeFocused();
	await page.screenshot({ path: info.outputPath("clear.png") });
	await page.keyboard.press("Escape");
	await expect(page.locator("main .name")).toHaveCount(2);
	await page.setViewportSize({ width: 320, height: 600 });
	await page.getByRole("button", { name: "Действия: Задача 2" }).click();
	await page.getByRole("button", { name: "Удалить навсегда" }).click();
	await expect(dialog.getByText("Задача 2")).toBeVisible();
	await page.screenshot({ path: info.outputPath("delete-mobile.png") });
	await dialog.getByText("Удалить навсегда").click();
	await page.reload();
	await expect(page.locator("main .name")).toHaveText(["Задача 1"]);
});

test("длинный список открывает последнюю задачу при прокрутке", async ({
	page,
}) => {
	await seed(page, 650);
	const more = page.locator(".load-more");
	for (const n of [600, 650]) {
		await more.scrollIntoViewIfNeeded();
		await expect(page.locator("main .name")).toHaveCount(n);
	}
	await page.getByRole("checkbox", { name: "Задача 650" }).click();
	await page.reload();
	await expect(
		page.getByRole("checkbox", { name: "Задача 650" }),
	).toBeChecked();
	await expect(page.locator('aside [data-section="all"] small')).toHaveText(
		"650",
	);
});

test("клик вне группы отменяет незавершённый перенос", async ({ page }) => {
	await seed(page, 2);
	const grip = page.locator(".grip").first();
	await grip.press("Space");
	await page.keyboard.press("ArrowDown");
	await expect(page.locator(".name").first()).toHaveText("Задача 2");
	await page.locator("main .add").click();
	await page.keyboard.press("Escape");
	await expect(page.locator(".name").first()).toHaveText("Задача 1");
});

test("пустые разделы, история браузера и сохранение черновика", async ({
	page,
}) => {
	await page.goto("/unknown");
	await expect(page).toHaveURL("/");
	await expect(page.locator(".empty")).toContainText("Добавьте первое дело");
	for (const [path, title] of [
		["active", "Нет активных задач"],
		["completed", "Нет выполненных задач"],
		["trash", "Корзина пуста"],
	]) {
		await page.locator(`aside [data-section="${path}"]`).click();
		await expect(page.locator(".empty h2")).toHaveText(title);
	}
	await page.locator("main .add").click();
	const input = page.getByRole("textbox");
	await input.fill("Встреча");
	await page.goBack();
	await expect(page).toHaveURL(/completed$/);
	await expect(input).toHaveValue("Встреча");
	await page.goForward();
	await input.press("Enter");
	await expect(page).toHaveURL("/");
	await input.press("Escape");
	await page.getByRole("checkbox").click();
	await expect(page.locator(".empty h2")).toHaveText("Все задачи выполнены!");
	await page.locator(".name").click();
	await input.fill("");
	await page.goBack();
	await expect(input).toBeFocused();
	await expect(page).toHaveURL("/");
	await input.press("Escape");
});

test("после обновления меню и диалог закрыты, удаление не подтверждено", async ({
	page,
}) => {
	await seed(page, 1);
	await page.locator(".more").click();
	await page.reload();
	await expect(page.locator(".actions")).toHaveCount(0);
	await page.locator(".more").click();
	await page.getByText("Удалить", { exact: true }).click();
	await page.goto("/trash");
	await page.locator(".clear-trash").click();
	await page.reload();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(page.locator(".name")).toHaveText("Задача 1");
});

test("повторная попытка после запрета чтения возвращает сохранённые задачи", async ({
	page,
}) => {
	await seed(page, 2);
	await page.addInitScript(() => {
		const original = Storage.prototype.getItem;
		Storage.prototype.getItem = function (key) {
			if (this === localStorage)
				throw new DOMException("Access denied", "SecurityError");
			return original.call(this, key);
		};
		window.addEventListener("allow-read", () => {
			Storage.prototype.getItem = original;
		});
	});
	await page.reload();
	const retry = page.getByText("Повторить попытку");
	await retry.click();
	await expect(page.getByRole("alert")).toBeVisible();
	await page.evaluate(() => window.dispatchEvent(new Event("allow-read")));
	await retry.click();
	await expect(page.getByRole("alert")).toHaveCount(0);
	await expect(page.locator(".name")).toHaveCount(2);
});

for (const recreate of [false, true])
	test(`удаление во второй вкладке, создать копию — ${recreate}`, async ({
		page,
		context,
	}) => {
		await seed(page, 1);
		const other = await context.newPage();
		await other.goto("/");
		await page.locator(".name").click();
		await page.getByRole("textbox").fill("Изменения");
		await other.locator(".more").click();
		await other.getByText("Удалить", { exact: true }).click();
		await page
			.locator(".conflict")
			.getByRole("button", {
				name: recreate ? "Создать новую задачу" : "Отмена",
			})
			.click();
		await page.reload();
		await expect(page.locator(".name")).toHaveCount(recreate ? 1 : 0);
		if (recreate) await expect(page.locator(".name")).toHaveText("Изменения");
		await page.goto("/trash");
		await expect(page.locator(".name")).toHaveText("Задача 1");
	});
