/* SimpliCare — shared seed data (plain JS, load before screen scripts) */
window.SC_SEED = [
  { id: 1, name: "Lisinopril",   dose: "10 mg · 1 tablet",  time: "8:00 AM",  group: "Morning",   taken: true,  freq: "Once daily", note: "Take with water." },
  { id: 2, name: "Metformin",    dose: "500 mg · 1 tablet", time: "8:00 AM",  group: "Morning",   taken: false, freq: "Twice daily", note: "Take with food." },
  { id: 3, name: "Vitamin D",    dose: "1 capsule",         time: "1:00 PM",  group: "Afternoon", taken: false, freq: "Once daily", note: "" },
  { id: 4, name: "Atorvastatin", dose: "20 mg · 1 tablet",  time: "9:00 PM",  group: "Night",     taken: false, freq: "Once daily", note: "Take at bedtime." },
];
window.SC_GROUPS = ["Morning", "Afternoon", "Evening", "Night"];
window.SC_GROUP_ICON = { Morning: "sun", Afternoon: "sun", Evening: "moonClock", Night: "moon" };
