import { z } from 'zod';

export const listAuditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Cursor for the next page: pass the smallest seq of the page you have. */
  before: z.coerce.number().int().positive().optional(),
  action: z
    .string()
    .regex(/^[a-z0-9_.]{1,64}$/)
    .optional()
    .meta({ example: 'auth.login_failed' }),
  actorId: z.uuid().optional(),
  subjectId: z.string().min(1).max(64).optional(),
});
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
