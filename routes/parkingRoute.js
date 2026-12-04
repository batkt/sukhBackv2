const express = require("express");
const router = express.Router();
const {
  tokenShalgakh,
  khuudaslalt,
  crud,
  UstsanBarimt,
  db,
} = require("zevbackv2");
const {
  Parking,
  Mashin,
  BlockMashin,
  Uilchluulegch,
  ZurchilteiMashin,
  ZogsooliinTulbur,
  uilchluulegchdiinToo,
  zogsoolTusBurUilchluulegchdiinToo,
  sdkData,
  uilchluulegchTseverliy,
  zogsooliinDunAvya,
  TokiMashin,
  uilchluulegchGaraasBurtgey,
  EzenUrisanMashin,
} = require("sukhParking-v1");
const {
  zogsooloosEbarimtUusgye,
  zogsooloosEbarimtShineUusgye,
  ebarimtDuudya,
  autoApproveQr,
} = require("../routes/ebarimtRoute");
const ZogsooliinIp = require("../models/zogsooliinIp");
const OrshinSuugch = require("../models/orshinSuugch");
const Sonorduulga = require("../models/sonorduulga");
const Ebarimt = require("../models/ebarimt");
const EbarimtShine = require("../models/ebarimtShine");
const KassCameraKhaalt = require("../models/kassCameraKhaalt");
const uneguiMashin = require("../models/uneguiMashin");
const KhaalgaNeeyeTuukh = require("../models/khaalgaNeeyeTuukh");
const mashinModel = require("../models/mashin"); // lowercase mashin collection

const {
  orshinSuugchidSonorduulgaIlgeeye,
} = require("../controller/appNotification");
const lodash = require("lodash");
const moment = require("moment");
const Baiguullaga = require("../models/baiguullaga");
const { zogsoolNiitDungeerEbarimtShivye } = require("../routes/ebarimtRoute");
const { resolveDistrictCode } = require("../lib/districtMapping");
const { resolveParkingEbarimtConfig } = require("../lib/parkingEbarimtHelper");
const { msgIlgeeye } = require("../controller/orshinSuugch");
const MsgTuukh = require("../models/msgTuukh");
const client = require("../routes/redisClient");
const crypto = require("crypto");
const { QuickQpayObject } = require("quickqpaypackv2");
const axios = require("axios");
const { resolveBpaySukhContext } = require("../utils/bpaySukhContext");

/*crud(router, "parking", Parking, UstsanBarimt, async (req, res, next) => {
});*/
router.get("/parking", tokenShalgakh, async (req, res, next) => {
  try {
    const bpayCtx = await resolveBpaySukhContext({
      residentId: req.body?.nevtersenAjiltniiToken?.id,
      baiguullagiinId: req.query.baiguullagiinId,
      barilgiinId: req.query.barilgiinId,
      tukhainBaaziinKholbolt: req.body.tukhainBaaziinKholbolt || db.erunkhiiKholbolt,
    });
    const baiguullagiinId = bpayCtx.baiguullagiinId;
    const barilgiinId = bpayCtx.barilgiinId;
    const page = parseInt(req.query.khuudasniiDugaar) || 1;
    const limit = parseInt(req.query.khuudasniiKhemjee) || 10;

    const query = {};
    if (baiguullagiinId) query.baiguullagiinId = baiguullagiinId;

    // ── Бүх барилгад хамаарах зогсоол ────────────────────────────────────
    // Нэг зогсоол хэд хэдэн барилгад үйлчилж болно (нийтийн доод хэсэг,
    // хамтарсан хашаа). Тийм зогсоолыг `tokhirgoo.bukhBarilgadEsekh`-ээр
    // тэмдэглэнэ.
    //
    // Өмнө нь `barilgiinId`-аар ХАТУУ шүүдэг байсан тул тэр зогсоол зөвхөн
    // өөрийн барилгын сонголт дор харагдаж, бусад барилга сонговол хуудас
    // ХООСОН гардаг байв. Хаалга нь эдгээр машиныг оруулдаг (`barilgaTusBur`
    // унтраалттай) тул зөвхөн UI зөрүүтэй байсан.
    //
    // Тэмдэглэгээг `tokhirgoo` (Mixed) дотор хадгалсан нь зориудаар:
    // `Parking` схем нь sukhParking-v1 багц дотор байдаг тул шинэ талбар
    // нэмэх нь багцыг дахин нийтлэхийг шаардана.
    if (barilgiinId) {
      query.$or = [
        { barilgiinId },
        { "tokhirgoo.bukhBarilgadEsekh": true },
      ];
    }

    const kholbolt = bpayCtx.tukhainBaaziinKholbolt || db.erunkhiiKholbolt;
    const ParkingModel = Parking(kholbolt);
    const list = await ParkingModel.find(query)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await ParkingModel.countDocuments(query);

    let orshinSuugchKhaalgaNeehEsekh = false;
    if (baiguullagiinId) {
      const BaiguullagaModel = Baiguullaga(db.erunkhiiKholbolt);
      const org = await BaiguullagaModel.findById(baiguullagiinId)
        .select("tokhirgoo barilguud")
        .lean();

      if (org) {
        let bSetting = undefined;
        if (barilgiinId) {
          const targetBarilga = org.barilguud?.find(
            (b) => String(b._id) === String(barilgiinId)
          );
          bSetting = targetBarilga?.tokhirgoo?.orshinSuugchKhaalgaNeehEsekh;
        }
        const oSetting = org.tokhirgoo?.orshinSuugchKhaalgaNeehEsekh;

        if (bSetting !== undefined && bSetting !== null) {
          orshinSuugchKhaalgaNeehEsekh = !!bSetting;
        } else {
          orshinSuugchKhaalgaNeehEsekh = !!oSetting;
        }
      }
    }

    // ????? ???????? ??????? ???????? ?????? ? (orshinSuugchKhaalgaNeehEsekh === false),
    // ?????? ????????? ??????????? (????? ?????? ?????? ??????????) ?????????
    // ????? ???? ??? ??????? ??? ??? ???? "????" ???? ?????????.
    const userId = req.body?.nevtersenAjiltniiToken?.id;
    if (!orshinSuugchKhaalgaNeehEsekh && userId) {
      try {
        let u = await OrshinSuugch(db.erunkhiiKholbolt)
          .findById(userId)
          .select("khaalgaNeehErkh undsenId")
          .lean();

        if (u && u.undsenId && !u.khaalgaNeehErkh) {
          const undsen = await OrshinSuugch(db.erunkhiiKholbolt)
            .findById(u.undsenId)
            .select("khaalgaNeehErkh")
            .lean();
          if (undsen?.khaalgaNeehErkh) {
            u.khaalgaNeehErkh = true;
          }
        }

        if (!u) {
          const Khariltsagch = require("../models/khariltsagch");
          u = await Khariltsagch(db.erunkhiiKholbolt)
            .findById(userId)
            .select("khaalgaNeehErkh")
            .lean();
        }

        if (u?.khaalgaNeehErkh === true) {
          orshinSuugchKhaalgaNeehEsekh = true;
        }
      } catch (err) {
        console.warn("[parking] User khaalgaNeehErkh check error:", err.message);
      }
    }

    res.json({
      success: true,
      jagsaalt: list,
      list: list,
      data: list,
      niitMur: total,
      total,
      orshinSuugchKhaalgaNeehEsekh,
    });
  } catch (error) {
    next(error);
  }
});

crud(router, "parking", Parking, UstsanBarimt);
crud(router, "zurchilteiMashin", ZurchilteiMashin, UstsanBarimt);
crud(router, "mashin", Mashin, UstsanBarimt);
crud(router, "blockMashin", BlockMashin, UstsanBarimt);
// Ажилтнаар шүүсэн ч цэнэглэлт (автомат) үлдэхээр шүүлтүүрийг өргөтгөнө.
// router.get("/zogsoolUilchluulegch", tokenShalgakh, async (req, res, next) => {
//   try {
//     const body = req.query;
//     if (!!body?.query) body.query = JSON.parse(body.query);
//     if (!!body?.order) body.order = JSON.parse(body.order);
//     if (!!body?.khuudasniiDugaar)
//       body.khuudasniiDugaar = Number(body.khuudasniiDugaar);
//     if (!!body?.khuudasniiKhemjee)
//       body.khuudasniiKhemjee = Number(body.khuudasniiKhemjee);
//     if (!!body?.search) body.search = String(body.search);

//     const createdAt = body.query?.createdAt;

//     if (createdAt && createdAt.$gte && createdAt.$lte) {
//       const start = moment(createdAt.$gte);
//       const end = moment(createdAt.$lte);
//       const now = moment();

//       const isMultiMonth =
//         start.year() !== end.year() || start.month() !== end.month();

//       if (isMultiMonth) {
//         const collectionsToQuery = [];
//         let current = start.clone().startOf("month");

//         while (current.isSameOrBefore(end, "month")) {
//           const isCurrentMonth =
//             current.year() === now.year() && current.month() === now.month();

//           if (isCurrentMonth) {
//             collectionsToQuery.push({
//               name: null,
//               startDate: current.clone().startOf("month").toDate(),
//               endDate: current.clone().endOf("month").toDate(),
//               isMain: true,
//             });
//           } else {
//             const y = current.year();
//             const m = String(current.month() + 1).padStart(2, "0");
//             const archiveName = `Uilchluulegch${y}${m}`;

//             collectionsToQuery.push({
//               name: archiveName,
//               startDate: current.clone().startOf("month").toDate(),
//               endDate: current.clone().endOf("month").toDate(),
//               isMain: false,
//             });
//           }

//           current.add(1, "month");
//         }

//         const allResults = [];

//         for (const collection of collectionsToQuery) {
//           try {
//             const collectionQuery = { ...body.query };
//             collectionQuery.createdAt = {
//               $gte:
//                 collection.startDate > new Date(createdAt.$gte)
//                   ? collection.startDate
//                   : new Date(createdAt.$gte),
//               $lte:
//                 collection.endDate < new Date(createdAt.$lte)
//                   ? collection.endDate
//                   : new Date(createdAt.$lte),
//             };

//             const model = collection.isMain
//               ? Uilchluulegch(req.body.tukhainBaaziinKholbolt)
//               : Uilchluulegch(
//                   req.body.tukhainBaaziinKholbolt,
//                   false,
//                   collection.name
//                 );

//             const results = await model
//               .find(collectionQuery)
//               .sort(body.order)
//               .lean();

//             allResults.push(...results);
//           } catch (err) {
//           }
//         }

//         const orderKey =
//           Object.keys(body.order || { createdAt: -1 })[0] || "createdAt";
//         const orderDir = body.order?.[orderKey] || -1;

//         allResults.sort((a, b) => {
//           let aVal = a[orderKey];
//           let bVal = b[orderKey];

//           if (orderKey === "createdAt" || orderKey.includes("Ognoo")) {
//             aVal = new Date(aVal);
//             bVal = new Date(bVal);
//           }

//           if (aVal instanceof Date && bVal instanceof Date) {
//             const diff = aVal.getTime() - bVal.getTime();
//             return orderDir === -1 ? -diff : diff;
//           }

//           if (aVal < bVal) return orderDir === -1 ? 1 : -1;
//           if (aVal > bVal) return orderDir === -1 ? -1 : 1;
//           return 0;
//         });

//         const startIndex = (body.khuudasniiDugaar - 1) * body.khuudasniiKhemjee;
//         const endIndex = startIndex + body.khuudasniiKhemjee;
//         const paginatedResults = allResults.slice(startIndex, endIndex);

//         return res.send({
//           jagsaalt: paginatedResults,
//           niitMur: allResults.length,
//           khuudasniiDugaar: body.khuudasniiDugaar,
//           khuudasniiKhemjee: body.khuudasniiKhemjee,
//           archiveName: "multi-month",
//           collections: collectionsToQuery.map((c) => c.name || "main"),
//         });
//       }
//     }

//     var archiveName = null;
//     if (body?.query?.archiveName) {
//       archiveName = body.query.archiveName;
//       delete body.query.archiveName;
//     }

//     let model;
//     if (archiveName) {
//       model = Uilchluulegch(
//         req.body.tukhainBaaziinKholbolt,
//         false,
//         archiveName
//       );
//     } else {
//       model = Uilchluulegch(req.body.tukhainBaaziinKholbolt);
//     }

//     khuudaslalt(model, body)
//       .then((result) => {
//         res.send({
//           ...result,
//           archiveName: archiveName,
//         });
//       })
//       .catch((err) => {
//         next(err);
//       });
//   } catch (error) {
//     next(error);
//   }
// });
crud(router, "zogsoolUilchluulegch", Uilchluulegch, UstsanBarimt);
// crud(router, "zogsoolUilchluulegch", (conn) => Uilchluulegch(conn, true), UstsanBarimt);

// Custom PUT for uilchluulegch to avoid zevbackv2 crud _id bug
router.put("/uilchluulegch/:id", tokenShalgakh, async (req, res, next) => {
  try {
    const uilchluulegchModel = Uilchluulegch(req.body.tukhainBaaziinKholbolt);

    const EXCLUDED = new Set([
      "_id", "id", "createdAt", "updatedAt",
      "tukhainBaaziinKholbolt", "erunkhiiKholbolt",
      "nevtersenAjiltniiToken", "baiguullagiinId",
    ]);
    const setObj = {};
    for (const key of Object.keys(req.body)) {
      if (!EXCLUDED.has(key)) {
        setObj[key] = req.body[key];
      }
    }
    await uilchluulegchModel.updateOne(
      { _id: req.params.id },
      { $set: setObj },
    );
    res.send("Amjilttai");
  } catch (err) {
    next(err);
  }
});

crud(router, "uilchluulegch", Uilchluulegch, UstsanBarimt);
crud(router, "kassCameraKhaalt", KassCameraKhaalt, UstsanBarimt);
/*
crud(router, "zogsoolUilchluulegch", async (req, res, next) => {
});
*/

/*router.post("/khaalganiiErkh", tokenShalgakh, async (req, res, next) => {
    try {
        const body = req.body.query;
        let bulk = [];
        if(body.khaalga?.length > 0){
            for await (const id of body.khaalga) {
                bulk.push({
                        updateOne: {
                            filter: { "khaalga._id": id },
                            update: {
                                "khaalga.ajiltnuud.id": body.ajiltan,
                            },
                        },
                    })
            }
        }
        if (bulk!==[])
            Parking(req.body.tukhainBaaziinKholbolt)
                .bulkWrite(bulk)
                .then((bulkWriteOpResult) => {
                })
                .catch((err) => {
                });

    } catch (error) {
        next(error);
    }
});*/

