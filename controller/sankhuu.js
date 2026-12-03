const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const { db } = require("zevbackv2");
const SankhuuJournal = require("../models/sankhuuJournal");
const TsalinBodolt = require("../models/tsalinBodolt");
const GuilgeeAvlaguud = require("../models/guilgeeAvlaguud");
const ShilenDansZarlaga = require("../models/shilenDansZarlaga");
const Geree = require("../models/geree");
const Ajiltan = require("../models/ajiltan");
const Baiguullaga = require("../models/baiguullaga");

/**
 * Монгол Улсын Санхүүгийн 4 тайлан (СБТ-1, ОДТ-2, МГТ-3, ӨӨТ-4),
 * Давхар бичилтийн журнал, Дансны хуулга, Цалин бодолт, НДШ (НД-7, НД-8), ХХОАТ (ТТ-11).
 *
 * Тэмдэглэл: Гадаад санхүүгийн сан/API-тай холбох үед зөвхөн энэ контроллер эсвэл
 * sankhuuRoute-ийн дуудалтыг солиход хангалттай байхаар тусгаарлагдсан.
 */

const SANKHUU_DANSUUD = {
  "1010": { ner: "Касс (Бэлэн мөнгө)", turul: "asset", ded: "cash" },
  "1020": { ner: "Харилцах данс (Банк)", turul: "asset", ded: "cash" },
  "1210": { ner: "Дансны авлага", turul: "asset", ded: "receivable" },
  "1220": { ner: "Татвар, НӨАТ-ын авлага", turul: "asset", ded: "receivable" },
  "1310": { ner: "Бараа материал", turul: "asset", ded: "inventory" },
  "1410": { ner: "Урьдчилж төлсөн зардал / тооцоо", turul: "asset", ded: "prepaid" },
  "1510": { ner: "Үндсэн хөрөнгө (анхны өртөг)", turul: "asset", ded: "fixed" },
  "1520": { ner: "Хуримтлагдсан элэгдэл", turul: "asset", ded: "accumulated_dep" },
  "1610": { ner: "Биет бус ба урт хугацаат хөрөнгө", turul: "asset", ded: "intangible" },
  "2010": { ner: "Дансны өглөг", turul: "liability", ded: "payable" },
  "2110": { ner: "Цалингийн өглөг", turul: "liability", ded: "salary_payable" },
  "2210": { ner: "НӨАТ-ын өглөг", turul: "liability", ded: "tax_payable" },
  "2220": { ner: "НДШ-ийн өглөг", turul: "liability", ded: "tax_payable" },
  "2230": { ner: "ХХОАТ-ын өглөг", turul: "liability", ded: "tax_payable" },
  "2310": { ner: "Урьдчилж орсон орлого", turul: "liability", ded: "deferred_rev" },
  "2510": { ner: "Урт хугацаат зээл, өр төлбөр", turul: "liability", ded: "long_term" },
  "3010": { ner: "Хувь нийлүүлсэн хөрөнгө / Эздийн өмч", turul: "equity", ded: "capital" },
  "3210": { ner: "Дахин үнэлгээний болон бусад нөөц", turul: "equity", ded: "reserve" },
  "3410": { ner: "Хуримтлагдсан ашиг (өмнөх үеийн)", turul: "equity", ded: "retained" },
  "3420": { ner: "Ногдол ашиг", turul: "equity", ded: "dividend" },
  "4010": { ner: "Борлуулалт, үйлчилгээний орлого", turul: "revenue", ded: "operating" },
  "4110": { ner: "Хүү, торгууль, бусад орлого", turul: "revenue", ded: "other" },
  "5010": { ner: "Борлуулалт, үйлчилгээний өртөг", turul: "expense", ded: "cogs" },
  "5020": { ner: "Ашиглалт, засвар үйлчилгээний зардал", turul: "expense", ded: "operating" },
  "5110": { ner: "Цалингийн зардал", turul: "expense", ded: "salary" },
  "5120": { ner: "НДШ-ийн зардал (Байгууллага)", turul: "expense", ded: "salary" },
  "5130": { ner: "Элэгдлийн зардал", turul: "expense", ded: "depreciation" },
  "5140": { ner: "Ерөнхий ба удирдлагын зардал", turul: "expense", ded: "admin" },
  "5210": { ner: "Орлогын албан татварын зардал", turul: "expense", ded: "tax" },
};

