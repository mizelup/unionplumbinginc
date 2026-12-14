import { http } from './httpClient';
import type { GroupInput, WorkGroup } from '../types/group';

export const groupsApi = {
  list: () => http.get<{ groups: WorkGroup[] }>('/groups').then((r) => r.groups),
  create: (data: GroupInput) => http.post<{ group: WorkGroup }>('/groups', data).then((r) => r.group),
  update: (id: string, data: GroupInput) => http.put<{ group: WorkGroup }>(`/groups/${id}`, data).then((r) => r.group),
  remove: (id: string) => http.delete<null>(`/groups/${id}`),
  addMember: (id: string, userId: string) =>
    http.post<{ group: WorkGroup }>(`/groups/${id}/members`, { userId }).then((r) => r.group),
};