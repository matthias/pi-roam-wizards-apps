import { Check, Pencil, Plus, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Link } from "../../../platform/router.tsx";
import { SettingsCard, SettingsSection } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-settings.tsx";
import { AvatarStack } from "../../../ui-core/components/layout/shell/avatar-stack.tsx";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../ui-core/components/ui/alert-dialog.tsx";
import { Avatar, AvatarFallback } from "../../../ui-core/components/ui/avatar.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Checkbox } from "../../../ui-core/components/ui/checkbox.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { MultiSelect, type MultiSelectOption } from "../../../ui-core/components/ui/multi-select.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../ui-core/components/ui/select.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { memberOptions, type TeamMemberCatalogRow } from "../../tasks/people.ts";
import type { ProjectMemberRole, ProjectTeamMemberRow } from "../api.ts";
import { setProjectTeam } from "../api.ts";
import { teamProfiles } from "../lib/project-display-members.ts";

const PROJECT_ROLES: ProjectMemberRole[] = ["project-lead", "project-member", "project-external"];

interface ProjectTeamMembersSectionProps {
	catalog: TeamMemberCatalogRow[];
	className?: string;
	/** Start with the editable list open (header popover, settings sidebar). */
	defaultExpanded?: boolean;
	editable?: boolean;
	projectId: string;
	projectTeamMembers: ProjectTeamMemberRow[];
	/**
	 * `sidebar`: a settings-sidebar section (`SettingsSection` + `SettingsCard`)
	 * with + and pencil in its heading, always shown.
	 */
	variant?: "section" | "sidebar";
}

const initialsOf = (name: string) =>
	name
		.split(/\s+/)
		.map((part) => part[0])
		.join("")
		.toUpperCase()
		.slice(0, 2) || "?";

function formatProjectRoleDisplay(
	role: ProjectMemberRole,
	roleName: string | null,
	t: (key: string) => string,
): string {
	if (roleName?.trim()) {
		return roleName.trim();
	}
	return t(`detail.members.projectRole.${role}`);
}

