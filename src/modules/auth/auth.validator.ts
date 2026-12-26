import { errorMessages } from '@/shared/domain';
import { z } from '@/shared/libs';
import { baseStringType } from '@/shared/validators';
import { USER_PASSWORD_REGEX, USER_ROLES_ARRAY, USERNAME_REGEX } from './domain';

export const registerUserSchema = z.object({
  name: baseStringType.min(2).max(100),
  lastName: baseStringType.max(100),
  password: z.string().min(8).max(128).regex(USER_PASSWORD_REGEX, errorMessages.auth.passwordRegex),
  userName: baseStringType.min(4).max(50).regex(USERNAME_REGEX, errorMessages.auth.userNameRegex),
  email: z.email().max(100).nullable().optional(),
  role: z.enum(USER_ROLES_ARRAY, errorMessages.auth.invalidRole),
});
export const loginUserSchema = registerUserSchema
  .pick({ userName: true, password: true })
  .extend({ password: z.string() });

export const updateUserSchema = registerUserSchema
  .pick({ name: true, lastName: true, userName: true })
  .partial()
  .refine((data) => Object.keys(data).length > 0, { message: errorMessages.common.bodyEmpty });

export const resetUserPasswordSchema = z.object({
  password: z.string().min(8).max(128).regex(USER_PASSWORD_REGEX, errorMessages.auth.passwordRegex),
});

export type RegisterUserDto = z.infer<typeof registerUserSchema>;
export type LoginUserDto = z.infer<typeof loginUserSchema>;

export type UpdateUserDto = z.infer<typeof updateUserSchema>;
export type ResetUserPasswordDto = z.infer<typeof resetUserPasswordSchema>;
