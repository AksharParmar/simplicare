/* SimpliCare — Core daily-use screens (08–13). Depends on kit.jsx, scdata.js */
const { useState: useSt } = React;
const sBase = { position: "absolute", inset: 0, display: "flex", flexDirection: "column", overflow: "hidden" };
const PX = 24;

/* shared med row */
function MedRow({ med, onToggle, onOpen, first }) {
  const done = med.taken;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 0",
      borderTop: first ? "none" : "1px solid rgba(0,0,0,.06)" }}>
      <div onClick={onToggle} style={{ cursor: "pointer", flex: "none" }}><Check done={done}/></div>
      <div onClick={onOpen} style={{ flex: 1, cursor: "pointer", display: "flex", flexDirection: "column", gap: 2 }}>
        <span className="t-ui" style={{ fontSize: 16, fontWeight: 500, color: done ? "var(--gray)" : "var(--ink)", textDecoration: done ? "line-through" : "none" }}>{med.name}</span>
        <span className="t-ui" style={{ fontSize: 13, color: "var(--gray)" }}>{med.time} · {med.dose}{done ? " · Taken" : ""}</span>
      </div>
      <div onClick={onOpen} style={{ cursor: "pointer", padding: 4 }}><Icon name="chevronRight" size={18} color="#C9C8C2"/></div>
    </div>
  );
}

