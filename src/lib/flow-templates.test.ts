import { describe, expect, it } from "vitest";
import { FLOW_TEMPLATES, templateById } from "./flow-templates";
import { duplicateStageName, flowBodySchema } from "./flow-validation";

describe("flow templates", () => {
  it("every template passes the same validation the API applies", () => {
    for (const t of FLOW_TEMPLATES) {
      const r = flowBodySchema.safeParse({ name: t.flowName, stages: t.stages });
      expect(r.success, t.id).toBe(true);
      expect(duplicateStageName(t.stages), t.id).toBeNull();
    }
  });

  it("every template ends in a final stage and falls back to blank for an unknown id", () => {
    for (const t of FLOW_TEMPLATES) expect(t.stages[t.stages.length - 1].isFinal, t.id).toBe(true);
    expect(templateById("nope").id).toBe("blank");
  });
});

describe("flow validation", () => {
  it("rejects empty stage lists, blank names and duplicates", () => {
    expect(flowBodySchema.safeParse({ name: "x", stages: [] }).success).toBe(false);
    expect(flowBodySchema.safeParse({ name: "x", stages: [{ name: " ", color: "#112233" }] }).success).toBe(false);
    expect(duplicateStageName([{ name: "Done" }, { name: " done " }])).toMatch(/Two stages/);
  });
});
