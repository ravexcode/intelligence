import { z } from 'zod';

export const updateProfileSchema = z.strictObject({
  displayName: z
    .string()
    .trim()
    .min(1, 'displayName cannot be empty')
    .max(80, 'displayName must be at most 80 characters')
    .nullable()
    .optional(),
});
export type UpdateProfile = z.infer<typeof updateProfileSchema>;

export interface ProfileResponse {
  id: string;
  email: string | null;
  displayName: string | null;
  avatarPath: string | null;
  createdAt: string;
}
