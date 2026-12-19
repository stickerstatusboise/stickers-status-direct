import { describe, expect, it } from "vitest";
import { CATALOG, productFor } from "./catalog";

describe("productFor", () => {
  it("names the product after the shape for gloss and matte", () => {
    expect(productFor("circle", "gloss").name).toBe("Circle Stickers");
    expect(productFor("square", "gloss").name).toBe("Square Stickers");
    expect(productFor("rect", "matte").name).toBe("Rectangle Stickers");
    expect(productFor("oval", "matte").name).toBe("Oval Stickers");
    expect(productFor("diecut", "gloss").name).toBe("Die Cut Stickers");
  });

  it("names the product after a special material, whatever the shape", () => {
    expect(productFor("diecut", "clear").name).toBe("Clear Stickers");
    expect(productFor("circle", "holo").name).toBe("Holographic Stickers");
    expect(productFor("square", "reflective").name).toBe("Reflective Stickers");
  });

  it("gives every product back from its own defaults", () => {
    for (const p of CATALOG.products) expect(productFor(p.shape, p.material).id).toBe(p.id);
  });
});
