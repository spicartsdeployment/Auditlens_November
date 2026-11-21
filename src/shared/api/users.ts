import api from './client'
import type { User, PermissionOverride } from '@/shared/types'

function normalizeUserList(data: unknown): User[] {
  if (Array.isArray(data)) return data as User[]

  if (data && typeof data === 'object') {
    const response = data as Record<string, unknown>
    for (const key of ['users', 'items', 'results', 'data']) {
      if (Array.isArray(response[key])) return response[key] as User[]
    }
  }

  throw new TypeError('Unexpected response from users endpoint: expected a user list')
}

export const usersApi = {
  list: () => api.get<unknown>('/users').then((response) => ({
    ...response,
    data: normalizeUserList(response.data),
  })),
  get: (id: number) => api.get<User>(`/users/${id}`),
  create: (data: Partial<User> & { password: string }) => api.post<User>('/users', data),
  update: (id: number, data: Partial<User>) => api.patch<User>(`/users/${id}`, data),
  delete: (id: number) => api.delete(`/users/${id}`),
  setPermissions: (id: number, permissions: PermissionOverride[]) =>
    api.put<PermissionOverride[]>(`/users/${id}/permissions`, permissions),
}
