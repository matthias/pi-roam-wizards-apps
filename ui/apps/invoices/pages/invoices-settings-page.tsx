import { useMemo } from "react";
import { invoicesApp, nextInvoiceNumber } from "../../../../plugins/invoices/app.ts";
import { RichTextEditor } from "../../../commercial-editor/commercial-core/RichTextEditor.tsx";
import { mergeFields } from "../../../commercial-editor/merge-document.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { OwnSettings } from "../../../platform/own-settings.tsx";
import { useShownRecord } from "../../../platform/point.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../ui-core/components/ui/card.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Separator } from "../../../ui-core/components/ui/separator.tsx";
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import { getInvoiceSettings, type InvoiceSettings, saveInvoiceSettings } from "../api.ts";
import { useInvoicesModuleSecondaryShellNav } from "../hooks/use-invoices-module-secondary-shell-nav.tsx";
import { useInvoiceSettingsQuery, useInvoicesListQuery } from "../queries.ts";

const FIELD_CLASS = "space-y-1.5";

export function InvoicesSettingsPage() {
	const { t } = useTranslation("invoices");
	useShownRecord("settings", "only");
	const { data, isLoading } = useInvoiceSettingsQuery();
	const { data: invoices } = useInvoicesListQuery();
	const {
		draft: form,
		change,
		saving,
	} = useLiveDraft<InvoiceSettings>({
		id: "only",
		server: data,
		merge: mergeFields,
		save: saveInvoiceSettings,
		read: getInvoiceSettings,
	});

	const { moduleRootCrumb } = useInvoicesModuleSecondaryShellNav();
	const breadcrumbs = useMemo(
		() => [...(moduleRootCrumb ? [moduleRootCrumb] : []), { label: t("settings") }],
		[moduleRootCrumb, t],
	);
	const actions = useMemo(
		() => (saving ? <span className="text-muted-foreground text-xs">{t("saving")}</span> : null),
		[saving, t],
	);
	usePageConfig({
		actions,
		breadcrumbs,
		contentStackBackground: "paper",
	});

	const preview = useMemo(
		() =>
			form
				? nextInvoiceNumber(
						{ ...form },
						(invoices ?? []).map(({ number }) => number),
						String(new Date().getFullYear()),
					)
				: "",
		[form, invoices],
	);
	const set = <K extends keyof InvoiceSettings>(name: K, value: InvoiceSettings[K]) =>
		change((now) => ({ ...now, [name]: value }));

	return (
		<div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto">
			<section className="w-full max-w-3xl space-y-4 p-page">
				<Card>
					<CardHeader>
						<CardTitle>{t("settingsTitle")}</CardTitle>
						<CardDescription>{t("settingsDescription")}</CardDescription>
					</CardHeader>
					<CardContent className="space-y-5">
						{isLoading || !form ? (
							<div className="wizards-late space-y-3">
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
							</div>
						) : (
							<>
								<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
									<div className={FIELD_CLASS}>
										<label className="font-medium text-sm" htmlFor="invoice-prefix">
											{t("settingsNumberPrefix", { defaultValue: "Prefix" })}
										</label>
										<Input
											id="invoice-prefix"
											onChange={(e) => set("invoice_id_prefix", e.target.value)}
											placeholder="–"
											value={form.invoice_id_prefix}
										/>
									</div>
									<div className={FIELD_CLASS}>
										<label className="font-medium text-sm" htmlFor="invoice-offset">
											{t("settingsNumberOffset", { defaultValue: "Start at" })}
										</label>
										<Input
											id="invoice-offset"
											onChange={(e) => set("invoice_id_offset", Number(e.target.value) || 0)}
											type="number"
											value={form.invoice_id_offset}
										/>
									</div>
									<div className={FIELD_CLASS}>
										<label className="font-medium text-sm" htmlFor="invoice-postfix">
											{t("settingsNumberPostfix", { defaultValue: "Suffix" })}
										</label>
										<Input
											id="invoice-postfix"
											onChange={(e) => set("invoice_id_postfix", e.target.value)}
											placeholder="–"
											value={form.invoice_id_postfix}
										/>
									</div>
								</div>
								<p className="text-muted-foreground text-sm">
									{t("settingsNumberPreview", {
										defaultValue: "Next number: {{preview}}",
										preview,
									})}
								</p>

								<Separator />

								<div className={FIELD_CLASS}>
									<label className="font-medium text-sm" htmlFor="invoice-due">
										{t("settingsDueInDays", {
											defaultValue: "Payment term (days)",
										})}
									</label>
									<Input
										className="max-w-[140px]"
										id="invoice-due"
										onChange={(e) => set("due_in_days", Number(e.target.value) || 0)}
										type="number"
										value={form.due_in_days}
									/>
								</div>

								<Separator />

								{(["default_intro", "default_final_notes"] as const).map((name) => (
									<div className={FIELD_CLASS} key={name}>
										<p className="font-medium text-sm">
											{t(name === "default_intro" ? "settingsDefaultIntro" : "settingsDefaultFinalNotes")}
										</p>

										<RichTextEditor
											containerClassName="ui-in-place -mx-[9px] min-h-16 border px-2 py-1"
											content={form[name]}
											hideHeadings
											onChange={(value) => set(name, value)}
											placeholder="–"
										/>
									</div>
								))}
							</>
						)}
					</CardContent>
				</Card>
				<OwnSettings entity={invoicesApp.entities.settings!} />
			</section>
		</div>
	);
}
