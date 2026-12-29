import { z } from "zod";

export const stageSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Every stage needs a name").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid colour"),
  isFinal: z.boolean().default(false),
  isPaid: z.boolean().default(false),
  countsAsLate: z.boolean().default(true),
});

export const flowBodySchema = z.object({
  name: z.string().trim().min(1, "Give the flow a name").max(80),
  description: z.string().trim().max(300).optional().default(""),
  template: z.string().max(40).optional().default("blank"),
  stages: z.array(stageSchema).min(1, "A flow needs at least one stage").max(30),
  /** Removed stage id -> stage id its orders move to. */
  moves: z.record(z.string(), z.string()).optional().default({}),
});

export type FlowBody = z.infer<typeof flowBodySchema>;

/** Returns an error message, or null when the stage names are distinct. */
export function duplicateStageName(stages: { name: string }[]): string | null {
  const seen = new Set<string>();
  for (const s of stages) {
    const k = s.name.trim().toLowerCase();
    if (seen.has(k)) return `Two stages are named "${s.name.trim()}"`;
    seen.add(k);
  }
  return null;
}
