/* SimpliCare — Profile/settings (20–22) + utility (23–24). Depends on kit.jsx */
const { useState: useStP } = React;
const sBp = { position: "absolute", inset: 0, display: "flex", flexDirection: "column", overflow: "hidden" };
const PXp = 24;
const ASSET = "../assets/";

function Row({ icon, label, value, onClick, danger, last }) {
  return (
    <div onClick={onClick} style={{ display: "flex", alignItems: "center", gap: 14, padding: "15px 0", cursor: "pointer",
      borderTop: "1px solid rgba(0,0,0,0.06)", borderTopWidth: last === "first" ? 0 : 1 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: danger ? "rgba(192,73,47,0.08)" : "var(--pale)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
        <Icon name={icon} size={18} color={danger ? "var(--danger)" : "var(--sc-accent)"} stroke={1.9}/>
      </div>
      <span className="t-ui" style={{ flex: 1, fontSize: 15.5, fontWeight: 500, color: danger ? "var(--danger)" : "var(--ink)" }}>{label}</span>
      {value && <span className="t-ui" style={{ fontSize: 14, color: "var(--gray)" }}>{value}</span>}
      {!danger && <Icon name="chevronRight" size={18} color="#C9C8C2"/>}
    </div>
  );
}

/* logo picker (lives in settings, per spec) */
function LogoPicker() {
  const opts = [
    ["icon-monogram-forest.svg","Monogram"],["icon-monogram-teal.svg","Teal"],["icon-monogram-pale.svg","Pale"],
    ["icon-capsule-forest.svg","Capsule"],["icon-capsule-teal.svg","Capsule teal"],
  ];
  const [sel, setSel] = useStP(0);
  return (
    <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4 }} className="sc-scroll">
      {opts.map(([f,l],i) => <div key={i} onClick={() => setSel(i)} style={{ flex: "none", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, cursor: "pointer" }}>
        <div style={{ padding: 3, borderRadius: 17, border: `2px solid ${sel === i ? "var(--sc-accent)" : "transparent"}` }}>
          <img src={ASSET + f} width="54" height="54" style={{ display: "block", borderRadius: 13 }} alt={l}/>
        </div>
        <span className="t-cap" style={{ color: sel === i ? "var(--sc-accent)" : "var(--gray)" }}>{l}</span>
      </div>)}
    </div>
  );
}

/* 20 — Profile main */
function ScreenProfile({ go }) {
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sBp, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PXp}px 40px` }}>
        <NavHeader title="" onBack={() => go("home")}/>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginTop: 4 }}>
          <div style={{ width: 84, height: 84, borderRadius: "50%", background: "var(--pale)", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="user" size={38} color="var(--forest)"/></div>
          <div style={{ textAlign: "center" }}>
            <div className="t-h2" style={{ fontSize: 26 }}>Akshar Patel</div>
            <div className="t-cap" style={{ marginTop: 2 }}>akshar@example.com</div>
          </div>
        </div>

        <SectionLabel>Care</SectionLabel>
        <div className="card" style={{ padding: "2px 16px" }}>
          <Row icon="bell" label="Reminders" value="On" onClick={() => go("notif")} last="first"/>
          <Row icon="calendar" label="Adherence" onClick={() => go("calendar")}/>
          <Row icon="flame" label="Streak & stats" onClick={() => go("stats")}/>
          <Row icon="sparkles" label="SimpliCare AI" onClick={() => go("aichat")}/>
        </div>

        <SectionLabel>Appearance · App icon</SectionLabel>
        <div className="card" style={{ padding: 16 }}><LogoPicker/></div>

        <SectionLabel>Account</SectionLabel>
        <div className="card" style={{ padding: "2px 16px" }}>
          <Row icon="shield" label="Account & security" onClick={() => go("account")} last="first"/>
          <Row icon="info" label="Help & support" onClick={() => {}}/>
        </div>
        <button className="btn btn-ghost" style={{ marginTop: 24 }} onClick={() => go("signin")}>Sign out</button>
      </div>
    </div>
  );
}

/* 21 — Notification preferences */
function ScreenNotif({ go }) {
  const [meds, setMeds] = useStP(window.SC_SEED.map(m => ({ ...m, notify: true })));
  const [quiet, setQuiet] = useStP(true);
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sBp, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PXp}px 40px` }}>
        <NavHeader title="Reminders" onBack={() => go("profile")}/>
        <SectionLabel>Per medication</SectionLabel>
        <div className="card" style={{ padding: "2px 16px" }}>
          {meds.map((m,i) => <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 0", borderTop: i === 0 ? "none" : "1px solid rgba(0,0,0,0.06)" }}>
            <div style={{ flex: 1 }}><div className="t-ui" style={{ fontSize: 15.5, fontWeight: 500, color: "var(--ink)" }}>{m.name}</div><div className="t-cap">{m.time}</div></div>
            <Toggle on={m.notify} onToggle={() => setMeds(ms => ms.map(x => x.id === m.id ? { ...x, notify: !x.notify } : x))}/>
          </div>)}
        </div>
        <SectionLabel>Timing</SectionLabel>
        <div className="card" style={{ padding: "2px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", padding: "15px 0" }}>
            <span className="t-ui" style={{ flex: 1, fontSize: 15.5, fontWeight: 500 }}>Reminder lead time</span>
            <span className="t-ui" style={{ fontSize: 14, color: "var(--gray)", marginRight: 8 }}>10 min before</span><Icon name="chevronRight" size={18} color="#C9C8C2"/>
          </div>
          <div style={{ display: "flex", alignItems: "center", padding: "15px 0", borderTop: "1px solid rgba(0,0,0,0.06)" }}>
            <div style={{ flex: 1 }}><span className="t-ui" style={{ fontSize: 15.5, fontWeight: 500 }}>Quiet hours</span><div className="t-cap">10:00 PM – 7:00 AM</div></div>
            <Toggle on={quiet} onToggle={() => setQuiet(q => !q)}/>
          </div>
        </div>
      </div>
    </div>
  );
}

