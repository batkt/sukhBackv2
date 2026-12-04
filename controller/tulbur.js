const asyncHandler = require("express-async-handler");
const Geree = require("../models/geree");
const BankniiGuilgee = require("../models/bankniiGuilgee");
const Baiguullaga = require("../models/baiguullaga");
const lodash = require("lodash");

async function tooZasya(too) {
  var zassanToo = (await Math.round((too + Number.EPSILON) * 100)) / 100;
  return +zassanToo.toFixed(2);
}

function tooZasyaSync(too) {
  var zassanToo = Math.round((too + Number.EPSILON) * 100) / 100;
  return +zassanToo.toFixed(2);
}

async function daraagiinTulukhOgnooZasya(gereeniiId, tukhainBaaziinKholbolt) {
  var geree = await Geree(tukhainBaaziinKholbolt, true)
    .findById(gereeniiId)
    .select("avlaga");
  var jagsaalt = [];
  if (lodash.isArray(lodash.get(geree, "avlaga.guilgeenuud"))) {
    jagsaalt = lodash.get(geree, "avlaga.guilgeenuud");
  }
  jagsaalt = lodash.filter(jagsaalt, (a) => a.turul != "baritsaa");
  var niitTulsunDun = lodash.sumBy(jagsaalt, function (object) {
    if (object.ognoo < new Date()) return object.tulsunDun;
    else return 0;
  });
  var niitKhyamdral = lodash.sumBy(jagsaalt, function (object) {
    if (object.ognoo < new Date()) return object.khyamdral;
    else return 0;
  });
  niitTulsunDun = niitTulsunDun + niitKhyamdral;
  jagsaalt = lodash.filter(jagsaalt, (a) => a.tulukhDun != null);
  jagsaalt = lodash.orderBy(jagsaalt, ["ognoo"], ["asc"]);
  var tulukhOgnoo;
  if (jagsaalt && jagsaalt.length > 0) tulukhOgnoo = jagsaalt[0].ognoo;
  jagsaalt.forEach((element) => {
    if (niitTulsunDun >= 0) {
      tulukhOgnoo = element.ognoo;
      niitTulsunDun = niitTulsunDun - element.tulukhDun;
    }
  });
  Geree(tukhainBaaziinKholbolt)
    .findByIdAndUpdate(gereeniiId, {
      $set: { daraagiinTulukhOgnoo: tulukhOgnoo },
    })
    .then((result) => {})
    .catch((err) => {});
}

// Extract тоот number from description
// Handles: "147тоот", "134 тоот", "123toot", "605TOOT95393408", "ТООТ147"
// Fallback: "106 ХААНААС: 150000..." — leading digits before ХААНААС
// тоот is always ≤4 digits — phone numbers (8 digits) excluded automatically
function tootOlgokh(desc) {
  if (!desc) return null;
  // digits (1-4) BEFORE тоот keyword: "605TOOT..." → 605
  const before = desc.match(/(\d{1,4})\s*(?:тоот|toot|ТООТ|TOOT)/i);
  if (before) return before[1];
  // digits (1-4) AFTER тоот keyword: "ТООТ147"
  const after = desc.match(/(?:тоот|toot|ТООТ|TOOT)\s*(\d{1,4})(?!\d)/i);
  if (after) return after[1];
  // fallback: leading digits (1-4) before ХААНААС — "106 ХААНААС: ..."
  const khaanFallback = desc.match(/^(\d{1,4})\s+ХААНААС/i);
  if (khaanFallback) return khaanFallback[1];
  return null;
}

// Extract 8-digit Mongolian phone number (starts with 5-9)
// No word boundary needed — handles "TOOT95393408" correctly
function utasOlgokh(desc) {
  if (!desc) return null;
  const m = desc.match(/[5-9]\d{7}/);
  return m ? m[0] : null;
}

