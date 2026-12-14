import { z } from 'zod';

export const groupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  leaderId: z.string().uuid(),
  memberIds: z.array(z.string().uuid()).max(100).default([]),
});

export const addMemberSchema = z.object({ userId: z.string().uuid() });