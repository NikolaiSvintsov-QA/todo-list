import { useEffect, useRef } from "react";
import { singleLine, titleOf } from "./tasks";
type Props = {
	editing?: boolean;
	value: string;
	change: (v: string) => void;
	submit: () => void;
	cancel: () => void;
};
export function Editor({ editing, value, change, submit, cancel }: Props) {
	const valid = titleOf(value);
	const field = useRef<HTMLTextAreaElement>(null);
	useEffect(() => {
		field.current?.focus();
	}, []);
	const error = valid
		? ""
		: value.trim()
			? "Максимальная длина — 255 символов"
			: editing
				? "Введите название задачи"
				: "";
	return (
		<form
			className="editor"
			onSubmit={(e) => {
				e.preventDefault();
				if (valid) {
					submit();
					field.current?.focus();
				}
			}}
		>
			<textarea
				ref={field}
				aria-label="Название задачи"
				aria-invalid={!!error}
				aria-describedby={error ? "name-error" : undefined}
				placeholder="Название задачи"
				value={value}
				rows={2}
				onChange={(e) => change(singleLine(e.target.value))}
				onKeyDown={(e) => {
					if (e.nativeEvent.isComposing) return;
					if (e.key === "Escape") cancel();
					if (e.key === "Enter") {
						e.preventDefault();
						e.currentTarget.form?.requestSubmit();
					}
				}}
			/>
			{error && (
				<p role="alert" id="name-error">
					{error}
				</p>
			)}
			<div className="buttons">
				<button type="button" onClick={cancel}>
					Отмена
				</button>
				<button type="submit" className="primary" disabled={!valid}>
					{editing ? "Сохранить" : "Добавить задачу"}
				</button>
			</div>
		</form>
	);
}