function ProjectMemberRoleField({
	disabled,
	fullName,
	onRemove,
	onSave,
	role,
	roleName,
	t,
	userId,
}: {
	disabled: boolean;
	fullName: string;
	onRemove: (userId: string, fullName: string) => void;
	onSave: (role: ProjectMemberRole, roleName: string | null) => void;
	role: ProjectMemberRole;
	roleName: string | null;
	t: (key: string) => string;
	userId: string;
}) {
	const [open, setOpen] = useState(false);
	const [isLead, setIsLead] = useState(role === "project-lead");
	const [selectValue, setSelectValue] = useState<ProjectMemberRole>(role === "project-lead" ? "project-member" : role);
	const [inputValue, setInputValue] = useState(roleName ?? "");

	useEffect(() => {
		if (!open) {
			return;
		}
		setIsLead(role === "project-lead");
		setSelectValue(role === "project-lead" ? "project-member" : role);
		setInputValue(roleName ?? "");
	}, [open, role, roleName]);

	const handleSave = () => {
		const effectiveRole = isLead ? "project-lead" : selectValue;
		onSave(effectiveRole as ProjectMemberRole, inputValue.trim() || null);
		setOpen(false);
	};

	const handleRemove = () => {
		onRemove(userId, fullName);
		setOpen(false);
	};

	const displayText = formatProjectRoleDisplay(role, roleName, t) || "-";

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				<button
					aria-label={t("detail.members.editRole")}
					className="group/role -mx-1 inline-flex cursor-pointer items-center gap-1.5 rounded px-1 text-left text-muted-foreground text-xs leading-tight hover:text-foreground hover:outline-dashed hover:outline-1 hover:outline-muted-foreground/50 disabled:cursor-not-allowed disabled:opacity-50"
					disabled={disabled}
					type="button"
				>
					<span className="truncate">{displayText}</span>
					{disabled ? null : (
						<Pencil
							aria-hidden
							className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/role:opacity-100"
						/>
					)}
				</button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-72 p-3" sideOffset={4}>
				<div className="space-y-3">
					<h4 className="font-medium text-sm">{fullName}</h4>
					{isLead ? null : (
						<div className="space-y-2">
							<Label className="text-xs">{t("detail.members.roleLabel")}</Label>
							<Select onValueChange={(v) => setSelectValue(v as ProjectMemberRole)} value={selectValue}>
								<SelectTrigger className="h-8 text-sm">
									<SelectValue>
										{selectValue === "project-external"
											? t("detail.members.projectRole.project-external")
											: t("detail.members.projectRole.project-member")}
									</SelectValue>
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="project-member">
										{t("detail.members.projectRole.project-member")}
									</SelectItem>
									<SelectItem value="project-external">
										{t("detail.members.projectRole.project-external")}
									</SelectItem>
								</SelectContent>
							</Select>
						</div>
					)}
					<div className="flex items-center gap-2">
						<Checkbox
							checked={isLead}
							id="project-lead"
							onCheckedChange={(checked) => setIsLead(checked === true)}
						/>
						<Label className="cursor-pointer font-normal text-sm" htmlFor="project-lead">
							{t("detail.members.projectRole.project-lead")}
						</Label>
					</div>
					<div className="space-y-2">
						<Label className="text-xs">{t("detail.members.roleNameLabel")}</Label>
						<Input
							className="text-sm"
							onChange={(e) => setInputValue(e.target.value)}
							placeholder={t("detail.members.roleNamePlaceholder")}
							value={inputValue}
						/>
					</div>
					<div className="flex justify-between">
						<Button
							className="h-7 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
							onClick={handleRemove}
							size="sm"
							type="button"
							variant="ghost"
						>
							{t("detail.members.remove")}
						</Button>
						<Button className="h-7 gap-1 px-2" onClick={handleSave} size="sm">
							<Check className="h-3.5 w-3.5" />
							{t("detail.phaseForm.save")}
						</Button>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	);
}

function CollapsedMembersPreview({
	formatRole,
	leadMembers,
	onExpand,
	otherMembers,
}: {
	formatRole: (role: ProjectMemberRole, roleName: string | null) => string;
	leadMembers: ProjectTeamMemberRow[];
	onExpand: () => void;
	otherMembers: ProjectTeamMemberRow[];
}) {
	if (leadMembers.length === 0 && otherMembers.length === 0) {
		return null;
	}
	return (
		<button
			className="flex min-w-0 cursor-pointer flex-wrap items-center gap-3 pt-1 text-left transition-opacity hover:opacity-90"
			onClick={onExpand}
			type="button"
		>
			{leadMembers.map((m) => (
				<div className="flex items-center gap-3" key={m.user_id}>
					<Avatar className="h-12 w-12 shrink-0">
						<AvatarFallback className="bg-primary text-base text-primary-foreground">
							{initialsOf(m.full_name)}
						</AvatarFallback>
					</Avatar>
					<div className="min-w-0">
						<p className="truncate font-medium text-sm">{m.full_name}</p>
						<p className="text-muted-foreground text-xs">{formatRole(m.role, m.role_name)}</p>
					</div>
				</div>
			))}
			{otherMembers.length > 0 ? <AvatarStack max={12} profiles={teamProfiles(otherMembers)} size="xl" /> : null}
		</button>
	);
}

