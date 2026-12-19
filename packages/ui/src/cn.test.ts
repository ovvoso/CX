import { describe, expect, it } from "vitest";
import { buttonVariants } from "./button.tsx";
import { cn } from "./cn.ts";

describe("cn", () => {
  it("garde la dernière classe en conflit", () => {
    expect(cn("px-2 text-ink", false, "px-4")).toBe("text-ink px-4");
  });
});

describe("buttonVariants", () => {
  it("utilise Braise pour l'action principale et 56 px pour la caisse", () => {
    expect(buttonVariants()).toContain("bg-brand");
    expect(buttonVariants({ size: "pos" })).toContain("h-14");
  });
});
