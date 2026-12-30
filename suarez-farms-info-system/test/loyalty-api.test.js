const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

test("loyalty APIs register members, credit POS orders idempotently, redeem and report", async (t) => {
  const dataDirectory = await mkdtemp(path.join(os.tmpdir(), "suarez-farms-loyalty-"));
  const portServer = net.createServer();
  await new Promise((resolve, reject) => {
    portServer.once("error", reject);
    portServer.listen(0, "127.0.0.1", resolve);
  });
  const port = portServer.address().port;
  await new Promise((resolve) => portServer.close(resolve));

  const child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      ADMIN_PASSWORD: "integration-test-password",
      ADMIN_USERNAME: "adminsuarez",
      DATA_DIR: dataDirectory,
      PORT: String(port),
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      VERCEL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  child.stdout.on("data", (chunk) => { logs += chunk.toString(); });
  child.stderr.on("data", (chunk) => { logs += chunk.toString(); });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await new Promise((resolve) => child.once("exit", resolve));
    }
    await rm(dataDirectory, { recursive: true, force: true });
  });

  const origin = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${origin}/api/session`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `The application server did not start. ${logs}`);

  const request = async (url, { cookie, ...options } = {}) => {
    const response = await fetch(`${origin}${url}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...options.headers,
      },
    });
    const result = await response.json();
    return { response, result };
  };
  const customerLogin = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Loyalty Test",
      mobileNumber: "09171234567",
      email: "",
      password: "secure-test-password",
    }),
  });
  assert.equal(customerLogin.response.status, 201);
  const customerCookie = customerLogin.response.headers.get("set-cookie").split(";")[0];
  const dashboard = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(dashboard.result.member.membershipId.startsWith("SFCS-"), true);
  assert.equal(dashboard.result.balance, 0);

  const adminLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      role: "admin",
      username: "adminsuarez",
      password: "integration-test-password",
    }),
  });
  assert.equal(adminLogin.response.status, 200);
  const adminCookie = adminLogin.response.headers.get("set-cookie").split(";")[0];
  const categoryCreate = await request("/api/admin/categories", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({ name: "Test Specials" }),
  });
  assert.equal(categoryCreate.response.status, 201);
  const menuItemCreate = await request("/api/admin/menu", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      name: "Test Farm Bowl",
      category: categoryCreate.result.category,
      subcategory: "Bowls",
      description: "Test menu item",
      price: 175,
      available: true,
      photo: null,
    }),
  });
  assert.equal(menuItemCreate.response.status, 201);
  const customerMenu = await request("/api/menu");
  const customerMenuItem = customerMenu.result.menu.find(
    (item) => item.id === menuItemCreate.result.item.id,
  );
  assert.equal(customerMenuItem.name, "Test Farm Bowl");
  assert.equal(customerMenuItem.category, "Test Specials");
  assert.equal(customerMenuItem.subcategory, "Bowls");
  assert.equal(customerMenu.result.menu.some((item) => item.category === "Test Specials"), true);

  const managedUserCreate = await request("/api/admin/users", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      name: "Managed Test User",
      email: "managed@example.test",
      mobileNumber: "09179998888",
      password: "managed-test-password",
      role: "customer",
      status: "active",
    }),
  });
  assert.equal(managedUserCreate.response.status, 201);
  const managedUserId = managedUserCreate.result.user.id;
  const managedUserList = await request("/api/admin/users", { cookie: adminCookie });
  assert.equal(managedUserList.response.status, 200);
  assert.equal(managedUserList.result.users.some((user) => user.id === managedUserId), true);
  const managedUserArchive = await request(`/api/admin/users/${managedUserId}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "archived" }),
  });
  assert.equal(managedUserArchive.response.status, 200);
  assert.equal(managedUserArchive.result.user.status, "archived");
  const archivedLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      role: "customer",
      email: "managed@example.test",
      password: "managed-test-password",
    }),
  });
  assert.equal(archivedLogin.response.status, 401);
  const managedUserUnarchive = await request(`/api/admin/users/${managedUserId}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "active", role: "admin", name: "Managed Admin" }),
  });
  assert.equal(managedUserUnarchive.response.status, 200);
  assert.equal(managedUserUnarchive.result.user.role, "admin");
  const managedAdminLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      role: "admin",
      username: "managed@example.test",
      password: "managed-test-password",
    }),
  });
  assert.equal(managedAdminLogin.response.status, 200);
  const posRequest = {
    memberId: dashboard.result.member.membershipId,
    reference: "COUNTER-ORDER-001",
    orderType: "Dine-in",
    eligibleSpend: 200,
    paymentConfirmed: true,
    orderCompleted: true,
  };
  const posCredit = await request("/api/admin/loyalty/pos-order", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify(posRequest),
  });
  assert.equal(posCredit.response.status, 201);
  assert.equal(posCredit.result.transaction.starsDelta, 1);
  const duplicate = await request("/api/admin/loyalty/pos-order", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify(posRequest),
  });
  assert.equal(duplicate.response.status, 201);
  assert.equal(duplicate.result.balance, 1);

  const adjustment = await request("/api/admin/loyalty/adjust", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      memberId: dashboard.result.member.id,
      starsDelta: 19,
      reason: "Integration test tier setup",
      transactionKey: "a1234567890abcde",
    }),
  });
  assert.equal(adjustment.response.status, 201);
  const beforeRedemption = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(beforeRedemption.result.balance, 20);
  const redemption = await request("/api/loyalty/redeem", {
    method: "POST",
    cookie: customerCookie,
    body: JSON.stringify({
      rewardId: "discount-20",
      transactionKey: "b1234567890abcde",
    }),
  });
  assert.equal(redemption.response.status, 201);
  assert.equal(redemption.result.redemption.discountAmount, 20);
  const afterRedemption = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(afterRedemption.result.balance, 0);

  const insufficient = await request("/api/loyalty/redeem", {
    method: "POST",
    cookie: customerCookie,
    body: JSON.stringify({
      rewardId: "discount-20",
      transactionKey: "c1234567890abcde",
    }),
  });
  assert.equal(insufficient.response.status, 409);

  const category = await request("/api/admin/categories", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({ name: "Coffee" }),
  });
  assert.equal(category.response.status, 201);
  const menuItem = await request("/api/admin/menu", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      name: "Loyalty Test Item",
      category: "Coffee",
      subcategory: "",
      description: "",
      price: 200,
      available: true,
    }),
  });
  assert.equal(menuItem.response.status, 201);
  const order = await request("/api/orders", {
    method: "POST",
    cookie: customerCookie,
    body: JSON.stringify({
      items: [{ id: menuItem.result.item.id, quantity: 1 }],
      orderMode: "dine_in",
      paymentMethod: "cash",
    }),
  });
  assert.equal(order.response.status, 201, `${JSON.stringify(order.result)} ${logs}`);
  const markedPaid = await request(`/api/admin/orders/${order.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ action: "mark_paid" }),
  });
  assert.equal(markedPaid.response.status, 200);
  const completed = await request(`/api/admin/orders/${order.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "completed" }),
  });
  assert.equal(completed.response.status, 200);
  const earnedAfterCompletion = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(earnedAfterCompletion.result.balance, 1);
  await request(`/api/admin/orders/${order.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "completed" }),
  });
  const afterDuplicateCompletion = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(afterDuplicateCompletion.result.balance, 1);
  await request(`/api/admin/orders/${order.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "cancelled" }),
  });
  const afterCancellation = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(afterCancellation.result.balance, 0);

  const discountCredit = await request("/api/admin/loyalty/adjust", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      memberId: dashboard.result.member.id,
      starsDelta: 20,
      reason: "Integration test discount",
      transactionKey: "d1234567890abcde",
    }),
  });
  assert.equal(discountCredit.response.status, 201);
  const discountVoucher = await request("/api/loyalty/redeem", {
    method: "POST",
    cookie: customerCookie,
    body: JSON.stringify({
      rewardId: "discount-20",
      transactionKey: "e1234567890abcde",
    }),
  });
  assert.equal(discountVoucher.response.status, 201);
  const discountedOrder = await request("/api/orders", {
    method: "POST",
    cookie: customerCookie,
    body: JSON.stringify({
      items: [{ id: menuItem.result.item.id, quantity: 1 }],
      orderMode: "dine_in",
      paymentMethod: "cash",
      rewardRedemptionId: discountVoucher.result.redemption.id,
    }),
  });
  assert.equal(discountedOrder.result.order.total, 180);
  await request(`/api/admin/orders/${discountedOrder.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ action: "mark_paid" }),
  });
  await request(`/api/admin/orders/${discountedOrder.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "completed" }),
  });
  const discountedProgress = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(discountedProgress.result.balance, 0);
  assert.equal(discountedProgress.result.remainderCents, 18000);
  await request(`/api/admin/orders/${discountedOrder.result.order.id}`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ status: "cancelled" }),
  });
  const refundedDiscountedOrder = await request("/api/loyalty/me", { cookie: customerCookie });
  assert.equal(refundedDiscountedOrder.result.balance, 20);
  assert.equal(refundedDiscountedOrder.result.remainderCents, 0);

  const report = await request("/api/admin/loyalty/reports", { cookie: adminCookie });
  assert.equal(report.result.registeredMembers, 2);
  assert.equal(report.result.starsRedeemed, 20);
  const memberSearch = await request("/api/admin/loyalty/members?q=09171234567", {
    cookie: adminCookie,
  });
  assert.equal(memberSearch.result.members.length, 1);
  assert.equal(memberSearch.result.members[0].transactions.some((entry) =>
    entry.reason === "Integration test tier setup",
  ), true);

  const deleteAllOrders = await request("/api/admin/orders", {
    method: "DELETE",
    cookie: adminCookie,
  });
  assert.equal(deleteAllOrders.response.status, 200);
  assert.equal(deleteAllOrders.result.deletedCount >= 1, true);
  const emptyDashboard = await request("/api/admin/dashboard", { cookie: adminCookie });
  assert.equal(emptyDashboard.result.totalOrders, 0);
  assert.equal(emptyDashboard.result.todayRevenue, 0);
  assert.equal(emptyDashboard.result.dailySales.length, 7);
});
