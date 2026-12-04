// node --test tests/unit/avtomatGeree.test.js
// Бааз ашиглахгүй — Geree моделийг `exists`-тэй хуурамч объектоор орлуулна.
const test = require("node:test");
const assert = require("node:assert");
const { avtomatGereeUusgekhEsekh } = require("../../utils/avtomatGeree");

/** Энгийн шүүлтүүр ($ne дэмжинэ) бүхий хуурамч Geree модель */
function khuuramchModel(gereenuud) {
  const taarakh = (doc, filter) =>
    Object.entries(filter).every(([k, v]) =>
      v && typeof v === "object" && "$ne" in v
        ? String(doc[k]) !== String(v.$ne)
        : String(doc[k]) === String(v),
    );
  return {
    async exists(filter) {
      const olson = gereenuud.find((g) => taarakh(g, filter));
      return olson ? { _id: olson._id } : null;
    },
  };
}

const OS = "os1";
const BAR = "bar1";

test("гэрээгүй тоотод үүсгэнэ", async () => {
  const m = khuuramchModel([]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: "12" }),
    true,
  );
});

test("өөрийн идэвхтэй гэрээтэй бол үүсгэхгүй", async () => {
  const m = khuuramchModel([
    { _id: "g1", orshinSuugchId: OS, barilgiinId: BAR, toot: "12", tuluv: "Идэвхтэй" },
  ]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: "12" }),
    false,
  );
});

test("өөрийн ЦУЦАЛСАН гэрээтэй бол шинээр үүсгэхгүй", async () => {
  const m = khuuramchModel([
    { _id: "g1", orshinSuugchId: OS, barilgiinId: BAR, toot: "12", tuluv: "Цуцалсан" },
  ]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: "12" }),
    false,
  );
});

test("тоот өөр эзэмшигчийн идэвхтэй гэрээтэй бол үүсгэхгүй", async () => {
  const m = khuuramchModel([
    { _id: "g2", orshinSuugchId: "busad", barilgiinId: BAR, toot: "12", tuluv: "Идэвхтэй" },
  ]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: "12" }),
    false,
  );
});

test("өөр эзэмшигчийн гэрээ цуцлагдсан бол үүсгэнэ", async () => {
  const m = khuuramchModel([
    { _id: "g2", orshinSuugchId: "busad", barilgiinId: BAR, toot: "12", tuluv: "Цуцалсан" },
  ]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: "12" }),
    true,
  );
});

test("өөр барилга/тоотын гэрээ саад болохгүй", async () => {
  const m = khuuramchModel([
    { _id: "g3", orshinSuugchId: "busad", barilgiinId: BAR, toot: "13", tuluv: "Идэвхтэй" },
    { _id: "g4", orshinSuugchId: OS, barilgiinId: "bar2", toot: "12", tuluv: "Цуцалсан" },
  ]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: "12" }),
    true,
  );
});

test("тоот хоосон бол бусдын гэрээтэй давхцуулж шалгахгүй", async () => {
  const m = khuuramchModel([
    { _id: "g5", orshinSuugchId: "busad", barilgiinId: BAR, toot: "", tuluv: "Идэвхтэй" },
  ]);
  assert.strictEqual(
    await avtomatGereeUusgekhEsekh(m, { orshinSuugchId: OS, barilgiinId: BAR, toot: undefined }),
    true,
  );
});
