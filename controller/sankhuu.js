const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const { db } = require("zevbackv2");
const SankhuuJournal = require("../models/sankhuuJournal");
const TsalinBodolt = require("../models/tsalinBodolt");
const GuilgeeAvlaguud = require("../models/guilgeeAvlaguud");
const ShilenDansZarlaga = require("../models/shilenDansZarlaga");
const Geree = require("../models/geree");
const Ajiltan = require("../models/ajiltan");

/**
 * Монгол Улсын Санхүүгийн 4 тайлан, Давхар бичилтийн журнал,
 * Цалин бодолт, НДШ (НД-7, НД-8), ХХОАТ (ТТ-11) тайлангийн контроллер.
 */

const SANKHUU_DANSUUD = {
  "1010": { ner: "Касс (Бэлэн мөнгө)", turul: "asset", ded: "current" },
  "1020": { ner: "Харилцах данс (Банк)", turul: "asset", ded: "current" },
  "1210": { ner: "Дансны авлага", turul: "asset", ded: "current" },
  "1220": { ner: "Хасагдах НӨАТ", turul: "asset", ded: "current" },
  "1510": { ner: "Үндсэн хөрөнгө", turul: "asset", ded: "noncurrent" },
  "2010": { ner: "Дансны өглөг", turul: "liability", ded: "current" },
  "2110": { ner: "Цалингийн өглөг", turul: "liability", ded: "current" },
  "2210": { ner: "НӨАТ-ын өглөг", turul: "liability", ded: "current" },
  "2220": { ner: "НДШ-ийн өглөг", turul: "liability", ded: "current" },
  "2230": { ner: "ХХОАТ-ын өглөг", turul: "liability", ded: "current" },
  "2510": { ner: "Урт хугацаат өр төлбөр", turul: "liability", ded: "noncurrent" },
  "3010": { ner: "Эздийн өмч / Эхний үлдэгдэл", turul: "equity", ded: "capital" },
  "3410": { ner: "Хуримтлагдсан ашиг", turul: "equity", ded: "retained" },
  "4010": { ner: "Үндсэн үйл ажиллагааны орлого", turul: "revenue", ded: "operating" },
  "5010": { ner: "Үйл ажиллагааны зардал", turul: "expense", ded: "operating" },
  "5110": { ner: "Цалингийн зардал", turul: "expense", ded: "salary" },
  "5120": { ner: "НДШ-ийн зардал (Байгууллага)", turul: "expense", ded: "salary" },
  "5210": { ner: "Орлогын татварын зардал", turul: "expense", ded: "tax" },
};

const MONGOL_KHUND_KHUUDAS_KHUNGULULT = (tatvarNogdokh) => {
  // Монгол Улсын ХХОАТ-ын хуулийн сарын татварын хөнгөлөлт (сарын орлогоос хамаарч)
  if (tatvarNogdokh <= 0) return 0;
  if (tatvarNogdokh <= 500000) return 20000;
  if (tatvarNogdokh <= 1000000) return 18000;
  if (tatvarNogdokh <= 1500000) return 16000;
  if (tatvarNogdokh <= 2000000) return 14000;
  if (tatvarNogdokh <= 2500000) return 12000;
  if (tatvarNogdokh <= 3000000) return 10000;
  return 0;
};

const toId = (id) => {
  try {
    return new mongoose.Types.ObjectId(String(id));
  } catch {
    return null;
  }
};

function aldaa(res, status, message) {
  return res.status(status).json({ success: false, message, aldaa: message });
}

async function ajiltanShalgakh(req, res) {
  const token = req.body?.nevtersenAjiltniiToken;
  if (!token?.id || token.id === "zochin") {
    aldaa(res, 403, "Энэ үйлдлийг хийх эрх байхгүй байна!");
    return null;
  }
  const kholbolt = req.body.tukhainBaaziinKholbolt;
  if (!kholbolt) {
    aldaa(res, 404, "Холболтын мэдээлэл олдсонгүй");
    return null;
  }
  const barilgiinId = req.body.barilgiinId ? String(req.body.barilgiinId) : "";
  if (!barilgiinId) {
    aldaa(res, 400, "Барилга сонгоно уу");
    return null;
  }
  return {
    kholbolt,
    baiguullagiinId: String(kholbolt.baiguullagiinId || req.body.baiguullagiinId || ""),
    barilgiinId,
    ajiltan: {
      ajiltniiId: String(token.id || ""),
      ajiltniiNer: String(token.ner || ""),
    },
  };
}

function ognooKhyazgaar(ekhlekhOgnoo, duusakhOgnoo) {
  const ekhlel = ekhlekhOgnoo ? new Date(ekhlekhOgnoo) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  ekhlel.setHours(0, 0, 0, 0);
  const tugsgul = duusakhOgnoo ? new Date(duusakhOgnoo) : new Date();
  tugsgul.setHours(23, 59, 59, 999);
  return { ekhlel, tugsgul };
}

/**
 * СӨХ-ийн бодит гүйлгээ (guilgeeAvlaguud + shilenDansZarlaga)-г
 * давхар бичилтийн журналын мөр хэлбэрт хөрвүүлнэ.
 */
