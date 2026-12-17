import { useEffect, useEffectEvent, useRef, useState } from "react";

import {
	ChevronDown,
	Menu,
	X,
	Plus,
	ClipboardList,
	CircleCheck,
	AlertCircle,
} from "lucide-react";
import {
	type Section,
	Brand,
	Navigation,
	currentSection,
	sections,
} from "./Navigation";
import { TaskRows } from "./Rows";
import { Editor } from "./Editor";
import { useList } from "./storage";
import {
	type Task,
	createTask,
	active,
	completed,
	removed,
	move,
	restore,
	toggle,
	trash,
	titleOf,
	rename,
} from "./tasks";

function highlight(id: string) {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	requestAnimationFrame(() => {
		const target =
			document.querySelector(`[data-task="${CSS.escape(id)}"]`) ??
			document.querySelector('.group[aria-expanded="false"]');
		target?.animate(
			[{ backgroundColor: "#c6f0d8" }, { backgroundColor: "transparent" }],
			{ duration: 480 },
		);
	});
}

export function App() {
	const { tasks, collapsed, update, fold, error, retry } = useList();
	const [section, setSection] = useState<Section>(
		() => currentSection() ?? "all",
	);
	const [notice, setNotice] = useState("");
	useEffect(() => {
		if (!notice) return;
		const timeout = setTimeout(() => setNotice(""), 1600);
		return () => clearTimeout(timeout);
	}, [notice]);
	const [drawer, setDrawer] = useState(false);
	const [menu, setMenu] = useState<string | null>(null);
	const [adding, setAdding] = useState(false);
	const [draft, setDraft] = useState("");
	const [editing, setEditing] = useState<Task | null>(null);
	const [text, setText] = useState("");
	const [purge, setPurge] = useState<Task | "all" | null>(null);
	const confirm = useRef<HTMLDialogElement>(null);
	const todo = active(tasks),
		done = completed(tasks),
		bin = removed(tasks);
	const counts = {
		all: todo.length + done.length,
		active: todo.length,
		completed: done.length,
		trash: bin.length,
	};
	const showActive = section === "all" || section === "active";
	const allDone = showActive && !todo.length && done.length > 0;
	const original = tasks.find((t) => t.id === editing?.id);
	const conflict =
		editing &&
		(!original || original.deleted || original.name !== editing.name);
	const editingHere =
		editing &&
		original &&
		!original.deleted &&
		(section === "all"
			? !original.done || !collapsed
			: section === (original.done ? "completed" : "active"));
	function navigate(i: Section) {
		if (currentSection() !== i) history.pushState(null, "", sections[i].path);
		setSection(i);
		setMenu(null);
		window.scrollTo(0, 0);
	}
	const handleHistory = useEffectEvent(() => {
		if (editing && !finish()) {
			history.pushState(null, "", sections[section].path);
			document.querySelector("textarea")?.focus();
			return;
		}
		setPurge(null);
		const target = currentSection();
		if (!target) history.replaceState(null, "", sections.all.path);
		setSection(target ?? "all");
		setDrawer(false);
		setMenu(null);
	});
	useEffect(() => {
		function sync() {
			handleHistory();
		}

		function escapeMenu(e: KeyboardEvent) {
			if (e.key === "Escape") setMenu(null);
		}
		window.addEventListener("keydown", escapeMenu);
		sync();
		window.addEventListener("popstate", sync);
		return () => {
			window.removeEventListener("popstate", sync);
			window.removeEventListener("keydown", escapeMenu);
		};
	}, []);
	useEffect(() => {
		if (purge) confirm.current?.showModal();
		else confirm.current?.close();
	}, [purge]);
	function startAdd() {
		setAdding(true);
		setMenu(null);
		window.scrollTo(0, 0);
		document.querySelector("textarea")?.focus();
	}
	function add() {
		const item = createTask(draft);
		update((list) => [item, ...list]);
		setDraft("");
		if (!showActive) navigate("all");
		highlight(item.id);
	}
	function finish() {
		if (!editing) return true;
		const name = titleOf(text);
		if (!name || conflict) return false;
		if (name !== editing.name) update((list) => rename(list, editing.id, name));
		setEditing(null);
		return true;
	}
	const controls = {
		menu,
		open: setMenu,
		adjacent: (task: Task, step: number) => {
			const group = task.done ? done : todo;
			return group[group.indexOf(task) + step];
		},
		move: (from: string, to: string) => {
			setMenu(null);
			update((list) => move(list, from, to));
		},
		edit: (t: Task) => {
			setAdding(false);
			setMenu(null);
			setEditing(t);
			setText(t.name);
		},
		toggle: (id: string) => {
			const item = tasks.find((t) => t.id === id);
			if (item) {
				setNotice(
					(item.done ? "Снова в работе — " : "Выполнено — ") + item.name,
				);
				highlight(id);
			}
			setMenu(null);
			update((list) => toggle(list, id));
		},
		restore: (id: string) => {
			setMenu(null);
			update((list) => restore(list, id));
		},
		remove: (t: Task) => {
			setNotice("");
			setMenu(null);
			if (t.deleted) setPurge(t);
			else update((list) => trash(list, t.id));
		},
	};
	const editor =
		editing && !conflict ? (
			<Editor
				key={editing.id}
				editing
				value={text}
				change={setText}
				submit={finish}
				cancel={() => setEditing(null)}
			/>
		) : null;
	const rowProps = {
		disabled: !!editing && (!titleOf(text) || !!conflict),
		controls,
		editing: editor ? editing?.id : undefined,
		editor,
	};
	const [emptyText, hint] = allDone
		? ["Все задачи выполнены!", "Можно немного отдохнуть."]
		: {
				all: ["Здесь пока нет задач", "Добавьте первое дело, чтобы начать."],
				active: ["Нет активных задач", "Новые задачи появятся здесь."],
				completed: [
					"Нет выполненных задач",
					"Отмечайте задачи выполненными, и они появятся здесь.",
				],
				trash: ["Корзина пуста", "Здесь можно восстановить удалённые задачи."],
			}[section];
	const EmptyIcon = allDone
		? CircleCheck
		: section === "all"
			? ClipboardList
			: sections[section].icon;
	return (
		<div
			className="app"
			onClickCapture={(e) => {
				const target = e.target as Element;
				if (menu && !target.closest(".actions,.more")) setMenu(null);
				if (editing && !target.closest(".editor,.conflict") && !finish()) {
					e.preventDefault();
					e.stopPropagation();
					document.querySelector("textarea")?.focus();
				}
			}}
		>
			<Navigation
				section={section}
				counts={counts}
				navigate={navigate}
				add={startAdd}
				open={drawer}
				close={() => setDrawer(false)}
			/>
			<header>
				<button
					type="button"
					className="icon"
					aria-label="Открыть разделы"
					onClick={() => setDrawer(true)}
				>
					<Menu />
				</button>
				<Brand />
			</header>
			<main>
				<span className="sr-only" aria-live="polite">
					{notice}
				</span>
				<div className="heading">
					<h1>{sections[section].title}</h1>
					<div className="heading-actions">
						{section === "trash" && bin.length > 0 && (
							<button
								type="button"
								className="danger clear-trash"
								aria-label="Очистить корзину"
								onClick={() => setPurge("all")}
							>
								<X size={17} aria-hidden="true" />
								<span>
									Очистить<span className="trash-word"> корзину</span>
								</span>
							</button>
						)}
						{!adding && (
							<button
								type="button"
								className="add primary"
								onClick={startAdd}
								aria-label="Добавить задачу"
							>
								<Plus size={19} />
								<span>Добавить задачу</span>
							</button>
						)}
					</div>
				</div>
				{error && (
					<div role="alert" className="warning">
						<AlertCircle size={18} />
						<span>
							{error} Изменения хранятся в памяти и могут пропасть после
							перезагрузки.
						</span>
						<button type="button" onClick={retry}>
							Повторить попытку
						</button>
					</div>
				)}
				{conflict && (
					<div className="conflict" role="alert">
						<strong>
							{original && !original.deleted
								? "Задача изменена в другой вкладке"
								: "Задача удалена в другой вкладке"}
						</strong>
						{original && !original.deleted && (
							<p>Сохранено — {original.name}</p>
						)}
						<p>Ваш текст — {text}</p>
						<div className="buttons">
							<button type="button" onClick={() => setEditing(null)}>
								{!original || original.deleted
									? "Отмена"
									: "Оставить сохранённую"}
							</button>
							<button
								type="button"
								className="primary"
								disabled={!titleOf(text)}
								onClick={() => {
									if (!original || original.deleted) {
										update((list) => [createTask(text), ...list]);
										navigate("all");
									} else
										update((list) => rename(list, original.id, titleOf(text)));
									setEditing(null);
								}}
							>
								{!original || original.deleted
									? "Создать новую задачу"
									: "Сохранить мою версию"}
							</button>
						</div>
					</div>
				)}
				{editing && !editingHere && editor}
				{adding && (
					<Editor
						value={draft}
						change={setDraft}
						submit={add}
						cancel={() => {
							setAdding(false);
							setDraft("");
						}}
					/>
				)}
				{(counts[section] === 0 || allDone) && !adding && (
					<div className="empty" role="status">
						<EmptyIcon size={34} strokeWidth={1.5} />
						<div>
							<h2>{emptyText}</h2>
							<p>{hint}</p>
						</div>
					</div>
				)}
				{showActive && <TaskRows items={todo} {...rowProps} />}
				{section === "all" && done.length > 0 && (
					<button
						type="button"
						className="group"
						aria-expanded={!collapsed}
						onClick={fold}
					>
						<ChevronDown size={18} />
						Выполненные ({done.length})
					</button>
				)}
				{(section === "completed" || (section === "all" && !collapsed)) && (
					<TaskRows items={done} {...rowProps} />
				)}
				{section === "trash" && <TaskRows items={bin} trash {...rowProps} />}
			</main>
			<dialog
				ref={confirm}
				aria-labelledby="confirm-title"
				aria-describedby="confirm-description"
				className="confirm"
				onCancel={() => setPurge(null)}
			>
				<h2 id="confirm-title">
					{purge === "all" ? "Очистить корзину?" : "Удалить задачу навсегда?"}
				</h2>
				<div id="confirm-description">
					{purge && purge !== "all" && (
						<p className="purge-name">{purge.name}</p>
					)}
					<p>
						{purge === "all"
							? "После очистки восстановить задачи нельзя."
							: "После удаления восстановить задачу нельзя."}
					</p>
				</div>
				<div className="buttons">
					<button
						type="button"
						className="cancel"
						onClick={() => setPurge(null)}
					>
						Отмена
					</button>
					<button
						type="button"
						className="danger"
						onClick={() => {
							update((list) =>
								list.filter(
									(t) => !t.deleted || (purge !== "all" && t.id !== purge?.id),
								),
							);
							setPurge(null);
						}}
					>
						<X size={17} aria-hidden="true" />
						Удалить навсегда
					</button>
				</div>
			</dialog>
		</div>
	);
}
