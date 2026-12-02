const express = require("express");
const router = express.Router();
const { tokenShalgakh } = require("zevbackv2");
const {
  sankhuuTailan,
  sankhuuJournalNemekh,
  sankhuuJournalUstgakh,
  tsalinAvya,
  tsalinKhadgalakh,
  tsalinBatlakh,
  ndshTailan,
  hhoatTailan,
} = require("../controller/sankhuu");

// Санхүүгийн 4 тайлан, Дансны товчоо, Ерөнхий журнал
router.post("/sankhuu/tailan", tokenShalgakh, sankhuuTailan);
router.post("/sankhuu/journal", tokenShalgakh, sankhuuJournalNemekh);
router.delete("/sankhuu/journal/:id", tokenShalgakh, sankhuuJournalUstgakh);

// Цалин бодолт
router.post("/sankhuu/tsalin/avya", tokenShalgakh, tsalinAvya);
router.post("/sankhuu/tsalin/khadgalakh", tokenShalgakh, tsalinKhadgalakh);
router.post("/sankhuu/tsalin/batlakh", tokenShalgakh, tsalinBatlakh);

// Нийгмийн даатгал (НД-7, НД-8) ба ХХОАТ (ТТ-11)
router.post("/sankhuu/ndsh/tailan", tokenShalgakh, ndshTailan);
router.post("/sankhuu/hhoat/tailan", tokenShalgakh, hhoatTailan);

module.exports = router;
