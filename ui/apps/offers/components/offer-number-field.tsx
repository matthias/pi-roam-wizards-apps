import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../../platform/i18n.ts";
import { InPlaceText } from "../../../platform/live-text.tsx";
import { checkOfferNumberAvailability } from "../api.ts";

/** An offer's number, typed in place and kept when no other offer has it. */
export function OfferNumberField({
	offerId,
	value,
	onSave,
	disabled = false,
	className,
}: {
	offerId: string;
	value: string;
	onSave: (next: string) => void;
	disabled?: boolean;
	className?: string;
}) {
	const { t } = useTranslation("offers");
	const [typed, setTyped] = useState(value);
	const [taken, setTaken] = useState(false);
	useEffect(() => {
		setTyped(value);
		setTaken(false);
	}, [value]);

	const keep = async () => {
		const next = typed.trim();
		if (next === "" || next === value) {
			setTyped(value);
			setTaken(false);
			return;
		}
		try {
			const { available } = await checkOfferNumberAvailability(next, offerId);
			setTaken(!available);
			if (available) onSave(next);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : String(error));
		}
	};

	return (
		<>
			<InPlaceText
				className={className}
				disabled={disabled}
				field="offer_number"
				label={t("offerNumber")}
				onBlur={() => void keep()}
				onChange={(text) => {
					setTyped(text);
					setTaken(false);
				}}
				value={typed}
				wrong={taken}
			/>
			{taken ? (
				<p className="text-destructive text-xs" role="alert">
					{t("numberTaken")}
				</p>
			) : null}
		</>
	);
}