// tulultTaniya-д хэрэглэгддэг bankniiGuilgee-ийн талбарууд (бүтэн баримт татахгүй)
const TULULT_GUILGEENII_TALBARUUD =
  "_id bank description TxAddInf tranDesc txnDesc amount drOrCr tranAmount Amt income postDate tranDate TxDt txnDate";

// Банкны гүйлгээний орлогын дүн (зарлага бол 0)
function orjSanDun(guilgee) {
  if (guilgee.bank === "khanbank") return guilgee.amount;
  if (guilgee.bank === "golomt") return guilgee.drOrCr === "Debit" ? 0 : guilgee.tranAmount;
  if (guilgee.bank === "tdb") return guilgee.Amt;
  if (guilgee.bank === "bogd") return guilgee.amount;
  if (guilgee.bank === "trans") return guilgee.income > 0 ? guilgee.income : 0;
  return 0;
}

const tulultTaniya = asyncHandler(async (req, res, next) => {
  try {
    const tukhainBaaziinKholbolt = req.body.tukhainBaaziinKholbolt;
    const Geree = require("../models/geree");
    const guilgeeService = require("../services/guilgeeService");
    const { Dans } = require("zevbackv2");

    var dansnuud = await Dans(tukhainBaaziinKholbolt).find({
      corporateAshiglakhEsekh: true,
      oirkhonTatakhEsekh: { $exists: false },
      baiguullagiinId: req.body.baiguullagiinId,
    }).lean();

    var tulultBolsonToo = 0;
    const GuilgeeAvlaguudModel = require("../models/guilgeeAvlaguud");

    if (dansnuud?.length > 0) {
      for (const dans of dansnuud) {
        // barilgiinId may not be set on older/CGW records — only filter if present
        var match = {
          dansniiDugaar: dans.dugaar,
          baiguullagiinId: dans.baiguullagiinId,
          bank: dans.bank,
          $or: [
            { kholbosonTalbainId: { $size: 0 } },
            { kholbosonTalbainId: { $exists: false } },
          ],
        };
        if (dans.barilgiinId) match.barilgiinId = dans.barilgiinId;
        // Энэ функц cron-оор МИНУТ ТУТАМ, байгууллага бүрээр ажилладаг бөгөөд
        // холбогдоогүй (тааруулж чадаагүй) гүйлгээ бүрийг дахин уншдаг. Тиймээс
        // зөвхөн хэрэгтэй талбаруудыг авч, гүйлгээ бүрт тусдаа query хийхийн
        // оронд дансаар нэг удаа (batch) уншина.
        var guilgeenuud = await BankniiGuilgee(tukhainBaaziinKholbolt, false)
          .find(match)
          .select(TULULT_GUILGEENII_TALBARUUD)
          .lean();

        // 1) Тоот, дүн нь танигдах гүйлгээнүүдийг шүүнэ (DB-гүй, хямд)
        const tanigdsan = [];
        for (const guilgee of guilgeenuud) {
          const desc = guilgee.description || guilgee.TxAddInf || guilgee.tranDesc || guilgee.txnDesc || "";
          const toot = tootOlgokh(desc);
          if (!toot) continue;
          const dun = orjSanDun(guilgee);
          if (!dun || dun <= 0) continue;
          tanigdsan.push({ guilgee, desc, toot, tootStr: String(Number(toot)), dun });
        }
        if (tanigdsan.length === 0) continue;

        // 2) Аль хэдийн журналд бүртгэгдсэнийг НЭГ query-гээр (өмнө нь гүйлгээ бүрт findOne)
        const burtgegdsen = new Map();
        const burtgeliinMuruud = await GuilgeeAvlaguudModel(tukhainBaaziinKholbolt)
          .find({
            bankniiGuilgeeId: { $in: tanigdsan.map((t) => String(t.guilgee._id)) },
            baiguullagiinId: dans.baiguullagiinId,
          })
          .select("_id bankniiGuilgeeId gereeniiId")
          .lean()
          .catch(() => []);
        for (const mur of burtgeliinMuruud) {
          if (!burtgegdsen.has(mur.bankniiGuilgeeId)) burtgegdsen.set(mur.bankniiGuilgeeId, mur);
        }

        // 3) Тохирох гэрээнүүдийг бүх тоотоор НЭГ query-гээр (өмнө нь гүйлгээ бүрт find)
        const shineGuilgeenuud = tanigdsan.filter((t) => !burtgegdsen.has(String(t.guilgee._id)));
        let dansniiGereenuud = [];
        if (shineGuilgeenuud.length > 0) {
          const tootuud = new Set();
          shineGuilgeenuud.forEach((t) => {
            tootuud.add(t.toot);
            tootuud.add(t.tootStr);
          });
          var gereeMatch = {
            baiguullagiinId: dans.baiguullagiinId,
            toot: { $in: [...tootuud] },
            tuluv: { $nin: ["Цуцалсан", "Дууссан"] },
          };
          if (dans.barilgiinId) gereeMatch.barilgiinId = dans.barilgiinId;
          dansniiGereenuud = await Geree(tukhainBaaziinKholbolt, false)
            .find(gereeMatch)
            .select("_id toot barilgiinId gereeniiDugaar orshinSuugchId utas updatedAt")
            .lean();
        }
        console.log(
          `🔍 [ТУЛАЛТ] ${dans.bank} ${dans.dugaar}: холбогдоогүй ${guilgeenuud.length}, тоот танигдсан ${tanigdsan.length}, шинэ ${shineGuilgeenuud.length}`,
        );

        for (const { guilgee, desc, toot, tootStr, dun } of tanigdsan) {
          try {
            const existing = burtgegdsen.get(String(guilgee._id));
            if (existing) {
              console.log(`     ⚠️ Давхардсан — аль хэдийн бүртгэсэн: ${existing._id}`);
              await BankniiGuilgee(tukhainBaaziinKholbolt).findByIdAndUpdate(guilgee._id,
                { $addToSet: { kholbosonTalbainId: String(existing.gereeniiId) } }
              );
              continue;
            }

            // Active contracts matching тоот (terminated ones excluded in the query above)
            var gereenuud = dansniiGereenuud.filter(
              (g) => String(g.toot) === toot || String(g.toot) === tootStr,
            );

            // Narrow by phone if multiple contracts match
            const utas = utasOlgokh(desc);
            if (utas && gereenuud.length > 1) {
              const byUtas = gereenuud.filter(g =>
                Array.isArray(g.utas) ? g.utas.some(u => String(u) === utas) : String(g.utas) === utas
              );
              if (byUtas.length > 0) gereenuud = byUtas;
            }

            if (gereenuud.length === 0) continue;
            if (gereenuud.length > 1) {
              // tiebreaker: pick the most recently updated active contract
              gereenuud.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
              console.log(`     ℹ️  тоот=${toot} — ${gereenuud.length} гэрээ, хамгийн сүүлд идэвхтэй гэрээг авлаа: ${gereenuud[0].gereeniiDugaar}`);
              console.log(`        гэрээнүүд: ${gereenuud.map(g => `${g.gereeniiDugaar}(utas:${(g.utas||[]).join(',')})`).join(' | ')}`);
            }

            const geree = gereenuud[0];

            await guilgeeService.recordPayment(tukhainBaaziinKholbolt, {
              baiguullagiinId: String(dans.baiguullagiinId),
              barilgiinId: String(geree.barilgiinId || dans.barilgiinId || ""),
              gereeniiId: String(geree._id),
              gereeniiDugaar: geree.gereeniiDugaar || "",
              orshinSuugchId: geree.orshinSuugchId || "",
              toot: toot,
              ognoo: guilgee.postDate || guilgee.tranDate || guilgee.TxDt || guilgee.txnDate || new Date(),
              dun: -Math.abs(dun),
              tailbar: `Дансны шилжүүлэг ${toot} тоот`,
              source: "bank",
              bankniiGuilgeeId: String(guilgee._id),
              dansniiDugaar: dans.dugaar,
            });

            await BankniiGuilgee(tukhainBaaziinKholbolt).findByIdAndUpdate(guilgee._id, {
              $addToSet: { kholbosonTalbainId: String(geree._id) },
            });

            tulultBolsonToo++;
            console.log(`✅ [ТУЛАЛТ] тоот=${toot} geree=${geree.gereeniiDugaar} dun=${dun}`);
          } catch (guilgeeAldaa) {
            console.error(`❌ [ТУЛАЛТ] guilgee=${guilgee._id} алдаа:`, guilgeeAldaa?.message);
            // continue to next transaction
          }
        }
      }
    }
    console.log(`🏁 [ТУЛАЛТ] дууслаа — нийт тулалт: ${tulultBolsonToo}`);
    res.status(200).json({ message: "Тулалт амжилттай", tulultBolsonToo });
  } catch (err) {
    next(err);
  }
});

