const test = require("node:test");
const assert = require("node:assert/strict");
const Store = require("../js/store.js");

const today = new Date(2027, 0, 1, 23, 30);
const item = (o) => Store.normalize({ company: "A", ...o });

test("นับวันตามปฏิทิน ไม่ขึ้นกับเวลา และข้ามปีได้", () => {
  assert.equal(Store.daysUntil("2027-01-02", today), 1);
  assert.equal(Store.daysUntil("2026-12-31", today), -1);
  assert.equal(Store.daysUntil("", today), null);
  assert.equal(Store.parseISO("2027-02-30"), null);
});

test("รับเฉพาะลิงก์เว็บ", () => {
  assert.equal(Store.safeLink("javascript:alert(1)"), "");
  assert.equal(Store.safeLink("https://example.com/a"), "https://example.com/a");
});

test("เปลี่ยนเป็นส่งแล้ว เติมวันที่ส่งให้ แต่ไม่ทับของเดิม", () => {
  assert.equal(Store.changeStatus(item({}), "sent", today).sentDate, "2027-01-01");
  assert.equal(Store.changeStatus(item({ sentDate: "2026-12-01" }), "sent", today).sentDate, "2026-12-01");
});

test("รวมไฟล์ เก็บฉบับที่แก้ล่าสุด", () => {
  const merged = Store.merge(
    [item({ id: "1", notes: "ใหม่", updatedAt: 5 })],
    [item({ id: "1", notes: "เก่า", updatedAt: 2 }), item({ id: "2" })]);
  assert.deepEqual(merged.map((i) => [i.id, i.notes]), [["1", "ใหม่"], ["2", ""]]);
});

test("ไฟล์ที่ใช้ไม่ได้ต้องแจ้งเตือน ไม่ใช่ล้างข้อมูล", () => {
  for (const bad of ["ไม่ใช่ json", "{}", '[{"x":1}]', "null"]) assert.throws(() => Store.parseBackup(bad));
  assert.equal(Store.parseBackup('{"items":[{"company":"A","status":"?"}]}')[0].status, "todo");
});

test("เรียงใกล้ปิดรับก่อน แล้วไม่ระบุวัน แล้วปิดไปแล้ว", () => {
  const ids = Store.sortItems([
    item({ id: "past", deadline: "2026-12-30" }), item({ id: "none" }),
    item({ id: "far", deadline: "2027-02-01" }), item({ id: "near", deadline: "2027-01-01" }),
  ], today).map((i) => i.id);
  assert.deepEqual(ids, ["near", "far", "none", "past"]);
});

test("วันที่ต้องจำ ไม่รวมปิดรับของที่ส่งไปแล้ว", () => {
  const ids = Store.upcoming([
    item({ id: "sent", status: "sent", deadline: "2027-01-05" }),
    item({ id: "todo", deadline: "2027-01-05" }),
    item({ id: "talk", status: "interview", interviewDate: "2027-01-03" }),
  ], today).map((e) => e.item.id);
  assert.deepEqual(ids, ["talk", "todo"]);
});