async function sukhBoditGuilgeeAvya(kholbolt, baiguullagiinId, barilgiinId, tugsgul) {
  const barilgiinIdObj = toId(barilgiinId);
  const allBarilgaIds = barilgiinIdObj ? [barilgiinId, barilgiinIdObj] : [barilgiinId];

  const gerees = await Geree(kholbolt, true)
    .find({ baiguullagiinId, barilgiinId: { $in: allBarilgaIds } })
    .select("_id toot")
    .lean();
  const allGereeIds = Array.from(
    new Set([...gerees.map((g) => String(g._id)), ...gerees.map((g) => toId(g._id)).filter(Boolean)]),
  );
  const tootMap = new Map(gerees.map((g) => [String(g._id), g.toot || ""]));

  const [avlaguud, zarlaguud] = await Promise.all([
    GuilgeeAvlaguud(kholbolt)
      .find({
        baiguullagiinId,
        $or: [{ barilgiinId: { $in: allBarilgaIds } }, { gereeniiId: { $in: allGereeIds } }],
        ognoo: { $lte: tugsgul },
      })
      .select("ognoo dun tulsunDun turul source tailbar gereeniiId")
      .lean(),
    ShilenDansZarlaga(kholbolt)
      .find({
        baiguullagiinId,
        barilgiinId: { $in: allBarilgaIds },
        turul: { $ne: "orlogo" },
        ognoo: { $lte: tugsgul },
      })
      .select("ognoo dun angilal tailbar ajiltniiNer")
      .lean(),
  ]);

  const rows = [];
  for (const g of avlaguud) {
    const dun = Number(g.dun || 0);
    const isDiscount = g.turul === "Хөнгөлөлт" || g.source === "khungulult";
    const toot = tootMap.get(String(g.gereeniiId || "")) || "";
    const party = toot ? `${toot} тоот` : "Оршин суугч";
    if (dun > 0) {
      rows.push({
        _id: `sukh-inv-${g._id}`,
        ognoo: g.ognoo,
        barimtDugaar: `НЭХ-${String(g._id).slice(-5).toUpperCase()}`,
        turul: "invoice",
        khariltsagch: party,
        tailbar: g.tailbar || "СӨХ нэхэмжлэл",
        noatGorim: "outside",
        niitDun: dun,
        ekhUusver: "sukh",
        mur: [
          { dans: "1210", ner: SANKHUU_DANSUUD["1210"].ner, debet: dun, kredit: 0 },
          { dans: "4010", ner: SANKHUU_DANSUUD["4010"].ner, debet: 0, kredit: dun },
        ],
      });
    } else if (dun < 0 && !isDiscount) {
      const paid = Math.abs(dun);
      rows.push({
        _id: `sukh-pay-${g._id}`,
        ognoo: g.ognoo,
        barimtDugaar: `ТӨЛ-${String(g._id).slice(-5).toUpperCase()}`,
        turul: "collect",
        khariltsagch: party,
        tailbar: g.tailbar || "Оршин суугчийн төлөлт",
        noatGorim: "outside",
        niitDun: paid,
        ekhUusver: "sukh",
        mur: [
          { dans: "1020", ner: SANKHUU_DANSUUD["1020"].ner, debet: paid, kredit: 0 },
          { dans: "1210", ner: SANKHUU_DANSUUD["1210"].ner, debet: 0, kredit: paid },
        ],
      });
    }
  }

  for (const z of zarlaguud) {
    const dun = Number(z.dun || 0);
    if (dun <= 0) continue;
    let expDans = "5010";
    if (z.angilal === "Цалин") expDans = "5110";
    else if (z.angilal === "НДШ, татвар") expDans = "5120";
    rows.push({
      _id: `sukh-exp-${z._id}`,
      ognoo: z.ognoo,
      barimtDugaar: `ЗАР-${String(z._id).slice(-5).toUpperCase()}`,
      turul: "expense",
      khariltsagch: z.angilal || "Зарлага",
      tailbar: z.tailbar || z.angilal || "СӨХ зарлага",
      noatGorim: "outside",
      niitDun: dun,
      ekhUusver: "sukh",
      mur: [
        { dans: expDans, ner: SANKHUU_DANSUUD[expDans].ner, debet: dun, kredit: 0 },
        { dans: "1020", ner: SANKHUU_DANSUUD["1020"].ner, debet: 0, kredit: dun },
      ],
    });
  }

  return rows;
}

/**
 * POST /sankhuu/tailan
 * Санхүүгийн 4 тайлан, Дансны товчоо, Ерөнхий журнал, Авлага/Өглөг
 */
