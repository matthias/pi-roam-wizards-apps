import { Separator as SeparatorPrimitive } from "base-ui/separator";

import { cn } from "../../utils.ts";

function Separator({ className, orientation = "horizontal", ...props }: SeparatorPrimitive.Props) {
	return (
		<SeparatorPrimitive
			className={cn(
				"shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:h-full data-vertical:w-px",
				className,
			)}
			data-slot="separator"
			orientation={orientation}
			{...props}
		/>
	);
}

export { Separator };
