/* SimpliCare — History/adherence (14–16) + AI/scan (17–19). Depends on kit.jsx */
const sB = { position: "absolute", inset: 0, display: "flex", flexDirection: "column", overflow: "hidden" };
const PX2 = 24;

/* 14 — Adherence calendar */
function ScreenCalendar({ go }) {
  const week = [1,1,0,1,1,1,2]; // 1 taken, 0 missed, 2 upcoming
  const month = Array.from({ length: 35 }, (_, i) => {
    if (i < 2 || i > 30) return -1;        // padding
    if (i > 27) return 2;                   // upcoming
    return [0,5,12,19].includes(i) ? 0 : 1; // missed vs taken
  });
  const cell = s => s === 1 ? "var(--sc-accent)" : s === 0 ? "rgba(0,0,0,0.08)" : s === 2 ? "var(--surface)" : "transparent";
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sB, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PX2}px 40px` }}>
        <NavHeader title="Adherence" onBack={() => go("profile")}/>
        <div className="t-h1" style={{ fontSize: 32, marginTop: 4 }}>This week.</div>
        <div className="glass-light" style={{ padding: 18, marginTop: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            {["M","T","W","T","F","S","S"].map((d,i) => <div key={i} style={{ flex: 1, textAlign: "center", display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
              <span className="t-cap">{d}</span>
              <div style={{ width: 30, height: 30, borderRadius: "50%", background: cell(week[i]), border: week[i] === 2 ? "1.5px solid rgba(0,0,0,0.12)" : "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {week[i] === 1 && <Icon name="check" size={15} color="#fff" stroke={2.6}/>}
              </div>
            </div>)}
          </div>
        </div>
        <div className="t-sec" style={{ padding: "22px 0 10px" }}>May 2026</div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8 }}>
            {month.map((s,i) => <div key={i} style={{ aspectRatio: "1", borderRadius: 8, background: cell(s),
              border: s === 2 ? "1px solid rgba(0,0,0,0.1)" : "none" }}/>)}
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 16, justifyContent: "center" }}>
          {[["var(--sc-accent)","Taken"],["rgba(0,0,0,0.08)","Missed"],["var(--surface)","Upcoming"]].map(([c,l],i)=>
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 12, height: 12, borderRadius: 4, background: c, border: i===2?"1px solid rgba(0,0,0,0.12)":"none" }}/><span className="t-cap">{l}</span></div>)}
        </div>
      </div>
    </div>
  );
}

/* 15 — Streak & stats */
function ScreenStats({ go }) {
  return (
    <div className="sc-bg-forest sc-scroll" style={{ ...sB, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PX2}px 40px` }}>
        <NavHeader title="Your streak" onBack={() => go("profile")} light/>
        <div style={{ textAlign: "center", margin: "20px 0 8px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Icon name="flame" size={40} color="var(--sage)"/>
            <span className="t-serif" style={{ fontSize: 92, color: "#fff", lineHeight: 1 }}>12</span>
          </div>
          <div className="t-ui" style={{ color: "rgba(255,255,255,0.72)", fontSize: 16, marginTop: 4 }}>day streak — keep it going.</div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 18 }}>
          {[["94%","Taken this month"],["21","Best streak"],["128","Doses logged"],["3","Active meds"]].map(([n,l],i)=>
            <div key={i} className="glass" style={{ padding: 18 }}>
              <div className="t-serif" style={{ fontSize: 34, color: "#fff" }}>{n}</div>
              <div className="t-ui" style={{ fontSize: 13, color: "rgba(255,255,255,0.66)", marginTop: 2 }}>{l}</div>
            </div>)}
        </div>
        <div className="glass" style={{ padding: 18, marginTop: 14 }}>
          <div className="t-sec" style={{ padding: 0, color: "rgba(255,255,255,0.6)", marginBottom: 12 }}>Last 7 days</div>
          <MiniGraph light/>
        </div>
      </div>
    </div>
  );
}

