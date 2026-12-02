const mongoose = require("mongoose");
const Schema = mongoose.Schema;

mongoose.pluralize(null);

const tsalinMurSchema = new Schema(
  {
    ajiltniiId: String,
    ovog: { type: String, default: "" },
    ner: { type: String, required: true },
    register: { type: String, default: "" },
    albanTushaal: { type: String, default: "" },
    undsenTsalin: { type: Number, default: 0, min: 0 },
    niitAjliinUdur: { type: Number, default: 21, min: 1 },
    ajillasanUdur: { type: Number, default: 21, min: 0 },
    nemegdel: { type: Number, default: 0, min: 0 },
    shagnal: { type: Number, default: 0, min: 0 },
    amraltUvchtei: { type: Number, default: 0, min: 0 },
    niitTsalin: { type: Number, default: 0, min: 0 },
    ndshAjiltan: { type: Number, default: 0, min: 0 },
    ndshAjilOlgogch: { type: Number, default: 0, min: 0 },
    tatvarNogdokh: { type: Number, default: 0, min: 0 },
    hhoat: { type: Number, default: 0, min: 0 },
    hhoatKhungulult: { type: Number, default: 0, min: 0 },
    busadSuutgal: { type: Number, default: 0, min: 0 },
    gartOlgokh: { type: Number, default: 0 },
  },
  { _id: false },
);

const tsalinBodoltSchema = new Schema(
  {
    baiguullagiinId: { type: String, required: true },
    barilgiinId: { type: String, required: true },
    sar: { type: String, required: true }, // "YYYY-MM"
    tuluv: {
      type: String,
      enum: ["noogduulalt", "batalsan"],
      default: "noogduulalt",
    },
    ajilchdiinMur: { type: [tsalinMurSchema], default: [] },
    niitDun: {
      niitTsalin: { type: Number, default: 0 },
      ndshAjiltan: { type: Number, default: 0 },
      ndshAjilOlgogch: { type: Number, default: 0 },
      niitNdsh: { type: Number, default: 0 },
      hhoat: { type: Number, default: 0 },
      hhoatKhungulult: { type: Number, default: 0 },
      busadSuutgal: { type: Number, default: 0 },
      gartOlgokh: { type: Number, default: 0 },
      ajiltniiToo: { type: Number, default: 0 },
    },
    tokhirgoo: {
      ndshAjiltanKhuvi: { type: Number, default: 11.5 },
      ndshAjilOlgogchKhuvi: { type: Number, default: 12.5 },
      hhoatKhuvi: { type: Number, default: 10 },
      khhdh: { type: Number, default: 792000 },
    },
    journalId: String,
    ajiltniiId: String,
    ajiltniiNer: String,
  },
  { timestamps: true },
);

tsalinBodoltSchema.index(
  { baiguullagiinId: 1, barilgiinId: 1, sar: 1 },
  { unique: true },
);

const { addAuditHooks } = require("../utils/auditHooks");
addAuditHooks(tsalinBodoltSchema, "tsalinBodolt");

module.exports = function a(conn) {
  if (!conn || !conn.kholbolt)
    throw new Error("Холболтын мэдээлэл заавал бөглөх шаардлагатай!");
  return conn.kholbolt.model("tsalinBodolt", tsalinBodoltSchema);
};
