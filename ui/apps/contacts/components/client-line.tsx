import { Link as LinkIcon } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { isThere } from "../../../platform/records.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { ContactChooser, type ContactChooserProps } from "./contact-chooser.tsx";

/** Whom a document or project is for, as a line of text: a click chooses another contact. */
export function ClientLine({
	clientId,
	name,
	none,
	onChange,
	className,
}: {
	clientId: string | null | undefined;
	name: string | null | undefined;
	/** What "no client" is called. */
	none: string;
	/** Without it, the client is only read. */
	onChange?: ContactChooserProps["onChange"] | undefined;
	className?: string;
}) {
	const { t } = useTranslation("contacts");
	const navigate = useNavigate();
	const there = isThere("contacts");
	const shown = name?.trim() || (onChange ? none : null);
	if (!shown) return null;
	return (
		<div className={cn("group/client flex min-w-0 items-center gap-1", className)}>
			{there && onChange ? (
				<ContactChooser none={none} onChange={onChange} value={clientId ?? null}>
					<button
						className="-ml-2 min-w-0 truncate rounded-md border border-transparent px-2 py-0.5 text-left hover:border-current/25"
						data-field="client_id"
						title={t("changeClient")}
						type="button"
					>
						{shown}
					</button>
				</ContactChooser>
			) : (
				<span className="truncate">{shown}</span>
			)}
			{there && clientId ? (
				<button
					aria-label={t("openContact")}
					className="rounded-sm p-1 opacity-0 transition-opacity hover:bg-current/10 focus-visible:opacity-100 group-hover/client:opacity-100 pointer-coarse:opacity-100"
					onClick={() => navigate(`/mdl/contacts/${clientId}`)}
					title={t("openContact")}
					type="button"
				>
					<LinkIcon className="size-3.5" />
				</button>
			) : null}
		</div>
	);
}
