/* ข้อมูลและกฎของรายการสมัครงาน ไม่ยุ่งกับหน้าจอ จึงทดสอบด้วย Node ได้ */
(function (root) {
  "use strict";

  const STATUSES = [
    { id: "todo", label: "ยังไม่ส่ง" },
    { id: "sent", label: "ส่งแล้ว" },
    { id: "interview", label: "นัดสัมภาษณ์" },
    { id: "passed", label: "ผ่าน" },
    { id: "rejected", label: "ไม่ผ่าน" },
    { id: "skipped", label: "ไม่สมัคร" },
  ];
  const STATUS_IDS = STATUSES.map((s) => s.id);
  const TEXT_FIELDS = ["company", "position", "how", "docs", "notes", "interviewFormat"];
  const DATE_FIELDS = ["deadline", "sentDate", "interviewDate"];

  const pad = (n) => String(n).padStart(2, "0");

  function toISO(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseISO(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!m) return null;
    const date = new Date(+m[1], +m[2] - 1, +m[3]);
    return toISO(date) === value ? date : null;
  }

  /** จำนวนวันจากวันนี้ถึงวันที่กำหนด ติดลบแปลว่าผ่านมาแล้ว */
  function daysUntil(value, today = new Date()) {
    const date = parseISO(value);
    if (!date) return null;
    const utc = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.round((utc(date) - utc(today)) / 86400000);
  }

  function safeLink(value) {
    try {
      const url = new URL(String(value || "").trim());
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /** ทำให้รายการมีรูปแบบเดียวกันเสมอ ไม่ว่าจะมาจากฟอร์มหรือไฟล์สำรอง */
  function normalize(raw) {
    if (!raw || typeof raw !== "object") return null;
    const item = { id: raw.id ? String(raw.id) : newId() };
    for (const f of TEXT_FIELDS) item[f] = raw[f] == null ? "" : String(raw[f]).trim();
    for (const f of DATE_FIELDS) item[f] = parseISO(raw[f]) ? raw[f] : "";
    item.interviewTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.interviewTime) ? raw.interviewTime : "";
    item.link = safeLink(raw.link);
    item.status = STATUS_IDS.includes(raw.status) ? raw.status : "todo";
    item.updatedAt = Number(raw.updatedAt) || 0;
    if (raw.sample === true) item.sample = true;
    return item.company ? item : null;
  }

  function changeStatus(item, status, today = new Date()) {
    const next = { ...item, status, updatedAt: Date.now() };
    if (status === "sent" && !next.sentDate) next.sentDate = toISO(today);
    return next;
  }

  function parseBackup(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("ไฟล์นี้อ่านไม่ได้ ให้เลือกไฟล์ .json ที่ได้จากปุ่มสำรองข้อมูล");
    }
    const list = Array.isArray(data) ? data : data && data.items;
    if (!Array.isArray(list)) throw new Error("ไฟล์นี้ไม่ใช่ไฟล์สำรองของเว็บนี้");
    const items = list.map(normalize).filter(Boolean);
    if (list.length && !items.length) throw new Error("ไม่พบรายการที่ใช้ได้ในไฟล์นี้");
    return items;
  }

  /** รวมสองชุด ถ้ารายการซ้ำกันให้เก็บฉบับที่แก้ล่าสุด */
  function merge(current, incoming) {
    const byId = new Map(current.map((i) => [i.id, i]));
    for (const item of incoming) {
      const old = byId.get(item.id);
      if (!old || item.updatedAt > old.updatedAt) byId.set(item.id, item);
    }
    return [...byId.values()];
  }

  /** ใกล้ปิดรับมาก่อน ต่อด้วยไม่ระบุวัน แล้วค่อยเป็นที่ปิดไปแล้ว */
  function sortItems(items, today = new Date()) {
    const key = (item) => {
      const value = item.status === "interview" ? item.interviewDate : item.deadline;
      const days = daysUntil(value, today);
      if (days === null) return [1, 0];
      return days >= 0 ? [0, days] : [2, -days];
    };
    return [...items].sort((a, b) => {
      const [ga, da] = key(a);
      const [gb, db] = key(b);
      return ga - gb || da - db || a.company.localeCompare(b.company, "th");
    });
  }

  /** วันสำคัญที่ยังมาไม่ถึง: ปิดรับของที่ยังไม่ส่ง และวันสัมภาษณ์ */
  function upcoming(items, today = new Date()) {
    const events = [];
    for (const item of items) {
      if (item.status === "todo" && daysUntil(item.deadline, today) >= 0 && item.deadline)
        events.push({ type: "deadline", date: item.deadline, time: "", item });
      if (item.status === "interview" && daysUntil(item.interviewDate, today) >= 0 && item.interviewDate)
        events.push({ type: "interview", date: item.interviewDate, time: item.interviewTime, item });
    }
    return events.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }

  root.Store = {
    STATUSES, toISO, parseISO, daysUntil, safeLink, newId, normalize,
    changeStatus, parseBackup, merge, sortItems, upcoming,
  };
  if (typeof module !== "undefined") module.exports = root.Store;
})(typeof window !== "undefined" ? window : globalThis);
