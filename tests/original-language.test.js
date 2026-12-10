import assert from "node:assert/strict";
import test from "node:test";
import { localize, originalLanguage } from "../src/original-language.js";

test("original practice can select all three languages when storage is unavailable", () => {
  for (const lang of ["en", "uz", "ru"]) assert.equal(originalLanguage("?lang=" + lang), lang);
  assert.equal(originalLanguage("?lang=constructor"), "ru");
  assert.equal(originalLanguage(""), "ru");
});

test("original controls, camera errors and flame states have matching language variants", () => {
  for (const key of ["Свеча","Студия движения","Колебание","Угасание","Зажечь снова","Пламя погасло",
    "Лёгкая сцена","Нет доступа к камере. Проверь разрешение и попробуй снова."]) {
    assert.equal(localize("ru", key), key);
    const variants = ["ru","en","uz"].map(lang => localize(lang, key));
    assert.equal(new Set(variants).size, 3);
  }
  assert.equal(localize("uz", "WebGL"), "WebGL");
});
