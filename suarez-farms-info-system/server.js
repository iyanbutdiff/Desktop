const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const loyaltyCore = require("./loyalty-core.js");
const MENU_DATA = require("./menu-data.js");
const {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} = require("node:crypto");

const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const DATABASE_FILE = path.join(DATA_DIR, "store.sqlite");
const MENU_PHOTO_DIR = path.join(DATA_DIR, "menu-photos");
const ORDER_RECEIPT_DIR = path.join(DATA_DIR, "order-receipts");
const PAYMENT_ASSET_DIR = path.join(DATA_DIR, "payment-assets");
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const STATE_TABLE = "suarez_farms_state";
const PUBLIC_BUCKET = "suarez-farms-public";
const PRIVATE_BUCKET = "suarez-farms-private";
const lookupAttempts = new Map();
const distanceLookupAttempts = new Map();
const localSessions = new Map();
const DELIVERY_ORIGIN_ADDRESS = "Suarez Farms, Naujan, Oriental Mindoro 5204, Philippines";
const DELIVERY_DISTANCE_SOURCES = new Set([
  "Google Maps Routes API",
  "OpenStreetMap / OSRM free routing fallback",
  "Manual KM entry",
]);
const ROUTING_USER_AGENT = "SuarezFarmsOrdering/1.0";
let nominatimQueue = Promise.resolve();
let lastNominatimRequestAt = 0;
let osrmQueue = Promise.resolve();
let lastOsrmRequestAt = 0;
let deliveryOriginCoordinatesPromise = null;
let DatabaseSync;
let database;

function loadEnvironment() {
  let file;
  try {
    file = require("node:fs").readFileSync(path.join(ROOT, ".env"), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    file = "";
  }

  for (const line of file.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match && !Object.hasOwn(process.env, match[1])) {
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
}

loadEnvironment();

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "adminsuarez";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const PORT = Number(process.env.PORT || 3000);

if (!ADMIN_PASSWORD) {
  throw new Error("Set ADMIN_PASSWORD in .env before starting the server.");
}

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}

if (ADMIN_PASSWORD === "admin") {
  console.warn("Warning: change the default admin password before deployment.");
}

const adminSalt = randomBytes(16);
const adminPasswordHash = scryptSync(ADMIN_PASSWORD, adminSalt, 64);

function jsonResponse(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

function sendError(response, statusCode, message) {
  jsonResponse(response, statusCode, { error: message });
}

async function readJson(request) {
  let body = request.body;
  if (body === undefined) {
    const chunks = [];
    let size = 0;

    for await (const chunk of request) {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) {
        const error = new Error("Request body is too large.");
        error.statusCode = 413;
        throw error;
      }
      chunks.push(chunk);
    }
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      const error = new Error("Request body must be valid JSON.");
      error.statusCode = 400;
      throw error;
    }
  } else if (typeof body === "string" || Buffer.isBuffer(body)) {
    try {
      body = JSON.parse(body.toString());
    } catch {
      const error = new Error("Request body must be valid JSON.");
      error.statusCode = 400;
      throw error;
    }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be a JSON object.");
    error.statusCode = 400;
    throw error;
  }
  return body;
}

function isSupabaseMode() {
  return Boolean(process.env.VERCEL || SUPABASE_URL || SUPABASE_SERVICE_ROLE_KEY);
}

function stateEndpoint(query = "") {
  return `/rest/v1/${STATE_TABLE}${query}`;
}

