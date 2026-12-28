import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const app = createApp(loadConfig({ NODE_ENV: "test", CORS_ORIGINS: "http://localhost:5173" }));
let server: ReturnType<typeof app.listen>;
let baseUrl: string;

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("Fast to Care API", () => {
  it("returns health status without exposing server details", async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    const health = (await response.json()) as { status: string };
    assert.equal(health.status, "ok");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-powered-by"), null);
  });

  it("returns the public service catalog", async () => {
    const response = await fetch(`${baseUrl}/api/services`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { services: Array<{ id: string }> };
    assert.deepEqual(
      body.services.map((service) => service.id),
      ["pharmacy", "diagnostics", "clinic"],
    );
  });

  it("rejects unconfigured browser origins", async () => {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://not-allowed.example" },
    });
    assert.equal(response.status, 500);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.deepEqual(await response.json(), { error: "Internal server error" });
  });

  it("requires explicit CORS origins in production", () => {
    assert.throws(
      () => loadConfig({ NODE_ENV: "production" }),
      /CORS_ORIGINS must be configured in production/,
    );
  });
});
