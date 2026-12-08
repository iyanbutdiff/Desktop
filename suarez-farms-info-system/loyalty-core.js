const { randomBytes } = require("node:crypto");

const DEFAULT_REWARDS = [
  { id: "discount-20", type: "discount", stars: 20, amount: 20, name: "₱20 Discount", description: "Save ₱20 on an eligible purchase.", imageUrl: "", available: true },
  { id: "discount-50", type: "discount", stars: 50, amount: 50, name: "₱50 Discount", description: "Save ₱50 on an eligible purchase.", imageUrl: "", available: true },
  { id: "discount-100", type: "discount", stars: 100, amount: 100, name: "₱100 Discount", description: "Save ₱100 on an eligible purchase.", imageUrl: "", available: true },
  { id: "personalized-mug", type: "mug", stars: 350, amount: 0, name: "Personalized Suarez Farms Mug", description: "One personalized Suarez Farms mug.", imageUrl: "", available: true },
];

const DEFAULT_SETTINGS = {
  starUnitAmount: 200,
  expirationMonths: 12,
  mugRequiredStars: 350,
  mugProductionCost: 350,
  rewards: DEFAULT_REWARDS,
  version: 1,
};

function ensureLoyalty(store) {
  if (!store.loyalty || typeof store.loyalty !== "object") {
    store.loyalty = { settings: structuredClone(DEFAULT_SETTINGS), members: [], batches: [], transactions: [], redemptions: [] };
  }
  const loyalty = store.loyalty;
  loyalty.settings = { ...structuredClone(DEFAULT_SETTINGS), ...(loyalty.settings || {}) };
  loyalty.settings.rewards = Array.isArray(loyalty.settings.rewards)
    ? loyalty.settings.rewards
    : structuredClone(DEFAULT_REWARDS);
  for (const key of ["members", "batches", "transactions", "redemptions"]) {
    if (!Array.isArray(loyalty[key])) loyalty[key] = [];
  }
  return loyalty;
}

function newId(bytes = 12) {
  return randomBytes(bytes).toString("hex");
}

function newReference() {
  return `CS-${Date.now().toString(36).toUpperCase()}-${newId(5).toUpperCase()}`;
}

function addMonths(value, months) {
  const date = new Date(value);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date;
}

function availableBatches(loyalty, memberId, now = new Date()) {
  const timestamp = new Date(now).getTime();
  return loyalty.batches.filter((batch) =>
    batch.memberId === memberId &&
    batch.remainingStars > 0 &&
    new Date(batch.expiresAt).getTime() > timestamp,
  );
}

function balance(loyalty, memberId, now = new Date()) {
  return availableBatches(loyalty, memberId, now)
    .reduce((sum, batch) => sum + batch.remainingStars, 0);
}

function expireBatches(loyalty, now = new Date()) {
  const timestamp = new Date(now).getTime();
  const expired = [];
  for (const batch of loyalty.batches) {
    if (batch.remainingStars <= 0 || new Date(batch.expiresAt).getTime() > timestamp) continue;
    const stars = batch.remainingStars;
    batch.remainingStars = 0;
    batch.expiredAt = new Date(now).toISOString();
    const transaction = {
      id: newId(),
      memberId: batch.memberId,
      referenceCode: newReference(),
      type: "expiration",
      starsDelta: -stars,
      batchId: batch.id,
      orderId: batch.orderId || null,
      reason: "Earned batch expired.",
      createdAt: new Date(now).toISOString(),
    };
    loyalty.transactions.push(transaction);
    expired.push(transaction);
  }
  return expired;
}

function memberForUser(loyalty, userId) {
  return loyalty.members.find((member) => member.userId === userId) || null;
}

