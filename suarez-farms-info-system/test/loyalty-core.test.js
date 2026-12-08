const test = require("node:test");
const assert = require("node:assert/strict");
const loyaltyCore = require("../loyalty-core");

function setup() {
  const store = { loyalty: undefined };
  const member = loyaltyCore.createMember(store, {
    userId: "customer-1",
    fullName: "Test Member",
    mobileNumber: "09171234567",
  });
  return { store, member };
}

test("automatically enrolls existing customer accounts with a valid mobile number", () => {
  const store = {
    users: [{
      id: "legacy-customer",
      name: "Existing Customer",
      mobileNumber: "09171234567",
      email: "customer@example.com",
    }],
  };
  const member = loyaltyCore.ensureMemberForUser(store, "legacy-customer");

  assert.equal(member.fullName, "Existing Customer");
  assert.equal(member.mobileNumber, "639171234567");
  assert.equal(loyaltyCore.ensureMemberForUser(store, "legacy-customer").id, member.id);
  assert.equal(store.loyalty.members.length, 1);
});

test("automatically enrolls and credits a valid account when its first order completes", () => {
  const store = {
    users: [{
      id: "legacy-customer",
      name: "Existing Customer",
      mobileNumber: "+639171234567",
      email: "",
    }],
  };

  const transaction = loyaltyCore.earnOrder(store, {
    userId: "legacy-customer",
    orderId: "legacy-completed-order",
    eligibleSpendCents: 20000,
  });

  assert.equal(transaction.starsDelta, 1);
  assert.equal(store.loyalty.members.length, 1);
  assert.equal(loyaltyCore.balance(store.loyalty, transaction.memberId), 1);
});

test("does not auto-enroll an existing account without a valid mobile number", () => {
  const store = {
    users: [{ id: "legacy-customer", name: "Existing Customer", mobileNumber: "" }],
  };

  assert.equal(loyaltyCore.ensureMemberForUser(store, "legacy-customer"), null);
});

test("earns one star for ₱200 and awards the exact remainders across orders", () => {
  const { store, member } = setup();
  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "one", eligibleSpendCents: 20000 });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 1);
  assert.equal(member.eligibleSpendRemainderCents, 0);

  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "two", eligibleSpendCents: 35000 });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 2);
  assert.equal(member.eligibleSpendRemainderCents, 15000);
  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "three", eligibleSpendCents: 5000 });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 3);
  assert.equal(member.eligibleSpendRemainderCents, 0);
});

test("₱1,000 earns five stars and duplicate order events are idempotent", () => {
  const { store, member } = setup();
  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "order-1", eligibleSpendCents: 100000 });
  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "order-1", eligibleSpendCents: 100000 });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 5);
  assert.equal(store.loyalty.transactions.length, 1);
});

test("₱350 plus a later eligible ₱50 earns two total Stars", () => {
  const { store, member } = setup();
  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "350-order", eligibleSpendCents: 35000 });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 1);
  assert.equal(member.eligibleSpendRemainderCents, 15000);
  loyaltyCore.earnOrder(store, { userId: "customer-1", orderId: "50-order", eligibleSpendCents: 5000 });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 2);
  assert.equal(member.eligibleSpendRemainderCents, 0);
});

test("discount portions do not count as eligible spend", () => {
  const { store, member } = setup();
  loyaltyCore.earnOrder(store, {
    userId: "customer-1",
    orderId: "discounted-order",
    eligibleSpendCents: 18000,
  });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 0);
  assert.equal(member.eligibleSpendRemainderCents, 18000);
});

test("reward redemption consumes stars once and rejects insufficient balance", () => {
  const { store, member } = setup();
  assert.throws(() => loyaltyCore.redeemReward(store, {
    userId: "customer-1",
    rewardId: "discount-20",
    transactionKey: "1234567890abcdef",
  }), /Not enough Carabao Stars/);

  loyaltyCore.adjustStars(store, { memberId: member.id, starsDelta: 20, reason: "Test credit", actorId: "admin", transactionKey: "4234567890abcdef" });
  const redemption = loyaltyCore.redeemReward(store, {
    userId: "customer-1",
    rewardId: "discount-20",
    transactionKey: "2234567890abcdef",
  });
  assert.equal(redemption.discountAmount, 20);
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 0);
  assert.throws(() => loyaltyCore.redeemReward(store, {
    userId: "customer-1",
    rewardId: "discount-20",
    transactionKey: "3234567890abcdef",
  }), /Not enough Carabao Stars/);
});

