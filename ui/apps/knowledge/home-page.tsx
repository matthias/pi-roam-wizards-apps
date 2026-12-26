import { FolderSync, Globe, type LucideIcon, Plus, Upload } from "lucide-react";
import { useMemo } from "react";
import { useChatsHere } from "../../platform/ask.tsx";
import { isEditable } from "../../platform/editable.tsx";
import { useTranslation } from "../../platform/i18n.ts";
import { usePageConfig } from "../../platform/index.tsx";
import { Link } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Start } from "../setup/start.tsx";
import { AskAgent } from "./add-dialog.tsx";
import { byChange, HOME, isFolder, useTree } from "./data.ts";
import { Frame, useAdd } from "./frame.tsx";
import { FolderCards, ItemRows } from "./items.tsx";

/** The folders, and what changed last. */
export function HomePage() {
	const { t } = useTranslation("knowledge");
	const tree = useTree();
	usePageConfig({ breadcrumbs: useMemo(() => [{ label: t("title") }], [t]) });
	const folders = tree.of(null).filter((item) => isFolder(item, tree));
	const recent = useMemo(() => tree.items.filter((item) => !isFolder(item, tree)).toSorted(byChange), [tree]);
	return (
		<Frame at="home" tree={tree}>
			{!tree.ready ? null : tree.items.length === 0 ? (
				<Empty />
			) : (
				<>
					{folders.length > 0 ? (
						<section className="space-y-3">
							<h2 className="font-heading font-semibold text-lg tracking-tight">{t("tabs.folders")}</h2>
							<FolderCards items={folders} tree={tree} />
						</section>
					) : null}
					{recent.length > 0 ? (
						<section className="space-y-3">
							<h2 className="font-heading font-semibold text-lg tracking-tight">{t("recent")}</h2>
							<ItemRows items={recent} paths tree={tree} />
						</section>
					) : null}
				</>
			)}
		</Frame>
	);
}

/** Nothing is known yet: an agent first, then the ways by hand. */
function Empty() {
	const { t } = useTranslation("knowledge");
	const add = useAdd();
	const chats = useChatsHere();
	if (!isEditable("knowledge")) return <p className="text-muted-foreground text-sm">{t("nothingYet")}</p>;
	const ways: readonly (readonly [Parameters<typeof add>[0], LucideIcon])[] = [
		["upload", Upload],
		["website", Globe],
		["folder", FolderSync],
		["page", Plus],
	];
	return (
		<div className="space-y-6">
			<Start hint={t("empty.hint")} title={t("empty.title")}>
				{chats?.start === undefined ? (
					<Button onClick={() => add("upload")}>
						<Upload className="size-4" />
						{t("add.upload")}
					</Button>
				) : (
					<AskAgent parent={null} />
				)}
			</Start>
			<div className="grid gap-3 sm:grid-cols-2">
				{ways.map(([way, Icon]) => (
					<button
						className="ui-card-elevated flex items-start gap-3 p-4 text-left transition-colors hover:border-ring"
						key={way}
						onClick={() => add(way)}
						type="button"
					>
						<Icon className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
						<span>
							<span className="block font-medium text-sm">{t(`add.${way}`)}</span>
							<span className="mt-0.5 block text-muted-foreground text-sm">{t(`empty.${way}`)}</span>
						</span>
					</button>
				))}
			</div>
			<p className="text-muted-foreground text-sm">
				{t("empty.categories")}{" "}
				<Link className="underline underline-offset-2" to={`${HOME}/categories`}>
					{t("categories.title")}
				</Link>
			</p>
		</div>
	);
}
