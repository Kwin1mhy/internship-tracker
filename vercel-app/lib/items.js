/* กฎการรวมข้อมูล แยกจากที่เก็บเพื่อให้ทดสอบได้ */
const Store = require("../public/js/store.js");

const clean = (id, item) => Store.normalize({ ...item, id, sample: false });

/** รวมสองชุดแบบ { id: รายการ } ฉบับที่แก้ล่าสุดชนะ รายการที่ลบแล้วเก็บเป็น { deleted, updatedAt } */
function mergeNewest(stored, updates) {
  const merged = { ...stored };
  for (const [id, item] of Object.entries(updates)) {
    const old = merged[id];
    if (!old || (Number(item.updatedAt) || 0) > (Number(old.updatedAt) || 0)) merged[id] = item;
  }
  return merged;
}

/** changes: [{ id, item }] โดย item เป็น null ถ้าลบ */
function applyChanges(all, changes, now) {
  const next = { ...all };
  for (const { id, item } of changes) {
    if (item === null) next[id] = { deleted: true, updatedAt: now };
    else next[id] = { ...clean(id, item), updatedAt: now };
  }
  return next;
}

function validChanges(changes) {
  return Array.isArray(changes) && changes.length > 0 && changes.length <= 50 && changes.every((c) =>
    c && typeof c.id === "string" && /^[\w-]{1,80}$/.test(c.id) && c.id !== "__proto__" &&
    (c.item === null || clean(c.id, c.item) !== null));
}

function toList(all) {
  return Object.entries(all).filter(([, i]) => !i.deleted).map(([id, i]) => clean(id, i)).filter(Boolean);
}

module.exports = { mergeNewest, applyChanges, validChanges, toList };