export function ProjectTeamMembersSection({
	projectId,
	projectTeamMembers,
	catalog,
	className,
	defaultExpanded = false,
	editable = true,
	variant = "section",
}: ProjectTeamMembersSectionProps) {
	const { t } = useTranslation("projects");
	const members = useMemo(
		() =>
			[...projectTeamMembers].sort((a, b) => {
				if (a.role === "project-lead") {
					return -1;
				}
				if (b.role === "project-lead") {
					return 1;
				}
				return 0;
			}),
		[projectTeamMembers],
	);
	const memberIds = useMemo(() => [...new Set(members.map((m) => m.user_id).filter(Boolean))], [members]);

	const [listExpanded, setListExpanded] = useState(defaultExpanded);
	const [memberToRemove, setMemberToRemove] = useState<{
		fullName: string;
		userId: string;
	} | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const leadMembers = useMemo(() => members.filter((m) => m.role === "project-lead"), [members]);
	const otherMembers = useMemo(() => members.filter((m) => m.role !== "project-lead"), [members]);

	const addOptions: MultiSelectOption[] = useMemo(
		() => memberOptions(catalog.filter(({ id }) => !memberIds.includes(id))),
		[catalog, memberIds],
	);

	const persist = useCallback(
		async (nextMembers: ProjectTeamMemberRow[]) => {
			setSaving(true);
			setError(null);
			try {
				await setProjectTeam(projectId, nextMembers);
			} catch (failed) {
				setError(failed instanceof Error ? failed.message : t("detail.members.saveFailed"));
			} finally {
				setSaving(false);
			}
		},
		[projectId, t],
	);

	const handleRemove = useCallback((userId: string, fullName: string) => {
		setMemberToRemove({ fullName, userId });
	}, []);

	const confirmRemove = useCallback(() => {
		if (!memberToRemove) {
			return;
		}
		const next = members.filter((m) => m.user_id !== memberToRemove.userId).map((m) => ({ ...m }));
		setMemberToRemove(null);
		void persist(next);
	}, [memberToRemove, members, persist]);

	const handleRoleChange = useCallback(
		(userId: string, role: ProjectMemberRole, roleName: string | null) => {
			const next = members.map((m) => {
				if (m.user_id !== userId) {
					if (role === "project-lead" && m.role === "project-lead") {
						return { ...m, role: "project-member" as const };
					}
					return { ...m };
				}
				return { ...m, role, role_name: roleName };
			}) as ProjectTeamMemberRow[];
			void persist(next);
		},
		[members, persist],
	);

	const handleAddFromMultiSelect = useCallback(
		(picked: string[]) => {
			const existingIds = new Set(memberIds);
			const toAdd = picked.filter((id) => !existingIds.has(id));
			const next = [
				...members,
				...toAdd.map((user_id) => ({
					full_name: catalog.find(({ id }) => id === user_id)?.full_name ?? "",
					project_id: projectId,
					user_id,
					role: "project-member" as const,
					role_name: null as string | null,
				})),
			];
			void persist(next);
		},
		[catalog, members, memberIds, projectId, persist],
	);

	// Pencil (open the editable list) and + (add members): in the heading —
	// revealed on hover in the section, always shown in the sidebar.
	const actionsVisible = variant === "sidebar";
	const actions = editable ? (
		<>
			{memberIds.length > 0 ? (
				<Button
					aria-expanded={listExpanded}
					aria-label={listExpanded ? t("detail.members.toggleLabelClose") : t("detail.members.toggleLabel")}
					className={cn(
						"h-7 w-7 p-0 text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/header:opacity-100",
						!actionsVisible && "opacity-0",
					)}
					onClick={() => setListExpanded((v) => !v)}
					size="sm"
					type="button"
					variant="ghost"
				>
					<Pencil className="h-4 w-4" />
				</Button>
			) : null}
			{addOptions.length > 0 ? (
				<div
					className={cn(
						"transition-opacity focus-within:opacity-100 group-hover/header:opacity-100",
						!actionsVisible && "opacity-0",
					)}
				>
					<MultiSelect
						align="end"
						className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground [&_svg]:mx-auto [&_svg]:h-4 [&_svg]:w-4"
						deduplicateOptions
						defaultValue={[]}
						disabled={saving}
						hideSelectAll
						key={memberIds.join(",")}
						onValueChange={(vals) => {
							if (vals.length > 0) {
								handleAddFromMultiSelect(vals);
							}
						}}
						options={addOptions}
						placeholder={t("detail.members.addPlaceholder")}
						popoverClassName="w-64 max-w-full"
						triggerElement={<Plus className="h-4 w-4" />}
						variant="ghost"
					/>
				</div>
			) : null}
		</>
	) : null;
	const content = (
		<>
			{memberIds.length > 0 && !listExpanded ? (
				<CollapsedMembersPreview
					formatRole={(role, roleName) => formatProjectRoleDisplay(role, roleName, t)}
					leadMembers={leadMembers}
					onExpand={() => setListExpanded(true)}
					otherMembers={otherMembers}
				/>
			) : null}

			{error ? <p className="text-destructive text-sm">{error}</p> : null}

			<AlertDialog onOpenChange={(open) => !open && setMemberToRemove(null)} open={!!memberToRemove}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{memberToRemove
								? t("detail.members.removeConfirmTitle", {
										name: memberToRemove.fullName,
									})
								: ""}
						</AlertDialogTitle>
						<AlertDialogDescription>{t("detail.members.removeConfirmDescription")}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							onClick={confirmRemove}
						>
							{t("detail.members.remove")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{memberIds.length === 0 ? (
				<div className="text-muted-foreground text-sm">
					{t("detail.members.emptyDescription")}{" "}
					{!editable ? null : addOptions.length === 0 ? (
						<Link
							className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
							to="/mdl/contacts"
						>
							<Plus className="h-3.5 w-3.5" />
							{t("detail.members.emptyCatalogLink")}
						</Link>
					) : (
						<MultiSelect
							align="start"
							className="inline-flex h-auto w-auto border-0 bg-transparent p-0 font-medium text-primary shadow-none hover:bg-transparent hover:text-primary/80 hover:underline"
							deduplicateOptions
							defaultValue={[]}
							disabled={saving}
							hideSelectAll
							key={memberIds.join(",")}
							onValueChange={(vals) => {
								if (vals.length > 0) {
									handleAddFromMultiSelect(vals);
								}
							}}
							options={addOptions}
							placeholder={t("detail.members.addPlaceholder")}
							popoverClassName="w-64 max-w-full"
							triggerElement={
								<span className="inline-flex items-center gap-1">
									<Plus className="h-3.5 w-3.5" />
									{t("detail.members.addLink")}
								</span>
							}
							variant="ghost"
						/>
					)}
				</div>
			) : null}

			{listExpanded && members.length > 0 ? (
				<ul className={cn("space-y-0", variant !== "sidebar" && "pt-2")}>
					{members.map((member) => (
						<li className="group flex items-center gap-3 py-2.5" key={member.user_id}>
							<Avatar className="h-9 w-9 shrink-0">
								<AvatarFallback className="bg-primary text-primary-foreground text-sm">
									{initialsOf(member.full_name)}
								</AvatarFallback>
							</Avatar>
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium text-sm leading-tight">{member.full_name}</p>
								<div className="leading-tight">
									<ProjectMemberRoleField
										disabled={saving || !editable}
										fullName={member.full_name}
										onRemove={handleRemove}
										onSave={(role, roleName) => handleRoleChange(member.user_id, role, roleName)}
										role={member.role}
										roleName={member.role_name}
										t={t}
										userId={member.user_id}
									/>
								</div>
							</div>
						</li>
					))}
				</ul>
			) : null}
		</>
	);

	if (variant === "sidebar") {
		return (
			<SettingsSection
				action={<div className="flex items-center gap-0.5">{actions}</div>}
				description={t("detail.projectSettings.teamSectionDescription")}
				title={t("detail.projectSettings.teamSection")}
			>
				<SettingsCard className={cn("space-y-3 px-4 py-2", className)}>{content}</SettingsCard>
			</SettingsSection>
		);
	}

	return (
		<div className={cn("mt-6 space-y-3", className)}>
			<div className="group/header flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-1.5">
					<h3 className="flex items-center gap-2 font-heading font-semibold text-lg">
						<Users className="h-4 w-4 shrink-0 text-muted-foreground" />
						{t("detail.members.listHeading")}
					</h3>
					{actions}
				</div>
			</div>
			{content}
		</div>
	);
}
