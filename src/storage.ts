import { useEffect, useRef, useState, useCallback } from "react";
import { type Task, titleOf } from "./tasks";

type Data = { tasks: Task[]; collapsed: boolean };
const key = "task-list:v1";
const initial: Data = { tasks: [], collapsed: false };

export function decode(raw: string | null): Data {
	if (raw === null) return initial;
	const data = JSON.parse(raw);
	const ids = new Set<string>();
	const date = (v: unknown) =>
		v === null || (typeof v === "number" && Number.isSafeInteger(v) && v > 0);
	if (typeof data?.collapsed !== "boolean" || !Array.isArray(data.tasks))
		throw new Error("Формат списка");
	for (const t of data.tasks) {
		if (
			typeof t?.id !== "string" ||
			!t.id ||
			ids.has(t.id) ||
			typeof t.name !== "string" ||
			!t.name ||
			titleOf(t.name) !== t.name ||
			!date(t.done) ||
			!date(t.deleted)
		)
			throw new Error("Формат задачи");
		ids.add(t.id);
	}
	return data;
}

function read() {
	try {
		const raw = localStorage.getItem(key);
		try {
			return { data: decode(raw), raw, error: "" };
		} catch {
			return { data: initial, raw, error: "Сохранённые данные повреждены." };
		}
	} catch {
		return { data: initial, raw: null, error: "Хранилище недоступно." };
	}
}

export function useList() {
	const [snapshot, setSnapshot] = useState(read);
	const state = useRef(snapshot);
	const pending = useRef(false);
	const publish = useCallback((next: typeof snapshot) => {
		state.current = next;
		setSnapshot(next);
	}, []);
	useEffect(() => {
		function sync(e: StorageEvent) {
			if ((e.key === key || e.key === null) && !pending.current) {
				const fresh = read();
				publish(fresh.error ? { ...state.current, error: fresh.error } : fresh);
			}
		}
		window.addEventListener("storage", sync);
		return () => window.removeEventListener("storage", sync);
	}, [publish]);

	function save(data: Data, retry = false) {
		const previous = state.current;
		pending.current = true;
		function fail(error: string) {
			publish({ ...previous, data, error });
		}
		if (previous.error && !retry) return fail(previous.error);
		const fresh = read();
		if (fresh.error) return fail(fresh.error);
		if (fresh.raw !== previous.raw)
			return fail(
				"Список изменился в другом окне. Сохранённая версия защищена.",
			);
		try {
			const raw = JSON.stringify(data);
			localStorage.setItem(key, raw);
			pending.current = false;
			publish({ data, raw, error: "" });
		} catch (e) {
			fail(
				e instanceof DOMException && e.name === "QuotaExceededError"
					? "В хранилище нет места."
					: "Запись в хранилище недоступна.",
			);
		}
	}
	function retry() {
		if (!pending.current) {
			const fresh = read();
			publish(fresh.error ? { ...state.current, error: fresh.error } : fresh);
			return;
		}
		save(state.current.data, true);
	}
	return {
		...snapshot.data,
		error: snapshot.error,
		retry,
		update: (change: (tasks: Task[]) => Task[]) =>
			save({ ...state.current.data, tasks: change(state.current.data.tasks) }),
		fold: () =>
			save({ ...state.current.data, collapsed: !state.current.data.collapsed }),
	};
}
