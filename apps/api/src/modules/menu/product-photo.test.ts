import { schema, withRestaurant } from "@cx/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  asDevice,
  asUser,
  seedDevice,
  seedOwner,
  setupTestApp,
  type TestContext,
} from "../../test-app.test-utils.ts";
import { detectPhotoType } from "./product-photo.service.ts";

let ctx: TestContext;
let owner: string;
let manager: string;
let stranger: string;
let restaurantId: string;
let productId: string;
let token: string;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);
const WEBP = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);

interface ProductBody {
  id: string;
  imageUrl: string | null;
}

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "proprio@exemple.gn"));
  manager = await addMember(ctx, "manager@exemple.gn", restaurantId, "manager");
  ({ cookie: stranger } = await seedOwner(ctx, "autre@exemple.gn", "Ailleurs"));
  token = await seedDevice(ctx, owner, restaurantId);
  const base = `/v1/restaurants/${restaurantId}/menu`;
  const category = await ctx.app.request(
    `${base}/categories`,
    asUser(owner, "POST", { name: "Burgers" }),
  );
  const { id: categoryId } = (await category.json()) as { id: string };
  const product = await ctx.app.request(
    `${base}/products`,
    asUser(owner, "POST", { categoryId, name: "Burger maison", price: 45_000 }),
  );
  productId = ((await product.json()) as ProductBody).id;
});

afterAll(async () => {
  await ctx.close();
});

const photoUrl = () => `/v1/restaurants/${restaurantId}/menu/products/${productId}/photo`;

function upload(cookie: string, bytes: Uint8Array, type = "image/png") {
  return ctx.app.request(photoUrl(), {
    method: "PUT",
    headers: { cookie, origin: "http://localhost:5173", "content-type": type },
    body: bytes,
  });
}

async function storedKey(): Promise<string | null> {
  const [row] = await withRestaurant(ctx.db, restaurantId, (tx) =>
    tx
      .select({ imageKey: schema.products.imageKey })
      .from(schema.products)
      .where(eq(schema.products.id, productId)),
  );
  return row?.imageKey ?? null;
}

describe("detectPhotoType", () => {
  it("reconnaît JPEG, PNG et WebP par leurs premiers octets", () => {
    expect(detectPhotoType(JPEG)).toBe("image/jpeg");
    expect(detectPhotoType(PNG)).toBe("image/png");
    expect(detectPhotoType(WEBP)).toBe("image/webp");
    expect(detectPhotoType(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(detectPhotoType(new Uint8Array())).toBeNull();
  });
});

describe("photo d'un produit", () => {
  it("un manager pose une photo : stockée, adresse publique renvoyée, menu de la caisse à jour", async () => {
    const response = await upload(manager, PNG);
    expect(response.status).toBe(200);
    const product = (await response.json()) as ProductBody;
    const key = await storedKey();
    expect(key).toMatch(new RegExp(`^restaurants/${restaurantId}/products/${productId}/.+\\.png$`));
    expect(product.imageUrl).toBe(`https://photos.exemple.test/${key}`);
    expect(ctx.photos.objects.get(key ?? "")?.contentType).toBe("image/png");

    const menu = await ctx.app.request("/v1/device/menu", asDevice(token));
    const { products } = (await menu.json()) as { products: ProductBody[] };
    expect(products[0]?.imageUrl).toBe(product.imageUrl);
  });

  it("remplacer la photo supprime l'ancienne du stockage et trace le changement", async () => {
    const before = await storedKey();
    const response = await upload(owner, JPEG, "image/png"); // le type annoncé est ignoré
    expect(response.status).toBe(200);
    const after = await storedKey();
    expect(after).toMatch(/\.jpg$/);
    expect(ctx.photos.objects.has(before ?? "")).toBe(false);
    expect(ctx.photos.objects.get(after ?? "")?.contentType).toBe("image/jpeg");

    const logs = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx
        .select()
        .from(schema.auditLogs)
        .where(eq(schema.auditLogs.action, "product.photo_changed")),
    );
    expect(logs).toHaveLength(2);
  });

  it("refuse un fichier qui n'est pas une image (415) ou trop lourd (413)", async () => {
    const key = await storedKey();
    const svg = await upload(owner, new TextEncoder().encode("<svg></svg>"), "image/svg+xml");
    expect(svg.status).toBe(415);
    const big = new Uint8Array(2_000_001);
    big.set(PNG);
    const tooLarge = await upload(owner, big);
    expect(tooLarge.status).toBe(413);
    expect(((await tooLarge.json()) as { error: { code: string } }).error.code).toBe(
      "PHOTO_TOO_LARGE",
    );
    expect(await storedKey()).toBe(key);
  });

  it("refuse un compte d'un autre restaurant", async () => {
    expect((await upload(stranger, PNG)).status).toBe(403);
  });

  it("retire la photo : base et stockage", async () => {
    const key = await storedKey();
    const response = await ctx.app.request(photoUrl(), asUser(manager, "DELETE"));
    expect(response.status).toBe(200);
    expect(((await response.json()) as ProductBody).imageUrl).toBeNull();
    expect(await storedKey()).toBeNull();
    expect(ctx.photos.objects.has(key ?? "")).toBe(false);
  });
});
