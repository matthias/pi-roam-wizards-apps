import { Link2 } from "lucide-react";
import { Link } from "../../../platform/router.tsx";

export function projectDetailPath(projectId: string) {
	return `/mdl/projects/${encodeURIComponent(projectId)}`;
}

export function taskDetailPath(taskId: string) {
	return `/mdl/tasks/${encodeURIComponent(taskId)}`;
}

interface TrackingEntityLinkProps {
	ariaLabel: string;
	href: string;
}

export function TrackingEntityLink({ ariaLabel, href }: TrackingEntityLinkProps) {
	return (
		<Link
			aria-label={ariaLabel}
			className="inline-flex shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
			to={href}
		>
			<Link2 className="size-3.5" />
		</Link>
	);
}
