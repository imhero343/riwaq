import { z } from "zod";

export const institutionSchema = z.object({
  name: z.string().trim().min(2, "اكتب اسم المؤسسة").max(120),
  kind: z.enum(["hawza", "college"]),
  country: z.string().trim().max(60).optional(),
  city: z.string().trim().max(60).optional(),
  hawzaNodeId: z.number().int().positive().nullable().optional(),
});
