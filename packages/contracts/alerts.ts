import { z } from "zod";
export const alertQuery = z.object({
  hazard: z.string().trim().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export const alertId = z.string().uuid();
