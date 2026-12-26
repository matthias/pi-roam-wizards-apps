// What a person who may only read an app sees of its editors: the same page, with nothing to change on it.

import type { ReactNode } from "react";
import { recordsOf } from "./records.ts";

/** Whether the person may change the app's records here. */
export const isEditable = (app: string): boolean => recordsOf(app)?.writes === true;

/** Fields and buttons that change the app's records: disabled for who may only read them. */
export const Editable = ({ app, children }: { readonly app: string; readonly children: ReactNode }) => (
	<fieldset className="contents" disabled={!isEditable(app)}>
		{children}
	</fieldset>
);
