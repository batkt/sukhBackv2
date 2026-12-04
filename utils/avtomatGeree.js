/**
 * Апп нэвтрэлт (`orshinSuugchNevtrey`) болон wallet бүртгэлийн (`walletBurtgey`)
 * үед оршин суугчийн тоотод гэрээ АВТОМАТААР үүсгэж болох эсэхийг шийднэ.
 *
 * Үүсгэхгүй тохиолдол:
 *   1. Энэ оршин суугч тухайн тоотод аль нэг гэрээтэй — ЦУЦАЛСАН ч гэсэн.
 *      Цуцалсан гэрээг нэвтрэлтээр шинээр «сэргээхгүй»; дахин гэрээ
 *      байгуулах эсэхийг ажилтан шийднэ.
 *   2. Тоот өөр эзэмшигчийн ИДЭВХТЭЙ гэрээтэй — нэг тоот хоёр эзэмшигчтэй
 *      болохоос сэргийлнэ. Тоот хоосон бол энэ шалгалт хийгдэхгүй
 *      (хоосон тоотоор барилгын бүх гэрээтэй давхцуулж болохгүй).
 *
 * @param {import("mongoose").Model} GereeModel  тухайн байгууллагын Geree модель
 * @param {{ orshinSuugchId: string, barilgiinId: any, toot?: string }} p
 * @returns {Promise<boolean>}
 */
async function avtomatGereeUusgekhEsekh(GereeModel, { orshinSuugchId, barilgiinId, toot }) {
  const tootStr = toot || "";

  const ooriinGeree = await GereeModel.exists({
    orshinSuugchId: String(orshinSuugchId),
    barilgiinId,
    toot: tootStr,
  });
  if (ooriinGeree) return false;

  if (tootStr) {
    const busdiinGeree = await GereeModel.exists({
      barilgiinId,
      toot: tootStr,
      tuluv: "Идэвхтэй",
      orshinSuugchId: { $ne: String(orshinSuugchId) },
    });
    if (busdiinGeree) return false;
  }

  return true;
}

module.exports = { avtomatGereeUusgekhEsekh };