exports.sankhuuTailan = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const { ekhlel, tugsgul } = ognooKhyazgaar(req.body.ekhlekhOgnoo, req.body.duusakhOgnoo);
  const oroltsuulakhSukh = req.body.oroltsuulakhSukh !== false;

  const manualRows = await SankhuuJournal(ctx.kholbolt)
    .find({
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      ognoo: { $lte: tugsgul },
    })
    .sort({ ognoo: 1, createdAt: 1 })
    .lean();

  const sukhRows = oroltsuulakhSukh
    ? await sukhBoditGuilgeeAvya(ctx.kholbolt, ctx.baiguullagiinId, ctx.barilgiinId, tugsgul)
    : [];

  const allEntries = [...manualRows, ...sukhRows].sort(
    (a, b) => new Date(a.ognoo).getTime() - new Date(b.ognoo).getTime(),
  );

  // Данс тус бүрийн эхний, хугацааны, эцсийн дүн (net = debet - kredit)
  const accStats = {};
  for (const [code, meta] of Object.entries(SANKHUU_DANSUUD)) {
    accStats[code] = {
      dans: code,
      ner: meta.ner,
      turul: meta.turul,
      ded: meta.ded,
      ekhniiNet: 0,
      guilgeeDebet: 0,
      guilgeeKredit: 0,
      etssiinNet: 0,
    };
  }

  const rangeJournal = [];
  for (const entry of allEntries) {
    const dt = new Date(entry.ognoo);
    const inRange = dt >= ekhlel && dt <= tugsgul;
    const isBefore = dt < ekhlel;
    if (inRange) rangeJournal.push(entry);

    for (const m of entry.mur || []) {
      if (!accStats[m.dans]) {
        accStats[m.dans] = {
          dans: m.dans,
          ner: m.ner || m.dans,
          turul: "asset",
          ded: "current",
          ekhniiNet: 0,
          guilgeeDebet: 0,
          guilgeeKredit: 0,
          etssiinNet: 0,
        };
      }
      const d = Number(m.debet || 0);
      const k = Number(m.kredit || 0);
      if (isBefore) accStats[m.dans].ekhniiNet += d - k;
      if (inRange) {
        accStats[m.dans].guilgeeDebet += d;
        accStats[m.dans].guilgeeKredit += k;
      }
      accStats[m.dans].etssiinNet += d - k;
    }
  }

  const dansniiTovchoo = Object.values(accStats).map((a) => ({
    dans: a.dans,
    ner: a.ner,
    turul: a.turul,
    ekhniiDebet: Math.max(a.ekhniiNet, 0),
    ekhniiKredit: Math.max(-a.ekhniiNet, 0),
    guilgeeDebet: a.guilgeeDebet,
    guilgeeKredit: a.guilgeeKredit,
    etssiinDebet: Math.max(a.etssiinNet, 0),
    etssiinKredit: Math.max(-a.etssiinNet, 0),
    etssiinNet: a.etssiinNet,
  }));

  // Helper: дансны эцсийн болон хугацааны дүн
  const endBal = (code) => accStats[code]?.etssiinNet || 0; // Дт эерэг, Кт сөрөг
  const periodTurnover = (code) =>
    (accStats[code]?.guilgeeKredit || 0) - (accStats[code]?.guilgeeDebet || 0); // орлогод эерэг
  const periodExp = (code) =>
    (accStats[code]?.guilgeeDebet || 0) - (accStats[code]?.guilgeeKredit || 0); // зардалд эерэг

  // 1. ОРЛОГЫН ДЭЛГЭРЭНГҮЙ ТАЙЛАН (ОДТ-2)
  const borluulaltOrlogo = Math.max(0, periodTurnover("4010"));
  const tsalinZardal = Math.max(0, periodExp("5110"));
  const ndshZardal = Math.max(0, periodExp("5120"));
  const uilAjillagaaZardal = Math.max(0, periodExp("5010"));
  const niitZardal = uilAjillagaaZardal + tsalinZardal + ndshZardal;
  const tatvariinUmnukhAshig = borluulaltOrlogo - niitZardal;
  const orlogiinTatvar = Math.max(0, periodExp("5210"));
  const tseverAshig = tatvariinUmnukhAshig - orlogiinTatvar;

  // 2. САНХҮҮ БАЙДЛЫН ТАЙЛАН (СБТ-1 / Баланс)
  const kass = endBal("1010");
  const khariltsakh = endBal("1020");
  const mungunKhurungu = kass + khariltsakh;
  const dansniiAvlaga = endBal("1210");
  const khasagdakhNoat = endBal("1220");
  const ergeltiinKhurungu = mungunKhurungu + dansniiAvlaga + khasagdakhNoat;
  const undsenKhurungu = endBal("1510");
  const niitKhurungu = ergeltiinKhurungu + undsenKhurungu;

  const dansniiUglug = -endBal("2010");
  const tsalinUglug = -endBal("2110");
  const noatUglug = -endBal("2210");
  const ndshUglug = -endBal("2220");
  const hhoatUglug = -endBal("2230");
  const boginoUglug = dansniiUglug + tsalinUglug + noatUglug + ndshUglug + hhoatUglug;
  const urtUglug = -endBal("2510");
  const niitUrTulbur = boginoUglug + urtUglug;

  const khuviNiiluulsenUmch = -endBal("3010");
  const khurimtlagdsanAshig =
    -endBal("3410") +
    ((-endBal("4010")) - (endBal("5010") + endBal("5110") + endBal("5120") + endBal("5210")));
  const niitUmch = khuviNiiluulsenUmch + khurimtlagdsanAshig;
  const niitUrUmch = niitUrTulbur + niitUmch;

  // 3. МӨНГӨН ГҮЙЛГЭЭНИЙ ТАЙЛАН (МГТ-3)
  let undsenOrlogo = 0;
  let undsenZarlaga = 0;
  let khurunguOruulalt = 0;
  let sankhuugiinUil = 0;
  for (const entry of rangeJournal) {
    let cashDelta = 0;
    const otherAccounts = [];
    for (const m of entry.mur || []) {
      if (m.dans === "1010" || m.dans === "1020") {
        cashDelta += Number(m.debet || 0) - Number(m.kredit || 0);
      } else {
        otherAccounts.push(m.dans);
      }
    }
    if (cashDelta === 0) continue;
    if (otherAccounts.some((c) => c === "1510")) {
      khurunguOruulalt += cashDelta;
    } else if (otherAccounts.some((c) => c === "2510" || c === "3010" || c === "3410")) {
      sankhuugiinUil += cashDelta;
    } else {
      if (cashDelta > 0) undsenOrlogo += cashDelta;
      else undsenZarlaga += Math.abs(cashDelta);
    }
  }
  const ekhniiMungu = (accStats["1010"]?.ekhniiNet || 0) + (accStats["1020"]?.ekhniiNet || 0);
  const tseverMungunGuilgee = undsenOrlogo - undsenZarlaga + khurunguOruulalt + sankhuugiinUil;
  const etssiinMungu = ekhniiMungu + tseverMungunGuilgee;

  // 4. ӨМЧИЙН ӨӨРЧЛӨЛТИЙН ТАЙЛАН (ӨӨТ-4)
  const ekhniiUmch = -(accStats["3010"]?.ekhniiNet || 0) - (accStats["3410"]?.ekhniiNet || 0);
  const khugatsaaniiNemeltUmch =
    (accStats["3010"]?.guilgeeKredit || 0) - (accStats["3010"]?.guilgeeDebet || 0);

  // Авлагын нэхэмжлэл ба Өглөгийн баримтууд (manual journal-аас)
  const paidMap = new Map();
  for (const r of manualRows) {
    if (r.ekhBarimtId) {
      const k = String(r.ekhBarimtId);
      paidMap.set(k, (paidMap.get(k) || 0) + Number(r.niitDun || 0));
    }
  }
  const neeltteiAvlaga = manualRows
    .filter((r) => r.turul === "invoice")
    .map((r) => {
      const tulsun = paidMap.get(String(r._id)) || 0;
      return { ...r, tulsun, uldegdel: Math.max(0, r.niitDun - tulsun) };
    });
  const neeltteiUglug = manualRows
    .filter((r) => r.turul === "bill")
    .map((r) => {
      const tulsun = paidMap.get(String(r._id)) || 0;
      return { ...r, tulsun, uldegdel: Math.max(0, r.niitDun - tulsun) };
    });

  res.json({
    success: true,
    dansuud: SANKHUU_DANSUUD,
    dansniiTovchoo,
    journal: rangeJournal.slice().reverse(),
    neeltteiAvlaga,
    neeltteiUglug,
    tailan4: {
      sankhuuBaidal: {
        kass,
        khariltsakh,
        mungunKhurungu,
        dansniiAvlaga,
        khasagdakhNoat,
        ergeltiinKhurungu,
        undsenKhurungu,
        niitKhurungu,
        dansniiUglug,
        tsalinUglug,
        noatUglug,
        ndshUglug,
        hhoatUglug,
        boginoUglug,
        urtUglug,
        niitUrTulbur,
        khuviNiiluulsenUmch,
        khurimtlagdsanAshig,
        niitUmch,
        niitUrUmch,
        tentsuuEsekh: Math.abs(niitKhurungu - niitUrUmch) < 1,
      },
      orlogoDelgerengui: {
        borluulaltOrlogo,
        uilAjillagaaZardal,
        tsalinZardal,
        ndshZardal,
        niitZardal,
        tatvariinUmnukhAshig,
        orlogiinTatvar,
        tseverAshig,
      },
      mungunGuilgee: {
        undsenOrlogo,
        undsenZarlaga,
        undsenTsever: undsenOrlogo - undsenZarlaga,
        khurunguOruulalt,
        sankhuugiinUil,
        tseverMungunGuilgee,
        ekhniiMungu,
        etssiinMungu,
      },
      umchiinUurchlult: {
        ekhniiKhuviUmch: -(accStats["3010"]?.ekhniiNet || 0),
        ekhniiKhurimtlagdsan: -(accStats["3410"]?.ekhniiNet || 0),
        ekhniiNiitUmch: ekhniiUmch,
        khugatsaaniiNemeltUmch,
        tseverAshig,
        etssiinNiitUmch: ekhniiUmch + khugatsaaniiNemeltUmch + tseverAshig,
      },
    },
  });
});

