import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { keccak256, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  MemoryJournal,
  checkOwnFundsPurchase,
  nonceFor,
  paymentIdFor,
  planPayment,
  requestHash,
  requestTarget,
  responseHash,
  signDeliveryReceipt,
  signSpendAuthorization,
  signVoucher,
  verifyDeliveryReceipt,
  voucherSigner,
  type Attempt,
} from "../src/index.ts";

const agent = privateKeyToAccount("0x0000000000000000000000000000000000000000000000000000000000000a6e");
const owner = privateKeyToAccount("0x00000000000000000000000000000000000000000000000000000000000a11ce");
const issuer = privateKeyToAccount("0x0000000000000000000000000000000000000000000000000000000000000155");
const merchant = privateKeyToAccount("0x000000000000000000000000000000000000000000000000000000000000000d");
const treasury: Address = "0x8Aa77FB0C2C4E3EED67247b1d0c680d15C010DfB";
const envA: Address = "0xcfB4BEE6194430888E4A44AD54727e7b90A7D442";
const envB: Address = "0xac54fa24DC7f1d54c6F18997668CaD5f218d62C2";
const token: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";

/** A chain where the given (payer, nonce) pairs are already used. */
const fakeChain = (used: [Address, Hex][], blockTime = 10_000n) =>
  ({
    readContract: async ({ args }: { args: [Address, Hex] }) => used.some(([p, n]) => p === args[0] && n === args[1]),
    getBlock: async () => ({ timestamp: blockTime }),
  }) as never;

const attempt = (rh: Hex, index: number, validBefore: number): Attempt => ({
  requestHash: rh,
  envelope: envA,
  index,
  nonce: nonceFor(treasury, agent.address, index),
  paymentId: paymentIdFor(envA, nonceFor(treasury, agent.address, index)),
  validBefore: String(validBefore),
  payload: { marker: index },
});

describe("request binding", () => {
  it("hashes the path and query, not the host", () => {
    assert.equal(requestTarget("https://a.example/api/m/aevum?address=0x1"), "/api/m/aevum?address=0x1");
    assert.equal(
      requestHash({ method: "get", url: "https://a.example/api/m/x?q=1" }),
      requestHash({ method: "GET", url: "http://internal:3000/api/m/x?q=1" }),
    );
    assert.notEqual(requestHash({ method: "GET", url: "/api/m/x?q=1" }), requestHash({ method: "GET", url: "/api/m/x?q=2" }));
    assert.notEqual(requestHash({ method: "POST", url: "/x", body: "a" }), requestHash({ method: "POST", url: "/x", body: "b" }));
  });
});

describe("payment identifiers", () => {
  it("differ across envelopes for the same nonce (regression: cross-merchant replay)", () => {
    const n = nonceFor(treasury, agent.address, 0);
    assert.notEqual(paymentIdFor(envA, n), paymentIdFor(envB, n));
    assert.match(paymentIdFor(envA, n), /^fc_[0-9a-f]{64}$/);
  });
});

describe("planPayment (retry reconciliation)", () => {
  const rh = requestHash({ method: "GET", url: "/api/m/aevum?address=0x1" });
  const base = { token, treasury, envelope: envA, beneficiary: agent.address, usesPerAgent: 3, requestHash: rh };

  it("collects an earlier attempt for this request that settled", async () => {
    const j = new MemoryJournal();
    j.record(attempt(rh, 0, 2_000));
    const plan = await planPayment({ ...base, client: fakeChain([[envA, nonceFor(treasury, agent.address, 0)]]), journal: j, nowSeconds: 5_000 });
    assert.equal(plan.kind, "collect");
  });

  it("resends an earlier attempt that may still settle, instead of signing a new one", async () => {
    const j = new MemoryJournal();
    j.record(attempt(rh, 0, 2_000));
    const plan = await planPayment({ ...base, client: fakeChain([]), journal: j, nowSeconds: 1_000 });
    assert.equal(plan.kind, "resend");
  });

  it("signs fresh only once the earlier attempt expired unused, at an index it never used", async () => {
    const j = new MemoryJournal();
    j.record(attempt(rh, 0, 2_000));
    const plan = await planPayment({ ...base, client: fakeChain([]), journal: j, nowSeconds: 3_000 });
    assert.deepEqual(plan, { kind: "fresh", index: 1 });
  });

  it("resends, never signs fresh, while Aevum's clock lags behind the expiry (regression: round 5 F4)", async () => {
    const j = new MemoryJournal();
    j.record(attempt(rh, 0, 2_000));
    const plan = await planPayment({ ...base, client: fakeChain([], 1_900n), journal: j, nowSeconds: 3_000 });
    assert.equal(plan.kind, "resend");
  });

  it("skips indices other requests already spent, and reports exhaustion", async () => {
    const used: [Address, Hex][] = [0, 1, 2].map((i) => [envA, nonceFor(treasury, agent.address, i)]);
    const plan = await planPayment({ ...base, client: fakeChain(used), journal: new MemoryJournal(), nowSeconds: 1 });
    assert.equal(plan.kind, "exhausted");
    const partial = await planPayment({ ...base, client: fakeChain(used.slice(0, 2)), journal: new MemoryJournal(), nowSeconds: 1 });
    assert.deepEqual(partial, { kind: "fresh", index: 2 });
  });
});