function ensureMemberForUser(store, userId) {
  const loyalty = ensureLoyalty(store);
  const existing = memberForUser(loyalty, userId);
  if (existing) return existing;

  const user = store.users?.find((entry) => entry.id === userId);
  if (!user || typeof user.name !== "string" || !user.name.trim() ||
    typeof user.mobileNumber !== "string") {
    return null;
  }
  const digits = user.mobileNumber.replace(/\D/g, "");
  const mobileNumber = digits.startsWith("09") ? `63${digits.slice(1)}` : digits;
  if (!/^639\d{9}$/.test(mobileNumber)) return null;

  return createMember(store, {
    userId,
    fullName: user.name,
    mobileNumber,
    email: user.email || "",
  });
}

function createMember(store, { userId, fullName, mobileNumber, email = "" }) {
  const loyalty = ensureLoyalty(store);
  const normalizedMobile = mobileNumber.replace(/\D/g, "");
  const normalizedEmail = email.trim().toLowerCase();
  if (loyalty.members.some((member) => member.mobileNumber === normalizedMobile)) {
    const error = new Error("A Carabao Stars membership already uses this mobile number.");
    error.statusCode = 409;
    throw error;
  }
  const member = {
    id: newId(),
    membershipId: `SFCS-${Date.now().toString(36).toUpperCase()}-${newId(3).toUpperCase()}`,
    userId,
    fullName: fullName.trim(),
    mobileNumber: normalizedMobile,
    email: normalizedEmail,
    createdAt: new Date().toISOString(),
    eligibleSpendRemainderCents: 0,
  };
  loyalty.members.push(member);
  return member;
}

function createBatch(loyalty, member, {
  stars,
  orderId = null,
  orderType = null,
  spendCents = 0,
  remainderBeforeCents = 0,
  remainderAfterCents = 0,
  earnedAt = new Date(),
  referenceCode = newReference(),
}) {
  const earnedAtIso = new Date(earnedAt).toISOString();
  const batch = {
    id: newId(),
    memberId: member.id,
    earnedAt: earnedAtIso,
    expiresAt: addMonths(earnedAtIso, loyalty.settings.expirationMonths).toISOString(),
    initialStars: stars,
    remainingStars: stars,
    orderId,
    orderType,
    eligibleSpendCents: spendCents,
    remainderBeforeCents,
    remainderAfterCents,
    referenceCode,
    expirationMonths: loyalty.settings.expirationMonths,
    starUnitAmount: loyalty.settings.starUnitAmount,
    programSettingsVersion: loyalty.settings.version,
  };
  loyalty.batches.push(batch);
  return batch;
}

function earnOrder(store, { userId, orderId, orderType, eligibleSpendCents, earnedAt = new Date() }) {
  const loyalty = ensureLoyalty(store);
  expireBatches(loyalty, earnedAt);
  const member = ensureMemberForUser(store, userId);
  if (!member) return null;
  const existing = loyalty.transactions.find((transaction) =>
    transaction.idempotencyKey === `order-earn:${orderId}`,
  );
  if (existing) {
    if (existing.memberId !== member.id ||
      existing.eligibleSpendCents !== eligibleSpendCents ||
      existing.orderType !== orderType) {
      const error = new Error("This order reference has already been processed with different details.");
      error.statusCode = 409;
      throw error;
    }
    return existing;
  }
  if (!Number.isSafeInteger(eligibleSpendCents) || eligibleSpendCents < 0) {
    throw new Error("Eligible spend must be a non-negative whole number of cents.");
  }
  const before = member.eligibleSpendRemainderCents || 0;
  const total = before + eligibleSpendCents;
  const unitCents = Math.round(loyalty.settings.starUnitAmount * 100);
  const stars = Math.floor(total / unitCents);
  const after = total % unitCents;
  member.eligibleSpendRemainderCents = after;
  const batch = stars > 0
    ? createBatch(loyalty, member, {
      stars,
      orderId,
      orderType,
      spendCents: eligibleSpendCents,
      remainderBeforeCents: before,
      remainderAfterCents: after,
      earnedAt,
    })
    : null;
  const transaction = {
    id: newId(),
    memberId: member.id,
    referenceCode: batch?.referenceCode || newReference(),
    idempotencyKey: `order-earn:${orderId}`,
    type: "earn",
    starsDelta: stars,
    orderId,
    orderType,
    eligibleSpendCents,
    remainderBeforeCents: before,
    remainderAfterCents: after,
    batchId: batch?.id || null,
    earningUnitCents: unitCents,
    currentStarsCredited: stars,
    refundedSpendCents: 0,
    programSettingsVersion: loyalty.settings.version,
    reason: "Completed order with confirmed payment.",
    createdAt: new Date(earnedAt).toISOString(),
  };
  loyalty.transactions.push(transaction);
  return transaction;
}

