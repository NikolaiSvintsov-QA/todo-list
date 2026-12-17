import { useEffect, useRef } from "react";
import { CircleCheck, CirclePlay, List, Trash2, X, Plus } from "lucide-react";

export const sections = [
	{ path: "/", title: "Все задачи", icon: List },
	{ path: "/active", title: "Активные", icon: CirclePlay },
	{ path: "/completed", title: "Выполненные", icon: CircleCheck },
	{ path: "/trash", title: "Корзина", icon: Trash2 },
] as const;
export function currentSection() {
	return sections.findIndex((s) => s.path === window.location.pathname);
}
export function Brand() {
	return (
		<div className="brand">
			<img src="/notebook.svg" width="30" height="30" alt="" />
			Список задач
		</div>
	);
}
type Props = {
	index: number;
	counts: number[];
	navigate: (i: number) => void;
	add: () => void;
	open: boolean;
	close: () => void;
};
export function Navigation({
	index,
	counts,
	navigate,
	add,
	open,
	close,
}: Props) {
	const drawer = useRef<HTMLDialogElement>(null);
	const touch = useRef(0);
	useEffect(() => {
		if (open) drawer.current?.showModal();
		else drawer.current?.close();
	}, [open]);
	const links = (
		<nav aria-label="Разделы">
			{sections.map(({ path, title, icon: Icon }, i) => (
				<a
					key={path}
					href={path}
					aria-current={i === index ? "page" : undefined}
					onClick={(e) => {
						if (e.metaKey || e.ctrlKey || e.shiftKey) return;
						e.preventDefault();
						navigate(i);
						close();
					}}
				>
					<Icon className="nav-icon" size={20} />
					<span>{title}</span>
					<small>{counts[i]}</small>
				</a>
			))}
		</nav>
	);
	return (
		<>
			<aside>
				<Brand />
				<button type="button" className="add" onClick={add}>
					<Plus />
					Добавить задачу
				</button>
				{links}
			</aside>
			<dialog
				ref={drawer}
				className="drawer"
				aria-label="Разделы"
				onCancel={close}
				onPointerDown={(e) => {
					if (e.clientX > e.currentTarget.getBoundingClientRect().right)
						close();
				}}
				onTouchStart={(e) => {
					touch.current = e.touches[0].clientX;
				}}
				onTouchEnd={(e) => {
					if (touch.current - e.changedTouches[0].clientX > 55) close();
				}}
			>
				<div className="drawer-head">
					<Brand />
					<button
						type="button"
						className="icon"
						aria-label="Закрыть"
						onClick={close}
					>
						<X />
					</button>
				</div>
				{links}
			</dialog>
		</>
	);
}
