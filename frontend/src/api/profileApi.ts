import { http } from './httpClient';
import type { ChangePasswordInput, Profile, UpdateProfileInput } from '../types/profile';

export const profileApi = {
  get: () => http.get<{ profile: Profile }>('/profile').then((r) => r.profile),
  update: (input: UpdateProfileInput) => http.patch<{ profile: Profile }>('/profile', input).then((r) => r.profile),
  changePassword: (input: ChangePasswordInput) => http.post<{ message: string }>('/profile/password', input),
  revokeOtherSessions: () => http.post<{ message: string }>('/profile/sessions/revoke-others', {}),
};