function consumeStars(loyalty, memberId, stars, now = new Date()) {
  let remaining = stars;
  const batches = availableBatches(loyalty, memberId, now)
    .sort((left, right) => left.expiresAt.localeCompare(right.expiresAt) ||
      left.earnedAt.localeCompare(right.earnedAt));
  for (const batch of batches) {
    if (!remaining) break;
    const deduction = Math.min(batch.remainingStars, remaining);
    batch.remainingStars -= deduction;
    remaining -= deduction;
  }
  return remaining === 0;
}

function redeemReward(store, {
  userId,
  rewardId,
  transactionKey,
  orderId = null,
  now = new Date(),
}) {
  const loyalty = ensureLoyalty(store);
  expireBatches(loyalty, now);
  const existing = loyalty.redemptions.find((entry) => entry.transactionKey === transactionKey);
  if (existing) {
    if (existing.memberId !== memberForUser(loyalty, userId)?.id ||
      existing.rewardId !== rewardId || existing.orderId !== orderId) {
      const error = new Error("This redemption request key has already been used.");
      error.statusCode = 409;
      throw error;
    }
    return existing;
  }
  const member = memberForUser(loyalty, userId);
  if (!member) {
    const error = new Error("Create a Carabao Stars membership before redeeming rewards.");
    error.statusCode = 404;
    throw error;
  }
  if (typeof transactionKey !== "string" || !/^[a-f0-9-]{16,64}$/i.test(transactionKey)) {
    const error = new Error("A valid redemption request key is required.");
    error.statusCode = 400;
    throw error;
  }
  const reward = loyalty.settings.rewards.find((entry) => entry.id === rewardId && entry.available);
  if (!reward) {
    const error = new Error("That reward is unavailable.");
    error.statusCode = 404;
    throw error;
  }
  if (orderId && loyalty.redemptions.some((entry) =>
    entry.orderId === orderId && entry.memberId === member.id && entry.status !== "cancelled",
  )) {
    const error = new Error("Only one loyalty reward may be used for a transaction.");
    error.statusCode = 409;
    throw error;
  }
  const availableStars = balance(loyalty, member.id, now);
  if (availableStars < reward.stars) {
    const error = new Error(`Not enough Carabao Stars. ${reward.stars} are required; your available balance is ${availableStars}.`);
    error.statusCode = 409;
    throw error;
  }
  if (!consumeStars(loyalty, member.id, reward.stars, now)) {
    throw new Error("The available star balance changed. Please retry the redemption.");
  }
  const redemption = {
    id: newId(),
    memberId: member.id,
    rewardId: reward.id,
    rewardType: reward.type,
    rewardName: reward.name,
    starsDeducted: reward.stars,
    discountAmount: reward.type === "discount" ? reward.amount : 0,
    transactionKey,
    orderId,
    status: reward.type === "mug" ? "claimed" : "issued",
    claimed: reward.type === "mug",
    claimedAt: reward.type === "mug" ? new Date(now).toISOString() : null,
    fulfillmentStatus: reward.type === "mug" ? "pending" : "not_applicable",
    referenceCode: newReference(),
    createdAt: new Date(now).toISOString(),
  };
  loyalty.redemptions.push(redemption);
  loyalty.transactions.push({
    id: newId(),
    memberId: member.id,
    referenceCode: redemption.referenceCode,
    idempotencyKey: `redemption:${transactionKey}`,
    type: "redeem",
    starsDelta: -reward.stars,
    redemptionId: redemption.id,
    orderId,
    reason: `Redeemed ${reward.name}.`,
    createdAt: new Date(now).toISOString(),
  });
  return redemption;
}