router.get(
  "/zogsoolUilchluulegchJagsaalt",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const body = req.query;
      if (!!body?.query) body.query = JSON.parse(body.query);
      if (!!body?.order) body.order = JSON.parse(body.order);
      if (!!body?.khuudasniiDugaar)
        body.khuudasniiDugaar = Number(body.khuudasniiDugaar);
      if (!!body?.khuudasniiKhemjee)
        body.khuudasniiKhemjee = Number(body.khuudasniiKhemjee);
      if (!!body?.search) body.search = String(body.search);

      const extractDate = (dateFilter, preferStart = true) => {
        if (!dateFilter) return null;

        if (preferStart && dateFilter.$gte) {
          return new Date(dateFilter.$gte);
        } else if (!preferStart && dateFilter.$lte) {
          return new Date(dateFilter.$lte);
        } else if (dateFilter.$gte) {
          return new Date(dateFilter.$gte);
        } else if (dateFilter.$lte) {
          return new Date(dateFilter.$lte);
        } else if (dateFilter.$eq) {
          return new Date(dateFilter.$eq);
        } else if (
          typeof dateFilter === "string" ||
          dateFilter instanceof Date
        ) {
          return new Date(dateFilter);
        }
        return null;
      };

      // Extract date from query (don't modify original query)
      let startDate = null;
      let endDate = null;
      let dateFilter = null;

      if (body?.query) {
        // Check direct fields
        dateFilter = body.query.createdAt || body.query["tuukh.tulbur.ognoo"];

        // Check in $and array
        if (!dateFilter && body.query.$and && Array.isArray(body.query.$and)) {
          for (const condition of body.query.$and) {
            if (condition.createdAt) {
              dateFilter = condition.createdAt;
              break;
            }
            if (condition["tuukh.tulbur.ognoo"]) {
              dateFilter = condition["tuukh.tulbur.ognoo"];
              break;
            }
          }
        }
      }

      if (dateFilter) {
        startDate = extractDate(dateFilter, true);
        endDate = extractDate(dateFilter, false);
      }

      if (startDate && !endDate) endDate = startDate;
      if (!startDate && endDate) startDate = endDate;

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;

      const collectionsToQuery = [];
      const addedCollections = new Set();

      if (startDate && !isNaN(startDate.getTime())) {
        const start = new Date(startDate);
        const end =
          endDate && !isNaN(endDate.getTime())
            ? new Date(endDate)
            : new Date(startDate);

        // Add ±1 month buffer
        const bufferedStart = new Date(start);
        bufferedStart.setMonth(bufferedStart.getMonth() - 1);

        const bufferedEnd = new Date(end);
        bufferedEnd.setMonth(bufferedEnd.getMonth() + 1);

        const current = new Date(
          bufferedStart.getFullYear(),
          bufferedStart.getMonth(),
          1,
        );
        const endMonthDate = new Date(
          bufferedEnd.getFullYear(),
          bufferedEnd.getMonth(),
          1,
        );

        while (current <= endMonthDate) {
          const year = current.getFullYear();
          const month = current.getMonth() + 1;
          const isCurrentMonth = year === currentYear && month === currentMonth;

          if (isCurrentMonth) {
            // Current month - add both archive and main
            const archiveName = `Uilchluulegch${year}${String(month).padStart(2, "0")}`;

            if (!addedCollections.has(archiveName)) {
              collectionsToQuery.push({
                name: archiveName,
                year,
                month,
                isCurrent: true,
              });
              addedCollections.add(archiveName);
            }

            if (!addedCollections.has("Uilchluulegch")) {
              collectionsToQuery.push({
                name: null,
                year,
                month,
                isCurrent: true,
              });
              addedCollections.add("Uilchluulegch");
            }
          } else {
            // Past/future month - add archive only
            const archiveName = `Uilchluulegch${year}${String(month).padStart(2, "0")}`;

            if (!addedCollections.has(archiveName)) {
              collectionsToQuery.push({
                name: archiveName,
                year,
                month,
                isCurrent: false,
              });
              addedCollections.add(archiveName);
            }
          }

          current.setMonth(current.getMonth() + 1);
        }
      }

      if (collectionsToQuery.length === 0) {
        collectionsToQuery.push({
          name: null,
          isCurrent: true,
        });
      }

      // Огнооны шүүлтийг зогсолтын ЦАГААР бодуулна, зөвхөн `createdAt`-аар бус.
      //
      // Уилчлүүлэгчийн бичлэг ДАХИН хэрэглэгддэг: `tuukh` массив үргэлж нэг
      // элементтэй бөгөөд машин дахин орохад тэр элементийн `orsonTsag` л
      // дарж бичигддэг (sdkService болон гараас бүртгэх хоёр зам). Ингэхэд
      // `createdAt` нь бичлэг ХАМГИЙН ЭХЭНД үүссэн өдөр хэвээр үлддэг.
      //
      // Тиймээс өнөөдрийн зогсолт өмнөх өдрийн `createdAt`-тай бичлэг дээр
      // хийгдвэл `createdAt`-ын шүүлтэд ОРОХГҮЙ — жагсаалт хоосон харагдана.
      // Шинээр үүссэн бичлэгүүд (ихэвчлэн үйлчлүүлэгч) харагдсаар байдаг тул
      // асуудал нь "хааяа" шинжтэй болдог.
      //
      // `createdAt`-ыг шүүлтээс БҮРЭН хаяв. Үлдээвэл нэг мөр ХОЁР өдөрт
      // харагдана: үүссэн өдөр (тэр өдөр зогсолт болоогүй ч) ба бодит
      // зогсолтын өдөр. Өдрийн хаалт, орлогын тайлан давхардана.
      //
      // Индекс 0-ийг хэрэглэсэн нь UI мөр бүрд `tuukh[0]`-ийг л зурдагтай
      // таарна. Цаггүй хоосон "хий" бичлэг (`tsagiinTuukh: []`) одооноос
      // жагсаалтад гарахгүй — тэр нь зогсолт биш, дүүргэгдээгүй сан.
      if (dateFilter && body?.query?.createdAt) {
        const ognoonuud = [
          { "tuukh.0.tsagiinTuukh.0.orsonTsag": dateFilter },
          { "tuukh.0.tsagiinTuukh.0.garsanTsag": dateFilter },
        ];
        delete body.query.createdAt;
        body.query.$and = [
          ...(Array.isArray(body.query.$and) ? body.query.$and : []),
          { $or: ognoonuud },
        ];
      }

      if (collectionsToQuery.length === 1) {
        const model = collectionsToQuery[0].name
          ? Uilchluulegch(
            req.body.tukhainBaaziinKholbolt,
            false,
            collectionsToQuery[0].name,
          )
          : Uilchluulegch(req.body.tukhainBaaziinKholbolt);

        khuudaslalt(model, body)
          .then(async (result) => {
            // Normalize: ensure turul is populated at root level from mashin object
            if (result.jagsaalt && Array.isArray(result.jagsaalt)) {
              // Get unique plate numbers that need lookup
              const platesNeedingLookup = result.jagsaalt
                .filter(v => !v.turul && !v.mashin && v.mashiniiDugaar)
                .map(v => v.mashiniiDugaar);

              // Lookup mashin data for plates without mashin reference (both collections)
              const mashinMap = new Map();
              if (platesNeedingLookup.length > 0) {
                try {
                  const kholbolt = req.body.tukhainBaaziinKholbolt || req.query.tukhainBaaziinKholbolt;
                  const uniquePlates = [...new Set(platesNeedingLookup)];

                  // Query both uppercase Mashin and lowercase mashin collections
                  const [mashinResultsUpper, mashinResultsLower] = await Promise.all([
                    Mashin(kholbolt).find({ dugaar: { $in: uniquePlates } }).lean().catch(() => []),
                    mashinModel(kholbolt).find({ dugaar: { $in: uniquePlates } }).lean().catch(() => [])
                  ]);

                  // Add uppercase Mashin results first
                  mashinResultsUpper.forEach(m => {
                    if (m.dugaar) mashinMap.set(m.dugaar, m);
                  });
                  // Add lowercase mashin results (will override if plate exists in both)
                  mashinResultsLower.forEach(m => {
                    if (m.dugaar) mashinMap.set(m.dugaar, m);
                  });
                } catch (e) {
                  console.error("[Mashin lookup error]", e.message);
                }
              }

              const ownerIds = [
                ...new Set(
                  result.jagsaalt
                    .map(v => {
                      const m = v.mashin || mashinMap.get(v.mashiniiDugaar);
                      return m?.ezemshigchiinId || m?.orshinSuugchiinId || v.ezemshigchiinId || v.orshinSuugchiinId;
                    })
                    .filter(Boolean)
                )
              ];

              let khariltsagchIds = new Set();
              if (ownerIds.length > 0) {
                try {
                  const Khariltsagch = require("../models/khariltsagch");
                  const { db } = require("zevbackv2");
                  const foundKhar = await Khariltsagch(db.erunkhiiKholbolt)
                    .find({ _id: { $in: ownerIds } })
                    .distinct("_id");
                  khariltsagchIds = new Set(foundKhar.map(String));
                } catch (e) {
                  console.error("[Khariltsagch lookup error]", e.message);
                }
              }

              result.jagsaalt = result.jagsaalt.map((v) => {
                const doc = v && typeof v.toObject === "function" ? v.toObject() : (v?._doc ? { ...v._doc, ...v } : { ...v });
                const mashin = doc.mashin || mashinMap.get(doc.mashiniiDugaar);
                const ownerId = String(mashin?.ezemshigchiinId || mashin?.orshinSuugchiinId || doc.ezemshigchiinId || doc.orshinSuugchiinId || "");
                const isKhariltsagchOwner = ownerId && khariltsagchIds.has(ownerId);
                const mashinTurul = isKhariltsagchOwner ? "Харилцагч" : (mashin?.turul || mashin?.zochinTurul);
                const hasResidentData = mashin?.ezenToot || mashin?.orshinSuugchiinId || mashin?.ezemshigchiinNer;
                const isKhariltsagch =
                  isKhariltsagchOwner ||
                  mashinTurul === "Харилцагч" ||
                  mashin?.ezemshigchiinTurul === "Khariltsagch" ||
                  mashin?.zochinTurul === "Харилцагч" ||
                  doc.turul === "Харилцагч";

                if (isKhariltsagch) {
                  if (isKhariltsagchOwner && mashin?._id && (mashin.turul !== "Харилцагч" || mashin.zochinTurul !== "Харилцагч")) {
                    const kholbolt = req.body.tukhainBaaziinKholbolt || req.query.tukhainBaaziinKholbolt;
                    Mashin(kholbolt).updateOne(
                      { _id: mashin._id },
                      { $set: { turul: "Харилцагч", zochinTurul: "Харилцагч" } }
                    ).exec().catch(() => { });
                  }
                  return {
                    ...doc,
                    turul: "Харилцагч",
                    toot: doc.toot || mashin?.ezenToot,
                    orshinSuugchiinNer: doc.orshinSuugchiinNer || mashin?.ezemshigchiinNer,
                    mashin: mashin ? { ...mashin, turul: "Харилцагч", zochinTurul: "Харилцагч" } : doc.mashin,
                  };
                }

                // If root turul is missing but mashin has it, or mashin has resident indicators
                if (!doc.turul && (mashinTurul || hasResidentData)) {
                  return {
                    ...doc,
                    turul: mashinTurul || "Оршин суугч",
                    toot: doc.toot || mashin?.ezenToot,
                    orshinSuugchiinNer: doc.orshinSuugchiinNer || mashin?.ezemshigchiinNer,
                    mashin: mashin || doc.mashin,
                  };
                }
                return doc;
              });
            }
            res.send(result);
          })
          .catch((err) => {
            next(err);
          });
      } else {
        try {
          const allResults = [];

          const originalPage = body.khuudasniiDugaar || 1;
          const originalLimit = body.khuudasniiKhemjee || 500;

          for (const collection of collectionsToQuery) {
            const model = collection.name
              ? Uilchluulegch(
                req.body.tukhainBaaziinKholbolt,
                false,
                collection.name,
              )
              : Uilchluulegch(req.body.tukhainBaaziinKholbolt);

            const queryBody = {
              ...body,
              khuudasniiDugaar: 1,
              khuudasniiKhemjee: 999999,
            };

            try {
              const result = await khuudaslalt(model, queryBody);

              if (result.jagsaalt && result.jagsaalt.length > 0) {
                allResults.push(...result.jagsaalt);
              }
            } catch (collectionError) {
              console.error(
                `Error querying ${collection.name || "Uilchluulegch"}:`,
                collectionError.message,
              );
            }
          }

          // Sort if order is specified
          if (body.order && Object.keys(body.order).length > 0) {
            const sortField = Object.keys(body.order)[0];
            const sortOrder = body.order[sortField];

            if (sortField) {
              allResults.sort((a, b) => {
                const getNestedValue = (obj, path) => {
                  if (!path || typeof path !== "string") return undefined;
                  return path.split(".").reduce((curr, prop) => {
                    return curr?.[prop];
                  }, obj);
                };

                const aVal = getNestedValue(a, sortField);
                const bVal = getNestedValue(b, sortField);

                if (aVal < bVal) return sortOrder === 1 ? -1 : 1;
                if (aVal > bVal) return sortOrder === 1 ? 1 : -1;
                return 0;
              });
            }
          }

          const startIndex = (originalPage - 1) * originalLimit;
          const endIndex = startIndex + originalLimit;
          let paginatedResults = allResults.slice(startIndex, endIndex);

          // Normalize: ensure turul is populated at root level from mashin object
          // Get unique plate numbers that need lookup
          const platesNeedingLookup = paginatedResults
            .filter(v => !v.turul && !v.mashin && v.mashiniiDugaar)
            .map(v => v.mashiniiDugaar);

          // Lookup mashin data for plates without mashin reference (both collections)
          const mashinMap = new Map();
          if (platesNeedingLookup.length > 0) {
            try {
              const kholbolt = req.body.tukhainBaaziinKholbolt || req.query.tukhainBaaziinKholbolt;
              const uniquePlates = [...new Set(platesNeedingLookup)];

              // Query both uppercase Mashin and lowercase mashin collections
              const [mashinResultsUpper, mashinResultsLower] = await Promise.all([
                Mashin(kholbolt).find({ dugaar: { $in: uniquePlates } }).lean().catch(() => []),
                mashinModel(kholbolt).find({ dugaar: { $in: uniquePlates } }).lean().catch(() => [])
              ]);

              // Add uppercase Mashin results first
              mashinResultsUpper.forEach(m => {
                if (m.dugaar) mashinMap.set(m.dugaar, m);
              });
              // Add lowercase mashin results (will override if plate exists in both)
              mashinResultsLower.forEach(m => {
                if (m.dugaar) mashinMap.set(m.dugaar, m);
              });
            } catch (e) {
              console.error("[Mashin lookup error]", e.message);
            }
          }

          const ownerIds = [
            ...new Set(
              paginatedResults
                .map(v => {
                  const m = v.mashin || mashinMap.get(v.mashiniiDugaar);
                  return m?.ezemshigchiinId || m?.orshinSuugchiinId || v.ezemshigchiinId || v.orshinSuugchiinId;
                })
                .filter(Boolean)
            )
          ];

          let khariltsagchIds = new Set();
          if (ownerIds.length > 0) {
            try {
              const Khariltsagch = require("../models/khariltsagch");
              const { db } = require("zevbackv2");
              const foundKhar = await Khariltsagch(db.erunkhiiKholbolt)
                .find({ _id: { $in: ownerIds } })
                .distinct("_id");
              khariltsagchIds = new Set(foundKhar.map(String));
            } catch (e) {
              console.error("[Khariltsagch lookup error]", e.message);
            }
          }

          paginatedResults = paginatedResults.map((v) => {
            const doc = v && typeof v.toObject === "function" ? v.toObject() : (v?._doc ? { ...v._doc, ...v } : { ...v });
            const mashin = doc.mashin || mashinMap.get(doc.mashiniiDugaar);
            const ownerId = String(mashin?.ezemshigchiinId || mashin?.orshinSuugchiinId || doc.ezemshigchiinId || doc.orshinSuugchiinId || "");
            const isKhariltsagchOwner = ownerId && khariltsagchIds.has(ownerId);
            const mashinTurul = isKhariltsagchOwner ? "Харилцагч" : (mashin?.turul || mashin?.zochinTurul);
            const hasResidentData = mashin?.ezenToot || mashin?.orshinSuugchiinId || mashin?.ezemshigchiinNer;
            const isKhariltsagch =
              isKhariltsagchOwner ||
              mashinTurul === "Харилцагч" ||
              mashin?.ezemshigchiinTurul === "Khariltsagch" ||
              mashin?.zochinTurul === "Харилцагч" ||
              doc.turul === "Харилцагч";

            if (isKhariltsagch) {
              if (isKhariltsagchOwner && mashin?._id && (mashin.turul !== "Харилцагч" || mashin.zochinTurul !== "Харилцагч")) {
                const kholbolt = req.body.tukhainBaaziinKholbolt || req.query.tukhainBaaziinKholbolt;
                Mashin(kholbolt).updateOne(
                  { _id: mashin._id },
                  { $set: { turul: "Харилцагч", zochinTurul: "Харилцагч" } }
                ).exec().catch(() => { });
              }
              return {
                ...doc,
                turul: "Харилцагч",
                toot: doc.toot || mashin?.ezenToot,
                orshinSuugchiinNer: doc.orshinSuugchiinNer || mashin?.ezemshigchiinNer,
                mashin: mashin ? { ...mashin, turul: "Харилцагч", zochinTurul: "Харилцагч" } : doc.mashin,
              };
            }

            // If root turul is missing but mashin has it, or mashin has resident indicators
            if (!doc.turul && (mashinTurul || hasResidentData)) {
              return {
                ...doc,
                turul: mashinTurul || "Оршин суугч",
                toot: doc.toot || mashin?.ezenToot,
                orshinSuugchiinNer: doc.orshinSuugchiinNer || mashin?.ezemshigchiinNer,
                mashin: mashin || doc.mashin,
              };
            }
            return doc;
          });

          res.send({
            khuudasniiDugaar: originalPage,
            khuudasniiKhemjee: originalLimit,
            jagsaalt: paginatedResults,
            niitMur: allResults.length,
            niitKhuudas: Math.ceil(allResults.length / originalLimit),
          });
        } catch (err) {
          next(err);
        }
      }
    } catch (error) {
      next(error);
    }
  },
);
router.get("/zogsoolJagsaalt", tokenShalgakh, async (req, res, next) => {
  try {
    const body = req.query;
    if (!!body?.query) body.query = JSON.parse(body.query);
    if (!!body?.order) body.order = JSON.parse(body.order);
    if (!!body?.khuudasniiDugaar)
      body.khuudasniiDugaar = Number(body.khuudasniiDugaar);
    if (!!body?.khuudasniiKhemjee)
      body.khuudasniiKhemjee = Number(body.khuudasniiKhemjee);
    if (!!body?.search) body.search = String(body.search);

    khuudaslalt(Parking(req.body.tukhainBaaziinKholbolt), body)
      .then((result) => {
        res.send(result);
      })
      .catch((err) => {
        next(err);
      });
  } catch (error) {
    next(error);
  }
});

router.post("/zogsoolUstgay", tokenShalgakh, async (req, res, next) => {
  try {
    Parking(req.body.tukhainBaaziinKholbolt)
      .findOne({
        _id: req.body.id,
      })
      .then(async (result) => {
        var barimt = new UstsanBarimt(req.body.tukhainBaaziinKholbolt)();
        barimt.class = "Zogsool";
        barimt.object = result;
        if (req.body.nevtersenAjiltniiToken) {
          barimt.ajiltniiNer = req.body.nevtersenAjiltniiToken.ner;
          barimt.ajiltniiId = req.body.nevtersenAjiltniiToken.id;
        }
        barimt.baiguullagiinId = req.body.baiguullagiinId;
        barimt.isNew = true;
        barimt.save();
        Parking(req.body.tukhainBaaziinKholbolt)
          .deleteOne({
            _id: req.body.id,
          })
          .then((result1) => {
            res.send("Amjilttai");
          })
          .catch((err) => {
            next(err);
          });
      })
      .catch((err1) => {
        next(err1);
      });
  } catch (error) {
    next(error);
  }
});

/**
 * Латин/кирилл ижил дүрст үсгийг кирилл рүү нэгтгэнэ. Улсын дугаар кирилл
 * бичигтэй тул ANPR-ийн буцаасан латин хувилбарыг ижилтгэж харьцуулна.
 */
const IJIL_DURST = {
  A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М",
  O: "О", P: "Р", T: "Т", X: "Х", Y: "У",
};

/**
 * Харьцуулахад зориулж дугаарыг жишсэн хэлбэрт оруулна. ЗӨВХӨН харьцуулахад
 * хэрэглэнэ — хадгалах утгыг өөрчлөхгүй.
 */
function dugaarJishikh(dugaar) {
  return String(dugaar || "")
    // Зай, тэг өргөнтэй болон удирдах тэмдэгтүүдийг бүрэн хасна.
    .replace(/[\s\u200B-\u200D\uFEFF\u0000-\u001F]/g, "")
    .toUpperCase()
    .split("")
    .map((u) => IJIL_DURST[u] || u)
    .join("");
}

