// What the person looking asked before in this app, which its suggestions follow: theirs to see, and to take out.

import { X } from "lucide-react";
import { toast } from "sonner";
import type { Asked } from "../../kit/suggest.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { useTranslation } from "./i18n.ts";
import { useQuery, useQueryClient } from "./query.ts";
import { records } from "./records.ts";

const keyOf = () => [records().app, "asked-before"];

/** None as long as nothing was asked, or where nothing is suggested. */
export function useAskedBefore(suggests: boolean): readonly Asked[] {
	const { data } = useQuery({
		queryKey: keyOf(),
		queryFn: ({ signal }) => records().asked(signal),
		enabled: suggests,
	});
	return data ?? [];
}

export function AskedBefore({ asked }: { readonly asked: readonly Asked[] }) {
	const { t } = useTranslation("common");
	const client = useQueryClient();
	const forget = async (id: string) => {
		try {
			await records().forget(id);
			await client.invalidateQueries({ queryKey: keyOf() });
		} catch (error) {
			toast.error(error instanceof Error ? error.message : String(error));
		}
	};
	return (
		<div className="space-y-2">
			<p className="text-muted-foreground text-xs">{t("ask.learnedAbout")}</p>
			<ul className="-mr-1 max-h-60 divide-y overflow-y-auto border-y pr-1">
				{asked.map(({ id, text, how }) => (
					<li className="flex items-center justify-between gap-2 py-1.5" key={id}>
						<div className="min-w-0">
							<p className="line-clamp-2 text-sm">{text}</p>
							{how === "own" ? null : <p className="text-muted-foreground text-xs">{t(`ask.${how}`)}</p>}
						</div>
						<Button
							aria-label={`${t("ask.forget")}: ${text}`}
							className="size-7 shrink-0"
							onClick={() => void forget(id)}
							size="icon"
							variant="ghost"
						>
							<X className="size-3.5" />
						</Button>
					</li>
				))}
			</ul>
		</div>
	);
}
