// node --test tests/unit/tulultTaniya.test.js
// Банкны тулалт (cron-оор минут тутам ажилладаг tulbur.tulultTaniya):
//   • дансаар DB-г batch-аар уншдаг (гүйлгээ бүрт findOne/find хийдэггүй)
//   • тааруулах дүрэм (тоот, утас, давхардал, зарлага) өмнөхөөрөө
// Бааз, guilgeeService, zevbackv2-г бүрэн орлуулна; гадаад үйлчилгээ дуудахгүй.
const test = require("node:test");
const assert = require("node:assert");
const Module = require("node:module");
const path = require("node:path");

const ORG = "org1";
let tuluv; // тест бүрийн өгөгдөл + дуудлагын бүртгэл

function shineTuluv() {
  return {
    dansnuud: [{ dugaar: "5000", bank: "khanbank", baiguullagiinId: ORG }],
    guilgeenuud: [],
    burtgel: [], // guilgeeAvlaguud мөрүүд
    gereenuud: [],
    toolol: { guilgeeAvlaguudFind: 0, gereeFind: 0, bankFind: 0 },
    tulult: [], // recordPayment-ийн өгөгдөл
    kholbolt: [], // bankniiGuilgee findByIdAndUpdate
    gereeFilter: null,
  };
}

// find(...).select(...).lean() хэлбэрийн хялбар query
function query(urDun) {
  const q = {
    select: () => q,
    lean: () => Promise.resolve(urDun()),
  };
  return q;
}

const orluulga = {
  "express-async-handler": (fn) => fn,
  lodash: {},
  zevbackv2: { Dans: () => ({ find: () => query(() => tuluv.dansnuud) }) },
  "../models/baiguullaga": () => ({}),
  "../models/bankniiGuilgee": () => ({
    find: () => {
      tuluv.toolol.bankFind++;
      return query(() => tuluv.guilgeenuud);
    },
    findByIdAndUpdate: async (id, update) => tuluv.kholbolt.push({ id, update }),
  }),
  "../models/guilgeeAvlaguud": () => ({
    find: (filter) => {
      tuluv.toolol.guilgeeAvlaguudFind++;
      const idnuud = filter.bankniiGuilgeeId.$in;
      return query(() => tuluv.burtgel.filter((m) => idnuud.includes(m.bankniiGuilgeeId)));
    },
  }),
  "../models/geree": () => ({
    find: (filter) => {
      tuluv.toolol.gereeFind++;
      tuluv.gereeFilter = filter;
      return query(() =>
        tuluv.gereenuud.filter(
          (g) => filter.toot.$in.includes(g.toot) && !filter.tuluv.$nin.includes(g.tuluv),
        ),
      );
    },
  }),
  "../services/guilgeeService": {
    recordPayment: async (kholbolt, data) => tuluv.tulult.push(data),
  },
};

const ugAchaal = Module._load;
Module._load = function (request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(orluulga, request)) return orluulga[request];
  return ugAchaal.call(this, request, parent, isMain);
};
const { tulultTaniya } = require(path.join(__dirname, "../../controller/tulbur"));

function duudya() {
  return new Promise((resolve) => {
    const res = {
      status() { return this; },
      json(j) { resolve({ json: j, err: null }); return this; },
    };
    tulultTaniya(
      { body: { tukhainBaaziinKholbolt: {}, baiguullagiinId: ORG } },
      res,
      (err) => resolve({ json: null, err }),
    );
  });
}

test.beforeEach(() => {
  tuluv = shineTuluv();
});

