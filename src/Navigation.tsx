import { useEffect, useRef } from "react";
import { CircleCheck, CirclePlay, List, Trash2, X, Plus } from "lucide-react";

const base = import.meta.env.BASE_URL;
function sectionPath(slug: string) {
	return `${base}${slug}${base === "/" ? "" : "/"}`;
}
export const sections = {
	all: { path: base, title: "Все задачи", icon: List },
	active: { path: sectionPath("active"), title: "Активные", icon: CirclePlay },
	completed: {
		path: sectionPath("completed"),
		title: "Выполненные",
		icon: CircleCheck,
	},
	trash: { path: sectionPath("trash"), title: "Корзина", icon: Trash2 },
} as const;
export type Section = keyof typeof sections;
const keys = Object.keys(sections) as Section[];
export function currentSection() {
	return keys.find((key) => sections[key].path === window.location.pathname);
}
export function Brand() {
	return (
		<div className="brand">
			<img src={`${base}notebook.svg`} width="30" height="30" alt="" />
			Список задач
		</div>
	);
}
type Props = {
	section: Section;
	counts: Record<Section, number>;
	navigate: (i: Section) => void;
	add: () => void;
	open: boolean;
	close: () => void;
};
export function Navigation({
	section,
	counts,
	navigate,
	add,
	open,
	close,
}: Props) {
	const drawer = useRef<HTMLDialogElement>(null);
	const touch = useRef(0);
	useEffect(() => {
		if (!open) {
			drawer.current?.close();
			return;
		}
		drawer.current?.showModal();
		const desktop = matchMedia("(min-width:761px)");
		const resized = () => {
			if (desktop.matches) close();
		};
		desktop.addEventListener("change", resized);
		return () => desktop.removeEventListener("change", resized);
	}, [open, close]);
	const links = (
		<nav aria-label="Разделы">
			{keys.map((i) => {
				const { path, title, icon: Icon } = sections[i];
				return (
					<a
						key={path}
						data-section={i}
						href={path}
						aria-current={i === section ? "page" : undefined}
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
				);
			})}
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
