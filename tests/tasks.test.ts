import { test } from "node:test";
import assert from "node:assert/strict";
import { titleOf } from "../src/tasks";

test("нормализация названия и предел в 255 графем", () => {
	assert.equal(titleOf("  Купить\r\nхлеб  "), "Купить хлеб");
	assert.equal(titleOf("  "), "");
	const title = `${"а".repeat(254)}👨‍👩‍👧‍👦`;
	assert.equal(titleOf(title), title);
	assert.equal(titleOf(`${title}!`), "");
});
import { createTask, toggle, trash, restore, move, active } from "../src/tasks";
test("после перестановки восстановление идёт перед следующим соседом", () => {
	const list = ["А", "Б", "В"].map((name) => createTask(name));
	const deleted = trash(list, list[1].id);
	const sorted = move(deleted, list[2].id, list[0].id);
	assert.deepEqual(
		active(restore(sorted, list[1].id)).map((t) => t.name),
		["Б", "В", "А"],
	);
});
test("одноимённые задачи независимы, корзина сохраняет время завершения", () => {
	const list = [createTask("Дом"), createTask("Дом")];
	const id = list[0].id;
	const done = toggle(list, id);
	const back = restore(trash(done, id), id);
	assert.ok(done[0].done);
	assert.equal(back[0].done, done[0].done);
	assert.deepEqual(active(back), [list[1]]);
	assert.deepEqual(
		active(toggle(back, id)).map((t) => t.id),
		list.map((t) => t.id),
	);
});
