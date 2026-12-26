import { Star } from "lucide-react";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { useAdding } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsRecord } from "../../../platform/point.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { useNavigate } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Card } from "../../../ui-core/components/ui/card.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { useContactRelationsQuery } from "../relation-queries.ts";
import type { ContactListItem } from "../src/schema/types.ts";
import { ContactChooser } from "./contact-chooser.tsx";

/** Who works at an organisation, or where a person works: a line each, changed in place. */
export function ContactRelations({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	const navigate = useNavigate();
	const { data } = useContactRelationsQuery(contact.id);
	const { add, set, remove } = useAdding("relation");
	const other = contact.type === "organisation" ? "person" : "organisation";
	const relations = (data ?? []).filter((relation) => relation.other_contact.type === other);
	const writes = isEditable("contacts");
	if (!writes && relations.length === 0) return null;
	return (
		<section className="space-y-2">
			<h2 className="font-semibold text-base">{t(other === "person" ? "detail.people" : "detail.company")}</h2>
			<Card variant="form">
				{relations.length === 0 ? null : (
					<div className="divide-y divide-border-soft">
						{relations.map((relation) => {
							const { other_contact: who } = relation;
							return (
								<div
									className="group/one flex flex-wrap items-center gap-x-2 py-1.5 first:pt-0"
									key={relation.id}
									{...showsRecord("relation", relation.id)}
								>
									<button
										className="min-w-40 flex-1 truncate text-left font-medium text-sm hover:underline"
										onClick={() => navigate(`/mdl/contacts/${who.id}`)}
										type="button"
									>
										{who.display_name}
									</button>
									{(["position", "department", "role"] as const).map((field) => (
										<div className="w-36" key={field}>
											<LiveText
												className="text-sm"
												entity="relation"
												field={field}
												id={relation.id}
												label={t(`relations.${field}`)}
												value={relation[field]}
											/>
										</div>
									))}
									<Button
										aria-label={t("relations.primary")}
										aria-pressed={relation.is_primary}
										className={cn(
											"size-7",
											relation.is_primary ? "text-primary" : "text-muted-foreground/60",
										)}
										disabled={!writes}
										onClick={() => void set(relation.id, { is_primary: !relation.is_primary })}
										size="icon"
										title={t("relations.primaryDescription")}
										variant="ghost"
									>
										<Star className={cn("size-3.5", relation.is_primary && "fill-current")} />
									</Button>
									{writes ? <RemoveButton onClick={() => void remove(relation.id)} /> : null}
								</div>
							);
						})}
					</div>
				)}
				{writes ? (
					<ContactChooser
						className="w-64"
						onChange={(id) => {
							if (id === null || relations.some((relation) => relation.other_contact.id === id)) return;
							const [from, to] = other === "person" ? [id, contact.id] : [contact.id, id];
							void add({ from_contact_id: from, to_contact_id: to, relation_type: "works_at" });
						}}
						placeholder={t(other === "person" ? "addPerson" : "addOrganisation")}
						type={other}
						value={null}
					/>
				) : null}
			</Card>
		</section>
	);
}
