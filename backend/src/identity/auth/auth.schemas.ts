import { z } from 'zod';
import { isValidIin } from '../domain/iin.js';
import { PASSWORD_MAX_LENGTH } from '../domain/password-policy.js';
import { ROLES } from '../domain/roles.js';

const email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email('Enter a valid e-mail address.'))
  .transform((v) => v.toLowerCase())
  .meta({ example: 'researcher@cyberhunt.test' });

/** Length and breach checks run in the service, so the error messages are specific. */
const password = z
  .string()
  .max(PASSWORD_MAX_LENGTH * 4)
  .meta({
    description: 'At least 12 characters, not a known breached password.',
    example: 'Steppe-Eagle-Over-Turkestan-42',
  });

/** Kazakhstan mobile number, normalised to E.164: +7 7XX XXX XX XX, or 8 7XX ... */
const phone = z
  .string()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .transform((v) =>
    v.startsWith('8') && v.length === 11 ? `+7${v.slice(1)}` : v,
  )
  .pipe(
    z
      .string()
      .regex(
        /^\+77\d{9}$/,
        'Enter a Kazakhstan mobile number, e.g. +7 701 123 45 67.',
      ),
  )
  .meta({ example: '+7 701 123 45 67' });

const token = z.string().min(20).max(200);
const totpCode = z
  .string()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.')
  .meta({
    description: '6-digit code from the authenticator app',
    example: '123456',
  });

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2)
    .max(200)
    .meta({ example: 'Aru Researcher' }),
  iin: z
    .string()
    .trim()
    .refine(isValidIin, 'IIN must have 12 digits and a valid check digit.')
    .meta({
      description: 'Individual Identification Number, 12 digits',
      example: '990101300122',
    }),
  phone,
  email,
  password,
});
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z
    .string()
    .min(1)
    .max(PASSWORD_MAX_LENGTH * 4)
    .meta({ example: 'Steppe-Eagle-Over-Turkestan-42' }),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const emailOnlySchema = z.object({ email });
export const tokenSchema = z.object({ token });

export const acceptInviteSchema = z.object({ token, password });
export type AcceptInviteDto = z.infer<typeof acceptInviteSchema>;

export const mfaTokenSchema = z.object({
  mfaToken: z.string().min(20).max(2000),
});

export const activateTotpSchema = mfaTokenSchema.extend({ code: totpCode });
export type ActivateTotpDto = z.infer<typeof activateTotpSchema>;

export const verifySecondFactorSchema = mfaTokenSchema
  .extend({
    code: totpCode.optional(),
    recoveryCode: z.string().trim().min(16).max(24).optional(),
  })
  .refine(
    (v) => !!v.code !== !!v.recoveryCode,
    'Send either a TOTP code or a recovery code.',
  );
export type VerifySecondFactorDto = z.infer<typeof verifySecondFactorSchema>;

// ---------- administration ----------

export const roleSchema = z.enum(ROLES);

export const createStaffUserSchema = z.object({
  fullName: z.string().trim().min(2).max(200),
  email,
  phone: phone.optional(),
  roles: z
    .array(roleSchema.exclude(['researcher']))
    .min(1)
    .max(ROLES.length),
});
export type CreateStaffUserDto = z.infer<typeof createStaffUserSchema>;

export const setRolesSchema = z.object({
  roles: z.array(roleSchema).min(1).max(ROLES.length),
});
export type SetRolesDto = z.infer<typeof setRolesSchema>;

export const blockUserSchema = z.object({
  reason: z.string().trim().min(5).max(1000),
});
export type BlockUserDto = z.infer<typeof blockUserSchema>;

export const listUsersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  role: roleSchema.optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