/**
 * POST /sankhuu/journal
 * Давхар бичилтийн гүйлгээ бүртгэх
 */
exports.sankhuuJournalNemekh = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const {
    ognoo,
    barimtDugaar,
    turul,
    khariltsagch = "",
    tailbar = "",
    noatGorim = "outside",
    niitDun,
    mungunDans = "1020",
    ekhBarimtId,
    mur: customMur,
  } = req.body || {};

  if (!ognoo || !barimtDugaar || !turul) {
    return aldaa(res, 400, "Огноо, баримтын дугаар, гүйлгээний төрөл шаардлагатай");
  }
  const gross = Math.round(Number(niitDun || 0) * 100) / 100;
  if (!Number.isFinite(gross) || gross <= 0) {
    return aldaa(res, 400, "Дүн 0-ээс их байна");
  }

  const tax = noatGorim === "standard" ? Math.round((gross / 11) * 100) / 100 : 0;
  const dansNer = (c) => SANKHUU_DANSUUD[c]?.ner || c;
  let mur = [];

  if (turul === "manual" && Array.isArray(customMur) && customMur.length >= 2) {
    mur = customMur.map((m) => ({
      dans: String(m.dans),
      ner: dansNer(String(m.dans)),
      debet: Number(m.debet || 0),
      kredit: Number(m.kredit || 0),
    }));
  } else if (turul === "sale" || turul === "invoice") {
    const dtDans = turul === "sale" ? mungunDans : "1210";
    mur.push({ dans: dtDans, ner: dansNer(dtDans), debet: gross, kredit: 0 });
    mur.push({ dans: "4010", ner: dansNer("4010"), debet: 0, kredit: gross - tax });
    if (tax > 0) mur.push({ dans: "2210", ner: dansNer("2210"), debet: 0, kredit: tax });
  } else if (turul === "expense" || turul === "bill") {
    const ktDans = turul === "expense" ? mungunDans : "2010";
    mur.push({ dans: "5010", ner: dansNer("5010"), debet: gross - tax, kredit: 0 });
    if (tax > 0) mur.push({ dans: "1220", ner: dansNer("1220"), debet: tax, kredit: 0 });
    mur.push({ dans: ktDans, ner: dansNer(ktDans), debet: 0, kredit: gross });
  } else if (turul === "opening") {
    mur.push({ dans: mungunDans, ner: dansNer(mungunDans), debet: gross, kredit: 0 });
    mur.push({ dans: "3010", ner: dansNer("3010"), debet: 0, kredit: gross });
  } else if (turul === "transfer") {
    const targetDans = mungunDans === "1010" ? "1020" : "1010";
    mur.push({ dans: targetDans, ner: dansNer(targetDans), debet: gross, kredit: 0 });
    mur.push({ dans: mungunDans, ner: dansNer(mungunDans), debet: 0, kredit: gross });
  } else if (turul === "collect" || turul === "pay") {
    if (!ekhBarimtId) return aldaa(res, 400, "Эх нэхэмжлэл сонгоно уу");
    if (turul === "collect") {
      mur.push({ dans: mungunDans, ner: dansNer(mungunDans), debet: gross, kredit: 0 });
      mur.push({ dans: "1210", ner: dansNer("1210"), debet: 0, kredit: gross });
    } else {
      mur.push({ dans: "2010", ner: dansNer("2010"), debet: gross, kredit: 0 });
      mur.push({ dans: mungunDans, ner: dansNer(mungunDans), debet: 0, kredit: gross });
    }
  } else {
    return aldaa(res, 400, "Гүйлгээний төрөл буруу байна");
  }

  const totalDt = mur.reduce((s, m) => s + Number(m.debet || 0), 0);
  const totalKt = mur.reduce((s, m) => s + Number(m.kredit || 0), 0);
  if (Math.abs(totalDt - totalKt) > 0.01) {
    return aldaa(res, 400, "Дебет болон Кредит дүн тэнцэхгүй байна");
  }

  const M = SankhuuJournal(ctx.kholbolt);
  const doc = await new M({
    baiguullagiinId: ctx.baiguullagiinId,
    barilgiinId: ctx.barilgiinId,
    ognoo: new Date(ognoo),
    barimtDugaar: String(barimtDugaar).trim(),
    turul,
    khariltsagch: String(khariltsagch || "").trim(),
    tailbar: String(tailbar || "").trim(),
    noatGorim,
    niitDun: gross,
    noatDun: tax,
    ekhBarimtId: ekhBarimtId || undefined,
    ekhUusver: "manual",
    mur,
    ...ctx.ajiltan,
  }).save();

  res.json({ success: true, result: doc });
});

