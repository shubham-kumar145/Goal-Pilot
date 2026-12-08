// One small RTK Query API. Every list uses `get`, every change uses `send`.
// Any change (by a human or GoalPilot) refreshes the lists on screen ("Data" tag).
import { createApi } from '@reduxjs/toolkit/query/react';
import { makeBaseQuery } from '@shared/api';

export interface Me {
  id: string; name: string; email: string; role: 'viewer' | 'support' | 'manager' | 'admin' | 'seller' | 'customer';
  permissions: string[]; refundLimit: number | null; avatarColor?: string; phone?: string; city?: string;
  seller?: { storeName?: string; gstin?: string };
  prefs?: { theme: 'light' | 'dark' };
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: makeBaseQuery('admin'),
  tagTypes: ['Data', 'Me'],
  endpoints: (b) => ({
    me: b.query<{ user: Me }, void>({ query: () => '/auth/me', providesTags: ['Me'] }),
    get: b.query<any, { path: string; params?: Record<string, unknown> }>({
      query: ({ path, params }) => ({ url: path, params: Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '' && v !== null)) }),
      providesTags: ['Data'],
    }),
    send: b.mutation<any, { path: string; method?: string; body?: unknown }>({
      query: ({ path, method = 'POST', body }) => ({ url: path, method, body }),
      invalidatesTags: (_r, err, arg) => (err ? [] : arg.path.startsWith('/auth') ? ['Me', 'Data'] : ['Data']),
    }),
  }),
});

export const { useMeQuery, useGetQuery, useSendMutation } = api;