/** Алдаа мөшгихөд туслах: тэмдэгт бүрийн Unicode код. */
function kodJagsaalt(dugaar) {
  return String(dugaar || "")
    .split("")
    .map((u) => "U+" + u.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"))
    .join(" ");
}

router.post("/zogsoolSdkService", tokenShalgakh, async (req, res, next) => {
  try {
    if (req.body.mashiniiDugaar)
      // .trim() to match how CAMERA_IP is handled two lines down. Without it a
      // trailing space from the ANPR read makes the plate a different string
      // than the one stored at entry, and every lookup misses. Also strip "Blocked" prefix.
      req.body.mashiniiDugaar = req.body.mashiniiDugaar
        .replace(/\0/g, "")
        .replace(/^(blocked|блок)\s*/i, "")
        .trim();
    if (req.body.CAMERA_IP)
      req.body.CAMERA_IP = req.body.CAMERA_IP.replace(/\0/g, "").trim();
    if (req.body.camerA_IP)
      req.body.camerA_IP = req.body.camerA_IP.replace(/\0/g, "").trim();
    if (!!req?.body?.color) {
    }
    const medegdel = async (uilchluulegch, orshinSuugchiinId) => {

      /**
       * Web.с машин бүртгэсэн тохиолдолд orshinSuugchiinId байхгүй байгаа тул
       * зарим машин дээр orshinSuugchiinId undefined ирж болно.
       * */
      var firebaseToken = req.body.firebaseToken;
      var kharilltsagch = await OrshinSuugch(
        req.body.tukhainBaaziinKholbolt,
      ).findOne({ _id: orshinSuugchiinId });
      if (!!kharilltsagch) {
        const medeelel = {
          title: "Зогсоол",
          body: `<span>
          <div style="display:flex; flex-direction:row; justify-content:space-between">
            <p style="width:maxContent; text-align:left">Машин:</p>
            <p style="width:maxContent; text-align:right; color: #999999">${uilchluulegch.mashiniiDugaar
            }</p>
          </div>
          <div style="display:flex; flex-direction:row; justify-content:space-between">
            <p style="width:maxContent; text-align:left">Орсон:</p>
            <p style="width:maxContent; text-align:right; color: #999999">${moment(
              uilchluulegch.tuukh[0].tsagiinTuukh[0].orsonTsag,
            ).format("YYYY/MM/DD HH:mm:ss")}</p>
          </div>
          <div style="display:flex; flex-direction:row; justify-content:space-between">
            <p style="width:maxContent; text-align:left">Гарсан:</p>
            <p style="width:maxContent; text-align:right; color: #999999">${moment(
              uilchluulegch.tuukh[0].tsagiinTuukh[0].garsanTsag,
            ).format("YYYY/MM/DD HH:mm:ss")}</p>
          </div>
          <div style="display:flex; flex-direction:row; justify-content:space-between">
            <p style="width:maxContent; text-align:left">Хугацаа:</p>
            <p style="width:maxContent; text-align:right; color: #999999">${uilchluulegch.tuukh[0].niitKhugatsaa
            } мин</p>
          </div>
          <div style="display:flex; flex-direction:row; justify-content:space-between">
            <p style="width:maxContent; text-align:left">Дүн:</p>
            <p style="width:maxContent; text-align:right; color: #999999; font-weight: bold">${uilchluulegch.tuukh[0].tulukhDun
            } </p>
          </div>
          </span>`,
        };
        firebaseToken = kharilltsagch.firebaseToken;
        if (!!firebaseToken) {
          orshinSuugchidSonorduulgaIlgeeye(
            firebaseToken,
            medeelel,
            (r) => {
              var sonorduulga = new Sonorduulga(
                req.body.tukhainBaaziinKholbolt,
              )();
              sonorduulga.orshinSuugchiinId = orshinSuugchiinId;
              sonorduulga.baiguullagiinId = req.body.baiguullagiinId;
              sonorduulga.barilgiinId = req.body.barilgiinId;
              sonorduulga.zurgiinId = req.body.zurgiinId;
              if (orshinSuugchiinId)
                sonorduulga.khuleenAvagchiinId = orshinSuugchiinId;
              if (!req.body.turul) sonorduulga.turul = "medegdel";
              sonorduulga.title = medeelel.title;
              sonorduulga.message = medeelel.body;
              sonorduulga.kharsanEsekh = false;
              sonorduulga.save();
              var io = req.app.get("socketio");
              if (io) io.emit("orshinSuugch" + orshinSuugchiinId, sonorduulga);
            },
            next,
          );
        }
      }
    };
    const uneguiMashinOldson = await uneguiMashin(db.erunkhiiKholbolt).findOne({
      mashiniiDugaar: req.body.mashiniiDugaar,
      "zogsool.baiguullagiinId": req.body.baiguullagiinId,
    });

    if (uneguiMashinOldson) {
      const randomMinutes = Math.floor(Math.random() * 15) + 1;
      const orsonTsag = new Date(Date.now() - randomMinutes * 60000);
      const uilchluulegchModel = Uilchluulegch(req.body.tukhainBaaziinKholbolt);
      const oldsonUilchluulegch = await uilchluulegchModel
        .findOne({
          mashiniiDugaar: req.body.mashiniiDugaar,
          "tuukh.0.tuluv": 0,
          "tuukh.0.garsanKhaalga": { $exists: false },
        })
        .sort({ createdAt: -1 });

      if (oldsonUilchluulegch && oldsonUilchluulegch._id) {
        await uilchluulegchModel.findOneAndUpdate(
          { _id: oldsonUilchluulegch._id },
          {
            $set: {
              "tuukh.0.tsagiinTuukh.0.orsonTsag": orsonTsag,
            },
          },
        );
      }
    }

    if (req.body.mashiniiDugaar && req.body.CAMERA_IP) {
      const hasOpenSession = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
      ).findOne({
        mashiniiDugaar: req.body.mashiniiDugaar,
        "tuukh.0.tsagiinTuukh.0.garsanTsag": { $exists: false },
        "tuukh.0.tuluv": { $ne: -2 },
      }).lean();
      if (!hasOpenSession) {
        const recentlyExited = await Uilchluulegch(
          req.body.tukhainBaaziinKholbolt,
        ).findOne({
          mashiniiDugaar: req.body.mashiniiDugaar,
          "tuukh.0.garsanKhaalga": req.body.CAMERA_IP,
          "tuukh.0.tsagiinTuukh.0.garsanTsag": {
            $gt: new Date(Date.now() - 3 * 60000),
          },
        });
        if (recentlyExited) {
          return res.send({
            aldaa: false,
            message: "Машин аль хэдийн гарсан байна",
            alreadyExited: true,
          });
        }
        try {
          const KhaalgaModel = KhaalgaNeeyeTuukh(db.erunkhiiKholbolt);
          const recentlyOpened = await KhaalgaModel.findOne({
            ip: req.body.CAMERA_IP,
            mashiniiDugaar: req.body.mashiniiDugaar,
            createdAt: { $gt: new Date(Date.now() - 30 * 1000) },
          }).lean();
          if (recentlyOpened) {
            return res.send({
              aldaa: false,
              message: "Хаалт аль хэдийн нээгдсэн байна",
              alreadyExited: true,
            });
          }
        } catch (_) { }
      }
    }

    // Pre-sdkData: fix orsonTsag on existing record so sdkData sees correct entry time
    if (req.body.burtgelOgnoo && req.body.mashiniiDugaar) {
      try {
        const uilchluulegchModel = Uilchluulegch(
          req.body.tukhainBaaziinKholbolt,
        );
        const manualDate = moment(req.body.burtgelOgnoo).toDate();
        const existing = await uilchluulegchModel
          .findOne({
            mashiniiDugaar: req.body.mashiniiDugaar,
            "tuukh.0.garsanKhaalga": { $exists: false },
          })
          .sort({ createdAt: -1 });
        if (existing) {
          await uilchluulegchModel.updateOne(
            { _id: existing._id },
            {
              $set: {
                "tuukh.0.tsagiinTuukh.0.orsonTsag": manualDate,
                createdAt: manualDate,
                updatedAt: manualDate,
                checkInTime: manualDate,
              },
            },
          );
        }
      } catch (e) {
        console.error("Pre-sdkData date fix error:", e);
      }
    }

    // Pre-sdkData: detect if there's a pending Зочин invitation for this car.
    // tuluv=0 means not yet active. sdkData will flip it to 1 (идэвхтэй) on entry.
    // We check BEFORE sdkData because sdkData's internal saves are not awaited,
    // so querying after sdkData gives stale/missing data.
    let pendingZochin = null;
    if (req.body.mashiniiDugaar && req.body.CAMERA_IP) {
      try {
        pendingZochin = await EzenUrisanMashin(req.body.tukhainBaaziinKholbolt)
          .findOne({
            baiguullagiinId: req.body.baiguullagiinId,
            urisanMashiniiDugaar: req.body.mashiniiDugaar,
            tuluv: 0, // pending — not yet active
          })
          .lean();
      } catch (e) {
        console.error("[Gate] Зочин pre-check error:", e.message);
      }
    }

    // ── ANPR plate reconciliation ─────────────────────────────────────────
    // sdkData looks the session up with an EXACT string match on
    // mashiniiDugaar. A manual exit from the web always succeeds because it
    // sends the plate read back out of the database — it is matching a value
    // against itself. An automatic exit sends a fresh OCR read, from a
    // different camera than the one that opened the session, so any trailing
    // whitespace or Cyrillic/Latin homoglyph (У U+0423 vs Y U+0059, Е vs E,
    // О vs O …) produces a string that looks identical on screen but does not
    // match, and the car is refused with "Машин бүртгэгдээгүй байна".
    //
    // Here we look for an OPEN session whose plate is equivalent once
    // normalised, and if the raw strings differ, rewrite the request to carry
    // the stored spelling. sdkData then matches exactly, exactly as it does
    // for a manual exit.
    //
    // This is a no-op whenever the strings already agree, which is the normal
    // case — nothing is rewritten and no query result changes.
    try {
      const irsenDugaar = req.body.mashiniiDugaar;
      if (irsenDugaar && req.body.tukhainBaaziinKholbolt) {
        const ongorkhoiJagsaalt = await Uilchluulegch(req.body.tukhainBaaziinKholbolt)
          .find({
            baiguullagiinId: req.body.baiguullagiinId,
            "tuukh.0.tsagiinTuukh.0.garsanTsag": { $exists: false },
            "tuukh.0.tuluv": { $ne: -2 },
          })
          .select({ mashiniiDugaar: 1 })
          .lean();

        const tokhirokh = ongorkhoiJagsaalt.find(
          (a) =>
            a.mashiniiDugaar &&
            a.mashiniiDugaar !== irsenDugaar &&
            dugaarJishikh(a.mashiniiDugaar) === dugaarJishikh(irsenDugaar),
        );

        if (tokhirokh) {
          console.log(
            `🔤 [Gate] Улсын дугаар тохируулав: уншсан "${irsenDugaar}" ` +
            `[${kodJagsaalt(irsenDugaar)}] → хадгалсан "${tokhirokh.mashiniiDugaar}" ` +
            `[${kodJagsaalt(tokhirokh.mashiniiDugaar)}]`,
          );
          req.body.mashiniiDugaar = tokhirokh.mashiniiDugaar;
        }
      }
    } catch (e) {
      // Reconciliation is best-effort — never block a gate on it.
      console.error("[Gate] Дугаар тохируулахад алдаа:", e.message);
    }

    // `let` — доор (1238-р мөр) хариу нь объект биш бол орлуулдаг.
    let khariu = await sdkData(req, medegdel);

    // Log Зочин entry now that sdkData has activated it
    if (pendingZochin && req.body.CAMERA_IP) {
      try {
        const KhaalgaModel = KhaalgaNeeyeTuukh(db.erunkhiiKholbolt);
        // Dedup: skip if already logged for this plate within 10 min
        const recentLog = await KhaalgaModel.findOne({
          mashiniiDugaar: req.body.mashiniiDugaar,
          turul: "урьсан",
          createdAt: { $gt: new Date(Date.now() - 10 * 60000) },
        }).lean();
        if (!recentLog) {
          const residentId = pendingZochin.ezemshigchiinId || "";
          let residentNer = pendingZochin.ezemshigchiinNer || "";
          let residentToot = "";
          let residentUtas = pendingZochin.ezemshigchiinUtas || "";
          if (residentId) {
            const resDoc = await OrshinSuugch(db.erunkhiiKholbolt)
              .findById(residentId)
              .select("ner toot utas toots")
              .lean();
            if (resDoc) {
              if (resDoc.ner) residentNer = resDoc.ner;
              if (Array.isArray(resDoc.toots) && resDoc.toots.length) {
                const matched = resDoc.toots.find((t) => t?.barilgiinId === req.body.barilgiinId) || resDoc.toots[0];
                residentToot = matched?.toot || resDoc.toot || "";
              } else if (resDoc.toot) {
                residentToot = resDoc.toot;
              }
              if (resDoc.utas) residentUtas = resDoc.utas;
            }
          }
          await new KhaalgaModel({
            ip: req.body.CAMERA_IP,
            barilgiinId: req.body.barilgiinId,
            baiguullagiinId: req.body.baiguullagiinId,
            mashiniiDugaar: req.body.mashiniiDugaar,
            turul: "урьсан",
            orshinSuugchiinId: residentId,
            orshinSuugchiinNer: residentNer,
            toot: residentToot,
            utas: residentUtas,
            ezenNer: residentNer,
            ezenToot: residentToot,
          }).save();

          // Emit real-time notification to resident socket
          const io = req.app.get("socketio");
          if (io && residentId) {
            io.emit("orshinSuugch" + residentId, {
              type: "zochinUrikh.updated",
              title: "Зочин ирлээ",
              message: `${req.body.mashiniiDugaar} дугаартай машин зогсоолд нэвтэрлээ.`,
              mashiniiDugaar: req.body.mashiniiDugaar,
              tuluv: 1,
            });
          }
        }
      } catch (e) {
        console.error("[Gate] Зочин log error:", e.message);
      }
    }

    // Post-sdkData: recalculate niitKhugatsaa to correct 0-min duration
    if (req.body.mashiniiDugaar && req.body.CAMERA_IP) {
      try {
        const uilchluulegchModel = Uilchluulegch(
          req.body.tukhainBaaziinKholbolt,
        );
        const latest = await uilchluulegchModel
          .findOne({
            mashiniiDugaar: req.body.mashiniiDugaar,
          })
          .sort({ createdAt: -1 });
        if (
          latest &&
          latest.tuukh &&
          latest.tuukh[0] &&
          latest.tuukh[0].tsagiinTuukh &&
          latest.tuukh[0].tsagiinTuukh[0]
        ) {
          const orson = latest.tuukh[0].tsagiinTuukh[0].orsonTsag;
          const garsan = latest.tuukh[0].tsagiinTuukh[0].garsanTsag;
          if (orson && garsan) {
            const diffMs =
              new Date(garsan).getTime() - new Date(orson).getTime();
            const khugatsaaMin = Math.max(0, Math.ceil(diffMs / 60000));

            const niitDun = latest.niitDun || 0;
            const tulbur = latest.tuukh[0].tulbur || [];
            let hasDiscount = false;
            const updatedTulbur = tulbur.map(p => {
              if (p.turul === "khungulult" || p.turul === "discount" || p.turul === "Хөнгөлөлт" || p.turul?.includes("Хөнгөлөлт")) {
                hasDiscount = true;
                const absDun = Math.abs(p.dun || 0);
                if (absDun > niitDun) {
                  const plainP = p.toObject ? p.toObject() : p;
                  return { ...plainP, dun: -niitDun };
                }
              }
              return p;
            });

            const updateSetObj = {
              "tuukh.0.niitKhugatsaa": khugatsaaMin,
              "tuukh.0.tsagiinTuukh.0.khugatsaa": khugatsaaMin,
            };
            if (hasDiscount) {
              updateSetObj["tuukh.0.tulbur"] = updatedTulbur;
            }

            await uilchluulegchModel.updateOne(
              { _id: latest._id },
              {
                $set: updateSetObj,
              },
            );
          }
        }
      } catch (e) {
        console.error("Post-sdkData duration and discount fix error:", e);
      }
    }

    // ГАРЦЫН САМБАР — БҮХ машинд.
    //
    // `sdkData` нь callback-ээ ЗӨВХӨН `Mashin` дээр бүртгэлтэй машинд
    // дууддаг (sukhParking-v1/lib/serivice/sdkService.js:919). Зочин,
    // үйлчлүүлэгч нь тэнд байдаггүй тул самбар руу юу ч очдоггүй байв —
    // яг ТӨЛБӨРТЭЙ машинууд нь. Иймд callback-аас ҮЛ ХАМААРАН энд илгээнэ.
    //
    // ЗӨВХӨН ГАРАХ үед: сүүлийн зогсолт нь `garsanTsag`-тай бол машин
    // гарсан гэсэн үг. Орох үед орцын самбарыг `execute-open` бичдэг тул
    // энд бичвэл хоёр бичигч уралдана.
    if (req.body.mashiniiDugaar) {
      try {
        const io = req.app.get("socketio");
        const ip = req.body.CAMERA_IP || req.body.camerA_IP;
        if (io && ip) {
          const sambariinMur = await Uilchluulegch(
            req.body.tukhainBaaziinKholbolt,
          )
            .findOne({ mashiniiDugaar: req.body.mashiniiDugaar })
            .sort({ createdAt: -1 })
            .lean();
          const tuukh0 = sambariinMur?.tuukh?.[0];
          const garsan = tuukh0?.tsagiinTuukh?.[0]?.garsanTsag;

          if (garsan) {
            // `tulukhDun` нь төлбөр хийгдмэгц 0 болдог тул үлдэгдэл
            // байхгүй бол ТӨЛСӨН дүнг харуулна.
            //
            // `tuukh[].tulbur` нь ТӨЛБӨРИЙН МАССИВ — `{ ognoo, turul, dun }`
            // гэсэн бичлэгүүд (uilchluulegch загвар). Үүнийг шууд `Number()`
            // болговол NaN болох тул бичлэг бүрийн `dun`-г НИЙЛБЭРЛЭНЭ.
            const uldegdel = Number(tuukh0?.tulukhDun) || 0;
            const tulsun = Array.isArray(tuukh0?.tulbur)
              ? tuukh0.tulbur.reduce((niit, mur) => niit + (Number(mur?.dun) || 0), 0)
              : Number(tuukh0?.tulbur) || 0;
            const dun = uldegdel > 0 ? uldegdel : tulsun;

            // Төрөл: бүртгэлтэй машинд л `turul` бичигддэг. Хоосон бол
            // `urisanMashin` талбараас зочин эсэхийг нь мэдэж болно, эс
            // бөгөөс гаднаас орж ирсэн ҮЙЛЧЛҮҮЛЭГЧ. Хоосон орхивол самбар
            // төрлийн мөрөнд СӨХ-ийн нэрийг тавьдаг.
            let turul = sambariinMur?.turul || khariu?.turul || "";
            if (!turul) {
              const dugaarClean = String(req.body.mashiniiDugaar || "").replace(/^(blocked|блок)\s*/i, "").replace(/[\s\-_]/g, "").trim();
              if (/^[0-9]{4}[ДдDd][КкKk]$/i.test(dugaarClean)) {
                turul = "ДК";
              } else {
                turul = sambariinMur?.urisanMashin ? "Зочин" : "Үйлчлүүлэгч";
              }
            }
            if (uldegdel === 0 && tulsun > 0 && (!turul || turul === "Үйлчлүүлэгч")) {
              turul = "Төлсөн";
            }
            io.to(`gate-room-${req.body.barilgiinId}`).emit("sambar-show", {
              ip,
              plate: sambariinMur?.mashiniiDugaar || req.body.mashiniiDugaar,
              turul,
              dun: String(dun),
            });
            console.log(
              `[Sambar] гарцын дүн илгээв ip=${ip} turul=${turul || "-"} dun=${dun} barilga=${req.body.barilgiinId}`,
            );
          }
        }
      } catch (e) {
        console.error("[Sambar] дүн илгээхэд алдаа:", e.message);
      }
    }

    if (khariu && khariu.burtgelguiMashin && req.body.CAMERA_IP) {
      try {
        const KhaalgaModel = KhaalgaNeeyeTuukh(db.erunkhiiKholbolt);
        const recentLog = await KhaalgaModel.findOne({
          ip: req.body.CAMERA_IP,
          mashiniiDugaar: req.body.mashiniiDugaar,
          createdAt: { $gt: new Date(Date.now() - 30 * 1000) },
        }).lean();
        if (!recentLog) {
          await new KhaalgaModel({
            ip: req.body.CAMERA_IP,
            barilgiinId: req.body.barilgiinId,
            baiguullagiinId: req.body.baiguullagiinId,
            mashiniiDugaar: req.body.mashiniiDugaar,
            turul: khariu.turul === "ДК" ? "ДК" : "бүртгэлгүй",
          }).save();
          console.log(`🚪 [Burtgelgui Exit] Бүртгэлгүй машины гарц бүртгэгдэв: dugaar=${req.body.mashiniiDugaar} ip=${req.body.CAMERA_IP} barilga=${req.body.barilgiinId}`);
        }
      } catch (logErr) {
        console.error("[Gate] Error logging burtgelgui khaalga neesen:", logErr.message);
      }
    }

    if (khariu && khariu.aldaa) {
      console.warn(`⚠️ [sdkData] Request blocked or errored: ${khariu.aldaa}`);
    }
    if (!khariu || typeof khariu !== "object") {
      khariu = { success: true };
    }
    if (!khariu.aldaa && !khariu.turul && req.body.mashiniiDugaar) {
      try {
        const dugaarClean = String(req.body.mashiniiDugaar || "").replace(/^(blocked|блок)\s*/i, "").replace(/[\s\-_]/g, "").trim();
        if (/^[0-9]{4}[ДдDd][КкKk]$/i.test(dugaarClean)) {
          khariu.turul = "ДК";
        } else {
          const MashinModel = Mashin(req.body.tukhainBaaziinKholbolt);
          const m = await MashinModel.findOne({ dugaar: req.body.mashiniiDugaar }).lean();
          if (m && m.turul) {
            khariu.turul = m.turul;
          } else {
            const z = await EzenUrisanMashin(req.body.tukhainBaaziinKholbolt).findOne({
              urisanMashiniiDugaar: req.body.mashiniiDugaar,
              tuluv: { $in: [0, 1] },
            }).lean();
            if (z) {
              khariu.turul = "Зочин";
            } else {
              khariu.turul = "Үйлчлүүлэгч";
            }
          }
        }
      } catch (_) { }
    }
    res.send(khariu);
  } catch (err) {
    next(err);
  }
});

router
  .route("/zogsoolOrlogoGaraas")
  .post(tokenShalgakh, async (req, res, next) => {
    try {
      const utguud = req.body;
      if (!utguud.mashiniiDugaar) {
        throw new Error("Машиний дугаар оруулна уу");
      }
      if (!utguud.tulukhDun) {
        throw new Error("Төлөх дүн оруулна уу");
      }
      if (!utguud.orsonCamera) {
        throw new Error("Орох камер бүртгэгдээгүй байна");
      }
      if (!utguud.garsanCamera) {
        throw new Error("Гарах камер бүртгэгдээгүй байна");
      }
      const response = await uilchluulegchGaraasBurtgey({ body: utguud });
      if (response) {
        res.status(200).send(response);
      }
    } catch (error) {
      next(error);
    }
  });

router
  .route("/zogsooliinTulburTulye")
  .post(tokenShalgakh, async (req, res, next) => {
    try {
      var uurchlukhTuluv = 1;
      var guilgeenuud = req.body.tulbur;
      if (Array.isArray(guilgeenuud)) {
        let tulbur = [];
        var ebarimtAvakhDun = 0;
        guilgeenuud.map((guilgee) => {
          // Хөнгөлөлтийн бүх төрөл («discount», «Хөнгөлөлт» г.м.) и-баримтын
          // дүнд орохгүй — бүрэн хөнгөлсөн машинд и-баримт гарахгүй.
          ebarimtAvakhDun += zogsooliinKhungulultEsekh(guilgee.turul)
            ? 0
            : Number(guilgee.dun) > 0
              ? Number(guilgee.dun)
              : 0;
          tulbur.push({
            ognoo: guilgee.ognoo,
            turul: guilgee.turul,
            dun: guilgee.dun,
          });
        });
        if (!!req.body.urdchilsan) {
          uurchlukhTuluv = 0;
        } else {
          try {
            const uilchluulegch = await Uilchluulegch(req.body.tukhainBaaziinKholbolt).findById(req.body.id);
            const niitDun = uilchluulegch?.niitDun || 0;
            tulbur = tulbur.map(p => {
              if (p.turul === "khungulult" || p.turul === "discount" || p.turul === "Хөнгөлөлт" || p.turul?.includes("Хөнгөлөлт")) {
                const absDun = Math.abs(p.dun || 0);
                if (absDun > niitDun) {
                  return { ...p, dun: -niitDun };
                }
              }
              return p;
            });
          } catch (err) {
            console.error("Discount capping error in /zogsooliinTulburTulye:", err);
          }
        }
        var setObj = {
          ebarimtAvakhDun: ebarimtAvakhDun,
          "tuukh.$.burtgesenAjiltaniiId": guilgeenuud[0].burtgesenAjiltaniiId,
          "tuukh.$.burtgesenAjiltaniiNer": guilgeenuud[0].burtgesenAjiltaniiNer,
          "tuukh.$.tulbur": tulbur,
          "tuukh.$.tuluv": uurchlukhTuluv,
          "tuukh.$.tulukhDun": 0,
        };
        if (uurchlukhTuluv === 1) {
          const zogsoolConfig = await Parking(
            req.body.tukhainBaaziinKholbolt,
          ).findOne({
            _id: guilgeenuud[0].zogsooliinId,
          });
          const garakhKhugatsaa = zogsoolConfig?.garakhTsag || 30;
          setObj.garakhTsag = new Date(Date.now() + garakhKhugatsaa * 60000);
          setObj.freezeOgnoo = new Date();
        }
        await Uilchluulegch(req.body.tukhainBaaziinKholbolt).updateOne(
          {
            _id: req.body.id,
            tuukh: {
              $elemMatch: { zogsooliinId: guilgeenuud[0].zogsooliinId },
            },
          },
          { $set: setObj },
        );
      }
      /*var niitDun = lodash.sumBy(guilgeeniiTuukh, function (object) {
        return object.dun;
      });
      var update = {
        tulburTulsunEsekh: true,
        tuluv: 1,
        tulbur: guilgeeniiTuukh,
        dutuuDun: 0,
        ebarimtAvakhDun: 0,
      };
      guilgeeniiTuukh.forEach((mur) => {
        mur.ognoo = new Date();
        if (mur.turul === "khunglukh") {
          update.khungulsunEsekh = true;
          update.khungulsunDun = mur.dun;
          update.niitDun = niitDun - mur.dun;
        } else if (mur.turul !== "khariult") {
          update.ebarimtAvakhDun = update.ebarimtAvakhDun + mur.dun;
        } else if (mur.turul === "khariult") {
          update.ebarimtAvakhDun = update.ebarimtAvakhDun - mur.dun;
        }
      });
      await Uilchluulegch(req.body.tukhainBaaziinKholbolt).findByIdAndUpdate(
        req.body.id,
        update
      );
      await ZogsooliinTulbur(req.body.tukhainBaaziinKholbolt).insertMany(
        guilgeeniiTuukh
      );*/
      res.send("Amjilttai");
    } catch (err) {
      next(err);
    }
  });

function isNumeric(n) {
  return !isNaN(parseFloat(n)) && isFinite(n);
}

