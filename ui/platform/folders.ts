// The machines whose folders the person can choose from here.

import { type ComponentType, createContext, useContext } from "react";

export type FolderPickerProps = { readonly machine: string; readonly onPick: (path: string) => void };
export type FoldersHere = {
	readonly machines: readonly { readonly id: string; readonly name: string }[];
	/** Shows one machine's folders; the person picks one. */
	readonly Picker: ComponentType<FolderPickerProps>;
};

const Here = createContext<FoldersHere | undefined>(undefined);
export const FoldersProvider = Here.Provider;
export const useFoldersHere = (): FoldersHere | undefined => useContext(Here);
