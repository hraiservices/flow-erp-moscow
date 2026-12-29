import { describe, it, expect } from "vitest";
import { fetchPublicOrderStatus } from "./public-order-status";

describe("fetchPublicOrderStatus", () => {
  it("rejects tokens that are not link tokens without touching the database", async () => {
    const client = { from: () => { throw new Error("should not query"); } } as never;
    expect(await fetchPublicOrderStatus("../../etc", client)).toBeNull();
    expect(await fetchPublicOrderStatus("short", client)).toBeNull();
  });
});
