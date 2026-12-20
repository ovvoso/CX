import { describe, expect, it } from "vitest";
import { loadConfig, s3Settings } from "./config.ts";

const base = {
  DATABASE_URL: "postgres://localhost/cx",
  AUTH_SECRET: "x".repeat(32),
  PUBLIC_URL: "http://localhost:3001",
};
const s3 = {
  S3_ENDPOINT: "https://s3.exemple.test",
  S3_BUCKET: "cx-photos",
  S3_ACCESS_KEY_ID: "cle",
  S3_SECRET_ACCESS_KEY: "secret",
  S3_PUBLIC_URL: "https://photos.exemple.test",
};

describe("s3Settings", () => {
  it("sans aucune variable S3, le stockage des photos est désactivé", () => {
    expect(s3Settings(loadConfig(base))).toBeNull();
  });

  it("une variable vide chez l'hébergeur compte comme absente", () => {
    const config = loadConfig({ ...base, SENTRY_DSN: "", S3_ENDPOINT: "", S3_BUCKET: "" });
    expect(config.SENTRY_DSN).toBeUndefined();
    expect(s3Settings(config)).toBeNull();
  });

  it("lit une configuration complète, région « auto » par défaut", () => {
    expect(s3Settings(loadConfig({ ...base, ...s3 }))).toMatchObject({
      bucket: "cx-photos",
      region: "auto",
      publicUrl: "https://photos.exemple.test",
    });
  });

  it("refuse une configuration incomplète en nommant ce qui manque", () => {
    const { S3_SECRET_ACCESS_KEY: _, ...partial } = s3;
    expect(() => s3Settings(loadConfig({ ...base, ...partial }))).toThrow(/S3_SECRET_ACCESS_KEY/);
  });
});