const MONGOL_KHUND_KHUUDAS_KHUNGULULT = (tatvarNogdokh) => {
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
  const ekhlel = ekhlekhOgnoo
    ? new Date(ekhlekhOgnoo)
    : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  ekhlel.setHours(0, 0, 0, 0);
  const tugsgul = duusakhOgnoo ? new Date(duusakhOgnoo) : new Date();
  tugsgul.setHours(23, 59, 59, 999);
  return { ekhlel, tugsgul };
}

async function sukhBoditGuilgeeAvya(kholbolt, baiguullagiinId, barilgiinId, tugsgul) {
  const barilgiinIdObj = toId(barilgiinId);
  const allBarilgaIds = barilgiinIdObj ? [barilgiinId, barilgiinIdObj] : [barilgiinId];

  const gerees = await Geree(kholbolt, true)
    .find({ baiguullagiinId, barilgiinId: { $in: allBarilgaIds } })
    .select("_id toot tuluv")
    .lean();
  const isCancelledContract = (tuluv) => {
    const s = String(tuluv || "").trim().toLowerCase();
    return s === "цуцалсан" || s === "tsutlsasan" || s === "цуцлагдсан";
  };
  const activeGerees = gerees.filter((g) => !isCancelledContract(g.tuluv));
  const cancelledGereeIds = new Set(
    gerees.filter((g) => isCancelledContract(g.tuluv)).map((g) => String(g._id)),
  );
  const allGereeIds = Array.from(
    new Set([
      ...activeGerees.map((g) => String(g._id)),
      ...activeGerees.map((g) => toId(g._id)).filter(Boolean),
    ]),
  );
  const tootMap = new Map(activeGerees.map((g) => [String(g._id), g.toot || ""]));

  const [avlaguud, zarlaguud] = await Promise.all([
    GuilgeeAvlaguud(kholbolt)
      .find({
        baiguullagiinId,
        $or: [{ barilgiinId: { $in: allBarilgaIds } }, { gereeniiId: { $in: allGereeIds } }],
        ognoo: { $lte: tugsgul },
      })
      .select("ognoo dun tulsunDun turul source tailbar gereeniiId tuluv ustgasan")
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
    if (g.ustgasan === true || isCancelledContract(g.tuluv)) continue;
    const gid = String(g.gereeniiId || "").trim();
    if (gid && cancelledGereeIds.has(gid)) continue;

    const dun = Number(g.dun || 0);
    const tulsunDun = Number(g.tulsunDun || 0);
    const isDiscount = g.turul === "Хөнгөлөлт" || g.source === "khungulult";
    const toot = tootMap.get(gid) || "";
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
    } else if (dun < 0 && isDiscount) {
      const disc = Math.abs(dun);
      rows.push({
        _id: `sukh-disc-${g._id}`,
        ognoo: g.ognoo,
        barimtDugaar: `ХӨН-${String(g._id).slice(-5).toUpperCase()}`,
        turul: "discount",
        khariltsagch: party,
        tailbar: g.tailbar || "Хөнгөлөлт",
        noatGorim: "outside",
        niitDun: disc,
        ekhUusver: "sukh",
        mur: [
          { dans: "4010", ner: SANKHUU_DANSUUD["4010"].ner, debet: disc, kredit: 0 },
          { dans: "1210", ner: SANKHUU_DANSUUD["1210"].ner, debet: 0, kredit: disc },
        ],
      });
    } else if (dun < 0 || (dun === 0 && tulsunDun > 0)) {
      const paid = dun < 0 ? Math.abs(dun) : tulsunDun;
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
    let expDans = "5020";
    if (z.angilal === "Цалин") expDans = "5110";
    else if (z.angilal === "НДШ, татвар") expDans = "5120";
    else if (z.angilal === "Банкны шимтгэл" || z.angilal === "Бусад") expDans = "5140";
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
 * СБТ-1, ОДТ-2, МГТ-3, ӨӨТ-4 тайлангуудыг Эхний / Эцсийн харьцуулсан баганатай тооцоолно.
 */
function buildTailan4(accStats, rangeJournal) {
  const begNet = (code) => accStats[code]?.ekhniiNet || 0; // Дт эерэг, Кт сөрөг
  const endNet = (code) => accStats[code]?.etssiinNet || 0;
  const begSum = (codes) => codes.reduce((s, c) => s + begNet(c), 0);
  const endSum = (codes) => codes.reduce((s, c) => s + endNet(c), 0);

  const periodRev = (code) =>
    (accStats[code]?.guilgeeKredit || 0) - (accStats[code]?.guilgeeDebet || 0);
  const periodExp = (code) =>
    (accStats[code]?.guilgeeDebet || 0) - (accStats[code]?.guilgeeKredit || 0);
  const begRev = (code) => -begNet(code);
  const begExp = (code) => begNet(code);

  // 1. ОРЛОГЫН ДЭЛГЭРЭНГҮЙ ТАЙЛАН (ОДТ-2) — Тайлант үе ба Өмнөх үе (эхний хүртэлх хуримтлагдсан)
  const odtCalc = (revFn, expFn) => {
    const borluulaltOrlogo = Math.max(0, revFn("4010"));
    const borluulaltUrtug = Math.max(0, expFn("5010"));
    const niitAshig = borluulaltOrlogo - borluulaltUrtug;
    const busadOrlogo = Math.max(0, revFn("4110"));
    const ashiglaltZardal = Math.max(0, expFn("5020"));
    const tsalinZardal = Math.max(0, expFn("5110"));
    const ndshZardal = Math.max(0, expFn("5120"));
    const elegdelZardal = Math.max(0, expFn("5130"));
    const udirdlagaZardal = Math.max(0, expFn("5140"));
    const niitUilZardal =
      ashiglaltZardal + tsalinZardal + ndshZardal + elegdelZardal + udirdlagaZardal;
    const tatvariinUmnukh = niitAshig + busadOrlogo - niitUilZardal;
    const orlogiinTatvar = Math.max(0, expFn("5210"));
    const tseverAshig = tatvariinUmnukh - orlogiinTatvar;
    return {
      borluulaltOrlogo,
      borluulaltUrtug,
      niitAshig,
      busadOrlogo,
      ashiglaltZardal,
      tsalinZardal,
      ndshZardal,
      elegdelZardal,
      udirdlagaZardal,
      niitUilZardal,
      tatvariinUmnukh,
      orlogiinTatvar,
      tseverAshig,
    };
  };

  const odtCurrent = odtCalc(periodRev, periodExp);
  const odtPrev = odtCalc(begRev, begExp);

  // 2. САНХҮҮ БАЙДЛЫН ТАЙЛАН (СБТ-1) — Эхний үлдэгдэл vs Эцсийн үлдэгдэл
  const sbtSnapshot = (netFn, retainedProfit) => {
    const mungu = netFn("1010") + netFn("1020");
    const avlaga = netFn("1210") + netFn("1220");
    const baraa = netFn("1310");
    const urdchiljTulsun = netFn("1410");
    const ergeltiinKhurungu = mungu + avlaga + baraa + urdchiljTulsun;

    const undsenKhurungu = netFn("1510") + netFn("1520"); // 1520 нь Кт (сөрөг)
    const bietBusKhurungu = netFn("1610");
    const ergeltiinBusKhurungu = undsenKhurungu + bietBusKhurungu;
    const niitKhurungu = ergeltiinKhurungu + ergeltiinBusKhurungu;

    const dansniiUglug = -netFn("2010");
    const tsalinUglug = -netFn("2110");
    const tatvarUglug = -netFn("2210") - netFn("2220") - netFn("2230");
    const urdchiljOrson = -netFn("2310");
    const boginoUglug = dansniiUglug + tsalinUglug + tatvarUglug + urdchiljOrson;
    const urtUglug = -netFn("2510");
    const niitUrTulbur = boginoUglug + urtUglug;

    const khuviNiiluulsen = -netFn("3010");
    const nuuts = -netFn("3210");
    const khurimtlagdsanAshig = -netFn("3410") - netFn("3420") + retainedProfit;
    const niitUmch = khuviNiiluulsen + nuuts + khurimtlagdsanAshig;
    const niitUrUmch = niitUrTulbur + niitUmch;

    return {
      mungu,
      avlaga,
      baraa,
      urdchiljTulsun,
      ergeltiinKhurungu,
      undsenKhurungu,
      bietBusKhurungu,
      ergeltiinBusKhurungu,
      niitKhurungu,
      dansniiUglug,
      tsalinUglug,
      tatvarUglug,
      urdchiljOrson,
      boginoUglug,
      urtUglug,
      niitUrTulbur,
      khuviNiiluulsen,
      nuuts,
      khurimtlagdsanAshig,
      niitUmch,
      niitUrUmch,
      tentsuuEsekh: Math.abs(niitKhurungu - niitUrUmch) < 1,
    };
  };

  const begProfitCum =
    -(begSum(["4010", "4110"])) - begSum(["5010", "5020", "5110", "5120", "5130", "5140", "5210"]);
  const endProfitCum =
    -(endSum(["4010", "4110"])) - endSum(["5010", "5020", "5110", "5120", "5130", "5140", "5210"]);

  const sbtEkhnii = sbtSnapshot(begNet, begProfitCum);
  const sbtEtssiin = sbtSnapshot(endNet, endProfitCum);

  // 3. МӨНГӨН ГҮЙЛГЭЭНИЙ ТАЙЛАН (МГТ-3)
  let undsenOrlogo = 0;
  let undsenZarlaga = 0;
  let khurunguOrlogo = 0;
  let khurunguZarlaga = 0;
  let sankhuuOrlogo = 0;
  let sankhuuZarlaga = 0;

  for (const entry of rangeJournal) {
    let cashDelta = 0;
    const others = [];
    for (const m of entry.mur || []) {
      if (m.dans === "1010" || m.dans === "1020") {
        cashDelta += Number(m.debet || 0) - Number(m.kredit || 0);
      } else {
        others.push(m.dans);
      }
    }
    if (cashDelta === 0) continue;
    if (others.some((c) => c === "1510" || c === "1610")) {
      if (cashDelta > 0) khurunguOrlogo += cashDelta;
      else khurunguZarlaga += Math.abs(cashDelta);
    } else if (others.some((c) => c === "2510" || c === "3010" || c === "3210" || c === "3420")) {
      if (cashDelta > 0) sankhuuOrlogo += cashDelta;
      else sankhuuZarlaga += Math.abs(cashDelta);
    } else {
      if (cashDelta > 0) undsenOrlogo += cashDelta;
      else undsenZarlaga += Math.abs(cashDelta);
    }
  }

  const undsenTsever = undsenOrlogo - undsenZarlaga;
  const khurunguTsever = khurunguOrlogo - khurunguZarlaga;
  const sankhuuTsever = sankhuuOrlogo - sankhuuZarlaga;
  const tseverMungunGuilgee = undsenTsever + khurunguTsever + sankhuuTsever;
  const ekhniiMungu = begNet("1010") + begNet("1020");
  const etssiinMungu = ekhniiMungu + tseverMungunGuilgee;

  // 4. ӨМЧИЙН ӨӨРЧЛӨЛТИЙН ТАЙЛАН (ӨӨТ-4) — Матриц бүтэц
  const uutEkhniiCapital = -begNet("3010");
  const uutEkhniiReserve = -begNet("3210");
  const uutEkhniiRetained = -begNet("3410") + begProfitCum;
  const uutEkhniiNiit = uutEkhniiCapital + uutEkhniiReserve + uutEkhniiRetained;

  const uutNemeltCapital =
    (accStats["3010"]?.guilgeeKredit || 0) - (accStats["3010"]?.guilgeeDebet || 0);
  const uutNemeltReserve =
    (accStats["3210"]?.guilgeeKredit || 0) - (accStats["3210"]?.guilgeeDebet || 0);
  const uutNogdolAshig =
    -((accStats["3420"]?.guilgeeDebet || 0) - (accStats["3420"]?.guilgeeKredit || 0));

  const uutEtssiinCapital = uutEkhniiCapital + uutNemeltCapital;
  const uutEtssiinReserve = uutEkhniiReserve + uutNemeltReserve;
  const uutEtssiinRetained = uutEkhniiRetained + odtCurrent.tseverAshig + uutNogdolAshig;
  const uutEtssiinNiit = uutEtssiinCapital + uutEtssiinReserve + uutEtssiinRetained;

  return {
    sankhuuBaidal: {
      ekhnii: sbtEkhnii,
      etssiin: sbtEtssiin,
    },
    orlogoDelgerengui: {
      omnoh: odtPrev,
      tailant: odtCurrent,
    },
    mungunGuilgee: {
      undsenOrlogo,
      undsenZarlaga,
      undsenTsever,
      khurunguOrlogo,
      khurunguZarlaga,
      khurunguTsever,
      sankhuuOrlogo,
      sankhuuZarlaga,
      sankhuuTsever,
      tseverMungunGuilgee,
      ekhniiMungu,
      etssiinMungu,
    },
    umchiinUurchlult: {
      ekhnii: {
        capital: uutEkhniiCapital,
        reserve: uutEkhniiReserve,
        retained: uutEkhniiRetained,
        niit: uutEkhniiNiit,
      },
      nemelt: {
        capital: uutNemeltCapital,
        reserve: uutNemeltReserve,
        retained: 0,
        niit: uutNemeltCapital + uutNemeltReserve,
      },
      tseverAshig: {
        capital: 0,
        reserve: 0,
        retained: odtCurrent.tseverAshig,
        niit: odtCurrent.tseverAshig,
      },
      nogdolAshig: {
        capital: 0,
        reserve: 0,
        retained: uutNogdolAshig,
        niit: uutNogdolAshig,
      },
      etssiin: {
        capital: uutEtssiinCapital,
        reserve: uutEtssiinReserve,
        retained: uutEtssiinRetained,
        niit: uutEtssiinNiit,
      },
    },
  };
}

/**
 * POST /sankhuu/tailan
 */
exports.sankhuuTailan = asyncHandler(async (req, res) => {
  const ctx = await ajiltanShalgakh(req, res);
  if (!ctx) return;

  const { ekhlel, tugsgul } = ognooKhyazgaar(req.body.ekhlekhOgnoo, req.body.duusakhOgnoo);
  const oroltsuulakhSukh = req.body.oroltsuulakhSukh !== false;

  const [baiguullaga, manualRows, sukhRows] = await Promise.all([
    Baiguullaga(db.erunkhiiKholbolt)
      .findById(ctx.baiguullagiinId)
      .select("ner register barilguud._id barilguud.ner")
      .lean(),
    SankhuuJournal(ctx.kholbolt)
      .find({
        baiguullagiinId: ctx.baiguullagiinId,
        barilgiinId: ctx.barilgiinId,
        ognoo: { $lte: tugsgul },
      })
      .sort({ ognoo: 1, createdAt: 1 })
      .lean(),
    oroltsuulakhSukh
      ? sukhBoditGuilgeeAvya(ctx.kholbolt, ctx.baiguullagiinId, ctx.barilgiinId, tugsgul)
      : Promise.resolve([]),
  ]);

  const allEntries = [...manualRows, ...sukhRows].sort(
    (a, b) => new Date(a.ognoo).getTime() - new Date(b.ognoo).getTime(),
  );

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

  const barilgaNer =
    baiguullaga?.barilguud?.find((b) => String(b._id) === ctx.barilgiinId)?.ner || "";

  res.json({
    success: true,
    baiguullaga: {
      ner: baiguullaga?.ner || "",
      register: baiguullaga?.register || "",
      barilgaNer,
    },
    dansuud: SANKHUU_DANSUUD,
    dansniiTovchoo,
    journal: rangeJournal.slice().reverse(),
    neeltteiAvlaga,
    neeltteiUglug,
    tailan4: buildTailan4(accStats, rangeJournal),
  });
});

/**
 * POST /sankhuu/journal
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
    zardalDans = "5020",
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
    mur = customMur
      .filter((m) => m.dans && (Number(m.debet || 0) > 0 || Number(m.kredit || 0) > 0))
      .map((m) => ({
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
    mur.push({ dans: zardalDans, ner: dansNer(zardalDans), debet: gross - tax, kredit: 0 });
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

  if (mur.length < 2) {
    return aldaa(res, 400, "Дор хаяж 2 мөр давхар бичилт оруулна уу");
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
