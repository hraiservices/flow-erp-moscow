import { z } from "zod";
import { NO_AUTOMATIONS, ROLE_CHOICES } from "@/lib/flow-automations";

export const automationsSchema = z.object({
  requirePayment: z.enum(["none", "advance", "full"]).default("none"),
  requiredFields: z.array(z.string()).default([]),
  allowedRoles: z.array(z.string().refine((r) => (ROLE_CHOICES as readonly string[]).includes(r), "Unknown role")).default([]),
  defaultAssignee: z.string().trim().max(120).default(""),
  dueInDays: z.number().int().min(0).max(3650).nullable().default(null),
  whatsappMessage: z.string().trim().max(1000).default(""),
});

export const fieldDefSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,40}$/, "Invalid field key"),
  label: z.string().trim().min(1, "Every field needs a label").max(60),
  type: z.enum(["text", "number", "date", "dropdown", "yesno"]),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
});

export const stageSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Every stage needs a name").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid colour"),
  isFinal: z.boolean().default(false),
  isPaid: z.boolean().default(false),
  countsAsLate: z.boolean().default(true),
  automations: automationsSchema.default(NO_AUTOMATIONS),
});

export const flowBodySchema = z.object({
  name: z.string().trim().min(1, "Give the flow a name").max(80),
  description: z.string().trim().max(300).optional().default(""),
  template: z.string().max(40).optional().default("blank"),
  stages: z.array(stageSchema).min(1, "A flow needs at least one stage").max(30),
  fieldDefs: z.array(fieldDefSchema).max(40).default([]),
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

/** Returns an error message when field keys repeat, a dropdown has no choices, or a stage refers to a field that does not exist. */
export function fieldProblems(body: Pick<FlowBody, "fieldDefs" | "stages">): string | null {
  const keys = new Set<string>();
  for (const f of body.fieldDefs) {
    if (keys.has(f.key)) return `Two fields are both called “${f.label}”`;
    keys.add(f.key);
    if (f.type === "dropdown" && f.options.length === 0) return `Add choices to the dropdown “${f.label}”`;
  }
  for (const s of body.stages) {
    const bad = s.automations.requiredFields.find((k) => !keys.has(k));
    if (bad) return `Stage “${s.name}” requires a field that no longer exists`;
  }
  return null;
}
