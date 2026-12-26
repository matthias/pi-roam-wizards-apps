// The cache between the pages and an app's records.

export {
	keepPreviousData,
	QueryClient,
	QueryClientProvider,
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
export { beginOptimisticUpdate } from "./begin-optimistic-update.ts";
export {
	createOptimisticId,
	patchOptimisticItems,
	prependOptimisticItem,
	reconcileOptimisticItem,
	removeOptimisticItems,
} from "./paginated-list.ts";
