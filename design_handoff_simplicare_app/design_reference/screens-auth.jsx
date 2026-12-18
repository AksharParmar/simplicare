/* SimpliCare — Auth & onboarding screens (01–07). Depends on kit.jsx */
const { useState: useStateA } = React;

const screenBase = { position: "absolute", inset: 0, display: "flex", flexDirection: "column", overflow: "hidden" };
const padX = 26;

/* 01 — Splash */
function ScreenSplash({ go }) {
  return (
    <div className="sc-bg-forest" style={{ ...screenBase, alignItems: "center", justifyContent: "center", padding: padX }}>
      <div className="rise" style={{ textAlign: "center", marginBottom: 12 }}>
        <div className="t-serif" style={{ fontSize: 60, color: "#fff", letterSpacing: "-0.01em", lineHeight: 1.05 }}>
          Simpli<span className="shimmer-care" style={{ fontStyle: "italic" }}>care</span><span style={{ color: "var(--sage)" }}>.</span>
        </div>
      </div>
      <div className="t-ui fade" style={{ fontSize: 17, fontWeight: 300, color: "rgba(255,255,255,0.7)", animationDelay: ".4s" }}>
        Your health, simplified.
      </div>
      <div style={{ position: "absolute", left: padX, right: padX, bottom: 46, display: "flex", flexDirection: "column", gap: 14 }}>
        <button className="btn btn-glass rise" style={{ animationDelay: ".5s" }} onClick={() => go("onb1")}>Get started</button>
        <div className="t-ui" style={{ textAlign: "center", color: "rgba(255,255,255,0.66)", fontSize: 14 }} onClick={() => go("signin")}>
          I already have an account
        </div>
      </div>
    </div>
  );
}

