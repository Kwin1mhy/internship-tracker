/* ข้อมูลสมมติทั้งหมด ชื่อบริษัทไม่มีจริง วันที่คำนวณจากวันที่เปิดเว็บ */
window.sampleItems = function () {
  const day = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return Store.toISO(d);
  };
  return [
    { company: "บริษัท ตัวอย่าง โรโบติกส์", position: "นักศึกษาฝึกงาน AI Engineering", status: "todo", deadline: day(3),
      how: "ส่งอีเมล hr@example.com", docs: "เรซูเม่ และทรานสคริปต์", notes: "รับปี 3 ขึ้นไป" },
    { company: "บริษัท สมมติ ซอฟต์แวร์", position: "Front-end Developer Intern", status: "interview", sentDate: day(-9),
      interviewDate: day(6), interviewTime: "10:00", interviewFormat: "ออนไลน์ ประมาณ 45 นาที", docs: "เรซูเม่ และพอร์ตโฟลิโอ" },
    { company: "ธนาคารทดลอง", position: "Data Analyst Intern", status: "todo", deadline: day(14),
      how: "สมัครผ่านเว็บไซต์", link: "https://example.com/", docs: "เรซูเม่" },
    { company: "สตูดิโอจำลอง", position: "UX/UI Design Intern", status: "sent", sentDate: day(-4), how: "กรอกฟอร์มออนไลน์" },
    { company: "โรงงานสาธิต", position: "Automation Intern", status: "passed", sentDate: day(-30), notes: "ต้องตอบรับภายในสัปดาห์นี้" },
    { company: "บริษัท ลองดู", position: "Mobile Developer Intern", status: "rejected", sentDate: day(-25) },
  ].map((item, i) => Store.normalize({ ...item, id: "sample-" + (i + 1), sample: true }));
};
