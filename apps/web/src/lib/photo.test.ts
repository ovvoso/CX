import { describe, expect, it } from "vitest";
import { fitWithin } from "./photo.ts";

describe("fitWithin", () => {
  it("réduit le côté le plus long à 800 px en gardant les proportions", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1080, 1920)).toEqual({ width: 450, height: 800 });
  });

  it("n'agrandit jamais une petite image", () => {
    expect(fitWithin(320, 240)).toEqual({ width: 320, height: 240 });
  });
});
