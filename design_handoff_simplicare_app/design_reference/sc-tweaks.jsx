/* SimpliCare — Tweaks wiring (shared by gallery.html + app.html). Depends on tweaks-panel.jsx */
const SC_TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "glass": 18,
  "accent": "teal",
  "radius": "soft",
  "logo": "icon-monogram-forest.svg"
}/*EDITMODE-END*/;

const SC_ACCENT = { teal: ["#1D9E75","#04342C"], forest: ["#115E4A","#04342C"], sage: ["#3FB489","#04342C"] };
const SC_RADIUS = { soft: ["22px","14px"], sharp: ["10px","8px"] };
const SC_ASSET = "../assets/";

function scApplyTweaks(t) {
  const r = document.documentElement.style;
  r.setProperty("--sc-blur", (t.glass ?? 18) + "px");
  const [a, ink] = SC_ACCENT[t.accent] || SC_ACCENT.teal;
  r.setProperty("--sc-accent", a);
  r.setProperty("--sc-accent-ink", ink);
  const [rad, radSm] = SC_RADIUS[t.radius] || SC_RADIUS.soft;
  r.setProperty("--sc-radius", rad);
  r.setProperty("--sc-radius-sm", radSm);
  r.setProperty("--sc-app-icon", `url(${SC_ASSET}${t.logo})`);
}

function useSCTweaks() {
  const [t, setTweak] = useTweaks(SC_TWEAK_DEFAULTS);
  React.useEffect(() => scApplyTweaks(t), [t]);
  return [t, setTweak];
}

function SCTweakPanel({ t, setTweak }) {
  return (
    <TweaksPanel title="Tweaks">
      <TweakSection label="Surface" />
      <TweakSlider label="Glass blur" value={t.glass} min={0} max={30} step={2} unit="px"
        onChange={v => setTweak("glass", v)} />
      <TweakRadio label="Corners" value={t.radius} options={["soft", "sharp"]}
        onChange={v => setTweak("radius", v)} />
      <TweakSection label="Brand" />
      <TweakColor label="Accent" value={SC_ACCENT[t.accent][0]}
        options={[SC_ACCENT.teal[0], SC_ACCENT.forest[0], SC_ACCENT.sage[0]]}
        onChange={v => setTweak("accent", v === SC_ACCENT.forest[0] ? "forest" : v === SC_ACCENT.sage[0] ? "sage" : "teal")} />
      <TweakSelect label="App icon" value={t.logo}
        options={[
          { value: "icon-monogram-forest.svg", label: "Monogram · forest" },
          { value: "icon-monogram-teal.svg", label: "Monogram · teal" },
          { value: "icon-monogram-pale.svg", label: "Monogram · pale" },
          { value: "icon-capsule-forest.svg", label: "Capsule · forest" },
          { value: "icon-capsule-teal.svg", label: "Capsule · teal" },
        ]}
        onChange={v => setTweak("logo", v)} />
    </TweaksPanel>
  );
}
Object.assign(window, { SC_TWEAK_DEFAULTS, useSCTweaks, SCTweakPanel, scApplyTweaks });
