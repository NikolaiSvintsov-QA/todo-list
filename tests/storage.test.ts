import { test } from "node:test";
import assert from "node:assert/strict";
import { decode, mergeLists } from "../src/storage";
import { createTask } from "../src/tasks";
test("отличает первый запуск от ошибки чтения и дублирования идентификаторов", () => {
	const t = createTask("Работа");
	assert.deepEqual(decode(null), { tasks: [], collapsed: false });
	assert.throws(() => decode("{"));
	assert.throws(() =>
		decode(JSON.stringify({ tasks: [t, t], collapsed: false })),
	);
	assert.throws(() => decode('{"tasks":[null],"collapsed":true}'));
});

test("параллельное создание, переименование и сворачивание сохраняются вместе", () => {
	const a = createTask("А"),
		b = createTask("Б"),
		c = createTask("В");
	const base = { tasks: [a], collapsed: false };
	const renamed = { ...a, name: "А1" };
	assert.deepEqual(
		mergeLists(
			base,
			{ tasks: [b, renamed], collapsed: false },
			{ tasks: [c, a], collapsed: true },
		),
		{ tasks: [b, c, renamed], collapsed: true },
	);
});
test("одновременные правки одной задачи и удаление не перезаписываются", () => {
	const a = createTask("А");
	const base = { tasks: [a], collapsed: false };
	const local = { ...base, tasks: [{ ...a, name: "Б" }] };
	for (const tasks of [[], [{ ...a, name: "В" }]])
		assert.equal(mergeLists(base, local, { ...base, tasks }), null);
});
test("сортировка совместима с независимой правкой, разные перестановки требуют решения", () => {
	const a = createTask("А"),
		b = createTask("Б"),
		c = createTask("В");
	const base = { tasks: [a, b, c], collapsed: false };
	const local = { ...base, tasks: [c, a, b] };
	const renamed = { ...b, name: "Б1" };
	assert.deepEqual(
		mergeLists(base, local, { ...base, tasks: [a, renamed, c] })?.tasks,
		[c, a, renamed],
	);
	assert.equal(mergeLists(base, local, { ...base, tasks: [b, c, a] }), null);
});
