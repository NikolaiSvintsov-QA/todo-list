import { test } from "node:test";
import assert from "node:assert/strict";
import { decode } from "../src/storage";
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
