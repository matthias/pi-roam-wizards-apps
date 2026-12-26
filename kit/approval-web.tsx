// The card a person approves an agent's action with, in the chat and in the Inbox.

import { Button, Stack, Text } from "@earendil-works/elanor-react";
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type RequestFormProps, requestForm, useMessages } from "@earendil-works/pi-roam/v1/web";
import { pageLanguage } from "./format.ts";
import type { Approval, ApprovalRequest } from "./kind.ts";
import type { AppMessages } from "./messages.ts";

type Answer = { readonly allow: boolean };

export function approvalPage(self: FacetSelf, approval: ApprovalRequest, messages: AppMessages): void {
	function Form({ input, canAnswer, pending, failed, answer, decline }: RequestFormProps<Approval, Answer>) {
		const { t } = useMessages(messages);
		const { facts } = input[pageLanguage()];
		return (
			<Stack gap="medium">
				<dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "2px 16px", margin: 0 }}>
					{Object.entries(facts).map(([name, value]) => (
						<div key={name} style={{ display: "contents" }}>
							<dt style={{ opacity: 0.7 }}>{name}</dt>
							<dd style={{ margin: 0 }}>{value}</dd>
						</div>
					))}
				</dl>
				{failed ? <Text>{t("answerFailed")}</Text> : null}
				{canAnswer ? (
					<Stack direction="row" gap="small">
						<Button disabled={pending} onClick={() => void answer({ allow: true })}>
							{t("approve")}
						</Button>
						<Button disabled={pending} onClick={() => void decline()} hierarchy="tertiary">
							{t("reject")}
						</Button>
					</Stack>
				) : null}
			</Stack>
		);
	}
	function Description({ input }: { readonly input: Approval }) {
		const { action, record } = input[pageLanguage()];
		return `${action}: ${record}`;
	}
	requestForm(self, approval, Form, { title: messages.message("approval"), description: Description });
}