exports.sankhuuJournalUstgakh = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;
  const doc = await SankhuuJournal(ctx.kholbolt).findOneAndDelete({
    _id: req.params.id,
    baiguullagiinId: ctx.baiguullagiinId,
  });
  if (!doc) return aldaa(res, 404, "Гүйлгээ олдсонгүй");
  res.json({ success: true });
});

/**
 * Цалингийн нэг мөрийн татвар, НДШ тооцоолол
 */
function tsalinMurBodokh(row, tokhirgoo = {}) {
  const ndshAjiltanKhuvi = Number(tokhirgoo.ndshAjiltanKhuvi ?? 11.5);
  const ndshAjilOlgogchKhuvi = Number(tokhirgoo.ndshAjilOlgogchKhuvi ?? 12.5);
  const hhoatKhuvi = Number(tokhirgoo.hhoatKhuvi ?? 10);
  const khhdh = Number(tokhirgoo.khhdh ?? 792000);
  const maxNdshSuuri = khhdh * 10;

  const undsenTsalin = Math.max(0, Number(row.undsenTsalin || 0));
  const niitAjliinUdur = Math.max(1, Number(row.niitAjliinUdur || 21));
  const ajillasanUdur = Math.max(0, Number(row.ajillasanUdur ?? niitAjliinUdur));
  const nemegdel = Math.max(0, Number(row.nemegdel || 0));
  const shagnal = Math.max(0, Number(row.shagnal || 0));
  const amraltUvchtei = Math.max(0, Number(row.amraltUvchtei || 0));
  const busadSuutgal = Math.max(0, Number(row.busadSuutgal || 0));

  const bodogdsonUndsen = Math.round((undsenTsalin * ajillasanUdur) / niitAjliinUdur);
  const niitTsalin = bodogdsonUndsen + nemegdel + shagnal + amraltUvchtei;
  const ndshSuuri = Math.min(niitTsalin, maxNdshSuuri);
  const ndshAjiltan = Math.round((ndshSuuri * ndshAjiltanKhuvi) / 100);
  const ndshAjilOlgogch = Math.round((ndshSuuri * ndshAjilOlgogchKhuvi) / 100);
  const tatvarNogdokh = Math.max(0, niitTsalin - ndshAjiltan);
  const rawHhoat = Math.round((tatvarNogdokh * hhoatKhuvi) / 100);
  const hhoatKhungulult =
    row.hhoatKhungulult !== undefined && row.hhoatKhungulult !== null
      ? Math.min(rawHhoat, Math.max(0, Number(row.hhoatKhungulult)))
      : Math.min(rawHhoat, MONGOL_KHUND_KHUUDAS_KHUNGULULT(tatvarNogdokh));
  const hhoat = Math.max(0, rawHhoat - hhoatKhungulult);
  const gartOlgokh = tatvarNogdokh - hhoat - busadSuutgal;

  return {
    ajiltniiId: row.ajiltniiId || "",
    ovog: row.ovog || "",
    ner: row.ner || "",
    register: row.register || "",
    albanTushaal: row.albanTushaal || "",
    undsenTsalin,
    niitAjliinUdur,
    ajillasanUdur,
    nemegdel,
    shagnal,
    amraltUvchtei,
    niitTsalin,
    ndshAjiltan,
    ndshAjilOlgogch,
    tatvarNogdokh,
    hhoat,
    hhoatKhungulult,
    busadSuutgal,
    gartOlgokh,
  };
}

