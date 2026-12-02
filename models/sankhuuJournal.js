const mongoose = require("mongoose");
const Schema = mongoose.Schema;

mongoose.pluralize(null);

/**
 * Санхүүгийн давхар бичилтийн журнал (ZEVTABS Finance загвараар).
 * Мөр бүрийн `debet` ба `kredit` нийлбэр тэнцүү байна.
 */
const journalMurSchema = new Schema(
  {
    dans: { type: String, required: true },
    ner: { type: String, required: true },
    debet: { type: Number, default: 0, min: 0 },
    kredit: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const sankhuuJournalSchema = new Schema(
  {
    baiguullagiinId: { type: String, required: true },
    barilgiinId: { type: String, required: true },
    ognoo: { type: Date, required: true },
    barimtDugaar: { type: String, required: true },
    turul: {
      type: String,
      enum: [
        "sale",
        "invoice",
        "bill",
        "expense",
        "collect",
        "pay",
        "transfer",
        "opening",
        "salary",
        "manual",
      ],
      required: true,
    },
    khariltsagch: { type: String, default: "" },
    tailbar: { type: String, default: "" },
    noatGorim: {
      type: String,
      enum: ["outside", "standard", "zero", "exempt"],
      default: "outside",
    },
    niitDun: { type: Number, required: true, min: 0 },
    noatDun: { type: Number, default: 0, min: 0 },
    ekhBarimtId: { type: Schema.Types.ObjectId, ref: "sankhuuJournal" },
    ekhUusver: { type: String, default: "manual" },
    mur: { type: [journalMurSchema], required: true },
    ajiltniiId: String,
    ajiltniiNer: String,
  },
  { timestamps: true },
);

sankhuuJournalSchema.index({ baiguullagiinId: 1, barilgiinId: 1, ognoo: -1 });
sankhuuJournalSchema.index({ ekhBarimtId: 1 });

const { addAuditHooks } = require("../utils/auditHooks");
addAuditHooks(sankhuuJournalSchema, "sankhuuJournal");

module.exports = function a(conn) {
  if (!conn || !conn.kholbolt)
    throw new Error("Холболтын мэдээлэл заавал бөглөх шаардлагатай!");
  return conn.kholbolt.model("sankhuuJournal", sankhuuJournalSchema);
};
