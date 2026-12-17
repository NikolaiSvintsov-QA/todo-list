import { useEffect, useRef, useState, useCallback } from "react";
import { type Task, titleOf } from "./tasks";

type Data = { tasks: Task[]; collapsed: boolean; revision?: number };
// На GitHub Pages разные проекты одного пользователя делят localStorage.
const base = import.meta.env?.BASE_URL ?? "/";
const key = base === "/" ? "task-list:v1" : `${base}task-list:v1`;
const initial: Data = { tasks: [], collapsed: false };

export function decode(raw: string | null): Data {
	if (raw === null) return initial;
	const data = JSON.parse(raw);
	const ids = new Set<string>();
	const date = (v: unknown) =>
		v === null || (typeof v === "number" && Number.isSafeInteger(v) && v > 0);
	if (
		data?.revision !== undefined &&
		(!Number.isSafeInteger(data.revision) || data.revision < 0)
	)
		throw new Error("Версия списка");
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
			(t.doneOrder !== undefined &&
				(!t.done || !Number.isSafeInteger(t.doneOrder) || t.doneOrder > 0)) ||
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

// Если вкладки изменили разные задачи, переносим локальные изменения
// на последнюю сохранённую версию. Спорные изменения не перезаписываем.
export function mergeLists(base: Data, local: Data, remote: Data): Data | null {
	const byId = (data: Data) =>
		new Map(data.tasks.map((task) => [task.id, task]));
	const before = byId(base),
		ours = byId(local),
		theirs = byId(remote);
	const equal = (a?: Task, b?: Task) => JSON.stringify(a) === JSON.stringify(b);
	const merged = new Map(theirs);
	for (const id of new Set([...before.keys(), ...ours.keys()])) {
		const old = before.get(id),
			next = ours.get(id),
			saved = theirs.get(id);
		if (equal(old, next)) continue;
		if (!equal(old, saved) && !equal(next, saved)) return null;
		if (next) merged.set(id, next);
		else merged.delete(id);
	}
	const common = (data: Data) =>
		data.tasks
			.map((t) => t.id)
			.filter((id) => before.has(id) && ours.has(id) && theirs.has(id));
	const order = (data: Data) => JSON.stringify(common(data));
	const localOrder = order(local);
	const original = order(base);
	const remoteOrder = order(remote);
	if (
		localOrder !== original &&
		remoteOrder !== original &&
		localOrder !== remoteOrder
	)
		return null;
	const primary = localOrder === original ? remote : local;
	const secondary = primary === local ? remote : local;
	const ids = new Set(
		[...secondary.tasks.filter((t) => !before.has(t.id)), ...primary.tasks].map(
			(t) => t.id,
		),
	);
	const tasks = Array.from(ids).flatMap((id) => merged.get(id) ?? []);
	return {
		tasks,
		collapsed:
			local.collapsed === base.collapsed ? remote.collapsed : local.collapsed,
	};
}

// При мгновенной перезагрузке браузер отменяет ожидание Web Lock.
// Передаём новой странице только уже подтверждённое действие этой вкладки.
const interruptedKey = `${key}:interrupted`;
function clearInterrupted() {
	try {
		sessionStorage.removeItem(interruptedKey);
	} catch {
		/* Хранилище вкладки недоступно. */
	}
}
function resume() {
	try {
		const saved = sessionStorage.getItem(interruptedKey);
		if (saved) {
			const { raw, data } = JSON.parse(saved);
			if (raw !== null && typeof raw !== "string") return read();
			decode(raw);
			return {
				data: decode(JSON.stringify(data)),
				raw: raw as string | null,
				error: "",
				interrupted: true,
			};
		}
	} catch {
		/* Хранилище вкладки может быть недоступно. */
	}
	return read();
}

export function useList() {
	const [snapshot, setSnapshot] = useState(resume);
	const state = useRef(snapshot);
	const pending = useRef("interrupted" in snapshot);
	const writing = useRef(false);
	const lastWrite = useRef<{ base: string | null; revision: number } | null>(
		null,
	);
	const publish = useCallback((next: typeof snapshot) => {
		state.current = next;
		setSnapshot(next);
	}, []);
	const save = useCallback(
		(data: Data, retry = false) => {
			const previous = state.current;
			pending.current = true;
			publish({ ...previous, data });
			if (previous.error && !retry) return;
			// При перезагрузке Firefox может начать чтение раньше обработчика pagehide.
			try {
				sessionStorage.setItem(
					interruptedKey,
					JSON.stringify({ raw: previous.raw, data }),
				);
			} catch {
				clearInterrupted();
			}
			if (writing.current) return;
			writing.current = true;
			function fail(error: string) {
				clearInterrupted();
				writing.current = false;
				publish({ ...state.current, error });
			}
			function commit() {
				const fresh = read();
				if (fresh.error) return fail(fresh.error);
				const current = state.current;
				let next = current.data;
				if (fresh.raw !== current.raw) {
					let base: Data;
					try {
						base = decode(current.raw);
					} catch {
						return fail("Сохранённые данные изменились.");
					}
					const merged = mergeLists(base, next, fresh.data);
					if (!merged)
						return fail(
							"Конфликт изменений в двух вкладках. Скопируйте свои правки перед обновлением страницы.",
						);
					next = merged;
				}
				try {
					const revision = (fresh.data.revision ?? 0) + 1;
					const raw = JSON.stringify({ ...next, revision });
					localStorage.setItem(key, raw);
					lastWrite.current = { base: fresh.raw, revision };
					clearInterrupted();
					pending.current = false;
					writing.current = false;
					publish({ data: next, raw, error: "" });
				} catch (e) {
					fail(
						e instanceof DOMException && e.name === "QuotaExceededError"
							? "В хранилище нет места."
							: "Запись в хранилище недоступна.",
					);
				}
			}
			// Все действия до выдачи блокировки уже отражены в state.current.
			try {
				if (navigator.locks)
					void navigator.locks
						.request(key, commit)
						.catch(() => fail("Не удалось получить доступ к записи."));
				else commit();
			} catch {
				fail("Запись в хранилище недоступна.");
			}
		},
		[publish],
	);
	useEffect(() => {
		function sync(e: StorageEvent) {
			if ((e.key !== key && e.key !== null) || pending.current) return;
			const fresh = read();
			if (fresh.error) {
				publish({ ...state.current, error: fresh.error });
				return;
			}
			if (fresh.raw === state.current.raw) return;
			const last = lastWrite.current;
			lastWrite.current = null;
			// Две вкладки могут прочесть один снимок до доставки события storage.
			// Если они создали одну и ту же версию, повторяем слияние от общего предка.
			if (last && fresh.data.revision === last.revision) {
				state.current = { ...state.current, raw: last.base };
				save(state.current.data);
				return;
			}
			publish(fresh);
		}
		window.addEventListener("storage", sync);
		return () => window.removeEventListener("storage", sync);
	}, [publish, save]);
	useEffect(() => {
		if ("interrupted" in state.current && !state.current.error)
			save(state.current.data);
	}, [save]);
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