function niitTsalinNegtgel(mur) {
  return mur.reduce(
    (acc, r) => {
      acc.niitTsalin += r.niitTsalin || 0;
      acc.ndshAjiltan += r.ndshAjiltan || 0;
      acc.ndshAjilOlgogch += r.ndshAjilOlgogch || 0;
      acc.niitNdsh += (r.ndshAjiltan || 0) + (r.ndshAjilOlgogch || 0);
      acc.hhoat += r.hhoat || 0;
      acc.hhoatKhungulult += r.hhoatKhungulult || 0;
      acc.busadSuutgal += r.busadSuutgal || 0;
      acc.gartOlgokh += r.gartOlgokh || 0;
      acc.ajiltniiToo += 1;
      return acc;
    },
    {
      niitTsalin: 0,
      ndshAjiltan: 0,
      ndshAjilOlgogch: 0,
      niitNdsh: 0,
      hhoat: 0,
      hhoatKhungulult: 0,
      busadSuutgal: 0,
      gartOlgokh: 0,
      ajiltniiToo: 0,
    },
  );
}

/**
 * POST /sankhuu/tsalin/avya
 */
exports.tsalinAvya = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const sar = String(req.body.sar || new Date().toISOString().slice(0, 7));
  let doc = await TsalinBodolt(ctx.kholbolt)
    .findOne({
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      sar,
    })
    .lean();

  if (!doc) {
    // Байгууллагын ажилчдаас урьдчилан бэлдэнэ
    const ajilchid = await Ajiltan(db.erunkhiiKholbolt)
      .find({
        baiguullagiinId: ctx.baiguullagiinId,
        erkh: { $nin: ["Admin", "SuperAdmin"] },
        $or: [{ barilguud: ctx.barilgiinId }, { defaultBarilga: ctx.barilgiinId }],
      })
      .select("ovog ner register albanTushaal")
      .lean();

    const mur = ajilchid.map((a) =>
      tsalinMurBodokh({
        ajiltniiId: String(a._id),
        ovog: a.ovog || "",
        ner: a.ner || "",
        register: a.register || "",
        albanTushaal: a.albanTushaal || "",
        undsenTsalin: 0,
        niitAjliinUdur: 21,
        ajillasanUdur: 21,
      }),
    );

    doc = {
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      sar,
      tuluv: "noogduulalt",
      ajilchdiinMur: mur,
      niitDun: niitTsalinNegtgel(mur),
      tokhirgoo: {
        ndshAjiltanKhuvi: 11.5,
        ndshAjilOlgogchKhuvi: 12.5,
        hhoatKhuvi: 10,
        khhdh: 792000,
      },
    };
  }

  res.json({ success: true, result: doc });
});

