(function () {
  "use strict";

  const GROUP_ORDER = ["interview", "todo", "sent", "passed", "rejected", "skipped"];
  const LABEL = Object.fromEntries(Store.STATUSES.map((s) => [s.id, s.label]));
  const $ = (id) => document.getElementById(id);
  const form = $("form");

  let state = { items: [] };
  let ready = false;    // ได้รายการล่าสุดจากที่เก็บแล้ว
  let filter = "all";
  let query = "";
  let editingId = null;
  let formBefore = "";
  let undoOps = null;
  let queue = Promise.resolve();
  let pending = 0;      // จำนวนการบันทึกที่ยังไม่เสร็จ
  let loaded = false;
  let toastTimer;
  const open = new Set();

  /* ---------- เก็บข้อมูล ---------- */

  function problem(text) {
    $("problem-text").textContent = text || "";
    $("problem").hidden = !text;
  }

  async function call(options) {
    const response = await fetch("/api/items", { cache: "no-store", redirect: "manual", ...options });
    const isJson = (response.headers.get("content-type") || "").includes("application/json");
    if (!response.ok || !isJson) throw new Error(isJson ? "server" : "login");
    return (await response.json()).items.map(Store.normalize).filter(Boolean);
  }

  /** บันทึกทีละครั้งตามลำดับที่กด */
  function write(changes) {
    const next = queue.then(() => call({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ changes: changes.map(([id, item]) => ({ id, item })) }),
    }));
    queue = next.catch(() => {});
    return next;
  }

  /** changes: รายการ [id, ข้อมูลใหม่ หรือ null ถ้าลบ] */
  async function commit(changes, message, canUndo = true) {
    if (!ready) return toast("ยังโหลดรายการไม่เสร็จ รอสักครู่แล้วลองใหม่", false);
    const before = changes.map(([id]) => [id, state.items.find((i) => i.id === id) || null]);
    apply(changes);
    try {
      pending++;
      const items = await write(changes).finally(() => pending--);
      if (!pending) { state = { items }; render(); }
      undoOps = canUndo ? before : null;
      toast(message, canUndo);
    } catch (error) {
      apply(before);
      toast(error.message === "login"
        ? "หมดเวลาล็อกอิน รายการยังไม่ถูกบันทึก โหลดหน้านี้ใหม่แล้วลองอีกครั้ง"
        : "บันทึกไม่สำเร็จ รายการกลับเป็นเหมือนเดิม ลองอีกครั้ง", false);
    }
  }

  function apply(changes) {
    const byId = new Map(state.items.map((i) => [i.id, i]));
    for (const [id, item] of changes) item ? byId.set(id, item) : byId.delete(id);
    state = { items: [...byId.values()] };
    render();
  }

  /** โหลดรายการล่าสุด เผื่อแก้มาจากอีกเครื่อง */
  async function refresh() {
    if (pending) return;
    try {
      const items = await call();
      if (pending) return;
      const changed = JSON.stringify(items) !== JSON.stringify(state.items);
      state = { items };
      problem("");
      if (!ready || changed) { ready = loaded = true; render(); }
    } catch (error) {
      problem(error.message === "login"
        ? "หมดเวลาล็อกอิน โหลดหน้านี้ใหม่เพื่อเข้าสู่ระบบ"
        : "โหลดรายการล่าสุดไม่ได้ ตรวจอินเทอร์เน็ตแล้วโหลดหน้านี้ใหม่");
    }
  }

  /* ---------- ตัวช่วยแสดงผล ---------- */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const fmt = (options) => {
    const f = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", options);
    return (iso) => f.format(Store.parseISO(iso));
  };
  const shortDate = fmt({ day: "numeric", month: "short", year: "2-digit" });
  const month = fmt({ month: "short" });
  const weekday = fmt({ weekday: "long" });

  function inDays(days) {
    if (days === 0) return "วันนี้";
    if (days === 1) return "พรุ่งนี้";
    return days > 0 ? `อีก ${days} วัน` : `${-days} วันก่อน`;
  }

  function dateLine(item) {
    if (item.status === "interview")
      return item.interviewDate
        ? `สัมภาษณ์ ${shortDate(item.interviewDate)}${item.interviewTime ? " เวลา " + item.interviewTime + " น." : ""}`
        : "ยังไม่ได้ใส่วันสัมภาษณ์";
    if (item.status === "todo") {
      if (!item.deadline) return "ไม่ระบุวันปิดรับ";
      const days = Store.daysUntil(item.deadline);
      return days < 0 ? `ปิดรับไปแล้ว ${shortDate(item.deadline)}` : `ปิดรับ ${shortDate(item.deadline)} (${inDays(days)})`;
    }
    return item.sentDate ? `ส่งเมื่อ ${shortDate(item.sentDate)}` : "";
  }

  /** ใส่ข้อความ โดยทำให้อีเมลกดได้ */
  function withEmails(node, text) {
    for (const part of text.split(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/)) {
      if (/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(part)) {
        const a = el("a", "", part);
        a.href = "mailto:" + part;
        node.append(a);
      } else if (part) node.append(part);
    }
    return node;
  }

  /* ---------- หน้าจอ ---------- */

  function renderLeaves() {
    const events = Store.upcoming(state.items);
    $("no-dates").hidden = !loaded || events.length > 0;
    $("leaves").replaceChildren(...events.slice(0, 6).map((event) => {
      const li = el("li");
      const button = el("button", `leaf leaf-${event.type}`);
      button.type = "button";
      const page = el("span", "leaf-page");
      page.append(
        el("span", "leaf-month", month(event.date)),
        el("span", "leaf-day", String(Store.parseISO(event.date).getDate())),
        el("span", "leaf-week", weekday(event.date)),
      );
      const info = el("span", "leaf-info");
      const what = event.type === "deadline" ? "ปิดรับ" : "สัมภาษณ์";
      info.append(
        el("strong", "", `${what} ${inDays(Store.daysUntil(event.date))}`),
        el("span", "", event.item.company),
      );
      if (event.time) info.append(el("span", "quiet", `${event.time} น.`));
      button.append(page, info);
      button.addEventListener("click", () => reveal(event.item.id));
      li.append(button);
      return li;
    }));
  }

  function renderFilters() {
    const count = (id) => state.items.filter((i) => id === "all" || i.status === id).length;
    const options = [{ id: "all", label: "ทั้งหมด" }, ...Store.STATUSES];
    const focused = document.activeElement?.dataset?.filter;
    $("filters").replaceChildren(...options.map((option) => {
      const button = el("button", `filter s-${option.id}`);
      button.type = "button";
      button.dataset.filter = option.id;
      button.setAttribute("aria-pressed", String(filter === option.id));
      button.append(option.label + " ", el("b", "", String(count(option.id))));
      button.addEventListener("click", () => { filter = option.id; render(); });
      return button;
    }));
    if (focused) $("filters").querySelector(`[data-filter="${focused}"]`)?.focus();
  }

  function detailRow(label, content) {
    const row = el("div");
    const dd = el("dd");
    dd.append(content);
    row.append(el("dt", "", label), dd);
    return row;
  }

  function renderItem(item) {
    const row = el("li", `item s-${item.status}`);
    row.dataset.id = item.id;

    const toggle = el("button", "item-main");
    toggle.type = "button";
    const isOpen = open.has(item.id);
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.append(el("span", "company", item.company));
    if (item.position) toggle.append(el("span", "position", item.position));
    const line = dateLine(item);
    if (line) {
      const days = item.status === "todo" ? Store.daysUntil(item.deadline) : null;
      toggle.append(el("span", "when" + (days !== null && days <= 7 ? " urgent" : ""), line));
    }

    const select = el("select", "status");
    select.setAttribute("aria-label", `สถานะของ ${item.company}`);
    for (const s of Store.STATUSES) select.append(new Option(s.label, s.id, false, s.id === item.status));
    select.addEventListener("change", () => setStatus(item.id, select.value));

    const edit = el("button", "btn btn-small", "แก้ไข");
    edit.type = "button";
    edit.setAttribute("aria-label", `แก้ไข ${item.company}`);
    edit.addEventListener("click", () => openEditor(item.id));

    const controls = el("div", "controls");
    controls.append(select, edit);

    const details = el("dl", "details");
    details.hidden = !isOpen;
    const add = (label, text) => { if (text) details.append(detailRow(label, withEmails(document.createDocumentFragment(), text))); };
    add("วิธีสมัคร", item.how);
    if (item.link) {
      const a = el("a", "", "เปิดหน้าประกาศ");
      a.href = item.link;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      details.append(detailRow("ลิงก์", a));
    }
    add("เอกสาร", item.docs);
    if (item.status !== "todo" && item.deadline) add("ปิดรับ", shortDate(item.deadline));
    if (item.status === "interview" && item.sentDate) add("วันที่ส่ง", shortDate(item.sentDate));
    if (item.status !== "interview" && item.interviewDate)
      add("สัมภาษณ์", shortDate(item.interviewDate) + (item.interviewTime ? ` ${item.interviewTime} น.` : ""));
    add("รูปแบบสัมภาษณ์", item.interviewFormat);
    add("โน้ต", item.notes);
    if (!details.children.length) details.append(el("div", "quiet", "ยังไม่มีรายละเอียด กดแก้ไขเพื่อเพิ่ม"));

    toggle.addEventListener("click", () => {
      const next = !open.has(item.id);
      next ? open.add(item.id) : open.delete(item.id);
      toggle.setAttribute("aria-expanded", String(next));
      details.hidden = !next;
    });

    row.append(toggle, controls, details);
    return row;
  }

  function renderList() {
    const q = query.toLocaleLowerCase("th");
    const shown = state.items.filter((i) =>
      (filter === "all" || i.status === filter) &&
      (!q || `${i.company} ${i.position}`.toLocaleLowerCase("th").includes(q)));

    const list = $("list");
    list.replaceChildren();
    if (!shown.length) {
      const text = !loaded ? "กำลังโหลดรายการ" : !state.items.length
        ? "ยังไม่มีรายการ กด “เพิ่มที่สมัคร” เพื่อจดที่แรก"
        : q ? `ไม่พบ “${query}” ลองคำอื่น หรือเลือก “ทั้งหมด”` : "ยังไม่มีรายการในสถานะนี้";
      list.append(el("p", "empty", text));
      return;
    }
    for (const status of GROUP_ORDER) {
      const group = Store.sortItems(shown.filter((i) => i.status === status));
      if (!group.length) continue;
      const section = el("section", `group s-${status}`);
      const ul = el("ul");
      ul.append(...group.map(renderItem));
      section.append(el("h3", "", LABEL[status]), ul);
      list.append(section);
    }
  }

  function render() {
    const row = document.activeElement?.closest?.(".item");
    const part = row && ["item-main", "status", "btn"].find((c) => document.activeElement.classList.contains(c));
    renderLeaves();
    renderFilters();
    renderList();
    if (part) $("list").querySelector(`[data-id="${CSS.escape(row.dataset.id)}"] .${part}`)?.focus({ preventScroll: true });
  }

  function reveal(id) {
    filter = "all";
    query = $("search").value = "";
    open.add(id);
    render();
    const row = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center" });
    row.querySelector(".item-main").focus({ preventScroll: true });
  }

  function toast(text, canUndo) {
    clearTimeout(toastTimer);
    $("toast-text").textContent = text;
    $("undo").hidden = !canUndo;
    $("toast").hidden = false;
    toastTimer = setTimeout(() => { $("toast").hidden = true; }, 7000);
  }

  /* ---------- การกระทำ ---------- */

  function setStatus(id, status) {
    const item = state.items.find((i) => i.id === id);
    commit([[id, Store.changeStatus(item, status)]],
      `เปลี่ยน ${item.company} เป็น “${LABEL[status]}” แล้ว`);
    document.querySelector(`[data-id="${CSS.escape(id)}"] .status`)?.focus();
    if (status === "interview" && !item.interviewDate) openEditor(id, "interviewDate");
  }

  const formValues = () => Object.fromEntries(new FormData(form));

  function openEditor(id, focusField = "company") {
    editingId = id;
    const item = state.items.find((i) => i.id === id) || { status: "todo" };
    $("editor-title").textContent = id ? `แก้ไข ${item.company}` : "เพิ่มที่สมัคร";
    for (const input of form.elements) if (input.name) input.value = item[input.name] || "";
    $("delete").hidden = !id;
    $("company-error").hidden = $("link-error").hidden = true;
    formBefore = JSON.stringify(formValues());
    $("editor").showModal();
    form.elements[focusField].focus();
  }

  function closeEditor() {
    if (JSON.stringify(formValues()) !== formBefore) $("leave").showModal();
    else $("editor").close();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const values = formValues();
    const badCompany = !values.company.trim();
    const badLink = values.link.trim() !== "" && !Store.safeLink(values.link);
    $("company-error").hidden = !badCompany;
    $("link-error").hidden = !badLink;
    if (badCompany || badLink) {
      form.elements[badCompany ? "company" : "link"].focus();
      return;
    }
    if (!ready) return toast("ยังโหลดรายการไม่เสร็จ รอสักครู่แล้วลองใหม่", false);
    const old = state.items.find((i) => i.id === editingId);
    let item = Store.normalize({ ...old, ...values, id: editingId || Store.newId(), updatedAt: Date.now() });
    if (item.status === "sent" && old?.status !== "sent") item = Store.changeStatus(item, "sent");
    $("editor").close();
    commit([[item.id, item]], old ? `บันทึก ${item.company} แล้ว` : `เพิ่ม ${item.company} แล้ว`);
    reveal(item.id);
  });

  $("editor").addEventListener("cancel", (e) => { e.preventDefault(); closeEditor(); });
  $("cancel").addEventListener("click", closeEditor);
  $("delete").addEventListener("click", () => {
    const item = state.items.find((i) => i.id === editingId);
    $("editor").close();
    commit([[item.id, null]], `ลบ ${item.company} แล้ว`);
  });

  $("add").addEventListener("click", () => openEditor(null));
  $("search").addEventListener("input", (e) => { query = e.target.value.trim(); renderList(); });
  $("undo").addEventListener("click", () => {
    if (!undoOps) return;
    const ops = undoOps;
    undoOps = null;
    commit(ops, "กลับเป็นเหมือนเดิมแล้ว", false);
  });

  $("leave-stay").addEventListener("click", () => $("leave").close());
  $("leave-close").addEventListener("click", () => { $("leave").close(); $("editor").close(); });

  // กลับมาที่แท็บนี้ ให้เห็นข้อมูลล่าสุดและจำนวนวันที่เหลือถูกต้อง
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    render();
    refresh();
  });

  for (const s of Store.STATUSES) form.elements.status.append(new Option(s.label, s.id));
  render();
  refresh();
})();
