// A record's fields on its page: each filled one with its name, changed where it stands, and the empty ones to add.

import { ExternalLink, Plus } from "lucide-react";
import { useState } from "react";
import type { Entity, PlainRow } from "../../kit/define.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { language } from "./i18n.ts";
import { LiveText } from "./live-text.tsx";

export type LiveFieldsProps = {
	/** What the app calls the entity. */
	readonly name: string;
	readonly entity: Entity;
	readonly row: PlainRow;
	readonly fields: readonly string[];
	/** Shown while empty too. */
	readonly always?: readonly string[];
	/** Where a field's value leads. */
	readonly leads?: (field: string, value: string) => string | undefined;
	readonly fits?: Readonly<Record<string, (text: string) => boolean>>;
	readonly writes: boolean;
};

export function LiveFields({ name, entity, row, fields, always = [], leads, fits, writes }: LiveFieldsProps) {
	const [added, setAdded] = useState<{ readonly all: readonly string[]; readonly last?: string }>({ all: always });
	const filled = fields.filter((field) => Boolean(row[field]));
	// What was cleared a moment ago stays, for the person still typing in it.
	if (filled.some((field) => !added.all.includes(field))) setAdded({ ...added, all: [...added.all, ...filled] });
	const label = (field: string) => entity.fields[field]!.label[language()];
	const shown = fields.filter((field) => (writes ? added.all : filled).includes(field));
	const open = writes ? fields.filter((field) => !shown.includes(field)) : [];
	return (
		<div className="@container">
			{shown.map((field) => {
				const value = String(row[field] ?? "");
				const to = value === "" ? undefined : leads?.(field, value);
				return (
					<div
						className="group/field relative grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-2 @sm:grid-cols-[8.5rem_minmax(0,1fr)]"
						key={field}
					>
						<span className="truncate text-muted-foreground text-sm" title={label(field)}>
							{label(field)}
						</span>
						<LiveText
							autoFocus={field === added.last}
							className="text-sm"
							entity={name}
							field={field}
							{...(fits?.[field] === undefined ? {} : { fits: fits[field] })}
							id={row.id}
							label={label(field)}
							placeholder="–"
							value={value}
						/>
						{to === undefined ? null : (
							<a
								aria-label={value}
								className="absolute right-0.5 rounded-sm bg-card p-1.5 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/field:opacity-100 pointer-coarse:opacity-100"
								href={to}
								rel="noopener noreferrer"
								target="_blank"
							>
								<ExternalLink className="size-3.5" />
							</a>
						)}
					</div>
				);
			})}
			{open.length === 0 ? null : (
				<div className="-ml-2 flex flex-wrap pt-1">
					{open.map((field) => (
						<Button
							className="h-7 gap-1 px-2 font-normal text-muted-foreground text-xs"
							key={field}
							onClick={() => setAdded({ all: [...added.all, field], last: field })}
							size="sm"
							variant="ghost"
						>
							<Plus className="size-3" />
							{label(field)}
						</Button>
					))}
				</div>
			)}
		</div>
	);
}