/**
 * POST /sankhuu/tsalin/khadgalakh
 */
exports.tsalinKhadgalakh = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const sar = String(req.body.sar || new Date().toISOString().slice(0, 7));
  const tokhirgoo = req.body.tokhirgoo || {};
  const rawMur = Array.isArray(req.body.ajilchdiinMur) ? req.body.ajilchdiinMur : [];
  const mur = rawMur.map((r) => tsalinMurBodokh(r, tokhirgoo));
  const niitDun = niitTsalinNegtgel(mur);

  const doc = await TsalinBodolt(ctx.kholbolt).findOneAndUpdate(
    {
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      sar,
    },
    {
      $set: {
        ajilchdiinMur: mur,
        niitDun,
        tokhirgoo: {
          ndshAjiltanKhuvi: Number(tokhirgoo.ndshAjiltanKhuvi ?? 11.5),
          ndshAjilOlgogchKhuvi: Number(tokhirgoo.ndshAjilOlgogchKhuvi ?? 12.5),
          hhoatKhuvi: Number(tokhirgoo.hhoatKhuvi ?? 10),
          khhdh: Number(tokhirgoo.khhdh ?? 792000),
        },
        ...ctx.ajiltan,
      },
    },
    { new: true, upsert: true },
  );

  res.json({ success: true, result: doc });
});

/**
 * POST /sankhuu/tsalin/batlakh
 * Цалин баталгаажуулж, Ерөнхий журналд давхар бичилт үүсгэнэ
 */
exports.tsalinBatlakh = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const sar = String(req.body.sar || "");
  if (!sar) return aldaa(res, 400, "Сар сонгоно уу");

  const Model = TsalinBodolt(ctx.kholbolt);
  const doc = await Model.findOne({
    baiguullagiinId: ctx.baiguullagiinId,
    barilgiinId: ctx.barilgiinId,
    sar,
  });
  if (!doc) return aldaa(res, 404, "Эхлээд цалингийн хүснэгтийг хадгална уу");

  const n = doc.niitDun || {};
  const ognoo = new Date(`${sar}-28T12:00:00.000Z`);

  if (!doc.journalId && (n.niitTsalin > 0 || n.ndshAjilOlgogch > 0)) {
    const JModel = SankhuuJournal(ctx.kholbolt);
    const mur = [];
    if (n.niitTsalin > 0) {
      mur.push({ dans: "5110", ner: SANKHUU_DANSUUD["5110"].ner, debet: n.niitTsalin, kredit: 0 });
    }
    if (n.ndshAjilOlgogch > 0) {
      mur.push({ dans: "5120", ner: SANKHUU_DANSUUD["5120"].ner, debet: n.ndshAjilOlgogch, kredit: 0 });
    }
    const niitNdsh = (n.ndshAjiltan || 0) + (n.ndshAjilOlgogch || 0);
    if (niitNdsh > 0) {
      mur.push({ dans: "2220", ner: SANKHUU_DANSUUD["2220"].ner, debet: 0, kredit: niitNdsh });
    }
    if ((n.hhoat || 0) > 0) {
      mur.push({ dans: "2230", ner: SANKHUU_DANSUUD["2230"].ner, debet: 0, kredit: n.hhoat });
    }
    const tsalinUglug = (n.niitTsalin || 0) + (n.ndshAjilOlgogch || 0) - niitNdsh - (n.hhoat || 0);
    if (tsalinUglug > 0) {
      mur.push({ dans: "2110", ner: SANKHUU_DANSUUD["2110"].ner, debet: 0, kredit: tsalinUglug });
    }

    const jDoc = await new JModel({
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      ognoo,
      barimtDugaar: `ЦАЛ-${sar}`,
      turul: "salary",
      khariltsagch: `Ажилчид (${n.ajiltniiToo || 0})`,
      tailbar: `${sar} сарын цалин, НДШ, ХХОАТ-ын бичилт`,
      noatGorim: "outside",
      niitDun: (n.niitTsalin || 0) + (n.ndshAjilOlgogch || 0),
      ekhUusver: "tsalin",
      mur,
      ...ctx.ajiltan,
    }).save();

    doc.journalId = String(jDoc._id);
  }

  doc.tuluv = "batalsan";
  await doc.save();

  res.json({ success: true, result: doc });
});

/**
 * POST /sankhuu/ndsh/tailan
 * НД-7 (байгууллагын сан бүрээр) болон НД-8 (даатгуулагч бүрээр)
 */
