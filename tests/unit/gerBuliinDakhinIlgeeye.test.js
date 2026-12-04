// node --test tests/unit/gerBuliinDakhinIlgeeye.test.js
// POST /gerBuliinGishuunDakhinIlgeeye — `kholbolt is not defined` алдааны regression.
// Бааз, SMS, zevbackv2-г бүрэн орлуулна; гадаад үйлчилгээ дуудахгүй.
const test = require("node:test");
const assert = require("node:assert");
const Module = require("node:module");
const path = require("node:path");

const UNDSEN = { _id: "undsen1", baiguullagiinId: "org1", ner: "Бат", utas: "99112233" };
const KHOLBOLT = { baiguullagiinId: "org1" };

const duudlaga = { msg: [], kodKholbolt: null };
let urilga = null;

class Aldaa extends Error {}

const orluulga = {
  "express-async-handler": (fn) => fn,
  zevbackv2: { db: { erunkhiiKholbolt: {}, kholboltuud: [KHOLBOLT] } },
  "../models/orshinSuugch": () => ({ findById: async () => UNDSEN }),
  "../models/gerBuliinUrilga": () => ({ findOne: async () => urilga }),
  "../models/batalgaajuulahCode": (k) => ({
    batalgaajuulkhCodeUusgeye: async () => {
      duudlaga.kodKholbolt = k;
      return { code: 1234 };
    },
  }),
  "../models/geree": () => ({}),
  "../components/aldaa": Aldaa,
  "../utils/baiguullagiinTokhirgoo": { gerBuliinGishuunZovshoorokhEsekh: () => true },
  "./orshinSuugch": { msgIlgeeye: (...args) => duudlaga.msg.push(args) },
  "../utils/gerBuliinGishuun": {},
};

const ugAchaal = Module._load;
Module._load = function (request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(orluulga, request)) return orluulga[request];
  return ugAchaal.call(this, request, parent, isMain);
};
// Controller нь `zevbackv2`-г функц дотроо require хийдэг тул орлуулгыг
// тестийн туршид идэвхтэй үлдээнэ.
const controller = require(path.join(__dirname, "../../controller/gerBuliinGishuun"));

function duudya(body) {
  return new Promise((resolve) => {
    const res = {
      statusCode: null,
      status(s) { this.statusCode = s; return this; },
      json(j) { resolve({ res: this, json: j, err: null }); return this; },
    };
    controller.gishuunDakhinIlgeeye(
      { body: { nevtersenAjiltniiToken: { id: "undsen1" }, ...body } },
      res,
      (err) => resolve({ res, json: null, err }),
    );
  });
}

test("хүлээгдэж буй урилгын кодыг дахин илгээхэд байгууллагын холболтыг ашиглана", async () => {
  urilga = { code: "0000", save: async () => {} };
  duudlaga.msg = [];
  const { res, json, err } = await duudya({ utas: "88112233" });
  assert.strictEqual(err, null, err && err.stack);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(json.success, true);
  assert.strictEqual(urilga.code, "1234");
  assert.strictEqual(duudlaga.kodKholbolt, KHOLBOLT);
  assert.strictEqual(duudlaga.msg.length, 1);
});

test("байгууллагын холболт олдохгүй бол ойлгомжтой алдаа буцаана", async () => {
  urilga = { code: "0000", save: async () => {} };
  orluulga.zevbackv2.db.kholboltuud = [];
  try {
    const { err } = await duudya({ utas: "88112233" });
    assert.ok(err instanceof Aldaa);
    assert.match(err.message, /холболт олдсонгүй/);
  } finally {
    orluulga.zevbackv2.db.kholboltuud = [KHOLBOLT];
  }
});
