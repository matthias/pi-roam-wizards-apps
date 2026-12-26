import type { CSSProperties } from "react";
import type { Cover } from "../cover.ts";

/** How a cover is painted; `picture` is the address of its picture, once that is there. */
export function coverPaintStyle(cover: Cover, picture: string | undefined): CSSProperties {
	if (cover.type === "color") return { backgroundColor: cover.value };
	if (cover.type === "gradient") return { background: cover.value };
	return picture === undefined
		? {}
		: { backgroundImage: `url(${picture})`, backgroundSize: "cover", backgroundPosition: "center" };
}
