import { describe, expect, it } from "vitest";
import { CATEGORY_ORDER, FLOW_TEMPLATES, templateById } from "./flow-templates";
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

describe("template catalogue", () => {
  it("has unique ids and every template sits in a known category", () => {
    const ids = FLOW_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of FLOW_TEMPLATES) expect(CATEGORY_ORDER as readonly string[], t.id).toContain(t.category);
  });

  it("offers the Fashion / Tailoring category with several templates", () => {
    const fashion = FLOW_TEMPLATES.filter((t) => t.category === "Fashion / Tailoring");
    expect(fashion.length).toBeGreaterThanOrEqual(5);
    expect(templateById("tailoring").name).toBe("Fashion / Tailoring");
  });

  it("marks a paid stage only where a payment stage exists", () => {
    for (const t of FLOW_TEMPLATES) {
      const paid = t.stages.filter((x) => x.isPaid);
      expect(paid.length, t.id).toBeLessThanOrEqual(1);
      if (paid.length) expect(t.stages[t.stages.length - 1].isPaid, t.id).toBe(true);
    }
  });
});

describe("flow validation", () => {
  it("rejects empty stage lists, blank names and duplicates", () => {
    expect(flowBodySchema.safeParse({ name: "x", stages: [] }).success).toBe(false);
    expect(flowBodySchema.safeParse({ name: "x", stages: [{ name: " ", color: "#112233" }] }).success).toBe(false);
    expect(duplicateStageName([{ name: "Done" }, { name: " done " }])).toMatch(/Two stages/);
  });
});