/* 22 — Account & security */
function ScreenAccount({ go }) {
  return (
    <div className="sc-bg-light sc-scroll" style={{ ...sBp, overflowY: "auto" }}>
      <div style={{ padding: `56px ${PXp}px 40px` }}>
        <NavHeader title="Account & security" onBack={() => go("profile")}/>
        <SectionLabel>Profile</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label><span className="field-label">Display name</span><input className="field" defaultValue="Akshar Patel"/></label>
          <label><span className="field-label">Email</span><input className="field" defaultValue="akshar@example.com"/></label>
        </div>
        <SectionLabel>Security</SectionLabel>
        <div className="card" style={{ padding: "2px 16px" }}>
          <Row icon="key" label="Change password" onClick={() => {}} last="first"/>
          <Row icon="mail" label="Change email" onClick={() => {}}/>
        </div>
        <SectionLabel>Danger zone</SectionLabel>
        <div className="card" style={{ padding: "2px 16px", borderColor: "rgba(192,73,47,0.2)" }}>
          <Row icon="logout" label="Sign out" danger onClick={() => go("signin")} last="first"/>
          <Row icon="trash" label="Delete account" danger onClick={() => {}}/>
        </div>
      </div>
    </div>
  );
}

/* 23 — Onboarding complete */
function ScreenOnbDone({ go }) {
  const marks = [[18,"12%",18],[80,"22%",-12],[300,"30%",14],[40,"70%",-16],[280,"76%",12],[150,"86%",-10]];
  return (
    <div className="sc-bg-forest" style={{ ...sBp, alignItems: "center", justifyContent: "center", padding: PXp, textAlign: "center" }}>
      {marks.map(([x,y,r],i) => <div key={i} style={{ position: "absolute", left: x, top: y, transform: `rotate(${r}deg)`,
        width: 10, height: 10, borderRadius: 3, background: i % 2 ? "var(--sage)" : "var(--teal)", opacity: 0.8 }} className="fade"/>)}
      <div className="rise" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div style={{ width: 80, height: 80, borderRadius: "50%", background: "var(--sc-accent)", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={42} color="#fff" stroke={2.4}/></div>
        <div className="t-serif" style={{ fontSize: 44, color: "#fff", lineHeight: 1.02 }}>You're<br/>all set.</div>
        <div className="t-ui" style={{ fontSize: 16, color: "rgba(255,255,255,0.72)", fontWeight: 300, maxWidth: 260 }}>Your routine is ready. We'll remind you the moment a dose is due.</div>
      </div>
      <div style={{ position: "absolute", left: PXp, right: PXp, bottom: 46 }}>
        <button className="btn btn-primary" onClick={() => go("home")}>Go to my medications</button>
      </div>
    </div>
  );
}

/* 24 — Push notification preview (lock screen) */
function ScreenPush({ go }) {
  return (
    <div className="sc-bg-forest" style={{ ...sBp, padding: 0 }}>
      <div onClick={() => go("home")} style={{ position: "absolute", top: 54, left: 20, cursor: "pointer", zIndex: 3 }}><Icon name="chevronLeft" size={26} color="#fff"/></div>
      <div style={{ position: "absolute", top: 70, left: 0, right: 0, textAlign: "center", color: "#fff" }}>
        <div className="t-ui" style={{ fontSize: 15, opacity: 0.8 }}>Wednesday, May 28</div>
        <div className="t-serif" style={{ fontSize: 72, lineHeight: 1.05 }}>8:00</div>
      </div>
      <div style={{ position: "absolute", top: 230, left: 16, right: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="glass" style={{ padding: 14, display: "flex", gap: 12, alignItems: "center" }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, flex: "none", backgroundImage: "var(--sc-app-icon)", backgroundSize: "cover" }}/>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span className="t-ui" style={{ color: "#fff", fontSize: 13, fontWeight: 500 }}>SIMPLICARE</span><span className="t-ui" style={{ color: "rgba(255,255,255,0.6)", fontSize: 12 }}>now</span></div>
            <div className="t-ui" style={{ color: "#fff", fontSize: 14.5, fontWeight: 500, marginTop: 2 }}>Time for Metformin</div>
            <div className="t-ui" style={{ color: "rgba(255,255,255,0.78)", fontSize: 13.5 }}>500 mg · 1 tablet, with food.</div>
          </div>
        </div>
        <div className="glass" style={{ padding: 14, display: "flex", gap: 12, alignItems: "center", opacity: 0.85 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, flex: "none", backgroundImage: "var(--sc-app-icon)", backgroundSize: "cover" }}/>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span className="t-ui" style={{ color: "#fff", fontSize: 13, fontWeight: 500 }}>SIMPLICARE</span><span className="t-ui" style={{ color: "rgba(255,255,255,0.6)", fontSize: 12 }}>9:00 PM</span></div>
            <div className="t-ui" style={{ color: "#fff", fontSize: 14.5, fontWeight: 500, marginTop: 2 }}>Evening dose coming up</div>
            <div className="t-ui" style={{ color: "rgba(255,255,255,0.78)", fontSize: 13.5 }}>Atorvastatin at bedtime.</div>
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", bottom: 30, left: 0, right: 0, textAlign: "center" }}>
        <Pill tone="glass">Lock-screen reminder preview</Pill>
      </div>
    </div>
  );
}

Object.assign(window, { ScreenProfile, ScreenNotif, ScreenAccount, ScreenOnbDone, ScreenPush, LogoPicker });
