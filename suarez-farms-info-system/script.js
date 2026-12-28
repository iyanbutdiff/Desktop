document.addEventListener("DOMContentLoaded", () => {
  const SUAREZ_MESSENGER_URL = "https://m.me/SuarezFarms";
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const orderConfirmationDialog = document.getElementById("order-confirmation-dialog");
  const orderConfirmationMessage = document.getElementById("order-confirmation-message");
  const digitalReceipt = document.getElementById("digital-receipt");
  const messengerReceiptPreview = document.getElementById("messenger-receipt-preview");
  const messengerReceiptFeedback = document.getElementById("messenger-receipt-feedback");
  const copyReceiptButton = document.getElementById("copy-receipt-button");
  const sendReceiptMessengerButton = document.getElementById("send-receipt-messenger-button");
  const messengerDirectLink = document.getElementById("messenger-direct-link");
  const productDialog = document.getElementById("product-dialog");
  const paymentDialog = document.getElementById("payment-dialog");
  const orderModeDialog = document.getElementById("order-mode-dialog");
  const authForm = document.getElementById("auth-form");
  const authMessage = document.getElementById("auth-message");
  const accountButton = document.getElementById("account-button");
  const logoutButton = document.getElementById("logout-button");
  const registerToggle = document.getElementById("register-toggle");
  const customerStorefront = document.getElementById("customer-storefront");
  const storeMessage = document.getElementById("store-message");
  const menuCategories = document.getElementById("menu-categories");
  const menuGrid = document.getElementById("menu-grid");
  const cartItems = document.getElementById("cart-items");
  const cartTotal = document.getElementById("cart-total");
  const cartCount = document.getElementById("cart-count");
  const cartDrawer = document.getElementById("cart-panel");
  const cartToggle = document.getElementById("cart-toggle");
  const menuStorefront = document.querySelector(".menu-storefront");
  const checkoutStart = document.getElementById("checkout-start");
  const checkoutForm = document.getElementById("checkout-form");
  const checkoutButton = checkoutForm.querySelector(".checkout-button");
  const checkoutHelp = document.getElementById("checkout-help");
  const checkoutMessage = document.getElementById("checkout-message");
  const checkoutBreakdown = document.getElementById("checkout-breakdown");
  const deliveryFields = document.getElementById("delivery-fields");
  const deliveryDistance = document.getElementById("delivery-distance");
  const deliveryAddress = document.getElementById("delivery-address");
  const riderAvailabilityToggle = document.getElementById("rider-availability-toggle");
  const announcementForm = document.getElementById("announcement-form");
  const adminAnnouncementList = document.getElementById("admin-announcement-list");
  const landingAnnouncementList = document.getElementById("landing-announcement-list");
  const specialItemForm = document.getElementById("special-item-form");
  const adminSpecialItemsList = document.getElementById("admin-special-items-list");
  const specialItemsList = document.getElementById("special-items-list");
  const deliveryDistanceMessage = document.getElementById("delivery-distance-message");
  const deliveryMapsLink = document.getElementById("delivery-google-maps-link");
  const guestCustomerFields = document.getElementById("guest-customer-fields");
  const receiptUpload = document.getElementById("receipt-upload");
  const receiptPreview = document.getElementById("receipt-preview");
  const guestLookupForm = document.getElementById("guest-order-lookup-form");
  const guestLookupMessage = document.getElementById("guest-lookup-message");
  const guestOrderResult = document.getElementById("guest-order-result");
  const accountOrderHistory = document.getElementById("account-order-history");
  const customerOrders = document.getElementById("customer-orders");
  const adminDashboard = document.getElementById("admin-dashboard");
  const loyaltyMemberDashboard = document.getElementById("loyalty-member-dashboard");
  const loyaltyMembershipRegister = document.getElementById("loyalty-membership-register");
  const loyaltyMembershipForm = document.getElementById("loyalty-membership-form");
  const loyaltyDashboardContent = document.getElementById("loyalty-dashboard-content");
  const loyaltyMessage = document.getElementById("loyalty-message");
  const loyaltyCheckoutVoucher = document.getElementById("loyalty-checkout-voucher");
  const loyaltyDiscountSelect = document.getElementById("loyalty-discount-select");
  const loyaltyAdminMembers = document.getElementById("loyalty-admin-members");
  const loyaltyAdminMessage = document.getElementById("loyalty-admin-message");
  const loyaltySettingsMessage = document.getElementById("loyalty-settings-message");
  const loyaltyRewardSettings = document.getElementById("loyalty-reward-settings");
  const appNotifications = document.getElementById("app-notifications");
  const adminPageNavigation = document.getElementById("admin-page-navigation");
  const adminKpis = {
    revenue: document.getElementById("today-revenue"),
    pending: document.getElementById("pending-verifications"),
    orders: document.getElementById("total-orders"),
    bestSeller: document.getElementById("best-selling-item"),
  };
  const adminOrders = document.getElementById("admin-orders");
  const menuForm = document.getElementById("menu-form");
  const menuCategorySelect = document.getElementById("menu-category");
  const newCategoryLabel = document.getElementById("menu-new-category-label");
  const newCategoryInput = document.getElementById("menu-new-category");
  const adminMenuList = document.getElementById("admin-menu-list");
  const menuPhotoInput = document.getElementById("menu-photo");
  const menuPhotoPreview = document.getElementById("menu-photo-preview");
  const menuPhotoPlaceholder = document.getElementById("menu-photo-placeholder");
  const removePhotoLabel = document.getElementById("remove-photo-label");
  const removeMenuPhoto = document.getElementById("remove-menu-photo");
  const gcashSettingsForm = document.getElementById("gcash-settings-form");
  const gcashQrUpload = document.getElementById("gcash-qr-upload");
  const gcashQrPreview = document.getElementById("gcash-qr-preview");

  let currentUser = null;
  let customerLoyaltyDashboard = null;
  let customerLoyaltyNotificationMemberId = null;
  let customerEarnedTransactionIds = new Set();
  let loyaltyAdminMemberCache = [];
  let loyaltyAdminSettings = null;
  let activePage = "overview";
  let menu = [];
  let cart = new Map();
  let placingOrder = false;
  let selectedCategory = null;
  let selectedSubcategory = "All items";
  let adminCategories = [];
  let adminUsers = [];
  const menuCategoryOrder = [
    "Fried Chicken",
    "Rice Meal Specials",
    "Sisig Rice Meal",
    "Kimchi Series",
    "Pasta",
    "Appetizers",
    "Iced Drinks — Coffee",
    "Iced Drinks — Iced Milk",
    "Frappe",
    "Hot Drinks",
    "Matcha Series",
    "Soda & Juices",
    "Desserts",
  ];
  const beverageCategories = new Set([
    "Coffee",
    "Frappe",
    "Milk Drinks",
    "Matcha & Tea",
    "Soda & Juices",
  ]);
  let authRole = "customer";
  let isRegistering = false;
  let existingPhotoUrl = null;
  let photoPreviewUrl = null;
  let receiptPreviewUrl = null;
  let gcashQrPreviewUrl = null;
  let currentProduct = null;
  let currentPaymentConfig = null;
  let completedOrderReceiptText = "";
  let selectedOrderMode = ["dine_in", "reserve_table", "takeout", "delivery"].includes(sessionStorage.getItem("orderMode"))
    ? sessionStorage.getItem("orderMode")
    : null;
  let selectedTableId = sessionStorage.getItem("tableId") || null;
  let deliveryEnabled = true;
  let adminAnnouncements = [];
  let currentAnnouncementId = null;
  let adminSpecialItems = [];
  let currentSpecialItemId = null;
  let calculatedDestination = "";
  let deliveryDistanceSource = "";
  const deliveryDistanceCache = new Map();
  let customerOrdersCache = [];
  let lastGuestOrder = null;
  let addons = [];
  let adminOrderFilterTimer = null;
  let activeAdminPage = "overview";
  let adminOrderSnapshot = null;
  let customerOrderSnapshot = null;
  let lastGuestTrackingToken = null;

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);

  const money = (amount) =>
    new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(amount);

  function orderItemChoices(item) {
    const custom = item.customizations || {};
    return [
      custom.variant,
      custom.size,
      custom.temperature,
      custom.milk,
      custom.sugar ? `${custom.sugar} sugar` : "",
      ...(custom.addons || []).map((addon) => addon.name || addon),
    ].filter(Boolean);
  }

  function formatMessengerReceipt(order) {
    const itemLines = order.items.map((item) => {
      const choices = orderItemChoices(item);
      const choiceText = choices.length ? `\n   Option: ${choices.join(" · ")}` : "";
      return `${item.name}${choiceText}\n   Qty: ${item.quantity} × ${money(item.unitPrice)} = ${money(item.unitPrice * item.quantity)}`;
    });
    const details = [
      order.customerName ? `Customer: ${order.customerName}` : "",
      order.customerEmail ? `Email: ${order.customerEmail}` : "",
      `Order type: ${orderModeLabels[order.orderMode] || "Dine in"}`,
      order.deliveryAddress ? `Delivery address: ${order.deliveryAddress}` : "",
      order.gcashReference ? `GCash reference: ${order.gcashReference}` : "",
    ].filter(Boolean);
    return [
      "SUAREZ FARMS",
      "Order Receipt",
      "",
      `Order reference: ${order.id}`,
      `Timestamp: ${formatDate(order.createdAt)}`,
      "",
      ...details,
      "",
      "ITEMS",
      ...itemLines,
      "",
      `TOTAL: ${money(order.total)}`,
      "",
      "Please confirm and process this order.",
    ].join("\n");
  }

  async function copyCompletedOrderReceipt() {
    if (!completedOrderReceiptText) {
      messengerReceiptFeedback.textContent = "No completed order receipt is available to copy.";
      return false;
    }
    messengerReceiptFeedback.textContent = "Copying receipt...";
    try {
      let copied = false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(completedOrderReceiptText);
          copied = true;
        } catch (error) {
          copied = false;
        }
      }
      if (!copied) {
        messengerReceiptPreview.focus();
        messengerReceiptPreview.select();
        copied = document.execCommand("copy");
      }
      if (!copied) throw new Error("Clipboard copy was unavailable.");
      messengerReceiptFeedback.textContent =
        "Receipt copied to clipboard—paste it into Messenger if it is not pre-filled.";
      return true;
    } catch (error) {
      messengerReceiptFeedback.textContent =
        "Could not copy automatically. Select the receipt preview and copy it manually.";
      return false;
    }
  }

  function itemUnitPrice(item, options = {}) {
    if (options.variant && Array.isArray(item.variants)) {
      const variant = item.variants.find((candidate) => candidate.id === options.variant);
      if (variant) return variant.price;
    }
    return item.price;
  }

  const loyaltyRequestKey = () => window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 18)}`;

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
    return result;
  }

  function showStoreMessage(message = "", isError = false) {
    storeMessage.textContent = message;
    storeMessage.classList.toggle("error-message", isError);
    storeMessage.hidden = !message;
  }

  function showNotification(message, type = "info") {
    const notification = document.createElement("article");
    notification.className = `app-notification app-notification-${type}`;
    notification.setAttribute("role", type === "error" ? "alert" : "status");
    const text = document.createElement("span");
    text.textContent = message;
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "app-notification-dismiss";
    dismiss.setAttribute("aria-label", "Dismiss notification");
    dismiss.textContent = "×";
    dismiss.addEventListener("click", () => notification.remove());
    notification.append(text, dismiss);
    appNotifications.append(notification);
    while (appNotifications.children.length > 4) {
      appNotifications.firstElementChild.remove();
    }
    window.setTimeout(() => notification.remove(), 7000);
  }

  function orderSignature(order) {
    return JSON.stringify({
      status: order.status,
      paymentStatus: order.paymentStatus,
      total: order.total,
      items: order.items.map((item) => [item.id, item.quantity, item.unitPrice]),
    });
  }

  function orderStatusText(status) {
    return {
      pending_verification: "Pending verification",
      received: "Received",
      preparing: "Preparing",
      ready: "Ready",
      completed: "Completed",
      cancelled: "Cancelled",
    }[status] || status;
  }

  function trackAdminOrders(orders) {
    const nextSnapshot = new Map(orders.map((order) => [order.id, orderSignature(order)]));
    if (adminOrderSnapshot) {
      for (const order of orders) {
        const previous = adminOrderSnapshot.get(order.id);
        if (previous === undefined) {
          showNotification(
            `New order #${order.id} from ${order.customerName || "a customer"}.`,
            "info",
          );
        } else if (previous !== nextSnapshot.get(order.id)) {
          showNotification(
            `Order #${order.id} updated: ${orderStatusText(order.status)}.`,
            "info",
          );
        }
      }
    }
    adminOrderSnapshot = nextSnapshot;
  }

  function trackCustomerOrders(orders) {
    const nextSnapshot = new Map(orders.map((order) => [order.id, orderSignature(order)]));
    if (customerOrderSnapshot) {
      for (const order of orders) {
        const previous = customerOrderSnapshot.get(order.id);
        if (previous !== undefined && previous !== nextSnapshot.get(order.id)) {
          showNotification(
            `Order #${order.id} updated: ${orderStatusText(order.status)}.`,
            order.status === "cancelled" ? "error" : "info",
          );
        }
      }
    }
    customerOrderSnapshot = nextSnapshot;
  }

  function setAuthRole(role) {
    authRole = role;
    const isAdmin = role === "admin";
    document.querySelectorAll(".auth-role").forEach((button) => {
      const active = button.dataset.role === role;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    document.getElementById("name-label").hidden = isAdmin || !isRegistering;
    document.getElementById("auth-name").hidden = isAdmin || !isRegistering;
    document.getElementById("auth-name").required = !isAdmin && isRegistering;
    document.getElementById("mobile-label").hidden = isAdmin || !isRegistering;
    document.getElementById("auth-mobile").hidden = isAdmin || !isRegistering;
    document.getElementById("auth-mobile").required = !isAdmin && isRegistering;
    document.getElementById("email-label").hidden = isAdmin;
    document.getElementById("auth-email").hidden = isAdmin;
    document.getElementById("auth-email").required = !isAdmin && !isRegistering;
    document.getElementById("auth-email").placeholder = isRegistering
      ? "Optional email address"
      : "Email or mobile number";
    document.getElementById("username-label").hidden = !isAdmin;
    document.getElementById("auth-username").hidden = !isAdmin;
    document.getElementById("auth-username").required = isAdmin;
    registerToggle.hidden = isAdmin;
    registerToggle.textContent = isRegistering
      ? "Already have an account? Sign in"
      : "New here? Create a customer account";
    document.getElementById("auth-title").textContent = isAdmin
      ? "Admin sign in"
      : isRegistering ? "Create a customer account" : "Customer sign in";
    authForm.querySelector(".auth-submit").textContent = isRegistering && !isAdmin
      ? "Create account"
      : "Sign in";
    authMessage.textContent = "";
  }

  function openAuth(role = "customer", register = false) {
    isRegistering = register && role === "customer";
    setAuthRole(role);
    authForm.reset();
    setAuthRole(role);
    authMessage.textContent = "";
    window.location.hash = "login";
    document.getElementById(role === "admin"
      ? "auth-username"
      : isRegistering ? "auth-mobile" : "auth-email").focus();
  }

  function showPage() {
    const requestedPage = window.location.hash.slice(1);
    const page = document.querySelector(`[data-page-view="${requestedPage}"]`)
      ? requestedPage
      : "overview";
    activePage = page;
    document.querySelectorAll("[data-page-view]").forEach((view) => {
      view.hidden = view.dataset.pageView !== page;
    });
    document.querySelectorAll(".main-nav a").forEach((link) => {
      if (link.hash === `#${page}`) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
    window.scrollTo(0, 0);
    if (page !== "orders" && orderModeDialog.open) orderModeDialog.close();
    if (page === "special-items") {
      loadSpecialItems().catch((error) => {
        specialItemsList.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
      });
    }
    if (page === "orders" && currentUser?.role !== "admin") {
      showOrderModeDialog().catch((error) => showStoreMessage(error.message, true));
    }
  }

  function showAdminPage(page) {
    if (!document.querySelector(`[data-admin-page="${page}"]`)) return;
    activeAdminPage = page;
    document.querySelectorAll("[data-admin-page]").forEach((view) => {
      view.hidden = view.dataset.adminPage !== page;
    });
    adminPageNavigation.querySelectorAll("[data-admin-page-link]").forEach((button) => {
      const active = button.dataset.adminPageLink === page;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    if (page === "tables") loadAdminTables();
  }

  const orderModeLabels = {
    dine_in: "Dine in",
    reserve_table: "Reserve table",
    takeout: "Take out",
    delivery: "Delivery",
  };
  const paymentStatusLabels = {
    pending: "Pending verification",
    pending_at_counter: "Due at counter",
    paid: "Paid",
    rejected: "Rejected",
  };

  async function refreshStorefrontConfig() {
    currentPaymentConfig = await api("/api/storefront-config");
    deliveryEnabled = currentPaymentConfig.deliveryEnabled !== false;
    return currentPaymentConfig;
  }

  async function showOrderModeDialog() {
    await refreshStorefrontConfig();
    if (!deliveryEnabled && selectedOrderMode === "delivery") {
      selectedOrderMode = null;
      sessionStorage.removeItem("orderMode");
      renderCart();
    }
    const deliveryOption = document.getElementById("delivery-mode-option");
    deliveryOption.disabled = !deliveryEnabled;
    deliveryOption.setAttribute("aria-disabled", String(!deliveryEnabled));
    document.getElementById("delivery-unavailable-message").hidden = deliveryEnabled;
    orderModeDialog.querySelectorAll("[data-order-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.orderMode === selectedOrderMode));
    });
    if (!orderModeDialog.open) orderModeDialog.showModal();
  }

  function chooseOrderMode(mode) {
    if (!orderModeLabels[mode]) return;
    if (mode === "delivery" && !deliveryEnabled) {
      document.getElementById("delivery-unavailable-message").hidden = false;
      return;
    }
    if (mode === "reserve_table") {
      showTableReservationPicker();
      return;
    }
    selectedOrderMode = mode;
    selectedTableId = null;
    sessionStorage.removeItem("tableId");
    sessionStorage.setItem("orderMode", mode);
    if (mode === "delivery") {
      document.querySelector('input[name="paymentMethod"][value="gcash"]').checked = true;
    }
    orderModeDialog.close();
    renderCart();
  }

  async function showTableReservationPicker() {
    const picker = document.getElementById("table-reservation-picker");
    const list = document.getElementById("available-table-list");
    picker.hidden = false;
    list.textContent = "Loading available tables...";
    try {
      const result = await api("/api/tables");
      const available = (result.tables || []).filter((table) => table.available);
      list.innerHTML = available.length
        ? available.map((table) =>
          `<button class="table-choice" type="button" data-table-id="${escapeHtml(table.id)}">${escapeHtml(table.name)}</button>`,
        ).join("")
        : '<p class="muted-copy">No tables are currently available.</p>';
      list.querySelectorAll("[data-table-id]").forEach((button) => {
        button.addEventListener("click", () => {
          selectedOrderMode = "reserve_table";
          selectedTableId = button.dataset.tableId;
          sessionStorage.setItem("orderMode", "reserve_table");
          sessionStorage.setItem("tableId", selectedTableId);
          picker.hidden = true;
          orderModeDialog.close();
          renderCart();
        });
      });
    } catch (error) {
      list.textContent = error.message;
    }
  }

  function currentDeliveryRate() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const hour = Number(parts.find((part) => part.type === "hour")?.value);
    const minute = Number(parts.find((part) => part.type === "minute")?.value);
    const time = hour * 60 + minute;
    if (time >= 9 * 60 && time <= 17 * 60) return 26;
    if (time >= 17 * 60 + 1 && time <= 21 * 60) return 32;
    return null;
  }

  function deliveryDetailsValid() {
    const distance = Number(deliveryDistance.value);
    return deliveryAddress.value.trim().length > 0 &&
      Number.isFinite(distance) && distance >= 0.1 && distance <= 100;
  }

  function cartItemsTotalCents() {
    return [...cart.values()].reduce((sum, entry) => {
      const item = menu.find((candidate) => candidate.id === entry.id);
      if (!item) return sum;
      const addonCents = (entry.options.addons || []).reduce((addonSum, id) =>
        addonSum + Math.round((addons.find((addon) => addon.id === id)?.price || 0) * 100), 0);
      return sum + (Math.round(itemUnitPrice(item, entry.options) * 100) + addonCents) * entry.quantity;
    }, 0);
  }

  function orderModeCharges() {
    const mealBoxCount = [...cart.values()].reduce((sum, entry) => {
      const item = menu.find((candidate) => candidate.id === entry.id);
      return sum + (item && !beverageCategories.has(item.category) ? entry.quantity : 0);
    }, 0);
    if (selectedOrderMode === "takeout") {
      return {
        utensils: 500,
        mealBoxCount,
        boxes: mealBoxCount * 1000,
        paperBag: mealBoxCount >= 3,
      };
    }
    if (selectedOrderMode === "delivery") {
      const distance = Number(deliveryDistance.value);
      const rate = currentDeliveryRate();
      return {
        oneWayKm: distance,
        roundTripKm: Number.isFinite(distance) ? Math.round(distance * 200) / 100 : 0,
        rate,
        fee: Number.isFinite(distance) && distance > 0 && rate
          ? Math.round(distance * 2 * rate * 100)
          : 0,
      };
    }
    return {};
  }

  function selectedLoyaltyDiscountCents(itemsTotalCents = cartItemsTotalCents()) {
    if (!customerLoyaltyDashboard || !loyaltyDiscountSelect.value) return 0;
    const redemption = customerLoyaltyDashboard.redemptions.find((entry) =>
      entry.id === loyaltyDiscountSelect.value && entry.rewardType === "discount" &&
      entry.status === "issued",
    );
    return redemption
      ? Math.min(itemsTotalCents, Math.round(redemption.discountAmount * 100))
      : 0;
  }

  function renderLoyaltyCheckoutVouchers() {
    const hadSelection = loyaltyDiscountSelect.value;
    const vouchers = customerLoyaltyDashboard?.redemptions.filter((entry) =>
      entry.rewardType === "discount" && entry.status === "issued",
    ) || [];
    loyaltyCheckoutVoucher.hidden = currentUser?.role !== "customer" || !vouchers.length;
    loyaltyDiscountSelect.innerHTML = `<option value="">Do not use a reward</option>${vouchers.map((entry) => `
      <option value="${escapeHtml(entry.id)}">${escapeHtml(entry.rewardName)} · ${money(entry.discountAmount)}</option>
    `).join("")}`;
    if (vouchers.some((entry) => entry.id === hadSelection)) loyaltyDiscountSelect.value = hadSelection;
  }

  function renderCheckoutBreakdown() {
    const itemsCents = cartItemsTotalCents();
    const discountCents = selectedLoyaltyDiscountCents(itemsCents);
    const charges = orderModeCharges();
    const chargeLines = [];
    if (discountCents > 0) {
      chargeLines.push(`<p><span>Carabao Stars discount</span><strong>−${money(discountCents / 100)}</strong></p>`);
    }
    if (selectedOrderMode === "takeout") {
      chargeLines.push(`<p><span>Utensils</span><strong>${money(charges.utensils / 100)}</strong></p>`);
      chargeLines.push(`<p><span>Meal boxes × ${charges.mealBoxCount}</span><strong>${money(charges.boxes / 100)}</strong></p>`);
      if (charges.paperBag) chargeLines.push(`<p class="packaging-note"><span>Packaging</span><strong>Paper bag included</strong></p>`);
    } else if (selectedOrderMode === "delivery") {
      if (charges.rate) {
        chargeLines.push(`<p><span>Delivery distance</span><strong>${charges.roundTripKm.toFixed(1)} KM round trip × ₱${charges.rate}/KM</strong></p>`);
        chargeLines.push(`<p><span>Delivery fee</span><strong>${money(charges.fee / 100)}</strong></p>`);
      } else {
        chargeLines.push(`<p class="packaging-note"><span>Delivery fee</span><strong>Available 9:00 AM–9:00 PM</strong></p>`);
      }
      if (Number(deliveryDistance.value) > 0) {
        chargeLines.push(`<p><span>Distance source</span><strong>${escapeHtml(deliveryDistanceSource || "Manual KM entry")}</strong></p>`);
      }
    }
    const extrasCents = selectedOrderMode === "takeout"
      ? charges.utensils + charges.boxes
      : selectedOrderMode === "delivery" ? charges.fee : 0;
    const total = money((itemsCents - discountCents + extrasCents) / 100);
    const content = `<p><span>Items</span><strong>${money(itemsCents / 100)}</strong></p>${chargeLines.join("")}<p class="checkout-breakdown-total"><span>Total</span><strong>${total}</strong></p>`;
    checkoutBreakdown.innerHTML = content;
    const paymentAmount = document.getElementById("payment-amount");
    if (paymentAmount) paymentAmount.textContent = total;
    return { itemsCents, extrasCents, rate: charges.rate };
  }

  function updateAccountDisplay() {
    if (!currentUser) {
      accountButton.textContent = "Login";
      accountButton.hidden = false;
      logoutButton.hidden = true;
      adminDashboard.hidden = true;
      customerStorefront.hidden = false;
      accountOrderHistory.hidden = true;
      loyaltyMemberDashboard.hidden = true;
      loyaltyMembershipRegister.hidden = true;
      customerLoyaltyDashboard = null;
      renderLoyaltyCheckoutVouchers();
      document.getElementById("loyalty-join-button").textContent = "Join Carabao Stars";
      guestCustomerFields.hidden = false;
      document.getElementById("guest-customer-name").required = true;
      document.getElementById("guest-customer-email").required = true;
      checkoutHelp.textContent = "Your order will be saved as Pending Verification until the shop confirms payment.";
      return;
    }

    accountButton.hidden = true;
    logoutButton.hidden = false;
    logoutButton.textContent = `Sign out (${currentUser.name})`;
    const isAdmin = currentUser.role === "admin";
    if (isAdmin && orderModeDialog.open) orderModeDialog.close();
    adminDashboard.hidden = !isAdmin;
    customerStorefront.hidden = isAdmin;
    accountOrderHistory.hidden = isAdmin;
    guestCustomerFields.hidden = true;
    loyaltyMemberDashboard.hidden = isAdmin;
    loyaltyMembershipRegister.hidden = true;
    if (isAdmin) {
      customerLoyaltyDashboard = null;
      renderLoyaltyCheckoutVouchers();
    } else {
      document.getElementById("loyalty-join-button").textContent = "View MY CARABAO STARS";
    }
    document.getElementById("guest-customer-name").required = false;
    document.getElementById("guest-customer-email").required = false;
    checkoutHelp.textContent = "Your order will be saved as Pending Verification until the shop confirms payment.";
    if (isAdmin) {
      showAdminPage(activeAdminPage);
      loadAdminData().catch((error) => showStoreMessage(error.message, true));
    } else {
      loadCustomerOrders().catch((error) => showStoreMessage(error.message, true));
      loadCustomerLoyalty().catch((error) => {
        loyaltyMemberDashboard.hidden = true;
        if (error.message.includes("No Carabao Stars membership")) {
          loyaltyMembershipRegister.hidden = false;
          document.getElementById("loyalty-register-name").value = currentUser.name || "";
          document.getElementById("loyalty-register-mobile").value = currentUser.mobileNumber || "";
          document.getElementById("loyalty-register-email").value = currentUser.email || "";
          loyaltyMessage.textContent = "";
        } else {
          loyaltyMessage.textContent = error.message;
        }
      });
    }
  }

  function renderMenu() {
    if (!menu.length) {
      menuCategories.hidden = true;
      menuGrid.innerHTML = `<p class="empty-state">Our online menu is being prepared. Check back soon or contact the café directly.</p>`;
      return;
    }

    const categories = [...new Set(menu.map((item) => item.category || "Other"))]
      .sort((left, right) => {
        const leftIndex = menuCategoryOrder.indexOf(left);
        const rightIndex = menuCategoryOrder.indexOf(right);
        if (leftIndex < 0 && rightIndex < 0) return left.localeCompare(right);
        if (leftIndex < 0) return 1;
        if (rightIndex < 0) return -1;
        return leftIndex - rightIndex;
      });
    if (!categories.includes(selectedCategory)) selectedCategory = categories[0];
    const items = menu.filter((item) =>
      (item.category || "Other") === selectedCategory,
    );
    const subcategories = [...new Set(items.map((item) => item.subcategory || "Other"))];
    const subcategoryOptions = ["All items", ...subcategories];
    if (!subcategoryOptions.includes(selectedSubcategory)) selectedSubcategory = "All items";
    menuCategories.hidden = false;
    menuCategories.innerHTML = categories.map((category) => {
      const count = menu.filter((item) =>
        (item.category || "Other") === category,
      ).length;
      return `
        <button class="menu-category-button${category === selectedCategory ? " active" : ""}" type="button" data-category="${escapeHtml(category)}" aria-pressed="${category === selectedCategory}">
          <span>${escapeHtml(category)}</span>
          <span class="menu-category-count">${count}</span>
        </button>
      `;
    }
    ).join("");
    const visibleItems = selectedSubcategory === "All items"
      ? items
      : items.filter((item) => (item.subcategory || "Other") === selectedSubcategory);
    const itemGroups = new Map();
    for (const item of visibleItems) {
      const group = selectedSubcategory === "All items"
        ? item.subcategory || "Other"
        : selectedSubcategory;
      if (!itemGroups.has(group)) itemGroups.set(group, []);
      itemGroups.get(group).push(item);
    }
    const renderItems = (groupItems) => groupItems.map((item) => {
      const photoAltText = item.photoAltText || item.name;
      const itemPhoto = item.image || item.photoUrl
        ? `<img class="menu-item-photo" src="${escapeHtml(item.image || item.photoUrl)}" alt="${escapeHtml(photoAltText)}" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false" /><span class="menu-item-photo-fallback" role="img" aria-label="${escapeHtml(photoAltText)}" hidden><span>Photo coming soon</span><strong>${escapeHtml(photoAltText)}</strong></span>`
        : `<span class="menu-item-photo-fallback" role="img" aria-label="${escapeHtml(photoAltText)}"><span>Photo coming soon</span><strong>${escapeHtml(photoAltText)}</strong></span>`;
      const variantOptions = Array.isArray(item.variants)
        ? `<label class="menu-variant-field">
            <span>${escapeHtml(item.variantLabel || "Option")}</span>
            <select class="menu-variant-select" data-variant-select aria-label="${escapeHtml(item.variantLabel || "Option")} for ${escapeHtml(item.name)}">
              ${item.variants.map((option) =>
                `<option value="${escapeHtml(option.id)}">${escapeHtml(option.label)} · ${money(option.price)}</option>`,
              ).join("")}
            </select>
          </label>`
        : "";
      return `
        <article class="menu-card" data-item-id="${escapeHtml(item.id)}">
          <span class="menu-item-image-wrap">
            ${itemPhoto}
            <strong class="menu-price-badge" data-menu-price>${money(item.price)}</strong>
            <span class="menu-in-cart-badge" data-cart-indicator hidden></span>
          </span>
          <span class="menu-card-details">
            <span class="menu-item-name">${escapeHtml(item.name)}</span>
            <span class="menu-item-description">${escapeHtml(item.description || "Freshly prepared at Suarez Farms.")}</span>
            ${variantOptions}
            <span class="menu-card-footer">
              <button class="menu-card-action add-to-cart" type="button" data-item-id="${escapeHtml(item.id)}" aria-label="Add ${escapeHtml(item.name)} to order">
                ${item.customizable ? "Customize" : "Add to order"} <span aria-hidden="true">+</span>
              </button>
            </span>
          </span>
        </article>
      `;
    }).join("");
    menuGrid.innerHTML = `
      <section class="menu-category" aria-labelledby="menu-category-title">
        <div class="menu-category-heading">
          <div>
            <p class="eyebrow">Browse menu</p>
            <h4 id="menu-category-title">${escapeHtml(selectedCategory)}</h4>
          </div>
          <span>${visibleItems.length} ${visibleItems.length === 1 ? "item" : "items"}</span>
        </div>
        <nav class="menu-subcategories" aria-label="${escapeHtml(selectedCategory)} subcategories">
          ${subcategoryOptions.map((subcategory) => `
            <button class="menu-subcategory-button${subcategory === selectedSubcategory ? " active" : ""}" type="button" data-subcategory="${escapeHtml(subcategory)}" aria-pressed="${subcategory === selectedSubcategory}">
              ${escapeHtml(subcategory)}
            </button>
          `).join("")}
        </nav>
        <div class="menu-category-groups">
          ${[...itemGroups.entries()].map(([groupName, groupItems], index) => {
            const groupId = `menu-group-${index}`;
            return `
              <section class="menu-group" aria-labelledby="${escapeHtml(groupId)}">
                <div class="menu-group-heading">
                  <h5 id="${escapeHtml(groupId)}">${escapeHtml(groupName)}</h5>
                  <span>${groupItems.length} ${groupItems.length === 1 ? "item" : "items"}</span>
                </div>
                <div class="menu-category-items">${renderItems(groupItems)}</div>
              </section>
            `;
          }).join("")}
        </div>
      </section>
    `;
    updateMenuCartBadges();
  }

  function renderCart() {
    const entries = [...cart.values()];
    if (!entries.length) {
      cartItems.innerHTML = `<p class="empty-state">Your order is empty. Add something from the menu.</p>`;
    } else {
      cartItems.innerHTML = entries.map((entry) => {
        const item = menu.find((candidate) => candidate.id === entry.id);
        if (!item) return "";
        const addonNames = (entry.options.addons || [])
          .map((id) => addons.find((addon) => addon.id === id)?.name)
          .filter(Boolean);
        const customization = item.customizable
          ? [entry.options.size, entry.options.temperature, entry.options.milk, `${entry.options.sugar} sugar`, ...addonNames].filter(Boolean).join(" · ")
          : entry.options.variant
            ? item.variants?.find((variant) => variant.id === entry.options.variant)?.label
            : "";
        const unitPrice = itemUnitPrice(item, entry.options) + (entry.options.addons || []).reduce((sum, id) =>
          sum + (addons.find((addon) => addon.id === id)?.price || 0), 0);
        return `
          <div class="cart-row">
            <div>
              <strong>${escapeHtml(item.name)}</strong>
              ${customization ? `<span>${escapeHtml(customization)}</span>` : ""}
              <span>${money(unitPrice)} each</span>
            </div>
            <div class="quantity-controls">
              <button type="button" data-cart-action="decrease" data-cart-key="${escapeHtml(entry.key)}" aria-label="Remove one ${escapeHtml(item.name)}">−</button>
              <span>${entry.quantity}</span>
              <button type="button" data-cart-action="increase" data-cart-key="${escapeHtml(entry.key)}" aria-label="Add one ${escapeHtml(item.name)}">+</button>
            </div>
          </div>
        `;
      }).join("");
    }
    const itemsTotal = cartItemsTotalCents();
    const charges = orderModeCharges();
    const extraTotal = selectedOrderMode === "takeout"
      ? charges.utensils + charges.boxes
      : selectedOrderMode === "delivery" ? charges.fee : 0;
    const totalInCents = itemsTotal + extraTotal;
    const totalItems = entries.reduce((sum, entry) => sum + entry.quantity, 0);
    cartCount.textContent = `${totalItems} ${totalItems === 1 ? "item" : "items"}`;
    cartTotal.textContent = money(totalInCents / 100);
    checkoutStart.disabled = entries.length === 0 || !selectedOrderMode;
    checkoutStart.textContent = selectedOrderMode
      ? `Checkout · ${orderModeLabels[selectedOrderMode]}`
      : "Choose order type";
    checkoutButton.disabled = entries.length === 0 || placingOrder || !selectedOrderMode ||
      (selectedPaymentMethod() === "gcash" && !currentPaymentConfig?.configured) ||
      (selectedOrderMode === "delivery" && !currentDeliveryRate());
    const drawerCheckout = document.querySelector(".cart-drawer-footer .checkout-help");
    if (drawerCheckout) drawerCheckout.textContent = selectedOrderMode === "delivery"
      ? "Delivery requires GCash. Enter your one-way distance at checkout."
      : "Choose GCash or cash at the counter during checkout.";
    const modeSummary = document.getElementById("cart-order-mode-summary");
    modeSummary.hidden = !selectedOrderMode;
    document.getElementById("cart-order-mode-label").textContent =
      selectedOrderMode ? orderModeLabels[selectedOrderMode] : "";
    renderCheckoutBreakdown();
    updateMenuCartBadges();
  }

  function updateMenuCartBadges() {
    const quantities = new Map();
    for (const entry of cart.values()) {
      quantities.set(entry.id, (quantities.get(entry.id) || 0) + entry.quantity);
    }
    menuGrid.querySelectorAll(".menu-card").forEach((card) => {
      const count = quantities.get(card.dataset.itemId) || 0;
      const badge = card.querySelector("[data-cart-indicator]");
      if (!badge) return;
      badge.hidden = count === 0;
      badge.textContent = count ? `${count} in cart` : "";
      card.classList.toggle("in-cart", count > 0);
    });
  }

  function cartKey(id, options) {
    return `${id}:${JSON.stringify(options)}`;
  }

  function addToCart(id, options = {}, quantityToAdd = 1) {
    const item = menu.find((candidate) => candidate.id === id);
    if (!item) return;
    const normalizedOptions = item.customizable ? {
      size: options.size || "12 oz",
      temperature: options.temperature || "Iced",
      milk: options.milk || "Whole milk",
      sugar: options.sugar || "100%",
      addons: [...(options.addons || [])].sort(),
    } : {
      variant: options.variant || item.variants?.[0]?.id,
      addons: [],
    };
    const key = cartKey(id, normalizedOptions);
    const current = cart.get(key);
    if ((current?.quantity || 0) + quantityToAdd > 20) {
      showStoreMessage("You can order up to 20 of each item.", true);
      return;
    }
    cart.set(key, {
      key,
      id,
      options: normalizedOptions,
      quantity: (current?.quantity || 0) + quantityToAdd,
    });
    renderCart();
    setCartDrawer(true);
    showStoreMessage(`${item.name} added to your order.`);
  }

  function openCustomization(item) {
    currentProduct = item;
    document.getElementById("product-dialog-title").textContent = item.name;
    document.getElementById("product-dialog-description").textContent = item.description || "";
    document.getElementById("customization-quantity").value = "1";
    document.getElementById("product-options").innerHTML = `
      <label class="field-label" for="drink-size">Size</label>
      <select id="drink-size"><option>12 oz</option><option>16 oz</option><option>22 oz</option></select>
      <label class="field-label" for="drink-temperature">Temperature</label>
      <select id="drink-temperature"><option>Hot</option><option selected>Iced</option></select>
      <label class="field-label" for="drink-milk">Milk</label>
      <select id="drink-milk"><option>Whole milk</option><option>Oat milk</option><option>Almond milk</option><option>None</option></select>
      <label class="field-label" for="drink-sugar">Sugar</label>
      <select id="drink-sugar"><option>0%</option><option>25%</option><option>50%</option><option>75%</option><option selected>100%</option></select>
      <fieldset class="addon-options"><legend class="field-label">Add-ons</legend>
        ${addons.length ? addons.map((addon) => `
          <label class="checkbox-label">
            <input type="checkbox" value="${escapeHtml(addon.id)}" data-addon-option />
            ${escapeHtml(addon.name)} (+${money(addon.price)})
          </label>
        `).join("") : `<span class="muted-copy">No add-ons are available right now.</span>`}
      </fieldset>
    `;
    productDialog.showModal();
  }

  function setCartDrawer(open, shouldFocus = false) {
    cartDrawer.hidden = !open;
    cartDrawer.setAttribute("aria-hidden", String(!open));
    cartToggle.setAttribute("aria-expanded", String(open));
    menuStorefront.classList.toggle("cart-visible", open);
    if (open && shouldFocus) document.getElementById("cart-close").focus();
    else if (!open) cartToggle.focus();
  }

  function fileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        if (typeof reader.result !== "string") {
          reject(new Error("Could not read the selected image."));
          return;
        }
        resolve(reader.result);
      }, { once: true });
      reader.addEventListener("error", () => reject(new Error("Could not read the selected image.")), { once: true });
      reader.readAsDataURL(file);
    });
  }

  async function uploadImageFile(file, kind) {
    const ticket = await api("/api/uploads/sign", {
      method: "POST",
      body: JSON.stringify({ kind, contentType: file.type, size: file.size }),
    });
    if (!ticket.directUploads) return fileAsDataUrl(file);
    const response = await fetch(ticket.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type,
      },
      body: file,
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Image upload failed (${response.status}): ${detail}`);
    }
    return ticket.objectPath;
  }

  function renderOrder(order, adminView) {
    const lines = order.items.map((item) => {
      const custom = item.customizations || {};
      const choices = [
        custom.variant,
        custom.size,
        custom.temperature,
        custom.milk,
        custom.sugar ? `${custom.sugar} sugar` : "",
        ...(custom.addons || []).map((addon) => addon.name),
      ].filter(Boolean).join(" · ");
      return `<li>${escapeHtml(item.name)} × ${item.quantity} — ${money(item.unitPrice * item.quantity)}${choices ? `<span class="order-item-description">${escapeHtml(choices)}</span>` : ""}</li>`;
    }).join("");
    const reference = escapeHtml(order.gcashReference || "Not required");
    const modeLabel = orderModeLabels[order.orderMode] || "Dine in";
    const chargeLines = order.packaging
      ? `<span>Utensils: ${money(order.packaging.utensilsFee)} · Meal boxes (${order.packaging.mealBoxCount}): ${money(order.packaging.mealBoxFee)}${order.packaging.paperBag ? " · Paper bag included" : ""}</span>`
      : order.orderMode === "delivery"
        ? `<span>Delivery: ${Number(order.distanceKm).toFixed(1)} KM one way · ${money(order.deliveryFee)} · ${escapeHtml(order.distanceSource || "Manual KM entry")}${order.deliveryAddress ? ` · ${escapeHtml(order.deliveryAddress)}` : ""}</span>`
        : "";
    const loyaltyDiscountLine = order.loyaltyDiscountAmount > 0
      ? `<span>Carabao Stars discount: −${money(order.loyaltyDiscountAmount)}</span>`
      : "";
    const notesLine = order.notes
      ? `<span>Notes: ${escapeHtml(order.notes)}</span>`
      : "";
    const statusLabels = {
      pending_verification: "Pending Verification",
      received: "Received",
      preparing: "Preparing",
      ready: "Ready",
      completed: "Completed",
      cancelled: "Cancelled",
    };
    if (adminView) {
      const statusOptions = ["pending_verification", "received", "preparing", "ready", "completed", "cancelled"];
      const action = order.paymentStatus === "pending"
        ? `<button class="primary-btn verify-order" type="button" data-order-id="${escapeHtml(order.id)}">Verify &amp; Prepare</button>
           <button class="secondary-btn reject-order" type="button" data-order-id="${escapeHtml(order.id)}">Reject / Cancel</button>`
        : `<label class="sr-only" for="status-${escapeHtml(order.id)}">Order status</label>
           ${order.paymentStatus === "pending_at_counter" ? `<button class="primary-btn mark-order-paid" type="button" data-order-id="${escapeHtml(order.id)}">Mark paid</button>` : ""}
           <select id="status-${escapeHtml(order.id)}" class="order-status" data-order-id="${escapeHtml(order.id)}">
             ${statusOptions.map((status) => `<option value="${status}" ${order.status === status ? "selected" : ""}>${escapeHtml(statusLabels[status])}</option>`).join("")}
           </select>
           <button class="secondary-btn save-order-status" type="button" data-order-id="${escapeHtml(order.id)}">Update</button>`;
      return `<tr>
        <td><strong>#${escapeHtml(order.id)}</strong><span>${escapeHtml(order.customerName)} · ${escapeHtml(order.customerEmail)}</span><span>${escapeHtml(formatDate(order.createdAt))}</span></td>
        <td><ul>${lines}</ul></td>
        <td>${money(order.total)}<span>${escapeHtml(modeLabel)}</span>${chargeLines}${notesLine}</td>
        <td>${escapeHtml(order.paymentMethod === "gcash" ? "GCash" : "Cash at counter")}<span>${reference}</span><span class="payment-detail">${escapeHtml(paymentStatusLabels[order.paymentStatus] || order.paymentStatus)}</span>
          ${order.receiptAvailable ? `<a href="/api/admin/orders/${encodeURIComponent(order.id)}/receipt" target="_blank" rel="noreferrer"><img class="admin-receipt-preview" src="/api/admin/orders/${encodeURIComponent(order.id)}/receipt" alt="Payment receipt for order ${escapeHtml(order.id)}" loading="lazy" /></a>` : ""}
        </td>
        <td><span class="order-badge">${escapeHtml(statusLabels[order.status] || order.status)}</span><div class="order-actions">${action}${order.eligibleItemsAmount > (order.loyaltyRefundedCents || 0) / 100 ? `<button class="secondary-btn refund-order" type="button" data-order-id="${escapeHtml(order.id)}">Record eligible-item refund</button>` : ""}</div></td>
      </tr>`;
    }

    return `<article class="order-card">
      <div class="order-card-heading">
        <div><strong>Order #${escapeHtml(order.id)}</strong><span>${escapeHtml(formatDate(order.createdAt))}</span><span>${escapeHtml(modeLabel)} · ${escapeHtml(order.paymentMethod === "gcash" ? "GCash" : "Cash at counter")}</span></div>
        <span class="order-badge">${escapeHtml(statusLabels[order.status] || order.status)}</span>
      </div>
      <ul>${lines}</ul>
      ${chargeLines ? `<div class="order-charge-lines">${chargeLines}</div>` : ""}
      ${notesLine ? `<div class="order-charge-lines">${notesLine}</div>` : ""}
      ${loyaltyDiscountLine ? `<div class="order-charge-lines">${loyaltyDiscountLine}</div>` : ""}
      <p class="order-total"><span>Total</span><strong>${money(order.total)}</strong></p>
      <p class="payment-detail"><strong>Payment:</strong> ${escapeHtml(paymentStatusLabels[order.paymentStatus] || order.paymentStatus)}${order.paymentMethod === "gcash" ? ` · GCash reference: ${reference}` : ""}</p>
      <button class="secondary-btn print-order-receipt" type="button" data-order-id="${escapeHtml(order.id)}">Print receipt</button>
      <button class="secondary-btn order-again" type="button" data-order-id="${escapeHtml(order.id)}">Order Again</button>
    </article>`;
  }

  function renderGuestOrder(order) {
    guestOrderResult.innerHTML = renderOrder(order, false);
  }

  function renderLandingAnnouncements(announcements) {
    const active = announcements.filter((announcement) => announcement.active);
    document.getElementById("landing-announcements").hidden = active.length === 0;
    landingAnnouncementList.innerHTML = active.map((announcement) => `
      <article class="announcement-card">
        <p class="eyebrow">Suarez Farms update</p>
        <h4>${escapeHtml(announcement.title)}</h4>
        <p>${escapeHtml(announcement.content).replace(/\n/g, "<br>")}</p>
      </article>
    `).join("");
  }

  function renderAdminAnnouncements() {
    adminAnnouncementList.innerHTML = adminAnnouncements.length
      ? adminAnnouncements.map((announcement) => `
        <article class="admin-announcement-row">
          <div>
            <strong>${escapeHtml(announcement.title)}</strong>
            <span class="order-badge">${announcement.active ? "Published" : "Draft"}</span>
            <p>${escapeHtml(announcement.content)}</p>
          </div>
          <div class="order-actions">
            <button class="secondary-btn edit-announcement" type="button" data-announcement-id="${escapeHtml(announcement.id)}">Edit</button>
            <button class="secondary-btn delete-announcement" type="button" data-announcement-id="${escapeHtml(announcement.id)}">Delete</button>
          </div>
        </article>
      `).join("")
      : `<p class="empty-state">No announcements yet.</p>`;
  }

  function specialItemSaleState(item) {
    return Date.parse(item.startsAt) <= Date.now() ? "On sale now" : "Coming soon";
  }

  function renderSpecialItems(items) {
    specialItemsList.innerHTML = items.length
      ? items.map((item) => `
        <article class="special-item-card">
          <span class="special-item-status">${escapeHtml(specialItemSaleState(item))}</span>
          <h3>${escapeHtml(item.name)}</h3>
          <p>${escapeHtml(item.description).replace(/\n/g, "<br>")}</p>
          <p class="special-item-price">${money(item.price)}</p>
          <p class="special-item-date">${specialItemSaleState(item) === "Coming soon" ? "Available from" : "On sale since"} ${escapeHtml(formatDate(item.startsAt))}</p>
          <a class="secondary-btn" href="#orders">Browse the menu</a>
        </article>
      `).join("")
      : `<p class="empty-state">No special items are posted right now. Check back soon.</p>`;
  }

  function renderAdminSpecialItems() {
    adminSpecialItemsList.innerHTML = adminSpecialItems.length
      ? adminSpecialItems.map((item) => `
        <article class="admin-announcement-row">
          <div>
            <strong>${escapeHtml(item.name)} · ${money(item.price)}</strong>
            <span class="order-badge">${item.active ? escapeHtml(specialItemSaleState(item)) : "Hidden"}</span>
            <p>${escapeHtml(item.description)}</p>
            <p>Sale starts ${escapeHtml(formatDate(item.startsAt))}</p>
          </div>
          <div class="order-actions">
            <button class="secondary-btn edit-special-item" type="button" data-special-item-id="${escapeHtml(item.id)}">Edit</button>
            <button class="secondary-btn delete-special-item" type="button" data-special-item-id="${escapeHtml(item.id)}">Delete</button>
          </div>
        </article>
      `).join("")
      : `<p class="empty-state">No special items yet.</p>`;
  }

  function localDateTimeValue(value) {
    const date = new Date(value);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  async function loadSpecialItems() {
    const result = await api("/api/special-items");
    renderSpecialItems(result.specialItems);
  }

  async function loadMenu() {
  try {
    const result = await api("/api/menu");
    if (Array.isArray(result.menu) && result.menu.length) {
      menu = result.menu.map((item) => ({ ...item }));
    } else {
      menu = (window.MENU_DATA || []).map((item) => ({ ...item }));
    }
  } catch (error) {
    console.error("Could not load live menu, falling back to static menu:", error);
    menu = (window.MENU_DATA || []).map((item) => ({ ...item }));
  }

  for (const [key, entry] of cart) {
    if (!menu.some((item) => item.id === entry.id)) cart.delete(key);
  }
  renderMenu();
  renderCart();
}


  function renderAdminCategories(selectedCategory = "") {
    menuCategorySelect.innerHTML = `
      <option value="">Select a category</option>
      ${adminCategories.map((category) =>
        `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`,
      ).join("")}
      <option value="__new__">Create a new category...</option>
    `;
    menuCategorySelect.value = selectedCategory;
    const creatingCategory = selectedCategory === "__new__";
    newCategoryLabel.hidden = !creatingCategory;
    newCategoryInput.hidden = !creatingCategory;
    newCategoryInput.required = creatingCategory;
    if (!creatingCategory) newCategoryInput.value = "";
  }

  function renderAdminMenu(items) {
    if (!items.length) {
      adminMenuList.innerHTML = `<p class="empty-state">No menu items yet. Add your first item above.</p>`;
      return;
    }
    adminMenuList.innerHTML = items.map((item) => `
      <article class="admin-menu-row">
        ${item.photoUrl ? `<img class="admin-menu-photo" src="${escapeHtml(item.photoUrl)}" alt="${escapeHtml(item.photoAltText || item.name)}" loading="lazy" />` : ""}
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.category || "Other")}${item.subcategory ? ` · ${escapeHtml(item.subcategory)}` : ""} · ${money(item.price)} · ${item.available ? "Available" : "Unavailable"}</span>
        </div>
        <div class="form-actions">
          <button class="secondary-btn edit-menu-item" type="button" data-item-id="${escapeHtml(item.id)}">Edit</button>
          <button class="secondary-btn delete-menu-item" type="button" data-item-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </article>
    `).join("");
    adminMenuList.dataset.items = JSON.stringify(items);
  }

  function formatDate(date) {
    return new Date(date).toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function chartDateLabel(date) {
    return new Date(`${date}T12:00:00+08:00`).toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      timeZone: "Asia/Manila",
    });
  }

  function renderAdminDashboardGraphs(dashboard) {
    const dailySales = dashboard.dailySales || [];
    const maxRevenue = Math.max(1, ...dailySales.map((day) => day.revenue));
    const maxOrders = Math.max(1, ...dailySales.map((day) => day.orders));
    document.getElementById("sales-chart").innerHTML = dailySales.length
      ? `<div class="sales-chart-bars">${dailySales.map((day) => {
        const revenueHeight = day.revenue ? Math.max(8, day.revenue / maxRevenue * 100) : 2;
        const orderHeight = day.orders ? Math.max(8, day.orders / maxOrders * 100) : 2;
        return `
          <div class="sales-chart-day">
            <div class="sales-chart-values">
              <span class="sales-chart-bar revenue-bar" style="height:${revenueHeight}%"
                aria-label="${escapeHtml(chartDateLabel(day.date))}: ${money(day.revenue)} revenue"></span>
              <span class="sales-chart-bar orders-bar" style="height:${orderHeight}%"
                aria-label="${escapeHtml(chartDateLabel(day.date))}: ${day.orders} orders"></span>
            </div>
            <span>${escapeHtml(chartDateLabel(day.date))}</span>
            <small>${money(day.revenue)} · ${day.orders} orders</small>
          </div>
        `;
      }).join("")}</div>`
      : `<p class="empty-state">No sales data yet.</p>`;

    const topItems = dashboard.topSellingItems || [];
    const maxQuantity = Math.max(1, ...topItems.map((item) => item.quantity));
    document.getElementById("top-items-chart").innerHTML = topItems.length
      ? topItems.map((item) => `
        <div class="top-item-row">
          <div><strong>${escapeHtml(item.name)}</strong><span>${item.quantity} sold</span></div>
          <div class="top-item-track"><span style="width:${Math.max(4, item.quantity / maxQuantity * 100)}%"></span></div>
        </div>
      `).join("")
      : `<p class="empty-state">No item sales yet.</p>`;
  }

  function renderAdminUsers() {
    const search = document.getElementById("user-management-search").value.trim().toLowerCase();
    const status = document.getElementById("user-management-status").value;
    const role = document.getElementById("user-management-role").value;
    const visibleUsers = adminUsers.filter((user) => {
      const searchable = [
        user.name,
        user.email,
        user.mobileNumber,
        user.role,
      ].join(" ").toLowerCase();
      return (!search || searchable.includes(search)) &&
        (status === "all" || user.status === status) &&
        (role === "all" || user.role === role);
    });
    const list = document.getElementById("user-management-list");
    list.innerHTML = visibleUsers.length
      ? visibleUsers.map((user) => `
        <article class="user-management-row${user.archived ? " archived" : ""}">
          <div>
            <strong>${escapeHtml(user.name)}</strong>
            <span>${escapeHtml(user.email || "No email")} · ${escapeHtml(user.mobileNumber || "No mobile")}</span>
            <small>${escapeHtml(user.role)} · Created ${escapeHtml(formatDate(user.createdAt))}</small>
          </div>
          <div class="user-management-actions">
            <span class="user-status-badge ${user.archived ? "archived" : "active"}">${user.archived ? "Archived" : "Active"}</span>
            <button class="secondary-btn edit-user" type="button" data-user-id="${escapeHtml(user.id)}">Edit</button>
            <button class="secondary-btn toggle-user-status" type="button" data-user-id="${escapeHtml(user.id)}">${user.archived ? "Unarchive" : "Archive"}</button>
          </div>
        </article>
      `).join("")
      : `<p class="empty-state">No users match these filters.</p>`;
  }

  async function loadAdminData() {
    const [menuResult, orderResult, categoryResult, dashboard, paymentConfig, orderSettings, announcements, specialItems, allOrders, userResult] = await Promise.all([
      api("/api/admin/menu"),
      fetchAdminOrders(),
      api("/api/admin/categories"),
      api("/api/admin/dashboard"),
      api("/api/admin/settings/gcash"),
      api("/api/admin/settings/order"),
      api("/api/admin/announcements"),
      api("/api/admin/special-items"),
      api("/api/admin/orders"),
      api("/api/admin/users"),
    ]);
    adminCategories = categoryResult.categories;
    renderAdminCategories(menuCategorySelect.value);
    renderAdminMenu(menuResult.menu);
    adminOrders.innerHTML = orderResult.length
      ? orderResult.map((order) => renderOrder(order, true)).join("")
      : `<p class="empty-state">No orders received yet.</p>`;
    adminKpis.revenue.textContent = money(dashboard.todayRevenue);
    adminKpis.pending.textContent = String(dashboard.pendingVerifications);
    adminKpis.orders.textContent = String(dashboard.totalOrders);
    adminKpis.bestSeller.textContent = dashboard.bestSellingItem
      ? `${dashboard.bestSellingItem.name} (${dashboard.bestSellingItem.quantity})`
      : "—";
    renderAdminDashboardGraphs(dashboard);
    currentPaymentConfig = paymentConfig;
    deliveryEnabled = orderSettings.deliveryEnabled;
    riderAvailabilityToggle.checked = deliveryEnabled;
    adminAnnouncements = announcements.announcements;
    renderAdminAnnouncements();
    adminSpecialItems = specialItems.specialItems;
    renderAdminSpecialItems();
    adminUsers = userResult.users;
    renderAdminUsers();
    trackAdminOrders(allOrders.orders);
    document.getElementById("gcash-merchant-name").value = paymentConfig.merchantName || "";
    document.getElementById("gcash-merchant-number").value = paymentConfig.merchantNumber || "";
    gcashQrPreview.src = paymentConfig.qrImageUrl || "";
    gcashQrPreview.hidden = !paymentConfig.qrImageUrl;
    await loadLoyaltyAdminData();
  }

  function renderLoyaltyAdminMembers(members) {
    loyaltyAdminMemberCache = members;
    loyaltyAdminMembers.innerHTML = members.length ? members.map((member) => `
      <article class="loyalty-admin-member-card">
        <div class="loyalty-admin-member">
          <div><strong>${escapeHtml(member.fullName)}</strong><small>${escapeHtml(member.membershipId)} · +${escapeHtml(member.mobileNumber)}</small><small>${escapeHtml(member.email || "No email address")} · Joined ${escapeHtml(formatDate(member.createdAt))}</small></div>
          <strong>${member.balance} Stars</strong>
        </div>
        <details>
          <summary>View Star batches, redemption claims, and audit history</summary>
          <h5>Star batches</h5>
          ${(member.batches || []).length ? member.batches.map((batch) => `<p>${batch.initialStars} issued · ${batch.remainingStars} remaining · expires ${escapeHtml(formatDate(batch.expiresAt))} · ${escapeHtml(batch.referenceCode)}</p>`).join("") : "<p>No batches recorded.</p>"}
          <h5>Reward and mug claims</h5>
          ${(member.redemptions || []).length ? member.redemptions.map((entry) => `
            <div class="loyalty-history-row">
              <div><strong>${escapeHtml(entry.rewardName)}</strong><small>${escapeHtml(entry.referenceCode)} · ${escapeHtml(formatDate(entry.createdAt))} · ${entry.starsDeducted} Stars</small></div>
              ${entry.rewardType === "mug" ? `<label>Fulfillment <select class="loyalty-fulfillment-select" data-redemption-id="${escapeHtml(entry.id)}">${["pending", "in_production", "ready", "claimed"].map((status) => `<option value="${status}" ${entry.fulfillmentStatus === status ? "selected" : ""}>${escapeHtml(status.replaceAll("_", " "))}</option>`).join("")}</select></label><button class="secondary-btn save-loyalty-fulfillment" data-redemption-id="${escapeHtml(entry.id)}" type="button">Update</button>` : `<small>Status: ${escapeHtml(entry.status)}</small>`}
            </div>
          `).join("") : "<p>No rewards redeemed.</p>"}
          <h5>Audit history</h5>
          <div class="loyalty-report-history">${(member.transactions || []).map((entry) => `
            <article class="loyalty-history-row"><div><strong>${escapeHtml(entry.type.replaceAll("_", " "))} · ${entry.starsDelta > 0 ? "+" : ""}${entry.starsDelta} Stars</strong><small>${escapeHtml(entry.referenceCode)} · ${escapeHtml(formatDate(entry.createdAt))}</small><small>${escapeHtml(entry.reason || "")}${entry.actorId ? ` · Staff ${escapeHtml(entry.actorId)}` : ""}${entry.orderId ? ` · ${escapeHtml(entry.orderId)}` : ""}</small></div></article>
          `).join("")}</div>
        </details>
      </article>
    `).join("") : `<p class="empty-state">No members match this search.</p>`;
  }

  async function loadLoyaltyAdminMembers() {
    const query = document.getElementById("loyalty-member-search").value.trim();
    const result = await api(`/api/admin/loyalty/members${query ? `?q=${encodeURIComponent(query)}` : ""}`);
    renderLoyaltyAdminMembers(result.members);
  }

  function renderLoyaltyRewardSettings(rewards) {
    loyaltyRewardSettings.innerHTML = rewards.map((reward, index) => `
      <article class="loyalty-reward-editor" data-reward-editor data-id="${escapeHtml(reward.id)}">
        <label>Name<input data-reward-field="name" maxlength="100" value="${escapeHtml(reward.name)}" required /></label>
        <label>Reward type<select data-reward-field="type"><option value="discount" ${reward.type === "discount" ? "selected" : ""}>Discount</option><option value="mug" ${reward.type === "mug" ? "selected" : ""}>Mug</option></select></label>
        <label>Required Stars<input data-reward-field="stars" type="number" min="1" max="100000" value="${reward.stars}" required /></label>
        <label>Discount amount (₱)<input data-reward-field="amount" type="number" min="0" max="100000" step="0.01" value="${reward.amount}" /></label>
        <label>Description<input data-reward-field="description" maxlength="500" value="${escapeHtml(reward.description)}" required /></label>
        <label>Image URL<input data-reward-field="imageUrl" maxlength="500" value="${escapeHtml(reward.imageUrl || "")}" /></label>
        ${reward.imageUrl ? `<img class="loyalty-reward-image" src="${escapeHtml(reward.imageUrl)}" alt="Reward image preview" loading="lazy" />` : ""}
        <label><input data-reward-field="available" type="checkbox" ${reward.available ? "checked" : ""} /> Available to members</label>
        <button class="secondary-btn remove-loyalty-reward" type="button" data-index="${index}">Remove tier</button>
      </article>
    `).join("");
  }

  async function loadLoyaltySettings() {
    const result = await api("/api/admin/loyalty/settings");
    loyaltyAdminSettings = result.settings;
    document.getElementById("loyalty-star-unit").value = result.settings.starUnitAmount;
    document.getElementById("loyalty-expiration-months").value = result.settings.expirationMonths;
    document.getElementById("loyalty-mug-stars").value = result.settings.mugRequiredStars;
    document.getElementById("loyalty-mug-cost").value = result.settings.mugProductionCost;
    renderLoyaltyRewardSettings(result.settings.rewards);
  }

  async function loadLoyaltyReport() {
    const params = new URLSearchParams();
    let from = document.getElementById("loyalty-report-from").value;
    let to = document.getElementById("loyalty-report-to").value;
    const month = document.getElementById("loyalty-report-month").value;
    const year = document.getElementById("loyalty-report-year").value;
    if (month) {
      const [selectedYear, selectedMonth] = month.split("-").map(Number);
      from = `${month}-01`;
      to = new Date(Date.UTC(selectedYear, selectedMonth, 0)).toISOString().slice(0, 10);
    } else if (year) {
      from = `${year}-01-01`;
      to = `${year}-12-31`;
    }
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const result = await api(`/api/admin/loyalty/reports${params.size ? `?${params}` : ""}`);
    const cards = [
      ["Registered members", result.registeredMembers],
      ["Stars earned", result.starsEarned],
      ["Stars redeemed", result.starsRedeemed],
      ["Outstanding Stars", result.outstandingStars],
      ["Discounts redeemed", money(result.discountsRedeemed)],
      ["Mugs claimed", result.mugsClaimed],
      ["Estimated outstanding reward value", money(result.estimatedOutstandingRewardValue)],
    ];
    document.getElementById("loyalty-report-summary").innerHTML = cards.map(([label, value]) => `
      <article><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>
    `).join("");
    const entries = [
      ...result.transactions.map((entry) => ({ ...entry, recordType: "Star transaction" })),
      ...result.redemptions.map((entry) => ({ ...entry, recordType: "Reward redemption" })),
    ].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    document.getElementById("loyalty-report-history").innerHTML = entries.length ? `
      <div class="loyalty-table-wrap"><table class="loyalty-history-table">
        <thead><tr><th>Date</th><th>Activity</th><th>Reference</th><th>Stars / value</th><th>Reason / status</th></tr></thead>
        <tbody>${entries.map((entry) => `
          <tr><td>${escapeHtml(formatDate(entry.createdAt))}</td><td>${escapeHtml(entry.recordType)} · ${escapeHtml(entry.type || entry.rewardName)}</td><td>${escapeHtml(entry.referenceCode)}</td><td>${entry.starsDelta === undefined ? `−${entry.starsDeducted} Stars · ${money(entry.discountAmount || 0)}` : `${entry.starsDelta > 0 ? "+" : ""}${entry.starsDelta} Stars`}</td><td>${escapeHtml(entry.reason || entry.status || "")}</td></tr>
        `).join("")}</tbody>
      </table></div>
    ` : `<p class="empty-state">No loyalty activity is recorded for this period.</p>`;
  }

  async function loadLoyaltyAdminData() {
    await Promise.all([
      loadLoyaltyAdminMembers(),
      loadLoyaltySettings(),
      loadLoyaltyReport(),
    ]);
  }

  async function fetchAdminOrders() {
    const params = new URLSearchParams();
    const query = document.getElementById("admin-order-search").value.trim();
    const status = document.getElementById("admin-order-status-filter").value;
    const paymentStatus = document.getElementById("admin-payment-filter").value;
    if (query) params.set("q", query);
    if (status) params.set("status", status);
    if (paymentStatus) params.set("paymentStatus", paymentStatus);
    const result = await api(`/api/admin/orders${params.size ? `?${params}` : ""}`);
    return result.orders;
  }

  async function loadAdminOrders() {
    const orders = await fetchAdminOrders();
    adminOrders.innerHTML = orders.length
      ? orders.map((order) => renderOrder(order, true)).join("")
      : `<p class="empty-state">No orders received yet.</p>`;
  }

  async function syncAdminOrderNotifications() {
    const result = await api("/api/admin/orders");
    trackAdminOrders(result.orders);
  }

  async function loadCustomerOrders() {
    const result = await api("/api/orders/mine");
    trackCustomerOrders(result.orders);
    customerOrdersCache = result.orders;
    customerOrders.innerHTML = result.orders.length
      ? result.orders.map((order) => renderOrder(order, false)).join("")
      : `<p class="empty-state">You have not placed an order yet.</p>`;
  }

  function renderLoyaltyDashboard(data) {
    const earningTransactions = data.transactions.filter((transaction) =>
      transaction.type === "earn" && transaction.starsDelta > 0,
    );
    if (customerLoyaltyNotificationMemberId !== data.member.id) {
      customerLoyaltyNotificationMemberId = data.member.id;
      customerEarnedTransactionIds = new Set(earningTransactions.map((transaction) => transaction.id));
    } else {
      for (const transaction of earningTransactions) {
        if (customerEarnedTransactionIds.has(transaction.id)) continue;
        customerEarnedTransactionIds.add(transaction.id);
        const starLabel = transaction.starsDelta === 1 ? "Carabao Star" : "Carabao Stars";
        const orderLabel = transaction.orderId ? ` from order #${transaction.orderId}` : "";
        showNotification(
          `You earned ${transaction.starsDelta} ${starLabel}${orderLabel}.`,
          "success",
        );
      }
    }
    customerLoyaltyDashboard = data;
    loyaltyMemberDashboard.hidden = false;
    document.getElementById("loyalty-membership-id").textContent = data.member.membershipId;
    const unit = data.settings.starUnitAmount;
    const progress = unit > 0 ? Math.min(100, data.progressCents / (unit * 100) * 100) : 0;
    const rewardRows = data.rewards.filter((reward) => reward.available).map((reward) => `
      <article class="loyalty-reward-row">
        <div>${reward.imageUrl ? `<img class="loyalty-reward-image" src="${escapeHtml(reward.imageUrl)}" alt="" loading="lazy" />` : ""}<strong>${escapeHtml(reward.name)}</strong><small>${reward.stars} Stars · ${escapeHtml(reward.description)}</small></div>
        <button class="secondary-btn loyalty-redeem-button" type="button" data-reward-id="${escapeHtml(reward.id)}" ${data.balance < reward.stars ? "disabled" : ""}>Redeem</button>
      </article>
    `).join("");
    const batchRows = data.batches.length ? data.batches.map((batch) => `
      <article class="loyalty-batch-row">
        <div><strong>${batch.remainingStars} Stars remaining</strong><small>${escapeHtml(batch.referenceCode)} · Earned ${escapeHtml(formatDate(batch.earnedAt))}</small></div>
        <small>Expires ${escapeHtml(formatDate(batch.expiresAt))}</small>
      </article>
    `).join("") : `<p class="empty-state">No unexpired Star batches yet.</p>`;
    const transactionRows = data.transactions.length ? data.transactions.map((transaction) => `
      <article class="loyalty-history-row">
        <div><strong>${escapeHtml(transaction.type.replaceAll("_", " "))}</strong><small>${escapeHtml(transaction.reason || transaction.orderType || "")} · ${escapeHtml(formatDate(transaction.createdAt))}</small><small>Ref ${escapeHtml(transaction.referenceCode)}${transaction.orderId ? ` · Order ${escapeHtml(transaction.orderId)}` : ""}</small></div>
        <strong class="${transaction.starsDelta >= 0 ? "positive" : "negative"}">${transaction.starsDelta > 0 ? "+" : ""}${transaction.starsDelta} Stars</strong>
      </article>
    `).join("") : `<p class="empty-state">Your Star history will appear here.</p>`;
    const redemptionRows = data.redemptions.length ? data.redemptions.map((entry) => `
      <article class="loyalty-history-row">
        <div><strong>${escapeHtml(entry.rewardName)}</strong><small>${escapeHtml(entry.referenceCode)} · ${escapeHtml(formatDate(entry.createdAt))}</small><small>Status: ${escapeHtml(entry.rewardType === "mug" ? entry.fulfillmentStatus.replaceAll("_", " ") : entry.status)}</small></div>
        <strong>−${entry.starsDeducted} Stars</strong>
      </article>
    `).join("") : `<p class="empty-state">No rewards redeemed yet.</p>`;
    loyaltyDashboardContent.innerHTML = `
      <div class="loyalty-dashboard-stats">
        <article><span>Available Carabao Stars</span><strong>${data.balance}</strong></article>
        <article><span>Purchase progress to next Star</span><strong>${money(data.progressCents / 100)} / ${money(unit)}</strong></article>
      </div>
      <div class="loyalty-progress-track" role="progressbar" aria-label="Progress toward your next Star" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div>
      <h4>Available rewards</h4>
      <div class="loyalty-reward-actions">${rewardRows || `<p class="empty-state">No rewards are currently available.</p>`}</div>
      <h4>Star batch expiration</h4><div class="loyalty-batch-list">${batchRows}</div>
      <h4>Redeemed rewards &amp; mug claims</h4><div class="loyalty-redemption-list">${redemptionRows}</div>
      <h4>Star transaction history</h4><div class="loyalty-transaction-list">${transactionRows}</div>
    `;
    loyaltyMessage.textContent = "";
    renderLoyaltyCheckoutVouchers();
  }

  async function loadCustomerLoyalty() {
    if (currentUser?.role !== "customer") return;
    const result = await api("/api/loyalty/me");
    renderLoyaltyDashboard(result);
  }

  function reorder(order) {
    for (const item of order.items) {
      const custom = item.customizations || {};
      addToCart(item.id, {
        variant: custom.variant,
        size: custom.size,
        temperature: custom.temperature,
        milk: custom.milk,
        sugar: custom.sugar,
        addons: (custom.addons || []).map((addon) => addon.id),
      }, item.quantity);
    }
    window.location.hash = "orders";
    setCartDrawer(true);
  }

  function printReceipt(order) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showStoreMessage("Allow pop-ups to print your receipt.", true);
      return;
    }
    const rows = order.items.map((item) =>
      `<li><span>${escapeHtml(item.name)} × ${item.quantity}</span><strong>${money(item.unitPrice * item.quantity)}</strong></li>`,
    ).join("");
    const additionalCharges = order.packaging
      ? `<li><span>Utensils</span><strong>${money(order.packaging.utensilsFee)}</strong></li>
         <li><span>Meal boxes × ${order.packaging.mealBoxCount}</span><strong>${money(order.packaging.mealBoxFee)}</strong></li>
         ${order.packaging.paperBag ? `<li><span>Packaging</span><strong>Paper bag included</strong></li>` : ""}`
      : order.orderMode === "delivery"
        ? `<li><span>Delivery fee (${Number(order.distanceKm).toFixed(1)} KM one way)</span><strong>${money(order.deliveryFee)}</strong></li>
           <li><span>Distance source</span><strong>${escapeHtml(order.distanceSource || "Manual KM entry")}</strong></li>`
        : "";
    printWindow.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Receipt ${escapeHtml(order.id)}</title>
      <style>body{font:16px Arial,sans-serif;max-width:560px;margin:36px auto;padding:20px;color:#222}h1{font-size:24px}p{display:flex;justify-content:space-between;gap:14px}ul{padding:14px 0;border-top:1px solid #ccc;border-bottom:1px solid #ccc;list-style:none}li{display:flex;justify-content:space-between;gap:14px;margin:10px 0}.total{font-size:20px;font-weight:bold}</style>
      </head><body><h1>Suarez Farms</h1><p><span>Order ID</span><strong>#${escapeHtml(order.id)}</strong></p>
      <p><span>Order type</span><strong>${escapeHtml(orderModeLabels[order.orderMode] || "Dine in")}</strong></p>
      <p><span>Payment</span><strong>${escapeHtml(order.paymentMethod === "gcash" ? `GCash · ${order.gcashReference || ""}` : "Cash at counter")}</strong></p>
      <p><span>Status</span><strong>${escapeHtml(order.status)}</strong></p><ul>${rows}${additionalCharges}</ul>
      <p class="total"><span>Total</span><span>${money(order.total)}</span></p><script>window.onload=()=>window.print();</script></body></html>`);
    printWindow.document.close();
  }

  async function refreshSession() {
    const result = await api("/api/session");
    currentUser = result.user;
    updateAccountDisplay();
  }

  document.querySelectorAll(".auth-role").forEach((button) => {
    button.addEventListener("click", () => {
      isRegistering = false;
      setAuthRole(button.dataset.role);
    });
  });

  window.addEventListener("hashchange", showPage);
  showPage();
  adminPageNavigation.addEventListener("click", (event) => {
    const button = event.target.closest("[data-admin-page-link]");
    if (button) showAdminPage(button.dataset.adminPageLink);
  });

  document.getElementById("user-management-search").addEventListener("input", renderAdminUsers);
  document.getElementById("user-management-status").addEventListener("change", renderAdminUsers);
  document.getElementById("user-management-role").addEventListener("change", renderAdminUsers);

  document.getElementById("delete-all-orders").addEventListener("click", async () => {
    const feedback = document.getElementById("delete-orders-feedback");
    feedback.classList.remove("error-message");
    if (!window.confirm("Delete all orders? This permanently removes all order records and test receipts.")) return;
    const button = document.getElementById("delete-all-orders");
    button.disabled = true;
    feedback.textContent = "Deleting all orders...";
    try {
      const result = await api("/api/admin/orders", { method: "DELETE" });
      feedback.textContent = `${result.deletedCount} orders deleted.`;
      await loadAdminData();
    } catch (error) {
      feedback.textContent = error.message;
      feedback.classList.add("error-message");
    } finally {
      button.disabled = false;
    }
  });

  function resetUserManagementForm() {
    document.getElementById("user-management-form").reset();
    document.getElementById("user-form-id").value = "";
    document.getElementById("user-form-password").required = true;
    document.getElementById("user-form-submit").textContent = "Create User";
    document.getElementById("user-form-cancel").hidden = true;
    const message = document.getElementById("user-management-message");
    message.textContent = "";
    message.classList.remove("error-message");
  }

  document.getElementById("user-form-cancel").addEventListener("click", resetUserManagementForm);

  document.getElementById("user-management-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("user-form-id").value;
    const password = document.getElementById("user-form-password").value;
    const payload = {
      name: document.getElementById("user-form-name").value.trim(),
      email: document.getElementById("user-form-email").value.trim(),
      mobileNumber: document.getElementById("user-form-mobile").value.trim(),
      role: document.getElementById("user-form-role").value,
      status: document.getElementById("user-form-status").value,
    };
    if (password) payload.password = password;
    const message = document.getElementById("user-management-message");
    try {
      const result = await api(id ? `/api/admin/users/${id}` : "/api/admin/users", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      const existingIndex = adminUsers.findIndex((user) => user.id === result.user.id);
      if (existingIndex >= 0) adminUsers[existingIndex] = result.user;
      else adminUsers.unshift(result.user);
      renderAdminUsers();
      resetUserManagementForm();
      message.textContent = id ? "User updated." : "User created.";
    } catch (error) {
      message.textContent = error.message;
      message.classList.add("error-message");
    }
  });

  document.getElementById("user-management-list").addEventListener("click", async (event) => {
    const editButton = event.target.closest(".edit-user");
    const statusButton = event.target.closest(".toggle-user-status");
    if (!editButton && !statusButton) return;
    const id = (editButton || statusButton).dataset.userId;
    const user = adminUsers.find((candidate) => candidate.id === id);
    if (!user) return;
    if (editButton) {
      document.getElementById("user-form-id").value = user.id;
      document.getElementById("user-form-name").value = user.name;
      document.getElementById("user-form-email").value = user.email;
      document.getElementById("user-form-mobile").value = user.mobileNumber;
      document.getElementById("user-form-password").value = "";
      document.getElementById("user-form-password").required = false;
      document.getElementById("user-form-role").value = user.role;
      document.getElementById("user-form-status").value = user.status;
      document.getElementById("user-form-submit").textContent = "Save User";
      document.getElementById("user-form-cancel").hidden = false;
      document.getElementById("user-management-form").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const nextStatus = user.archived ? "active" : "archived";
    if (!window.confirm(`${nextStatus === "archived" ? "Archive" : "Unarchive"} ${user.name}?`)) return;
    try {
      const result = await api(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      const index = adminUsers.findIndex((candidate) => candidate.id === user.id);
      adminUsers[index] = result.user;
      renderAdminUsers();
      document.getElementById("user-management-message").textContent =
        nextStatus === "archived" ? "User archived." : "User unarchived.";
    } catch (error) {
      document.getElementById("user-management-message").textContent = error.message;
      document.getElementById("user-management-message").classList.add("error-message");
    }
  });
  document.getElementById("loyalty-join-button").addEventListener("click", () => {
    if (currentUser?.role === "customer") {
      if (!loyaltyMemberDashboard.hidden) {
        loyaltyMemberDashboard.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        loadCustomerLoyalty().catch(() => {
          loyaltyMembershipRegister.hidden = false;
          loyaltyMembershipRegister.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      return;
    }
    if (currentUser?.role === "admin") {
      window.location.hash = "orders";
      showAdminPage("loyalty-members");
      return;
    }
    openAuth("customer", true);
  });
  loyaltyMembershipForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const message = document.getElementById("loyalty-register-message");
    button.disabled = true;
    try {
      const result = await api("/api/loyalty/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: document.getElementById("loyalty-register-name").value.trim(),
          mobileNumber: document.getElementById("loyalty-register-mobile").value.trim(),
          email: document.getElementById("loyalty-register-email").value.trim(),
        }),
      });
      currentUser.name = result.member.fullName;
      currentUser.mobileNumber = result.member.mobileNumber;
      currentUser.email = result.member.email || currentUser.email;
      loyaltyMembershipRegister.hidden = true;
      await loadCustomerLoyalty();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  loyaltyDashboardContent.addEventListener("click", async (event) => {
    const button = event.target.closest(".loyalty-redeem-button");
    if (!button) return;
    button.disabled = true;
    try {
      const result = await api("/api/loyalty/redeem", {
        method: "POST",
        body: JSON.stringify({
          rewardId: button.dataset.rewardId,
          transactionKey: loyaltyRequestKey(),
        }),
      });
      loyaltyMessage.textContent = `${result.redemption.rewardName} redeemed. ${result.redemption.starsDeducted} Stars have been deducted.`;
      await loadCustomerLoyalty();
    } catch (error) {
      loyaltyMessage.textContent = error.message;
      button.disabled = false;
    }
  });
  loyaltyDiscountSelect.addEventListener("change", renderCheckoutBreakdown);
  let loyaltyMemberSearchTimer = null;
  document.getElementById("loyalty-member-search").addEventListener("input", () => {
    window.clearTimeout(loyaltyMemberSearchTimer);
    loyaltyMemberSearchTimer = window.setTimeout(() => {
      loadLoyaltyAdminMembers().catch((error) => {
        loyaltyAdminMessage.textContent = error.message;
      });
    }, 250);
  });
  document.getElementById("loyalty-pos-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    const message = document.getElementById("loyalty-pos-message");
    try {
      const result = await api("/api/admin/loyalty/pos-order", {
        method: "POST",
        body: JSON.stringify({
          memberId: document.getElementById("loyalty-pos-member").value.trim(),
          reference: document.getElementById("loyalty-pos-reference").value.trim(),
          orderType: document.getElementById("loyalty-pos-type").value,
          eligibleSpend: Number(document.getElementById("loyalty-pos-spend").value),
          paymentConfirmed: document.getElementById("loyalty-pos-payment-confirmed").checked,
          orderCompleted: document.getElementById("loyalty-pos-order-completed").checked,
        }),
      });
      message.textContent = `${result.transaction.starsDelta} Stars credited · Ref ${result.transaction.referenceCode} · ${result.balance} Stars available.`;
      await Promise.all([loadLoyaltyAdminMembers(), loadLoyaltyReport()]);
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("loyalty-adjust-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    loyaltyAdminMessage.textContent = "";
    try {
      const result = await api("/api/admin/loyalty/adjust", {
        method: "POST",
        body: JSON.stringify({
          memberId: document.getElementById("loyalty-adjust-member").value.trim(),
          starsDelta: Number(document.getElementById("loyalty-adjust-stars").value),
          reason: document.getElementById("loyalty-adjust-reason").value.trim(),
          transactionKey: loyaltyRequestKey(),
        }),
      });
      loyaltyAdminMessage.textContent = `Adjustment saved · Ref ${result.transaction.referenceCode}.`;
      event.currentTarget.reset();
      await Promise.all([loadLoyaltyAdminMembers(), loadLoyaltyReport()]);
    } catch (error) {
      loyaltyAdminMessage.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("loyalty-report-run").addEventListener("click", () => {
    loadLoyaltyReport().catch((error) => {
      document.getElementById("loyalty-report-history").textContent = error.message;
    });
  });
  document.getElementById("loyalty-settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    loyaltySettingsMessage.textContent = "";
    try {
      const rewards = [...loyaltyRewardSettings.querySelectorAll("[data-reward-editor]")].map((editor) => {
        const get = (field) => editor.querySelector(`[data-reward-field="${field}"]`);
        return {
          id: editor.dataset.id,
          name: get("name").value.trim(),
          type: get("type").value,
          stars: Number(get("stars").value),
          amount: Number(get("amount").value || 0),
          description: get("description").value.trim(),
          imageUrl: get("imageUrl").value.trim(),
          available: get("available").checked,
        };
      });
      const result = await api("/api/admin/loyalty/settings", {
        method: "PUT",
        body: JSON.stringify({
          starUnitAmount: Number(document.getElementById("loyalty-star-unit").value),
          expirationMonths: Number(document.getElementById("loyalty-expiration-months").value),
          mugRequiredStars: Number(document.getElementById("loyalty-mug-stars").value),
          mugProductionCost: Number(document.getElementById("loyalty-mug-cost").value),
          rewards,
        }),
      });
      loyaltyAdminSettings = result.settings;
      renderLoyaltyRewardSettings(result.settings.rewards);
      loyaltySettingsMessage.textContent = "Settings saved. Updated rules apply to future earning batches only.";
      await loadLoyaltyReport();
    } catch (error) {
      loyaltySettingsMessage.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById("loyalty-reward-settings").addEventListener("click", (event) => {
    const button = event.target.closest(".remove-loyalty-reward");
    if (!button) return;
    const reward = loyaltyAdminSettings.rewards[Number(button.dataset.index)];
    loyaltyAdminSettings.rewards.splice(Number(button.dataset.index), 1);
    renderLoyaltyRewardSettings(loyaltyAdminSettings.rewards);
    if (reward) loyaltySettingsMessage.textContent = `${reward.name} removed from the pending settings. Save to apply.`;
  });
  document.getElementById("loyalty-add-reward").addEventListener("click", () => {
    if (!loyaltyAdminSettings) return;
    loyaltyAdminSettings.rewards.push({
      id: `reward-${loyaltyRequestKey().replaceAll("-", "").slice(0, 20)}`,
      type: "discount",
      stars: 20,
      amount: 20,
      name: "New reward",
      description: "Describe this reward.",
      imageUrl: "",
      available: false,
    });
    renderLoyaltyRewardSettings(loyaltyAdminSettings.rewards);
  });
  loyaltyAdminMembers.addEventListener("click", async (event) => {
    const button = event.target.closest(".save-loyalty-fulfillment");
    if (!button) return;
    const select = loyaltyAdminMembers.querySelector(`.loyalty-fulfillment-select[data-redemption-id="${button.dataset.redemptionId}"]`);
    button.disabled = true;
    try {
      await api(`/api/admin/loyalty/redemptions/${encodeURIComponent(button.dataset.redemptionId)}`, {
        method: "PATCH",
        body: JSON.stringify({ fulfillmentStatus: select.value }),
      });
      await Promise.all([loadLoyaltyAdminMembers(), loadLoyaltyReport()]);
      loyaltyAdminMessage.textContent = "Mug claim fulfillment updated.";
    } catch (error) {
      loyaltyAdminMessage.textContent = error.message;
      button.disabled = false;
    }
  });
  document.getElementById("order-confirmation-close").addEventListener("click", () => {
    orderConfirmationDialog.close();
    checkoutForm.reset();
    window.location.hash = "orders";
    document.getElementById("menu").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  copyReceiptButton.addEventListener("click", () => {
    copyCompletedOrderReceipt();
  });

  sendReceiptMessengerButton.addEventListener("click", () => {
    messengerDirectLink.href = currentPaymentConfig?.messengerUrl || SUAREZ_MESSENGER_URL;
    messengerDirectLink.click();
    copyCompletedOrderReceipt();
  });

  guestLookupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    guestLookupMessage.textContent = "";
    guestLookupMessage.classList.remove("error-message");
    guestOrderResult.innerHTML = "";
    const reference = document.getElementById("guest-order-reference").value.trim();
    try {
      const result = await api(`/api/orders/lookup?reference=${encodeURIComponent(reference)}`);
      lastGuestOrder = result.order;
      lastGuestTrackingToken = null;
      renderGuestOrder(result.order);
    } catch (error) {
      lastGuestOrder = null;
      guestLookupMessage.textContent = error.message;
      guestLookupMessage.classList.add("error-message");
    }
  });

  function handleReorder(event) {
    const button = event.target.closest(".order-again, .print-order-receipt");
    if (!button) return;
    const order = customerOrdersCache.find((candidate) => candidate.id === button.dataset.orderId)
      || (lastGuestOrder?.id === button.dataset.orderId ? lastGuestOrder : null);
    if (!order) return;
    if (button.classList.contains("print-order-receipt")) printReceipt(order);
    else reorder(order);
  }
  customerOrders.addEventListener("click", handleReorder);
  guestOrderResult.addEventListener("click", handleReorder);

  registerToggle.addEventListener("click", () => {
    isRegistering = !isRegistering;
    registerToggle.textContent = isRegistering
      ? "Already have an account? Sign in"
      : "New here? Create a customer account";
    setAuthRole("customer");
  });
  accountButton.addEventListener("click", () => openAuth("customer", false));

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authMessage.textContent = "";
    const form = new FormData(authForm);
    const payload = authRole === "admin"
      ? { role: "admin", username: form.get("username"), password: form.get("password") }
      : isRegistering
        ? {
          name: form.get("name"),
          mobileNumber: form.get("mobileNumber"),
          email: form.get("email"),
          password: form.get("password"),
        }
        : { role: "customer", email: form.get("email"), password: form.get("password") };

    try {
      const result = await api(
        isRegistering && authRole === "customer" ? "/api/auth/register" : "/api/auth/login",
        { method: "POST", body: JSON.stringify(payload) },
      );
      adminOrderSnapshot = null;
      customerOrderSnapshot = null;
      currentUser = result.user;
      updateAccountDisplay();
      window.location.hash = "orders";
      showStoreMessage(`Welcome, ${currentUser.name}.`);
    } catch (error) {
      authMessage.textContent = error.message;
    }
  });

  logoutButton.addEventListener("click", async () => {
    try {
      await api("/api/auth/logout", { method: "POST", body: "{}" });
      adminOrderSnapshot = null;
      customerOrderSnapshot = null;
      currentUser = null;
      updateAccountDisplay();
      showStoreMessage("You have signed out.");
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });

  menuGrid.addEventListener("click", (event) => {
    const button = event.target.closest(".add-to-cart");
    if (!button) return;
    const item = menu.find((candidate) => candidate.id === button.dataset.itemId);
    if (!item) return;
    if (item.customizable) openCustomization(item);
    else {
      const card = button.closest(".menu-card");
      const selectedVariant = card?.querySelector("[data-variant-select]")?.value;
      addToCart(item.id, { variant: selectedVariant });
    }
  });

  menuGrid.addEventListener("change", (event) => {
    const select = event.target.closest("[data-variant-select]");
    if (!select) return;
    const card = select.closest(".menu-card");
    const item = menu.find((candidate) => candidate.id === card?.dataset.itemId);
    const selected = item?.variants?.find((variant) => variant.id === select.value);
    if (selected) card.querySelector("[data-menu-price]").textContent = money(selected.price);
  });

  menuCategorySelect.addEventListener("change", () =>
    renderAdminCategories(menuCategorySelect.value),
  );

  menuCategories.addEventListener("click", (event) => {
    const button = event.target.closest(".menu-category-button");
    if (!button || button.dataset.category === selectedCategory) return;
    selectedCategory = button.dataset.category;
    selectedSubcategory = "All items";
    renderMenu();
  });

  menuGrid.addEventListener("click", (event) => {
    const button = event.target.closest(".menu-subcategory-button");
    if (!button || button.dataset.subcategory === selectedSubcategory) return;
    selectedSubcategory = button.dataset.subcategory;
    renderMenu();
  });

  cartItems.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;
    const key = button.dataset.cartKey;
    const entry = cart.get(key);
    if (!entry) return;
    if (button.dataset.cartAction === "increase" && entry.quantity < 20) {
      entry.quantity += 1;
    } else if (entry.quantity <= 1) {
      cart.delete(key);
    } else {
      entry.quantity -= 1;
    }
    renderCart();
  });

  cartToggle.addEventListener("click", () => setCartDrawer(true, true));
  document.getElementById("cart-close").addEventListener("click", () => setCartDrawer(false));
  document.getElementById("customization-add").addEventListener("click", () => {
    if (!currentProduct) return;
    const quantity = Number(document.getElementById("customization-quantity").value);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      showStoreMessage("Choose a quantity from 1 to 20.", true);
      return;
    }
    const options = {
      size: document.getElementById("drink-size").value,
      temperature: document.getElementById("drink-temperature").value,
      milk: document.getElementById("drink-milk").value,
      sugar: document.getElementById("drink-sugar").value,
      addons: [...document.querySelectorAll("[data-addon-option]:checked")].map((input) => input.value),
    };
    addToCart(currentProduct.id, options, quantity);
    productDialog.close();
  });
  document.getElementById("product-dialog-close").addEventListener("click", () => productDialog.close());

  checkoutStart.addEventListener("click", async () => {
    checkoutMessage.textContent = "";
    if (!selectedOrderMode) {
      await showOrderModeDialog();
      return;
    }
    try {
      currentPaymentConfig = await refreshStorefrontConfig();
      if (selectedOrderMode === "delivery" && !deliveryEnabled) {
        selectedOrderMode = null;
        sessionStorage.removeItem("orderMode");
        await showOrderModeDialog();
        return;
      }
      document.getElementById("gcash-merchant-display").textContent = currentPaymentConfig.merchantName;
      document.getElementById("gcash-number-display").textContent = currentPaymentConfig.merchantNumber || "Not configured";
      const qr = document.getElementById("checkout-gcash-qr");
      qr.src = currentPaymentConfig.qrImageUrl || "";
      qr.hidden = !currentPaymentConfig.qrImageUrl;
      document.getElementById("gcash-config-message").textContent = currentPaymentConfig.configured
        ? "Scan the shop's QR code or pay to the number above, then enter your GCash reference."
        : "GCash is not configured. You can still choose cash for dine-in or takeout.";
      document.getElementById("checkout-order-mode").textContent = orderModeLabels[selectedOrderMode];
      deliveryFields.hidden = selectedOrderMode !== "delivery";
      document.getElementById("cash-payment-option").hidden = selectedOrderMode === "delivery";
      if (selectedOrderMode === "delivery") {
        document.querySelector('input[name="paymentMethod"][value="gcash"]').checked = true;
      }
      updatePaymentMethodUI();
      renderCheckoutBreakdown();
      checkoutButton.disabled = cart.size === 0 ||
        (selectedPaymentMethod() === "gcash" && !currentPaymentConfig.configured) ||
        (selectedOrderMode === "delivery" && !currentDeliveryRate());
      renderCart();
      setCartDrawer(false);
      paymentDialog.showModal();
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });
  document.getElementById("payment-close").addEventListener("click", () => paymentDialog.close());
  document.getElementById("change-order-mode").addEventListener("click", async () => {
    paymentDialog.close();
    try {
      await showOrderModeDialog();
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });
  document.getElementById("cart-change-order-mode").addEventListener("click", () => {
    showOrderModeDialog().catch((error) => showStoreMessage(error.message, true));
  });
  orderModeDialog.querySelectorAll("[data-order-mode]").forEach((button) => {
    button.addEventListener("click", () => chooseOrderMode(button.dataset.orderMode));
  });
  function selectedPaymentMethod() {
    return document.querySelector('input[name="paymentMethod"]:checked')?.value || "gcash";
  }
  function updatePaymentMethodUI() {
    const isGcash = selectedPaymentMethod() === "gcash";
    document.querySelector(".payment-instructions").hidden = !isGcash;
    document.getElementById("gcash-reference-label").hidden = !isGcash;
    document.getElementById("gcash-reference").hidden = !isGcash;
    document.getElementById("gcash-reference").required = isGcash;
    document.getElementById("receipt-upload-label").hidden = !isGcash;
    receiptUpload.hidden = !isGcash;
    document.getElementById("receipt-preview").hidden = !isGcash || !receiptPreview.src;
    checkoutButton.textContent = isGcash ? "Submit GCash payment" : "Place cash order";
    checkoutHelp.textContent = isGcash
      ? "Your order will be saved as Pending Verification until the shop confirms payment."
      : "Pay in cash at the counter when you receive your order.";
    const canSubmit = cart.size > 0 && selectedOrderMode &&
      (!isGcash || currentPaymentConfig?.configured) &&
      (selectedOrderMode !== "delivery" ||
        (Boolean(currentDeliveryRate()) && deliveryDetailsValid()));
    checkoutButton.disabled = !canSubmit || placingOrder;
  }
  document.querySelectorAll('input[name="paymentMethod"]').forEach((input) => {
    input.addEventListener("change", () => {
      updatePaymentMethodUI();
      renderCheckoutBreakdown();
    });
  });
  deliveryDistance.addEventListener("input", () => {
    const distance = Number(deliveryDistance.value);
    deliveryDistanceSource = Number.isFinite(distance) && distance > 0
      ? "Manual KM entry"
      : "";
    if (deliveryDistanceSource && deliveryAddress.value.trim()) {
      calculatedDestination = deliveryAddress.value.trim();
      deliveryDistanceMessage.classList.remove("error-message");
      deliveryDistanceMessage.textContent = "Using manually entered one-way KM distance.";
    } else if (!deliveryDistance.value) {
      deliveryDistanceMessage.textContent = "";
    }
    renderCart();
    renderCheckoutBreakdown();
    updatePaymentMethodUI();
  });
  deliveryAddress.addEventListener("input", () => {
    checkoutMessage.textContent = "";
    const address = deliveryAddress.value.trim();
    if (address) setDeliveryMapsLink(address);
    else deliveryMapsLink.hidden = true;
    if (calculatedDestination && deliveryAddress.value.trim() !== calculatedDestination) {
      calculatedDestination = "";
      deliveryDistance.value = "";
      deliveryDistanceSource = "";
      deliveryDistanceMessage.textContent = "Address changed. Recalculate the route distance.";
      renderCart();
      renderCheckoutBreakdown();
    }
    updatePaymentMethodUI();
  });

  function setDeliveryMapsLink(destination) {
    const directions = new URL("https://www.google.com/maps/dir/");
    directions.searchParams.set("api", "1");
    directions.searchParams.set("origin", "Suarez Farms, Naujan, Oriental Mindoro 5204, Philippines");
    directions.searchParams.set("destination", destination);
    directions.searchParams.set("travelmode", "driving");
    deliveryMapsLink.href = directions.toString();
    deliveryMapsLink.hidden = false;
  }

  function deliveryDistanceCacheKey(destination) {
    return destination.address
      ? `address:${destination.address.trim().toLowerCase().replace(/\s+/g, " ")}`
      : `coordinates:${Number(destination.latitude).toFixed(6)},${Number(destination.longitude).toFixed(6)}`;
  }

  function applyDeliveryRouteResult(result) {
    deliveryDistance.value = result.distanceKm.toFixed(2);
    deliveryDistanceSource = result.source || "Automatic route lookup";
    deliveryDistanceMessage.textContent = result.message
      ? `${result.message} One-way distance: ${result.distanceText}.`
      : `${deliveryDistanceSource} driving distance: ${result.distanceText}.`;
    deliveryDistanceMessage.classList.remove("error-message");
    renderCart();
    renderCheckoutBreakdown();
    updatePaymentMethodUI();
  }

  async function lookupDeliveryDistance(destination) {
    if (!destination) {
      deliveryDistanceMessage.textContent = "Enter your delivery address first.";
      deliveryDistanceMessage.classList.add("error-message");
      return;
    }
    calculatedDestination = deliveryAddress.value.trim();
    const mapDestination = destination.address ||
      `${destination.latitude},${destination.longitude}`;
    setDeliveryMapsLink(mapDestination);
    const lookupAddress = deliveryAddress.value.trim();
    const cacheKey = deliveryDistanceCacheKey(destination);
    const cachedResult = deliveryDistanceCache.get(cacheKey);
    if (cachedResult) {
      applyDeliveryRouteResult(cachedResult);
      return;
    }
    const calculateButton = document.getElementById("calculate-delivery-distance");
    const locationButton = document.getElementById("use-current-location");
    calculateButton.disabled = true;
    locationButton.disabled = true;
    deliveryDistanceMessage.classList.remove("error-message");
    deliveryDistanceMessage.textContent = "Calculating the driving route from Suarez Farms…";
    try {
      const result = await api("/api/delivery-distance", {
        method: "POST",
        body: JSON.stringify(destination),
      });
      if (deliveryAddress.value.trim() !== lookupAddress) {
        deliveryDistanceMessage.textContent = "The address changed during lookup. Calculate the route again for the new address.";
        deliveryDistanceMessage.classList.add("error-message");
        return;
      }
      deliveryDistanceCache.set(cacheKey, result);
      while (deliveryDistanceCache.size > 20) {
        deliveryDistanceCache.delete(deliveryDistanceCache.keys().next().value);
      }
      applyDeliveryRouteResult(result);
    } catch (error) {
      deliveryDistanceMessage.textContent = `${error.message} You can still enter the route distance manually.`;
      deliveryDistanceMessage.classList.add("error-message");
      deliveryDistance.focus();
      updatePaymentMethodUI();
    } finally {
      calculateButton.disabled = false;
      locationButton.disabled = false;
    }
  }

  document.getElementById("calculate-delivery-distance").addEventListener("click", () => {
    const address = deliveryAddress.value.trim();
    lookupDeliveryDistance(address ? { address } : null)
      .catch((error) => {
        deliveryDistanceMessage.textContent = error.message;
        deliveryDistanceMessage.classList.add("error-message");
      });
  });

  document.getElementById("use-current-location").addEventListener("click", () => {
    if (!navigator.geolocation) {
      deliveryDistanceMessage.textContent = "This browser does not support location access. Enter your address instead.";
      deliveryDistanceMessage.classList.add("error-message");
      return;
    }
    const locationButton = document.getElementById("use-current-location");
    locationButton.disabled = true;
    deliveryDistanceMessage.classList.remove("error-message");
    deliveryDistanceMessage.textContent = "Waiting for your location permission…";
    navigator.geolocation.getCurrentPosition(async (position) => {
      const latitude = Number(position.coords.latitude.toFixed(6));
      const longitude = Number(position.coords.longitude.toFixed(6));
      const coordinates = `${latitude},${longitude}`;
      deliveryAddress.value = coordinates;
      try {
        await lookupDeliveryDistance({ latitude, longitude });
      } catch (error) {
        deliveryDistanceMessage.textContent = error.message;
        deliveryDistanceMessage.classList.add("error-message");
      } finally {
        locationButton.disabled = false;
      }
    }, (error) => {
      deliveryDistanceMessage.textContent = error.code === error.PERMISSION_DENIED
        ? "Location access was denied. Enter your address manually or allow location access in your browser."
        : "Could not read your location. Enter your address manually or try again.";
      deliveryDistanceMessage.classList.add("error-message");
      locationButton.disabled = false;
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  });
  receiptUpload.addEventListener("change", () => {
    if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    receiptPreviewUrl = null;
    const file = receiptUpload.files[0];
    if (!file) {
      receiptPreview.hidden = true;
      receiptPreview.removeAttribute("src");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      receiptUpload.value = "";
      receiptPreview.hidden = true;
      checkoutMessage.textContent = "Choose a JPG, PNG or WebP receipt image no larger than 5 MB.";
      return;
    }
    receiptPreviewUrl = URL.createObjectURL(file);
    receiptPreview.src = receiptPreviewUrl;
    receiptPreview.hidden = false;
    checkoutMessage.textContent = "";
  });

  async function placeCustomerOrder() {
    if (placingOrder) return;
    if (currentUser?.role === "admin") {
      checkoutMessage.textContent = "Sign out of the admin account before placing a customer order.";
      return;
    }
    const paymentMethod = selectedPaymentMethod();
    if (!selectedOrderMode) {
      checkoutMessage.textContent = "Choose an order type before placing your order.";
      return;
    }
    if (selectedOrderMode === "reserve_table" && !selectedTableId) {
      checkoutMessage.textContent = "Choose an available table before placing your reservation.";
      return;
    }
    if (selectedOrderMode === "delivery" && !deliveryEnabled) {
      checkoutMessage.textContent = "Delivery is currently unavailable because no rider is available.";
      return;
    }
    if (selectedOrderMode === "delivery" && !currentDeliveryRate()) {
      checkoutMessage.textContent = "Delivery orders are available from 9:00 AM to 9:00 PM.";
      return;
    }
    if (paymentMethod === "gcash" && !currentPaymentConfig?.configured) {
      checkoutMessage.textContent = "GCash details are not configured. Please contact the shop.";
      return;
    }
    if (selectedOrderMode === "delivery" &&
      (!deliveryAddress.value.trim() || !Number.isFinite(Number(deliveryDistance.value)) ||
        Number(deliveryDistance.value) < 0.1 || Number(deliveryDistance.value) > 100)) {
      checkoutMessage.textContent = "Enter a delivery address and a one-way distance from 0.1 to 100 KM.";
      return;
    }

    const receiptFile = paymentMethod === "gcash" ? receiptUpload.files[0] : null;
    if (receiptFile && receiptFile.size > 5 * 1024 * 1024) {
      checkoutMessage.textContent = "Receipt images must be no larger than 5 MB.";
      return;
    }
    const items = [...cart.values()].map(({ id, quantity, options }) => ({ id, quantity, options }));
    const payload = {
      items,
      orderMode: selectedOrderMode,
      paymentMethod,
      notes: document.getElementById("order-notes").value.trim(),
    };
    if (selectedOrderMode === "reserve_table") payload.tableId = selectedTableId;
    if (paymentMethod === "gcash") {
      payload.gcashReference = document.getElementById("gcash-reference").value.trim();
    }
    if (loyaltyDiscountSelect.value) {
      payload.rewardRedemptionId = loyaltyDiscountSelect.value;
    }
    if (selectedOrderMode === "delivery") {
      payload.deliveryAddress = deliveryAddress.value.trim();
      payload.distanceKm = Number(deliveryDistance.value);
      payload.distanceSource = deliveryDistanceSource || "Manual KM entry";
    }
    if (!currentUser) {
      payload.customerName = document.getElementById("guest-customer-name").value.trim();
      payload.customerEmail = document.getElementById("guest-customer-email").value.trim();
    }
    placingOrder = true;
    checkoutButton.disabled = true;
    checkoutButton.textContent = paymentMethod === "gcash" ? "Submitting payment..." : "Placing order...";
    try {
      if (receiptFile) payload.receiptImage = await uploadImageFile(receiptFile, "receipt");
      const result = await api("/api/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!currentUser) {
        lastGuestOrder = result.order;
        lastGuestTrackingToken = result.trackingToken || null;
        if (result.order.gcashReference) {
          document.getElementById("guest-order-reference").value = result.order.gcashReference;
        }
        renderGuestOrder(result.order);
      }
      showNotification(`Your order #${result.order.id} was placed successfully.`, "success");
      cart.clear();
      checkoutForm.reset();
      loyaltyDiscountSelect.value = "";
      if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
      receiptPreviewUrl = null;
      receiptPreview.hidden = true;
      receiptPreview.removeAttribute("src");
      renderCart();
      paymentDialog.close();
      const statusText = paymentMethod === "gcash" ? "Pending Verification" : "Pay at counter";
      const receiptItems = result.order.items.map((item) => {
        const choices = orderItemChoices(item);
        return `<li><span>${escapeHtml(item.name)}${choices.length ? `<small>${escapeHtml(choices.join(" · "))}</small>` : ""} × ${item.quantity}</span><strong>${money(item.unitPrice * item.quantity)}</strong></li>`;
      }).join("");
      digitalReceipt.innerHTML = `
        <p><span>Order ID</span><strong>#${escapeHtml(result.order.id)}</strong></p>
        <p><span>Order type</span><strong>${escapeHtml(orderModeLabels[result.order.orderMode])}</strong></p>
        ${result.order.notes ? `<p><span>Notes</span><strong>${escapeHtml(result.order.notes)}</strong></p>` : ""}
        ${paymentMethod === "gcash" ? `<p><span>GCash reference</span><strong>${escapeHtml(result.order.gcashReference)}</strong></p>` : ""}
        <p><span>Status</span><strong>${statusText}</strong></p>
        <ul>${receiptItems}</ul>
        ${result.order.packaging ? `<p><span>Utensils</span><strong>${money(result.order.packaging.utensilsFee)}</strong></p><p><span>Meal boxes × ${result.order.packaging.mealBoxCount}</span><strong>${money(result.order.packaging.mealBoxFee)}</strong></p>${result.order.packaging.paperBag ? "<p><span>Packaging</span><strong>Paper bag included</strong></p>" : ""}` : ""}
        ${result.order.orderMode === "delivery" ? `<p><span>Delivery distance</span><strong>${Number(result.order.distanceKm).toFixed(2)} KM one way</strong></p><p><span>Distance source</span><strong>${escapeHtml(result.order.distanceSource || "Manual KM entry")}</strong></p><p><span>Delivery fee</span><strong>${money(result.order.deliveryFee)}</strong></p>` : ""}
        ${result.order.loyaltyDiscountAmount ? `<p><span>Carabao Stars discount</span><strong>−${money(result.order.loyaltyDiscountAmount)}</strong></p>` : ""}
        <p class="order-total"><span>${paymentMethod === "gcash" ? "Total paid" : "Total due"}</span><strong>${money(result.order.total)}</strong></p>
      `;
      orderConfirmationMessage.textContent = paymentMethod === "gcash"
        ? "Thank you. Your order is saved and the shop will verify your GCash payment."
        : "Thank you. Your order is saved. Please pay in cash at the counter.";
      completedOrderReceiptText = formatMessengerReceipt(result.order);
      messengerReceiptPreview.value = completedOrderReceiptText;
      messengerReceiptFeedback.textContent = "";
      orderConfirmationDialog.showModal();
      if (currentUser?.role === "customer") {
        if (customerOrderSnapshot) {
          customerOrderSnapshot.set(result.order.id, orderSignature(result.order));
        }
        loadCustomerOrders().catch((error) =>
          showStoreMessage(`Order #${result.order.id} was placed, but order history could not be refreshed: ${error.message}`, true));
        loadCustomerLoyalty().catch((error) =>
          showStoreMessage(`Order #${result.order.id} was placed, but loyalty balance could not be refreshed: ${error.message}`, true));
      }
    } catch (error) {
      checkoutMessage.textContent = error.message;
      showNotification(`Order could not be completed: ${error.message}`, "error");
    } finally {
      placingOrder = false;
      checkoutButton.textContent = selectedPaymentMethod() === "gcash" ? "Submit GCash payment" : "Place cash order";
      updatePaymentMethodUI();
    }
  }

  checkoutForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await placeCustomerOrder();
  });

  menuForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("menu-item-id").value;
    const selectedPhoto = menuPhotoInput.files[0];
    if (selectedPhoto && selectedPhoto.size > 5 * 1024 * 1024) {
      showStoreMessage("Menu photos must be no larger than 5 MB.", true);
      return;
    }
    let category = menuCategorySelect.value;
    try {
      if (category === "__new__") {
        const categoryResult = await api("/api/admin/categories", {
          method: "POST",
          body: JSON.stringify({ name: newCategoryInput.value.trim() }),
        });
        category = categoryResult.category;
        if (!adminCategories.some((existing) =>
          existing.toLocaleLowerCase() === category.toLocaleLowerCase(),
        )) {
          adminCategories.push(category);
        }
        renderAdminCategories(category);
      }
      const name = document.getElementById("menu-name").value.trim();
      const payload = {
        name,
        category,
        subcategory: document.getElementById("menu-subcategory").value.trim(),
        description: document.getElementById("menu-description").value.trim(),
        photoAltText: document.getElementById("menu-photo-alt-text").value.trim() || name,
        price: Number(document.getElementById("menu-price").value),
        available: document.getElementById("menu-available").checked,
        removePhoto: removeMenuPhoto.checked,
      };
      if (selectedPhoto) {
        payload.photo = await uploadImageFile(selectedPhoto, "menu-photo");
        payload.removePhoto = false;
      }
      await api(id ? `/api/admin/menu/${id}` : "/api/admin/menu", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      resetMenuForm();
      await Promise.all([loadAdminData(), loadMenu()]);
      showStoreMessage(id ? "Menu item updated." : "Menu item added.");
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });

  document.getElementById("cancel-menu-edit").addEventListener("click", () => {
    resetMenuForm();
  });

  function resetMenuForm() {
    menuForm.reset();
    renderAdminCategories();
    existingPhotoUrl = null;
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = null;
    menuPhotoPreview.hidden = true;
    menuPhotoPreview.removeAttribute("src");
    menuPhotoPlaceholder.hidden = false;
    removePhotoLabel.hidden = true;
    document.getElementById("menu-item-id").value = "";
    document.getElementById("menu-available").checked = true;
    document.getElementById("menu-form-title").textContent = "Add a menu item";
    document.getElementById("cancel-menu-edit").hidden = true;
  }

  menuPhotoInput.addEventListener("change", () => {
    const selectedPhoto = menuPhotoInput.files[0];
    if (!selectedPhoto) {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      photoPreviewUrl = null;
      menuPhotoPreview.src = existingPhotoUrl || "";
      menuPhotoPreview.hidden = !existingPhotoUrl;
      menuPhotoPlaceholder.hidden = Boolean(existingPhotoUrl);
      return;
    }
    if (selectedPhoto.size > 5 * 1024 * 1024) {
      menuPhotoInput.value = "";
      showStoreMessage("Menu photos must be no larger than 5 MB.", true);
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = URL.createObjectURL(selectedPhoto);
    menuPhotoPreview.src = photoPreviewUrl;
    menuPhotoPreview.hidden = false;
    menuPhotoPlaceholder.hidden = true;
    removeMenuPhoto.checked = false;
  });

  removeMenuPhoto.addEventListener("change", () => {
    if (removeMenuPhoto.checked) {
      menuPhotoInput.value = "";
      menuPhotoPreview.hidden = true;
      menuPhotoPlaceholder.hidden = false;
    } else if (existingPhotoUrl) {
      menuPhotoPreview.src = existingPhotoUrl;
      menuPhotoPreview.hidden = false;
      menuPhotoPlaceholder.hidden = true;
    }
  });

  adminMenuList.addEventListener("click", async (event) => {
    const editButton = event.target.closest(".edit-menu-item");
    const deleteButton = event.target.closest(".delete-menu-item");
    if (!editButton && !deleteButton) return;
    const items = JSON.parse(adminMenuList.dataset.items || "[]");
    const item = items.find((candidate) =>
      candidate.id === (editButton || deleteButton).dataset.itemId,
    );
    if (!item) return;

    if (editButton) {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      photoPreviewUrl = null;
      menuPhotoInput.value = "";
      document.getElementById("menu-item-id").value = item.id;
      document.getElementById("menu-name").value = item.name;
      renderAdminCategories(item.category || "Other");
      document.getElementById("menu-subcategory").value = item.subcategory || "";
      document.getElementById("menu-description").value = item.description;
      document.getElementById("menu-photo-alt-text").value = item.photoAltText || item.name;
      document.getElementById("menu-price").value = item.price;
      document.getElementById("menu-available").checked = item.available;
      existingPhotoUrl = item.photoUrl;
      menuPhotoPreview.src = item.photoUrl || "";
      menuPhotoPreview.hidden = !item.photoUrl;
      menuPhotoPlaceholder.hidden = Boolean(item.photoUrl);
      removePhotoLabel.hidden = !item.photoUrl;
      removeMenuPhoto.checked = false;
      document.getElementById("menu-form-title").textContent = "Edit menu item";
      document.getElementById("cancel-menu-edit").hidden = false;
      document.getElementById("menu-form-title").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (!window.confirm(`Delete "${item.name}" from the menu?`)) return;
    try {
      await api(`/api/admin/menu/${item.id}`, { method: "DELETE" });
      await Promise.all([loadAdminData(), loadMenu()]);
      showStoreMessage("Menu item deleted.");
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });

  adminOrders.addEventListener("click", async (event) => {
    const verifyButton = event.target.closest(".verify-order");
    const rejectButton = event.target.closest(".reject-order");
    const markPaidButton = event.target.closest(".mark-order-paid");
    const statusButton = event.target.closest(".save-order-status");
    const refundButton = event.target.closest(".refund-order");
    if (!statusButton && !verifyButton && !rejectButton && !markPaidButton && !refundButton) return;

    const button = statusButton || verifyButton || rejectButton || markPaidButton || refundButton;
    const orderId = button.dataset.orderId;
    if (refundButton) {
      const amount = window.prompt("Eligible food and beverage refund amount in pesos:");
      if (amount === null) return;
      const reason = window.prompt("Required refund reason:");
      if (reason === null) return;
      try {
        await api(`/api/admin/orders/${orderId}/refund`, {
          method: "POST",
          body: JSON.stringify({
            amount: Number(amount),
            reason: reason.trim(),
            transactionKey: loyaltyRequestKey(),
          }),
        });
        await loadAdminData();
        showStoreMessage("Refund recorded and corresponding loyalty Stars adjusted.");
      } catch (error) {
        showStoreMessage(error.message, true);
      }
      return;
    }
    const payload = verifyButton
      ? { action: "verify" }
      : rejectButton
        ? { action: "reject" }
        : markPaidButton
          ? { action: "mark_paid" }
        : { status: document.getElementById(`status-${orderId}`).value };
    try {
      await api(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await loadAdminData();
      showStoreMessage(verifyButton ? "Payment verified. Order moved to Preparing." : rejectButton ? "Payment rejected and order cancelled." : markPaidButton ? "Counter payment marked as paid." : "Order status updated.");
    } catch (error) {
      showStoreMessage(error.message, true);
      showNotification(`Could not update order #${orderId}: ${error.message}`, "error");
    }
  });

  const scheduleAdminFilter = () => {
    window.clearTimeout(adminOrderFilterTimer);
    adminOrderFilterTimer = window.setTimeout(() => {
      loadAdminOrders().catch((error) => showStoreMessage(error.message, true));
    }, 250);
  };
  document.getElementById("admin-order-search").addEventListener("input", scheduleAdminFilter);
  document.getElementById("admin-order-status-filter").addEventListener("change", scheduleAdminFilter);
  document.getElementById("admin-payment-filter").addEventListener("change", scheduleAdminFilter);

  gcashQrUpload.addEventListener("change", () => {
    if (gcashQrPreviewUrl) URL.revokeObjectURL(gcashQrPreviewUrl);
    gcashQrPreviewUrl = null;
    const file = gcashQrUpload.files[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      gcashQrUpload.value = "";
      showStoreMessage("Choose a JPG, PNG or WebP QR image no larger than 5 MB.", true);
      return;
    }
    gcashQrPreviewUrl = URL.createObjectURL(file);
    gcashQrPreview.src = gcashQrPreviewUrl;
    gcashQrPreview.hidden = false;
  });

  gcashSettingsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const file = gcashQrUpload.files[0];
    const payload = {
      merchantName: document.getElementById("gcash-merchant-name").value.trim(),
      merchantNumber: document.getElementById("gcash-merchant-number").value.trim(),
    };
    try {
      if (file) payload.qrImage = await uploadImageFile(file, "payment-qr");
      const config = await api("/api/admin/settings/gcash", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      currentPaymentConfig = config;
      gcashQrUpload.value = "";
      if (gcashQrPreviewUrl) URL.revokeObjectURL(gcashQrPreviewUrl);
      gcashQrPreviewUrl = null;
      gcashQrPreview.src = config.qrImageUrl || "";
      gcashQrPreview.hidden = !config.qrImageUrl;
      renderCart();
      const settingsMessage = document.getElementById("gcash-settings-message");
      settingsMessage.classList.remove("error-message");
      settingsMessage.textContent = config.configured
        ? "GCash payment details saved."
        : "Merchant name saved. Add a valid number and QR code to enable checkout.";
    } catch (error) {
      document.getElementById("gcash-settings-message").textContent = error.message;
      document.getElementById("gcash-settings-message").classList.add("error-message");
    }
  });

  riderAvailabilityToggle.addEventListener("change", async () => {
    const requestedAvailability = riderAvailabilityToggle.checked;
    const message = document.getElementById("rider-availability-message");
    try {
      const result = await api("/api/admin/settings/order", {
        method: "PUT",
        body: JSON.stringify({ deliveryEnabled: requestedAvailability }),
      });
      deliveryEnabled = result.deliveryEnabled;
      message.classList.remove("error-message");
      message.textContent = deliveryEnabled
        ? "Delivery is now available to customers."
        : "Delivery is now unavailable to customers.";
      if (!deliveryEnabled && selectedOrderMode === "delivery") {
        selectedOrderMode = null;
        sessionStorage.removeItem("orderMode");
      }
    } catch (error) {
      riderAvailabilityToggle.checked = !requestedAvailability;
      message.textContent = error.message;
      message.classList.add("error-message");
    }
  });

  let adminTablesCache = [];

  async function loadAdminTables() {
    try {
      const result = await api("/api/admin/tables");
      adminTablesCache = result.tables || [];
      renderAdminTables();
    } catch (error) {
      document.getElementById("table-admin-message").textContent = error.message;
    }
  }

  function renderAdminTables() {
    const list = document.getElementById("admin-table-list");
    list.innerHTML = adminTablesCache.map((table) => `
      <article class="admin-table-row">
        <strong>${escapeHtml(table.name)}</strong>
        <label class="checkbox-label">
          <input type="checkbox" data-table-toggle="${escapeHtml(table.id)}" ${table.available ? "checked" : ""} />
          Available
        </label>
        <button class="danger-btn" type="button" data-table-remove="${escapeHtml(table.id)}">Remove</button>
      </article>
    `).join("");
  }

  async function saveAdminTables(tables) {
    const message = document.getElementById("table-admin-message");
    try {
      const result = await api("/api/admin/tables", {
        method: "PUT",
        body: JSON.stringify({ tables }),
      });
      adminTablesCache = result.tables;
      renderAdminTables();
      message.classList.remove("error-message");
      message.textContent = "Tables updated.";
    } catch (error) {
      message.textContent = error.message;
      message.classList.add("error-message");
    }
  }

  document.getElementById("table-add-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("table-name");
    const name = input.value.trim();
    if (!name) return;
    const id = `table-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    await saveAdminTables([...adminTablesCache, { id, name, available: true }]);
    input.value = "";
  });

  document.getElementById("admin-table-list").addEventListener("change", (event) => {
    const toggle = event.target.closest("[data-table-toggle]");
    if (!toggle) return;
    const tables = adminTablesCache.map((table) =>
      table.id === toggle.dataset.tableToggle
        ? { ...table, available: toggle.checked }
        : table,
    );
    saveAdminTables(tables);
  });

  document.getElementById("admin-table-list").addEventListener("click", (event) => {
    const remove = event.target.closest("[data-table-remove]");
    if (!remove) return;
    saveAdminTables(adminTablesCache.filter((table) => table.id !== remove.dataset.tableRemove));
  });

  announcementForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("announcement-message");
    const payload = {
      title: document.getElementById("announcement-title").value.trim(),
      content: document.getElementById("announcement-content").value.trim(),
      active: document.getElementById("announcement-active").checked,
    };
    try {
      await api(currentAnnouncementId
        ? `/api/admin/announcements/${currentAnnouncementId}`
        : "/api/admin/announcements", {
        method: currentAnnouncementId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      announcementForm.reset();
      currentAnnouncementId = null;
      document.getElementById("announcement-active").checked = true;
      document.getElementById("cancel-announcement-edit").hidden = true;
      message.classList.remove("error-message");
      message.textContent = "Announcement saved.";
      const result = await api("/api/admin/announcements");
      adminAnnouncements = result.announcements;
      renderAdminAnnouncements();
      loadLandingAnnouncements().catch((error) => showStoreMessage(error.message, true));
    } catch (error) {
      message.textContent = error.message;
      message.classList.add("error-message");
    }
  });

  document.getElementById("cancel-announcement-edit").addEventListener("click", () => {
    announcementForm.reset();
    currentAnnouncementId = null;
    document.getElementById("announcement-active").checked = true;
    document.getElementById("cancel-announcement-edit").hidden = true;
    document.getElementById("announcement-message").textContent = "";
  });

  adminAnnouncementList.addEventListener("click", async (event) => {
    const editButton = event.target.closest(".edit-announcement");
    const deleteButton = event.target.closest(".delete-announcement");
    if (!editButton && !deleteButton) return;
    const announcement = adminAnnouncements.find((entry) =>
      entry.id === (editButton || deleteButton).dataset.announcementId,
    );
    if (!announcement) return;
    if (editButton) {
      currentAnnouncementId = announcement.id;
      document.getElementById("announcement-title").value = announcement.title;
      document.getElementById("announcement-content").value = announcement.content;
      document.getElementById("announcement-active").checked = announcement.active;
      document.getElementById("cancel-announcement-edit").hidden = false;
      document.getElementById("announcement-title").focus();
      return;
    }
    if (!window.confirm(`Delete "${announcement.title}"?`)) return;
    try {
      await api(`/api/admin/announcements/${announcement.id}`, { method: "DELETE" });
      adminAnnouncements = adminAnnouncements.filter((entry) => entry.id !== announcement.id);
      renderAdminAnnouncements();
      await loadLandingAnnouncements();
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });

  async function loadLandingAnnouncements() {
    const result = await api("/api/announcements");
    renderLandingAnnouncements(result.announcements);
  }

  specialItemForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("special-item-message");
    const startsAtValue = document.getElementById("special-item-starts-at").value;
    const payload = {
      name: document.getElementById("special-item-name").value.trim(),
      description: document.getElementById("special-item-description").value.trim(),
      price: Number(document.getElementById("special-item-price").value),
      startsAt: startsAtValue ? new Date(startsAtValue).toISOString() : "",
      active: document.getElementById("special-item-active").checked,
    };
    try {
      await api(currentSpecialItemId
        ? `/api/admin/special-items/${currentSpecialItemId}`
        : "/api/admin/special-items", {
        method: currentSpecialItemId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      specialItemForm.reset();
      currentSpecialItemId = null;
      document.getElementById("special-item-active").checked = true;
      document.getElementById("cancel-special-item-edit").hidden = true;
      message.classList.remove("error-message");
      message.textContent = "Special item saved.";
      const result = await api("/api/admin/special-items");
      adminSpecialItems = result.specialItems;
      renderAdminSpecialItems();
      await loadSpecialItems();
    } catch (error) {
      message.textContent = error.message;
      message.classList.add("error-message");
    }
  });

  document.getElementById("cancel-special-item-edit").addEventListener("click", () => {
    specialItemForm.reset();
    currentSpecialItemId = null;
    document.getElementById("special-item-active").checked = true;
    document.getElementById("cancel-special-item-edit").hidden = true;
    document.getElementById("special-item-message").textContent = "";
  });

  adminSpecialItemsList.addEventListener("click", async (event) => {
    const editButton = event.target.closest(".edit-special-item");
    const deleteButton = event.target.closest(".delete-special-item");
    if (!editButton && !deleteButton) return;
    const item = adminSpecialItems.find((entry) =>
      entry.id === (editButton || deleteButton).dataset.specialItemId,
    );
    if (!item) return;
    if (editButton) {
      currentSpecialItemId = item.id;
      document.getElementById("special-item-name").value = item.name;
      document.getElementById("special-item-price").value = item.price;
      document.getElementById("special-item-description").value = item.description;
      document.getElementById("special-item-starts-at").value = localDateTimeValue(item.startsAt);
      document.getElementById("special-item-active").checked = item.active;
      document.getElementById("cancel-special-item-edit").hidden = false;
      document.getElementById("special-item-name").focus();
      return;
    }
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    try {
      await api(`/api/admin/special-items/${item.id}`, { method: "DELETE" });
      adminSpecialItems = adminSpecialItems.filter((entry) => entry.id !== item.id);
      renderAdminSpecialItems();
      await loadSpecialItems();
    } catch (error) {
      showStoreMessage(error.message, true);
    }
  });

  Promise.all([
    loadMenu(),
    refreshSession(),
    api("/api/addons").then((result) => { addons = result.addons; }),
    loadLandingAnnouncements(),
    loadSpecialItems(),
  ]).catch((error) => {
    showStoreMessage(`Ordering service unavailable: ${error.message}`, true);
  });

  window.setInterval(() => {
    loadLandingAnnouncements().catch((error) =>
      console.error(`Announcement refresh failed: ${error.message}`));
    loadSpecialItems().catch((error) =>
      console.error(`Special items refresh failed: ${error.message}`));
    if (currentUser?.role === "admin" && !adminDashboard.hidden) {
      Promise.all([loadAdminOrders(), syncAdminOrderNotifications()])
        .catch((error) => showStoreMessage(error.message, true));
    } else if (currentUser?.role === "customer") {
      loadCustomerOrders().catch((error) => showStoreMessage(error.message, true));
      loadCustomerLoyalty().catch((error) => {
        if (!error.message.includes("No Carabao Stars membership")) {
          showStoreMessage(error.message, true);
        }
      });
    }
    if (lastGuestOrder) {
      const lookupUrl = lastGuestTrackingToken
        ? `/api/orders/lookup?token=${encodeURIComponent(lastGuestTrackingToken)}`
        : lastGuestOrder.gcashReference
          ? `/api/orders/lookup?reference=${encodeURIComponent(lastGuestOrder.gcashReference)}`
          : null;
      if (!lookupUrl) return;
      api(lookupUrl)
        .then((result) => {
          if (orderSignature(lastGuestOrder) !== orderSignature(result.order)) {
            showNotification(
              `Order #${result.order.id} updated: ${orderStatusText(result.order.status)}.`,
              result.order.status === "cancelled" ? "error" : "info",
            );
          }
          lastGuestOrder = result.order;
          renderGuestOrder(result.order);
        })
        .catch((error) => showStoreMessage(error.message, true));
    }
  }, 10000);
});
