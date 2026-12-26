// The addresses inside one app's view: Pi Roam keeps them as the view's part of its own, so Back and links work.

import { unstable_createAdapterProvider as adapterProvider } from "nuqs/adapters/custom";
import {
	type AnchorHTMLAttributes,
	Children,
	createContext,
	isValidElement,
	type ReactElement,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import type { RichEditorLinkClickHandler } from "../tiptap-editor/rich/editor-link-click.ts";

export type NavigateFunction = (to: string | number, options?: { readonly replace?: boolean }) => void;
type Location = { readonly pathname: string; readonly search: string };
type Search = URLSearchParams | Record<string, string> | string;

const locationOf = (address: string): Location => {
	const at = address.indexOf("?");
	return at < 0 ? { pathname: address, search: "" } : { pathname: address.slice(0, at), search: address.slice(at) };
};

const Where = createContext<{ location: Location; navigate: NavigateFunction; now: () => Location } | undefined>(
	undefined,
);
const Params = createContext<Readonly<Record<string, string>>>({});

function useWhere() {
	const where = useContext(Where);
	if (where === undefined) throw new Error("wizards: outside of an app's pages");
	return where;
}

export type AddressRouterProps = {
	readonly address: string;
	readonly go: (address: string, how: { readonly replace: boolean }) => void;
	readonly children: ReactNode;
};

export function AddressRouter({ address, go, children }: AddressRouterProps) {
	// Where the app is on its way to: two steps in a row build on each other before the page draws again.
	const latest = useRef(address);
	useLayoutEffect(() => {
		latest.current = address;
	}, [address]);
	const where = useMemo(() => {
		const navigate: NavigateFunction = (to, options) => {
			if (typeof to === "number") return history.go(to);
			const next = to.startsWith("?") ? locationOf(latest.current).pathname + (to === "?" ? "" : to) : to;
			if (next === latest.current) return;
			latest.current = next;
			go(next, { replace: options?.replace === true });
		};
		return { navigate, now: () => locationOf(latest.current) };
	}, [go]);
	const value = useMemo(() => ({ ...where, location: locationOf(address) }), [where, address]);
	return <Where value={value}>{children}</Where>;
}

export const useNavigate = (): NavigateFunction => useWhere().navigate;
export const useLocation = (): Location => useWhere().location;

export function useParams<T extends Record<string, string>>(): Readonly<Partial<T>> {
	return useContext(Params) as Partial<T>;
}

export function useSearchParams() {
	const { location, navigate, now } = useWhere();
	const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
	const set = useCallback(
		(next: Search | ((now: URLSearchParams) => Search), options?: { readonly replace?: boolean }) => {
			const given = typeof next === "function" ? next(new URLSearchParams(now().search)) : next;
			navigate(`?${new URLSearchParams(given)}`, options);
		},
		[navigate, now],
	);
	return [params, set] as const;
}

type RouteProps = { readonly path: string; readonly element: ReactNode };
/** One page of `Routes`. */
export const Route = (_props: RouteProps): null => null;

const partsOf = (path: string) => path.split("/").filter(Boolean);

function matched(path: string, pathname: string): Record<string, string> | undefined {
	const wanted = partsOf(path);
	const given = partsOf(pathname);
	if (wanted.length !== given.length) return undefined;
	const params: Record<string, string> = {};
	for (const [at, part] of wanted.entries()) {
		if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(given[at]!);
		else if (part !== given[at]) return undefined;
	}
	return params;
}

/** The page of the address: of two that fit, the one that names more of it. */
export function Routes({ children }: { readonly children: ReactNode }) {
	const { pathname } = useLocation();
	const fitting = Children.toArray(children)
		.filter((child): child is ReactElement<RouteProps> => isValidElement(child))
		.flatMap(({ props }) => {
			const params = matched(props.path, pathname);
			return params === undefined ? [] : [{ ...props, params }];
		})
		.sort((a, b) => Object.keys(a.params).length - Object.keys(b.params).length)[0];
	const key = JSON.stringify(fitting?.params ?? {});
	const params = useMemo(() => JSON.parse(key) as Record<string, string>, [key]);
	return fitting === undefined ? null : <Params value={params}>{fitting.element}</Params>;
}

export function Navigate({ to, replace = false }: { readonly to: string; readonly replace?: boolean }) {
	const navigate = useNavigate();
	useEffect(() => navigate(to, { replace }), [navigate, to, replace]);
	return null;
}

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { readonly to: string; readonly replace?: boolean };

export function Link({ to, replace = false, onClick, ...rest }: LinkProps) {
	const navigate = useNavigate();
	return (
		<a
			{...rest}
			href={to}
			onClick={(event) => {
				onClick?.(event);
				const prevented = event.defaultPrevented;
				event.preventDefault();
				if (!prevented) navigate(to, { replace });
			}}
		/>
	);
}

export const SearchInAddress = adapterProvider(() => {
	const [searchParams] = useSearchParams();
	const { navigate, now } = useWhere();
	return {
		searchParams,
		updateUrl: (search: URLSearchParams, options: { readonly history: "push" | "replace" }) =>
			navigate(`?${search}`, { replace: options.history === "replace" }),
		getSearchParamsSnapshot: () => new URLSearchParams(now().search),
	};
});

/** In-app links (other note pages) navigate in place; the rest open normally. */
export const navigateInApp =
	(navigate: ReturnType<typeof useNavigate>): RichEditorLinkClickHandler =>
	(href, event) => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return false;
		}
		const url = new URL(href, window.location.href);
		if (url.origin !== window.location.origin) {
			return false;
		}
		navigate(`${url.pathname}${url.search}${url.hash}`);
		return true;
	};
