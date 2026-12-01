const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

// Load tokhirgoo.env BEFORE requiring walletApiService (it reads WALLET_API_BASE_URL at load time)
for (const envFile of ["../tokhirgoo/tokhirgoo.env", "../tokhirgoo/local.env"]) {
  const envPath = path.join(__dirname, envFile);
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, "utf-8");
    envContent.split("\n").forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const [key, ...vals] = trimmed.split("=");
      if (key && vals.length) {
        process.env[key.trim()] = vals.join("=").trim().replace(/^["']|["']$/g, "");
      }
    });
  }
}

const walletApiService = require("../services/walletApiService");

const CONCURRENCY = 5;

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current], current);
    }
  });
  await Promise.all(workers);
  return results;
}

async function findRefundedWalletPayments() {
  const uri =
    process.env.MONGODB_URI ||
    process.env.BAAZ ||
    "mongodb://admin:Br1stelback1@127.0.0.1:27017/amarSukh?authSource=admin";

  console.log("Connecting to:", uri.replace(/:([^:@]+)@/, ":****@"));
  await mongoose.connect(uri);
  const mainDb = mongoose.connection.db;

  // Build userId lookup from mainDb walletInvoice + walletPayment
  const [walletInvoices, walletPayments] = await Promise.all([
    mainDb.collection("walletInvoice").find({}, { projection: { walletPaymentId: 1, walletInvoiceId: 1, userId: 1 } }).toArray().catch(() => []),
    mainDb.collection("walletPayment").find({}, { projection: { paymentId: 1, userId: 1 } }).toArray().catch(() => []),
  ]);

  const userByPaymentId = new Map();
  for (const wp of walletPayments) {
    if (wp.paymentId && wp.userId) userByPaymentId.set(String(wp.paymentId), String(wp.userId));
  }
  for (const wi of walletInvoices) {
    if (wi.walletPaymentId && wi.userId && !userByPaymentId.has(String(wi.walletPaymentId))) {
      userByPaymentId.set(String(wi.walletPaymentId), String(wi.userId));
    }
  }

  // Scan all tenant DBs for WALLET_QPAY records marked tulsunEsekh: true
  const dbsInfo = await mainDb.admin().listDatabases();
  const excluded = new Set(["admin", "config", "local"]);
  const tenantDbs = dbsInfo.databases.filter((d) => !excluded.has(d.name));

  const candidates = [];
  for (const dbInfo of tenantDbs) {
    const tDb = mongoose.connection.useDb(dbInfo.name).db;
    const collections = await tDb.listCollections().toArray();
    const qpayColl = collections.find(
      (c) => c.name.toLowerCase().includes("quickqpay") || c.name.toLowerCase() === "qpay",
    )?.name;
    if (!qpayColl) continue;

    const docs = await tDb
      .collection(qpayColl)
      .find({
        source: "WALLET_QPAY",
        tulsunEsekh: true,
        walletPaymentId: { $exists: true, $nin: [null, ""] },
      })
      .sort({ ognoo: -1 })
      .toArray();

    for (const d of docs) {
      candidates.push({
        dbName: dbInfo.name,
        _id: String(d._id),
        baiguullagiinId: String(d.baiguullagiinId || ""),
        barilgiinId: String(d.barilgiinId || ""),
        zakhialgiinDugaar: d.zakhialgiinDugaar || "",
        walletPaymentId: String(d.walletPaymentId),
        ognoo: d.ognoo || null,
        localAmount: d.qpay?.amount ?? null,
        userId: userByPaymentId.get(String(d.walletPaymentId)) || d.userId || "unknown",
      });
    }
  }

  console.log(`Found ${candidates.length} WALLET_QPAY records with tulsunEsekh=true. Checking Wallet API...`);

  const refunded = [];
  const otherNonPaid = [];
  const errors = [];
  let checked = 0;

  await mapLimit(candidates, CONCURRENCY, async (item) => {
    try {
      const live = await walletApiService.getPayment(item.userId, item.walletPaymentId);
      checked++;
      if (checked % 50 === 0 || checked === candidates.length) {
        console.log(`Checked ${checked}/${candidates.length}...`);
      }

      if (!live) {
        errors.push({ ...item, error: "Empty response from Wallet API" });
        return;
      }

      const status = live.paymentStatus || "UNKNOWN";
      if (status === "REFUNDED") {
        refunded.push({
          ...item,
          paymentStatus: status,
          paymentStatusText: live.paymentStatusText || "",
          amount: live.amount ?? item.localAmount,
          totalAmount: live.totalAmount ?? null,
          customerName: live.customerName || "",
          customerAddress: live.customerAddress || "",
          qpayPaymentId: live.qpayPaymentId || "",
          invoiceNo: live.invoiceNo || "",
          trxDate: live.paymentTransactions?.[0]?.trxDate || null,
          trxNo: live.paymentTransactions?.[0]?.trxNo || "",
        });
      } else if (status !== "PAID") {
        otherNonPaid.push({
          ...item,
          paymentStatus: status,
          paymentStatusText: live.paymentStatusText || "",
          amount: live.amount ?? item.localAmount,
        });
      }
    } catch (err) {
      checked++;
      errors.push({ ...item, error: err.message });
    }
  });

  const outJsonPath = path.join(__dirname, "refunded_wallet_payments.json");
  fs.writeFileSync(
    outJsonPath,
    JSON.stringify({ checkedAt: new Date().toISOString(), totalChecked: candidates.length, refunded, otherNonPaid, errors }, null, 2),
    "utf-8",
  );

  console.log("\n=== SUMMARY ===");
  console.log(`Total checked : ${candidates.length}`);
  console.log(`REFUNDED      : ${refunded.length}`);
  console.log(`Other non-PAID: ${otherNonPaid.length}`);
  console.log(`Errors        : ${errors.length}`);
  console.log(`Saved full JSON to: ${outJsonPath}`);

  if (refunded.length > 0) {
    console.log("\n=== REFUNDED PAYMENTS ===");
    console.table(
      refunded.map((r) => ({
        dbName: r.dbName,
        order: r.zakhialgiinDugaar,
        walletPaymentId: r.walletPaymentId,
        amount: r.amount,
        customer: r.customerName,
        address: r.customerAddress,
        ognoo: r.ognoo ? new Date(r.ognoo).toISOString().slice(0, 10) : "",
      })),
    );
  }

  await mongoose.disconnect();
}

findRefundedWalletPayments().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
