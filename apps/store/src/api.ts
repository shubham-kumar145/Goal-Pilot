import { createApi } from '@reduxjs/toolkit/query/react';
import { makeBaseQuery } from '@shared/api';

export interface Customer { id: string; name: string; email: string; role: string; phone?: string; city?: string; avatarColor?: string; prefs?: { theme: 'light' | 'dark'; pincode: string; recent: RecentItem[] } }
export interface RecentItem { productId: string; name: string; slug: string; price: number; mrp: number; image?: string; rating?: number; reviewCount?: number; stock?: number; brand?: string }

export const api = createApi({
  reducerPath: 'api',
  baseQuery: makeBaseQuery('store'),
  tagTypes: ['Me', 'Cart', 'Data'],
  endpoints: (b) => ({
    me: b.query<{ user: Customer }, void>({ query: () => '/auth/me', providesTags: ['Me'] }),
    get: b.query<any, { path: string; params?: Record<string, unknown> }>({
      query: ({ path, params }) => ({ url: path, params: Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '' && v !== null)) }),
      providesTags: (_r, _e, a) => (a.path === '/cart' ? ['Cart'] : ['Data']),
    }),
    send: b.mutation<any, { path: string; method?: string; body?: unknown }>({
      query: ({ path, method = 'POST', body }) => ({ url: path, method, body }),
      invalidatesTags: (_r, err, a) => (err ? [] : a.path.startsWith('/auth') ? ['Me', 'Cart', 'Data'] : a.path.startsWith('/cart') ? ['Cart'] : ['Data', 'Cart']),
    }),
  }),
});
export const { useMeQuery, useGetQuery, useSendMutation } = api;
