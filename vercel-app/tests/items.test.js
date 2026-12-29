const test = require("node:test");
const assert = require("node:assert/strict");
const { mergeNewest, applyChanges, validChanges, toList } = require("../lib/items.js");

test("ฉบับที่แก้ล่าสุดชนะ", () => {
  const m = mergeNewest({ a: { company: "A", status: "sent", updatedAt: 9 } },
    { a: { company: "A", updatedAt: 3 }, b: { company: "B", updatedAt: 1 } });
  assert.equal(m.a.status, "sent");
  assert.equal(m.b.company, "B");
});

test("ลบแล้วไม่กลับมาจากข้อมูลตั้งต้น", () => {
  const seed = { a: { company: "A", updatedAt: 1 } };
  const after = applyChanges(mergeNewest({}, seed), [{ id: "a", item: null }], 10);
  assert.deepEqual(toList(mergeNewest(after, seed)), []);
});

test("กู้คืนรายการที่ลบได้", () => {
  const list = toList(applyChanges({ a: { deleted: true, updatedAt: 5 } }, [{ id: "a", item: { company: "A" } }], 6));
  assert.equal(list[0].id, "a");
});

test("ปฏิเสธข้อมูลที่ไม่ถูกต้อง", () => {
  assert.equal(validChanges([{ id: "a", item: { company: "A" } }]), true);
  for (const bad of [null, [], [{ id: "../x", item: null }], [{ id: "__proto__", item: null }], [{ id: "a", item: {} }], [{ id: "a" }]])
    assert.equal(validChanges(bad), false);
});