function adjustStars(store, {
  memberId,
  starsDelta,
  reason,
  actorId,
  transactionKey,
  now = new Date(),
}) {
  const loyalty = ensureLoyalty(store);
  expireBatches(loyalty, now);
  if (typeof transactionKey !== "string" || !/^[a-f0-9-]{16,64}$/i.test(transactionKey)) {
    const error = new Error("A valid adjustment request key is required.");
    error.statusCode = 400;
    throw error;
  }
  const prior = loyalty.transactions.find((entry) =>
    entry.idempotencyKey === `adjustment:${transactionKey}`,
  );
  if (prior) {
    const member = loyalty.members.find((entry) => entry.id === memberId || entry.membershipId === memberId);
    if (prior.memberId !== member?.id || prior.starsDelta !== starsDelta ||
      prior.reason !== reason?.trim()) {
      const error = new Error("This adjustment request key has already been used with different details.");
      error.statusCode = 409;
      throw error;
    }
    return prior;
  }
  const member = loyalty.members.find((entry) => entry.id === memberId || entry.membershipId === memberId);
  if (!member) {
    const error = new Error("Loyalty member not found.");
    error.statusCode = 404;
    throw error;
  }
  if (!Number.isInteger(starsDelta) || starsDelta === 0 || Math.abs(starsDelta) > 10000 ||
    typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
    const error = new Error("Enter a non-zero whole-star adjustment and a reason (up to 500 characters).");
    error.statusCode = 400;
    throw error;
  }
  if (starsDelta < 0 && balance(loyalty, member.id, now) < Math.abs(starsDelta)) {
    const error = new Error("The member does not have enough available stars for this deduction.");
    error.statusCode = 409;
    throw error;
  }
  const referenceCode = newReference();
  if (starsDelta > 0) {
    createBatch(loyalty, member, { stars: starsDelta, earnedAt: now, referenceCode });
  } else if (!consumeStars(loyalty, member.id, -starsDelta, now)) {
    throw new Error("The available star balance changed. Please retry the adjustment.");
  }
  const transaction = {
    id: newId(),
    memberId: member.id,
    referenceCode,
    type: "manual_adjustment",
    starsDelta,
    reason: reason.trim(),
    actorId,
    idempotencyKey: `adjustment:${transactionKey}`,
    createdAt: new Date(now).toISOString(),
  };
  loyalty.transactions.push(transaction);
  return transaction;
}