/* 16 — Per-medication history */
function ScreenMedHistory({ go, med }) {
  med = med || window.SC_SEED[1];
  const log = [
    ["Today","8:02 AM",1],["Yesterday","8:00 AM",1],["May 26","—",0],
    ["May 25","8:14 AM",1],["May 24","7:58 AM",1],["May 23","8:05 AM",1],["May 22","—",0],
  ];
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sB, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PX2}px 40px` }}>
        <NavHeader title="History" onBack={() => go("detail", med.id)}/>
        <div className="t-h1" style={{ fontSize: 30, marginTop: 4 }}>{med.name}</div>
        <div className="t-cap" style={{ marginTop: 4 }}>{med.dose} · {med.time}</div>
        <div className="card" style={{ padding: "4px 16px", marginTop: 18 }}>
          {log.map(([d,t,s],i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 0", borderTop: i === 0 ? "none" : "1px solid rgba(0,0,0,0.06)" }}>
            <div style={{ width: 30, height: 30, borderRadius: "50%", flex: "none", display: "flex", alignItems: "center", justifyContent: "center",
              background: s ? "var(--pale)" : "rgba(192,73,47,0.08)" }}>
              <Icon name={s ? "check" : "x"} size={15} color={s ? "var(--sc-accent)" : "var(--danger)"} stroke={2.4}/>
            </div>
            <div style={{ flex: 1 }}><div className="t-ui" style={{ fontSize: 15, fontWeight: 500, color: "var(--ink)" }}>{d}</div>
              <div className="t-cap">{s ? "Taken" : "Missed"}</div></div>
            <div className="t-ui" style={{ fontSize: 14, color: "var(--gray)" }}>{t}</div>
          </div>)}
        </div>
      </div>
    </div>
  );
}

/* 17 — AI chat (Gemini) — glass + texture, serif-forward */
function ScreenAIChat({ go }) {
  const msgs = [
    ["ai","I'm here to help you understand your medications. Ask me anything about your routine."],
    ["me","Can I take Metformin and Vitamin D together?"],
    ["ai","Generally yes — they're commonly taken together with food. Always confirm with your pharmacist, since your full regimen matters."],
  ];
  const sugg = ["What is Atorvastatin for?", "When should I take Lisinopril?", "Any foods to avoid?"];
  return (
    <div className="sc-bg-forest" style={{ ...sB }}>
      <div style={{ padding: `52px ${PX2}px 8px` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div onClick={() => go("home")} style={{ cursor: "pointer", marginLeft: -4 }}><Icon name="chevronLeft" size={26} color="#fff"/></div>
          <Pill tone="glass"><Icon name="sparkles" size={13} color="var(--sage)"/>SimpliCare AI</Pill>
        </div>
        <div className="t-serif" style={{ fontSize: 33, color: "#fff", marginTop: 14, lineHeight: 1.05 }}>
          How can I help, <span style={{ fontStyle: "italic", color: "var(--sage)" }}>Akshar</span>?
        </div>
      </div>
      <div className="sc-scroll" style={{ flex: 1, overflowY: "auto", padding: `12px ${PX2}px 8px`, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 2 }}>
          <Pill tone="glass" style={{ fontSize: 11 }}><Icon name="info" size={12} color="rgba(255,255,255,0.7)"/>Informational only — not medical advice</Pill>
        </div>
        {msgs.map(([who, t], i) => who === "ai" ? (
          <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <div style={{ width: 34, height: 34, borderRadius: "50%", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.22)" }}>
              <Icon name="sparkles" size={17} color="var(--sage)"/>
            </div>
            <div style={{ maxWidth: "80%", padding: "13px 16px", borderRadius: 20, borderTopLeftRadius: 6, color: "#fff", fontFamily: "var(--ui)", fontSize: 14.5, lineHeight: 1.5, background: "rgba(255,255,255,0.13)", border: "1px solid rgba(255,255,255,0.2)" }}>{t}</div>
          </div>
        ) : (
          <div key={i} style={{ display: "flex", justifyContent: "flex-end" }}>
            <div style={{ maxWidth: "80%", padding: "13px 16px", borderRadius: 20, borderBottomRightRadius: 6, background: "#0F7251", color: "#fff", fontFamily: "var(--ui)", fontSize: 14.5, lineHeight: 1.5, border: "1px solid rgba(255,255,255,0.12)" }}>{t}</div>
          </div>
        ))}
        <div style={{ paddingLeft: 44, marginTop: 4 }}>
          <div className="t-sec" style={{ padding: 0, color: "rgba(255,255,255,0.5)", marginBottom: 8 }}>Suggested</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {sugg.map((s, i) => <div key={i} className="t-ui" style={{ fontSize: 12.5, color: "#fff", padding: "8px 13px", borderRadius: 999, background: "rgba(255,255,255,0.10)", border: "1px solid rgba(255,255,255,0.22)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}><Icon name="sparkles" size={12} color="var(--sage)"/>{s}</div>)}
          </div>
        </div>
      </div>
      <div style={{ padding: `8px ${PX2}px 26px`, display: "flex", gap: 10, alignItems: "center" }}>
        <div className="field field-glass" style={{ flex: 1, display: "flex", alignItems: "center" }}>Ask a question…</div>
        <button style={{ width: 52, height: 52, borderRadius: 16, background: "var(--sc-accent)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", flex: "none", cursor: "pointer", boxShadow: "0 6px 18px rgba(29,158,117,0.4)" }}><Icon name="send" size={20} color="#fff"/></button>
      </div>
    </div>
  );
}

/* 18 — Photo scan capture */
function ScreenScanCapture({ go }) {
  const Bracket = ({ s }) => <div style={{ position: "absolute", width: 34, height: 34, borderColor: "var(--sage)", borderStyle: "solid", borderWidth: 0, ...s }}/>;
  return (
    <div style={{ ...sB, background: "#0a0f0d" }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(120% 80% at 50% 40%, #14302a, #060b09)" }}/>
      <div style={{ position: "absolute", top: 56, left: PX2, right: PX2, display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 2 }}>
        <div onClick={() => go("home")} style={{ cursor: "pointer" }}><Icon name="x" size={26} color="#fff"/></div>
        <span className="t-ui" style={{ color: "#fff", fontSize: 16, fontWeight: 500 }}>Scan label</span>
        <div style={{ width: 26 }}/>
      </div>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div className="glass" style={{ position: "relative", width: 250, height: 320, background: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.12)" }}>
          <Bracket s={{ top: 12, left: 12, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 }}/>
          <Bracket s={{ top: 12, right: 12, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 }}/>
          <Bracket s={{ bottom: 12, left: 12, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 }}/>
          <Bracket s={{ bottom: 12, right: 12, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 }}/>
        </div>
      </div>
      <div style={{ position: "absolute", top: "calc(50% + 180px)", left: 0, right: 0, textAlign: "center" }}>
        <span className="t-ui" style={{ color: "rgba(255,255,255,0.8)", fontSize: 14 }}>Line up the prescription label inside the frame</span>
      </div>
      <div style={{ position: "absolute", bottom: 44, left: 0, right: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 40 }}>
        <div className="t-ui" style={{ color: "var(--sage)", fontSize: 14, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }} onClick={() => go("scanresult")}><Icon name="image" size={24} color="var(--sage)"/>Upload</div>
        <div onClick={() => go("scanresult")} style={{ width: 72, height: 72, borderRadius: "50%", border: "4px solid rgba(255,255,255,0.5)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#fff" }}/>
        </div>
        <div style={{ width: 40 }}/>
      </div>
    </div>
  );
}

/* 19 — Scan result review */
function ScreenScanResult({ go }) {
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sB, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PX2}px 40px` }}>
        <NavHeader title="Review details" onBack={() => go("scancapture")}/>
        <div style={{ display: "inline-flex" }}><Pill tone="sage"><Icon name="sparkles" size={13} color="var(--forest)"/>Scanned from label</Pill></div>
        <div className="t-body" style={{ color: "var(--gray)", marginTop: 12 }}>Check the details we read from your label, then save.</div>
        <div className="glass-light" style={{ padding: 18, marginTop: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          {[["Medication name","Amoxicillin"],["Dosage","500 mg · 1 capsule"],["Frequency","Three times daily"],["Time","8:00 AM"]].map(([l,v],i)=>
            <label key={i}><span className="field-label">{l}</span>
              <div className="field" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.7)" }}>{v}<Icon name="pencil" size={16} color="var(--gray)"/></div></label>)}
        </div>
        <button className="btn btn-primary" style={{ marginTop: 22 }} onClick={() => go("home")}>Save medication</button>
        <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={() => go("scancapture")}>Rescan</button>
      </div>
    </div>
  );
}

Object.assign(window, { ScreenCalendar, ScreenStats, ScreenMedHistory, ScreenAIChat, ScreenScanCapture, ScreenScanResult });
