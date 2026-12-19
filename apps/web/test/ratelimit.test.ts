import { expect, it } from "vitest";
import { call } from "./helpers.ts";

it("locks login after 5 wrong PINs in 15 minutes", async () => {
  expect((await call({}, "POST", "/api/setup", { familyName: "Limits", pin: "1111", timeZone: "UTC" })).status).toBe(200);
  const ip = { "cf-connecting-ip": "203.0.113.7" };
  for (let i = 0; i < 5; i++) {
    const r = await call({}, "POST", "/api/login", { pin: "0000" }, ip);
    expect(r.status).toBe(401);
  }
  const locked = await call({}, "POST", "/api/login", { pin: "1111" }, ip); // even the right PIN
  expect(locked.status).toBe(429);
  expect(locked.json.error).toBe("rate_limited");
  // A different client is unaffected.
  expect((await call({}, "POST", "/api/login", { pin: "1111" }, { "cf-connecting-ip": "198.51.100.2" })).status).toBe(200);
});
