const segmenter = new Intl.Segmenter("ru", { granularity: "grapheme" });
export function titleOf(value: string) {
	const text = value.replace(/\r\n?|\n/g, " ").trim();
	let count = 0;
	for (const _ of segmenter.segment(text)) if (++count > 255) return "";
	return text;
}

export type Task = {
	id: string;
	name: string;
	done: number | null;
	doneOrder?: number;
	deleted: number | null;
	before?: string;
	after?: string;
};
export function createTask(name: string): Task {
	const title = titleOf(name);
	if (!title) throw new Error("Недопустимое название задачи");
	return { id: crypto.randomUUID(), name: title, done: null, deleted: null };
}
export const active = (list: Task[]) =>
	list.filter((t) => !t.done && !t.deleted);
// Без ручной сортировки новые и ранее сохранённые задачи идут по дате.
const doneRank = (task: Task) => task.doneOrder ?? Number(task.done);
const byCompletion = (a: Task, b: Task) => doneRank(b) - doneRank(a);
export const completed = (list: Task[]) =>
	list.filter((t) => t.done && !t.deleted).sort(byCompletion);
export const removed = (list: Task[]) =>
	list
		.filter((t) => t.deleted)
		.sort((a, b) => Number(b.deleted) - Number(a.deleted));
function remember(list: Task[], t: Task) {
	const items = active(list);
	const i = items.indexOf(t);
	return { ...t, before: items[i - 1]?.id, after: items[i + 1]?.id };
}
export function trash(list: Task[], id: string) {
	return list.map((t) =>
		t.id === id
			? { ...(t.done ? t : remember(list, t)), deleted: Date.now() }
			: t,
	);
}
// У двух прежних соседей мог измениться порядок. Сначала ищем следующего.
function insertBack(list: Task[], t: Task) {
	const rest = list.filter((item) => item.id !== t.id);
	const indexOf = (id?: string) =>
		rest.findIndex((item) => !item.done && !item.deleted && item.id === id);
	const next = indexOf(t.after);
	const prev = indexOf(t.before);
	rest.splice(next >= 0 ? next : prev >= 0 ? prev + 1 : rest.length, 0, t);
	return rest;
}
export function restore(list: Task[], id: string) {
	const t = list.find((t) => t.id === id);
	if (!t?.deleted) return list;
	if (!t.done) return insertBack(list, { ...t, deleted: null });
	return list.map((item) => (item === t ? { ...item, deleted: null } : item));
}
export function toggle(list: Task[], id: string) {
	const t = list.find((t) => t.id === id);
	if (!t || t.deleted) return list;
	if (t.done)
		return insertBack(list, { ...t, done: null, doneOrder: undefined });
	return list.map((item) =>
		item === t ? { ...remember(list, t), done: Date.now() } : item,
	);
}
export function move(list: Task[], from: string, to: string) {
	const isDone = !!list.find((t) => t.id === from)?.done;
	const items = isDone ? completed(list) : active(list);
	const i = items.findIndex((t) => t.id === from);
	const j = items.findIndex((t) => t.id === to);
	if (i < 0 || j < 0 || i === j) return list;
	items.splice(j, 0, items.splice(i, 1)[0]);
	if (!isDone) return items.concat(list.filter((t) => t.done || t.deleted));
	// Сохраняем места удалённых задач до восстановления. Новые завершения
	// получают приоритет по времени над всеми ручными позициями.
	const slots = list.filter((t) => t.done).sort(byCompletion);
	let cursor = 0;
	const ranks = new Map(
		slots.map((slot, index) => [
			slot.deleted ? slot.id : items[cursor++].id,
			-index,
		]),
	);
	return list.map((t) => (t.done ? { ...t, doneOrder: ranks.get(t.id) } : t));
}