async function supabaseRequest(endpoint, options = {}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the deployment environment.");
  }
  const response = await fetch(`${SUPABASE_URL}${endpoint}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  if (!response.ok) {
    const detail = typeof payload === "string"
      ? payload
      : payload?.message || payload?.error || response.statusText;
    const error = new Error(`Supabase request failed (${response.status}): ${detail}`);
    error.statusCode = 502;
    throw error;
  }
  return payload;
}

function emptyStore() {
  return {
    users: [],
    menu: [],
    orders: [],
    announcements: [],
    specialItems: [],
    categories: [],
    addons: [
      { id: "espresso-shot", name: "Extra espresso shot", price: 25, available: true },
      { id: "oat-milk", name: "Oat milk", price: 20, available: true },
      { id: "caramel-syrup", name: "Caramel syrup", price: 15, available: true },
      { id: "vanilla-syrup", name: "Vanilla syrup", price: 15, available: true },
      { id: "whipped-cream", name: "Whipped cream", price: 20, available: true },
    ],
    settings: {
      gcash_merchant_name: process.env.GCASH_MERCHANT_NAME || "Suarez Farms",
      gcash_merchant_number: process.env.GCASH_MERCHANT_NUMBER || "",
      tables_json: JSON.stringify(Array.from({ length: 10 }, (_, index) => ({
        id: `table-${index + 1}`,
        name: `Table ${index + 1}`,
        available: true,
      }))),
    },
    sessions: [],
    menuCatalogVersion: 0,
    loyalty: {
      settings: structuredClone(loyaltyCore.DEFAULT_SETTINGS),
      members: [],
      batches: [],
      transactions: [],
      redemptions: [],
    },
  };
}

function addStoreRevision(store, revision) {
  Object.defineProperty(store, "__revision", {
    configurable: true,
    value: Number(revision),
    writable: true,
  });
  return store;
}

async function readSupabaseStore() {
  const rows = await supabaseRequest(stateEndpoint("?id=eq.main&select=revision,state"));
  if (!Array.isArray(rows) || !rows.length) {
    throw new Error("The Supabase state row is missing. Run supabase-schema.sql and supabase-loyalty.sql in the Supabase SQL Editor.");
  }
  const row = rows[0];
  if (!row.state || typeof row.state !== "object" || Array.isArray(row.state)) {
    throw new Error("The Supabase application state has an invalid structure.");
  }
  return addStoreRevision({
    ...emptyStore(),
    ...row.state,
    users: Array.isArray(row.state.users) ? row.state.users : [],
    menu: Array.isArray(row.state.menu) ? row.state.menu : [],
    orders: Array.isArray(row.state.orders) ? row.state.orders : [],
    announcements: Array.isArray(row.state.announcements) ? row.state.announcements : [],
    specialItems: Array.isArray(row.state.specialItems) ? row.state.specialItems : [],
    categories: Array.isArray(row.state.categories) ? row.state.categories : [],
    addons: Array.isArray(row.state.addons) ? row.state.addons : [],
    settings: row.state.settings && typeof row.state.settings === "object"
      ? row.state.settings
      : {},
    sessions: Array.isArray(row.state.sessions) ? row.state.sessions : [],
    loyalty: row.state.loyalty && typeof row.state.loyalty === "object"
      ? row.state.loyalty
      : emptyStore().loyalty,
  }, row.revision);
}

async function writeSupabaseStore(store) {
  const revision = store.__revision;
  if (!Number.isInteger(revision)) {
    throw new Error("Cannot save application state without its Supabase revision.");
  }
  const categoryNames = new Map();
  for (const name of [
    ...(Array.isArray(store.categories) ? store.categories : []),
    ...store.menu.map((item) => item.category || "Other"),
  ]) {
    if (typeof name === "string" && name.trim()) {
      const trimmedName = name.trim();
      categoryNames.set(trimmedName.toLocaleLowerCase(), trimmedName);
    }
  }
  store.categories = [...categoryNames.values()];
  const committed = await supabaseRequest("/rest/v1/rpc/loyalty_commit_application_state", {
    method: "POST",
    body: JSON.stringify({ p_revision: revision, p_state: store }),
  });
  if (committed !== true) return false;
  store.__revision = revision + 1;
  return true;
}

async function initializeSupabase() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.");
  }
  const rows = await supabaseRequest(stateEndpoint("?id=eq.main&select=id"));
  if (!Array.isArray(rows) || rows.length === 0) {
    await supabaseRequest(stateEndpoint("?on_conflict=id"), {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify([{ id: "main", revision: 0, state: emptyStore() }]),
    });
  }
  await readSupabaseStore();
}

async function readStore() {
  if (isSupabaseMode()) return readSupabaseStore();
  if (!database) throw new Error("The store database has not been initialized.");

  const users = database.prepare(`
    SELECT id, name, email, mobile_number, password_salt, password_hash, role, created_at,
      archived, updated_at
    FROM users
  `).all().map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    mobileNumber: user.mobile_number || "",
    passwordSalt: user.password_salt,
    passwordHash: user.password_hash,
    role: user.role,
    createdAt: user.created_at,
    archived: Boolean(user.archived),
    updatedAt: user.updated_at || user.created_at,
  }));
  const categories = database.prepare("SELECT name FROM categories ORDER BY name").all()
    .map((category) => category.name);
  const menu = database.prepare(`
    SELECT menu_items.id, menu_items.name, categories.name AS category,
      menu_items.subcategory, menu_items.description, menu_items.price,
      menu_items.available, menu_items.photo_url, menu_items.photo_alt_text
    FROM menu_items
    JOIN categories ON categories.id = menu_items.category_id
    ORDER BY menu_items.menu_position, menu_items.rowid
  `).all().map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    subcategory: item.subcategory,
    description: item.description,
    price: item.price,
    available: Boolean(item.available),
    photoUrl: item.photo_url,
    photoAltText: item.photo_alt_text,
  }));
  const orders = database.prepare(`
    SELECT id, customer_id, customer_name, customer_email, total,
      payment_method, gcash_reference, payment_status, status, created_at,
      receipt_path, verified_at, details_json
    FROM orders ORDER BY created_at DESC, rowid DESC
  `).all().map((order) => ({
    id: order.id,
    customerId: order.customer_id,
    customerName: order.customer_name,
    customerEmail: order.customer_email,
    total: order.total,
    paymentMethod: order.payment_method,
    gcashReference: order.gcash_reference,
    paymentStatus: order.payment_status,
    status: order.status,
    createdAt: order.created_at,
    receiptPath: order.receipt_path,
    verifiedAt: order.verified_at,
    ...(JSON.parse(order.details_json || "{}")),
    items: [],
  }));
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  for (const item of database.prepare(`
    SELECT order_id, item_id, name, description, unit_price, quantity, customizations_json
    FROM order_items ORDER BY order_id, position
  `).all()) {
    ordersById.get(item.order_id)?.items.push({
      id: item.item_id,
      name: item.name,
      description: item.description,
      unitPrice: item.unit_price,
      quantity: item.quantity,
      customizations: JSON.parse(item.customizations_json || "{}"),
    });
  }
  const metadata = database.prepare("SELECT value FROM app_metadata WHERE key = 'menu_catalog_version'").get();
  const addons = database.prepare(
    "SELECT id, name, price, available FROM addons ORDER BY name",
  ).all().map((addon) => ({
    id: addon.id,
    name: addon.name,
    price: addon.price,
    available: Boolean(addon.available),
  }));
  const settings = Object.fromEntries(database.prepare(
    "SELECT key, value FROM store_settings",
  ).all().map((setting) => [setting.key, setting.value]));
  let announcements = [];
  let specialItems = [];
  let loyalty = null;
  try {
    announcements = JSON.parse(settings.announcements || "[]");
    specialItems = JSON.parse(settings.special_items || "[]");
    loyalty = settings.loyalty_state ? JSON.parse(settings.loyalty_state) : null;
  } catch {
    throw new Error("Stored announcement, special-item, or loyalty data has an invalid structure.");
  }
  delete settings.announcements;
  delete settings.special_items;
  delete settings.loyalty_state;

  return {
    users,
    menu,
    orders,
    categories,
    addons,
    settings,
    announcements,
    specialItems,
    loyalty,
    menuCatalogVersion: metadata ? Number(metadata.value) : 0,
  };
}

async function writeStore(store) {
  if (isSupabaseMode()) return writeSupabaseStore(store);
  if (!database) throw new Error("The store database has not been initialized.");

  const categoryNames = new Map();
  for (const name of [
    ...(Array.isArray(store.categories) ? store.categories : []),
    ...store.menu.map((item) => item.category || "Other"),
  ]) {
    if (typeof name === "string" && name.trim()) {
      const trimmedName = name.trim();
      categoryNames.set(trimmedName.toLocaleLowerCase(), trimmedName);
    }
  }

  database.exec("BEGIN IMMEDIATE");
  try {
    database.exec(`
      DELETE FROM order_items;
      DELETE FROM orders;
      DELETE FROM menu_items;
      DELETE FROM users;
      DELETE FROM categories;
    `);
    const insertCategory = database.prepare("INSERT INTO categories (name) VALUES (?)");
    for (const name of categoryNames.values()) insertCategory.run(name);
    const categoryIds = new Map(database.prepare("SELECT id, name FROM categories").all()
      .map((category) => [category.name.toLocaleLowerCase(), category.id]));

    const insertUser = database.prepare(`
      INSERT INTO users (
        id, name, email, mobile_number, password_salt, password_hash, role, created_at,
        archived, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const user of store.users) {
      insertUser.run(
        user.id, user.name, user.email, user.mobileNumber || "", user.passwordSalt,
        user.passwordHash, user.role, user.createdAt, user.archived ? 1 : 0,
        user.updatedAt || user.createdAt,
      );
    }

    const insertMenuItem = database.prepare(`
      INSERT INTO menu_items (
        id, name, category_id, subcategory, description, price, available, photo_url, photo_alt_text, menu_position
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const [position, item] of store.menu.entries()) {
      const categoryName = (item.category || "Other").trim();
      const categoryId = categoryIds.get(categoryName.toLocaleLowerCase());
      if (!categoryId) throw new Error(`Menu category "${categoryName}" is not available.`);
      insertMenuItem.run(
        item.id,
        item.name,
        categoryId,
        item.subcategory || "",
        item.description || "",
        item.price,
        item.available ? 1 : 0,
        item.photoUrl || null,
        item.photoAltText || item.name,
        position,
      );
    }

    const insertOrder = database.prepare(`
      INSERT INTO orders (
        id, customer_id, customer_name, customer_email, total, payment_method,
        gcash_reference, payment_status, status, created_at, receipt_path, verified_at,
        details_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = database.prepare(`
      INSERT INTO order_items (
        order_id, position, item_id, name, description, unit_price, quantity, customizations_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const order of store.orders) {
      insertOrder.run(
        order.id,
        order.customerId,
        order.customerName,
        order.customerEmail,
        order.total,
        order.paymentMethod,
        order.gcashReference || "",
        order.paymentStatus,
        order.status,
        order.createdAt,
        order.receiptPath || null,
        order.verifiedAt || null,
        JSON.stringify({
          orderMode: order.orderMode || "dine_in",
          tableId: order.tableId || null,
          notes: order.notes || "",
          packaging: order.packaging || null,
          distanceKm: order.distanceKm ?? null,
          distanceSource: order.distanceSource || "",
          deliveryFee: order.deliveryFee || 0,
          deliveryAddress: order.deliveryAddress || "",
          eligibleItemsAmount: order.eligibleItemsAmount ?? order.total,
          loyaltyDiscountAmount: order.loyaltyDiscountAmount || 0,
          loyaltyRewardRedemptionId: order.loyaltyRewardRedemptionId || null,
          loyaltyRefundedCents: order.loyaltyRefundedCents || 0,
          refundHistory: order.refundHistory || [],
          guestTrackingTokenHash: order.guestTrackingTokenHash || null,
        }),
      );
      order.items.forEach((item, position) => {
        insertOrderItem.run(
          order.id,
          position,
          item.id,
          item.name,
          item.description || "",
          item.unitPrice,
          item.quantity,
          JSON.stringify(item.customizations || {}),
        );
      });
    }

    database.prepare(`
      INSERT INTO app_metadata (key, value) VALUES ('menu_catalog_version', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(String(store.menuCatalogVersion || 0));
    if (store.settings) {
      database.prepare("DELETE FROM store_settings").run();
      const insertSetting = database.prepare(
        "INSERT INTO store_settings (key, value) VALUES (?, ?)",
      );
      for (const [key, value] of Object.entries(store.settings)) {
        insertSetting.run(key, value);
      }
      insertSetting.run("announcements", JSON.stringify(store.announcements || []));
      insertSetting.run("special_items", JSON.stringify(store.specialItems || []));
      insertSetting.run("loyalty_state", JSON.stringify(loyaltyCore.ensureLoyalty(store)));
    }
    database.exec("COMMIT");
    return true;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

async function initializeDatabase() {
  if (isSupabaseMode()) {
    await initializeSupabase();
    return;
  }
  ({ DatabaseSync } = require("node:sqlite"));
  await fs.mkdir(DATA_DIR, { recursive: true });
  database = new DatabaseSync(DATABASE_FILE);
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS app_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      mobile_number TEXT NOT NULL DEFAULT '',
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE
    );
    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      subcategory TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      available INTEGER NOT NULL,
      photo_url TEXT,
      photo_alt_text TEXT NOT NULL,
      menu_position INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      total REAL NOT NULL,
      payment_method TEXT NOT NULL,
      gcash_reference TEXT NOT NULL DEFAULT '',
      payment_status TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      receipt_path TEXT,
      verified_at TEXT,
      details_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS order_items (
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      customizations_json TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (order_id, position)
    );
    CREATE TABLE IF NOT EXISTS addons (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      price REAL NOT NULL CHECK (price >= 0),
      available INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const ensureColumn = (table, column, definition) => {
    const existing = database.prepare(`PRAGMA table_info(${table})`).all()
      .some((entry) => entry.name === column);
    if (!existing) database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  };
  ensureColumn("orders", "receipt_path", "TEXT");
  ensureColumn("users", "mobile_number", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("users", "archived", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn("users", "updated_at", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("orders", "verified_at", "TEXT");
  ensureColumn("orders", "details_json", "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn("order_items", "customizations_json", "TEXT NOT NULL DEFAULT '{}'");
  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS orders_gcash_reference_unique
      ON orders(gcash_reference) WHERE gcash_reference <> '';
    CREATE UNIQUE INDEX IF NOT EXISTS users_mobile_number_unique
      ON users(mobile_number) WHERE mobile_number <> '';
    CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at);
    CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status, payment_status);
  `);
  database.prepare(
    "INSERT OR IGNORE INTO store_settings (key, value) VALUES (?, ?)",
  ).run("gcash_merchant_name", process.env.GCASH_MERCHANT_NAME || "Suarez Farms");
  database.prepare(
    "INSERT OR IGNORE INTO store_settings (key, value) VALUES (?, ?)",
  ).run("gcash_merchant_number", process.env.GCASH_MERCHANT_NUMBER || "");
  const addonCount = database.prepare("SELECT COUNT(*) AS count FROM addons").get().count;
  if (addonCount === 0) {
    const insertAddon = database.prepare(
      "INSERT INTO addons (id, name, price, available) VALUES (?, ?, ?, 1)",
    );
    for (const addon of [
      ["espresso-shot", "Extra espresso shot", 25],
      ["oat-milk", "Oat milk", 20],
      ["caramel-syrup", "Caramel syrup", 15],
      ["vanilla-syrup", "Vanilla syrup", 15],
      ["whipped-cream", "Whipped cream", 20],
    ]) insertAddon.run(...addon);
  }

  const imported = database.prepare(
    "SELECT value FROM app_metadata WHERE key = 'legacy_json_imported'",
  ).get();
  if (imported) return;

  let initialStore = { users: [], menu: [], orders: [] };
  try {
    initialStore = JSON.parse(await fs.readFile(DATA_FILE, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (
    !initialStore ||
    !Array.isArray(initialStore.users) ||
    !Array.isArray(initialStore.menu) ||
    !Array.isArray(initialStore.orders)
  ) {
    throw new Error("Stored data has an invalid structure.");
  }
  await writeStore(initialStore);
  database.prepare(
    "INSERT INTO app_metadata (key, value) VALUES ('legacy_json_imported', '1')",
  ).run();
}

let storeMutationQueue = Promise.resolve();

function updateStore(mutator) {
  const operation = storeMutationQueue.then(async () => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const store = await readStore();
      const result = await mutator(store);
      if (await writeStore(store)) return result;
    }
    const error = new Error("The store changed repeatedly while saving. Please retry the request.");
    error.statusCode = 503;
    throw error;
  });
  storeMutationQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function safeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    mobileNumber: user.mobileNumber || "",
    role: user.role,
    archived: Boolean(user.archived),
    createdAt: user.createdAt,
  };
}

function readCookies(request) {
  return Object.fromEntries(
    (request.headers.cookie || "")
      .split(";")
      .map((part) => part.trim().split("="))
      .filter(([key, value]) => key && value !== undefined),
  );
}

async function getSession(request) {
  const token = readCookies(request).sf_session;
  if (!token) return null;
  if (!isSupabaseMode()) {
    const session = localSessions.get(token);
    if (!session) return null;
    if (session.expiresAt < Date.now()) {
      localSessions.delete(token);
      return null;
    }
    return { token, ...session };
  }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const store = await readStore();
  const session = store.sessions.find((entry) => entry.tokenHash === tokenHash);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    await updateStore((currentStore) => {
      currentStore.sessions = currentStore.sessions.filter(
        (entry) => entry.expiresAt >= Date.now(),
      );
    });
    return null;
  }
  return { token, user: session.user, expiresAt: session.expiresAt };
}

async function setSession(response, user) {
  const token = randomBytes(32).toString("base64url");
  const session = { user: safeUser(user), expiresAt: Date.now() + 8 * 60 * 60 * 1000 };
  if (isSupabaseMode()) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await updateStore((store) => {
      store.sessions = store.sessions.filter((entry) => entry.expiresAt >= Date.now());
      store.sessions.push({ tokenHash, ...session });
    });
  } else {
    localSessions.set(token, session);
  }
  const secure = process.env.VERCEL || process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `sf_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure}`,
  );
}

async function requireRole(request, response, role) {
  const session = await getSession(request);
  if (!session) {
    sendError(response, 401, "Please sign in to continue.");
    return null;
  }
  if (session.user.role !== role) {
    sendError(response, 403, "You do not have permission to do that.");
    return null;
  }
  if (session.user.id !== "admin") {
    const store = await readStore();
    const user = store.users.find((candidate) => candidate.id === session.user.id);
    if (!user || user.archived) {
      sendError(response, 401, "This account is archived. Please contact Suarez Farms.");
      return null;
    }
  }
  return session.user;
}

function publicAdminUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email || "",
    mobileNumber: user.mobileNumber || "",
    role: user.role,
    status: user.archived ? "archived" : "active",
    archived: Boolean(user.archived),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt || user.createdAt,
  };
}

function validText(value, maximumLength) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maximumLength;
}

function validEmail(value) {
  return typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validMobileNumber(value) {
  return typeof value === "string" &&
    /^(?:09\d{9}|\+639\d{9}|639\d{9})$/.test(value.trim());
}

function normalizeMobileNumber(value) {
  const digits = value.trim().replace(/\D/g, "");
  return digits.startsWith("09") ? `63${digits.slice(1)}` : digits;
}

function publicMenuItem(item) {
  return {
    id: item.id,
    name: item.name,
    category: item.category || "Other",
    subcategory: item.subcategory || "",
    description: item.description,
    price: item.price,
    available: item.available,
    photoUrl: item.photoUrl || item.image || null,
    photoAltText: item.photoAltText || item.name,
    customizable: item.image
      ? item.customizable === true
      : item.customizable === true || beverageCategories.has(item.category || "Other"),
    variantLabel: item.variantLabel || null,
    variants: Array.isArray(item.variants) ? item.variants : null,
  };
}

const beverageCategories = new Set([
  "Coffee",
  "Frappe",
  "Milk Drinks",
  "Matcha & Tea",
  "Soda & Juices",
]);

function publicOrder(order, includeCustomer = false) {
  const result = {
    id: order.id,
    total: order.total,
    paymentMethod: order.paymentMethod,
    orderMode: order.orderMode || "dine_in",
    packaging: order.packaging || null,
    distanceKm: order.distanceKm ?? null,
    deliveryFee: order.deliveryFee || 0,
    deliveryAddress: order.deliveryAddress || "",
    gcashReference: order.gcashReference,
    paymentStatus: order.paymentStatus,
    status: order.status,
    createdAt: order.createdAt,
    verifiedAt: order.verifiedAt || null,
    receiptAvailable: Boolean(order.receiptPath),
    items: order.items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      customizations: item.customizations || {},
    })),
  };
  if (includeCustomer) {
    result.customerName = order.customerName;
    result.customerEmail = order.customerEmail;
  }
  return result;
}

function storefrontPaymentConfig(settings) {
  const qrImageUrl = settings.gcash_qr_url || "";
  const merchantNumber = settings.gcash_merchant_number || "";
  return {
    merchantName: settings.gcash_merchant_name || "Suarez Farms",
    merchantNumber,
    qrImageUrl,
    configured: Boolean(merchantNumber && qrImageUrl),
    deliveryEnabled: settings.delivery_enabled !== "false",
    messengerUrl: process.env.SUAREZ_MESSENGER_URL || "https://m.me/SuarezFarms",
  };
}

function storeTables(settings) {
  const raw = settings?.tables_json;
  let tables = [];
  if (raw === undefined || raw === null || raw === "") {
    return Array.from({ length: 10 }, (_, index) => ({
      id: `table-${index + 1}`,
      name: `Table ${index + 1}`,
      available: true,
    }));
  }
  try {
    tables = typeof raw === "string" ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
  } catch {
    tables = [];
  }
  if (!Array.isArray(tables)) tables = [];
  return tables.filter((table) =>
    table && typeof table.id === "string" && typeof table.name === "string",
  ).map((table) => ({ id: table.id, name: table.name, available: table.available !== false }));
}

function deliveryRateFor(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  const time = hour * 60 + minute;
  if (time >= 9 * 60 && time <= 17 * 60) return 26;
  if (time >= 17 * 60 + 1 && time <= 21 * 60) return 32;
  return null;
}

function checkOrderLookupRateLimit(request) {
  return checkRateLimit(request, lookupAttempts, 12);
}

function checkRateLimit(request, registry, limit) {
  const forwardedAddress = request.headers["x-forwarded-for"];
  const address = (typeof forwardedAddress === "string" && forwardedAddress.split(",")[0].trim()) ||
    request.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const attempts = (registry.get(address) || []).filter((time) => now - time < 60_000);
  if (attempts.length >= limit) return false;
  attempts.push(now);
  registry.set(address, attempts);
  return true;
}

function geocodeWithNominatim(address) {
  const resultPromise = nominatimQueue.then(async () => {
    const waitMs = Math.max(0, 1000 - (Date.now() - lastNominatimRequestAt));
    if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
    lastNominatimRequestAt = Date.now();

    const geocodeUrl = new URL("https://nominatim.openstreetmap.org/search");
    geocodeUrl.searchParams.set("format", "jsonv2");
    geocodeUrl.searchParams.set("countrycodes", "ph");
    geocodeUrl.searchParams.set("limit", "1");
    geocodeUrl.searchParams.set("q", address);
    const response = await fetch(geocodeUrl, {
      headers: {
        "Accept-Language": "en",
        "User-Agent": ROUTING_USER_AGENT,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      throw new Error(response.status === 429
        ? "OpenStreetMap geocoding is temporarily rate limited."
        : "OpenStreetMap geocoding is unavailable.");
    }

    const results = await response.json();
    const latitude = Number(results?.[0]?.lat);
    const longitude = Number(results?.[0]?.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error("OpenStreetMap could not find that address.");
    }
    return { latitude, longitude };
  });
  nominatimQueue = resultPromise.then(() => undefined, () => undefined);
  return resultPromise;
}

function getDeliveryOriginCoordinates() {
  if (!deliveryOriginCoordinatesPromise) {
    deliveryOriginCoordinatesPromise = geocodeWithNominatim(DELIVERY_ORIGIN_ADDRESS)
      .catch((error) => {
        deliveryOriginCoordinatesPromise = null;
        throw error;
      });
  }
  return deliveryOriginCoordinatesPromise;
}

async function getOsrmDrivingDistance(destination) {
  const origin = await getDeliveryOriginCoordinates();
  const destinationCoordinates = destination.address
    ? await geocodeWithNominatim(destination.address)
    : destination.coordinates;
  const routeUrl = new URL(
    `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destinationCoordinates.longitude},${destinationCoordinates.latitude}`,
  );
  routeUrl.searchParams.set("overview", "false");
  const responsePromise = osrmQueue.then(async () => {
    const waitMs = Math.max(0, 1000 - (Date.now() - lastOsrmRequestAt));
    if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
    lastOsrmRequestAt = Date.now();
    return fetch(routeUrl, {
      headers: { "User-Agent": ROUTING_USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
  });
  osrmQueue = responsePromise.then(() => undefined, () => undefined);
  const response = await responsePromise;
  if (!response.ok) {
    throw new Error("The free OpenStreetMap routing service is unavailable.");
  }

  const result = await response.json();
  const distanceMeters = result?.code === "Ok" ? result.routes?.[0]?.distance : null;
  if (typeof distanceMeters !== "number" || !Number.isFinite(distanceMeters) ||
    distanceMeters <= 0) {
    throw new Error("OpenStreetMap could not find a drivable route.");
  }
  const distanceKm = Math.round(distanceMeters / 10) / 100;
  if (distanceKm < 0.1 || distanceKm > 100) {
    throw new Error("The route distance must be between 0.1 and 100 KM.");
  }
  return {
    distanceKm,
    distanceText: `${distanceKm.toFixed(2)} km`,
  };
}

function validSpecialItem(body) {
  return validText(body.name, 100) &&
    validText(body.description, 1000) &&
    typeof body.price === "number" && Number.isFinite(body.price) &&
    body.price > 0 && body.price <= 100000 &&
    typeof body.startsAt === "string" && Number.isFinite(Date.parse(body.startsAt)) &&
    typeof body.active === "boolean";
}

function parseMenuPhoto(photo) {
  if (photo === undefined || photo === null || photo === "") return null;
  if (typeof photo !== "string") return "Choose a valid JPG, PNG or WebP image.";
  const match = photo.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return "Choose a valid JPG, PNG or WebP image.";

  const content = Buffer.from(match[2], "base64");
  if (!content.length || content.length > 5 * 1024 * 1024 || content.toString("base64") !== match[2]) {
    return "Menu photos must be no larger than 5 MB.";
  }
  const validSignature = {
    jpeg: content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff,
    png: content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    webp: content.length >= 12 && content.toString("ascii", 0, 4) === "RIFF" &&
      content.toString("ascii", 8, 12) === "WEBP",
  }[match[1]];
  if (!validSignature) return "The selected file does not match its image type.";
  return {
    content,
    extension: match[1] === "jpeg" ? "jpg" : match[1],
  };
}

function storageObjectPath(folder, filename) {
  return `${folder}/${filename}`;
}

function publicStorageUrl(bucket, objectPath) {
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${encodedPath}`;
}

async function uploadStorageObject(bucket, objectPath, content, extension) {
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  const contentType = {
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  }[extension];
  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${bucket}/${encodedPath}`,
    {
      method: "POST",
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": contentType,
        "x-upsert": "false",
      },
      body: content,
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    const error = new Error(`Supabase Storage upload failed (${response.status}): ${detail}`);
    error.statusCode = 502;
    throw error;
  }
}

async function deleteStorageObject(bucket, objectPath) {
  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${bucket}`,
    {
      method: "DELETE",
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: [objectPath] }),
    },
  );
  if (!response.ok && response.status !== 404) {
    const detail = await response.text();
    const error = new Error(`Supabase Storage delete failed (${response.status}): ${detail}`);
    error.statusCode = 502;
    throw error;
  }
}

async function downloadStorageObject(bucket, objectPath) {
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${bucket}/${encodedPath}`,
    {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    const error = new Error(`Supabase Storage download failed (${response.status}): ${detail}`);
    error.statusCode = response.status === 404 ? 400 : 502;
    throw error;
  }
  return Buffer.from(await response.arrayBuffer());
}

async function validateStoredImage(bucket, folder, objectPath) {
  const match = typeof objectPath === "string" &&
    objectPath.match(new RegExp(`^${folder}/([a-f0-9]{32}\\.(?:jpg|png|webp))$`));
  if (!match) {
    const error = new Error("The uploaded image reference is invalid.");
    error.statusCode = 400;
    throw error;
  }
  const content = await downloadStorageObject(bucket, objectPath);
  const extension = path.extname(match[1]).slice(1);
  const dataUrl = `data:image/${extension === "jpg" ? "jpeg" : extension};base64,${content.toString("base64")}`;
  const parsed = parseMenuPhoto(dataUrl);
  if (typeof parsed === "string") {
    const error = new Error(parsed);
    error.statusCode = 400;
    throw error;
  }
  return { filename: match[1], parsed };
}

async function createSignedUpload(kind, contentType, size) {
  const settings = {
    "menu-photo": { bucket: PUBLIC_BUCKET, folder: "menu-photos" },
    "payment-qr": { bucket: PUBLIC_BUCKET, folder: "payment-assets" },
    receipt: { bucket: PRIVATE_BUCKET, folder: "order-receipts" },
  };
  const config = settings[kind];
  if (!config || !["image/jpeg", "image/png", "image/webp"].includes(contentType) ||
    !Number.isInteger(size) || size < 1 || size > 5 * 1024 * 1024) {
    const error = new Error("Choose a JPG, PNG or WebP image no larger than 5 MB.");
    error.statusCode = 400;
    throw error;
  }
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[contentType];
  const objectPath = storageObjectPath(config.folder, `${randomBytes(16).toString("hex")}.${extension}`);
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/upload/sign/${config.bucket}/${encodedPath}`,
    {
      method: "POST",
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      `Could not create an image upload link (${response.status}): ${payload.message || payload.error || response.statusText}`,
    );
    error.statusCode = 502;
    throw error;
  }
  const signedPath = payload.signedURL || payload.signedUrl || payload.url;
  if (typeof signedPath !== "string") {
    throw new Error("Supabase did not return a signed upload URL.");
  }
  const uploadUrl = /^https?:\/\//i.test(signedPath)
    ? signedPath
    : `${SUPABASE_URL}/storage/v1${signedPath.startsWith("/") ? signedPath : `/${signedPath}`}`;
  return {
    uploadUrl,
    objectPath,
    publicUrl: config.bucket === PUBLIC_BUCKET
      ? publicStorageUrl(config.bucket, objectPath)
      : null,
  };
}

async function saveMenuPhoto(photo) {
  if (isSupabaseMode() && typeof photo === "string" && !photo.startsWith("data:")) {
    await validateStoredImage(PUBLIC_BUCKET, "menu-photos", photo);
    return publicStorageUrl(PUBLIC_BUCKET, storageObjectPath("menu-photos", path.basename(photo)));
  }
  const parsed = parseMenuPhoto(photo);
  if (typeof parsed === "string") {
    const error = new Error(parsed);
    error.statusCode = 400;
    throw error;
  }
  if (!parsed) return null;
  const filename = `${randomBytes(16).toString("hex")}.${parsed.extension}`;
  if (isSupabaseMode()) {
    const objectPath = storageObjectPath("menu-photos", filename);
    await uploadStorageObject(PUBLIC_BUCKET, objectPath, parsed.content, parsed.extension);
    return publicStorageUrl(PUBLIC_BUCKET, objectPath);
  }
  await fs.mkdir(MENU_PHOTO_DIR, { recursive: true });
  await fs.writeFile(path.join(MENU_PHOTO_DIR, filename), parsed.content, { flag: "wx" });
  return `/uploads/${filename}`;
}

async function saveImageDataUrl(dataUrl, directory) {
  if (isSupabaseMode() && typeof dataUrl === "string" && !dataUrl.startsWith("data:")) {
    const folder = path.basename(directory);
    const bucket = folder === "order-receipts" ? PRIVATE_BUCKET : PUBLIC_BUCKET;
    const { filename } = await validateStoredImage(bucket, folder, dataUrl);
    return filename;
  }
  const parsed = parseMenuPhoto(dataUrl);
  if (typeof parsed === "string") {
    const error = new Error(parsed);
    error.statusCode = 400;
    throw error;
  }
  if (!parsed) return null;
  const filename = `${randomBytes(16).toString("hex")}.${parsed.extension}`;
  if (isSupabaseMode()) {
    const folder = path.basename(directory);
    const bucket = folder === "order-receipts" ? PRIVATE_BUCKET : PUBLIC_BUCKET;
    await uploadStorageObject(bucket, storageObjectPath(folder, filename), parsed.content, parsed.extension);
    return filename;
  }
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, filename), parsed.content, { flag: "wx" });
  return filename;
}

