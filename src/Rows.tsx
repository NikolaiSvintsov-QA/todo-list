import {
	type ReactNode,
	type KeyboardEvent,
	useState,
	useEffect,
	useLayoutEffect,
	useRef,
} from "react";
import {
	ArrowUp,
	ArrowDown,
	Check,
	Ellipsis,
	GripVertical,
	Pencil,
	Trash2,
	Undo2,
} from "lucide-react";
import {
	DndContext,
	PointerSensor,
	useSensor,
	useSensors,
	closestCenter,
	pointerWithin,
} from "@dnd-kit/core";
import {
	arrayMove,
	SortableContext,
	useSortable,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Task } from "./tasks";

type Controls = {
	menu: string | null;
	adjacent: (task: Task, step: number) => Task | undefined;
	move: (from: string, to: string) => void;
	open: (id: string | null) => void;
	edit: (task: Task) => void;
	toggle: (id: string) => void;
	remove: (task: Task) => void;
	restore: (id: string) => void;
};
function RestoreButton({
	task,
	restore,
}: {
	task: Task;
	restore: Controls["restore"];
}) {
	const [hint, setHint] = useState(false);
	useEffect(() => {
		if (!hint) return;
		function dismiss(event: globalThis.KeyboardEvent) {
			if (event.key === "Escape") setHint(false);
		}
		window.addEventListener("keydown", dismiss);
		return () => window.removeEventListener("keydown", dismiss);
	}, [hint]);
	return (
		<button
			type="button"
			className="icon restore"
			aria-label={`Восстановить: ${task.name}`}
			onPointerEnter={(event) => {
				if (event.pointerType === "mouse") setHint(true);
			}}
			onPointerLeave={() => setHint(false)}
			onFocus={(event) => {
				if (event.currentTarget.matches(":focus-visible")) setHint(true);
			}}
			onBlur={() => setHint(false)}
			onClick={() => restore(task.id)}
		>
			<Undo2 />
			{hint && <span role="tooltip">Восстановить</span>}
		</button>
	);
}
function Row({
	task: t,
	controls: c,
	grip,
}: {
	task: Task;
	controls: Controls;
	grip?: ReactNode;
}) {
	const expanded = c.menu === t.id;
	const menuButton = useRef<HTMLButtonElement>(null);
	const actions = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		if (expanded && menuButton.current?.matches(":focus-visible"))
			actions.current?.querySelector("button")?.focus();
	}, [expanded]);
	const above = expanded && !t.deleted ? c.adjacent(t, -1) : undefined;
	const below = expanded && !t.deleted ? c.adjacent(t, 1) : undefined;
	return (
		<div className={expanded ? "task expanded" : "task"}>
			<div className="row" data-task={t.id}>
				{grip || <span />}
				{t.deleted ? (
					<RestoreButton task={t} restore={c.restore} />
				) : (
					<label className="check">
						<input
							type="checkbox"
							checked={!!t.done}
							onChange={() => c.toggle(t.id)}
							aria-label={t.name}
						/>
						<span>
							<Check size={15} />
						</span>
					</label>
				)}
				<button
					type="button"
					title={t.name}
					className={t.done ? "name done" : "name"}
					onClick={() =>
						t.deleted ? c.open(expanded ? null : t.id) : c.edit(t)
					}
				>
					{t.name}
				</button>
				<button
					type="button"
					className="icon more"
					ref={menuButton}
					aria-expanded={expanded}
					aria-label={`Действия: ${t.name}`}
					onClick={() => c.open(expanded ? null : t.id)}
				>
					<Ellipsis />
				</button>
			</div>
			{expanded && (
				<div
					className="actions"
					role="toolbar"
					aria-orientation="vertical"
					aria-label="Действия с задачей"
					ref={actions}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							menuButton.current?.focus();
							return;
						}
						if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
						const buttons = Array.from(
							e.currentTarget.querySelectorAll("button"),
						);
						if (!(e.target instanceof HTMLButtonElement)) return;
						const index = buttons.indexOf(e.target);
						if (index < 0) return;
						e.preventDefault();
						buttons[
							(index + (e.key === "ArrowUp" ? -1 : 1) + buttons.length) %
								buttons.length
						].focus();
					}}
				>
					<strong>{t.name}</strong>
					{t.deleted ? (
						<button type="button" onClick={() => c.restore(t.id)}>
							<Undo2 />
							Восстановить
						</button>
					) : (
						<button type="button" onClick={() => c.edit(t)}>
							<Pencil />
							Редактировать
						</button>
					)}
					{above && (
						<button type="button" onClick={() => c.move(t.id, above.id)}>
							<ArrowUp />
							Переместить выше
						</button>
					)}
					{below && (
						<button type="button" onClick={() => c.move(t.id, below.id)}>
							<ArrowDown />
							Переместить ниже
						</button>
					)}
					<button type="button" className="danger" onClick={() => c.remove(t)}>
						<Trash2 />
						{t.deleted ? "Удалить навсегда" : "Удалить"}
					</button>
				</div>
			)}
		</div>
	);
}
function SortableRow({
	task,
	controls,
	position,
	disabled,
	onKeyDown,
}: {
	task: Task;
	controls: Controls;
	position?: number;
	disabled: boolean;
	onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
	const grip = useRef<HTMLButtonElement>(null);
	useLayoutEffect(() => {
		if (position !== undefined) grip.current?.focus();
	}, [position]);
	const {
		attributes,
		listeners,
		setNodeRef,
		setActivatorNodeRef,
		transform,
		transition,
		isDragging,
		isOver,
		activeIndex,
		index,
	} = useSortable({ id: task.id, disabled });
	const marker =
		!isOver || isDragging || activeIndex < 0
			? undefined
			: activeIndex < index
				? "drop-after"
				: "drop-before";
	return (
		<div className={marker}>
			<div
				ref={setNodeRef}
				className={
					position !== undefined
						? "dragging keyboard-drag"
						: isDragging
							? "dragging"
							: ""
				}
				style={{ transform: CSS.Translate.toString(transform), transition }}
			>
				<Row
					task={task}
					controls={controls}
					grip={
						<button
							type="button"
							ref={(node) => {
								grip.current = node;
								setActivatorNodeRef(node);
							}}
							{...attributes}
							{...listeners}
							disabled={disabled}
							onKeyDown={onKeyDown}
							aria-pressed={position !== undefined || isDragging}
							aria-label={`Переместить: ${task.name}`}
							className="icon grip"
						>
							<GripVertical />
						</button>
					}
				/>
			</div>
		</div>
	);
}
type ListProps = {
	items: Task[];
	disabled: boolean;
	controls: Controls;
	editing?: string;
	editor: ReactNode;
};
// Разворачиваем длинные списки порциями. Данные и счётчики всегда полные.
const batchSize = 300;
export function TaskRows(props: ListProps & { trash?: boolean }) {
	const { items, editing, controls } = props;
	const [limit, setLimit] = useState(batchSize);
	const sentinel = useRef<HTMLButtonElement>(null);
	const visible = Math.max(
		limit,
		editing ? items.findIndex((t) => t.id === editing) + 1 : 0,
	);
	const more = items.length > visible;
	useEffect(() => {
		const node = sentinel.current;
		if (!node || !more || !window.IntersectionObserver) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting))
					setLimit((n) => n + batchSize);
			},
			{ rootMargin: "600px 0px" },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [more]);
	const rows = more ? items.slice(0, visible) : items;
	return (
		<>
			{props.trash ? (
				rows.map((t) => <Row key={t.id} task={t} controls={controls} />)
			) : (
				<SortableRows {...props} items={rows} />
			)}
			{more && (
				<button
					ref={sentinel}
					type="button"
					className="load-more"
					onClick={() => setLimit((n) => n + batchSize)}
				>
					Показать ещё
				</button>
			)}
		</>
	);
}
function SortableRows({
	items,
	disabled,
	controls,
	editing,
	editor,
}: ListProps) {
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
	);
	const [pending, setPending] = useState<{ from: string; to: string } | null>(
		null,
	);
	useEffect(() => {
		if (!pending) return;
		const cancel = () => setPending(null);
		document.addEventListener("pointerdown", cancel, true);
		window.addEventListener("blur", cancel);
		return () => {
			document.removeEventListener("pointerdown", cancel, true);
			window.removeEventListener("blur", cancel);
		};
	}, [pending]);
	const { move } = controls;
	const fromIndex = pending
		? items.findIndex((t) => t.id === pending.from)
		: -1;
	const toIndex = pending ? items.findIndex((t) => t.id === pending.to) : -1;
	const ordered =
		fromIndex >= 0 && toIndex >= 0
			? arrayMove(items, fromIndex, toIndex)
			: items;
	function keyboard(event: KeyboardEvent<HTMLButtonElement>, id: string) {
		const key = event.key;
		if (key === " " || key === "Enter") {
			event.preventDefault();
			if (event.repeat) return;
			if (pending?.from === id) {
				if (id !== pending.to) move(id, pending.to);
				setPending(null);
			} else {
				controls.open(null);
				setPending({ from: id, to: id });
			}
			return;
		}
		if (pending?.from !== id) return;
		if (key === "Escape" || key === "Tab") setPending(null);
		if (key !== "ArrowUp" && key !== "ArrowDown") return;
		event.preventDefault();
		const index = items.findIndex((t) => t.id === pending.to);
		const target = items[index + (key === "ArrowUp" ? -1 : 1)];
		if (target) setPending({ from: id, to: target.id });
	}
	return (
		<DndContext
			sensors={sensors}
			collisionDetection={(args) =>
				args.pointerCoordinates ? pointerWithin(args) : closestCenter(args)
			}
			accessibility={{
				screenReaderInstructions: {
					draggable:
						"Пробел — поднять или опустить, стрелки — переместить, Escape — отменить.",
				},
			}}
			onDragStart={() => {
				setPending(null);
				controls.open(null);
			}}
			onDragEnd={({ active, over }) => {
				if (!disabled && over && active.id !== over.id)
					move(String(active.id), String(over.id));
			}}
		>
			<div>
				<span role="status" className="sr-only">
					{pending &&
						`Позиция ${ordered.findIndex((t) => t.id === pending.from) + 1} из ${items.length}`}
				</span>
				<SortableContext items={ordered} strategy={verticalListSortingStrategy}>
					{ordered.map((t, index) =>
						t.id === editing ? (
							editor
						) : (
							<SortableRow
								key={t.id}
								disabled={disabled}
								task={t}
								controls={controls}
								position={pending?.from === t.id ? index : undefined}
								onKeyDown={(e) => keyboard(e, t.id)}
							/>
						),
					)}
				</SortableContext>
			</div>
		</DndContext>
	);
}
