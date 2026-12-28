// A menu of its own for Pi Roam's sidebar, on a right click beside the rows. In the rounded style also the name of an
// icon under the pointer while it is collapsed, and collapsing by itself on a window too narrow for both.

import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { CheckIcon, Menu, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { Theme as Scheme } from "@earendil-works/pi-roam/v1/web/chrome";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { Monitor, Moon, Sun } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { SIDEBAR, SIDEBAR_CAME } from "./frame.ts";
import { messages } from "./messages.ts";
import { type OwnColors, ownTheme } from "./own.ts";
import { themesPlugin } from "./plugin.ts";
import { CHOICES, type Choice, Look, Own, SCHEMES, Style } from "./preference.ts";
import { THEMES, type Theme } from "./themes.ts";

const NARROW = "(max-width: 1100px)";
/** Kept while the sidebar was collapsed for a narrow window, so it opens again on a wide one. */
const FOR_WIDTH = themesPlugin.id("collapsed-for-width");

const sidebar = () => document.querySelector<HTMLElement>(SIDEBAR);
const isDense = () => sidebar()?.hasAttribute("data-collapsed") === true;
/** Through Pi Roam's own button, so it knows and remembers. */
const turn = () => sidebar()?.querySelector<HTMLElement>("[data-coding-rail-collapse]")?.click();

function followWidth(): void {
	if (sidebar() === null) return;
	const isNarrow = window.matchMedia(NARROW).matches;
	const wasForWidth = localStorage.getItem(FOR_WIDTH) !== null;
	if (isNarrow === wasForWidth) return;
	if (isNarrow) {
		if (isDense()) return;
		localStorage.setItem(FOR_WIDTH, "yes");
		turn();
		return;
	}
	localStorage.removeItem(FOR_WIDTH);
	if (isDense()) turn();
}

export function SidebarExtras() {
	useEffect(() => {
		const width = window.matchMedia(NARROW);
		const came = (event: AnimationEvent) => {
			if (event.animationName === SIDEBAR_CAME) followWidth();
		};
		followWidth();
		width.addEventListener("change", followWidth);
		document.addEventListener("animationstart", came);
		return () => {
			width.removeEventListener("change", followWidth);
			document.removeEventListener("animationstart", came);
		};
	}, []);
	return <Hint />;
}

/** The name of the row under the pointer, or with the focus, beside the collapsed sidebar. */
function Hint() {
	const [shown, setShown] = useState<{ readonly name: string; readonly x: number; readonly y: number }>();
	useEffect(() => {
		const over = ({ target }: Event) => {
			const row =
				target instanceof Element && isDense() ? target.closest(`${SIDEBAR} [data-coding-item] > div`) : null;
			const name = row?.querySelector("[data-coding-row-name]")?.textContent;
			if (!row || !name) return setShown(undefined);
			const { right, top, height } = row.getBoundingClientRect();
			setShown({ name, x: right + 10, y: top + height / 2 });
		};
		const gone = () => setShown(undefined);
		document.addEventListener("pointerover", over);
		document.addEventListener("focusin", over);
		document.addEventListener("pointerdown", gone);
		return () => {
			document.removeEventListener("pointerover", over);
			document.removeEventListener("focusin", over);
			document.removeEventListener("pointerdown", gone);
		};
	}, []);
	if (shown === undefined) return null;
	return (
		<span
			data-wizards-hint=""
			role="tooltip"
			style={{
				position: "fixed",
				left: shown.x,
				top: shown.y,
				translate: "0 -50%",
				zIndex: 60,
				pointerEvents: "none",
				whiteSpace: "nowrap",
				padding: "4px 10px",
				borderRadius: 6,
				background: "var(--semantic-color-text-primary)",
				color: "var(--semantic-color-background-canvas)",
				font: "var(--semantic-typography-ui-secondary)",
			}}
		>
			{shown.name}
		</span>
	);
}

const color = (token: string) => `var(--semantic-color-${token})`;
const CAPTION: CSSProperties = {
	display: "flex",
	justifyContent: "space-between",
	gap: 12,
	padding: "8px 8px 6px",
	color: color("text-secondary"),
	font: "500 12px/16px var(--semantic-font-family-ui)",
};
const SCHEME_ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

/** One of the three schemes, side by side in one track. */
const segment = (isOn: boolean): CSSProperties => ({
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	gap: 6,
	minHeight: 0,
	height: 28,
	padding: "0 6px",
	borderRadius: 14,
	font: "500 12px/16px var(--semantic-font-family-ui)",
	color: color(isOn ? "text-primary" : "text-secondary"),
	background: isOn
		? `light-dark(${color("background-canvas")}, color-mix(in oklab, ${color("text-primary")} 18%, ${color("background-surface")}))`
		: "transparent",
	boxShadow: isOn ? "0 0 0 1px rgb(0 0 0 / 0.05), 0 1px 3px rgb(0 0 0 / 0.14)" : "none",
});

/** A theme as a dot of its ground and its accent. */
function dot(choice: Choice, own: OwnColors, isOn: boolean): CSSProperties {
	const theme: Theme | undefined = choice === "pi" ? undefined : choice === "own" ? ownTheme(own) : THEMES[choice];
	const { background, accent } =
		theme === undefined
			? { background: color("background-canvas"), accent: color("text-primary") }
			: (theme.ground ?? theme.light);
	return {
		width: 24,
		height: 24,
		minHeight: 0,
		padding: 0,
		margin: 4,
		borderRadius: 12,
		background: `radial-gradient(circle, ${accent} 30%, ${background} 34%)`,
		boxShadow: `inset 0 0 0 1px rgb(127 127 127 / 0.35)${isOn ? `, 0 0 0 2px ${color("background-surface")}, 0 0 0 4px ${color("background-fill-selected")}` : ""}`,
	};
}

/** Opens at the pointer; a row keeps its own menu. */
export function BarMenu() {
	const { t } = useMessages(messages);
	const [at, setAt] = useState<DOMRect>();
	const popup = usePopup();
	const { onOpenChange } = popup;
	const [scheme, setScheme] = usePreference(Scheme);
	const [look, setLook] = usePreference(Look);
	const [own] = usePreference(Own);
	const [style, setStyle] = usePreference(Style);
	/** The theme under the pointer or with the focus: its name shows over the dots. */
	const [pointed, setPointed] = useState<Choice>();
	useEffect(() => {
		const asked = (event: MouseEvent) => {
			const { target } = event;
			if (!(target instanceof Element) || !target.closest(SIDEBAR) || target.closest("[data-coding-item]")) return;
			event.preventDefault();
			setAt(new DOMRect(event.clientX, event.clientY, 0, 0));
			onOpenChange(true);
		};
		document.addEventListener("contextmenu", asked);
		return () => document.removeEventListener("contextmenu", asked);
	}, [onOpenChange]);
	const item = (key: string, label: ReactNode, isOn: boolean, pick: () => void) => (
		<Menu.Item
			aria-checked={isOn}
			data-wizards-pick={key}
			endAdornment={isOn ? <CheckIcon /> : undefined}
			key={key}
			onClick={pick}
			role="menuitemcheckbox"
		>
			{label}
		</Menu.Item>
	);
	return (
		<Menu.Root modal={false} popup={popup}>
			<Menu.Portal>
				<Menu.Positioner
					align="start"
					anchor={at && { getBoundingClientRect: () => at }}
					side="bottom"
					sideOffset={2}
				>
					<Menu.Popup data-wizards-bar-menu="" finalFocus={false}>
						<div style={{ width: 252 }}>
							<Menu.Group aria-label={t("bar")} style={{ paddingBlockEnd: 4 }}>
								{item("names", t("names"), !isDense(), turn)}
								{item("rounded", t("rounded"), style === "rounded", () =>
									setStyle(style === "rounded" ? "pi" : "rounded", BACKGROUND_CONTEXT),
								)}
							</Menu.Group>
							<Menu.Separator />
							<Menu.Group aria-label={t("scheme")}>
								<div aria-hidden="true" style={CAPTION}>
									{t("scheme")}
								</div>
								<div
									style={{
										display: "grid",
										gridTemplateColumns: "auto auto auto",
										margin: "0 8px 8px",
										padding: 2,
										borderRadius: 16,
										background: color("background-fill-secondary"),
									}}
								>
									{SCHEMES.map((one) => {
										const Icon = SCHEME_ICONS[one];
										return (
											<Menu.Item
												aria-checked={one === scheme}
												aria-label={t(one)}
												closeOnClick={false}
												data-wizards-pick={one}
												key={one}
												onClick={() => setScheme(one, BACKGROUND_CONTEXT)}
												role="menuitemradio"
												style={segment(one === scheme)}
											>
												<span style={{ display: "flex", alignItems: "center", gap: 6 }}>
													<Icon aria-hidden="true" size={14} style={{ flex: "none" }} />
													{t(one)}
												</span>
											</Menu.Item>
										);
									})}
								</div>
							</Menu.Group>
							<Menu.Separator />
							<Menu.Group aria-label={t("colors")}>
								<div aria-hidden="true" style={CAPTION}>
									{t("colors")}
									<span style={{ color: color("text-primary") }}>{t(pointed ?? look)}</span>
								</div>
								<div
									style={{
										display: "grid",
										gridTemplateColumns: "repeat(4, 32px)",
										justifyContent: "space-between",
										rowGap: 4,
										padding: "0 6px 6px",
									}}
								>
									{CHOICES.map((one) => (
										<Menu.Item
											aria-checked={one === look}
											aria-label={t(one)}
											closeOnClick={false}
											data-wizards-pick={one}
											key={one}
											onBlur={() => setPointed(undefined)}
											onClick={() => setLook(one, BACKGROUND_CONTEXT)}
											onFocus={() => setPointed(one)}
											onPointerEnter={() => setPointed(one)}
											onPointerLeave={() => setPointed(undefined)}
											role="menuitemradio"
											style={dot(one, own, one === look)}
										/>
									))}
								</div>
							</Menu.Group>
						</div>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