function reverseOrder(store, {
  order,
  amountCents,
  reason,
  actorId,
  transactionKey,
  reverseReward = false,
  now = new Date(),
}) {
  const loyalty = ensureLoyalty(store);
  const member = memberForUser(loyalty, order.customerId);
  if (!member) return null;
  const eventKey = transactionKey || `automatic-${order.id}-${newId()}`;
  const idempotencyKey = `refund:${eventKey}`;
  const existing = loyalty.transactions.find((entry) => entry.idempotencyKey === idempotencyKey);
  if (existing) {
    if (existing.orderId !== order.id || existing.amountCents !== amountCents ||
      existing.reason !== reason?.trim()) {
      const error = new Error("This refund request key has already been used with different details.");
      error.statusCode = 409;
      throw error;
    }
    return existing;
  }
  if (!Number.isSafeInteger(amountCents) || amountCents < 0 ||
    !validReason(reason)) {
    const error = new Error("Enter a non-negative refunded item amount in cents and a required reason.");
    error.statusCode = 400;
    throw error;
  }
  const earn = loyalty.transactions.find((transaction) =>
    transaction.idempotencyKey === `order-earn:${order.id}`,
  );
  if (!earn && !(reverseReward && order.loyaltyRewardRedemptionId)) return null;
  const priorRefund = order.loyaltyRefundedCents || 0;
  if (earn && amountCents > 0) {
    const refundLimit = earn.eligibleSpendCents || 0;
    if (priorRefund + amountCents > refundLimit) {
      const error = new Error("Refund exceeds the remaining eligible item amount for this order.");
      error.statusCode = 409;
      throw error;
    }
    order.loyaltyRefundedCents = priorRefund + amountCents;
    earn.refundedSpendCents = (earn.refundedSpendCents || 0) + amountCents;
    recalculateMemberEarnings(loyalty, member, actorId, reason.trim(), now);
  }
  if (reverseReward && order.loyaltyRewardRedemptionId) {
    const redemption = loyalty.redemptions.find((entry) =>
      entry.id === order.loyaltyRewardRedemptionId && entry.status === "applied",
    );
    if (redemption) {
      redemption.status = "reversed";
      redemption.reversedAt = new Date(now).toISOString();
      const reward = loyalty.settings.rewards.find((entry) => entry.id === redemption.rewardId);
      if (reward) {
        const batch = createBatch(loyalty, member, {
          stars: redemption.starsDeducted,
          earnedAt: now,
          referenceCode: newReference(),
        });
        loyalty.transactions.push({
          id: newId(),
          memberId: member.id,
          referenceCode: batch.referenceCode,
          type: "reversal",
          starsDelta: redemption.starsDeducted,
          orderId: order.id,
          reason: `Restored ${redemption.rewardName} Stars after order cancellation.`,
          actorId,
          idempotencyKey: `${idempotencyKey}:reward`,
          createdAt: new Date(now).toISOString(),
        });
      }
    }
  }
  const transaction = {
    id: newId(),
    memberId: member.id,
    referenceCode: newReference(),
    idempotencyKey,
    type: "reversal",
    starsDelta: 0,
    orderId: order.id,
    amountCents,
    reason: reason.trim(),
    actorId,
    createdAt: new Date(now).toISOString(),
  };
  loyalty.transactions.push(transaction);
  return transaction;
}

function validReason(reason) {
  return typeof reason === "string" && reason.trim().length > 0 && reason.trim().length <= 500;
}

function recalculateMemberEarnings(loyalty, member, actorId, reason, now) {
  const earnings = loyalty.transactions
    .filter((entry) => entry.memberId === member.id && entry.type === "earn")
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) ||
      String(left.orderId).localeCompare(String(right.orderId)));
  let remainder = 0;
  for (const earning of earnings) {
    const unitCents = earning.earningUnitCents ||
      Math.round(loyalty.settings.starUnitAmount * 100);
    const validSpend = Math.max(0,
      (earning.eligibleSpendCents || 0) - (earning.refundedSpendCents || 0));
    const total = remainder + validSpend;
    const expectedStars = Math.floor(total / unitCents);
    const expectedRemainder = total % unitCents;
    const currentStars = Number.isInteger(earning.currentStarsCredited)
      ? earning.currentStarsCredited
      : Math.max(0, earning.starsDelta);
    const change = expectedStars - currentStars;
    let batch = earning.batchId
      ? loyalty.batches.find((entry) => entry.id === earning.batchId)
      : null;
    if (change > 0) {
      if (!batch) {
        batch = createBatch(loyalty, member, {
          stars: change,
          orderId: earning.orderId,
          orderType: earning.orderType,
          spendCents: validSpend,
          remainderBeforeCents: remainder,
          remainderAfterCents: expectedRemainder,
          earnedAt: earning.createdAt,
        });
        earning.batchId = batch.id;
      } else {
        batch.initialStars += change;
        if (new Date(batch.expiresAt).getTime() > new Date(now).getTime()) {
          batch.remainingStars += change;
        } else {
          loyalty.transactions.push({
            id: newId(),
            memberId: member.id,
            referenceCode: newReference(),
            type: "expiration",
            starsDelta: -change,
            batchId: batch.id,
            orderId: earning.orderId,
            reason: "Recalculated Stars belong to an expired earning batch.",
            createdAt: new Date(now).toISOString(),
          });
        }
      }
    } else if (change < 0) {
      const starsToReverse = -change;
      let outstanding = starsToReverse;
      if (batch) {
        const fromBatch = Math.min(batch.remainingStars, outstanding);
        batch.remainingStars -= fromBatch;
        batch.reversedStars = (batch.reversedStars || 0) + starsToReverse;
        outstanding -= fromBatch;
      }
      if (outstanding > 0) {
        for (const other of availableBatches(loyalty, member.id, now)
          .filter((entry) => entry.id !== batch?.id)
          .sort((left, right) => left.expiresAt.localeCompare(right.expiresAt))) {
          const deduction = Math.min(other.remainingStars, outstanding);
          other.remainingStars -= deduction;
          outstanding -= deduction;
          if (!outstanding) break;
        }
      }
      loyalty.transactions.push({
        id: newId(),
        memberId: member.id,
        referenceCode: newReference(),
        type: "reversal",
        starsDelta: -starsToReverse,
        orderId: earning.orderId,
        reason: `Earning recalculated after refund: ${reason}`,
        actorId,
        idempotencyKey: `refund-adjustment:${earning.id}:${earning.refundedSpendCents || 0}`,
        createdAt: new Date(now).toISOString(),
      });
    }
    earning.currentStarsCredited = expectedStars;
    earning.currentRemainderBeforeCents = remainder;
    earning.currentRemainderAfterCents = expectedRemainder;
    remainder = expectedRemainder;
  }
  member.eligibleSpendRemainderCents = remainder;
}