/* adherence summary strip for Home */
function AdherenceStrip({ go }) {
  const days = ["M","T","W","T","F","S","S"];
  const state = [1,1,1,0,1,3,2]; // 1 taken, 0 missed, 3 today, 2 upcoming
  return (
    <div onClick={() => go("calendar")} className="glass-light" style={{ padding: "16px 18px", marginTop: 18, cursor: "pointer" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div>
          <div className="t-sec" style={{ padding: 0 }}>This week</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 7, marginTop: 3 }}>
            <span className="t-serif" style={{ fontSize: 27, color: "var(--forest)", lineHeight: 1 }}>94%</span>
            <span className="t-cap">on track</span>
          </div>
        </div>
        <Pill tone="pale"><Icon name="flame" size={14} color="var(--sc-accent)"/>12-day streak</Pill>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        {days.map((d, i) => {
          const s = state[i];
          const bg = s === 1 ? "var(--sc-accent)" : s === 0 ? "rgba(0,0,0,0.07)" : "transparent";
          const ring = s === 3 ? "2px solid var(--sc-accent)" : s === 2 ? "1.5px dashed rgba(0,0,0,0.18)" : "none";
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 7 }}>
              <span className="t-cap" style={{ fontSize: 11, color: s === 3 ? "var(--sc-accent)" : "var(--gray)", fontWeight: s === 3 ? 600 : 400 }}>{d}</span>
              <div style={{ width: 30, height: 30, borderRadius: "50%", background: bg, border: ring, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {s === 1 && <Icon name="check" size={15} color="#fff" stroke={2.6}/>}
                {s === 0 && <Icon name="x" size={13} color="var(--gray)" stroke={2.2}/>}
                {s === 3 && <div style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--sc-accent)" }}/>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* 08 — Home / dashboard */
function ScreenHome({ go, meds, toggle }) {
  const next = meds.find(m => !m.taken);
  const taken = meds.filter(m => m.taken).length;
  return (
    <div className="sc-bg-light" style={{ ...sBase }}>
      <div className="sc-scroll" style={{ position: "absolute", inset: 0, overflowY: "auto", padding: `58px ${PX}px 110px` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="t-greet">Good morning, Akshar.</div>
            <div className="t-cap" style={{ marginTop: 4 }}>Wednesday, May 28 · {taken} of {meds.length} taken</div>
          </div>
          <div onClick={() => go("profile")} style={{ width: 42, height: 42, borderRadius: "50%", background: "var(--pale)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flex: "none" }}>
            <Icon name="user" size={20} color="var(--forest)"/>
          </div>
        </div>

        <AdherenceStrip go={go}/>

        {next && <div className="glass-light" style={{ padding: "18px 20px", marginTop: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div className="t-sec" style={{ color: "var(--forest)", opacity: .65, padding: 0 }}>Next dose</div>
            <div className="t-serif" style={{ fontSize: 22, color: "var(--forest)", marginTop: 3 }}>{next.name}</div>
            <div className="t-ui" style={{ fontSize: 13, color: "var(--gray)", marginTop: 2 }}>{next.dose}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--sc-accent)", fontWeight: 500, fontFamily: "var(--ui)", fontSize: 15 }}>
            <Icon name="clock" size={16} color="var(--sc-accent)" stroke={1.8}/>{next.time}
          </div>
        </div>}

        {window.SC_GROUPS.map(g => {
          const items = meds.filter(m => m.group === g);
          if (!items.length) return null;
          return <div key={g}>
            <div className="t-sec" style={{ padding: "20px 0 8px", display: "flex", alignItems: "center", gap: 7 }}>
              <Icon name={window.SC_GROUP_ICON[g]} size={13} color="var(--gray)" stroke={1.8}/>{g}
            </div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {items.map((m, i) => <MedRow key={m.id} med={m} first={i === 0} onToggle={() => toggle(m.id)} onOpen={() => go("detail", m.id)}/>)}
            </div>
          </div>;
        })}
      </div>
    </div>
  );
}

/* time-picker wheel mock */
function Wheel({ values, sel }) {
  return (
    <div style={{ position: "relative", height: 132, overflow: "hidden", flex: 1, textAlign: "center" }}>
      <div style={{ position: "absolute", top: 50, left: 8, right: 8, height: 32, borderRadius: 8, background: "rgba(29,158,117,0.10)" }}/>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", flexDirection: "column", transform: "translateY(20px)" }}>
        {values.map((v, i) => <div key={i} className="t-ui" style={{ height: 32, lineHeight: "32px", fontSize: 19,
          color: i === sel ? "var(--ink)" : "rgba(0,0,0,0.25)", fontWeight: i === sel ? 500 : 400 }}>{v}</div>)}
      </div>
    </div>
  );
}
function TimePicker() {
  return <div style={{ display: "flex", alignItems: "center", background: "var(--surface)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: "var(--sc-radius-sm)", padding: "0 10px" }}>
    <Wheel values={["7","8","9"]} sel={1}/>
    <span className="t-ui" style={{ fontSize: 20, color: "var(--ink)" }}>:</span>
    <Wheel values={["00","15","30"]} sel={0}/>
    <Wheel values={["AM","PM"]} sel={0}/>
  </div>;
}

/* 09 — Quick-add bottom sheet */
function ScreenQuickAdd({ go }) {
  return (
    <div style={{ ...sBase }}>
      <div className="sc-bg-light" style={{ position: "absolute", inset: 0, filter: "blur(8px)", transform: "scale(1.05)" }}>
        <div style={{ padding: `70px ${PX}px` }}>
          <div className="t-greet" style={{ opacity: .5 }}>Good morning, Akshar.</div>
          <div className="card" style={{ height: 120, marginTop: 24, opacity: .6 }}/>
          <div className="card" style={{ height: 90, marginTop: 16, opacity: .5 }}/>
        </div>
      </div>
      <div style={{ position: "absolute", inset: 0, background: "rgba(4,52,44,0.35)" }} onClick={() => go("home")}/>
      <div className="glass-light rise" style={{ position: "absolute", left: 0, right: 0, bottom: 0, borderRadius: "26px 26px 0 0", padding: `16px ${PX}px 30px` }}>
        <div style={{ width: 40, height: 4, borderRadius: 99, background: "rgba(0,0,0,0.15)", margin: "0 auto 16px" }}/>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <div className="t-h2" style={{ fontSize: 24 }}>Add a medication</div>
          <div onClick={() => go("home")} style={{ cursor: "pointer" }}><Icon name="x" size={22} color="var(--gray)"/></div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label><span className="field-label">Medication name</span><input className="field" placeholder="e.g. Metformin"/></label>
          <label><span className="field-label">Dosage</span><input className="field" placeholder="e.g. 500 mg, 1 tablet"/></label>
          <div><span className="field-label">Time</span><TimePicker/></div>
          <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => go("home")}>Add medication</button>
        </div>
      </div>
    </div>
  );
}

/* mini adherence bar graph */
function MiniGraph({ light }) {
  const days = [1,1,0,1,1,1,0];
  return <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: 56 }}>
    {days.map((d, i) => <div key={i} style={{ flex: 1, height: d ? "100%" : "42%", borderRadius: 6,
      background: d ? "var(--sc-accent)" : (light ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.08)") }}/>)}
  </div>;
}

/* 10 — Medication detail */
function ScreenDetail({ go, med }) {
  med = med || window.SC_SEED[1];
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sBase, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PX}px 40px` }}>
        <NavHeader title="" onBack={() => go("home")} right={<div onClick={() => go("edit", med.id)} style={{ cursor: "pointer" }}><Icon name="pencil" size={20} color="var(--sc-accent)"/></div>}/>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 8 }}>
          <div style={{ width: 52, height: 52, borderRadius: 15, background: "var(--pale)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><Icon name="pill" size={26} color="var(--sc-accent)" stroke={1.8}/></div>
          <div className="t-h1" style={{ fontSize: 34 }}>{med.name}</div>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
          <Pill>{med.dose}</Pill><Pill tone="sage">{med.freq}</Pill><Pill><Icon name="clock" size={13} color="var(--forest)" stroke={1.8}/>{med.time}</Pill>
        </div>
        {med.note && <div className="card" style={{ padding: 16, marginTop: 18 }}>
          <div className="t-sec" style={{ padding: 0, marginBottom: 6 }}>Instructions</div>
          <div className="t-body">{med.note}</div></div>}
        <div className="card" style={{ padding: 18, marginTop: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
            <div className="t-sec" style={{ padding: 0 }}>This week</div>
            <div className="t-ui" style={{ fontSize: 13, color: "var(--sc-accent)", fontWeight: 500 }}>86% taken</div>
          </div>
          <MiniGraph/>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>{["M","T","W","T","F","S","S"].map((d,i)=><span key={i} className="t-cap" style={{ flex: 1, textAlign: "center" }}>{d}</span>)}</div>
        </div>
        <button className="btn btn-ghost" style={{ marginTop: 22 }} onClick={() => go("history", med.id)}>View full history</button>
      </div>
    </div>
  );
}

/* 11 — Medication edit */
function ScreenEdit({ go, med }) {
  med = med || window.SC_SEED[1];
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sBase, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PX}px 40px` }}>
        <NavHeader title="Edit medication" onBack={() => go("detail", med.id)}/>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 8 }}>
          <label><span className="field-label">Medication name</span><input className="field" defaultValue={med.name}/></label>
          <label><span className="field-label">Dosage</span><input className="field" defaultValue={med.dose.replace(' · ', ', ')}/></label>
          <label><span className="field-label">Frequency</span>
            <div className="field" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>{med.freq}<Icon name="chevronDown" size={18} color="var(--gray)"/></div></label>
          <div><span className="field-label">Time</span><TimePicker/></div>
        </div>
        <button className="btn btn-primary" style={{ marginTop: 24 }} onClick={() => go("detail", med.id)}>Save changes</button>
        <button className="btn btn-danger" style={{ marginTop: 12 }} onClick={() => go("delete", med.id)}><Icon name="trash" size={18} color="var(--danger)"/>Delete medication</button>
      </div>
    </div>
  );
}

/* 12 — Delete confirmation dialog */
function ScreenDelete({ go, med }) {
  med = med || window.SC_SEED[1];
  return (
    <div style={{ ...sBase }}>
      <div className="sc-bg-light" style={{ position: "absolute", inset: 0, filter: "blur(7px)", transform: "scale(1.05)" }}>
        <div style={{ padding: `70px ${PX}px` }}><div className="t-h1" style={{ opacity: .4 }}>{med.name}</div><div className="card" style={{ height: 120, marginTop: 20, opacity: .5 }}/></div>
      </div>
      <div style={{ position: "absolute", inset: 0, background: "rgba(4,52,44,0.4)", display: "flex", alignItems: "center", justifyContent: "center", padding: PX }} onClick={() => go("edit", med.id)}>
        <div className="glass-light rise" style={{ width: "100%", padding: 26, textAlign: "center" }} onClick={e => e.stopPropagation()}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "rgba(192,73,47,0.1)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}><Icon name="trash" size={26} color="var(--danger)"/></div>
          <div className="t-h2" style={{ fontSize: 23 }}>Remove {med.name}?</div>
          <div className="t-body" style={{ color: "var(--gray)", marginTop: 8 }}>This deletes the medication and its reminder history. You can't undo this.</div>
          <button className="btn btn-danger" style={{ marginTop: 22, background: "var(--danger)", color: "#fff", border: "none" }} onClick={() => go("home")}>Remove medication</button>
          <button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => go("edit", med.id)}>Keep it</button>
        </div>
      </div>
    </div>
  );
}

/* 13 — Empty state */
function ScreenEmpty({ go }) {
  return (
    <div className="sc-bg-light" style={{ ...sBase, alignItems: "center", justifyContent: "center", padding: PX, textAlign: "center" }}>
      <div className="t-h1" style={{ fontSize: 32 }}>Nothing scheduled<br/>yet.</div>
      <div className="t-body" style={{ color: "var(--gray)", marginTop: 12, maxWidth: 260 }}>Add your first medication and we'll remind you when it's time.</div>
      <div className="glass-light" style={{ marginTop: 28, padding: 22, width: "100%", maxWidth: 300, display: "flex", flexDirection: "column", alignItems: "center", gap: 14, cursor: "pointer" }} onClick={() => go("quickadd")}>
        <div style={{ width: 60, height: 60, borderRadius: "50%", background: "var(--sc-accent)", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={30} color="#fff" stroke={2.2}/></div>
        <div className="t-ui" style={{ fontSize: 16, fontWeight: 500, color: "var(--ink)" }}>Add a medication</div>
      </div>
    </div>
  );
}

Object.assign(window, { ScreenHome, ScreenQuickAdd, ScreenDetail, ScreenEdit, ScreenDelete, ScreenEmpty, MedRow });