/* 02–04 — Onboarding */
function Dots({ n, total = 3 }) {
  return <div style={{ display: "flex", gap: 7, justifyContent: "center" }}>
    {Array.from({ length: total }).map((_, i) =>
      <div key={i} style={{ width: i + 1 === n ? 22 : 7, height: 7, borderRadius: 999,
        background: i + 1 === n ? "var(--sage)" : "rgba(255,255,255,0.3)", transition: "width .25s" }}/>)}
  </div>;
}
function ScreenOnboarding({ go, slide = 1 }) {
  const next = slide < 3 ? () => go("onb" + (slide + 1)) : () => go("onbdone");
  return (
    <div className="sc-bg-forest" style={{ ...screenBase, padding: `60px ${padX}px 40px` }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <div className="t-ui" style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, cursor: "pointer" }} onClick={() => go("signup")}>Skip</div>
      </div>
      <div className="rise" key={slide} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 26 }}>
        {slide === 1 && <>
          <div className="glass" style={{ padding: 30, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
            <div style={{ width: 96, height: 96, borderRadius: 26, background: "rgba(255,255,255,0.14)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid rgba(255,255,255,0.25)" }}>
              <Icon name="pill" size={48} color="#fff" stroke={1.6}/>
            </div>
            <Pill tone="glass">Today · 4 doses</Pill>
          </div>
          <div>
            <div className="t-serif" style={{ fontSize: 34, color: "#fff", lineHeight: 1.08 }}>Your medications,<br/><span className="em-care" style={{ color: "var(--sage)" }}>organized</span>.</div>
            <div className="t-ui" style={{ color: "rgba(255,255,255,0.72)", fontSize: 16, marginTop: 12, fontWeight: 300 }}>Every dose, every day — in one calm place.</div>
          </div>
        </>}
        {slide === 2 && <>
          <div className="t-serif" style={{ fontSize: 34, color: "#fff" }}>How it works.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {[["plus","Add your medications","Name, dose and time — once."],["bell","Get gentle reminders","We nudge you when it's time."],["check","Check them off","Tap to mark each dose taken."]].map(([ic,t,d],i) =>
              <div key={i} className="glass" style={{ padding: 18, display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{ width: 46, height: 46, borderRadius: 13, background: "var(--sc-accent)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><Icon name={ic} size={22} color="#fff"/></div>
                <div><div className="t-ui" style={{ color: "#fff", fontSize: 16, fontWeight: 500 }}>{t}</div><div className="t-ui" style={{ color: "rgba(255,255,255,0.66)", fontSize: 13.5 }}>{d}</div></div>
              </div>)}
          </div>
        </>}
        {slide === 3 && <>
          <div className="glass" style={{ padding: 30, display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
            <div style={{ width: 84, height: 84, borderRadius: "50%", background: "rgba(255,255,255,0.14)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid rgba(255,255,255,0.25)" }}>
              <Icon name="bell" size={40} color="#fff" stroke={1.6}/>
            </div>
            <div className="t-serif" style={{ fontSize: 28, color: "#fff" }}>Stay on schedule.</div>
            <div className="t-ui" style={{ color: "rgba(255,255,255,0.72)", fontSize: 15, fontWeight: 300 }}>Allow notifications so we can remind you the moment a dose is due.</div>
          </div>
        </>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <Dots n={slide}/>
        {slide < 3
          ? <button className="btn btn-primary" onClick={next}>Continue</button>
          : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <button className="btn btn-primary" onClick={() => go("signup")}>Allow notifications</button>
              <div className="t-ui" style={{ textAlign: "center", color: "rgba(255,255,255,0.6)", fontSize: 14, cursor: "pointer" }} onClick={() => go("signup")}>Not now</div>
            </div>}
      </div>
    </div>
  );
}

/* 05 — Sign in */
function AuthShell({ children, title, sub, go }) {
  return (
    <div className="sc-bg-forest sc-scroll" style={{ ...screenBase, overflowY: "auto", padding: `70px ${padX}px 40px` }}>
      <Wordmark size={24} light/>
      <div className="t-serif rise" style={{ fontSize: 40, color: "#fff", marginTop: 30, lineHeight: 1.02 }}>{title}</div>
      <div className="t-ui" style={{ color: "rgba(255,255,255,0.7)", fontSize: 16, marginTop: 10, fontWeight: 300 }}>{sub}</div>
      <div style={{ marginTop: 30, display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>
    </div>
  );
}
function GlassField({ label, ph, type = "text" }) {
  return <label><span className="field-label" style={{ color: "rgba(255,255,255,0.7)" }}>{label}</span>
    <input className="field field-glass" type={type} placeholder={ph}/></label>;
}
function ScreenSignIn({ go }) {
  return (
    <AuthShell go={go} title="Welcome back." sub="Sign in to continue your routine.">
      <GlassField label="Email address" ph="you@example.com"/>
      <GlassField label="Password" ph="••••••••" type="password"/>
      <div className="t-ui" style={{ color: "var(--sage)", fontSize: 14, textAlign: "right", marginTop: -4, cursor: "pointer" }} onClick={() => go("forgot")}>Forgot password?</div>
      <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => go("home")}>Sign in</button>
      <div style={{ height: 1, background: "rgba(255,255,255,0.14)", margin: "16px 0 4px" }}/>
      <div className="t-ui" style={{ textAlign: "center", color: "rgba(255,255,255,0.7)", fontSize: 14 }}>New here?
        <span style={{ color: "var(--sage)", fontWeight: 500, cursor: "pointer" }} onClick={() => go("signup")}> Create an account</span></div>
    </AuthShell>
  );
}

/* 06 — Sign up */
function ScreenSignUp({ go }) {
  return (
    <AuthShell go={go} title="Create your account." sub="Takes less than a minute.">
      <GlassField label="Full name" ph="Akshar Patel"/>
      <GlassField label="Email address" ph="you@example.com"/>
      <GlassField label="Password" ph="Choose a password" type="password"/>
      <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => go("onbdone")}>Create account</button>
      <div className="t-ui" style={{ textAlign: "center", color: "rgba(255,255,255,0.7)", fontSize: 14, marginTop: 6 }}>Already have an account?
        <span style={{ color: "var(--sage)", fontWeight: 500, cursor: "pointer" }} onClick={() => go("signin")}> Sign in</span></div>
    </AuthShell>
  );
}

/* 07 — Forgot password */
function ScreenForgot({ go }) {
  const [sent, setSent] = useStateA(false);
  return (
    <div className="sc-bg-forest" style={{ ...screenBase, padding: `70px ${padX}px 40px` }}>
      <NavHeader title="" onBack={() => go("signin")} light/>
      {!sent ? <>
        <div className="t-serif" style={{ fontSize: 38, color: "#fff", marginTop: 10 }}>Reset password.</div>
        <div className="t-ui" style={{ color: "rgba(255,255,255,0.7)", fontSize: 16, marginTop: 10, fontWeight: 300 }}>Enter your email and we'll send a reset link.</div>
        <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          <GlassField label="Email address" ph="you@example.com"/>
          <button className="btn btn-primary" onClick={() => setSent(true)}>Send reset link</button>
        </div>
      </> : <div className="rise" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 18, alignItems: "flex-start" }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--sc-accent)", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={32} color="#fff" stroke={2.4}/></div>
        <div className="t-serif" style={{ fontSize: 34, color: "#fff" }}>Check your inbox.</div>
        <div className="t-ui" style={{ color: "rgba(255,255,255,0.72)", fontSize: 16, fontWeight: 300 }}>We sent a reset link to your email. It may take a minute to arrive.</div>
        <button className="btn btn-glass" style={{ marginTop: 8 }} onClick={() => go("signin")}>Back to sign in</button>
      </div>}
    </div>
  );
}

Object.assign(window, { ScreenSplash, ScreenOnboarding, ScreenSignIn, ScreenSignUp, ScreenForgot });