describe("vouchers", () => {
  it("recover to the issuer and bind treasury, beneficiary, expiry and epoch", async () => {
    const v = await signVoucher(issuer, { treasury, beneficiary: agent.address, expiry: 2_000_000_000, issuerEpoch: 2 });
    assert.equal(await voucherSigner(v), issuer.address);
    assert.notEqual(await voucherSigner({ ...v, beneficiary: owner.address }), issuer.address);
    assert.notEqual(await voucherSigner({ ...v, issuerEpoch: 1 }), issuer.address);
  });
});

describe("delivery receipts", () => {
  const fields = {
    asset: token,
    amount: "10000",
    payer: envA,
    beneficiary: agent.address,
    requestHash: keccak256(toHex("request")),
    responseHash: responseHash('{"ok":true}'),
    transaction: keccak256(toHex("tx")),
    paymentId: "fc_" + "ab".repeat(32),
    deliveredAt: 1_796_900_000,
  };
  it("verify for the signing merchant", async () => {
    assert.equal(await verifyDeliveryReceipt(await signDeliveryReceipt(merchant, fields)), true);
  });
  it("fail on any tampered field or a different claimed merchant", async () => {
    const r = await signDeliveryReceipt(merchant, fields);
    assert.equal(await verifyDeliveryReceipt({ ...r, amount: "20000" }), false);
    assert.equal(await verifyDeliveryReceipt({ ...r, requestHash: keccak256(toHex("other")) }), false);
    assert.equal(await verifyDeliveryReceipt({ ...r, responseHash: responseHash("{}") }), false);
    assert.equal(await verifyDeliveryReceipt({ ...r, merchant: owner.address }), false);
  });
});

describe("own-funds authorization (no silent spending)", () => {
  const check = async (o: Partial<Parameters<typeof checkOwnFundsPurchase>[0]> & { auth?: Awaited<ReturnType<typeof signSpendAuthorization>> | null }) => {
    const authorization =
      o.auth === null
        ? undefined
        : (o.auth ?? (await signSpendAuthorization(owner, { agent: agent.address, merchants: [merchant.address], maxPerPurchase: 10_000n, total: 30_000n, expiry: 2_000 })));
    return checkOwnFundsPurchase({ authorization, agent: agent.address, merchant: merchant.address, amount: 10_000n, alreadySpent: 0n, nowSeconds: 1_000, ...o });
  };
  it("allows a purchase inside the authorization", async () => assert.equal(await check({}), null));
  it("refuses without an authorization", async () => assert.equal(await check({ auth: null }), "no_authorization"));
  it("refuses another agent's authorization", async () => assert.equal(await check({ agent: owner.address }), "wrong_agent"));
  it("refuses after expiry", async () => assert.equal(await check({ nowSeconds: 2_000 }), "expired"));
  it("refuses a merchant it does not name", async () => assert.equal(await check({ merchant: issuer.address }), "merchant_not_authorized"));
  it("refuses above the per-purchase cap", async () => assert.equal(await check({ amount: 10_001n }), "over_per_purchase"));
  it("refuses beyond the total", async () => assert.equal(await check({ alreadySpent: 25_000n }), "over_total"));
  it("refuses a forged authorization", async () => {
    const real = await signSpendAuthorization(owner, { agent: agent.address, merchants: [merchant.address], maxPerPurchase: 10_000n, total: 30_000n, expiry: 2_000 });
    assert.equal(await check({ auth: { ...real, total: "999999999" } }), "bad_signature");
  });
});