router.route("/zogsooliinTulburOrjIrlee").post(async (req, res, next) => {
  try {
    var baiguullagiinId = req.body.baiguullagiinId;
    var barilgiinId = req.body.barilgiinId;
    var zogsooliinId = req.body.zogsooliinId;
    var nemeltUtga = req.body.nemeltUtga;
    var tulsunDun = Number(req.body.tulsunDun);
    var shineDun = 0;
    const { db } = require("zevbackv2");
    var kholbolt = db.kholboltuud.find(
      (a) => a.baiguullagiinId == baiguullagiinId,
    );
    if (nemeltUtga?.includes("QRGadaa") || nemeltUtga?.includes("QRGADAA")) {
      var guilgeenuud = await QuickQpayObject(kholbolt).find({
        tulsunEsekh: false,
        zogsooliinId: zogsooliinId,
        "qpay.description": { $regex: "QRGadaa", $options: "i" },
        ognoo: { $gte: new Date(new Date().getTime() - 29 * 60000) },
      });
      for (const guilgee of guilgeenuud) {
        if (!guilgee.zogsoolUilchluulegch?.uId) continue;
        var oldsonMashin = await Uilchluulegch(kholbolt, true).findOne({
          _id: guilgee.zogsoolUilchluulegch?.uId,
          "tuukh.0.tulbur": { $size: 0 },
        });
        if (!oldsonMashin) continue;
        if (
          nemeltUtga?.includes(oldsonMashin.mashiniiDugaar) &&
          guilgee.qpay?.description?.includes(oldsonMashin.mashiniiDugaar)
        ) {
          try {
            const resCallBack = await axios.get(
              encodeURI(guilgee.qpay?.callback_url),
            );
          } catch (err) { }
        }
      }
    } else if (nemeltUtga?.includes("kiosk") || nemeltUtga?.includes("KIOSK")) {
    } else {
      if (baiguullagiinId == "663da696aa6bedd9ae0567f0") {
        tulsunDun = tulsunDun + 50; //sms 50tug
      }
      shineDun =
        (await Math.round(
          (tulsunDun + tulsunDun / 99 + Number.EPSILON) * 100,
        )) / 100;

      var shuukhKhugatsaa = new Date(
        Date.now() - 300000, //5 * 60 * 1000
      );
      var query = {
        $or: [
          {
            niitDun: tulsunDun,
          },
          {
            niitDun: shineDun > 0 ? shineDun : tulsunDun,
          },
        ],
        tokiId: { $exists: false },
        "tuukh.0.tsagiinTuukh.0.garsanTsag": {
          $gt: shuukhKhugatsaa,
        },
        "tuukh.0.tuluv": 0,
      };
      if (baiguullagiinId == "6115f350b35689cdbf1b9da3") {
        if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 1") || nemeltUtga.includes("ХААЛТ 1"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.202";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 2") || nemeltUtga.includes("ХААЛТ 2"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.204";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 3") || nemeltUtga.includes("ХААЛТ 3"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.231";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 4") || nemeltUtga.includes("ХААЛТ 4"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.229";
        }
      }
      if (baiguullagiinId === "674042c8640d59bcf2e95a9a") {
        // NaranTuul Office
        if (
          !!nemeltUtga &&
          (nemeltUtga.includes("office2") || nemeltUtga.includes("OFFICE2"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.102";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("office1") || nemeltUtga.includes("OFFICE1"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.102";
        }
      }
      if (baiguullagiinId == "6731b43bc23730ac1908da2d") {
        // soyolj
        if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 1") || nemeltUtga.includes("ХААЛТ 1"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.2.21";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 2") || nemeltUtga.includes("ХААЛТ 2"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.2.24";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 3") || nemeltUtga.includes("ХААЛТ 3"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.2.25";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 4") || nemeltUtga.includes("ХААЛТ 4"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.2.26";
        }
      }
      if (baiguullagiinId == "67dfebe55b92ee004ba43ad2") {
        // chingeltei
        if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 1") || nemeltUtga.includes("ХААЛТ 1"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.122";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 2") || nemeltUtga.includes("ХААЛТ 2"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.121";
        }
      }
      if (baiguullagiinId == "6800b91480a007fe5ab34436") {
        // khavdar
        if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 1") || nemeltUtga.includes("ХААЛТ 1"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.103";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Хаалт 2") || nemeltUtga.includes("ХААЛТ 2"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.1.104";
        }
      }
      if (baiguullagiinId == "63c0f31efe522048bf02086d") {
        // foodcity
        if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Гарах-1") || nemeltUtga.includes("ГАРАХ-1"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.2.236";
        } else if (
          !!nemeltUtga &&
          (nemeltUtga.includes("Гарах-2") || nemeltUtga.includes("ГАРАХ-2"))
        ) {
          query["tuukh.0.garsanKhaalga"] = "192.168.2.237";
        }
      }
      let regex = /\b\d{4}[А-ЯӨҮ]{2,3}\b/gu;
      let result = nemeltUtga?.match(regex);
      if (result) query["mashiniiDugaar"] = result[0];
      var oldsonData = await Uilchluulegch(kholbolt, true).findOne(query);
      if (oldsonData) {
        await Uilchluulegch(kholbolt).findByIdAndUpdate(
          oldsonData._id,
          {
            $set: {
              "tuukh.$[t].burtgesenAjiltaniiNer": "system",
              "tuukh.$[t].tulbur": [
                {
                  ognoo: new Date(),
                  turul:
                    nemeltUtga?.includes("qpay") || nemeltUtga?.includes("QPAY")
                      ? "bankQR"
                      : "khariltsakh",
                  dun: tulsunDun,
                },
              ],
              "tuukh.$[t].tuluv": 1,
            },
          },
          {
            arrayFilters: [
              {
                "t.zogsooliinId": zogsooliinId,
              },
            ],
          },
        );
        // Uilchluulegch(kholbolt).deleteOne({
        //   mashiniiDugaar: oldsonData.mashiniiDugaar,
        //   "tuukh.0.tsagiinTuukh.0.garsanTsag": {
        //     $exists: false,
        //   },
        //   "tuukh.0.tuluv": {
        //     $ne: -2,
        //   },
        //   "tuukh.zogsooliinId": { $ne: zogsooliinId },
        // });
        const io = req.app.get("socketio");
        if (io) {
          io.emit(
            `zogsoolGarahTulsun${baiguullagiinId}${oldsonData.tuukh[0].garsanKhaalga}`,
            {
              baiguullagiinId: baiguullagiinId,
              khaalgaTurul: "garsan",
              cameraIP: oldsonData.tuukh[0].garsanKhaalga,
              mashiniiDugaar: oldsonData.mashiniiDugaar,
            },
          );
        }
        var baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findById(
          kholbolt.baiguullagiinId,
        );
        var tuxainSalbar = baiguullaga?.barilguud?.find(
          (e) => e._id.toString() === barilgiinId,
        )?.tokhirgoo;
        if (tuxainSalbar?.eBarimtMessageIlgeekhEsekh && nemeltUtga) {
          var filterDugaar = nemeltUtga
            ?.split(/,| /)
            ?.filter((a) => isNumeric(a) && a.length === 8);
          if (filterDugaar?.length > 0) {
            var shiveeguiTuukhuud = [];
            shiveeguiTuukhuud.push(oldsonData);
            await zogsoolNiitDungeerEbarimtShivye(
              kholbolt,
              tulsunDun,
              barilgiinId,
              next,
              shiveeguiTuukhuud,
              filterDugaar[0],
            );
          }
        }
      }
    }
    res.sendStatus(200);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/uilchluulegchTseverliy",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const result = await uilchluulegchTseverliy(req.body);
      res.send(result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/zogsooliinAjiltniiUdriinTailanAvya",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const ekhlekhOgnoo = new Date(req.body.ekhlekhOgnoo);
      const duusakhOgnoo = new Date(req.body.duusakhOgnoo);

      const baseMatch = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId
          ? req.body.barilgiinId
          : { $exists: true },
      };

      const ajiltanDateMatch = req.body.garsanKhaalga
        ? {
          "tuukh.garsanKhaalga": req.body.garsanKhaalga,
          "tuukh.tsagiinTuukh.garsanTsag": {
            $gte: ekhlekhOgnoo,
            $lte: duusakhOgnoo,
          },
        }
        : {
          "tuukh.tulbur.ognoo": { $gte: ekhlekhOgnoo, $lte: duusakhOgnoo },
        };

      const ajiltniiNukhutsul = {};
      if (req.body.burtgesenAjiltaniiId) {
        ajiltniiNukhutsul["tuukh.burtgesenAjiltaniiId"] =
          req.body.burtgesenAjiltaniiId;
      }

      const ajiltniiPipeline = [
        { $match: baseMatch },
        { $unwind: "$tuukh" },
        { $unwind: "$tuukh.tulbur" },
        { $match: { ...ajiltanDateMatch, ...ajiltniiNukhutsul } },
        {
          $group: {
            _id: "$tuukh.tulbur.turul",
            niitDun: { $sum: "$tuukh.tulbur.dun" },
            niitToo: { $sum: 1 },
          },
        },
      ];

      // Self-service/payment types that are not tied to a specific employee
      const qrTypes = [
        "GadaaQR",
        "DotorQR",
        "bankQR",
        "toki",
        "киоск",
        "tseneglelt",
      ];

      const qrDateMatch = {
        "tuukh.tulbur.ognoo": { $gte: ekhlekhOgnoo, $lte: duusakhOgnoo },
      };

      const qrMatch = {
        ...qrDateMatch,
        "tuukh.tulbur.turul": { $in: qrTypes },
      };
      if (req.body.garsanKhaalga) {
        qrMatch["tuukh.garsanKhaalga"] = req.body.garsanKhaalga;
      }

      const qrPipeline = [
        { $match: baseMatch },
        { $unwind: "$tuukh" },
        { $unwind: "$tuukh.tulbur" },
        {
          $match: qrMatch,
        },
        {
          $group: {
            _id: "$tuukh.tulbur.turul",
            niitDun: { $sum: "$tuukh.tulbur.dun" },
            niitToo: { $sum: 1 },
          },
        },
      ];

      const ajiltniiTailan = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
        true,
      ).aggregate(ajiltniiPipeline);

      let qrTailan = [];
      if (req.body.burtgesenAjiltaniiId) {
        qrTailan = await Uilchluulegch(
          req.body.tukhainBaaziinKholbolt,
          true,
        ).aggregate(qrPipeline);
      }

      let niilberTailan = Array.isArray(ajiltniiTailan)
        ? [...ajiltniiTailan]
        : [];
      if (Array.isArray(qrTailan) && qrTailan.length > 0) {
        const qrTypeSet = new Set(qrTypes);
        niilberTailan = niilberTailan.filter((row) => !qrTypeSet.has(row._id));
        niilberTailan.push(...qrTailan);
      }

      const garaltMatch = {
        "tuukh.tsagiinTuukh.garsanTsag": {
          $gte: ekhlekhOgnoo,
          $lte: duusakhOgnoo,
        },
      };

      if (req.body.garsanKhaalga) {
        garaltMatch["tuukh.garsanKhaalga"] = req.body.garsanKhaalga;
      }
      if (req.body.burtgesenAjiltaniiId) {
        garaltMatch["tuukh.burtgesenAjiltaniiId"] =
          req.body.burtgesenAjiltaniiId;
      }

      const [zurchiltei, unegui] = await Promise.all([
        Uilchluulegch(req.body.tukhainBaaziinKholbolt, true).aggregate([
          { $match: baseMatch },
          { $unwind: "$tuukh" },
          {
            $match: {
              ...garaltMatch,
              "tuukh.tuluv": -2,
            },
          },
          {
            $group: {
              _id: "Зөрчилтэй",
              niitDun: { $sum: "$niitDun" },
              ids: { $addToSet: "$_id" },
            },
          },
          {
            $project: {
              _id: 1,
              niitDun: 1,
              niitToo: { $size: "$ids" },
            },
          },
        ]),
        Uilchluulegch(req.body.tukhainBaaziinKholbolt, true).aggregate([
          { $match: baseMatch },
          { $unwind: "$tuukh" },
          {
            $match: {
              ...garaltMatch,
              "tuukh.uneguiGarsan": { $exists: true },
            },
          },
          {
            $group: {
              _id: "Үнэгүй",
              niitDun: { $sum: "$niitDun" },
              niitToo: { $sum: 1 },
            },
          },
        ]),
      ]);

      if (Array.isArray(zurchiltei) && zurchiltei.length > 0) {
        niilberTailan.push(zurchiltei[0]);
      }
      if (Array.isArray(unegui) && unegui.length > 0) {
        niilberTailan.push(unegui[0]);
      }

      res.status(200).send(niilberTailan);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/zogsooliinUdriinTailanAvya",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      // Parse dates correctly - treat input as local time and convert to UTC for MongoDB
      const ekhlekhOgnoo = moment(
        req.body.ekhlekhOgnoo,
        "YYYY-MM-DD HH:mm:ss",
      ).toDate();
      const duusakhOgnoo = moment(
        req.body.duusakhOgnoo,
        "YYYY-MM-DD HH:mm:ss",
      ).toDate();
      const start = moment(ekhlekhOgnoo);
      const end = moment(duusakhOgnoo);
      const now = moment();

      const isMultiMonth =
        start.year() !== end.year() || start.month() !== end.month();

      const aggregateFromCollection = async (
        collectionName = null,
        dateStart = null,
        dateEnd = null,
      ) => {
        const model = collectionName
          ? Uilchluulegch(
            req.body.tukhainBaaziinKholbolt,
            false,
            collectionName,
          )
          : Uilchluulegch(req.body.tukhainBaaziinKholbolt, true);

        const actualStartDate = dateStart || ekhlekhOgnoo;
        const actualEndDate = dateEnd || duusakhOgnoo;

        const match = !!req.body.garsanKhaalga
          ? {
            "tuukh.garsanKhaalga": req.body.garsanKhaalga,
            "tuukh.tsagiinTuukh.garsanTsag": {
              $gte: actualStartDate,
              $lte: actualEndDate,
            },
          }
          : {
            "tuukh.tulbur.ognoo": {
              $gte: actualStartDate,
              $lte: actualEndDate,
            },
          };

        if (!!req.body.burtgesenAjiltaniiId)
          match["tuukh.burtgesenAjiltaniiId"] = req.body.burtgesenAjiltaniiId;

        const udriinTailan = await model.aggregate([
          {
            $match: {
              baiguullagiinId: req.body.baiguullagiinId,
              barilgiinId: !!req.body.barilgiinId
                ? req.body.barilgiinId
                : { $exists: true },
            },
          },
          { $unwind: "$tuukh" },
          { $unwind: "$tuukh.tulbur" },
          { $match: match },
          {
            $group: {
              _id: "$tuukh.tulbur.turul",
              niitDun: { $sum: "$tuukh.tulbur.dun" },
              niitToo: { $sum: 1 },
            },
          },
        ]);

        const zurchiltei = await model.aggregate([
          {
            $match: {
              baiguullagiinId: req.body.baiguullagiinId,
              barilgiinId: !!req.body.barilgiinId
                ? req.body.barilgiinId
                : { $exists: true },
            },
          },
          { $unwind: "$tuukh" },
          {
            $match: {
              "tuukh.tsagiinTuukh.garsanTsag": {
                $gte: actualStartDate,
                $lte: actualEndDate,
              },
              "tuukh.tuluv": -2,
            },
          },
          {
            $group: {
              _id: "Зөрчилтэй",
              niitDun: { $sum: "$niitDun" },
              ids: { $addToSet: "$_id" },
            },
          },
          {
            $project: {
              _id: 1,
              niitDun: 1,
              niitToo: { $size: "$ids" },
            },
          },
        ]);

        const tulburiinZurchiltei = await model.aggregate([
          {
            $match: {
              baiguullagiinId: req.body.baiguullagiinId,
              barilgiinId: !!req.body.barilgiinId
                ? req.body.barilgiinId
                : { $exists: true },
            },
          },
          { $unwind: "$tuukh" },
          { $unwind: "$tuukh.tulbur" },
          {
            $match: {
              "tuukh.tsagiinTuukh.garsanTsag": {
                $gte: actualStartDate,
                $lte: actualEndDate,
              },
              "tuukh.tuluv": -4,
            },
          },
          {
            $group: {
              _id: "Төлбөрийн зөрчилтэй",
              niitDun: { $sum: "$tuukh.tulbur.dun" },
              niitToo: { $sum: 1 },
            },
          },
        ]);

        const unegui = await model.aggregate([
          {
            $match: {
              baiguullagiinId: req.body.baiguullagiinId,
              barilgiinId: !!req.body.barilgiinId
                ? req.body.barilgiinId
                : { $exists: true },
            },
          },
          { $unwind: "$tuukh" },
          {
            $match: {
              "tuukh.tsagiinTuukh.garsanTsag": {
                $gte: actualStartDate,
                $lte: actualEndDate,
              },
              "tuukh.uneguiGarsan": { $exists: true },
            },
          },
          {
            $group: {
              _id: "Үнэгүй",
              niitDun: { $sum: "$niitDun" },
              niitToo: { $sum: 1 },
            },
          },
        ]);

        return { udriinTailan, zurchiltei, tulburiinZurchiltei, unegui };
      };

      const getCollectionName = (year, month) =>
        `Uilchluulegch${year}${String(month + 1).padStart(2, "0")}`;

      const hasTodayOrYesterday = () => {
        const today = now.clone().startOf("day");
        const yesterday = now.clone().subtract(1, "day").startOf("day");
        return (
          (start.isSameOrBefore(today) && end.isSameOrAfter(today)) ||
          (start.isSameOrBefore(yesterday) && end.isSameOrAfter(yesterday))
        );
      };

      const mergeResults = (allResults) => {
        const merged = {};
        allResults.udriinTailan.forEach((item) => {
          merged[item._id] = merged[item._id]
            ? {
              ...merged[item._id],
              niitDun: merged[item._id].niitDun + item.niitDun,
              niitToo: merged[item._id].niitToo + item.niitToo,
            }
            : { ...item };
        });

        const result = Object.values(merged);

        const mergeArray = (arr, id) =>
          arr.length > 0
            ? arr.reduce(
              (acc, item) => ({
                _id: id,
                niitDun: acc.niitDun + item.niitDun,
                niitToo: acc.niitToo + item.niitToo,
              }),
              { _id: id, niitDun: 0, niitToo: 0 },
            )
            : null;

        [
          mergeArray(allResults.zurchiltei, "Зөрчилтэй"),
          mergeArray(allResults.tulburiinZurchiltei, "Төлбөрийн зөрчилтэй"),
          mergeArray(allResults.unegui, "Үнэгүй"),
        ].forEach((item) => item && result.push(item));

        return result;
      };

      const collectionsToQuery = [];
      const months = isMultiMonth
        ? (() => {
          const months = [];
          let current = start.clone().startOf("month");
          while (current.isSameOrBefore(end, "month")) {
            months.push(current.clone());
            current.add(1, "month");
          }
          return months;
        })()
        : [start.clone().startOf("month")];

      const includeTodayYesterday = hasTodayOrYesterday();

      months.forEach((month) => {
        const isCurrentMonth =
          month.year() === now.year() && month.month() === now.month();
        const collectionStart = moment.max(
          month.clone().startOf("month"),
          start,
        );
        const collectionEnd = moment.min(month.clone().endOf("month"), end);

        const collectionName = getCollectionName(month.year(), month.month());
        collectionsToQuery.push({
          name: collectionName,
          startDate: collectionStart.toDate(),
          endDate: collectionEnd.toDate(),
        });

        if (isCurrentMonth && includeTodayYesterday) {
          const todayStart = moment.max(
            collectionStart,
            now.clone().subtract(1, "day").startOf("day"),
          );
          const todayEnd = moment.min(collectionEnd, now.clone().endOf("day"));
          if (todayStart.isSameOrBefore(todayEnd)) {
            collectionsToQuery.push({
              name: null,
              startDate: todayStart.toDate(),
              endDate: todayEnd.toDate(),
            });
          }
        }
      });

      const allResults = {
        udriinTailan: [],
        zurchiltei: [],
        tulburiinZurchiltei: [],
        unegui: [],
      };

      for (const collection of collectionsToQuery) {
        try {
          const result = await aggregateFromCollection(
            collection.name,
            collection.startDate,
            collection.endDate,
          );
          allResults.udriinTailan.push(...result.udriinTailan);
          allResults.zurchiltei.push(...result.zurchiltei);
          allResults.tulburiinZurchiltei.push(...result.tulburiinZurchiltei);
          allResults.unegui.push(...result.unegui);
        } catch (err) {
          console.error(
            `Error querying collection ${collection.name || "main"}:`,
            err.message,
          );
        }
      }

      // Merge and build final result
      let finalResult = mergeResults(allResults);

      // Add Авлага from ZurchilteiMashin
      const zurchilteTailan = await ZurchilteiMashin(
        req.body.tukhainBaaziinKholbolt,
      ).aggregate([
        {
          $match: {
            baiguullagiinId: req.body.baiguullagiinId,
            barilgiinId: req.body.barilgiinId || { $exists: true },
            tuluv: 0,
          },
        },
        {
          $group: {
            _id: "Авлага",
            niitDun: { $sum: "$niitDun" },
            niitToo: { $sum: 1 },
          },
        },
      ]);

      if (zurchilteTailan?.length > 0) finalResult.push(zurchilteTailan[0]);

      // Send response
      if (req.body.includeMetadata) {
        res.status(200).send({
          data: finalResult,
          archiveName: isMultiMonth
            ? "multi-month"
            : getCollectionName(start.year(), start.month()),
          collections: collectionsToQuery.map((c) => c.name || "main"),
        });
      } else {
        res.status(200).send(finalResult);
      }
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/zogsooliinIpAvaya/:barilgiinId",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      //const { db } = require("zevbackv2");
      if (req.params.barilgiinId) {
        Parking(req.body.tukhainBaaziinKholbolt)
          .find({
            barilgiinId: req.params.barilgiinId,
          })
          .then((result) => {
            let yavuulakhIp = [];
            let yavuulakhData = {};
            if (result.length > 0) {
              for (const zogsool of result) {
                for (const khaalga of zogsool.khaalga) {
                  for (const cameraIp of khaalga.camera) {
                    yavuulakhIp.push(cameraIp.cameraIP);
                  }
                }
              }
            }
            yavuulakhData.ip = yavuulakhIp;
            yavuulakhData.baiguullagiinId = req.body.baiguullagiinId;
            yavuulakhData.barilgiinId = req.params.barilgiinId;
            res.send(yavuulakhData);
          })
          .catch((err1) => {
            next(err1);
          });
      } else res.send("BarilgiinId baihgui bn");
    } catch (err) {
      next(err);
    }
  },
);

router.post("/tsenegleltKhiiy", tokenShalgakh, async (req, res, next) => {
  try {
    const baiguullagiinId = req.body.baiguullagiinId;
    const barilgiinId = req.body.barilgiinId;
    const mashiniiId = req.body.mashiniiId;
    const tseneglekhDun = req.body.dun;
    if (!mashiniiId) {
      throw new Error("Дахин оролдоно уу");
    }
    if (!tseneglekhDun || tseneglekhDun == 0) {
      throw new Error("Цэнэглэлтийн дүн хоосон болон 0 байж болохгүй");
    }
    const tukhainMashin = await Mashin(req.body.tukhainBaaziinKholbolt).findOne(
      {
        _id: mashiniiId,
        baiguullagiinId: baiguullagiinId,
        barilgiinId: barilgiinId,
      },
    );
    if (!tukhainMashin) {
      throw new Error("Машин олдсонгүй. Та дахин оролдоно уу");
    }
    const umnukhUldegdel = tukhainMashin.tsenegleltUldegdel
      ? tukhainMashin.tsenegleltUldegdel
      : 0;
    tukhainMashin.tsenegleltUldegdel = umnukhUldegdel + tseneglekhDun;
    if (
      tukhainMashin.tsenegleltTuukh &&
      tukhainMashin.tsenegleltTuukh.length > 0
    ) {
      tukhainMashin.tsenegleltTuukh.push({
        ognoo: new Date(),
        turul: "orlogo",
        dun: tseneglekhDun,
        uldegdel: tukhainMashin.tsenegleltUldegdel,
      });
    } else {
      tukhainMashin.tsenegleltTuukh = [
        {
          ognoo: new Date(),
          turul: "orlogo",
          dun: tseneglekhDun,
          uldegdel: tukhainMashin.tsenegleltUldegdel,
        },
      ];
    }
    await tukhainMashin.save();
    res.status(200).send("Amjilttai");
  } catch (err) {
    next(err);
  }
});

router.post(
  "/zogsoolUilchluulegchdiinToo",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const result = await uilchluulegchdiinToo(req.body);
      res.send(result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/zogsoolTusBurUilchluulegchdiinToo",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const result = await zogsoolTusBurUilchluulegchdiinToo(req.body);
      res.send(result);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/zogsoolUilchluulegchdiinDunAvay",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const match = {
        baiguullagiinId: req.body.baiguullagiinId,
        mashiniiDugaar: { $regex: "[a-z\u0400-\u04FF]" },
        // "tuukh.tsagiinTuukh.garsanTsag": {
        //   $gte: new Date(req.body.ekhlekhOgnoo),
        //   $lte: new Date(req.body.duusakhOgnoo),
        // },
        // "tuukh.zogsooliinId": { $exists: true },
        //"tuukh.zogsooliinId": req.body.zogsooliinId,
      };
      if (!!req.body.barilgiinId) match.barilgiinId = req.body.barilgiinId;
      const query = [
        {
          $match: match,
        },
        { $unwind: "$tuukh" },
        {
          $unwind: { path: "$tuukh.tulbur", preserveNullAndEmptyArrays: true },
        },
        {
          $match: {
            "tuukh.tulbur.ognoo": {
              $gte: new Date(req.body.ekhlekhOgnoo),
              $lte: new Date(req.body.duusakhOgnoo),
            },
          },
        },
        {
          $group: {
            _id: {
              id: "$tuukh._id",
              tuluv: "$tuukh.tuluv",
              tulukhDun: "$tuukh.tulukhDun",
            },
            tulsunDun: {
              $sum: {
                $cond: [
                  { $ne: ["$tuukh.tulbur.turul", "khungulult"] },
                  { $ifNull: ["$tuukh.tulbur.dun", 0] },
                  0,
                ],
              },
            },
            khungulult: {
              $sum: {
                $cond: [
                  { $eq: ["$tuukh.tulbur.turul", "khungulult"] },
                  { $ifNull: ["$tuukh.tulbur.dun", 0] },
                  0,
                ],
              },
            },
          },
        },
        {
          $group: {
            _id: "id",
            dun: { $sum: "$tulsunDun" },
            garsanKhaalga: !!req.body.garakhKhaalgaIp
              ? {
                $sum: {
                  $cond: [
                    {
                      $eq: ["$garsanKhaalga", req.body.garakhKhaalgaIp],
                    },
                    { $ifNull: ["$_id.tulukhDun", 0] },
                    0,
                  ],
                },
              }
              : { $sum: 0 },
            niitDun: {
              $sum: { $ifNull: ["$_id.tulukhDun", 0] },
            },
            khungulsun: {
              $sum: { $ifNull: ["$khungulult", 0] },
            },
          },
        },
      ];
      const khariu = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
        true,
      ).aggregate(query);
      res.send(khariu);
    } catch (err) {
      next(err);
    }
  },
);

router.post("/mashiniiTooAvya", tokenShalgakh, async (req, res, next) => {
  try {
    var query = [
      {
        $match: {
          baiguullagiinId: req.body.baiguullagiinId,
          barilgiinId: req.body.barilgiinId,
        },
      },
      {
        $group: {
          _id: "$turul",
          too: {
            $sum: 1,
          },
        },
      },
    ];
    var mashinResult = await Mashin(req.body.tukhainBaaziinKholbolt).aggregate(
      query,
    );
    query = [
      {
        $match: {
          baiguullagiinId: req.body.baiguullagiinId,
          barilgiinId: req.body.barilgiinId,
        },
      },
      {
        $group: {
          _id: "Block",
          too: {
            $sum: 1,
          },
        },
      },
    ];
    var blockResult = await BlockMashin(
      req.body.tukhainBaaziinKholbolt,
    ).aggregate(query);
    mashinResult.push(...blockResult);
    res.send(mashinResult);
  } catch (err) {
    next(err);
  }
});