function updateSettings(store, settings) {
  const loyalty = ensureLoyalty(store);
  const starUnitAmount = Number(settings.starUnitAmount);
  const expirationMonths = Number(settings.expirationMonths);
  const mugRequiredStars = Number(settings.mugRequiredStars);
  const mugProductionCost = Number(settings.mugProductionCost);
  const rewards = settings.rewards;
  if (!Number.isFinite(starUnitAmount) || starUnitAmount < 1 || starUnitAmount > 100000 ||
    Math.round(starUnitAmount * 100) !== starUnitAmount * 100 ||
    !Number.isInteger(expirationMonths) || expirationMonths < 1 || expirationMonths > 120 ||
    !Number.isInteger(mugRequiredStars) || mugRequiredStars < 1 || mugRequiredStars > 100000 ||
    !Number.isFinite(mugProductionCost) || mugProductionCost < 0 || mugProductionCost > 100000 ||
    !Array.isArray(rewards) || rewards.length < 1 || rewards.length > 30) {
    const error = new Error("Enter valid earning, expiration, mug settings, and at least one reward tier.");
    error.statusCode = 400;
    throw error;
  }
  const ids = new Set();
  const cleanedRewards = rewards.map((reward) => {
    if (!reward || !/^[a-z0-9-]{1,48}$/.test(reward.id) || ids.has(reward.id) ||
      !["discount", "mug"].includes(reward.type) || !Number.isInteger(reward.stars) ||
      reward.stars < 1 || reward.stars > 100000 || !validReason(reward.name) ||
      reward.name.length > 100 || !validReason(reward.description) ||
      reward.description.length > 500 || typeof reward.available !== "boolean" ||
      typeof (reward.imageUrl || "") !== "string" || (reward.imageUrl || "").length > 500 ||
      ((reward.imageUrl || "") !== "" &&
        !(/^(?:https:\/\/|\/assets\/)[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+$/.test(reward.imageUrl))) ||
      (reward.type === "discount" && (!Number.isFinite(Number(reward.amount)) ||
        Number(reward.amount) < 0 || Number(reward.amount) > 100000))) {
      const error = new Error("A reward tier has invalid fields.");
      error.statusCode = 400;
      throw error;
    }
    ids.add(reward.id);
    return {
      id: reward.id,
      type: reward.type,
      stars: reward.stars,
      amount: reward.type === "discount" ? Number(Number(reward.amount).toFixed(2)) : 0,
      name: reward.name.trim(),
      description: reward.description.trim(),
      imageUrl: (reward.imageUrl || "").trim(),
      available: reward.available,
    };
  });
  const mugReward = cleanedRewards.find((reward) => reward.type === "mug");
  if (mugReward) mugReward.stars = mugRequiredStars;
  loyalty.settings = {
    ...loyalty.settings,
    starUnitAmount,
    expirationMonths,
    mugRequiredStars,
    mugProductionCost,
    rewards: cleanedRewards,
    version: (loyalty.settings.version || 1) + 1,
    updatedAt: new Date().toISOString(),
  };
  return loyalty.settings;
}

function dashboard(store, userId, now = new Date()) {
  const loyalty = ensureLoyalty(store);
  expireBatches(loyalty, now);
  const member = memberForUser(loyalty, userId);
  if (!member) return { member: null, settings: loyalty.settings };
  const activeBatches = availableBatches(loyalty, member.id, now);
  const earned = loyalty.transactions
    .filter((entry) => entry.memberId === member.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const redemptions = loyalty.redemptions
    .filter((entry) => entry.memberId === member.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return {
    member,
    balance: balance(loyalty, member.id, now),
    remainderCents: member.eligibleSpendRemainderCents || 0,
    progressCents: member.eligibleSpendRemainderCents || 0,
    nextStarCents: Math.round(loyalty.settings.starUnitAmount * 100),
    batches: activeBatches.sort((left, right) => left.expiresAt.localeCompare(right.expiresAt)),
    transactions: earned,
    redemptions,
    rewards: loyalty.settings.rewards,
    settings: loyalty.settings,
  };
}

function report(store, { from, to } = {}, now = new Date()) {
  const loyalty = ensureLoyalty(store);
  expireBatches(loyalty, now);
  const start = from ? new Date(`${from}T00:00:00.000Z`).getTime() : -Infinity;
  const end = to ? new Date(`${to}T23:59:59.999Z`).getTime() : Infinity;
  const transactions = loyalty.transactions.filter((entry) => {
    const time = new Date(entry.createdAt).getTime();
    return time >= start && time <= end;
  });
  const redemptions = loyalty.redemptions.filter((entry) => {
    const time = new Date(entry.createdAt).getTime();
    return time >= start && time <= end;
  });
  return {
    registeredMembers: loyalty.members.length,
    starsEarned: transactions.filter((entry) => entry.type === "earn").reduce((sum, entry) => sum + Math.max(0, entry.starsDelta), 0),
    starsRedeemed: redemptions.filter((entry) => entry.status !== "cancelled" && entry.status !== "reversed").reduce((sum, entry) => sum + entry.starsDeducted, 0),
    outstandingStars: loyalty.members.reduce((sum, member) => sum + balance(loyalty, member.id, now), 0),
    discountsRedeemed: redemptions.filter((entry) => entry.rewardType === "discount" && entry.status === "applied").reduce((sum, entry) => sum + entry.discountAmount, 0),
    mugsClaimed: redemptions.filter((entry) => entry.rewardType === "mug" && entry.claimed).length,
    estimatedOutstandingRewardValue: loyalty.members.reduce((sum, member) => {
      const stars = balance(loyalty, member.id, now);
      const discountValue = loyalty.settings.rewards
        .filter((reward) => reward.type === "discount" && reward.stars <= stars && reward.available)
        .reduce((best, reward) => Math.max(best, reward.amount), 0);
      const mugValue = stars >= loyalty.settings.mugRequiredStars ? loyalty.settings.mugProductionCost : 0;
      return sum + Math.max(discountValue, mugValue);
    }, 0),
    transactions,
    redemptions,
  };
}

module.exports = {
  DEFAULT_REWARDS,
  DEFAULT_SETTINGS,
  ensureLoyalty,
  createMember,
  memberForUser,
  ensureMemberForUser,
  balance,
  expireBatches,
  earnOrder,
  redeemReward,
  adjustStars,
  reverseOrder,
  updateSettings,
  dashboard,
  report,
};
