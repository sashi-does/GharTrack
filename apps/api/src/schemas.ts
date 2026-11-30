import { z } from 'zod';

const status = z.enum(['pending', 'in_progress', 'done']);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const room = z.object({
  id: z.string(), type: z.string(), name: z.string().max(60), floor: z.number().int().min(0).max(3), weight: z.number().positive(),
  open: z.boolean().optional(), master: z.boolean().optional(), attachedTo: z.string().optional(),
});
export const designSchema = z.object({
  plot: z.object({ w: z.number().min(12).max(200), d: z.number().min(15).max(200) }),
  floors: z.number().int().min(1).max(4),
  budget: z.number().nonnegative().nullable(),
  facing: z.string().max(10),
  openKitchen: z.boolean(), garden: z.boolean(), parking: z.boolean(),
  balcony: z.object({ side: z.enum(['front', 'back', 'left', 'right']), floor: z.number().int() }).nullable(),
  rooms: z.array(room).max(40),
  version: z.number(),
});

const item = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('progress'), work: z.string(), floor: z.number().nullable(), status: z.enum(['in_progress', 'done']), percent: z.number().nullable().optional(), text: z.string().optional(), milestoneId: z.string().optional() }),
  z.object({ kind: z.literal('material'), material: z.string().min(1).max(60), qty: z.number().positive(), unit: z.string().max(20), cost: z.number().nonnegative().nullable() }),
  z.object({ kind: z.literal('payment'), amount: z.number().positive(), payee: z.string().min(1).max(60), category: z.enum(['Labour', 'Materials', 'Professional & approvals', 'Other']), note: z.string().max(200).default('') }),
  z.object({ kind: z.literal('note'), text: z.string().min(1).max(500) }),
]);

export const createProjectSchema = z.object({ name: z.string().min(1).max(80).optional(), design: designSchema });
export const updateDesignSchema = z.object({ design: designSchema, changes: z.array(z.object({ text: z.string(), at: z.string() })).max(200), name: z.string().max(80).optional() });
export const entriesSchema = z.object({
  items: z.array(item).max(20),
  date: date.optional(),
  photo: z.string().nullable().optional(),
  transcript: z.string().max(2000).nullable().optional(),
}).refine((b) => b.items.length > 0 || !!b.photo, 'Nothing to save');
export const milestonePatchSchema = z.object({ status, date: date.nullable().optional() });