test("350 stars redeem the personalized mug exactly once", () => {
  const { store, member } = setup();
  loyaltyCore.adjustStars(store, { memberId: member.id, starsDelta: 350, reason: "Test credit", actorId: "admin", transactionKey: "5234567890abcdef" });
  const redemption = loyaltyCore.redeemReward(store, {
    userId: "customer-1",
    rewardId: "personalized-mug",
    transactionKey: "4234567890abcdef",
  });
  assert.equal(redemption.claimed, true);
  assert.equal(redemption.fulfillmentStatus, "pending");
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 0);
});

test("batches expire independently and manual adjustments require an audit reason", () => {
  const { store, member } = setup();
  const earnedAt = new Date("2025-01-10T12:00:00.000Z");
  loyaltyCore.earnOrder(store, {
    userId: "customer-1",
    orderId: "old-order",
    eligibleSpendCents: 20000,
    earnedAt,
  });
  loyaltyCore.earnOrder(store, {
    userId: "customer-1",
    orderId: "new-order",
    eligibleSpendCents: 20000,
    earnedAt: new Date("2026-07-10T12:00:00.000Z"),
  });
  loyaltyCore.expireBatches(store.loyalty, new Date("2026-01-11T00:00:00.000Z"));
  assert.equal(loyaltyCore.balance(store.loyalty, member.id, new Date("2026-07-11T00:00:00.000Z")), 1);
  assert.equal(store.loyalty.transactions.filter((entry) => entry.type === "expiration").length, 1);
  assert.throws(() => loyaltyCore.adjustStars(store, {
    memberId: member.id,
    starsDelta: 1,
    reason: "",
    actorId: "admin",
    transactionKey: "6234567890abcdef",
  }), /reason/);
  const adjustment = loyaltyCore.adjustStars(store, {
    memberId: member.membershipId,
    starsDelta: 1,
    reason: "Cashier correction",
    actorId: "admin",
    transactionKey: "7234567890abcdef",
  });
  assert.equal(adjustment.type, "manual_adjustment");
  assert.equal(adjustment.reason, "Cashier correction");
});

test("order reversal removes stars and records the reason", () => {
  const { store, member } = setup();
  const order = { id: "cancelled-order", customerId: "customer-1" };
  loyaltyCore.earnOrder(store, {
    userId: "customer-1",
    orderId: order.id,
    eligibleSpendCents: 35000,
  });
  const reversal = loyaltyCore.reverseOrder(store, {
    order,
    amountCents: 35000,
    reason: "Order cancelled",
    actorId: "admin",
  });
  assert.equal(reversal.type, "reversal");
  assert.equal(member.eligibleSpendRemainderCents, 0);
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 0);
  assert.equal(store.loyalty.transactions.some((entry) =>
    entry.orderId === order.id && entry.starsDelta === -1 &&
    entry.reason.includes("recalculated after refund"),
  ), true);
});

test("refunding an earlier purchase recalculates dependent carryover Stars", () => {
  const { store, member } = setup();
  const order = { id: "350-order", customerId: "customer-1" };
  loyaltyCore.earnOrder(store, {
    userId: "customer-1",
    orderId: order.id,
    eligibleSpendCents: 35000,
  });
  loyaltyCore.earnOrder(store, {
    userId: "customer-1",
    orderId: "50-order",
    eligibleSpendCents: 5000,
  });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 2);
  loyaltyCore.reverseOrder(store, {
    order,
    amountCents: 35000,
    reason: "Cancelled eligible purchase",
    actorId: "admin",
  });
  assert.equal(loyaltyCore.balance(store.loyalty, member.id), 0);
  assert.equal(member.eligibleSpendRemainderCents, 5000);
  assert.equal(store.loyalty.transactions.filter((entry) =>
    entry.type === "reversal" && entry.starsDelta < 0,
  ).length, 2);
});
