/*
 * GET  คืนรายการทั้งหมด
 * POST { changes: [{ id, item | null }] } บันทึกแล้วคืนรายการล่าสุด
 *
 * ทั้งเว็บรวมถึง API นี้อยู่หลัง Vercel Authentication (All Deployments)
 * ห้ามปิดการตั้งค่านั้น เพราะที่นี่ไม่มีระบบล็อกอินของตัวเอง
 */
const { get, put, BlobPreconditionFailedError } = require("@vercel/blob");
const { mergeNewest, applyChanges, validChanges, toList } = require("../lib/items.js");

const FILE = "items.json";
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** รายการที่ส่งเข้ามาทาง environment variable ใช้ตั้งต้นและอัปเดตจากภายนอก */
function updatesFromEnv() {
  return process.env.TRACKER_UPDATES ? JSON.parse(process.env.TRACKER_UPDATES) : {};
}

async function read() {
  const file = await get(FILE, { access: "private", useCache: false });
  const stored = file ? await new Response(file.stream).json() : {};
  const all = mergeNewest(stored, updatesFromEnv());
  const changed = Object.keys(all).some((id) => all[id] !== stored[id]);
  return { all, changed, etag: file ? file.blob.etag : null };
}

function save(all, etag) {
  return put(FILE, JSON.stringify(all), {
    access: "private",
    contentType: "application/json",
    ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
  });
}

exports.GET = async function () {
  try {
    const { all, changed, etag } = await read();
    // เก็บรายการที่ส่งมาทาง environment variable ลงที่เก็บจริง ถ้าชนกับการบันทึกอื่น รอบหน้าจะลองใหม่เอง
    if (changed) await save(all, etag).catch((error) => console.error("sync failed", error?.name));
    return json({ items: toList(all) });
  } catch (error) {
    console.error("read failed", error?.name);
    return json({ error: "read" }, 500);
  }
};

exports.POST = async function (request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return json({ error: "origin" }, 403);
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return json({ error: "type" }, 415);

  const text = await request.text();
  if (text.length > 200000) return json({ error: "size" }, 413);
  let changes;
  try {
    changes = JSON.parse(text).changes;
  } catch {
    return json({ error: "body" }, 400);
  }
  if (!validChanges(changes)) return json({ error: "body" }, 400);

  // ถ้าอีกเครื่องบันทึกแทรกเข้ามา etag จะไม่ตรง ให้อ่านใหม่แล้วลองอีกครั้ง
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const { all, etag } = await read();
      const next = applyChanges(all, changes, Date.now());
      await save(next, etag);
      return json({ items: toList(next) });
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError)) {
        console.error("write failed", error?.name);
        return json({ error: "write" }, 500);
      }
    }
  }
  return json({ error: "busy" }, 409);
};