async function removeImageAsset(directory, filename) {
  if (isSupabaseMode()) {
    const folder = path.basename(directory);
    const bucket = folder === "order-receipts" ? PRIVATE_BUCKET : PUBLIC_BUCKET;
    const publicPrefix = `${SUPABASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/${folder}/`;
    const objectName = typeof filename === "string" && filename.startsWith(publicPrefix)
      ? decodeURIComponent(filename.slice(publicPrefix.length))
      : filename;
    if (typeof objectName !== "string" || !/^[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(objectName)) return;
    await deleteStorageObject(bucket, storageObjectPath(folder, objectName));
    return;
  }
  if (typeof filename !== "string" || !/^[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(filename)) return;
  try {
    await fs.unlink(path.join(directory, filename));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

async function removeMenuPhoto(photoUrl) {
  if (isSupabaseMode()) {
    const prefix = `${SUPABASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/menu-photos/`;
    if (typeof photoUrl !== "string" || !photoUrl.startsWith(prefix)) return;
    const filename = decodeURIComponent(photoUrl.slice(prefix.length));
    if (!/^[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(filename)) return;
    await deleteStorageObject(PUBLIC_BUCKET, storageObjectPath("menu-photos", filename));
    return;
  }
  const match = typeof photoUrl === "string" &&
    photoUrl.match(/^\/uploads\/([a-f0-9]{32}\.(?:jpg|png|webp))$/);
  if (!match) return;
  try {
    await fs.unlink(path.join(MENU_PHOTO_DIR, match[1]));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function validateMenuItem(body) {
  const price = Number(body.price);
  if (!validText(body.name, 80)) return "Enter an item name (up to 80 characters).";
  if (!validText(body.category, 40)) return "Enter a category (up to 40 characters).";
  if (body.subcategory !== undefined &&
    (typeof body.subcategory !== "string" || body.subcategory.trim().length > 40)) {
    return "Subcategory must be 40 characters or fewer.";
  }
  if (typeof body.description !== "string" || body.description.trim().length > 240) {
    return "Description must be 240 characters or fewer.";
  }
  if (body.photoAltText !== undefined &&
    (typeof body.photoAltText !== "string" || body.photoAltText.trim().length > 160)) {
    return "Photo alt text must be 160 characters or fewer.";
  }
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    return "Enter a price greater than 0 and no more than 100,000.";
  }
  if (Math.round(price * 100) !== price * 100) {
    return "Price can have at most two decimal places.";
  }
  if (typeof body.available !== "boolean") return "Choose whether the item is available.";
  if (body.removePhoto !== undefined && typeof body.removePhoto !== "boolean") {
    return "Choose whether to remove the current photo.";
  }
  if (body.removePhoto && body.photo) return "Choose a new photo or remove the current one, not both.";
  const isStoredPhoto = isSupabaseMode() && typeof body.photo === "string" &&
    /^menu-photos\/[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(body.photo);
  const photoError = isStoredPhoto ? null : parseMenuPhoto(body.photo);
  if (typeof photoError === "string") return photoError;
  return null;
}

function mimeType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
  }[extension];
}

async function serveStatic(pathname, response) {
  const files = {
    "/": path.join(ROOT, "index.html"),
    "/index.html": path.join(ROOT, "index.html"),
    "/styles.css": path.join(ROOT, "styles.css"),
    "/script.js": path.join(ROOT, "script.js"),
  };
  let filePath = files[pathname];
  if (!filePath && /^\/assets\/(?:menu\/)?[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(pathname)) {
    filePath = path.join(ROOT, pathname.slice(1));
  }
  const uploadMatch = pathname.match(/^\/uploads\/([a-f0-9]{32}\.(?:jpg|png|webp))$/);
  if (!filePath && uploadMatch) filePath = path.join(MENU_PHOTO_DIR, uploadMatch[1]);
  const paymentAssetMatch = pathname.match(/^\/payment-assets\/([a-f0-9]{32}\.(?:jpg|png|webp))$/);
  if (!filePath && paymentAssetMatch) filePath = path.join(PAYMENT_ASSET_DIR, paymentAssetMatch[1]);
  if (!filePath) {
    sendError(response, 404, "Page not found.");
    return;
  }

  try {
    const content = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeType(filePath),
      "X-Content-Type-Options": "nosniff",
    });
    response.end(content);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendError(response, 404, "File not found.");
      return;
    }
    throw error;
  }
}

async function serveProtectedImage(filename, directory, response) {
  if (isSupabaseMode()) {
    const folder = path.basename(directory);
    const objectPath = storageObjectPath(folder, filename);
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const bucket = folder === "order-receipts" ? PRIVATE_BUCKET : PUBLIC_BUCKET;
    const result = await fetch(
      `${SUPABASE_URL}/storage/v1/object/${bucket}/${encodedPath}`,
      {
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
      },
    );
    if (result.status === 404) {
      const error = new Error("Stored image not found.");
      error.code = "ENOENT";
      throw error;
    }
    if (!result.ok) {
      const detail = await result.text();
      const error = new Error(`Supabase Storage download failed (${result.status}): ${detail}`);
      error.statusCode = 502;
      throw error;
    }
    const content = Buffer.from(await result.arrayBuffer());
    const type = mimeType(filename);
    response.writeHead(200, {
      "Content-Type": type || "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(content);
    return;
  }
  const filePath = path.join(directory, filename);
  const content = await fs.readFile(filePath);
  const type = mimeType(filePath);
  response.writeHead(200, {
    "Content-Type": type || "application/octet-stream",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(content);
}

async function handleRequest(request, response) {
  const url = new URL(request.url, "http://localhost");
  const { pathname } = url;

  if (!pathname.startsWith("/api/")) {
    if (request.method !== "GET") {
      sendError(response, 405, "Method not allowed.");
      return;
    }
    await serveStatic(pathname, response);
    return;
  }

  if (request.method === "GET" && pathname === "/api/session") {
    const session = await getSession(request);
    jsonResponse(response, 200, { user: session ? session.user : null });
    return;
  }

  if (request.method === "GET" && pathname === "/api/loyalty/program") {
    const store = await readStore();
    const loyalty = loyaltyCore.ensureLoyalty(store);
    jsonResponse(response, 200, {
      name: "Suarez Farms Carabao Stars",
      tagline: "Every Purchase Brings You Closer to a Reward!",
      settings: loyalty.settings,
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/loyalty/me") {
    const customer = await requireRole(request, response, "customer");
    if (!customer) return;
    const result = await updateStore((store) => {
      loyaltyCore.ensureMemberForUser(store, customer.id);
      return loyaltyCore.dashboard(store, customer.id);
    });
    if (!result.member) {
      sendError(response, 404, "No Carabao Stars membership is linked to this account.");
      return;
    }
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/loyalty/register") {
    const customer = await requireRole(request, response, "customer");
    if (!customer) return;
    const body = await readJson(request);
    if (!validText(body.fullName, 80) || !validMobileNumber(body.mobileNumber) ||
      (body.email !== undefined && body.email !== "" && !validEmail(body.email))) {
      sendError(response, 400, "Enter your full name, a valid mobile number, and an optional valid email address.");
      return;
    }
    const result = await updateStore((store) => {
      const user = store.users.find((entry) => entry.id === customer.id);
      if (!user) {
        const error = new Error("Customer account not found.");
        error.statusCode = 404;
        throw error;
      }
      const mobileNumber = normalizeMobileNumber(body.mobileNumber);
      if (store.users.some((entry) => entry.id !== customer.id &&
        entry.mobileNumber === mobileNumber) ||
        loyaltyCore.ensureLoyalty(store).members.some((entry) =>
          entry.userId !== customer.id && entry.mobileNumber === mobileNumber,
        )) {
        const error = new Error("This mobile number is already registered to another account or membership.");
        error.statusCode = 409;
        throw error;
      }
      const email = body.email ? body.email.trim().toLowerCase() : "";
      if (email && store.users.some((entry) => entry.id !== customer.id && entry.email === email)) {
        const error = new Error("That email address is already used by another account.");
        error.statusCode = 409;
        throw error;
      }
      const existing = loyaltyCore.memberForUser(loyaltyCore.ensureLoyalty(store), customer.id);
      if (existing) return { member: existing };
      user.name = body.fullName.trim();
      user.mobileNumber = mobileNumber;
      if (email) user.email = email;
      const member = loyaltyCore.createMember(store, {
        userId: customer.id,
        fullName: body.fullName,
        mobileNumber,
        email: email || user.email || "",
      });
      return { member };
    });
    jsonResponse(response, 201, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/loyalty/redeem") {
    const customer = await requireRole(request, response, "customer");
    if (!customer) return;
    const body = await readJson(request);
    const redemption = await updateStore((store) =>
      loyaltyCore.redeemReward(store, {
        userId: customer.id,
        rewardId: body.rewardId,
        transactionKey: body.transactionKey,
      }),
    );
    jsonResponse(response, 201, { redemption });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/loyalty/members") {
    if (!(await requireRole(request, response, "admin"))) return;
    const query = (url.searchParams.get("q") || "").trim().toLocaleLowerCase();
    if (query.length > 120) {
      sendError(response, 400, "Member search text is too long.");
      return;
    }
    const result = await updateStore((store) => {
      const loyalty = loyaltyCore.ensureLoyalty(store);
      loyaltyCore.expireBatches(loyalty);
      const normalizedQuery = validMobileNumber(query) ? normalizeMobileNumber(query) : query;
      const members = loyalty.members
        .filter((member) => !query || [
          member.fullName,
          member.mobileNumber,
          member.membershipId,
        ].some((value) => value.toLocaleLowerCase().includes(query) ||
          value.toLocaleLowerCase().includes(normalizedQuery)))
        .sort((left, right) => left.fullName.localeCompare(right.fullName))
        .map((member) => ({
          ...member,
          balance: loyaltyCore.balance(loyalty, member.id),
          transactions: loyalty.transactions
            .filter((entry) => entry.memberId === member.id)
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
          redemptions: loyalty.redemptions
            .filter((entry) => entry.memberId === member.id)
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
          batches: loyalty.batches
            .filter((batch) => batch.memberId === member.id)
            .sort((left, right) => left.expiresAt.localeCompare(right.expiresAt)),
        }));
      return { members };
    });
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/loyalty/adjust") {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const body = await readJson(request);
    const result = await updateStore((store) =>
      loyaltyCore.adjustStars(store, {
        memberId: body.memberId,
        starsDelta: Number(body.starsDelta),
        reason: body.reason,
        actorId: admin.id,
        transactionKey: body.transactionKey,
      }),
    );
    jsonResponse(response, 201, { transaction: result });
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/loyalty/pos-order") {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const body = await readJson(request);
    const orderTypes = new Set(["Dine-in", "Takeout", "Delivery", "Advance order/reservation"]);
    const spendCents = Math.round(Number(body.eligibleSpend) * 100);
    if (!validText(body.memberId, 64) ||
      typeof body.reference !== "string" || !/^[A-Za-z0-9._-]{1,48}$/.test(body.reference.trim()) ||
      !orderTypes.has(body.orderType) ||
      !Number.isSafeInteger(spendCents) || spendCents < 0 ||
      body.paymentConfirmed !== true || body.orderCompleted !== true) {
      sendError(response, 400, "Enter a member, unique order reference, eligible spend, valid order type, and confirm completed order and payment.");
      return;
    }
    const orderId = `POS-${body.reference.trim().toUpperCase()}`;
    const result = await updateStore((store) => {
      const loyalty = loyaltyCore.ensureLoyalty(store);
      const member = loyalty.members.find((entry) =>
        entry.id === body.memberId || entry.membershipId === body.memberId ||
        entry.mobileNumber === normalizeMobileNumber(body.memberId),
      );
      if (!member) {
        const error = new Error("Loyalty member not found.");
        error.statusCode = 404;
        throw error;
      }
      const transaction = loyaltyCore.earnOrder(store, {
        userId: member.userId,
        orderId,
        orderType: body.orderType,
        eligibleSpendCents: spendCents,
      });
      return { transaction, memberId: member.membershipId, balance: loyaltyCore.balance(loyalty, member.id) };
    });
    jsonResponse(response, 201, result);
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/loyalty/reports") {
    if (!(await requireRole(request, response, "admin"))) return;
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const validDate = (value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!validDate(from) || !validDate(to) ||
      (from && to && from > to)) {
      sendError(response, 400, "Choose a valid report date range.");
      return;
    }
    const result = await updateStore((store) => loyaltyCore.report(store, { from, to }));
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/loyalty/settings") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, { settings: loyaltyCore.ensureLoyalty(store).settings });
    return;
  }

  if (request.method === "PUT" && pathname === "/api/admin/loyalty/settings") {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const body = await readJson(request);
    const settings = await updateStore((store) => {
      const updated = loyaltyCore.updateSettings(store, body);
      store.loyalty.settings.updatedBy = admin.id;
      return updated;
    });
    jsonResponse(response, 200, { settings });
    return;
  }

  const loyaltyRedemptionMatch = pathname.match(/^\/api\/admin\/loyalty\/redemptions\/([a-f0-9]{24})$/);
  if (loyaltyRedemptionMatch && request.method === "PATCH") {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const body = await readJson(request);
    const allowedFulfillment = ["pending", "in_production", "ready", "claimed"];
    if (!allowedFulfillment.includes(body.fulfillmentStatus)) {
      sendError(response, 400, "Choose a valid reward fulfillment status.");
      return;
    }
    const result = await updateStore((store) => {
      const redemption = loyaltyCore.ensureLoyalty(store).redemptions.find((entry) =>
        entry.id === loyaltyRedemptionMatch[1],
      );
      if (!redemption || redemption.rewardType !== "mug") {
        return { error: "Mug claim not found.", statusCode: 404 };
      }
      redemption.fulfillmentStatus = body.fulfillmentStatus;
      redemption.fulfillmentUpdatedAt = new Date().toISOString();
      redemption.fulfillmentUpdatedBy = admin.id;
      redemption.claimed = body.fulfillmentStatus === "claimed";
      if (redemption.claimed) redemption.claimedAt = redemption.fulfillmentUpdatedAt;
      return { redemption };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/uploads/sign") {
    const body = await readJson(request);
    if (!isSupabaseMode()) {
      jsonResponse(response, 200, { directUploads: false });
      return;
    }
    if (body.kind === "menu-photo" || body.kind === "payment-qr") {
      if (!(await requireRole(request, response, "admin"))) return;
    } else if (body.kind === "receipt" && !checkOrderLookupRateLimit(request)) {
      sendError(response, 429, "Too many upload attempts. Please wait and try again.");
      return;
    }
    const upload = await createSignedUpload(body.kind, body.contentType, body.size);
    jsonResponse(response, 200, { directUploads: true, ...upload });
    return;
  }

  if (request.method === "GET" && pathname === "/api/menu") {
    const store = await readStore();
    jsonResponse(
      response,
      200,
      {
        menu: [
          ...MENU_DATA.filter((item) => item.available),
          ...store.menu.filter((item) => item.available),
        ].map((item) => publicMenuItem(item)),
      },
    );
    return;
  }

  if (request.method === "GET" && pathname === "/api/storefront-config") {
    const store = await readStore();
    jsonResponse(response, 200, storefrontPaymentConfig(store.settings));
    return;
  }

  if (request.method === "GET" && pathname === "/api/tables") {
    const store = await readStore();
    jsonResponse(response, 200, { tables: storeTables(store.settings) });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/tables") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, { tables: storeTables(store.settings) });
    return;
  }

  if (request.method === "PUT" && pathname === "/api/admin/tables") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    if (!Array.isArray(body.tables) || body.tables.length > 100 ||
      body.tables.some((table) =>
        !table || typeof table.id !== "string" || !validText(table.name, 40) ||
        typeof table.available !== "boolean")) {
      sendError(response, 400, "Provide valid table IDs, names, and availability.");
      return;
    }
    const tables = body.tables.map((table) => ({
      id: table.id,
      name: table.name.trim(),
      available: table.available,
    }));
    await updateStore((store) => {
      store.settings.tables_json = JSON.stringify(tables);
    });
    jsonResponse(response, 200, { tables });
    return;
  }

  if (request.method === "GET" && pathname === "/api/addons") {
    const store = await readStore();
    jsonResponse(response, 200, {
      addons: store.addons.filter((addon) => addon.available),
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/announcements") {
    const store = await readStore();
    jsonResponse(response, 200, {
      announcements: (store.announcements || []).filter((announcement) => announcement.active),
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/special-items") {
    const store = await readStore();
    const items = (store.specialItems || [])
      .filter((item) => item.active)
      .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt));
    jsonResponse(response, 200, { specialItems: items });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/special-items") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, { specialItems: store.specialItems || [] });
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/special-items") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    if (!validSpecialItem(body)) {
      sendError(response, 400, "Enter a product name, description, valid price, sale start time, and publication status.");
      return;
    }
    const result = await updateStore((store) => {
      const specialItem = {
        id: randomBytes(8).toString("hex").toUpperCase(),
        name: body.name.trim(),
        description: body.description.trim(),
        price: Number(body.price.toFixed(2)),
        startsAt: new Date(body.startsAt).toISOString(),
        active: body.active,
        updatedAt: new Date().toISOString(),
      };
      store.specialItems = [...(store.specialItems || []), specialItem];
      return { specialItem };
    });
    jsonResponse(response, 201, result);
    return;
  }

  const specialItemMatch = pathname.match(/^\/api\/admin\/special-items\/([A-F0-9]{16})$/);
  if (specialItemMatch && ["PUT", "DELETE"].includes(request.method)) {
    if (!(await requireRole(request, response, "admin"))) return;
    if (request.method === "DELETE") {
      const result = await updateStore((store) => {
        const before = store.specialItems || [];
        store.specialItems = before.filter((item) => item.id !== specialItemMatch[1]);
        return { deleted: store.specialItems.length !== before.length };
      });
      if (!result.deleted) {
        sendError(response, 404, "Special item not found.");
        return;
      }
      jsonResponse(response, 200, { deleted: true });
      return;
    }
    const body = await readJson(request);
    if (!validSpecialItem(body)) {
      sendError(response, 400, "Enter a product name, description, valid price, sale start time, and publication status.");
      return;
    }
    const result = await updateStore((store) => {
      const specialItem = (store.specialItems || []).find((item) => item.id === specialItemMatch[1]);
      if (!specialItem) return { error: "Special item not found." };
      specialItem.name = body.name.trim();
      specialItem.description = body.description.trim();
      specialItem.price = Number(body.price.toFixed(2));
      specialItem.startsAt = new Date(body.startsAt).toISOString();
      specialItem.active = body.active;
      specialItem.updatedAt = new Date().toISOString();
      return { specialItem };
    });
    if (result.error) {
      sendError(response, 404, result.error);
      return;
    }
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/announcements") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, { announcements: store.announcements || [] });
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/announcements") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    if (!validText(body.title, 100) || !validText(body.content, 1000) ||
      typeof body.active !== "boolean") {
      sendError(response, 400, "Enter an announcement title and message, and choose whether it is published.");
      return;
    }
    const result = await updateStore((store) => {
      const announcement = {
        id: randomBytes(8).toString("hex").toUpperCase(),
        title: body.title.trim(),
        content: body.content.trim(),
        active: body.active,
        updatedAt: new Date().toISOString(),
      };
      store.announcements = [...(store.announcements || []), announcement];
      return { announcement };
    });
    jsonResponse(response, 201, result);
    return;
  }

  const announcementMatch = pathname.match(/^\/api\/admin\/announcements\/([A-F0-9]{16})$/);
  if (announcementMatch && ["PUT", "DELETE"].includes(request.method)) {
    if (!(await requireRole(request, response, "admin"))) return;
    if (request.method === "DELETE") {
      const result = await updateStore((store) => {
        const before = store.announcements || [];
        store.announcements = before.filter((announcement) => announcement.id !== announcementMatch[1]);
        return { deleted: store.announcements.length !== before.length };
      });
      if (!result.deleted) {
        sendError(response, 404, "Announcement not found.");
        return;
      }
      jsonResponse(response, 200, { deleted: true });
      return;
    }
    const body = await readJson(request);
    if (!validText(body.title, 100) || !validText(body.content, 1000) ||
      typeof body.active !== "boolean") {
      sendError(response, 400, "Enter an announcement title and message, and choose whether it is published.");
      return;
    }
    const result = await updateStore((store) => {
      const announcement = (store.announcements || []).find((entry) => entry.id === announcementMatch[1]);
      if (!announcement) return { error: "Announcement not found." };
      announcement.title = body.title.trim();
      announcement.content = body.content.trim();
      announcement.active = body.active;
      announcement.updatedAt = new Date().toISOString();
      return { announcement };
    });
    if (result.error) {
      sendError(response, 404, result.error);
      return;
    }
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/delivery-distance") {
    if (!checkRateLimit(request, distanceLookupAttempts, 10)) {
      sendError(response, 429, "Too many distance lookups. Please wait a minute and try again.");
      return;
    }
    const body = await readJson(request);
    let destination;
    if (typeof body.address === "string" && validText(body.address, 240)) {
      destination = { address: body.address.trim() };
    } else if (typeof body.latitude === "number" && Number.isFinite(body.latitude) &&
      body.latitude >= -90 && body.latitude <= 90 &&
      typeof body.longitude === "number" && Number.isFinite(body.longitude) &&
      body.longitude >= -180 && body.longitude <= 180) {
      destination = {
        location: {
          latLng: {
            latitude: body.latitude,
            longitude: body.longitude,
          },
        },
      };
    } else {
      sendError(response, 400, "Enter a delivery address or share a valid current location.");
      return;
    }
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (apiKey) {
      try {
        const googleDestination = destination.address
          ? { address: destination.address }
          : {
            location: {
              latLng: {
                latitude: destination.latitude,
                longitude: destination.longitude,
              },
            },
          };
        const mapsResponse = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "routes.distanceMeters",
          },
          body: JSON.stringify({
            origin: { address: DELIVERY_ORIGIN_ADDRESS },
            destination: googleDestination,
            travelMode: "DRIVE",
            routingPreference: "TRAFFIC_UNAWARE",
            computeAlternativeRoutes: false,
            languageCode: "en-US",
            units: "METRIC",
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (mapsResponse.ok) {
          const mapsResult = await mapsResponse.json();
          const distanceMeters = mapsResult?.routes?.[0]?.distanceMeters;
          if (typeof distanceMeters === "number" && Number.isFinite(distanceMeters) &&
            distanceMeters > 0) {
            const distanceKm = Math.round(distanceMeters / 10) / 100;
            if (distanceKm >= 0.1 && distanceKm <= 100) {
              jsonResponse(response, 200, {
                distanceKm,
                distanceText: `${distanceKm.toFixed(2)} km`,
                source: "Google Maps Routes API",
                message: "",
              });
              return;
            }
          }
        }
      } catch {
        // Continue to the free routing provider when Google is unavailable.
      }
    }

    try {
      const route = await getOsrmDrivingDistance(destination.address
        ? { address: destination.address }
        : {
          coordinates: {
            latitude: destination.latitude,
            longitude: destination.longitude,
          },
        });
      jsonResponse(response, 200, {
        ...route,
        source: "OpenStreetMap / OSRM free routing fallback",
        message: apiKey
          ? "Google Maps was unavailable; the route was calculated with the free OpenStreetMap / OSRM fallback."
          : "Google Maps is not configured; the route was calculated with the free OpenStreetMap / OSRM fallback.",
      });
    } catch (error) {
      const knownReasons = new Set([
        "The free OpenStreetMap routing service is unavailable.",
        "OpenStreetMap geocoding is temporarily rate limited.",
        "OpenStreetMap geocoding is unavailable.",
        "OpenStreetMap could not find that address.",
        "OpenStreetMap could not find a drivable route.",
        "The route distance must be between 0.1 and 100 KM.",
      ]);
      const reason = error.name === "TimeoutError"
        ? "The free route lookup timed out."
        : knownReasons.has(error.message)
          ? error.message
          : "The free route lookup is temporarily unavailable.";
      sendError(response, 502, `${apiKey ? "Google Maps and " : ""}${reason} Check the address or open the route in Google Maps and enter the one-way KM distance manually.`);
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/settings/order") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, {
      deliveryEnabled: store.settings.delivery_enabled !== "false",
    });
    return;
  }

  if (request.method === "PUT" && pathname === "/api/admin/settings/order") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    if (typeof body.deliveryEnabled !== "boolean") {
      sendError(response, 400, "Choose whether delivery orders are available.");
      return;
    }
    const result = await updateStore((store) => {
      store.settings.delivery_enabled = String(body.deliveryEnabled);
      return { deliveryEnabled: body.deliveryEnabled };
    });
    jsonResponse(response, 200, result);
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/settings/gcash") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, storefrontPaymentConfig(store.settings));
    return;
  }

  if (request.method === "PUT" && pathname === "/api/admin/settings/gcash") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    if (!validText(body.merchantName, 80)) {
      sendError(response, 400, "Enter a merchant name (up to 80 characters).");
      return;
    }
    if (typeof body.merchantNumber !== "string" ||
      (body.merchantNumber.trim() !== "" &&
        !/^(?:09\d{9}|\+639\d{9})$/.test(body.merchantNumber.trim()))) {
      sendError(response, 400, "Enter a valid GCash number (09XXXXXXXXX or +639XXXXXXXXX).");
      return;
    }

    const qrFilename = body.qrImage === undefined
      ? null
      : await saveImageDataUrl(body.qrImage, PAYMENT_ASSET_DIR);
    let previousQrUrl = "";
    let result;
    try {
      result = await updateStore((store) => {
        previousQrUrl = store.settings.gcash_qr_url || "";
        store.settings.gcash_merchant_name = body.merchantName.trim();
        store.settings.gcash_merchant_number = body.merchantNumber.trim();
        if (qrFilename) {
          store.settings.gcash_qr_url = isSupabaseMode()
            ? publicStorageUrl(PUBLIC_BUCKET, storageObjectPath("payment-assets", qrFilename))
            : `/payment-assets/${qrFilename}`;
        }
        return { config: storefrontPaymentConfig(store.settings) };
      });
    } catch (error) {
      await removeImageAsset(PAYMENT_ASSET_DIR, qrFilename);
      throw error;
    }
    if (qrFilename && previousQrUrl !== result.config.qrImageUrl) {
      const previousFilename = isSupabaseMode()
        ? previousQrUrl
        : previousQrUrl.match(/^\/payment-assets\/([a-f0-9]{32}\.(?:jpg|png|webp))$/)?.[1];
      await removeImageAsset(PAYMENT_ASSET_DIR, previousFilename);
    }
    jsonResponse(response, 200, result.config);
    return;
  }

  if (request.method === "POST" && pathname === "/api/auth/register") {
    const body = await readJson(request);
    if (!validText(body.name, 80)) {
      sendError(response, 400, "Enter your name (up to 80 characters).");
      return;
    }
    if (body.email !== undefined && body.email !== "" && !validEmail(body.email)) {
      sendError(response, 400, "Enter a valid email address or leave it blank.");
      return;
    }
    if (!validMobileNumber(body.mobileNumber)) {
      sendError(response, 400, "Enter a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).");
      return;
    }
    if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128) {
      sendError(response, 400, "Password must be between 8 and 128 characters.");
      return;
    }

    const email = (body.email || "").trim().toLowerCase();
    const mobileNumber = normalizeMobileNumber(body.mobileNumber);
    const result = await updateStore((store) => {
      if (email && store.users.some((user) => user.email === email)) {
        return { error: "An account with that email already exists.", statusCode: 409 };
      }
      if (store.users.some((user) => user.mobileNumber === mobileNumber) ||
        loyaltyCore.ensureLoyalty(store).members.some((member) => member.mobileNumber === mobileNumber)) {
        return { error: "An account or membership already uses this mobile number.", statusCode: 409 };
      }
      const salt = randomBytes(16);
      const user = {
        id: randomBytes(16).toString("hex"),
        name: body.name.trim(),
        mobileNumber,
        email,
        passwordSalt: salt.toString("hex"),
        passwordHash: scryptSync(body.password, salt, 64).toString("hex"),
        role: "customer",
        createdAt: new Date().toISOString(),
        archived: false,
        updatedAt: new Date().toISOString(),
      };
      store.users.push(user);
      loyaltyCore.createMember(store, {
        userId: user.id,
        fullName: user.name,
        mobileNumber,
        email,
      });
      return { user };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    await setSession(response, result.user);
    jsonResponse(response, 201, { user: safeUser(result.user) });
    return;
  }

  if (request.method === "POST" && pathname === "/api/auth/login") {
    const body = await readJson(request);
    if (body.role === "admin") {
      const staticCredentialsValid = body.username === ADMIN_USERNAME &&
        typeof body.password === "string" &&
        timingSafeEqual(
          scryptSync(body.password, adminSalt, 64),
          adminPasswordHash,
        );
      if (staticCredentialsValid) {
        const admin = { id: "admin", name: "Suarez Farms Admin", role: "admin" };
        await setSession(response, admin);
        jsonResponse(response, 200, { user: safeUser(admin) });
        return;
      }
      const store = await readStore();
      const identifier = String(body.username || "").trim().toLowerCase();
      const user = store.users.find((candidate) =>
        candidate.role === "admin" &&
        !candidate.archived &&
        (candidate.email === identifier ||
          candidate.mobileNumber === normalizeMobileNumber(identifier) ||
          candidate.id === identifier),
      );
      const salt = user ? Buffer.from(user.passwordSalt, "hex") : Buffer.alloc(16);
      const expectedHash = user ? Buffer.from(user.passwordHash, "hex") : Buffer.alloc(64);
      const submittedHash = scryptSync(typeof body.password === "string" ? body.password : "", salt, 64);
      if (!user || !timingSafeEqual(submittedHash, expectedHash)) {
        sendError(response, 401, "Incorrect admin username or password.");
        return;
      }
      await setSession(response, user);
      jsonResponse(response, 200, { user: safeUser(user) });
      return;
    }

    if (body.role !== "customer" ||
      !(validEmail(body.email) || validMobileNumber(body.email)) ||
      typeof body.password !== "string") {
      sendError(response, 400, "Enter your account email or mobile number and password.");
      return;
    }
    const store = await readStore();
    const identifier = body.email.trim().toLowerCase();
    const user = validEmail(identifier)
      ? store.users.find((candidate) => candidate.email === identifier)
      : store.users.find((candidate) => candidate.mobileNumber === normalizeMobileNumber(identifier));
    if (user?.archived) {
      sendError(response, 401, "This account is archived. Please contact Suarez Farms.");
      return;
    }
    const salt = user ? Buffer.from(user.passwordSalt, "hex") : Buffer.alloc(16);
    const expectedHash = user ? Buffer.from(user.passwordHash, "hex") : Buffer.alloc(64);
    const submittedHash = scryptSync(body.password, salt, 64);
    if (!user || !timingSafeEqual(submittedHash, expectedHash)) {
      sendError(response, 401, "Incorrect email or password.");
      return;
    }
    await setSession(response, user);
    jsonResponse(response, 200, { user: safeUser(user) });
    return;
  }

  if (request.method === "POST" && pathname === "/api/auth/logout") {
    const session = await getSession(request);
    if (session) {
      if (isSupabaseMode()) {
        const tokenHash = createHash("sha256").update(session.token).digest("hex");
        await updateStore((store) => {
          store.sessions = store.sessions.filter((entry) => entry.tokenHash !== tokenHash);
        });
      } else {
        localSessions.delete(session.token);
      }
    }
    response.setHeader("Set-Cookie", "sf_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
    jsonResponse(response, 200, { ok: true });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/users") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, {
      users: store.users.map(publicAdminUser).sort((left, right) =>
        right.createdAt.localeCompare(left.createdAt)),
    });
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/users") {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const body = await readJson(request);
    if (!validText(body.name, 80) || !validMobileNumber(body.mobileNumber)) {
      sendError(response, 400, "Enter a name and valid Philippine mobile number.");
      return;
    }
    if (body.email !== undefined && body.email !== "" && !validEmail(body.email)) {
      sendError(response, 400, "Enter a valid email address or leave it blank.");
      return;
    }
    if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128) {
      sendError(response, 400, "Password must be between 8 and 128 characters.");
      return;
    }
    if (!["customer", "admin"].includes(body.role)) {
      sendError(response, 400, "Choose a valid user role.");
      return;
    }
    const result = await updateStore((store) => {
      const email = (body.email || "").trim().toLowerCase();
      const mobileNumber = normalizeMobileNumber(body.mobileNumber);
      if (email && store.users.some((user) => user.email === email)) {
        return { error: "An account with that email already exists.", statusCode: 409 };
      }
      if (store.users.some((user) => user.mobileNumber === mobileNumber) ||
        loyaltyCore.ensureLoyalty(store).members.some((member) =>
          member.mobileNumber === mobileNumber)) {
        return { error: "An account already uses this mobile number.", statusCode: 409 };
      }
      const now = new Date().toISOString();
      const salt = randomBytes(16);
      const user = {
        id: randomBytes(16).toString("hex"),
        name: body.name.trim(),
        mobileNumber,
        email,
        passwordSalt: salt.toString("hex"),
        passwordHash: scryptSync(body.password, salt, 64).toString("hex"),
        role: body.role,
        createdAt: now,
        archived: body.status === "archived",
        updatedAt: now,
      };
      store.users.push(user);
      if (user.role === "customer") {
        loyaltyCore.createMember(store, {
          userId: user.id,
          fullName: user.name,
          mobileNumber,
          email,
        });
      }
      return { user };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    jsonResponse(response, 201, { user: publicAdminUser(result.user) });
    return;
  }

  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([a-f0-9]{32})$/);
  if (request.method === "PATCH" && adminUserMatch) {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const userId = adminUserMatch[1];
    if (admin.id === userId) {
      sendError(response, 400, "You cannot archive or edit your currently logged-in admin account.");
      return;
    }
    const body = await readJson(request);
    const result = await updateStore((store) => {
      const user = store.users.find((candidate) => candidate.id === userId);
      if (!user) return { error: "User not found.", statusCode: 404 };
      if (body.name !== undefined && !validText(body.name, 80)) {
        return { error: "Enter a valid name.", statusCode: 400 };
      }
      if (body.email !== undefined && body.email !== "" && !validEmail(body.email)) {
        return { error: "Enter a valid email address.", statusCode: 400 };
      }
      if (body.mobileNumber !== undefined && !validMobileNumber(body.mobileNumber)) {
        return { error: "Enter a valid Philippine mobile number.", statusCode: 400 };
      }
      if (body.role !== undefined && !["customer", "admin"].includes(body.role)) {
        return { error: "Choose a valid user role.", statusCode: 400 };
      }
      if (body.status !== undefined && !["active", "archived"].includes(body.status)) {
        return { error: "Choose a valid user status.", statusCode: 400 };
      }
      if (body.password !== undefined &&
        (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128)) {
        return { error: "Password must be between 8 and 128 characters.", statusCode: 400 };
      }
      const email = body.email === undefined
        ? user.email
        : body.email.trim().toLowerCase();
      const mobileNumber = body.mobileNumber === undefined
        ? user.mobileNumber
        : normalizeMobileNumber(body.mobileNumber);
      if (email && store.users.some((candidate) =>
        candidate.id !== userId && candidate.email === email)) {
        return { error: "An account with that email already exists.", statusCode: 409 };
      }
      if (store.users.some((candidate) =>
        candidate.id !== userId && candidate.mobileNumber === mobileNumber)) {
        return { error: "An account already uses this mobile number.", statusCode: 409 };
      }
      if (body.name !== undefined) user.name = body.name.trim();
      user.email = email;
      user.mobileNumber = mobileNumber;
      if (body.role !== undefined) user.role = body.role;
      if (body.status !== undefined) user.archived = body.status === "archived";
      if (body.password !== undefined) {
        const salt = randomBytes(16);
        user.passwordSalt = salt.toString("hex");
        user.passwordHash = scryptSync(body.password, salt, 64).toString("hex");
      }
      user.updatedAt = new Date().toISOString();
      return { user };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    jsonResponse(response, 200, { user: publicAdminUser(result.user) });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/menu") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, { menu: store.menu.map(publicMenuItem) });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/categories") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    jsonResponse(response, 200, { categories: store.categories });
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/categories") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    if (!validText(body.name, 40)) {
      sendError(response, 400, "Enter a category name (up to 40 characters).");
      return;
    }
    const result = await updateStore((store) => {
      const name = body.name.trim();
      const existing = store.categories.find(
        (category) => category.toLocaleLowerCase() === name.toLocaleLowerCase(),
      );
      if (existing) return { category: existing, created: false };
      store.categories.push(name);
      return { category: name, created: true };
    });
    jsonResponse(response, result.created ? 201 : 200, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/menu") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    const error = validateMenuItem(body);
    if (error || body.removePhoto) {
      sendError(response, 400, error || "A new menu item cannot remove an existing photo.");
      return;
    }
    const photoUrl = await saveMenuPhoto(body.photo);
    let item;
    try {
      item = await updateStore((store) => {
        const category = store.categories.find(
          (name) => name.toLocaleLowerCase() === body.category.trim().toLocaleLowerCase(),
        );
        if (!category) {
          return { error: "Choose an existing category or create a new one.", statusCode: 400 };
        }
        const newItem = {
          id: randomBytes(12).toString("hex"),
          name: body.name.trim(),
          category,
          subcategory: (body.subcategory || "").trim(),
          description: body.description.trim(),
          price: Number(Number(body.price).toFixed(2)),
          available: body.available,
          photoUrl,
          photoAltText: body.photoAltText?.trim() || body.name.trim(),
        };
        store.menu.push(newItem);
        return { item: newItem };
      });
    } catch (error) {
      await removeMenuPhoto(photoUrl);
      throw error;
    }
    if (item.error) {
      await removeMenuPhoto(photoUrl);
      sendError(response, item.statusCode, item.error);
      return;
    }
    jsonResponse(response, 201, item);
    return;
  }

  const menuItemMatch = pathname.match(/^\/api\/admin\/menu\/([a-f0-9]{24})$/);
  if (menuItemMatch && request.method === "PUT") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    const error = validateMenuItem(body);
    if (error) {
      sendError(response, 400, error);
      return;
    }
    const photoUrl = await saveMenuPhoto(body.photo);
    let previousPhotoUrl;
    let result;
    try {
      result = await updateStore((store) => {
        const item = store.menu.find((candidate) => candidate.id === menuItemMatch[1]);
        if (!item) return { error: "Menu item not found.", statusCode: 404 };
        const category = store.categories.find(
          (name) => name.toLocaleLowerCase() === body.category.trim().toLocaleLowerCase(),
        );
        if (!category) {
          return { error: "Choose an existing category or create a new one.", statusCode: 400 };
        }
        previousPhotoUrl = item.photoUrl;
        Object.assign(item, {
          name: body.name.trim(),
          category,
          subcategory: (body.subcategory || "").trim(),
          description: body.description.trim(),
          price: Number(Number(body.price).toFixed(2)),
          available: body.available,
          photoAltText: body.photoAltText?.trim() || body.name.trim(),
        });
        if (photoUrl) item.photoUrl = photoUrl;
        else if (body.removePhoto) delete item.photoUrl;
        return { item };
      });
    } catch (error) {
      await removeMenuPhoto(photoUrl);
      throw error;
    }
    if (result.error) {
      await removeMenuPhoto(photoUrl);
      sendError(response, result.statusCode, result.error);
      return;
    }
    if (photoUrl || body.removePhoto) await removeMenuPhoto(previousPhotoUrl);
    jsonResponse(response, 200, { item: result.item });
    return;
  }

  if (menuItemMatch && request.method === "DELETE") {
    if (!(await requireRole(request, response, "admin"))) return;
    const result = await updateStore((store) => {
      const index = store.menu.findIndex((item) => item.id === menuItemMatch[1]);
      if (index < 0) return { error: "Menu item not found.", statusCode: 404 };
      const [item] = store.menu.splice(index, 1);
      return { ok: true, photoUrl: item.photoUrl };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    await removeMenuPhoto(result.photoUrl);
    jsonResponse(response, 200, { ok: true });
    return;
  }

  if (request.method === "GET" && pathname === "/api/orders/mine") {
    const customer = await requireRole(request, response, "customer");
    if (!customer) return;
    const store = await readStore();
    const orders = store.orders
      .filter((order) => order.customerId === customer.id)
      .map((order) => publicOrder(order));
    jsonResponse(response, 200, { orders });
    return;
  }

  if (request.method === "GET" && pathname === "/api/orders/lookup") {
    if (!checkOrderLookupRateLimit(request)) {
      sendError(response, 429, "Too many lookup attempts. Please wait and try again.");
      return;
    }
    const reference = url.searchParams.get("reference") || "";
    const trackingToken = url.searchParams.get("token") || "";
    if ((!reference || !/^\d{13}$/.test(reference)) &&
      !/^[a-f0-9]{48}$/.test(trackingToken)) {
      sendError(response, 400, "Enter a valid GCash reference or order tracking link.");
      return;
    }
    const store = await readStore();
    const trackingTokenHash = trackingToken
      ? createHash("sha256").update(trackingToken).digest("hex")
      : "";
    const order = reference && /^\d{13}$/.test(reference)
      ? store.orders.find((candidate) => candidate.gcashReference === reference)
      : store.orders.find((candidate) => {
        const storedHash = candidate.guestTrackingTokenHash;
        if (typeof storedHash !== "string" || !/^[a-f0-9]{64}$/.test(storedHash)) return false;
        return timingSafeEqual(Buffer.from(storedHash, "hex"), Buffer.from(trackingTokenHash, "hex"));
      });
    if (!order) {
      sendError(response, 404, "No order was found for those tracking details.");
      return;
    }
    jsonResponse(response, 200, { order: publicOrder(order) });
    return;
  }

  const receiptMatch = pathname.match(/^\/api\/orders\/([A-F0-9]{16})\/receipt$/);
  if (request.method === "GET" && receiptMatch) {
    const store = await readStore();
    const order = store.orders.find((candidate) => candidate.id === receiptMatch[1]);
    if (!order || !order.receiptPath) {
      sendError(response, 404, "Receipt image not found.");
      return;
    }
    const session = await getSession(request);
    const reference = url.searchParams.get("reference") || "";
    const isOwner = session?.user.role === "customer" && session.user.id === order.customerId;
    const isAdmin = session?.user.role === "admin";
    const isGuestWithReference = reference.length > 0 && reference === order.gcashReference;
    if (!isOwner && !isAdmin && !isGuestWithReference) {
      sendError(response, 404, "Receipt image not found.");
      return;
    }
    try {
      await serveProtectedImage(order.receiptPath, ORDER_RECEIPT_DIR, response);
    } catch (error) {
      if (error.code === "ENOENT") {
        sendError(response, 404, "Receipt image not found.");
        return;
      }
      throw error;
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/orders") {
    const session = await getSession(request);
    if (session?.user.role === "admin") {
      sendError(response, 403, "Sign out of the admin account before placing a customer order.");
      return;
    }
    const customer = session?.user.role === "customer" ? session.user : null;
    const body = await readJson(request);
    if (!["dine_in", "reserve_table", "takeout", "delivery"].includes(body.orderMode)) {
      sendError(response, 400, "Choose dine in, reserve table, take out, or delivery.");
      return;
    }
    if (body.orderMode === "reserve_table" &&
      (typeof body.tableId !== "string" || !body.tableId)) {
      sendError(response, 400, "Choose an available table for your reservation.");
      return;
    }
    if (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 500)) {
      sendError(response, 400, "Notes must be 500 characters or fewer.");
      return;
    }
    if (!["gcash", "cash"].includes(body.paymentMethod) ||
      (body.orderMode === "delivery" && body.paymentMethod !== "gcash")) {
      sendError(response, 400, "Delivery orders must be paid with GCash. Choose a valid payment method.");
      return;
    }
    if (body.paymentMethod === "gcash" &&
      (typeof body.gcashReference !== "string" || !/^\d{13}$/.test(body.gcashReference.trim()))) {
      sendError(response, 400, "Enter the 13-digit GCash reference number.");
      return;
    }
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
      sendError(response, 400, "Add at least one menu item to your order.");
      return;
    }
    if (!customer && (!validText(body.customerName, 80) || !validEmail(body.customerEmail))) {
      sendError(response, 400, "Enter your name and a valid email address for guest checkout.");
      return;
    }
    const storefront = await readStore();
    const paymentConfig = storefrontPaymentConfig(storefront.settings);
    if (body.orderMode === "delivery" && !paymentConfig.deliveryEnabled) {
      sendError(response, 409, "Delivery is currently unavailable because no rider is available.");
      return;
    }
    if (body.paymentMethod === "gcash" && !paymentConfig.configured) {
      sendError(response, 503, "GCash merchant details and QR code have not been configured by the shop.");
      return;
    }
    let deliveryRate = null;
    if (body.orderMode === "delivery") {
      if (typeof body.distanceKm !== "number" || !Number.isFinite(body.distanceKm) ||
        body.distanceKm < 0.1 || body.distanceKm > 100 ||
        !validText(body.deliveryAddress, 240)) {
        sendError(response, 400, "Enter a delivery address and a one-way distance from 0.1 to 100 KM.");
        return;
      }
      if (body.distanceSource !== undefined &&
        !DELIVERY_DISTANCE_SOURCES.has(body.distanceSource)) {
        sendError(response, 400, "Choose Google Maps, OpenStreetMap, or manual KM as the distance source.");
        return;
      }
      deliveryRate = deliveryRateFor();
      if (deliveryRate === null) {
        sendError(response, 400, "Delivery is available from 9:00 AM to 9:00 PM. Please place your order during delivery hours.");
        return;
      }
    }
    if (body.items.some((item) => !item || typeof item.id !== "string" ||
      item.id.length > 64 || !Number.isInteger(item.quantity) ||
      item.quantity < 1 || item.quantity > 20)) {
      sendError(response, 400, "Each order item needs a valid quantity from 1 to 20.");
      return;
    }

    const guestTrackingToken = customer ? null : randomBytes(24).toString("hex");
    const receiptFilename = body.receiptImage === undefined
      ? null
      : await saveImageDataUrl(body.receiptImage, ORDER_RECEIPT_DIR);
    let result;
    try {
      result = await updateStore((store) => {
        if (body.orderMode === "reserve_table") {
          const table = storeTables(store.settings).find((entry) => entry.id === body.tableId);
          if (!table || !table.available) {
            return { error: "That table is no longer available.", statusCode: 409 };
          }
        }
        if (body.paymentMethod === "gcash" &&
          store.orders.some((order) => order.gcashReference === body.gcashReference.trim())) {
          return {
            error: "That GCash reference number has already been submitted.",
            statusCode: 409,
          };
        }
        const orderItems = [];
        let mealBoxCount = 0;
        for (const requested of body.items) {
          const item = MENU_DATA.find((candidate) =>
            candidate.id === requested.id && candidate.available,
          ) || store.menu.find((candidate) =>
            candidate.id === requested.id && candidate.available,
          );
          if (!item) {
            return { error: "An item in your cart is no longer available.", statusCode: 400 };
          }
          const options = requested.options && typeof requested.options === "object"
            ? requested.options
            : {};
          const addons = Array.isArray(options.addons) ? options.addons : [];
          if (addons.length > 8 || addons.some((id) => typeof id !== "string") ||
            new Set(addons).size !== addons.length) {
            return { error: "Choose valid add-ons for each drink.", statusCode: 400 };
          }
          const isStaticMenuItem = MENU_DATA.includes(item);
          const isCustomizable = !isStaticMenuItem && publicMenuItem(item).customizable;
          if (!isCustomizable) mealBoxCount += requested.quantity;
          const size = options.size || "12 oz";
          const temperature = options.temperature || "Iced";
          const milk = options.milk || "Whole milk";
          const sugar = options.sugar || "100%";
          if (isCustomizable && (
            !["12 oz", "16 oz", "22 oz"].includes(size) ||
            !["Hot", "Iced"].includes(temperature) ||
            !["Whole milk", "Oat milk", "Almond milk", "None"].includes(milk) ||
            !["0%", "25%", "50%", "75%", "100%"].includes(sugar)
          )) {
            return { error: "Choose valid drink customizations.", statusCode: 400 };
          }
          if (!isCustomizable && addons.length) {
            return { error: "Add-ons are only available for drinks.", statusCode: 400 };
          }
          const selectedVariant = isStaticMenuItem && Array.isArray(item.variants)
            ? item.variants.find((variant) =>
              variant.id === (options.variant || item.variants[0]?.id))
            : null;
          if (isStaticMenuItem && Array.isArray(item.variants) && !selectedVariant) {
            return { error: "Choose a valid menu option.", statusCode: 400 };
          }
          const selectedAddons = addons.map((id) =>
            store.addons.find((addon) => addon.id === id && addon.available),
          );
          if (selectedAddons.some((addon) => !addon)) {
            return { error: "An add-on is no longer available.", statusCode: 400 };
          }
          const addonTotal = selectedAddons.reduce(
            (sum, addon) => sum + Math.round(addon.price * 100),
            0,
          );
          const unitPrice = selectedVariant ? selectedVariant.price : item.price;
          orderItems.push({
            id: item.id,
            name: item.name,
            description: item.description || "",
            unitPrice: (Math.round(unitPrice * 100) + addonTotal) / 100,
            quantity: requested.quantity,
            customizations: selectedVariant ? {
              variant: selectedVariant.label,
            } : isCustomizable ? {
              size,
              temperature,
              milk,
              sugar,
              addons: selectedAddons.map(({ id, name, price }) => ({ id, name, price })),
            } : {},
          });
        }
        let itemsTotalCents = orderItems.reduce(
          (sum, item) => sum + Math.round(item.unitPrice * 100) * item.quantity,
          0,
        );
        let loyaltyDiscountCents = 0;
        let rewardRedemption = null;
        if (body.rewardRedemptionId !== undefined) {
          if (!customer) {
            return { error: "Sign in to use a Carabao Stars reward.", statusCode: 403 };
          }
          const loyalty = loyaltyCore.ensureLoyalty(store);
          const member = loyaltyCore.memberForUser(loyalty, customer.id);
          rewardRedemption = loyalty.redemptions.find((entry) =>
            entry.id === body.rewardRedemptionId &&
            entry.memberId === member?.id &&
            entry.rewardType === "discount" &&
            entry.status === "issued",
          );
          if (!rewardRedemption) {
            return { error: "That discount reward is no longer available.", statusCode: 409 };
          }
          loyaltyDiscountCents = Math.min(
            itemsTotalCents,
            Math.round(rewardRedemption.discountAmount * 100),
          );
        }
        const packaging = body.orderMode === "takeout"
          ? {
            utensilsFee: 5,
            mealBoxCount,
            mealBoxUnitFee: 10,
            mealBoxFee: mealBoxCount * 10,
            paperBag: mealBoxCount >= 3,
          }
          : null;
        const deliveryFee = body.orderMode === "delivery"
          ? Math.round(body.distanceKm * 2 * deliveryRate * 100) / 100
          : 0;
        const packagingTotalCents = packaging
          ? Math.round((packaging.utensilsFee + packaging.mealBoxFee) * 100)
          : 0;
        const totalInCents = Math.max(0, itemsTotalCents - loyaltyDiscountCents) + packagingTotalCents +
          Math.round(deliveryFee * 100);
        const orderId = randomBytes(8).toString("hex").toUpperCase();
        const order = {
          id: orderId,
          customerId: customer?.id || `guest_${randomBytes(12).toString("hex")}`,
          customerName: customer?.name || body.customerName.trim(),
          customerEmail: customer
            ? customer.email
            : body.customerEmail.trim().toLowerCase(),
          items: orderItems,
          orderMode: body.orderMode,
          tableId: body.orderMode === "reserve_table" ? body.tableId : null,
          notes: typeof body.notes === "string" ? body.notes.trim() : "",
          packaging,
          distanceKm: body.orderMode === "delivery" ? body.distanceKm : null,
          distanceSource: body.orderMode === "delivery"
            ? body.distanceSource || "Manual KM entry"
            : "",
          deliveryFee,
          deliveryAddress: body.orderMode === "delivery" ? body.deliveryAddress.trim() : "",
          total: totalInCents / 100,
          eligibleItemsAmount: Math.max(0, itemsTotalCents - loyaltyDiscountCents) / 100,
          loyaltyDiscountAmount: loyaltyDiscountCents / 100,
          loyaltyRewardRedemptionId: rewardRedemption?.id || null,
          paymentMethod: body.paymentMethod,
          gcashReference: body.paymentMethod === "gcash" ? body.gcashReference.trim() : "",
          paymentStatus: body.paymentMethod === "gcash" ? "pending" : "pending_at_counter",
          status: body.paymentMethod === "gcash" ? "pending_verification" : "received",
          createdAt: new Date().toISOString(),
          receiptPath: receiptFilename,
          verifiedAt: null,
          guestTrackingTokenHash: guestTrackingToken
            ? createHash("sha256").update(guestTrackingToken).digest("hex")
            : null,
        };
        if (body.orderMode === "reserve_table") {
          const tables = storeTables(store.settings).map((table) =>
            table.id === body.tableId ? { ...table, available: false } : table,
          );
          store.settings.tables_json = JSON.stringify(tables);
        }
        if (rewardRedemption) {
          rewardRedemption.status = "applied";
          rewardRedemption.orderId = order.id;
          rewardRedemption.appliedAt = order.createdAt;
        }
        store.orders.unshift(order);
        return { order };
      });
    } catch (error) {
      await removeImageAsset(ORDER_RECEIPT_DIR, receiptFilename);
      throw error;
    }
    if (result.error) {
      await removeImageAsset(ORDER_RECEIPT_DIR, receiptFilename);
      sendError(response, result.statusCode, result.error);
      return;
    }
    jsonResponse(response, 201, {
      order: publicOrder(result.order),
      ...(guestTrackingToken ? { trackingToken: guestTrackingToken } : {}),
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/dashboard") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    const shopDate = (value) => {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date(value));
      const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
      return `${values.year}-${values.month}-${values.day}`;
    };
    const today = shopDate(Date.now());
    const itemSales = new Map();
    for (const order of store.orders) {
      if (order.status === "cancelled") continue;
      for (const item of order.items) {
        const current = itemSales.get(item.name) || 0;
        itemSales.set(item.name, current + item.quantity);
      }
    }
    const bestSelling = [...itemSales.entries()].sort((left, right) => right[1] - left[1])[0];
    const paidSalesByDay = new Map();
    for (const order of store.orders) {
      if (order.paymentStatus !== "paid" || order.status === "cancelled") continue;
      const date = shopDate(order.createdAt);
      const current = paidSalesByDay.get(date) || { revenue: 0, orders: 0 };
      current.revenue += order.total;
      current.orders += 1;
      paidSalesByDay.set(date, current);
    }
    const dailySales = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
      const key = shopDate(date);
      const sales = paidSalesByDay.get(key) || { revenue: 0, orders: 0 };
      dailySales.push({ date: key, revenue: sales.revenue, orders: sales.orders });
    }
    jsonResponse(response, 200, {
      todayRevenue: store.orders
        .filter((order) => shopDate(order.createdAt) === today &&
          order.paymentStatus === "paid" && order.status !== "cancelled")
        .reduce((sum, order) => sum + order.total, 0),
      pendingVerifications: store.orders.filter((order) =>
        order.paymentStatus === "pending" && order.status === "pending_verification",
      ).length,
      totalOrders: store.orders.length,
      bestSellingItem: bestSelling ? { name: bestSelling[0], quantity: bestSelling[1] } : null,
      dailySales,
      topSellingItems: [...itemSales.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 5)
        .map(([name, quantity]) => ({ name, quantity })),
    });
    return;
  }

  if (request.method === "DELETE" && pathname === "/api/admin/orders") {
    if (!(await requireRole(request, response, "admin"))) return;
    const result = await updateStore((store) => {
      const deletedCount = store.orders.length;
      const receiptPaths = store.orders
        .map((order) => order.receiptPath)
        .filter(Boolean);
      store.orders = [];
      return { deletedCount, receiptPaths };
    });
    await Promise.all(result.receiptPaths.map((receiptPath) =>
      removeImageAsset(ORDER_RECEIPT_DIR, receiptPath)));
    jsonResponse(response, 200, {
      deletedCount: result.deletedCount,
      message: `${result.deletedCount} orders deleted.`,
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/orders") {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    const search = (url.searchParams.get("q") || "").trim().toLocaleLowerCase();
    const status = url.searchParams.get("status") || "";
    const paymentStatus = url.searchParams.get("paymentStatus") || "";
    const validStatuses = ["pending_verification", "received", "preparing", "ready", "completed", "cancelled"];
    if (search.length > 120 || (status && !validStatuses.includes(status)) ||
      (paymentStatus && !["pending", "pending_at_counter", "paid", "rejected"].includes(paymentStatus))) {
      sendError(response, 400, "Invalid order search or filter.");
      return;
    }
    const orders = store.orders.filter((order) => {
      if (status && order.status !== status) return false;
      if (paymentStatus && order.paymentStatus !== paymentStatus) return false;
      if (!search) return true;
      return [
        order.id,
        order.customerName,
        order.customerEmail,
        order.gcashReference,
        ...order.items.map((item) => item.name),
      ].some((value) => value.toLocaleLowerCase().includes(search));
    }).map((order) => publicOrder(order, true));
    jsonResponse(response, 200, { orders });
    return;
  }

  const adminReceiptMatch = pathname.match(/^\/api\/admin\/orders\/([A-F0-9]{16})\/receipt$/);
  if (request.method === "GET" && adminReceiptMatch) {
    if (!(await requireRole(request, response, "admin"))) return;
    const store = await readStore();
    const order = store.orders.find((candidate) => candidate.id === adminReceiptMatch[1]);
    if (!order || !order.receiptPath) {
      sendError(response, 404, "Receipt image not found.");
      return;
    }
    try {
      await serveProtectedImage(order.receiptPath, ORDER_RECEIPT_DIR, response);
    } catch (error) {
      if (error.code === "ENOENT") {
        sendError(response, 404, "Receipt image not found.");
        return;
      }
      throw error;
    }
    return;
  }

  const refundMatch = pathname.match(/^\/api\/admin\/orders\/([A-F0-9]{16})\/refund$/);
  if (refundMatch && request.method === "POST") {
    const admin = await requireRole(request, response, "admin");
    if (!admin) return;
    const body = await readJson(request);
    const refundCents = Math.round(Number(body.amount) * 100);
    if (!Number.isSafeInteger(refundCents) || refundCents <= 0 ||
      typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 500 ||
      typeof body.transactionKey !== "string" || !/^[a-f0-9-]{16,64}$/i.test(body.transactionKey)) {
      sendError(response, 400, "Enter a positive refund amount, a required reason, and a valid request key.");
      return;
    }
    const result = await updateStore((store) => {
      const order = store.orders.find((candidate) => candidate.id === refundMatch[1]);
      if (!order) return { error: "Order not found.", statusCode: 404 };
      const loyalty = loyaltyCore.ensureLoyalty(store);
      const previous = loyalty.transactions.find((entry) =>
        entry.idempotencyKey === `refund:${body.transactionKey}`,
      );
      if (previous) {
        if (previous.orderId !== order.id || previous.amountCents !== refundCents ||
          previous.reason !== body.reason.trim()) {
          return { error: "This refund request key has already been used with different details.", statusCode: 409 };
        }
        return { transaction: previous, refundedAmount: (order.loyaltyRefundedCents || 0) / 100 };
      }
      const available = Math.round((order.eligibleItemsAmount || 0) * 100) -
        (order.loyaltyRefundedCents || 0);
      if (refundCents > available) {
        return { error: "Refund exceeds the remaining eligible item amount for this order.", statusCode: 409 };
      }
      const transaction = loyaltyCore.reverseOrder(store, {
        order,
        amountCents: refundCents,
        reason: body.reason,
        actorId: admin.id,
        transactionKey: body.transactionKey,
        reverseReward: refundCents === available,
      });
      if (!(order.refundHistory || []).some((entry) => entry.transactionKey === body.transactionKey)) {
        order.refundHistory = [...(order.refundHistory || []), {
          amountCents: refundCents,
          reason: body.reason.trim(),
          actorId: admin.id,
          transactionKey: body.transactionKey,
          createdAt: new Date().toISOString(),
        }];
      }
      return { transaction, refundedAmount: (order.loyaltyRefundedCents || 0) / 100 };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    jsonResponse(response, 200, result);
    return;
  }

  const orderMatch = pathname.match(/^\/api\/admin\/orders\/([A-F0-9]{16})$/);
  if (orderMatch && request.method === "PATCH") {
    if (!(await requireRole(request, response, "admin"))) return;
    const body = await readJson(request);
    const validStatuses = ["pending_verification", "received", "preparing", "ready", "completed", "cancelled"];
    if (body.status !== undefined && !validStatuses.includes(body.status)) {
      sendError(response, 400, "Choose a valid order status.");
      return;
    }
    if (body.paymentStatus !== undefined &&
      !["pending", "pending_at_counter", "paid", "rejected"].includes(body.paymentStatus)) {
      sendError(response, 400, "Choose a valid payment status.");
      return;
    }
    if (body.action !== undefined && !["verify", "reject", "mark_paid"].includes(body.action)) {
      sendError(response, 400, "Choose a valid payment action.");
      return;
    }
    const result = await updateStore((store) => {
      const order = store.orders.find((candidate) => candidate.id === orderMatch[1]);
      if (!order) return { error: "Order not found.", statusCode: 404 };
      const wasCancelled = order.status === "cancelled";
      if (body.action === "verify") {
        order.paymentStatus = "paid";
        order.status = "preparing";
        order.verifiedAt = new Date().toISOString();
      } else if (body.action === "mark_paid") {
        order.paymentStatus = "paid";
        order.verifiedAt = new Date().toISOString();
      } else if (body.action === "reject") {
        order.paymentStatus = "rejected";
        order.status = "cancelled";
      }
      if (body.status !== undefined) order.status = body.status;
      if (body.paymentStatus !== undefined) order.paymentStatus = body.paymentStatus;
      if (order.paymentStatus === "paid" && order.status === "completed") {
        loyaltyCore.earnOrder(store, {
          userId: order.customerId,
          orderId: order.id,
          orderType: ({
            dine_in: "Dine-in",
            takeout: "Takeout",
            delivery: "Delivery",
            advance: "Advance order/reservation",
          })[order.orderMode] || order.orderMode,
          eligibleSpendCents: Math.round(
            (order.eligibleItemsAmount ?? order.total) * 100,
          ),
          earnedAt: new Date(),
        });
      }
      if (order.status === "cancelled" && !wasCancelled) {
        const earn = loyaltyCore.ensureLoyalty(store).transactions.find((entry) =>
          entry.idempotencyKey === `order-earn:${order.id}`,
        );
        const refundCents = earn
          ? Math.max(0, earn.eligibleSpendCents - (order.loyaltyRefundedCents || 0))
          : 0;
        if (refundCents > 0 || order.loyaltyRewardRedemptionId) {
          loyaltyCore.reverseOrder(store, {
            order,
            amountCents: refundCents,
            reason: "Order cancelled or refunded.",
            actorId: "system",
            reverseReward: true,
          });
        }
      }
      return { order: publicOrder(order, true) };
    });
    if (result.error) {
      sendError(response, result.statusCode, result.error);
      return;
    }
    jsonResponse(response, 200, result);
    return;
  }

  sendError(response, 404, "API endpoint not found.");
}

function isDemoOrder(order) {
  return (
    (order.customerId === "demo_customer_1" &&
      order.customerEmail === "demo1@example.test" &&
      order.gcashReference === "1234567890123") ||
    (order.customerId === "demo_customer_2" &&
      order.customerEmail === "demo2@example.test" &&
      order.gcashReference === "1234567890124")
  );
}

async function initializeStore() {
  await initializeDatabase();
  const store = await readStore();
  if (store.menuCatalogVersion < 10) {
    await updateStore((currentStore) => {
      if (currentStore.menuCatalogVersion >= 10) return;
      currentStore.menu = [];
      currentStore.categories = [];
      currentStore.orders = currentStore.orders.filter((order) => !isDemoOrder(order));
      currentStore.menuCatalogVersion = 10;
    });
  }
}

let initializationPromise;

async function ensureInitialized() {
  if (!initializationPromise) {
    initializationPromise = initializeStore();
  }
  try {
    await initializationPromise;
  } catch (error) {
    initializationPromise = null;
    throw error;
  }
}

async function requestHandler(request, response) {
  try {
    await ensureInitialized();
    await handleRequest(request, response);
  } catch (error) {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    console.error("Request failed:", error);
    if (error.statusCode) {
      sendError(response, error.statusCode, error.message);
      return;
    }
    sendError(response, 500, "An unexpected server error occurred.");
  }
}

if (require.main === module) {
  ensureInitialized().then(() => {
    http.createServer(requestHandler).listen(PORT, "127.0.0.1", () => {
      console.log(`Suarez Farms ordering system is available at http://127.0.0.1:${PORT}`);
    });
  }).catch((error) => {
    console.error("Could not initialize the menu catalog:", error);
    process.exitCode = 1;
  });
} else {
  module.exports = requestHandler;
}
