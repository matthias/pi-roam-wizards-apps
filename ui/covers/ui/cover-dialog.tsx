import { Check, ImageIcon, Upload } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../platform/i18n.ts";
import { Button } from "../../ui-core/components/ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "../../ui-core/components/ui/dialog.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui-core/components/ui/tabs.tsx";
import { cn } from "../../ui-core/utils.ts";
import { AnimatedLoaderIcon } from "../../ui-icons/animated/icons/animated-loader-icon.tsx";
import { COVER_IMAGE_ACCEPT, type Cover, MAX_COVER_IMAGE_BYTES } from "../cover.ts";
import {
	type CoverThemeColorSection,
	coverMatchesPresetValue,
	coverThemeColorPresetSections,
	coverThemeGradientPresets,
} from "../presets.ts";

/** The cover picker: colours, gradients and, where the page takes them, a picture of one's own. */
export function CoverDialog({
	open,
	onOpenChange,
	onUpload,
	currentCover,
	onApplyCover,
}: {
	open: boolean;
	onOpenChange: (next: boolean) => void;
	/** Keeps a picture and makes it the cover. */
	onUpload?: (file: File) => Promise<void>;
	currentCover: Cover | null | undefined;
	onApplyCover: (cover: Cover) => void;
}) {
	const { t } = useTranslation("common");
	const fileInputId = useId();
	const fileRef = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const [highlightDrop, setHighlightDrop] = useState(false);
	const [colorSections, setColorSections] = useState<CoverThemeColorSection[]>([]);
	const [gradientPresets, setGradientPresets] = useState<ReturnType<typeof coverThemeGradientPresets>>([]);
	const [mainTab, setMainTab] = useState("color");

	useLayoutEffect(() => {
		if (!open) {
			return;
		}
		setMainTab("color");
		setColorSections(coverThemeColorPresetSections());
		setGradientPresets(coverThemeGradientPresets());
	}, [open]);

	const allColorPresets = useMemo(() => colorSections.flatMap((s) => s.presets), [colorSections]);

	const matchedColorPresetValue = useMemo(() => {
		if (currentCover?.type !== "color" || allColorPresets.length === 0) {
			return null;
		}
		const hit = allColorPresets.find((p) => coverMatchesPresetValue(currentCover, "color", p.value));
		return hit?.value ?? null;
	}, [allColorPresets, currentCover]);

	const matchedGradientPresetValue = useMemo(() => {
		if (currentCover?.type !== "gradient" || gradientPresets.length === 0) {
			return null;
		}
		const hit = gradientPresets.find((p) => coverMatchesPresetValue(currentCover, "gradient", p.value));
		return hit?.value ?? null;
	}, [currentCover, gradientPresets]);

	const applyUploadedImage = async (file: File) => {
		if (!file.type.startsWith("image/")) {
			toast.error(t("covers.cover_picker_upload_not_image"));
			return;
		}
		if (file.size > MAX_COVER_IMAGE_BYTES) {
			toast.error(t("covers.cover_picker_upload_too_large"));
			return;
		}
		setUploading(true);
		try {
			await onUpload?.(file);
			onOpenChange(false);
		} catch (error) {
			toast.error(error instanceof Error && error.message ? error.message : t("covers.cover_picker_upload_failed"));
		} finally {
			setUploading(false);
		}
	};

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			{/* One height for every tab: the body scrolls inside it. */}
			<DialogContent className="flex h-[min(90vh,560px)] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
				<DialogHeader className="border-border-soft border-b px-4 py-3 text-left">
					<DialogTitle className="text-base">{t("covers.cover_dialog_title")}</DialogTitle>
					<DialogDescription className="text-xs">{t("covers.cover_dialog_description")}</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
					<Tabs onValueChange={setMainTab} value={mainTab}>
						<TabsList
							className={cn("grid h-9 w-full min-w-0 gap-0.5 p-1", onUpload ? "grid-cols-3" : "grid-cols-2")}
						>
							<TabsTrigger className="text-xs" value="color">
								{t("covers.cover_picker_color_tab")}
							</TabsTrigger>
							<TabsTrigger className="text-xs" value="gradient">
								{t("covers.cover_picker_gradient_tab")}
							</TabsTrigger>
							{onUpload ? (
								<TabsTrigger className="text-xs" value="image">
									{t("covers.cover_picker_image_tab")}
								</TabsTrigger>
							) : null}
						</TabsList>

						<TabsContent className="mt-3 space-y-3" value="color">
							{colorSections.map((section) => (
								<div className="space-y-1.5" key={section.tone}>
									<div className="px-0.5 text-muted-foreground text-xxs uppercase tracking-wide">
										{section.tone === "light"
											? t("covers.cover_picker_tone_light")
											: t("covers.cover_picker_tone_vibrant")}
									</div>
									<div className="grid grid-cols-6 gap-1.5">
										{section.presets.map((p) => {
											const selected = matchedColorPresetValue === p.value;
											return (
												<button
													aria-label={p.label}
													aria-pressed={selected ? "true" : "false"}
													className={cn(
														"relative size-8 rounded-md border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
														selected
															? "border-primary ring-2 ring-primary ring-offset-2 ring-offset-background"
															: "border-border-soft",
													)}
													key={p.value}
													onClick={() => {
														onApplyCover({ type: "color", value: p.value });
														onOpenChange(false);
													}}
													style={{ background: p.value }}
													title={p.label}
													type="button"
												>
													{selected ? (
														<span className="pointer-events-none absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-card text-primary shadow-sm ring-1 ring-border">
															<Check aria-hidden className="size-2.5" strokeWidth={3} />
														</span>
													) : null}
												</button>
											);
										})}
									</div>
								</div>
							))}
						</TabsContent>

						<TabsContent className="mt-3" value="gradient">
							<div className="grid grid-cols-4 gap-1.5">
								{gradientPresets.map((p) => {
									const selected = matchedGradientPresetValue === p.value;
									return (
										<button
											aria-label={p.label}
											aria-pressed={selected ? "true" : "false"}
											className={cn(
												"relative h-10 w-full rounded-md border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
												selected
													? "border-primary ring-2 ring-primary ring-offset-2 ring-offset-background"
													: "border-border-soft",
											)}
											key={p.value}
											onClick={() => {
												onApplyCover({ type: "gradient", value: p.value });
												onOpenChange(false);
											}}
											style={{ background: p.value }}
											title={p.label}
											type="button"
										>
											{selected ? (
												<span className="pointer-events-none absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-card text-primary shadow-sm ring-1 ring-border">
													<Check aria-hidden className="size-2.5" strokeWidth={3} />
												</span>
											) : null}
										</button>
									);
								})}
							</div>
						</TabsContent>

						<TabsContent className="mt-3" value="image">
							<input
								accept={COVER_IMAGE_ACCEPT}
								className="sr-only"
								id={fileInputId}
								onChange={(e) => {
									const file = e.target.files?.[0];
									e.target.value = "";
									if (file) {
										applyUploadedImage(file);
									}
								}}
								ref={fileRef}
								type="file"
							/>
							{/* biome-ignore lint/a11y/useSemanticElements: files are dropped on it, and a button stands in it */}
							<div
								className={cn(
									"flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-6 transition-colors",
									highlightDrop
										? "border-primary bg-primary/5"
										: "border-border-soft bg-muted/20 hover:bg-muted/35",
								)}
								onClick={() => fileRef.current?.click()}
								onDragLeave={() => setHighlightDrop(false)}
								onDragOver={(e) => {
									e.preventDefault();
									setHighlightDrop(true);
								}}
								onDrop={(e) => {
									e.preventDefault();
									setHighlightDrop(false);
									const file = e.dataTransfer.files?.[0];
									if (file) {
										applyUploadedImage(file);
									}
								}}
								onKeyDown={(e) => {
									if (e.key === "Enter" || e.key === " ") {
										e.preventDefault();
										fileRef.current?.click();
									}
								}}
								role="button"
								tabIndex={0}
							>
								<Upload aria-hidden className="size-6 text-muted-foreground" />
								<span className="text-center text-muted-foreground text-xs">
									{t("covers.cover_upload_drop_hint")}
								</span>
								<Button
									className="pointer-events-none gap-2"
									disabled={uploading}
									size="sm"
									type="button"
									variant="outline"
								>
									{uploading ? (
										<AnimatedLoaderIcon play="always" size="xs" />
									) : (
										<ImageIcon className="size-3.5" />
									)}
									{uploading ? t("covers.cover_picker_uploading") : t("covers.cover_picker_upload_button")}
								</Button>
							</div>
						</TabsContent>
					</Tabs>
				</div>
			</DialogContent>
		</Dialog>
	);
}
