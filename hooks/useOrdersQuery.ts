import { useOrdersQuery as useOrdersQuerySrc } from '../src/hooks/useOrdersQuery';

export const useOrdersQuery = (optsOrPage?: any, limit?: number) => {
	if (typeof optsOrPage === 'object' && optsOrPage !== null) {
		const { page = 1, limit: lim = 10 } = optsOrPage as any;
		return useOrdersQuerySrc(page, lim);
	}
	return useOrdersQuerySrc(typeof optsOrPage === 'number' ? optsOrPage : 1, limit ?? 10);
};
