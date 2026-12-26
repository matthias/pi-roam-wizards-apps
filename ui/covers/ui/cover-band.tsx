/**
 * A cover with a header on it — title, subtitle, counts — and, when editable,
 * "Change cover" / "Remove" on hover. With no cover set, the page offers
 * "Add cover" itself (`CoverDialog`) and renders no band.
 *
 * Text colour follows the paint: dark on light colours, white on images,
 * gradients and saturated colours (images also get a bottom scrim so a bright
 * photo cannot swallow the title).
 */

import { ImageIcon, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "../../platform/i18n.ts";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { cn } from "../../ui-core/utils.ts";
import type { Cover } from "../cover.ts";
import { coverIsLight } from "../presets.ts";
import { CoverDialog } from "./cover-dialog.tsx";
import { coverPaintStyle } from "./cover-paint.ts";

const chromeButtonClass =
	"h-7 gap-1.5 bg-background/90 px-2.5 text-foreground text-xs shadow-sm backdrop-blur-sm hover:bg-background";

export function CoverBand({
	className,
	cover,
	editable = false,
	header,
	onUpload,
	minHeight = 200,
	onChange,
	pending = false,
	picture,
	topRight,
}: {
	className?: string;
	cover: Cover;
	editable?: boolean;
	/** Rendered at the bottom of the band, over the paint. */
	header?: ReactNode;
	/** Keeps a picture and makes it the cover. */
	onUpload?: (file: File) => Promise<void>;
	/** The address of the cover's picture, once it is there. */
	picture?: string;
	/** Band height while a cover is set. */
	minHeight?: number;
	onChange?: (cover: Cover | null) => void;
	pending?: boolean;
	/** Pinned to the band's top-right corner; the hover edit buttons then move top-left. */
	topRight?: ReactNode;
}) {
	const { t } = useTranslation("common");
	const [dialogOpen, setDialogOpen] = useState(false);
	const canEdit = editable && Boolean(onChange);
	const light = coverIsLight(cover);

	const dialog =
		canEdit && onChange ? (
			<CoverDialog
				currentCover={cover}
				onUpload={onUpload}
				onApplyCover={onChange}
				onOpenChange={setDialogOpen}
				open={dialogOpen}
			/>
		) : null;

	return (
		<div
			className={cn(
				"group/cover relative flex w-full flex-col justify-end overflow-hidden",
				light ? "text-foreground" : "text-white",
				className,
			)}
			style={{ minHeight }}
		>
			{dialog}
			<div aria-hidden className="absolute inset-0" style={coverPaintStyle(cover, picture)} />
			{cover.type === "image" ? (
				<div
					aria-hidden
					className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent"
				/>
			) : null}
			{canEdit ? (
				// Top-right by default; top-left when `topRight` holds that corner.
				<div
					className={cn(
						"absolute top-3 z-10 flex gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/cover:opacity-100",
						topRight ? "left-3" : "right-3",
					)}
				>
					<Button
						className={chromeButtonClass}
						disabled={pending}
						onClick={() => setDialogOpen(true)}
						size="sm"
						type="button"
						variant="outline"
					>
						<ImageIcon aria-hidden className="size-3.5" />
						{t("covers.change_cover_hint")}
					</Button>
					<Button
						className={chromeButtonClass}
						disabled={pending}
						onClick={() => onChange?.(null)}
						size="sm"
						type="button"
						variant="outline"
					>
						<Trash2 aria-hidden className="size-3.5" />
						{t("covers.remove_cover")}
					</Button>
				</div>
			) : null}
			{topRight ? <div className="absolute top-3 right-3 z-10">{topRight}</div> : null}
			{header ? <div className="relative z-10">{header}</div> : null}
		</div>
	);
}
