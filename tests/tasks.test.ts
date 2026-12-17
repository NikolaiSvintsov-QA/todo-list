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
import {
	createTask,
	toggle,
	trash,
	restore,
	move,
	active,
	completed,
} from "../src/tasks";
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

test("ручной порядок выполненных сохраняет даты и не меняет активные задачи", () => {
	const [a, b, c, d] = ["А", "Б", "В", "Г"].map(createTask);
	const list = [a, { ...b, done: 100 }, c, { ...d, done: 200 }];
	assert.deepEqual(
		completed(list).map((t) => t.id),
		[d.id, b.id],
	);
	const sorted = move(list, b.id, d.id);
	assert.deepEqual(
		completed(sorted).map((t) => t.done),
		[100, 200],
	);
	assert.deepEqual(active(sorted), [a, c]);
	assert.equal(move(sorted, b.id, a.id), sorted);
	const restored = restore(trash(sorted, b.id), b.id);
	assert.deepEqual(
		completed(restored).map((t) => t.id),
		[b.id, d.id],
	);
	const again = toggle(toggle(sorted, d.id), d.id);
	assert.deepEqual(
		completed(again).map((t) => t.id),
		[d.id, b.id],
	);
});
test("порядок завершения и удаления при одинаковом времени браузера", () => {
	const a = createTask("А"),
		b = createTask("Б");
	const stamp = Date.now() + 10000;
	const list = toggle([{ ...a, done: stamp }, b], b.id);
	assert.equal(completed(list)[0].id, b.id);
	const deleted = trash([{ ...a, deleted: stamp }, b], b.id);
	assert.ok(Number(deleted[1].deleted) > stamp);
});
