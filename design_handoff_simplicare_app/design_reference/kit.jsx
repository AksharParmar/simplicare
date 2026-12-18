/* SimpliCare app kit — primitives + icons (Lucide path data, MIT). Babel JSX. */

function Icon({ name, size = 24, color = "currentColor", stroke = 2, style }) {
  const P = {
    check: <path d="M20 6 9 17l-5-5"/>,
    home: <g><path d="m3 9.5 9-7 9 7V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></g>,
    plus: <g><path d="M5 12h14"/><path d="M12 5v14"/></g>,
    clock: <g><circle cx="12" cy="12" r="9.5"/><path d="M12 6.5v6l4 2"/></g>,
    bell: <g><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></g>,
    bellOff: <g><path d="M6 8a6 6 0 0 1 9.3-5"/><path d="M18 8c0 7 3 9 3 9H7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M2 2 22 22"/></g>,
    user: <g><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></g>,
    trash: <g><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></g>,
    chevronLeft: <path d="m15 18-6-6 6-6"/>,
    chevronRight: <path d="m9 18 6-6-6-6"/>,
    chevronDown: <path d="m6 9 6 6 6-6"/>,
    pill: <g><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></g>,
    camera: <g><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.2"/></g>,
    sparkles: <g><path d="M12 3l1.7 5.1L19 9.8l-5.3 1.7L12 17l-1.7-5.5L5 9.8l5.3-1.7z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></g>,
    calendar: <g><rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 9.5h18"/></g>,
    flame: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2 2.5z"/>,
    lock: <g><rect x="3.5" y="11" width="17" height="10.5" rx="2.5"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></g>,
    mail: <g><rect x="2" y="4.5" width="20" height="15" rx="2.5"/><path d="m22 7-10 5L2 7"/></g>,
    eye: <g><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></g>,
    eyeOff: <g><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/><path d="M2 2 22 22"/></g>,
    sliders: <g><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></g>,
    shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>,
    x: <path d="M18 6 6 18M6 6l12 12"/>,
    arrowRight: <g><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></g>,
    image: <g><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></g>,
    pencil: <g><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></g>,
    send: <g><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></g>,
    info: <g><circle cx="12" cy="12" r="9.5"/><path d="M12 16.5v-4.5M12 8h.01"/></g>,
    key: <g><circle cx="7.5" cy="15.5" r="5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3"/></g>,
    logout: <g><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></g>,
    activity: <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>,
    moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>,
    sun: <g><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/></g>,
    moonClock: <g><circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/></g>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
         strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
      {P[name]}
    </svg>
  );
}

// circular checkbox used in med rows
function Check({ done, accent = "var(--sc-accent)", size = 26 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", flex: "none",
      border: `1.5px solid ${accent}`, background: done ? "var(--pale)" : "transparent",
      display: "flex", alignItems: "center", justifyContent: "center", transition: "background .15s" }}>
      {done && <Icon name="check" size={size * 0.55} color={accent} stroke={2.6} />}
    </div>
  );
}

function Toggle({ on, onToggle, accent = "var(--sc-accent)" }) {
  return (
    <div onClick={onToggle} style={{ width: 48, height: 28, borderRadius: 999, cursor: "pointer", flex: "none",
      background: on ? accent : "#D3D1C7", position: "relative", transition: "background .2s" }}>
      <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fff", position: "absolute",
        top: 3, left: on ? 23 : 3, transition: "left .2s", boxShadow: "0 1px 3px rgba(0,0,0,.2)" }}/>
    </div>
  );
}

function Pill({ children, tone = "pale", style }) {
  const tones = {
    pale: { background: "var(--pale)", color: "var(--forest)" },
    sage: { background: "var(--sage)", color: "var(--forest)" },
    glass: { background: "rgba(255,255,255,0.16)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)" },
    accent: { background: "var(--sc-accent)", color: "#fff" },
  };
  return <span className="t-ui" style={{ fontSize: 12, fontWeight: 500, padding: "5px 12px",
    borderRadius: 999, display: "inline-flex", alignItems: "center", gap: 6, ...tones[tone], ...style }}>{children}</span>;
}

function SectionLabel({ children, light }) {
  return <div className="t-sec" style={{ padding: "18px 0 8px", color: light ? "rgba(255,255,255,0.6)" : "var(--gray)" }}>{children}</div>;
}

// top header with back chevron
function NavHeader({ title, onBack, light, right }) {
  const col = light ? "#fff" : "var(--ink)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0 14px", minHeight: 40 }}>
      {onBack && <div onClick={onBack} style={{ cursor: "pointer", marginLeft: -6, display: "flex" }}><Icon name="chevronLeft" size={26} color={col}/></div>}
      <div className="t-ui" style={{ fontSize: 17, fontWeight: 500, color: col, flex: 1 }}>{title}</div>
      {right}
    </div>
  );
}

// Wordmark (inline, uses Instrument Serif from page)
function Wordmark({ size = 26, light, accent = "var(--sc-accent)" }) {
  return (
    <span className="t-serif" style={{ fontSize: size, color: light ? "#fff" : "var(--ink)", letterSpacing: "-0.01em" }}>
      Simpli<span style={{ fontStyle: "italic", color: light ? "var(--sage)" : accent }}>care</span>
      <span style={{ color: light ? "var(--sage)" : accent }}>.</span>
    </span>
  );
}

// Floating glass tab bar (Home, Scan, +Add, AI, You)
function TabBar({ go, active }) {
  const items = [
    { ic: "home", label: "Home", route: "home" },
    { ic: "camera", label: "Scan", route: "scancapture" },
    { ic: "sparkles", label: "AI", route: "aichat" },
    { ic: "user", label: "You", route: "profile" },
  ];
  const Item = ({ it }) => {
    const on = active === it.route;
    return (
      <div onClick={() => go(it.route)} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer", padding: "4px 0" }}>
        <Icon name={it.ic} size={22} color={on ? "var(--sc-accent)" : "var(--gray)"} stroke={on ? 2.1 : 1.8}/>
        <span className="t-ui" style={{ fontSize: 10, fontWeight: 500, color: on ? "var(--sc-accent)" : "var(--gray)" }}>{it.label}</span>
      </div>
    );
  };
  return (
    <div style={{ position: "absolute", left: 16, right: 16, bottom: 22, zIndex: 40, display: "flex", alignItems: "center", gap: 10 }}>
      <div className="glass-light" style={{ flex: 1, height: 64, borderRadius: 999, display: "flex", alignItems: "center", padding: "0 8px" }}>
        <Item it={items[0]}/><Item it={items[1]}/>
        <div style={{ width: 56, flex: "none" }}/>
        <Item it={items[2]}/><Item it={items[3]}/>
      </div>
      <div onClick={() => go("quickadd")} aria-label="Add" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: 14, width: 58, height: 58, borderRadius: "50%", background: "var(--sc-accent)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 10px 24px rgba(29,158,117,0.42)", border: "3px solid rgba(255,255,255,0.6)" }}>
        <Icon name="plus" size={26} color="#fff" stroke={2.3}/>
      </div>
    </div>
  );
}

Object.assign(window, { Icon, Check, Toggle, Pill, SectionLabel, NavHeader, Wordmark, TabBar });
