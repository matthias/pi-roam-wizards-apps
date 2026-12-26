// Where setting an organization up starts: its website and its documents, read into Setup. Shown by Setup itself and, while
// much is missing there, by the pages of Organization.

import { ArrowRight, FileText, Globe, Loader2, Upload } from "lucide-react";
import { type DragEvent, type ReactNode, useRef, useState } from "react";
import { isEditable } from "../../platform/editable.tsx";
import { addTexts, useTranslation } from "../../platform/i18n.ts";
import { told } from "../../platform/lists.ts";
import { writable } from "../../platform/records.ts";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Input } from "../../ui-core/components/ui/input.tsx";
import { cn } from "../../ui-core/utils.ts";
import { Wizard } from "../../wizard/wizard.tsx";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };

addTexts({ setup: de }, { setup: en });

const APP = "setup";
const ACCEPTED = ".pdf,.docx,.md,.txt,.csv,.tsv,.xlsx,.vcf,image/*";

/** The frame of the start, set off from the rest of the page. */
export function Start({
	title,
	hint,
	children,
}: {
	readonly title: string;
	readonly hint: string;
	readonly children: ReactNode;
}) {
	return (
		<section className="@container rounded-xl border border-primary/30 bg-tinted p-5 sm:p-6">
			<div className="flex items-start gap-4">
				<Wizard className="-my-1 shrink-0 @max-md:hidden" kind="drop" size={72} />
				<div className="min-w-0">
					<h2 className="font-heading font-semibold text-2xl leading-tight tracking-tight">{title}</h2>
					<p className="mt-1.5 max-w-2xl text-muted-foreground leading-relaxed">{hint}</p>
				</div>
			</div>
			<div className="mt-5">{children}</div>
		</section>
	);
}

/** The website's address and the documents, read into Setup; `onRead` once there is something to check. */
export function Sources({ website, onRead }: { readonly website: string; readonly onRead?: () => void }) {
	return (
		<div className="grid gap-3 @2xl:grid-cols-2">
			<Website
				key={website}
				onAddress={async (address) => {
					if ((await told(writable(APP).act("read_site", undefined, { address }))) !== undefined) onRead?.();
				}}
				website={website}
			/>
			<Documents {...(onRead === undefined ? {} : { onRead })} />
		</div>
	);
}

/** The field for the website's address. */
export function Website({
	website,
	onAddress,
}: {
	readonly website: string;
	readonly onAddress: (address: string) => Promise<unknown>;
}) {
	const { t } = useTranslation(APP);
	const [address, setAddress] = useState(website);
	const [reading, setReading] = useState(false);
	return (
		<form
			className="flex flex-col justify-center gap-2.5 rounded-lg border border-border-soft bg-background p-4"
			onSubmit={async (event) => {
				event.preventDefault();
				if (address.trim() === "" || reading) return;
				setReading(true);
				await onAddress(address.trim());
				setReading(false);
			}}
		>
			<label className="flex items-center gap-2 font-medium" htmlFor="setup-website">
				<Globe className="size-4 text-muted-foreground" />
				{t("website")}
			</label>
			<div className="flex gap-2">
				<Input
					autoCapitalize="none"
					autoComplete="url"
					className="h-10"
					id="setup-website"
					onChange={(event) => setAddress(event.target.value)}
					placeholder={t("websiteExample")}
					spellCheck={false}
					value={address}
				/>
				<Button className="h-10" disabled={reading || address.trim() === ""} type="submit">
					{reading ? <Loader2 className="size-4 animate-spin" /> : null}
					{t("read")}
					{reading ? null : <ArrowRight className="size-4" />}
				</Button>
			</div>
			<p className="text-muted-foreground text-sm" role="status">
				{reading ? t("readingSite") : t("websiteHint")}
			</p>
		</form>
	);
}

function Documents({ onRead }: { readonly onRead?: () => void }) {
	const { t } = useTranslation(APP);
	const input = useRef<HTMLInputElement>(null);
	const [reading, setReading] = useState(0);
	const [over, setOver] = useState(false);
	const take = async (files: File[]) => {
		setReading((now) => now + files.length);
		const setup = writable(APP);
		let kept = 0;
		for (const file of files) {
			const made = await told(
				setup.keep(file).then(({ id, text }) =>
					setup.change([
						{
							entity: "source",
							set: { title: file.name, original: id, text: text?.slice(0, 900_000) ?? null },
						},
					]),
				),
			);
			if (made !== undefined) kept++;
			setReading((now) => now - 1);
		}
		if (kept > 0) onRead?.();
	};
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: files are also chosen with the button in it
		<div
			className={cn(
				"flex flex-col justify-center gap-2.5 rounded-lg border border-input border-dashed bg-background/50 p-4 transition-colors",
				over && "border-ring bg-muted",
			)}
			onDragLeave={() => setOver(false)}
			onDragOver={(event: DragEvent) => {
				if (!isEditable(APP) || !event.dataTransfer.types.includes("Files")) return;
				event.preventDefault();
				setOver(true);
			}}
			onDrop={(event: DragEvent) => {
				if (!isEditable(APP)) return;
				event.preventDefault();
				setOver(false);
				void take([...event.dataTransfer.files]);
			}}
		>
			<div className="flex w-full items-center justify-between gap-3">
				<span className="flex items-center gap-2 font-medium">
					<FileText className="size-4 text-muted-foreground" />
					{t("documents")}
				</span>
				<Button onClick={() => input.current?.click()} size="sm" variant="outline">
					<Upload className="size-3.5" />
					{t("choose")}
				</Button>
			</div>
			<p className="text-muted-foreground text-sm" role="status">
				{reading > 0 ? (
					<span className="flex items-center gap-2">
						<Loader2 className="size-4 animate-spin" />
						{t("readingFiles", { count: reading })}
					</span>
				) : (
					t("documentsHint")
				)}
			</p>
			<input
				accept={ACCEPTED}
				aria-label={t("documents")}
				className="hidden"
				multiple
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					event.target.value = "";
					void take(files);
				}}
				ref={input}
				type="file"
			/>
		</div>
	);
}
