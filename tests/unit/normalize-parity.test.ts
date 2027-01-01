import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeQuote } from "../../packages/schemas/src/normalize.ts";

const cases = JSON.parse(readFileSync(new URL("../fixtures/normalize-cases.json", import.meta.url), "utf8")) as { in: string; out: string }[];

describe("normalizeQuote parity with the Python verifier", () => {
  it.each(cases)("normalises %#", (c) => {
    expect(normalizeQuote(c.in)).toBe(c.out);
  });
});
