import { useState } from "react";
import { toast } from "sonner";
import type { Same } from "../../../../logic/contact-reach.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { told } from "../../../platform/lists.ts";
import { useQuery } from "../../../platform/query.ts";
import { records } from "../../../platform/records.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../../ui-core/components/ui/dialog.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { ContactListItem } from "../src/schema/types.ts";
import { ContactChooser } from "./contact-chooser.tsx";

type Named = { readonly id: string; readonly name: string };
type Pair = { readonly one: Named; readonly other: Named; readonly same: readonly Same[] };

/** Makes another contact part of this one. */
export function ContactMergeDialog({
	contact,
	open,
	onOpenChange,
}: {
	contact: ContactListItem;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { t } = useTranslation("contacts");
	const [other, setOther] = useState<Named>();
	const [merging, setMerging] = useState(false);
	const { data: pairs = [] } = useQuery({
		queryKey: ["duplicates", contact.id],
		enabled: open,
		queryFn: ({ signal }) => records().look<Pair[]>("duplicates", { id: contact.id }, signal),
	});
	const kept = contact.display_name ?? "";
	const show = (next: boolean) => {
		if (!next) setOther(undefined);
		onOpenChange(next);
	};
	const merge = async () => {
		if (other === undefined) return;
		setMerging(true);
		const done = await told(records().act("merge", contact.id, { other: other.id }));
		setMerging(false);
		if (done === undefined) return;
		toast.success(t("merge.done", { name: other.name, kept }));
		show(false);
	};
	return (
		<Dialog onOpenChange={show} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t("merge.title")}</DialogTitle>
					<DialogDescription>{t("merge.about", { kept })}</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					{pairs.length === 0 ? null : (
						<div className="space-y-1.5">
							<p className="text-muted-foreground text-xs">{t("merge.maybe")}</p>
							{pairs.slice(0, 5).map(({ other: one, same }) => (
								<button
									aria-pressed={one.id === other?.id}
									className={cn(
										"flex w-full items-baseline justify-between gap-x-3 rounded-md border px-3 py-2 text-left text-sm transition-colors",
										one.id === other?.id ? "border-primary" : "border-input hover:border-foreground/40",
									)}
									key={one.id}
									onClick={() => setOther(one)}
									type="button"
								>
									<span className="min-w-0 truncate font-medium">{one.name}</span>
									<span className="shrink-0 text-muted-foreground text-xs">
										{t("merge.same", { what: same.map((what) => t(`merge.by.${what}`)).join(", ") })}
									</span>
								</button>
							))}
						</div>
					)}
					<ContactChooser
						onChange={(id, name) => {
							if (id !== null && id !== contact.id) setOther({ id, name: name ?? "" });
						}}
						placeholder={t("merge.choose")}
						type={contact.type}
						value={other?.id ?? null}
					/>
				</div>
				<DialogFooter>
					<Button onClick={() => show(false)} variant="outline">
						{t("cancel")}
					</Button>
					<Button disabled={other === undefined || merging} onClick={() => void merge()}>
						{t("merge.do")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