const guilgeeKholbyo = asyncHandler(async (req, res, next) => {
  try {
    const tukhainBaaziinKholbolt = req.body.tukhainBaaziinKholbolt;
    const { bankniiGuilgeeId, gereeniiId } = req.body;

    if (!bankniiGuilgeeId || !gereeniiId) {
      return res.status(400).json({ error: "Гүйлгээний ID эсвэл гэрээний ID байхгүй байна." });
    }

    const GereeModel = require("../models/geree")(tukhainBaaziinKholbolt);
    const BankniiGuilgeeModel = require("../models/bankniiGuilgee")(tukhainBaaziinKholbolt);
    const guilgeeService = require("../services/guilgeeService");

    // Fetch transaction
    const guilgee = await BankniiGuilgeeModel.findById(bankniiGuilgeeId).lean();
    if (!guilgee) {
      return res.status(404).json({ error: "Гүйлгээ олдсонгүй." });
    }

    // Fetch contract
    const geree = await GereeModel.findById(gereeniiId).lean();
    if (!geree) {
      return res.status(404).json({ error: "Гэрээ олдсонгүй." });
    }

    // Get transaction amount
    let dun = 0;
    if (guilgee.bank === "khanbank") dun = guilgee.amount;
    else if (guilgee.bank === "golomt") {
      if (guilgee.drOrCr === "Debit") {
        return res.status(400).json({ error: "Зарлагын гүйлгээ холбох боломжгүй." });
      }
      dun = guilgee.tranAmount;
    }
    else if (guilgee.bank === "tdb") dun = guilgee.Amt;
    else if (guilgee.bank === "bogd") dun = guilgee.amount;
    else if (guilgee.bank === "trans") dun = guilgee.income > 0 ? guilgee.income : 0;

    if (!dun || dun <= 0) {
      return res.status(400).json({ error: "Гүйлгээний дүн буруу байна." });
    }

    const garageUnits = (geree.nemeltTootnuud || [])
      .filter((nt) => String(nt.turul || "").toLowerCase().includes("гараж") || String(nt.turul || "").toLowerCase().includes("garage"))
      .map((nt) => nt.toot);
    const garageNote = garageUnits.length > 0 ? ` (Гараж: ${garageUnits.join(", ")})` : "";

    // Record payment in GuilgeeAvlaguud (ledger)
    await guilgeeService.recordPayment(tukhainBaaziinKholbolt, {
      baiguullagiinId: String(geree.baiguullagiinId),
      barilgiinId: String(geree.barilgiinId || ""),
      gereeniiId: String(geree._id),
      gereeniiDugaar: geree.gereeniiDugaar || "",
      orshinSuugchId: geree.orshinSuugchId || "",
      toot: geree.toot || "",
      ognoo: guilgee.postDate || guilgee.tranDate || guilgee.TxDt || guilgee.txnDate || new Date(),
      dun: -Math.abs(dun),
      tailbar: `Дансны шилжүүлэг ${geree.toot || ""} тоот${garageNote}`,
      source: "bank",
      bankniiGuilgeeId: String(guilgee._id),
      dansniiDugaar: guilgee.dansniiDugaar || "",
    });

    // Link transaction by updating BankniiGuilgee fields
    const nevtersen = req.body.nevtersenAjiltniiToken;
    await BankniiGuilgeeModel.findByIdAndUpdate(bankniiGuilgeeId, {
      $addToSet: {
        kholbosonTalbainId: String(geree._id),
        kholbosonGereeniiId: String(geree._id)
      },
      // Хэн холбосныг хадгална
      $set: {
        kholbosonAjiltniiId: nevtersen?.id ? String(nevtersen.id) : "",
        kholbosonAjiltniiNer: nevtersen?.ner || "",
      },
    });

    // Emit event to update frontend clients
    const io = req.app.get("socketio");
    if (io) {
      io.emit("baiguullagiin" + geree.baiguullagiinId, { turul: "bankniiGuilgeeShine" });
    }

    res.status(200).json({ message: "Амжилттай холбогдлоо", success: true });
  } catch (err) {
    next(err);
  }
});

