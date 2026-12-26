// What a source says on the folder it fills, and on each page it wrote.

import { FolderSync, Globe, Loader2, RefreshCw, TriangleAlert, Unplug } from "lucide-react";
import { useState } from "react";
import type { PlainRow } from "../../../kit/define.ts";
import { isEditable } from "../../platform/editable.tsx";
import { useFoldersHere } from "../../platform/folders.ts";
import { useTranslation } from "../../platform/i18n.ts";
import { told, useAdding } from "../../platform/lists.ts";
import { showsField, showsRecord } from "../../platform/point.ts";
import { records } from "../../platform/records.ts";
import { useNavigate } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui-core/components/ui/popover.tsx";
import { addressOf, HOME, when } from "./data.ts";

const EVERY = ["hour", "day", "week", "never"] as const;

/** A long path by its end, which tells it apart. */
const endOf = (path: string) => (path.length <= 48 ? path : `…${path.slice(-48).replace(/^[^\\/]*/, "")}`);

function Address({ address }: { readonly address: string }) {
	return /^https?:\/\//.test(address) ? (
		<a
			className="truncate underline-offset-2 hover:underline"
			href={address}
			rel="noopener noreferrer"
			target="_blank"
		>
			{address.replace(/^https?:\/\//, "").replace(/\/$/, "")}
		</a>
	) : (
		<span className="truncate" title={address}>
			{endOf(address)}
		</span>
	);
}

/** Where the folder's pages come from, when they were read, and how often they are. */
export function SourceHead({ source }: { readonly source: PlainRow }) {
	const { t, i18n } = useTranslation("knowledge");
	const { id } = source;
	const navigate = useNavigate();
	const here = useFoldersHere();
	const { set } = useAdding("source");
	const [busy, setBusy] = useState(false);
	const editable = isEditable("knowledge");
	const isWebsite = source.kind === "website";
	const Icon = isWebsite ? Globe : FolderSync;
	const machine = here?.machines.find((one) => one.id === source.machine)?.name;
	const reading = busy || !source.read_at;
	const read = async () => {
		setBusy(true);
		await told(records().act("refresh_source", id));
		setBusy(false);
	};
	const remove = async (keep: boolean) => {
		const done = await told(records().act("remove_source", id, { keep }));
		if (done === undefined) return;
		const folder = await records()
			.record("page", String(source.page_id))
			.catch(() => null);
		navigate(folder === null ? HOME : addressOf(String(source.page_id)));
	};
	return (
		<section className="ui-card-elevated space-y-3 p-4" {...showsRecord("source", id)}>
			<div className="flex flex-wrap items-center gap-3">
				<Icon className="size-5 shrink-0 text-muted-foreground" />
				<div className="min-w-48 flex-1">
					<p className="flex min-w-0 gap-1.5 font-medium text-sm">
						{machine === undefined ? null : <span className="shrink-0 text-muted-foreground">{machine}</span>}
						<Address address={String(source.address)} />
					</p>
					<p className="text-muted-foreground text-xs" role="status">
						{reading
							? t("source.reading")
							: [
									t("source.read", { when: when(String(source.read_at), i18n.language) }),
									source.count === null ? "" : t("inside", { count: Number(source.count) }),
								]
									.filter(Boolean)
									.join(" · ")}
					</p>
				</div>
				{editable ? (
					<div className="flex items-center gap-2">
						<select
							aria-label={t("source.every")}
							className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
							onChange={(event) => void set(id, { every: event.target.value })}
							value={String(source.every)}
							{...showsField("every")}
						>
							{EVERY.map((every) => (
								<option key={every} value={every}>
									{t(`source.everys.${every}`)}
								</option>
							))}
						</select>
						<Button disabled={busy} onClick={() => void read()} size="sm" variant="outline">
							{busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
							{t("source.readNow")}
						</Button>
						<Popover>
							<PopoverTrigger asChild>
								<Button
									aria-label={t("source.remove")}
									size="icon-sm"
									title={t("source.remove")}
									variant="ghost"
								>
									<Unplug className="size-4" />
								</Button>
							</PopoverTrigger>
							<PopoverContent align="end" className="w-72 space-y-1 p-2">
								<Button
									className="w-full justify-start"
									onClick={() => void remove(true)}
									size="sm"
									variant="ghost"
								>
									{t("source.removeKeep")}
								</Button>
								<Button
									className="w-full justify-start text-destructive"
									onClick={() => void remove(false)}
									size="sm"
									variant="ghost"
								>
									{t("source.removeAll")}
								</Button>
							</PopoverContent>
						</Popover>
					</div>
				) : null}
			</div>
			{source.problem ? (
				<p className="flex items-start gap-2 text-destructive text-sm">
					<TriangleAlert className="mt-0.5 size-4 shrink-0" />
					{String(source.problem)}
				</p>
			) : null}
			{Number(source.more ?? 0) > 0 ? (
				<p className="text-muted-foreground text-sm">{t("source.more", { count: Number(source.more) })}</p>
			) : null}
		</section>
	);
}

/** On a page a source wrote: that it is changed there, and how to make it one's own. */
export function FromSource({ page, source }: { readonly page: PlainRow; readonly source: PlainRow | undefined }) {
	const { t } = useTranslation("knowledge");
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted px-3 py-2 text-sm">
			<span className="flex min-w-0 flex-1 items-center gap-1.5">
				<span className="shrink-0 text-muted-foreground">{t("source.from", { title: source?.title ?? "" })}</span>
				<Address address={String(page.address ?? "")} />
			</span>
			{isEditable("knowledge") ? (
				<Button onClick={() => void told(records().act("take_over", page.id))} size="sm" variant="outline">
					{t("source.takeOver")}
				</Button>
			) : null}
		</div>
	);
}