router.get("/v1/parking", async (req, res, next) => {
  try {
    var jagsaalt = [];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var ekhlekhOgnoo = new Date();
    var duusakhOgnoo = new Date();
    ekhlekhOgnoo.setHours(0, 0, 0, 0);
    duusakhOgnoo.setHours(23, 59, 59, 999);
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      var query = { tokiNer: { $exists: true } };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            var dotorZogsool;
            if (!!zogsool.dotorZogsooliinId) {
              dotorZogsool = await getDotorZogsoolById(
                kholbolt,
                zogsool.baiguullagiinId,
                zogsool.barilgiinId,
                zogsool.dotorZogsooliinId,
              );
            }
            var queryMatch = [
              {
                $match: {
                  createdAt: {
                    $gte: ekhlekhOgnoo,
                    $lte: duusakhOgnoo,
                  },
                  baiguullagiinId: zogsool.baiguullagiinId,
                  barilgiinId: zogsool.barilgiinId,
                },
              },
              {
                $unwind: { path: "$tuukh" },
              },
              {
                $match: {
                  "tuukh.garsanKhaalga": {
                    $exists: false,
                  },
                },
              },
              {
                $project: {
                  zogsooliinId: "$tuukh.zogsooliinId",
                },
              },
              {
                $group: {
                  _id: "$zogsooliinId",
                  too: {
                    $sum: 1,
                  },
                },
              },
            ];
            var parked = 0;
            var inside = {};
            var xariu = await getAggregateUilchluulegch(
              kholbolt,
              zogsool.baiguullagiinId,
              zogsool.barilgiinId,
              queryMatch,
            );
            if (xariu && xariu.length > 0) {
              if (!!dotorZogsool && !!zogsool.dotorZogsooliinId) {
                inside.total = dotorZogsool.too;
                inside.parked = xariu.find(
                  (x) => x._id == dotorZogsool._id.toString(),
                )?.too;
                if (!inside.parked) inside.parked = 0;
                parked = xariu.find(
                  (x) => x._id == zogsool._id.toString(),
                )?.too;
              } else {
                parked = xariu[0].too;
              }
            }
            var slot = {
              outside: {
                total: zogsool.too,
                parked,
              },
            };
            if (!!dotorZogsool && !!zogsool.dotorZogsooliinId)
              slot.inside = inside;
            jagsaalt.push({
              id: zogsool._id.toString(),
              name: zogsool.ner,
              baiguullagiinId: zogsool.baiguullagiinId,
              barilgiinId: zogsool.barilgiinId,
              slot,
            });
          }
        }
      }
    }
    var butsaakhKhariu = {
      success: true,
      message: "Amjilttai",
    };
    if (jagsaalt && jagsaalt.length > 0) butsaakhKhariu.data = jagsaalt;
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(",")}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k]))
    .join(",")}}`;
}

async function getParkingFind(kholbolt, baiguullagiinId, query) {
  const queryKey = crypto
    .createHash("md5")
    .update(stableStringify(query))
    .digest("hex");
  const cacheKey = `parkingFind:${baiguullagiinId}:${queryKey}`;
  const cached = await client.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }
  const data = await Parking(kholbolt).find(query);
  await client.setEx(cacheKey, 60, JSON.stringify(data)); // 60sec TTL
  return data;
}

async function getDotorZogsoolById(kholbolt, baiguullagiinId, barilgiinId, id) {
  const cacheKey = `dotorZogsoolFindById:${baiguullagiinId}:${barilgiinId}:${id}`;
  const cached = await client.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }
  const dotorZogsool = await Parking(kholbolt).findById(id);
  await client.setEx(cacheKey, 60, JSON.stringify(dotorZogsool));
  return dotorZogsool;
}

async function getAggregateUilchluulegch(
  kholbolt,
  baiguullagiinId,
  barilgiinId,
  query,
) {
  const queryKey = crypto
    .createHash("md5")
    .update(stableStringify(query))
    .digest("hex");
  const cacheKey = `parkingUilchluulegch:${baiguullagiinId}:${barilgiinId}:${queryKey}`;
  const cached = await client.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const xariu = await Uilchluulegch(kholbolt, true).aggregate(query);
  await client.setEx(cacheKey, 60, JSON.stringify(xariu));
  return xariu;
}

async function getUilchluulegchfindOne(
  kholbolt,
  baiguullagiinId,
  barilgiinId,
  query,
) {
  const queryKey = crypto
    .createHash("md5")
    .update(stableStringify(query))
    .digest("hex");
  const cacheKey = `UilchluulegchFindOne:${baiguullagiinId}:${barilgiinId}:${queryKey}`;
  const cached = await client.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const xariu = await Uilchluulegch(kholbolt, true).findOne(query);
  await client.setEx(cacheKey, 60, JSON.stringify(xariu));
  return xariu;
}

router.get("/v2/parking", async (req, res, next) => {
  try {
    var jagsaalt = [];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var ekhlekhOgnoo = new Date();
    var duusakhOgnoo = new Date();
    ekhlekhOgnoo.setHours(0, 0, 0, 0);
    duusakhOgnoo.setHours(23, 59, 59, 999);
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      var query = { tokiNer: { $exists: true } };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        if (zogsooluud?.length > 0)
          for await (const zogsool of zogsooluud) {
            if (!!zogsool) {
              var dotorZogsool;
              if (!!zogsool.dotorZogsooliinId) {
                dotorZogsool = await getDotorZogsoolById(
                  kholbolt,
                  zogsool.baiguullagiinId,
                  zogsool.barilgiinId,
                  zogsool.dotorZogsooliinId,
                );
              }
              var queryMatch = [
                {
                  $match: {
                    createdAt: {
                      $gte: ekhlekhOgnoo,
                      $lte: duusakhOgnoo,
                    },
                    baiguullagiinId: zogsool.baiguullagiinId,
                    barilgiinId: zogsool.barilgiinId,
                  },
                },
                {
                  $unwind: { path: "$tuukh" },
                },
                {
                  $match: {
                    "tuukh.garsanKhaalga": {
                      $exists: false,
                    },
                  },
                },
                {
                  $project: {
                    zogsooliinId: "$tuukh.zogsooliinId",
                  },
                },
                {
                  $group: {
                    _id: "$zogsooliinId",
                    too: {
                      $sum: 1,
                    },
                  },
                },
              ];
              var parked = 0;
              var inside = {};
              var xariu = await getAggregateUilchluulegch(
                kholbolt,
                zogsool.baiguullagiinId,
                zogsool.barilgiinId,
                queryMatch,
              );
              if (xariu && xariu?.length > 0) {
                if (!!dotorZogsool && !!zogsool.dotorZogsooliinId) {
                  inside.total = dotorZogsool.too;
                  inside.parked = xariu?.find(
                    (x) => x._id == dotorZogsool._id.toString(),
                  )?.too;
                  if (!inside.parked) inside.parked = 0;
                  parked = xariu?.find(
                    (x) => x._id == zogsool._id.toString(),
                  )?.too;
                } else {
                  parked = xariu[0]?.too;
                }
              }
              var slot = {
                outside: {
                  total: zogsool.too,
                  parked,
                },
              };
              if (!!dotorZogsool && !!zogsool.dotorZogsooliinId)
                slot.inside = inside;
              jagsaalt.push({
                id: zogsool._id.toString(),
                name: zogsool.ner,
                baiguullagiinId: zogsool.baiguullagiinId,
                slot,
              });
            }
          }
      }
    }
    var butsaakhKhariu = {
      success: true,
      message: "Amjilttai",
    };
    if (jagsaalt && jagsaalt.length > 0) butsaakhKhariu.data = jagsaalt;
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.get("/pass/zogsool", tokenShalgakh, async (req, res, next) => {
  try {
    var jagsaalt = [];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var ekhlekhOgnoo = new Date(Date.now() - 86400000);
    var duusakhOgnoo = new Date(Date.now() - 86400000);
    ekhlekhOgnoo.setHours(0, 0, 0, 0);
    duusakhOgnoo.setHours(23, 59, 59, 999);
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await Parking(kholbolt).find({
          passNer: { $exists: true },
        });
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            var dotorZogsool;
            if (!!zogsool.dotorZogsooliinId) {
              dotorZogsool = await Parking(kholbolt).findById(
                zogsool.dotorZogsooliinId,
              );
            }
            var xariu = await Uilchluulegch(kholbolt, true).aggregate([
              {
                $match: {
                  createdAt: {
                    $gte: ekhlekhOgnoo,
                    $lte: duusakhOgnoo,
                  },
                  baiguullagiinId: zogsool.baiguullagiinId,
                },
              },
              {
                $unwind: { path: "$tuukh" },
              },
              {
                $match: {
                  "tuukh.garsanKhaalga": {
                    $exists: false,
                  },
                },
              },
              {
                $group: {
                  _id: "$tuukh.zogsooliinId",
                  too: {
                    $sum: 1,
                  },
                },
              },
            ]);
            var parked = 0;
            var dotor = {};
            if (xariu && xariu.length > 0) {
              if (!!dotorZogsool && !!zogsool.dotorZogsooliinId) {
                dotor.niit = dotorZogsool.too;
                dotor.zogsson = xariu.find(
                  (x) => x._id == dotorZogsool._id.toString(),
                )?.too;
                if (!dotor.zogsson) dotor.zogsson = 0;
                parked = xariu.find(
                  (x) => x._id == zogsool._id.toString(),
                )?.too;
              } else {
                parked = xariu[0].too;
              }
            }
            var slot = {
              gadna: {
                garakhTsag: zogsool.garakhTsag || 30,
                tulburuud: zogsool.tulburuud,
                niit: zogsool.too,
                zogsson: parked,
              },
            };
            if (!!dotorZogsool && !!zogsool.dotorZogsooliinId)
              slot.dotor = dotor;
            var filterZogsool = jagsaalt.filter(
              (e) => e.id === zogsool._id.toString(),
            );
            if (filterZogsool?.length === 0)
              jagsaalt.push({
                id: zogsool._id.toString(),
                ner: zogsool.passNer,
                bagtaamj: slot,
              });
          }
        }
      }
    }
    var butsaakhKhariu = {
      success: true,
      message: "Amjilttai",
    };
    if (jagsaalt && jagsaalt.length > 0) butsaakhKhariu.data = jagsaalt;
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.get("/v1/search_car/:plate_number", async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var bodsonDun = 0;
    var data;
    var dataList = [];
    var message = "Amjilttai";
    var success = true;
    var oldsonMashin;
    var freeze = req.query.freeze;
    var tukhainKholbolt;
    var localEsekh = !!req.query.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.query.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var query = localEsekh
          ? { baiguullagiinId: req.query.baiguullagiinId }
          : {
            tokiNer: { $exists: true },
          };
        // БҮХ БАРИЛГААР хайна.
        //
        // Зочин нэг барилгын оршин суугчийн урилгаар ӨӨР барилгын
        // зогсоолд тавьж болно (жишээ: урилга нь 6a97bbeb…, зогсоол нь
        // 6a978709…). Хайлтыг нэг барилгаар хязгаарлавал машины зогсоол
        // давхацахгүй тул "Машины мэдээлэл олдсонгүй" гээд төлбөрөө
        // төлж чадахгүй үлддэг байв. Байгууллагын хүрээнд хайна.
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            var matchMashin = {
              mashiniiDugaar: req.params.plate_number,
              "tuukh.0.zogsooliinId": zogsool._id,
              "tuukh.0.tuluv": 0,
              zurchil: { $exists: false },
            };
            // Бичлэгийн `barilgiinId` нь машин ЗОГССОН барилга, харин
            // дуудагч нь урисан оршин суугчийн барилгыг илгээж болзошгүй
            // тул энд ч шүүхгүй. Зогсоолын `_id` таарч байгаа нь хангалттай.
            // ӨРТЭЙ зогсолтыг нь СОНГОНО.
            //
            // Нэг машин олон удаа орж гарсан байж болно. Өмнө нь зөвхөн
            // ХАМГИЙН СҮҮЛИЙН бичлэгийг авдаг байсан: хэрэв тэр нь
            // төлбөргүй (tulukhDun = 0) бол дүн 0 гарч, доорх
            // `bodsonDun > 0` нөхцөл унаад "Машины мэдээлэл олдсонгүй"
            // гэж хэлдэг байв — өмнөх зогсолт нь төлөгдөөгүй хэвээр
            // байхад. Иймд эхлээд ӨРТЭЙГ нь хайж, байхгүй бол сүүлийнхийг.
            const oldsonMuruud = await Uilchluulegch(kholbolt, true)
              .find(matchMashin)
              .sort({ createdAt: -1 })
              .limit(20);

            oldsonMashin =
              oldsonMuruud.find(
                (mur) =>
                  Number(mur?.tuukh?.[0]?.tulukhDun) > 0 ||
                  Number(mur?.niitDun) > 0,
              ) || oldsonMuruud[0];
            if ((!!freeze || !!localEsekh) && !!oldsonMashin) {
              const exitTime =
                oldsonMashin?.tuukh?.[0]?.tsagiinTuukh?.[0]?.garsanTsag;
              const freezeDate = exitTime ? new Date(exitTime) : new Date();
              oldsonMashin.freezeOgnoo = freezeDate;
              await Uilchluulegch(kholbolt).updateOne(
                { _id: oldsonMashin._id },
                {
                  freezeOgnoo: freezeDate,
                },
              );
            }
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
              const garsanTsag =
                oldsonMashin?.tuukh?.[0]?.tsagiinTuukh?.[0]?.garsanTsag;
              const hasExited = !!garsanTsag;
              const savedDun =
                Number(oldsonMashin?.tuukh?.[0]?.tulukhDun) > 0
                  ? Number(oldsonMashin.tuukh[0].tulukhDun)
                  : Number(oldsonMashin.niitDun) > 0
                    ? Number(oldsonMashin.niitDun)
                    : 0;

              // Хэрэв машин аль хэдийн гарсан бол гарцын үед бодогдсон бодит дүн
              // (niitDun / tulukhDun)-г ашиглана. Дараа нь дахин zogsooliinDunAvya
              // дуудаж гарсанаас хойшхи цагийг нэмж бодохгүй!
              if (hasExited && savedDun > 0) {
                bodsonDun = savedDun;
              } else if (
                zogsool?.togtmolTulburEsekh &&
                zogsool?.togtmolTulburiinDun > 0 &&
                oldsonMashin?.turul == "Дурын"
              )
                bodsonDun = zogsool.togtmolTulburiinDun;
              else {
                bodsonDun = await zogsooliinDunAvya(
                  zogsool,
                  oldsonMashin,
                  kholbolt,
                );
              }
            }
          }
          if (bodsonDun > 0 && oldsonMashin) {
            data = {
              baiguullagiinId: zogsool.baiguullagiinId,
              plate_number: req.params.plate_number,
              enter_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              pay_amount: bodsonDun,
              parking_id: zogsool._id,
              parking_name: zogsool.ner,
              parkingUndsenUne: zogsool.undsenUne,
              session_id: oldsonMashin._id,
              garsanCameraIP: oldsonMashin.tuukh[0].garsanKhaalga,
              garsanTsag: oldsonMashin.tuukh[0].tsagiinTuukh[0].garsanTsag
                ? moment(
                  oldsonMashin.tuukh[0].tsagiinTuukh[0].garsanTsag,
                ).format("YYYY/MM/DD HH:mm:ss")
                : null,
            };
            tukhainKholbolt = kholbolt;
            dataList.push(data);
          }
        }
        //if (data && data.plate_number) break;
      }
    }
    if (dataList?.length > 0)
      data = dataList?.reduce((a, b) => {
        return new Date(a.enter_date) > new Date(b.enter_date) ? a : b;
      });
    else {
      message = "Машины мэдээлэл олдсонгүй!";
      success = false;
    }
    var butsaakhKhariu = {
      success,
      message,
      data,
    };
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.get("/v2/search_car/:plate_number", async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var bodsonDun = 0;
    var data;
    var message = "Amjilttai";
    var success = true;
    var oldsonMashin;
    var freeze = req.query.freeze;
    var tukhainKholbolt;
    var localEsekh = !!req.query.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.query.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var query = localEsekh
          ? { baiguullagiinId: req.query.baiguullagiinId }
          : {
            tokiNer: { $exists: true },
          };
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            oldsonMashin = await Uilchluulegch(kholbolt, true)
              .findOne({
                mashiniiDugaar: {
                  $regex: req.params.plate_number,
                  $options: "i",
                },
                "tuukh.0.zogsooliinId": zogsool._id,
                "tuukh.0.tuluv": 0,
                zurchil: { $exists: false },
              })
              .sort({ createdAt: -1 })
              .limit(1);
            if ((!!freeze || !!localEsekh) && !!oldsonMashin) {
              const exitTime =
                oldsonMashin?.tuukh?.[0]?.tsagiinTuukh?.[0]?.garsanTsag;
              const freezeDate = exitTime ? new Date(exitTime) : new Date();
              oldsonMashin.freezeOgnoo = freezeDate;
              await Uilchluulegch(kholbolt).updateOne(
                { _id: oldsonMashin._id },
                {
                  freezeOgnoo: freezeDate,
                },
              );
            }
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
              const garsanTsag =
                oldsonMashin?.tuukh?.[0]?.tsagiinTuukh?.[0]?.garsanTsag;
              const hasExited = !!garsanTsag;
              const savedDun =
                Number(oldsonMashin?.tuukh?.[0]?.tulukhDun) > 0
                  ? Number(oldsonMashin.tuukh[0].tulukhDun)
                  : Number(oldsonMashin.niitDun) > 0
                    ? Number(oldsonMashin.niitDun)
                    : 0;

              if (hasExited && savedDun > 0) {
                bodsonDun = savedDun;
              } else if (
                zogsool?.togtmolTulburEsekh &&
                zogsool?.togtmolTulburiinDun > 0 &&
                oldsonMashin?.turul == "Дурын"
              )
                bodsonDun = zogsool.togtmolTulburiinDun;
              else
                bodsonDun = await zogsooliinDunAvya(
                  zogsool,
                  oldsonMashin,
                  kholbolt,
                );
            }
          }
          if (bodsonDun > 0) {
            data = {
              plate_number: req.params.plate_number,
              enter_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              pay_amount: bodsonDun,
              parking_id: zogsool._id,
              parkingUndsenUne: zogsool.undsenUne,
              session_id: oldsonMashin._id,
              garsanCameraIP: oldsonMashin.tuukh[0].garsanKhaalga,
            };
            tukhainKholbolt = kholbolt;
            break;
          } else if (oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
            tukhainKholbolt = kholbolt;
            data = {
              plate_number: req.params.plate_number,
              enter_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              pay_amount: oldsonMashin.niitDun ? oldsonMashin.niitDun : 0,
              parking_id: zogsool._id,
              parkingUndsenUne: zogsool.undsenUne,
              session_id: oldsonMashin._id,
              garsanCameraIP: oldsonMashin.tuukh[0].garsanKhaalga,
            };
            break;
          }
        }
        if (data && data.plate_number) break;
      }
    }

    if (!oldsonMashin) {
      message = "Машины мэдээлэл олдсонгүй!";
      success = false;
    }
    var butsaakhKhariu = {
      success,
      message,
      data,
    };
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.get("/v1/search_car_unegui/:plate_number", async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var ObjectId = require("mongodb").ObjectId;
    var kholboltuud = db.kholboltuud;
    var data;
    var message = "Amjilttai";
    var success = true;
    var oldsonMashin;
    var tukhainKholbolt;
    var localEsekh = !!req.query.baiguullagiinId;
    var tulburData = [];
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.query.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var query = localEsekh
          ? { baiguullagiinId: req.query.baiguullagiinId }
          : {
            tokiNer: { $exists: true },
          };
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            tukhainKholbolt = kholbolt;
            oldsonMashin = await Uilchluulegch(kholbolt, true).findOne({
              mashiniiDugaar: req.params.plate_number,
              tuukh: {
                $elemMatch: {
                  zogsooliinId: zogsool._id,
                  tuluv: { $nin: [-2, -3, -4] },
                  $or: [
                    {
                      "tsagiinTuukh.0.garsanTsag": {
                        $gt: new Date(Date.now() - 15 * 100000),
                      },
                    },
                    { "tsagiinTuukh.0.garsanTsag": { $exists: false } },
                  ],
                },
              },
            });
          }
          if (!!localEsekh && !!oldsonMashin) {
            if (req.query.baiguullagiinId === "670f3437b41a478195dd3d4b") {
              data = {
                plate_number: req.params.plate_number,
                text: "Үнэгүй зочид",
              };
              tulburData = [{ ognoo: new Date(), turul: "Үнэгүй", dun: 0 }];
            } else if (
              req.query.baiguullagiinId === "670f3437b41a478195dd3d4b"
            ) {
              tulbur = [
                {
                  ognoo: new Date(),
                  turul: "Соёолж Ц/Д",
                  dun: 4000,
                },
              ];
            }
          }
          if (data && data.plate_number) break;
        }
        if (data && data.plate_number) break;
      }
    }

    if (!oldsonMashin) {
      message = "Машины мэдээлэл олдсонгүй!";
      success = false;
    }
    if (!!localEsekh && !!oldsonMashin) {
      await Uilchluulegch(tukhainKholbolt).updateOne(
        { _id: oldsonMashin._id },
        {
          "tuukh.0.uneguiGarsan": data.text,
          "tuukh.0.tulbur": tulburData,
        },
      );
    }
    var butsaakhKhariu = {
      success,
      message,
      data,
    };
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.get(
  "/pass/mashinKhaikh/:dugaar",
  tokenShalgakh,
  async (req, res, next) => {
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var bodsonDun = 0;
    var data;
    var message = "Amjilttai";
    var success = true;
    var oldsonMashin;
    var freeze = req.query.freeze;
    var tukhainKholbolt;
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var query = {
          passNer: { $exists: true },
        };
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            oldsonMashin = await Uilchluulegch(kholbolt, true).findOne({
              "tuukh.0.zogsooliinId": zogsool._id,
              mashiniiDugaar: req.params.dugaar,
              $or: [
                {
                  "tuukh.0.tsagiinTuukh.0.garsanTsag": {
                    $gt: new Date(Date.now() - 100000), //1.30sec in dotor
                  },
                },
                {
                  "tuukh.0.tsagiinTuukh.0.garsanTsag": {
                    $exists: false,
                  },
                },
              ],
              "tuukh.0.tuluv": {
                $nin: [-2, -3, -4],
              },
            });
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar)
              bodsonDun = await zogsooliinDunAvya(
                zogsool,
                oldsonMashin,
                kholbolt,
              );
          }
          if (bodsonDun > 0) {
            data = {
              dugaar: req.params.dugaar,
              orsonTsag: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              tulukhDun: bodsonDun,
              zogsoolId: zogsool._id,
              garakhKhugatsaa: zogsool?.garakhTsag || 30,
              id: oldsonMashin._id,
            };
            tukhainKholbolt = kholbolt;
            break;
          } else if (oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
            tukhainKholbolt = kholbolt;
            data = {
              dugaar: req.params.dugaar,
              orsonTsag: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              tulukhDun: 0,
              zogsoolId: zogsool._id,
              id: oldsonMashin._id,
            };
            break;
          }
        }
        if (data && data.dugaar) break;
      }
    }

    if (!oldsonMashin) {
      message = "Машины мэдээлэл олдсонгүй!";
      success = false;
    }
    if (!!freeze && !!oldsonMashin) {
      await Uilchluulegch(tukhainKholbolt).updateOne(
        { _id: oldsonMashin._id },
        {
          freezeOgnoo: new Date(),
        },
      );
    }
    var butsaakhKhariu = {
      success,
      message,
      data,
    };
    res.send(butsaakhKhariu);
  },
);

router.get("/v1/car/:session_id", async (req, res, next) => {
  const { db } = require("zevbackv2");
  var kholboltuud = db.kholboltuud;
  var data;
  var message = "Amjilttai";
  var oldsonMashin;
  var success = true;
  if (kholboltuud) {
    for await (const kholbolt of kholboltuud) {
      var zogsooluud = await Parking(kholbolt).find({
        tokiNer: { $exists: true },
      });
      for await (const zogsool of zogsooluud) {
        if (!!zogsool) {
          oldsonMashin = await Uilchluulegch(kholbolt, true).findById(
            req.params.session_id,
          );
          if (!oldsonMashin) {
            message = "Мэдээлэл олдсонгүй!";
            success = false;
          }
          if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
            data = {
              plate_number: req.params.plate_number,
              enter_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              out_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].garsanTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              pay_amount: oldsonMashin.niitDun,
              paid_amount:
                (oldsonMashin.tuukh[0].tulbur &&
                  oldsonMashin.tuukh[0].tulbur.length) > 0
                  ? oldsonMashin.niitDun
                  : 0,
              parking_id: zogsool._id,
              session_id: oldsonMashin._id,
            };
            break;
          }
        }
      }
      if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
    }
  }
  var butsaakhKhariu = {
    success,
    message,
    data,
  };
  res.send(butsaakhKhariu);
});

// router.post("/v1/car_add", async (req, res, next) => {
//   const { db } = require("zevbackv2");
//   var erunkhiiKholbolt = db.erunkhiiKholbolt;
//   var message = "Amjilttai";
//   var mashiniiToo = await TokiMashin(erunkhiiKholbolt).countDocuments({
//     mashiniiDugaar: req.body.plate_number,
//   });
//   if (mashiniiToo == 0) {
//     await TokiMashin(erunkhiiKholbolt).insertMany([
//       {
//         mashiniiDugaar: req.body.plate_number,
//       },
//     ]);
//   } else if (mashiniiToo > 1) {
//     await TokiMashin(erunkhiiKholbolt).deleteMany([
//       {
//         mashiniiDugaar: req.body.plate_number,
//       },
//     ]);
//     await TokiMashin(erunkhiiKholbolt).insertMany([
//       {
//         mashiniiDugaar: req.body.plate_number,
//       },
//     ]);
//   }

//   var success = true;
//   var butsaakhKhariu = {
//     success,
//     message,
//   };
//   res.send(butsaakhKhariu);
// });

router.post("/v1/car_add", async (req, res, next) => {
  try {
    var message = "Amjilttai";
    var mashinuud = await TokiMashin.find(req.body.plate_number);
    if (!mashinuud || mashinuud.length == 0) {
      await TokiMashin.insertOne({
        mashiniiDugaar: req.body.plate_number,
      });
    } else if (mashinuud.length > 1) {
      await TokiMashin.deleteMany({
        mashiniiDugaar: req.body.plate_number,
      });
      await TokiMashin.insertOne({
        mashiniiDugaar: req.body.plate_number,
      });
    }
    var success = true;
    var butsaakhKhariu = {
      success,
      message,
    };
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.post("/v1/tulburMedeelelAvya", async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var { session_id, parking_id } = req.body;
    var kholboltuud = db.kholboltuud;
    var data;
    var message = "Amjilttai";
    var oldsonMashin;
    var success = true;
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var zogsool = await Parking(kholbolt).findById(parking_id);
        if (!!zogsool) {
          oldsonMashin = await Uilchluulegch(kholbolt, true).findById(
            session_id,
          );
          if (!oldsonMashin) {
            message = "Мэдээлэл олдсонгүй!";
            success = false;
          }
          if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
            data = {
              plate_number: req.params.plate_number,
              enter_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].orsonTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              out_date: moment(
                oldsonMashin.tuukh[0].tsagiinTuukh[0].garsanTsag,
              ).format("YYYY/MM/DD HH:mm:ss"),
              tulburuud: oldsonMashin.tuukh[0].tulbur,
              parking_id,
              session_id,
            };
            break;
          }
        }
        if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
      }
    }
    var butsaakhKhariu = {
      success,
      message,
      data,
    };
    res.send(butsaakhKhariu);
  } catch (err) {
    next(err);
  }
});

router.route("/v1/pay").post(async (req, res, next) => {
  try {
    /*{nevtreltiinTuukhAvya
      "session_id":"",
      "paid_amount": 1622.0,
      "plate_number": "7120СЭА",
      "individual": true, //true = xuwi xun, false = baiguullaga
      "customer_no": "",
      "door_id": "",
      "manually_open": true
     }*/
    let tulbur = [
      {
        ognoo: new Date(),
        turul: "toki",
        dun: req.body.paid_amount,
      },
    ];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var message = "Amjilttai";
    var oldsonMashin;
    var tukhainKholbolt;
    var tukhainObject;
    var tukhainZogsool;
    var success = true;
    var bodsonDun = 0;
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      var query = { tokiNer: { $exists: true } };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            const plateNumber = req.body.plate_number;
            const zogsoolId = zogsool._id;
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
            oldsonMashin = await Uilchluulegch(kholbolt, true)
              .findOne({
                mashiniiDugaar: plateNumber,
                "tuukh.0.zogsooliinId": zogsoolId,
                "tuukh.0.tuluv": { $nin: [-2, -3, -4] },
                updatedAt: { $gt: fiveMinutesAgo },
              })
              .sort({ updatedAt: -1 });
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
              tukhainKholbolt = kholbolt;
              tukhainZogsool = zogsool;
              tukhainObject = oldsonMashin;
              break;
            }
          }
          if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
        }
        if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
      }
    }
    var butsaakhKhariu = {
      success,
      message,
    };
    if (!tukhainObject) {
      res.send({ success: false, message: "Машины мэдээлэл олдсонгүй!" });
    } else {
      // var mashinTurul = "toki"; // default value

      // if (!!tukhainObject.turul) {
      //   mashinTurul = tukhainObject.turul;
      // } else if (!!tukhainObject.mashiniiDugaar) {
      //   try {
      //     const mashin = await Mashin(tukhainKholbolt).findOne({
      //       dugaar: tukhainObject.mashiniiDugaar,
      //       baiguullagiinId: tukhainObject.baiguullagiinId,
      //       barilgiinId: tukhainObject.barilgiinId,
      //     });
      //     if (!!mashin && !!mashin.turul) {
      //       mashinTurul = mashin.turul;
      //     }
      //   } catch (err) {}
      // }

      // tulbur[0].turul = mashinTurul;

      bodsonDun = await zogsooliinDunAvya(
        tukhainZogsool,
        tukhainObject,
        tukhainKholbolt,
      );
      if (
        tukhainObject &&
        tukhainObject.tuukh &&
        tukhainObject.tuukh.length > 0
      ) {
        if (tukhainObject.tuukh && tukhainObject.tuukh.length > 0)
          if (
            tukhainObject.tuukh[0].tulbur &&
            tukhainObject.tuukh[0].tulbur.length > 0
          ) {
            var tulburDun = tukhainObject.tuukh[0].tulbur?.reduce(
              (a, b) => a + (b.dun || 0),
              0,
            );
            if (tulburDun > 0 && bodsonDun > 0) {
              if (bodsonDun == req.body.paid_amount + tulburDun)
                tukhainObject.tuukh[0].tulbur.push(...tulbur);
              else if (bodsonDun < req.body.paid_amount + tulburDun)
                res.send({ success: false, message: "Төлөлт хийгдсэн байна!" });
            }
          } else tukhainObject.tuukh[0].tulbur = tulbur;
        var set = {
          "tuukh.$[t].tulbur": tukhainObject.tuukh[0].tulbur,
          tokiId: "toki",
        };
        if (bodsonDun > 0) {
          var tulburDun = tukhainObject.tuukh[0].tulbur?.reduce(
            (a, b) => a + (b.dun || 0),
            0,
          );
          if (bodsonDun == tulburDun) {
            if (!req.body.manually_open)
              set["garakhTsag"] = new Date(
                new Date().getTime() +
                (tukhainZogsool?.garakhTsag || 30) * 60000,
              );
            if (!!tukhainObject.tuukh[0].garsanKhaalga)
              set["tuukh.$[t].tuluv"] = 1;
          }
        }
        if (
          !!tukhainObject.tuukh[0].tsagiinTuukh?.[0].garsanTsag &&
          tukhainObject.tuukh[0].tsagiinTuukh[0].garsanTsag >
          new Date(Date.now() - 600000)
        )
          //10 * 60 * 1000
          req.body.manually_open = true;
        await Uilchluulegch(tukhainKholbolt).findByIdAndUpdate(
          tukhainObject._id,
          {
            $set: set,
          },
          {
            arrayFilters: [
              {
                "t.zogsooliinId": tukhainZogsool._id,
              },
            ],
          },
        );
        if (!!req.body.manually_open) {
          if (
            !!tukhainZogsool.kamerDavkharAshiglakh &&
            !tukhainObject?.tuukh[0]?.garsanKhaalga
          ) {
            var nemeltZogsool = await Parking(tukhainKholbolt).findOne({
              _id: { $ne: tukhainZogsool._id },
            });
            var garsanObject = await Uilchluulegch(
              tukhainKholbolt,
              true,
            ).findOne({
              mashiniiDugaar: req.body.plate_number,
              "tuukh.zogsooliinId": nemeltZogsool._id.toString(),
              "tuukh.0.tsagiinTuukh.0.garsanKhaalga": {
                $exists: true,
              },
              updatedAt: {
                $gt: new Date(Date.now() - 300000), //5min dotor
              },
              "tuukh.0.tuluv": {
                $ne: -2,
              },
            });
            const io = req.app.get("socketio");
            io.emit(
              `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${garsanObject.tuukh[0].garsanKhaalga}`,
              {
                baiguullagiinId: tukhainObject.baiguullagiinId,
                khaalgaTurul: "garsan",
                turul: "toki",
                mashiniiDugaar: tukhainObject.mashiniiDugaar,
                cameraIP: garsanObject.tuukh[0].garsanKhaalga,
              },
            );
          } else {
            const io = req.app.get("socketio");
            io.emit(
              `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${tukhainObject.tuukh[0].garsanKhaalga}`,
              {
                baiguullagiinId: tukhainObject.baiguullagiinId,
                khaalgaTurul: "garsan",
                turul: "toki",
                mashiniiDugaar: tukhainObject.mashiniiDugaar,
                cameraIP: tukhainObject.tuukh[0].garsanKhaalga,
              },
            );
          }
        }
        tukhainObject.niitDun = req.body.paid_amount;
        var baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findById(
          tukhainObject.baiguullagiinId,
        );
        // var ebarimtAshiglakhEsekh = false;
        // if (!!baiguullaga)
        //   ebarimtAshiglakhEsekh = baiguullaga?.tokhirgoo?.ebarimtAshiglakhEsekh;
        // if (!!ebarimtAshiglakhEsekh) {
        var tuxainSalbar = baiguullaga?.barilguud?.find(
          (e) => e._id.toString() == tukhainObject.barilgiinId,
        )?.tokhirgoo;

        const zogsooliinId = tukhainZogsool?._id || tukhainObject?.tuukh?.[0]?.zogsooliinId;
        const ebConfig = await resolveParkingEbarimtConfig({
          parkingDoc: tukhainZogsool,
          kholbolt: tukhainKholbolt,
          baiguullagiinId: tukhainObject.baiguullagiinId,
          barilgiinId: tukhainObject.barilgiinId,
          zogsooliinId,
          tuxainSalbar,
        });

        var nuatTulukhEsekh = ebConfig.nuatTulukhEsekh;
        if (ebConfig.eBarimtShine === true) {
          var ebarimt = await zogsooloosEbarimtShineUusgye(
            tukhainObject,
            req.body.customerNo,
            req.body.customerTin,
            ebConfig.merchantTin,
            ebConfig.districtCode,
            tukhainKholbolt,
            nuatTulukhEsekh,
          );
          butsaakhMethod = function (d, khariuObject) {
            try {
              if (d?.status != "SUCCESS" && !d.success) {
                delete d.baiguullagiinId;
                delete d.zogsooliinId;
                delete d.barilgiinId;
                delete d._id;
                butsaakhKhariu.data = d;
                if (!res.headersSent) {
                  res.send(butsaakhKhariu);
                }
              } else {
                var ebarimt;
                if (!!ebConfig.eBarimtShine)
                  ebarimt = new EbarimtShine(tukhainKholbolt)(d);
                else ebarimt = new Ebarimt(tukhainKholbolt)(d);
                ebarimt.zogsooliinId = tukhainObject._id;
                ebarimt.baiguullagiinId = khariuObject.baiguullagiinId;
                ebarimt.barilgiinId = khariuObject.barilgiinId;
                ebarimt.mashiniiDugaar = khariuObject.mashiniiDugaar;
                if (ebConfig.merchantTin) ebarimt.merchantTin = ebConfig.merchantTin;
                if (ebConfig.districtCode) ebarimt.districtCode = String(ebConfig.districtCode).padStart(4, "0");
                ebarimt.save().catch((err) => {
                  if (!res.headersSent && next) next(err);
                });
                var update = {
                  ebarimtAvsanEsekh: true,
                  ebarimtAvsanDun: ebarimt.cashAmount || ebarimt.totalAmount,
                };
                if (ebarimt.customerNo)
                  update = {
                    ...update,
                    ebarimtRegister: ebarimt.customerNo,
                  };
                Uilchluulegch(tukhainKholbolt)
                  .findByIdAndUpdate(tukhainObject._id, update)
                  .then((xariu) => { })
                  .catch((err) => {
                    if (!res.headersSent && next) next(err);
                  });
                delete d.baiguullagiinId;
                delete d.zogsooliinId;
                delete d.barilgiinId;
                delete d._id;
                butsaakhKhariu.data = d;
                if (!res.headersSent) {
                  res.send(butsaakhKhariu);
                }
              }
            } catch (err) {
              if (!res.headersSent && next) next(err);
            }
          };
          ebarimtDuudya(
            ebarimt,
            butsaakhMethod,
            next,
            tuxainSalbar.eBarimtShine,
          );
        } else {
          butsaakhKhariu.success = true;
          butsaakhKhariu.message = "ИБаримт dll холболт хийгдээгүй байна!";
          res.send(butsaakhKhariu);
        }
      }
    }
  } catch (err) {
    next(err);
  }
});

router.route("/v2/pay").post(async (req, res, next) => {
  try {
    let tulbur = [
      {
        ognoo: new Date(),
        turul: "toki",
        dun: req.body.paid_amount,
      },
    ];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var message = "Amjilttai";
    var oldsonMashin;
    var tukhainKholbolt;
    var tukhainObject;
    var tukhainZogsool;
    var success = true;
    var bodsonDun = 0;
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      var query = { tokiNer: { $exists: true } };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            const plateNumber = req.body.plate_number;
            const zogsoolId = zogsool._id;
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
            oldsonMashin = await Uilchluulegch(kholbolt, true).findOne({
              mashiniiDugaar: plateNumber,
              "tuukh.0.zogsooliinId": zogsoolId,
              "tuukh.0.tuluv": { $nin: [-2, -3, -4] },
              updatedAt: { $gt: fiveMinutesAgo },
            });
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
              tukhainKholbolt = kholbolt;
              tukhainZogsool = zogsool;
              tukhainObject = oldsonMashin;
              break;
            }
          }
          if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
        }
        if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
      }
    }
    var butsaakhKhariu = {
      success,
      message,
    };
    if (!tukhainObject) {
      res.send({ success: false, message: "Машины мэдээлэл олдсонгүй!" });
    } else {
      var mashinTurul = "toki"; // default value

      if (!!tukhainObject.turul) {
        mashinTurul = tukhainObject.turul;
      } else if (!!tukhainObject.mashiniiDugaar) {
        try {
          const mashin = await Mashin(tukhainKholbolt).findOne({
            dugaar: tukhainObject.mashiniiDugaar,
            baiguullagiinId: tukhainObject.baiguullagiinId,
            barilgiinId: tukhainObject.barilgiinId,
          });
          if (!!mashin && !!mashin.turul) {
            mashinTurul = mashin.turul;
          }
        } catch (err) { }
      }

      tulbur[0].turul = mashinTurul;

      bodsonDun = await zogsooliinDunAvya(
        tukhainZogsool,
        tukhainObject,
        tukhainKholbolt,
      );
      if (
        tukhainObject &&
        tukhainObject.tuukh &&
        tukhainObject.tuukh.length > 0
      ) {
        if (tukhainObject.tuukh && tukhainObject.tuukh.length > 0)
          if (
            tukhainObject.tuukh[0].tulbur &&
            tukhainObject.tuukh[0].tulbur.length > 0
          ) {
            var tulburDun = tukhainObject.tuukh[0].tulbur?.reduce(
              (a, b) => a + (b.dun || 0),
              0,
            );
            if (tulburDun > 0 && bodsonDun > 0) {
              if (bodsonDun == req.body.paid_amount + tulburDun)
                tukhainObject.tuukh[0].tulbur.push(...tulbur);
              else if (bodsonDun < req.body.paid_amount + tulburDun)
                res.send({ success: false, message: "Төлөлт хийгдсэн байна!" });
            }
          } else tukhainObject.tuukh[0].tulbur = tulbur;

        // Calculate total paid amount (sum of all payments) BEFORE database update
        var totalTulburDun = tukhainObject.tuukh[0].tulbur?.reduce(
          (a, b) => a + (b.dun || 0),
          0,
        );

        var set = {
          "tuukh.$[t].tulbur": tukhainObject.tuukh[0].tulbur,
          tokiId: "toki",
          niitDun: totalTulburDun, // Set niitDun to total paid amount (atomic update)
        };

        if (bodsonDun > 0) {
          var tulburDun = totalTulburDun; // Reuse calculated value
          if (bodsonDun == tulburDun) {
            if (!req.body.manually_open)
              set["garakhTsag"] = new Date(
                new Date().getTime() +
                (tukhainZogsool?.garakhTsag || 30) * 60000,
              );
            if (!!tukhainObject.tuukh[0].garsanKhaalga)
              set["tuukh.$[t].tuluv"] = 1;
          }
        }
        if (
          !!tukhainObject.tuukh[0].tsagiinTuukh?.[0].garsanTsag &&
          tukhainObject.tuukh[0].tsagiinTuukh[0].garsanTsag >
          new Date(Date.now() - 600000)
        )
          //10 * 60 * 1000
          req.body.manually_open = true;

        await Uilchluulegch(tukhainKholbolt).findByIdAndUpdate(
          tukhainObject._id,
          {
            $set: set,
          },
          {
            arrayFilters: [
              {
                "t.zogsooliinId": tukhainZogsool._id,
              },
            ],
          },
        );

        if (!!req.body.manually_open) {
          if (
            !!tukhainZogsool.kamerDavkharAshiglakh &&
            !tukhainObject?.tuukh[0]?.garsanKhaalga
          ) {
            var nemeltZogsool = await Parking(tukhainKholbolt).findOne({
              _id: { $ne: tukhainZogsool._id },
            });
            var garsanObject = await Uilchluulegch(
              tukhainKholbolt,
              true,
            ).findOne({
              mashiniiDugaar: req.body.plate_number,
              "tuukh.zogsooliinId": nemeltZogsool._id.toString(),
              "tuukh.0.tsagiinTuukh.0.garsanKhaalga": {
                $exists: true,
              },
              updatedAt: {
                $gt: new Date(Date.now() - 300000), //5min dotor
              },
              "tuukh.0.tuluv": {
                $ne: -2,
              },
            });
            const io = req.app.get("socketio");
            io.emit(
              `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${garsanObject.tuukh[0].garsanKhaalga}`,
              {
                baiguullagiinId: tukhainObject.baiguullagiinId,
                khaalgaTurul: "garsan",
                turul: "toki",
                mashiniiDugaar: tukhainObject.mashiniiDugaar,
                cameraIP: garsanObject.tuukh[0].garsanKhaalga,
              },
            );
          } else {
            const io = req.app.get("socketio");
            io.emit(
              `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${tukhainObject.tuukh[0].garsanKhaalga}`,
              {
                baiguullagiinId: tukhainObject.baiguullagiinId,
                khaalgaTurul: "garsan",
                turul: "toki",
                mashiniiDugaar: tukhainObject.mashiniiDugaar,
                cameraIP: tukhainObject.tuukh[0].garsanKhaalga,
              },
            );
          }
        }

        // Update in-memory object for response
        tukhainObject.niitDun = totalTulburDun;

        // MOCK PAYMENT: Skip ebarimt/receipt generation
        // In production, this would generate real receipts via ebarimtDuudya
        // For mock, we just return success without generating receipts

        // Calculate time parked for response
        var orsonTsag = tukhainObject.tuukh[0]?.tsagiinTuukh?.[0]?.orsonTsag;
        var garsanTsag = tukhainObject.tuukh[0]?.tsagiinTuukh?.[0]?.garsanTsag;
        var parkedMinutes = 0;
        if (orsonTsag) {
          var endTime = garsanTsag || new Date();
          parkedMinutes = Math.floor((endTime - orsonTsag) / (1000 * 60));
        }

        butsaakhKhariu.success = true;
        butsaakhKhariu.message =
          "Mock payment successful (no receipt generated)";
        butsaakhKhariu.data = {
          plate_number: req.body.plate_number,
          paid_amount: req.body.paid_amount,
          total_paid: totalTulburDun,
          amount_due: bodsonDun,
          remaining_amount: Math.max(0, bodsonDun - totalTulburDun),
          is_fully_paid: bodsonDun == totalTulburDun,
          session_id: tukhainObject._id.toString(),
          payment_details: {
            base_rate: tukhainObject.tuukh[0]?.undsenUne || 0,
            parked_minutes: parkedMinutes,
            parked_hours: (parkedMinutes / 60).toFixed(2),
            orsonTsag: orsonTsag,
            garsanTsag: garsanTsag,
            tuluv: tukhainObject.tuukh[0]?.tuluv || 0,
            garsanKhaalga: tukhainObject.tuukh[0]?.garsanKhaalga || null,
          },
          payments:
            tukhainObject.tuukh[0]?.tulbur?.map((p) => ({
              turul: p.turul,
              dun: p.dun,
              ognoo: p.ognoo,
            })) || [],
          note: "This is a mock payment - no real receipt was generated",
        };
        res.send(butsaakhKhariu);
      }
    }
  } catch (err) {
    next(err);
  }
});

router.route("/v2/pay").post(async (req, res, next) => {
  try {
    let tulbur = [
      {
        ognoo: new Date(),
        turul: "toki",
        dun: req.body.paid_amount,
      },
    ];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var message = "Amjilttai";
    var oldsonMashin;
    var tukhainKholbolt;
    var tukhainObject;
    var tukhainZogsool;
    var success = true;
    var bodsonDun = 0;
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    if (kholboltuud) {
      var query = { tokiNer: { $exists: true } };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            const plateNumber = req.body.plate_number;
            const zogsoolId = zogsool._id;
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
            var queryOne = {
              mashiniiDugaar: plateNumber,
              "tuukh.0.zogsooliinId": zogsoolId,
              "tuukh.0.tuluv": { $nin: [-2, -3, -4] },
              updatedAt: { $gt: fiveMinutesAgo },
            };
            oldsonMashin = await getUilchluulegchfindOne(
              kholbolt,
              zogsool.baiguullagiinId,
              zogsool.barilgiinId,
              queryOne,
            );
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
              tukhainKholbolt = kholbolt;
              tukhainZogsool = zogsool;
              tukhainObject = oldsonMashin;
              break;
            }
          }
          if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
        }
        if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
      }
    }
    var butsaakhKhariu = {
      success,
      message,
    };
    if (!tukhainObject) {
      res.send({ success: false, message: "Машины мэдээлэл олдсонгүй!" });
    } else {
      res.send(butsaakhKhariu);
    }
  } catch (err) {
    next(err);
  }
});

router.route("/pass/pay").post(tokenShalgakh, async (req, res, next) => {
  try {
    let tulbur = [
      {
        ognoo: new Date(),
        turul: "pass",
        dun: req.body.tulukhDun,
      },
    ];
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var message = "Amjilttai";
    var oldsonMashin;
    var tukhainKholbolt;
    var tukhainObject;
    var tukhainZogsool;
    var success = true;
    var bodsonDun = 0;
    if (kholboltuud) {
      for await (const kholbolt of kholboltuud) {
        var zogsooluud = await Parking(kholbolt).find({
          passNer: { $exists: true },
        });
        for await (const zogsool of zogsooluud) {
          if (!!zogsool) {
            oldsonMashin = await Uilchluulegch(kholbolt, true).findOne({
              "tuukh.0.zogsooliinId": zogsool._id,
              mashiniiDugaar: req.body.dugaar,
              $or: [
                {
                  "tuukh.0.tsagiinTuukh.0.garsanTsag": {
                    $gt: new Date(Date.now() - 100000), //1.30sec in dotor
                  },
                },
                {
                  "tuukh.0.tsagiinTuukh.0.garsanTsag": {
                    $exists: false,
                  },
                },
              ],
              "tuukh.0.tuluv": {
                $nin: [-2, -3, -4],
              },
            });
            if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
              tukhainKholbolt = kholbolt;
              tukhainZogsool = zogsool;
              tukhainObject = oldsonMashin;
              break;
            }
          }
          if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
        }
        if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) break;
      }
    }
    var butsaakhKhariu = {
      success,
      message,
    };
    if (!tukhainObject) {
      res.send({ success: false, message: "Машины мэдээлэл олдсонгүй!" });
    } else {
      bodsonDun = await zogsooliinDunAvya(
        tukhainZogsool,
        tukhainObject,
        tukhainKholbolt,
      );
      if (
        tukhainObject &&
        tukhainObject.tuukh &&
        tukhainObject.tuukh.length > 0
      ) {
        if (tukhainObject.tuukh && tukhainObject.tuukh.length > 0)
          if (
            tukhainObject.tuukh[0].tulbur &&
            tukhainObject.tuukh[0].tulbur.length > 0
          )
            tukhainObject.tuukh[0].tulbur.push(...tulbur);
          else tukhainObject.tuukh[0].tulbur = tulbur;
        var set = {
          "tuukh.$[t].tulbur": tukhainObject.tuukh[0].tulbur,
          tokiId: "pass",
        };
        if (bodsonDun > 0) {
          if (bodsonDun == req.body.tulukhDun) {
            set["tuukh.$[t].tuluv"] = 1;
            if (!req.body.manually_open)
              set["garakhTsag"] = new Date(
                new Date().getTime() +
                (tukhainZogsool?.garakhTsag || 30) * 60000,
              );
          }
        }
        await Uilchluulegch(tukhainKholbolt).findByIdAndUpdate(
          tukhainObject._id,
          {
            $set: set,
          },
          {
            arrayFilters: [
              {
                "t.zogsooliinId": tukhainZogsool._id,
              },
            ],
          },
        );
        if (!!req.body.manually_open) {
          if (
            !!tukhainZogsool.kamerDavkharAshiglakh &&
            !tukhainObject?.tuukh[0]?.garsanKhaalga
          ) {
            var nemeltZogsool = await Parking(tukhainKholbolt).findOne({
              _id: { $ne: tukhainZogsool._id },
            });
            var garsanObject = await Uilchluulegch(
              tukhainKholbolt,
              true,
            ).findOne({
              mashiniiDugaar: req.body.plate_number,
              "tuukh.zogsooliinId": nemeltZogsool._id.toString(),
              "tuukh.0.tsagiinTuukh.0.garsanKhaalga": {
                $exists: true,
              },
              updatedAt: {
                $gt: new Date(Date.now() - 300000), //5min dotor
              },
              "tuukh.0.tuluv": {
                $ne: -2,
              },
            });
            const io = req.app.get("socketio");
            io.emit(
              `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${garsanObject.tuukh[0].garsanKhaalga}`,
              {
                baiguullagiinId: tukhainObject.baiguullagiinId,
                khaalgaTurul: "garsan",
                turul: "toki",
                mashiniiDugaar: tukhainObject.mashiniiDugaar,
                cameraIP: garsanObject.tuukh[0].garsanKhaalga,
              },
            );
          } else {
            const io = req.app.get("socketio");
            io.emit(
              `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${tukhainObject.tuukh[0].garsanKhaalga}`,
              {
                baiguullagiinId: tukhainObject.baiguullagiinId,
                khaalgaTurul: "garsan",
                turul: "toki",
                mashiniiDugaar: tukhainObject.mashiniiDugaar,
                cameraIP: tukhainObject.tuukh[0].garsanKhaalga,
              },
            );
          }
        }
        tukhainObject.niitDun = req.body.tulukhDun;
        var baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findById(
          tukhainObject.baiguullagiinId,
        );
        var tuxainSalbar = baiguullaga?.barilguud?.find(
          (e) => e._id.toString() == tukhainObject.barilgiinId,
        )?.tokhirgoo;

        const zogsooliinId = tukhainZogsool?._id || tukhainObject?.tuukh?.[0]?.zogsooliinId;
        const ebConfig = await resolveParkingEbarimtConfig({
          parkingDoc: tukhainZogsool,
          kholbolt: tukhainKholbolt,
          baiguullagiinId: tukhainObject.baiguullagiinId,
          barilgiinId: tukhainObject.barilgiinId,
          zogsooliinId,
          tuxainSalbar,
        });

        var nuatTulukhEsekh = ebConfig.nuatTulukhEsekh;
        if (!!ebConfig.eBarimtShine) {
          var ebarimt = await zogsooloosEbarimtShineUusgye(
            tukhainObject,
            req.body.customerNo,
            req.body.customerTin,
            ebConfig.merchantTin,
            ebConfig.districtCode,
            tukhainKholbolt,
            nuatTulukhEsekh,
          );
          butsaakhMethod = function (d, khariuObject) {
            try {
              if (d?.status != "SUCCESS" && !d.success)
                throw new Error(d.message);
              var ebarimt;
              if (!!ebConfig.eBarimtShine)
                ebarimt = new EbarimtShine(tukhainKholbolt)(d);
              else ebarimt = new Ebarimt(tukhainKholbolt)(d);
              ebarimt.zogsooliinId = tukhainObject._id;
              ebarimt.baiguullagiinId = khariuObject.baiguullagiinId;
              ebarimt.barilgiinId = khariuObject.barilgiinId;
              ebarimt.mashiniiDugaar = khariuObject.mashiniiDugaar;
              if (ebConfig.merchantTin) ebarimt.merchantTin = ebConfig.merchantTin;
              if (ebConfig.districtCode) ebarimt.districtCode = String(ebConfig.districtCode).padStart(4, "0");
              ebarimt.save().catch((err) => {
                if (!res.headersSent && next) next(err);
              });
              var update = {
                ebarimtAvsanEsekh: true,
                ebarimtAvsanDun: ebarimt.cashAmount || ebarimt.totalAmount,
              };
              if (ebarimt.customerNo)
                update = {
                  ...update,
                  ebarimtRegister: ebarimt.customerNo,
                };
              Uilchluulegch(tukhainKholbolt)
                .findByIdAndUpdate(tukhainObject._id, update)
                .then((xariu) => { })
                .catch((err) => {
                  if (!res.headersSent && next) next(err);
                });
              delete d.baiguullagiinId;
              delete d.zogsooliinId;
              delete d.barilgiinId;
              delete d._id;
              butsaakhKhariu.data = d;
              if (!res.headersSent) {
                res.send(butsaakhKhariu);
              }
            } catch (err) {
              if (!res.headersSent && next) next(err);
            }
          };
          ebarimtDuudya(
            ebarimt,
            butsaakhMethod,
            next,
            tuxainSalbar.eBarimtShine,
          );
        } else
          res.send({
            success: true,
            message: "ИБаримт dll холболт хийгдээгүй байна!",
          });
      }
    }
  } catch (err) {
    next(err);
  }
});

router.route("/v1/kioskPay").post(tokenShalgakh, async (req, res, next) => {
  try {
    let tulbur = [];
    if (
      req.body.ajiltniiId == "66384a9061eeda747d01a320" ||
      req.body.ajiltniiId == "6966f429535c9cddf36c9761"
    ) {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Fitness",
            dun: 4000,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Fitness",
            dun: 4000,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else if (req.body.ajiltniiId == "6746b7b1e3a4bd05bbac6880") {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Соёолж Ц/Д",
            dun: 4000,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Соёолж Ц/Д",
            dun: 4000,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else if (req.body.ajiltniiId == "67d92062513ec21e26bdb604") {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Бассэйн",
            dun: 7000,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Бассэйн",
            dun: 7000,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else if (
      req.body.ajiltniiId == "68357e846653c13643908698" &&
      !!req.body.khungulukhTsag &&
      !!req.body.zogsoolUndsenUne
    ) {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Божон/ " + req.body.khungulukhTsag + " цаг",
            dun: req.body.zogsoolUndsenUne * req.body.khungulukhTsag,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Божон/ " + req.body.khungulukhTsag + " цаг",
            dun: req.body.zogsoolUndsenUne * req.body.khungulukhTsag,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else if (
      (req.body.ajiltniiId == "694e6d2d5b0e44bb0cca2945" ||
        req.body.ajiltniiId == "694e260f3f0da03b83ace92b") &&
      !!req.body.khungulukhTsag &&
      !!req.body.zogsoolUndsenUne
    ) {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "ugaalga/ " + req.body.khungulukhTsag + " цаг",
            dun: req.body.zogsoolUndsenUne * req.body.khungulukhTsag,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "ugaalga/ " + req.body.khungulukhTsag + " цаг",
            dun: req.body.zogsoolUndsenUne * req.body.khungulukhTsag,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else if (req.body.barilgiinId === "673d88133987e97992f77c03") {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Хөнгөлөлт",
            dun: 3000,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Хөнгөлөлт",
            dun: 3000,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else if (req.body.ajiltniiId === "68425acd7611dd8da7e7a7d2") {
      if (req.body.paid_amount == 0) {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Хөнгөлөлт",
            dun: req.body.khungulult,
          },
        ];
      } else {
        tulbur = [
          {
            ognoo: new Date(),
            turul: "Хөнгөлөлт",
            dun: req.body.khungulult,
          },
          {
            ognoo: new Date(),
            turul: req.body.turul,
            dun: req.body.paid_amount,
          },
        ];
      }
    } else
      tulbur = [
        {
          ognoo: new Date(),
          turul: req.body.turul,
          dun: req.body.paid_amount,
        },
      ];
    var oldsonMashin;
    var tukhainKholbolt;
    var tukhainObject;
    var tukhainZogsool;
    var bodsonDun = 0;
    const zogsool = req.body.zogsooliinId
      ? await Parking(req.body.tukhainBaaziinKholbolt).findOne({
        _id: req.body.zogsooliinId,
      })
      : await Parking(req.body.tukhainBaaziinKholbolt).findOne({
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        "khaalga.ajiltnuud.id": req.body.ajiltniiId,
      });
    if (!!zogsool) {
      oldsonMashin = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
        true,
      ).findOne({
        _id: req.body.uilchluulegchiinId,
      });
      if (!!oldsonMashin && !!oldsonMashin.mashiniiDugaar) {
        tukhainKholbolt = req.body.tukhainBaaziinKholbolt;
        tukhainZogsool = zogsool;
        tukhainObject = oldsonMashin;
      }
    }
    if (
      !!tukhainObject?.tuukh?.[0].tsagiinTuukh?.[0].garsanTsag &&
      tukhainObject.niitDun > 0
    ) {
      bodsonDun = tukhainObject.niitDun;
    } else
      bodsonDun = await zogsooliinDunAvya(
        tukhainZogsool,
        tukhainObject,
        tukhainKholbolt,
      );
    if (!tukhainObject) {
      res.send({ success: false, message: "Машины мэдээлэл олдсонгүй!" });
    }
    bodsonDun -= tukhainObject.tuukh[0].tulbur.reduce(
      (a, b) => a + (b.dun || 0),
      0,
    );
    if (
      tukhainObject &&
      tukhainObject.tuukh &&
      tukhainObject.tuukh.length > 0
    ) {
      if (tukhainObject.tuukh && tukhainObject.tuukh.length > 0)
        if (
          tukhainObject.tuukh[0].tulbur &&
          tukhainObject.tuukh[0].tulbur.length > 0
        ) {
          if (
            req.body.ajiltniiId == "66384a9061eeda747d01a320" ||
            req.body.ajiltniiId == "6966f429535c9cddf36c9761"
          ) {
            if (tukhainObject.tuukh[0].tulbur.find((x) => x.turul == "Fitness"))
              throw new Error("Хөнгөлөлт оруулсан байна!");
          } else if (req.body.ajiltniiId == "6746b7b1e3a4bd05bbac6880") {
            if (
              tukhainObject.tuukh[0].tulbur.find((x) => x.turul == "Соёолж Ц/Д")
            )
              throw new Error("Хөнгөлөлт оруулсан байна!");
          } else if (req.body.ajiltniiId == "67d92062513ec21e26bdb604") {
            if (tukhainObject.tuukh[0].tulbur.find((x) => x.turul == "Бассэйн"))
              throw new Error("Хөнгөлөлт оруулсан байна!");
          } else if (req.body.ajiltniiId == "68357e846653c13643908698") {
            if (
              tukhainObject.tuukh[0].tulbur.find((x) =>
                x.turul?.includes("Божон"),
              )
            )
              throw new Error("Хөнгөлөлт оруулсан байна!");
          } else if (
            req.body.ajiltniiId == "694e260f3f0da03b83ace92b" ||
            req.body.ajiltniiId == "694e6d2d5b0e44bb0cca2945"
          ) {
            const existingUgaalga = tukhainObject.tuukh[0].tulbur.find((x) =>
              x.turul?.includes("ugaalga"),
            );
            if (existingUgaalga) {
              throw new Error("Угаалга хөнгөлөлт оруулсан байна!");
            }
          } else if (req.body.barilgiinId === "673d88133987e97992f77c03") {
            if (
              tukhainObject.tuukh[0].tulbur.find((x) => x.turul == "Хөнгөлөлт")
            )
              throw new Error("Хөнгөлөлт оруулсан байна!");
          } else if (req.body.ajiltniiId === "68425acd7611dd8da7e7a7d2") {
            if (
              tukhainObject.tuukh[0].tulbur.find((x) =>
                x.turul?.includes("Хөнгөлөлт"),
              )
            )
              throw new Error("Хөнгөлөлт оруулсан байна!");
          } else if (req.body.barilgiinId === "67e0ca757d7ac716ef9c3cc5") {
            if (
              tukhainObject.tuukh[0].tulbur.find(
                (x) => x.turul === req.body.turul,
              )
            )
              throw new Error("Хөнгөлөлт оруулсан байна!");
          }
          tukhainObject.tuukh[0].tulbur.push(...tulbur);
        } else tukhainObject.tuukh[0].tulbur = tulbur;
      var set = {
        "tuukh.$[t].tulbur": tukhainObject.tuukh[0].tulbur,
      };
      if (bodsonDun > 0) {
        if (bodsonDun == req.body.paid_amount) {
          if (!!tukhainObject.tuukh[0]?.tsagiinTuukh[0]?.garsanTsag) {
            set["tuukh.$[t].tuluv"] = 1;
            if (!!tukhainObject.tuukh[0]?.garsanKhaalga) {
              const io = req.app.get("socketio");
              io.emit(
                `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${tukhainObject.tuukh[0].garsanKhaalga}`,
                {
                  baiguullagiinId: tukhainObject.baiguullagiinId,
                  khaalgaTurul: "garsan",
                  mashiniiDugaar: tukhainObject.mashiniiDugaar,
                  cameraIP: tukhainObject.tuukh[0]?.garsanKhaalga,
                },
              );
            }
          }
          set["garakhTsag"] = new Date(
            new Date().getTime() + (tukhainZogsool?.garakhTsag || 30) * 60000,
          );
          set["tuukh.$[t].burtgesenAjiltaniiId"] = req.body.ajiltniiId;
          set["tuukh.$[t].burtgesenAjiltaniiNer"] = req.body.ajiltniiNer;
        }
      }
      if (req.body.turul == "Пос үнэгүй") {
        set = {
          "tuukh.$[t].uneguiGarsan": req.body.uneguiGarsan,
          turul: req.body.turul,
        };
        if (!!tukhainObject.tuukh[0]?.tsagiinTuukh[0]?.garsanTsag) {
          set["tuukh.$[t].tuluv"] = -1;
        }
      }
      await Uilchluulegch(tukhainKholbolt).findByIdAndUpdate(
        tukhainObject._id,
        {
          $set: set,
        },
        {
          arrayFilters: [
            {
              "t.zogsooliinId": tukhainZogsool.gadnaZogsooliinId
                ? tukhainZogsool.gadnaZogsooliinId
                : tukhainZogsool._id,
            },
          ],
        },
      );
      if (req.body.turul == "Пос үнэгүй") {
        const io = req.app.get("socketio");
        io.emit(
          `zogsoolGarahTulsun${tukhainObject.baiguullagiinId}${tukhainObject.tuukh[0].garsanKhaalga}`,
          {
            baiguullagiinId: tukhainObject.baiguullagiinId,
            khaalgaTurul: "garsan",
            mashiniiDugaar: tukhainObject.mashiniiDugaar,
            cameraIP: tukhainObject.tuukh[0]?.garsanKhaalga,
          },
        );
      }
      res.send("Amjilttai");
    }
  } catch (err) {
    if (next) next(err);
  }
});

router
  .route("/v1/kioskEbarimtAvya")
  .post(tokenShalgakh, async (req, res, next) => {
    try {
      var tukhainKholbolt = req.body.tukhainBaaziinKholbolt;
      var tukhainObject = await Uilchluulegch(tukhainKholbolt, true).findById(
        req.body.uilchluulegchiinId,
      );
      if (!!tukhainObject) {
        tukhainObject.niitDun = req.body.paid_amount;
        const { db } = require("zevbackv2");
        var baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findById(
          tukhainObject.baiguullagiinId,
        );
        tuxainSalbar = baiguullaga?.barilguud?.find(
          (e) => e._id.toString() == tukhainObject.barilgiinId,
        )?.tokhirgoo;

        const zogsooliinId = tukhainObject.tuukh?.[0]?.zogsooliinId || tukhainObject.zogsooliinId || req.body.zogsooliinId;
        const ebConfig = await resolveParkingEbarimtConfig({
          kholbolt: tukhainKholbolt,
          baiguullagiinId: tukhainObject.baiguullagiinId,
          barilgiinId: tukhainObject.barilgiinId,
          zogsooliinId,
          tuxainSalbar,
        });

        var nuatTulukhEsekh = ebConfig.nuatTulukhEsekh;
        if (!!ebConfig.eBarimtShine)
          ebarimt = await zogsooloosEbarimtShineUusgye(
            tukhainObject,
            req.body.customerNo,
            req.body.customerTin,
            ebConfig.merchantTin,
            ebConfig.districtCode,
            tukhainKholbolt,
            nuatTulukhEsekh,
          );
        else
          var ebarimt = await zogsooloosEbarimtUusgye(
            tukhainObject,
            req.body.customer_no,
            req.body.individual ? null : "3",
            tukhainKholbolt,
            nuatTulukhEsekh,
          );
        butsaakhMethod = function (d, khariuObject) {
          try {
            if (d?.status != "SUCCESS" && !d.success)
              throw new Error(d.message);
            var ebarimt;
            if (!!ebConfig.eBarimtShine)
              ebarimt = new EbarimtShine(tukhainKholbolt)(d);
            else ebarimt = new Ebarimt(tukhainKholbolt)(d);
            ebarimt.zogsooliinId = tukhainObject._id;
            ebarimt.baiguullagiinId = khariuObject.baiguullagiinId;
            ebarimt.barilgiinId = khariuObject.barilgiinId;
            ebarimt.mashiniiDugaar = khariuObject.mashiniiDugaar;
            if (ebConfig.merchantTin) ebarimt.merchantTin = ebConfig.merchantTin;
            if (ebConfig.districtCode) ebarimt.districtCode = String(ebConfig.districtCode).padStart(4, "0");
            ebarimt.save().catch((err) => {
              if (!res.headersSent && next) next(err);
            });
            var update = {
              ebarimtAvsanEsekh: true,
              ebarimtAvsanDun: ebarimt.cashAmount || ebarimt.totalAmount,
            };
            if (ebarimt.customerNo)
              update = {
                ...update,
                ebarimtRegister: ebarimt.customerNo,
              };
            Uilchluulegch(tukhainKholbolt)
              .findByIdAndUpdate(tukhainObject._id, update)
              .then((xariu) => { })
              .catch((err) => {
                if (!res.headersSent && next) next(err);
              });
            delete d.baiguullagiinId;
            delete d.zogsooliinId;
            delete d.barilgiinId;
            delete d._id;
            var butsaakhKhariu = {
              success: true,
              message: "Amjilttai",
            };
            butsaakhKhariu.data = d;
            if (!res.headersSent) {
              res.send(butsaakhKhariu);
            }
          } catch (err) {
            if (!res.headersSent && next) next(err);
          }
        };
        ebarimtDuudya(ebarimt, butsaakhMethod, next, tuxainSalbar.eBarimtShine);
      } else res.send(null);
    } catch (err) {
      next(err);
    }
  });

router.route("/mashinUpdate").post(tokenShalgakh, async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findOne({
      register: req.body.register,
    });
    var tukhainKholbolt;
    tukhainKholbolt = db.kholboltuud.find(
      (a) => a.baiguullagiinId == baiguullaga._id,
    );
    var orsonTsag = new Date(new Date.getTime() - 15 * 60000);
    Uilchluulegch(tukhainKholbolt).updateOne(
      {
        mashiniiDugaar: req.body.mashiniiDugaar,
        "tuukh.0.tuluv": { $ne: -2 },
        "tuukh.0.tsagiinTuukh.garsanTsag": { $exists: false },
      },
      {
        "tuukh.0.tsagiinTuukh.0.orsonTsag": orsonTsag,
      },
    );
    res.send("Amjilttai");
  } catch (error) {
    next(error);
  }
});

router.route("/mashinUpdate1").post(async (req, res, next) => {
  try {
    res.send("Amjilttai");
  } catch (error) {
    next(error);
  }
});

router.post(
  "/turluurZogsoolIdOruulakh",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var match = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        ebarimtAvsanEsekh: true,
        mashiniiDugaar: { $exists: true },
        "tuukh.tulbur.turul": req.body.turul,
      };
      if (!!req.body.mashiniiDugaar)
        match["mashiniiDugaar"] = req.body.mashiniiDugaar;
      var uilchluulegchuud = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
        true,
      ).find(match);
      var ebarimtuud = [];
      if (uilchluulegchuud?.length > 0) {
        for await (const data of uilchluulegchuud) {
          ebarimtuud = await EbarimtShine(req.body.tukhainBaaziinKholbolt).find(
            {
              baiguullagiinId: req.body.baiguullagiinId,
              barilgiinId: req.body.barilgiinId,
              ustgasanOgnoo: { $exists: false },
              zogsooliinId: data?._id,
            },
          );
          if (ebarimtuud?.length === 0) {
            ebarimtuud = await EbarimtShine(
              req.body.tukhainBaaziinKholbolt,
            ).find({
              baiguullagiinId: req.body.baiguullagiinId,
              barilgiinId: req.body.barilgiinId,
              ustgasanOgnoo: { $exists: false },
              mashiniiDugaar: data?.mashiniiDugaar,
              createdAt: {
                $gte: moment(data.tuukh[0]?.tulbur[0]?.ognoo).format(
                  "YYYY-MM-DD 00:00:00",
                ),
                $lte: moment(data.tuukh[0]?.tulbur[0]?.ognoo).format(
                  "YYYY-MM-DD 23:59:59",
                ),
              },
            });
            if (ebarimtuud?.length > 0) {
              for await (const saveEBarimt of ebarimtuud) {
                saveEBarimt.zogsooliinId = data?._id;
                await saveEBarimt.save().catch((err) => {
                  next(err);
                });
              }
            }
          }
        }
      }
      res.send(ebarimtuud);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/ebarimtAvsanDunOruulakh",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var match = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        mashiniiDugaar: { $exists: true },
        zogsooliinId: { $exists: true },
      };
      var ebarimtuud = await EbarimtShine(req.body.tukhainBaaziinKholbolt).find(
        match,
      );
      if (ebarimtuud?.length > 0) {
        for await (const ebarimt of ebarimtuud) {
          var update = {
            ebarimtAvsanDun: ebarimt.cashAmount || ebarimt.totalAmount,
          };
          Uilchluulegch(req.body.tukhainBaaziinKholbolt)
            .findByIdAndUpdate(ebarimt.zogsooliinId, update)
            .then((xariu) => { })
            .catch((err) => {
              next(err);
            });
        }
      }
      res.send("Амжилттай");
    } catch (err) {
      next(err);
    }
  },
);

router.post("/davkharBarimtZasakh", tokenShalgakh, async (req, res, next) => {
  try {
    var match = {
      baiguullagiinId: req.body.baiguullagiinId,
      barilgiinId: req.body.barilgiinId,
      mashiniiDugaar: { $exists: true },
      "tuukh.tulbur": { $size: req.body.count },
      "tuukh.tulbur.turul": req.body.turul,
    };
    if (!!req.body.mashiniiDugaar)
      match["mashiniiDugaar"] = req.body.mashiniiDugaar;
    var uilchluulegchuud = await Uilchluulegch(
      req.body.tukhainBaaziinKholbolt,
      true,
    ).find(match);
    if (uilchluulegchuud?.length > 0) {
      for await (const data of uilchluulegchuud) {
        var filteredData = data.tuukh[0]?.tulbur?.filter(
          (a) => a.turul === req.body.turul,
        );
        if (filteredData?.length === req.body.count) {
          await Uilchluulegch(req.body.tukhainBaaziinKholbolt).updateOne(
            { _id: data._id },
            {
              "tuukh.0.tulbur": [filteredData[0]],
            },
          );
        }
      }
    }
    res.send("Амжилттай");
  } catch (err) {
    next(err);
  }
});

router.post(
  "/niitZurchilteiMashinOlokh",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var query = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        gadnaZogsooliinId: { $exists: false },
        zurchulMsgeerSanuulakh: true,
      };
      var zogsool = await Parking(req.body.tukhainBaaziinKholbolt).findOne(
        query,
      );
      if (zogsool?.zurchulMsgeerSanuulakh) {
        const zurchilteiUilchluulegch = await Uilchluulegch(
          req.body.tukhainBaaziinKholbolt,
          true,
        ).find({
          baiguullagiinId: zogsool?.baiguullagiinId,
          barilgiinId: zogsool.barilgiinId,
          "tuukh.zogsooliinId": zogsool?._id.toString(),
          "tuukh.tulbur": [],
          "tuukh.tsagiinTuukh.garsanTsag": { $exists: true },
          "tuukh.garsanKhaalga": { $exists: true },
          niitDun: { $gt: zogsool?.tulburiinLimitDun || 0 },
        });
        if (zurchilteiUilchluulegch?.length > 0) {
          for await (const zurchil of zurchilteiUilchluulegch) {
            const zurchilteiData = await ZurchilteiMashin(
              req.body.tukhainBaaziinKholbolt,
            ).findOne({
              baiguullagiinId: zurchil?.baiguullagiinId,
              barilgiinId: zurchil?.barilgiinId,
              uilchluulegchiinId: zurchil?._id.toString(),
              zogsooliinId: zurchil?.tuukh[0]?.zogsooliinId,
              mashiniiDugaar: zurchil?.mashiniiDugaar,
            });
            if (!zurchilteiData) {
              const zurchilModel = new ZurchilteiMashin(
                req.body.tukhainBaaziinKholbolt,
              )();
              zurchilModel.baiguullagiinId = zurchil?.baiguullagiinId;
              zurchilModel.barilgiinId = zurchil?.barilgiinId;
              zurchilModel.uilchluulegchiinId = zurchil?._id.toString();
              zurchilModel.mashiniiDugaar = zurchil?.mashiniiDugaar;
              zurchilModel.zogsooliinId = zurchil?.tuukh[0]?.zogsooliinId;
              zurchilModel.niitKhugatsaa = zurchil?.niitKhugatsaa;
              zurchilModel.orsonKhaalga = zurchil?.tuukh[0].orsonKhaalga;
              zurchilModel.garsanKhaalga = zurchil?.tuukh[0].garsanKhaalga;
              zurchilModel.orsonTsag =
                zurchil?.tuukh[0].tsagiinTuukh[0].orsonTsag;
              zurchilModel.garsanTsag =
                zurchil?.tuukh[0].tsagiinTuukh[0].garsanTsag;
              zurchilModel.niitDun = zurchil?.niitDun;
              zurchilModel.turul = zurchil?.turul;
              zurchilModel.tuluv = 0;
              zurchilModel.save();
            }
          }
        }
      }
      return res.send("Amjilttai");
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/zurchilteiMashinMsgilgeekh",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var query = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        gadnaZogsooliinId: { $exists: false },
        zurchulMsgeerSanuulakh: true,
      };
      var zogsool = await Parking(req.body.tukhainBaaziinKholbolt).findOne(
        query,
      );
      var msgnuud = [];
      if (!!zogsool && zogsool?.zurchilMsgilgeekhDugaar?.length > 0) {
        var match = {
          baiguullagiinId: req.body.baiguullagiinId,
          barilgiinId: req.body.barilgiinId,
          zogsooliinId: zogsool?._id?.toString(),
          mashiniiDugaar: req.body.mashiniiDugaar,
          tuluv: { $ne: 1 },
        };
        var query = [
          {
            $match: match,
          },
          {
            $group: {
              _id: "$mashiniiDugaar",
              dun: {
                $sum: "$niitDun",
              },
            },
          },
        ];
        var zurchiluud = await ZurchilteiMashin(
          req.body.tukhainBaaziinKholbolt,
        ).aggregate(query);
        if (zurchiluud?.length > 0) {
          for await (const dugaar of zogsool?.zurchilMsgilgeekhDugaar) {
            var msg = new MsgTuukh(req.body.tukhainBaaziinKholbolt)();
            msg.baiguullagiinId = req.body.baiguullagiinId;
            msg.barilgiinId = req.body.barilgiinId;
            msg.mashiniiDugaar = zurchiluud[0]._id;
            msg.dugaar = dugaar;
            msg.turul = "zurchil";
            msg.msg =
              formatNumber(zurchiluud[0].dun, 0) +
              " zurchiltei " +
              (zurchiluud[0]._id || "") +
              " dugaartai mashin newterlee";
            msg.save();
            msgnuud.push({ to: dugaar, text: msg.msg });
          }
        }
        if (msgnuud?.length > 0) {
          var msgIlgeekhKey = "6aa0a8979c469149c507aa7f3d196656";
          var msgIlgeekhDugaar = "72002032";
          msgIlgeeye(
            msgnuud,
            msgIlgeekhKey,
            msgIlgeekhDugaar,
            [],
            0,
            req.body.tukhainBaaziinKholbolt,
            req.body.baiguullagiinId,
          );
        }
      }
      return res.send(msgnuud);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/zurchiluudTulsunBolgoy",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      await ZurchilteiMashin(req.body.tukhainBaaziinKholbolt).updateMany(
        { _id: { $in: req.body.utguud } },
        {
          $set: {
            tuluv: 1,
            tailbar: req.body.shaltgaan,
          },
        },
      );
      res.send("Amjilttai");
    } catch (err) {
      next(err);
    }
  },
);

function formatNumber(num, fixed = 2) {
  if (num === undefined || num === null || num === "")
    return formatNumber("0.00", fixed);
  var fixedNum = parseFloat(num).toFixed(fixed).toString();
  var numSplit = fixedNum.split(".");
  if (numSplit === null || numSplit.length === 0) {
    return formatNumber("0.00", fixed);
  }
  var firstFormatNum = numSplit[0]
    .toString()
    .replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1,");
  if (lodash.isNaN(firstFormatNum)) firstFormatNum = "0";
  if (fixed === 0) return firstFormatNum;
  return firstFormatNum + "." + numSplit[1];
}

router.post(
  "/zogsooliinTuluuguiMashiniiTailanAvya",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var match = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: !!req.body.barilgiinId
          ? req.body.barilgiinId
          : { $exists: true },
        mashiniiDugaar: !!req.body.searchUtga
          ? { $regex: req.body.searchUtga, $options: "i" }
          : { $exists: true },
        tuluv: 0,
        createdAt: {
          $lte: new Date(moment(req.body.ognoo).format("YYYY-MM-DD 23:59:59")),
        },
      };
      var query = [
        {
          $match: match,
        },
        {
          $group: {
            _id: "$mashiniiDugaar",
            dun: {
              $sum: "$niitDun",
            },
            too: {
              $sum: 1,
            },
          },
        },
      ];
      var tailan = await ZurchilteiMashin(
        req.body.tukhainBaaziinKholbolt,
      ).aggregate(query);
      res.send(tailan);
    } catch (err) {
      next(err);
    }
  },
);

router.get("/notTokiParking", async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    var result = [];
    if (kholboltuud) {
      var query = { tokiNer: { $exists: false } };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findById(
          kholbolt.baiguullagiinId,
        );
        var zogsooluud = await getParkingFind(
          kholbolt,
          kholbolt.baiguullagiinId,
          query,
        );
        if (zogsooluud?.length > 0)
          result.push({ ner: baiguullaga.ner, register: baiguullaga.register });
      }
    }
    res.send(result);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/dotorZogsoolDavhkardsanMashin",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var match = {
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        tuukh: { $size: req.body.size },
        "tuukh.zogsooliinId": req.body.zogsooliinId,
        "tuukh.orsonKhaalga": req.body.cameraIP,
        "tuukh.tsagiinTuukh.garsanTsag": { $exists: true },
      };
      if (req.body.mashiniiDugaar)
        match["mashiniiDugaar"] = req.body.mashiniiDugaar;
      var mashinuud = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
        true,
      ).find(match);
      var result = [];
      for await (const data of mashinuud) {
        var tuukh = data.tuukh?.filter(
          (e) => e.orsonKhaalga === req.body.cameraIPGadna,
        );
        var filtered = data.tuukh?.filter(
          (e) => e.orsonKhaalga === req.body.cameraIP,
        );
        tuukh.push(filtered[0]);
        data.tuukh = tuukh;
        await Uilchluulegch(req.body.tukhainBaaziinKholbolt).findByIdAndUpdate(
          data._id,
          {
            $set: {
              tuukh: tuukh,
            },
          },
        );
        result.push(data);
      }
      res.send(result);
    } catch (err) {
      next(err);
    }
  },
);
router.post("/zochinAjiltaniiIdTseverlekh", async (req, res, next) => {
  try {
    const { db } = require("zevbackv2");
    var kholboltuud = db.kholboltuud;
    var localEsekh = !!req.body.baiguullagiinId;
    if (localEsekh) {
      kholboltuud = kholboltuud.filter(
        (a) => a.baiguullagiinId == req.body.baiguullagiinId,
      );
    }
    var result = [];
    if (kholboltuud) {
      var query = { "tuukh.burtgesenAjiltaniiId": "zochin" };
      if (!!req.body.baiguullagiinId)
        query["baiguullagiinId"] = req.body.baiguullagiinId;
      for await (const kholbolt of kholboltuud) {
        var mashinuud = await Uilchluulegch(kholbolt, true).find(query);
        if (mashinuud?.length > 0) {
          for await (const data of mashinuud) {
            await Uilchluulegch(kholbolt).findByIdAndUpdate(data._id, {
              $unset: {
                "tuukh.0.burtgesenAjiltaniiId": 1,
              },
            });
            result.push(data);
          }
        }
      }
    }
    res.send(result);
  } catch (err) {
    next(err);
  }
});

router.post("/mashiniiDugaarZasakh", tokenShalgakh, async (req, res, next) => {
  try {
    var uilchluulegch = await Uilchluulegch(
      req.body.tukhainBaaziinKholbolt,
      true,
    )
      .findOne({
        baiguullagiinId: req.body.baiguullagiinId,
        barilgiinId: req.body.barilgiinId,
        mashiniiDugaar: req.body.mashiniiDugaar,
        "tuukh.garsanKhaalga": { $exists: false },
        "tuukh.0.tsagiinTuukh.0.garsanTsag": { $exists: false },
        "tuukh.0.tuluv": { $ne: -2 },
      })
      .sort({ createdAt: -1 })
      .limit(1);
    if (!!uilchluulegch && !!uilchluulegch?._id && !!req.body.mashin) {
      await Uilchluulegch(req.body.tukhainBaaziinKholbolt).findByIdAndUpdate(
        uilchluulegch?._id.toString(),
        {
          $set: {
            turul: req.body.mashin?.turul,
            mashin: req.body.mashin,
          },
        },
      );
      res.send("Amjilttai");
    } else res.send("Amjiltgui");
  } catch (error) {
    if (next) next(error);
  }
});

router.post(
  "/mashiniiDugaarZaiArilgakh",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      var mashinuud = await Mashin(req.body.tukhainBaaziinKholbolt).find({
        baiguullagiinId: req.body.baiguullagiinId,
      });
      if (mashinuud?.length > 0) {
        for await (const mashin of mashinuud) {
          await Mashin(req.body.tukhainBaaziinKholbolt).findByIdAndUpdate(
            mashin?._id.toString(),
            {
              $set: {
                dugaar: mashin.dugaar?.trim().replace(/\s/g, ""),
              },
            },
          );
        }
      }
      // var uilchluulegchuud = await Uilchluulegch(
      //   req.body.tukhainBaaziinKholbolt
      // ).find({
      //   baiguullagiinId: req.body.baiguullagiinId,
      // });
      // if (uilchluulegchuud?.length > 0) {
      //   for await (const data of uilchluulegchuud) {
      //     await Uilchluulegch(
      //       req.body.tukhainBaaziinKholbolt
      //     ).findByIdAndUpdate(data?._id.toString(), {
      //       $set: {
      //         dugaar: data.mashiniiDugaar?.trim().replace(/\s/g, ""),
      //       },
      //     });
      //   }
      // }
      res.send("Амжилттай");
    } catch (error) {
      if (next) next(error);
    }
  },
);

router.post(
  "/zogsoolUilchluulegchFast",
  tokenShalgakh,
  async (req, res, next) => {
    try {
      const {
        baiguullagiinId,
        barilgiinId,
        matchWithGate,
        matchWithoutGate,
        khuudasniiDugaar = 1,
        khuudasniiKhemjee = 10,
        order = { "tuukh.0.tsagiinTuukh.garsanTsag": -1 },
      } = req.body;

      // $or filter-г нэгтгэх
      const orFilter = [];
      if (matchWithGate) orFilter.push(matchWithGate);
      if (matchWithoutGate) orFilter.push(matchWithoutGate);

      // MongoDB query
      const result = await Uilchluulegch(req.body.tukhainBaaziinKholbolt)
        .find({
          baiguullagiinId,
          barilgiinId,
          $or: orFilter.length > 0 ? orFilter : [{}],
        })
        .sort(order)
        .skip((khuudasniiDugaar - 1) * khuudasniiKhemjee)
        .limit(khuudasniiKhemjee);

      // Хүссэн тоогоор count авах
      const total = await Uilchluulegch(
        req.body.tukhainBaaziinKholbolt,
      ).countDocuments({
        baiguullagiinId,
        barilgiinId,
        $or: orFilter.length > 0 ? orFilter : [{}],
      });
      res.json({ data: result, total });
    } catch (err) {
      if (next) next(err);
      res.status(500).json({ error: "Алдаа гарлаа" });
    }
  },
);

// ─── Manual e-barimt from camera page ────────────────────────────────────────
/** Хөнгөлөлт/буцаалтыг тооцохгүй, БОДИТ төлсөн дүн — и-баримт үүнээр гарна */
/**
 * Зогсоолын төлбөрийн мөр хөнгөлөлт (бодит мөнгө биш) эсэх. Тохиргоонд
 * нэрлэсэн «Хөнгөлөлт/ 24 цаг» болон хамтрагчийн хөнгөлөлтүүдийг ч хамарна.
 * Вэбийн камер кассын `khungulultTurulEsekh`-тэй ижил байх ёстой.
 */
function zogsooliinKhungulultEsekh(turul) {
  const t = String(turul || "").trim();
  if (!t) return false;
  const l = t.toLowerCase();
  return (
    l === "khungulult" ||
    l === "discount" ||
    l === "khariult" ||
    l.includes("хөнгөлөлт") ||
    t.includes("Божон") ||
    t === "Соёолж Ц/Д" ||
    t === "Fitness" ||
    l.includes("ugaalga")
  );
}
function zogsooliinTulsunDun(obj) {
  const raw = obj?.tuukh?.[0]?.tulbur;
  const tulbur = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const sum = tulbur.reduce(
    (s, t) => s + (Number(t?.dun) > 0 && !zogsooliinKhungulultEsekh(t?.turul) ? Number(t.dun) : 0),
    0,
  );
  if (sum > 0) return sum;
  if (Number(obj?.tuukh?.[0]?.tulsunDun) > 0) return Number(obj.tuukh[0].tulsunDun);
  if (Number(obj?.tulsunDun) > 0) return Number(obj.tulsunDun);
  if (Number(obj?.niitDun) > 0 && obj?.tuukh?.[0]?.tuluv === 1) return Number(obj.niitDun);
  return 0;
}

router.post("/ebarimtShivye", tokenShalgakh, async (req, res, next) => {
  try {
    const { id, type, register } = req.body;
    if (!id) return res.status(400).json({ error: "id заавал оруулна" });

    let tukhainKholbolt = req.body.tukhainBaaziinKholbolt || req.kholbolt;
    if (!tukhainKholbolt && (req.body.baiguullagiinId || req.query?.baiguullagiinId)) {
      const bId = req.body.baiguullagiinId || req.query?.baiguullagiinId;
      tukhainKholbolt = db.kholboltuud.find((a) => String(a.baiguullagiinId) === String(bId));
    }
    if (!tukhainKholbolt && Array.isArray(db.kholboltuud)) {
      for (const k of db.kholboltuud) {
        try {
          const found = await Uilchluulegch(k).findById(id).lean();
          if (found) {
            tukhainKholbolt = k;
            break;
          }
        } catch (_) { }
      }
    }

    if (!tukhainKholbolt) {
      return res.status(400).json({ error: "Байгууллагын холболт олдсонгүй" });
    }

    const tukhainObject = await Uilchluulegch(tukhainKholbolt).findById(id).lean();
    if (!tukhainObject) return res.status(404).json({ error: "Бүртгэл олдсонгүй" });

    // Бүрэн хөнгөлсөн (төлсөн дүн 0) машинд и-баримт гаргахгүй. Өмнө нь
    // `niitDun`-ээр (хөнгөлөлт хасаагүй) гаргадаг байв.
    const tulsunDun = zogsooliinTulsunDun(tukhainObject);
    if (tulsunDun <= 0) {
      return res.status(400).json({ error: "Төлсөн дүн 0₮ — и-баримт үүсэхгүй" });
    }
    tukhainObject.niitDun = tulsunDun;

    const baiguullagiinId = tukhainObject.baiguullagiinId || req.body.baiguullagiinId;
    const barilgiinId = tukhainObject.barilgiinId || req.body.barilgiinId;
    const zogsooliinId = tukhainObject.tuukh?.[0]?.zogsooliinId || tukhainObject.zogsooliinId || req.body.zogsooliinId;

    const baiguullaga = await Baiguullaga(db.erunkhiiKholbolt).findById(baiguullagiinId);
    const tuxainSalbar = baiguullaga?.barilguud?.find(
      (e) => e._id.toString() === String(barilgiinId)
    )?.tokhirgoo;

    const ebConfig = await resolveParkingEbarimtConfig({
      kholbolt: tukhainKholbolt,
      baiguullagiinId,
      barilgiinId,
      zogsooliinId,
      tuxainSalbar,
    });

    console.log("[ebarimtShivye] barilgiinId:", barilgiinId, "merchantTin:", ebConfig.merchantTin, "isDedicated:", ebConfig.isDedicated);

    if (!ebConfig.merchantTin) {
      return res.status(400).json({ error: "И-Баримт тохиргоо хийгдээгүй байна (merchantTin олдсонгүй)" });
    }

    const nuatTulukhEsekh = ebConfig.nuatTulukhEsekh;
    // type "3" = Байгууллага (B2B) has customerTin; type "1" = Хувь хүн (B2C) has customerNo
    const isB2B = type === "3" || type === "B2B_RECEIPT";
    const customerTin = isB2B ? (register || "") : "";
    const customerNo = !isB2B ? (register || "") : "";

    const districtCode = ebConfig.districtCode;
    console.log("[ebarimtShivye] resolved districtCode:", districtCode);

    const ebarimt = await zogsooloosEbarimtShineUusgye(
      tukhainObject,
      customerNo,
      customerTin,
      ebConfig.merchantTin,
      districtCode,
      tukhainKholbolt,
      nuatTulukhEsekh
    );

    // per-org or per-parking ebarimt server URL (optional — falls back to EBARIMTSHINE_IP env var)
    const orgEbarimtUrl = ebConfig.ebarimtShineUrl || null;
    console.log("[ebarimtShivye] orgEbarimtUrl:", orgEbarimtUrl || "(using env EBARIMTSHINE_IP)");

    ebarimtDuudya(
      ebarimt,
      async (d) => {
        try {
          if (d?.status !== "SUCCESS" && !d?.success) {
            return res.status(500).json({ error: d?.message || "И-Баримт үүсгэхэд алдаа гарлаа" });
          }

          const saved = new EbarimtShine(tukhainKholbolt)(d);
          saved.zogsooliinId = tukhainObject._id;
          saved.baiguullagiinId = tukhainObject.baiguullagiinId;
          saved.barilgiinId = tukhainObject.barilgiinId;
          saved.mashiniiDugaar = tukhainObject.mashiniiDugaar;
          if (ebConfig.merchantTin) saved.merchantTin = ebConfig.merchantTin;
          if (districtCode) saved.districtCode = String(districtCode).padStart(4, "0");
          if (d.qrData) saved.qrData = d.qrData;
          if (d.lottery) saved.lottery = d.lottery;
          if (d.id) saved.receiptId = d.id;
          await saved.save().catch((err) => console.error("[EBARIMT] save error:", err.message));

          const ebId = d.id || d.receiptId || d.lottery || "";
          const updatedVehicle = await Uilchluulegch(tukhainKholbolt).findByIdAndUpdate(
            tukhainObject._id,
            {
              ebarimtAvsanEsekh: true,
              ebarimtAvsanDun: Number(d.totalAmount) || tulsunDun,
              ...(customerNo ? { ebarimtRegister: customerNo } : {}),
              ...(customerTin ? { ebarimtRegister: customerTin } : {}),
              ...(ebId ? { ebarimtId: ebId, ebarimtDugaar: ebId, lottery: d.lottery } : {}),
              ...(ebId
                ? {
                  "tuukh.0.ebarimtId": ebId,
                  "tuukh.0.ebarimtDugaar": ebId,
                  "tuukh.0.lottery": d.lottery,
                }
                : {}),
            },
            { new: true }
          ).catch(() => null);

          // Касс болон жагсаалт руу шинэчлэгдсэн и-баримттай өгөгдлийг илгээнэ
          const io = req.app.get("socketio");
          if (io && updatedVehicle) {
            io.emit(`zogsool${tukhainObject.baiguullagiinId}`, updatedVehicle);
            io.emit(`parkingEntry/${tukhainObject.baiguullagiinId}`, {
              uilchluulegch: updatedVehicle,
            });
          }

          if (customerNo && d.qrData) {
            autoApproveQr(customerNo, d.qrData, tukhainObject.baiguullagiinId, tukhainKholbolt).catch(() => { });
          }

          res.json({ success: true, qrData: d.qrData, lottery: d.lottery, receiptId: d.id, ...d });
        } catch (err) {
          next(err);
        }
      },
      next,
      true,
      tukhainObject.baiguullagiinId,
      orgEbarimtUrl
    );
  } catch (err) {
    next(err);
  }
});

module.exports = router;