exports.ndshTailan = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const sar = String(req.body.sar || new Date().toISOString().slice(0, 7));
  const doc = await TsalinBodolt(ctx.kholbolt)
    .findOne({
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      sar,
    })
    .lean();

  const mur = doc?.ajilchdiinMur || [];
  const niitKhuls = mur.reduce((s, r) => s + (r.niitTsalin || 0), 0);
  const ajiltanNdsh = mur.reduce((s, r) => s + (r.ndshAjiltan || 0), 0);
  const baiguullagaNdsh = mur.reduce((s, r) => s + (r.ndshAjilOlgogch || 0), 0);

  // НД-7 сангийн задрал (жишиг хувь: Тэтгэвэр 8.5/8.5, Тэтгэмж 1.0/1.0, ҮОМШӨ 0/1.0, Ажилгүйдэл 0.5/0.5, ЭМД 1.5/1.5)
  const nd7 = [
    { san: "Тэтгэврийн даатгал", ajilOlgogchKhuvi: 8.5, ajiltanKhuvi: 8.5 },
    { san: "Тэтгэмжийн даатгал", ajilOlgogchKhuvi: 1.0, ajiltanKhuvi: 1.0 },
    { san: "ҮОМШӨ-ний даатгал", ajilOlgogchKhuvi: 1.0, ajiltanKhuvi: 0.0 },
    { san: "Ажилгүйдлийн даатгал", ajilOlgogchKhuvi: 0.5, ajiltanKhuvi: 0.5 },
    { san: "Эрүүл мэндийн даатгал", ajilOlgogchKhuvi: 1.5, ajiltanKhuvi: 1.5 },
  ].map((s) => {
    const ajilOlgogchDun = Math.round((niitKhuls * s.ajilOlgogchKhuvi) / 100);
    const ajiltanDun = Math.round((niitKhuls * s.ajiltanKhuvi) / 100);
    return {
      ...s,
      khulsSuuri: niitKhuls,
      ajilOlgogchDun,
      ajiltanDun,
      niitDun: ajilOlgogchDun + ajiltanDun,
    };
  });

  const nd8 = mur.map((r, idx) => ({
    dugaar: idx + 1,
    ovog: r.ovog,
    ner: r.ner,
    register: r.register,
    albanTushaal: r.albanTushaal,
    niitTsalin: r.niitTsalin,
    ndshAjiltan: r.ndshAjiltan,
    ndshAjilOlgogch: r.ndshAjilOlgogch,
    niitNdsh: (r.ndshAjiltan || 0) + (r.ndshAjilOlgogch || 0),
  }));

  res.json({
    success: true,
    sar,
    tuluv: doc?.tuluv || "noogduulalt",
    niit: {
      daatguulagchToo: mur.length,
      niitKhuls,
      ajiltanNdsh,
      baiguullagaNdsh,
      niitNdsh: ajiltanNdsh + baiguullagaNdsh,
    },
    nd7,
    nd8,
  });
});

/**
 * POST /sankhuu/hhoat/tailan
 * ХХОАТ-ын тайлан (ТТ-11 маягт)
 */
exports.hhoatTailan = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const sar = String(req.body.sar || new Date().toISOString().slice(0, 7));
  const doc = await TsalinBodolt(ctx.kholbolt)
    .findOne({
      baiguullagiinId: ctx.baiguullagiinId,
      barilgiinId: ctx.barilgiinId,
      sar,
    })
    .lean();

  const mur = doc?.ajilchdiinMur || [];
  const jagsaalt = mur.map((r, idx) => ({
    dugaar: idx + 1,
    ovog: r.ovog,
    ner: r.ner,
    register: r.register,
    albanTushaal: r.albanTushaal,
    niitOrlogo: r.niitTsalin || 0,
    ndshAjiltan: r.ndshAjiltan || 0,
    tatvarNogdokh: r.tatvarNogdokh || 0,
    tootsoolsonTatvar: (r.hhoat || 0) + (r.hhoatKhungulult || 0),
    khungulult: r.hhoatKhungulult || 0,
    suutgasanHhoat: r.hhoat || 0,
  }));

  const niit = jagsaalt.reduce(
    (acc, r) => {
      acc.tatvarTulugchToo += 1;
      acc.niitOrlogo += r.niitOrlogo;
      acc.ndshAjiltan += r.ndshAjiltan;
      acc.tatvarNogdokh += r.tatvarNogdokh;
      acc.tootsoolsonTatvar += r.tootsoolsonTatvar;
      acc.khungulult += r.khungulult;
      acc.suutgasanHhoat += r.suutgasanHhoat;
      return acc;
    },
    {
      tatvarTulugchToo: 0,
      niitOrlogo: 0,
      ndshAjiltan: 0,
      tatvarNogdokh: 0,
      tootsoolsonTatvar: 0,
      khungulult: 0,
      suutgasanHhoat: 0,
    },
  );

  res.json({
    success: true,
    sar,
    tuluv: doc?.tuluv || "noogduulalt",
    niit,
    jagsaalt,
  });
});