test("олон гүйлгээг дансаар нэг batch query-гээр тааруулна", async () => {
  tuluv.guilgeenuud = [
    { _id: "g1", bank: "khanbank", amount: 50000, description: "147тоот" },
    { _id: "g2", bank: "khanbank", amount: 30000, description: "ТООТ12 төлбөр" },
    { _id: "g3", bank: "khanbank", amount: 10000, description: "тоотгүй гүйлгээ" },
    { _id: "g4", bank: "khanbank", amount: 20000, description: "999 тоот" }, // гэрээгүй
  ];
  tuluv.gereenuud = [
    { _id: "geree147", toot: "147", tuluv: "Идэвхтэй", gereeniiDugaar: "G-147" },
    { _id: "geree12", toot: "12", tuluv: "Идэвхтэй", gereeniiDugaar: "G-12" },
  ];

  const { json, err } = await duudya();
  assert.strictEqual(err, null);
  assert.strictEqual(json.tulultBolsonToo, 2);
  assert.deepStrictEqual(
    tuluv.tulult.map((t) => [t.bankniiGuilgeeId, t.gereeniiId, t.dun]),
    [["g1", "geree147", -50000], ["g2", "geree12", -30000]],
  );
  // Гүйлгээ бүрт биш — дансаар нэг удаа
  assert.strictEqual(tuluv.toolol.guilgeeAvlaguudFind, 1);
  assert.strictEqual(tuluv.toolol.gereeFind, 1);
  // Тоот танигдаагүй g3, гэрээгүй g4 холбогдохгүй
  assert.deepStrictEqual(tuluv.kholbolt.map((k) => k.id), ["g1", "g2"]);
});

test("журналд аль хэдийн байгаа гүйлгээг дахин бүртгэхгүй, зөвхөн холбоно", async () => {
  tuluv.guilgeenuud = [{ _id: "g1", bank: "khanbank", amount: 50000, description: "147тоот" }];
  tuluv.burtgel = [{ _id: "l1", bankniiGuilgeeId: "g1", gereeniiId: "gereeX" }];

  const { json } = await duudya();
  assert.strictEqual(json.tulultBolsonToo, 0);
  assert.strictEqual(tuluv.tulult.length, 0);
  assert.strictEqual(tuluv.toolol.gereeFind, 0); // шинэ гүйлгээгүй үед гэрээ уншихгүй
  assert.deepStrictEqual(tuluv.kholbolt, [
    { id: "g1", update: { $addToSet: { kholbosonTalbainId: "gereeX" } } },
  ]);
});

test("нэг тоотод олон гэрээ байвал утсаар нарийсгана, тэгээд сүүлд шинэчлэгдснийг авна", async () => {
  tuluv.guilgeenuud = [
    { _id: "g1", bank: "khanbank", amount: 1000, description: "05 тоот 99112233" },
    { _id: "g2", bank: "khanbank", amount: 2000, description: "5 тоот" },
  ];
  tuluv.gereenuud = [
    { _id: "a", toot: "5", tuluv: "Идэвхтэй", utas: ["88001122"], updatedAt: new Date("2026-01-02") },
    { _id: "b", toot: "05", tuluv: "Идэвхтэй", utas: ["99112233"], updatedAt: new Date("2026-01-01") },
    { _id: "c", toot: "5", tuluv: "Цуцалсан", utas: ["99112233"], updatedAt: new Date("2026-02-01") },
    { _id: "d", toot: "5", tuluv: "Идэвхтэй", utas: [], updatedAt: new Date("2026-03-01") },
  ];

  await duudya();
  // "05" ба String(Number("05")) = "5" хоёулаа хайгдана
  assert.deepStrictEqual([...tuluv.gereeFilter.toot.$in].sort(), ["05", "5"]);
  assert.deepStrictEqual(
    tuluv.tulult.map((t) => [t.bankniiGuilgeeId, t.gereeniiId]),
    // g1: a,b,d → утсаар b;  g2: a,d (утасгүй) → хамгийн сүүлд шинэчлэгдсэн d
    [["g1", "b"], ["g2", "d"]],
  );
});

test("Голомтын зарлага болон дүнгүй гүйлгээг алгасна", async () => {
  tuluv.dansnuud = [{ dugaar: "6000", bank: "golomt", baiguullagiinId: ORG }];
  tuluv.guilgeenuud = [
    { _id: "g1", bank: "golomt", drOrCr: "Debit", tranAmount: 5000, description: "147тоот" },
    { _id: "g2", bank: "golomt", drOrCr: "Credit", tranAmount: 0, description: "147тоот" },
    { _id: "g3", bank: "golomt", drOrCr: "Credit", tranAmount: 7000, description: "147тоот" },
  ];
  tuluv.gereenuud = [{ _id: "geree147", toot: "147", tuluv: "Идэвхтэй" }];

  const { json } = await duudya();
  assert.strictEqual(json.tulultBolsonToo, 1);
  assert.deepStrictEqual(tuluv.tulult.map((t) => [t.bankniiGuilgeeId, t.dun]), [["g3", -7000]]);
});