const guilgeeSalgaya = asyncHandler(async (req, res, next) => {
  try {
    const tukhainBaaziinKholbolt = req.body.tukhainBaaziinKholbolt;
    const { bankniiGuilgeeId } = req.body;

    if (!bankniiGuilgeeId) {
      return res.status(400).json({ error: "Гүйлгээний ID байхгүй байна." });
    }

    const BankniiGuilgeeModel = require("../models/bankniiGuilgee")(tukhainBaaziinKholbolt);
    const GuilgeeAvlaguudModel = require("../models/guilgeeAvlaguud")(tukhainBaaziinKholbolt);

    // Fetch transaction to get its properties (like baiguullagiinId)
    const guilgee = await BankniiGuilgeeModel.findById(bankniiGuilgeeId).lean();
    if (!guilgee) {
      return res.status(404).json({ error: "Гүйлгээ олдсонгүй." });
    }

    // Get gereeniiId from the deleted records (or before deleting)
    const payments = await GuilgeeAvlaguudModel.find({
      bankniiGuilgeeId: bankniiGuilgeeId,
      turul: "төлөлт"
    }).lean();

    // Delete payment record from ledger
    await GuilgeeAvlaguudModel.deleteMany({
      bankniiGuilgeeId: bankniiGuilgeeId,
      turul: "төлөлт"
    });

    // Clear connection fields from BankniiGuilgee
    await BankniiGuilgeeModel.findByIdAndUpdate(bankniiGuilgeeId, {
      $set: {
        kholbosonTalbainId: [],
        kholbosonGereeniiId: []
      },
      $unset: { kholbosonAjiltniiId: "", kholbosonAjiltniiNer: "" },
    });

    // Sync invoice status for each contract that was unlinked
    const guilgeeService = require("../services/guilgeeService");
    for (const pay of payments) {
      if (pay.gereeniiId) {
        await guilgeeService.syncInvoicesStatus(tukhainBaaziinKholbolt, pay.gereeniiId).catch(() => {});
      }
    }

    // Emit event to update frontend clients
    const io = req.app.get("socketio");
    if (io && guilgee.baiguullagiinId) {
      io.emit("baiguullagiin" + guilgee.baiguullagiinId, { turul: "bankniiGuilgeeShine" });
    }

    res.status(200).json({ message: "Амжилттай салгалаа", success: true });
  } catch (err) {
    next(err);
  }
});

module.exports.daraagiinTulukhOgnooZasya = daraagiinTulukhOgnooZasya;
module.exports.tooZasya = tooZasya;
module.exports.tooZasyaSync = tooZasyaSync;
module.exports.tulultTaniya = tulultTaniya;
module.exports.guilgeeKholbyo = guilgeeKholbyo;
module.exports.guilgeeSalgaya = guilgeeSalgaya;
