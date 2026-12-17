import { useEffect, useRef, useState } from "react";

import {
	ChevronDown,
	Menu,
	X,
	Plus,
	Trash2,
	ClipboardList,
	CircleCheck,
	AlertCircle,
} from "lucide-react";
import { Brand, Navigation, currentSection, sections } from "./Navigation";
import { SortableRows, Row } from "./Rows";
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
} from "./tasks";

export function App() {
	const { tasks, collapsed, update, fold, error, retry } = useList();
	const [section, setSection] = useState(() => Math.max(0, currentSection()));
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
	const counts = [
		todo.length + done.length,
		todo.length,
		done.length,
		bin.length,
	];
	const allDone = !todo.length && done.length > 0 && section < 2;
	const original = tasks.find((t) => t.id === editing?.id);
	const conflict =
		editing &&
		(!original || original.deleted || original.name !== editing.name);
	const editingHere =
		editing &&
		original &&
		!original.deleted &&
		(section === 0
			? !original.done || !collapsed
			: section === (original.done ? 2 : 1));
	function navigate(i: number) {
		if (currentSection() !== i) history.pushState(null, "", sections[i].path);
		setSection(i);
		setMenu(null);
		window.scrollTo(0, 0);
	}
	useEffect(() => {
		function sync() {
			const i = currentSection();
			if (i < 0) history.replaceState(null, "", "/");
			setSection(Math.max(0, i));
			setDrawer(false);
			setMenu(null);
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
		if (section > 1) navigate(0);
		if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
			requestAnimationFrame(() =>
				document
					.querySelector(".row")
					?.animate(
						[
							{ backgroundColor: "#ceefdc" },
							{ backgroundColor: "transparent" },
						],
						{ duration: 500 },
					),
			);
	}
	function finish() {
		if (!editing) return true;
		const name = titleOf(text);
		if (!name || conflict) return false;
		if (name !== editing.name)
			update((list) =>
				list.map((t) => (t.id === editing.id ? { ...t, name } : t)),
			);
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
			setMenu(null);
			update((list) => toggle(list, id));
		},
		restore: (id: string) => {
			setMenu(null);
			update((list) => restore(list, id));
		},
		remove: (t: Task) => {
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
	const emptyText = allDone
		? "Все задачи выполнены!"
		: [
				"Здесь пока нет задач",
				"Нет активных задач",
				"Нет выполненных задач",
				"Корзина пуста",
			][section];
	const EmptyIcon = allDone
		? CircleCheck
		: section === 3
			? Trash2
			: ClipboardList;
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
				index={section}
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
				<div className="heading">
					<h1>{sections[section].title}</h1>
					{section === 3 && bin.length > 0 && (
						<button
							type="button"
							className="danger clear-trash"
							onClick={() => setPurge("all")}
						>
							<X size={17} aria-hidden="true" />
							Очистить корзину
						</button>
					)}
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
										navigate(0);
									} else
										update((list) =>
											list.map((t) =>
												t.id === original.id
													? { ...t, name: titleOf(text) }
													: t,
											),
										);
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
				{adding ? (
					<Editor
						value={draft}
						change={setDraft}
						submit={add}
						cancel={() => {
							setAdding(false);
							setDraft("");
						}}
					/>
				) : (
					<button type="button" className="add" onClick={startAdd}>
						<Plus />
						Добавить задачу
					</button>
				)}
				{(counts[section] === 0 || allDone) && !adding && (
					<div className="empty">
						<EmptyIcon size={34} strokeWidth={1.5} />
						{emptyText}
					</div>
				)}
				{section < 2 && <SortableRows items={todo} {...rowProps} />}
				{section === 0 && done.length > 0 && (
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
				{(section === 2 || (section === 0 && !collapsed)) && (
					<SortableRows items={done} {...rowProps} />
				)}
				{section === 3 &&
					bin.map((t) => <Row key={t.id} task={t} controls={controls} />)}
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
