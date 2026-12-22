"use client";

// Cloak screen — displays a replica of the securly.com homepage for the first
// 2 seconds after load, then the real client takes over. Uses Securly's actual
// brand palette, Metropolis font, logo, favicon and homepage copy.

import React from "react";

const TITLE = "Securly | K-12 Student Safety & Web Filtering Platform";
const FAVICON = "/securly/favicons/favicon-32x32.webp";

const NAVY_950 = "#00264d";
const NAVY_900 = "#003973";
const BLUE_600 = "#0073e6";
const BLUE_100 = "#b9d9ff";
const BLUE_50 = "#ecf3ff";
const CYAN = "#00e5ff";
const INK_900 = "#171b1f";
const INK_700 = "#3d4852";
const INK_600 = "#505e6b";
const INK_500 = "#637481";
const INK_400 = "#8aa1b8";
const INK_300 = "#b0cceb";
const INK_200 = "#dae5ee";

const YEAR = new Date().getFullYear();

const PRODUCTS: { name: string; desc: string; letter: string }[] = [
  { name: "Securly Filter", letter: "F", desc: "The first cloud-native content filter built specifically for K-12. Protect students on any device, anywhere." },
  { name: "AI Transparency", letter: "A", desc: "Get the visibility and control needed to embrace AI safely across your district." },
  { name: "Securly Aware", letter: "A", desc: "Online student wellness visibility with 24/7 monitoring of your students' digital lives." },
  { name: "Securly Classroom", letter: "C", desc: "Classroom management for teachers — keep students focused and engaged, wherever they learn." },
  { name: "Securly Pass", letter: "P", desc: "Digital hall passes and campus movement that keep students accountable and in class." },
  { name: "Securly Home", letter: "H", desc: "Screen time usage insights and parental controls that bring families into the conversation." },
  { name: "Securly Reveal", letter: "R", desc: "Securly-managed alert analysis that turns signals into actionable student safety insights." },
];

const SOLUTIONS = ["Digital Safety", "AI Governance", "Student Wellness", "Classroom Management", "Campus Movement"];
const PRODUCT_LINKS = ["Filter", "Aware", "On-Call", "Classroom", "MDM", "Home", "Reveal", "Pass", "Flex"];
const COMPANY = ["About", "Contact", "Careers", "Trust & Safety", "Securly Support"];
const RESOURCES = ["Case Studies", "Blog", "Product briefs", "Newsroom", "Webinars", "Lookup tool"];

export function CloakScreen() {
  // Swap the tab title + favicon to Securly's while cloaked; restore on exit.
  React.useEffect(() => {
    const prevTitle = document.title;
    const prevIcon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const prevHref = prevIcon?.getAttribute("href") ?? null;
    document.title = TITLE;
    const icon = prevIcon ?? document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
    icon.setAttribute("href", FAVICON);
    return () => {
      document.title = prevTitle;
      if (prevHref !== null) icon.setAttribute("href", prevHref);
    };
  }, []);

  return (
    <div className="securly-cloak" style={{ position: "fixed", inset: 0, zIndex: 9999, background: "#fff", overflowY: "auto", WebkitFontSmoothing: "antialiased" }}>
      <style>{CLOAK_CSS}</style>

      {/* ── Header ─────────────────────────────────────────── */}
      <header style={{ background: "#fff", borderBottom: `1px solid ${INK_200}`, position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", height: 64, display: "flex", alignItems: "center", gap: 32 }}>
          <a href="https://www.securly.com" aria-label="Securly home" style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <img src="/securly/securly-logo.svg" alt="Securly" style={{ height: 26, width: "auto", display: "block" }} />
          </a>
          <nav aria-label="Main" style={{ display: "flex", alignItems: "center", gap: 26, flex: 1 }} className="s-mainnav">
            {["Solutions", "Products", "Resources"].map((item) => (
              <a key={item} href={`https://www.securly.com/${item.toLowerCase()}`} style={{ color: INK_700, fontSize: 15, fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 5 }}>
                {item}
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" stroke={INK_500} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </a>
            ))}
          </nav>
          <div style={{ display: "flex", alignItems: "center", gap: 20, marginLeft: "auto" }} className="s-headercta">
            <a href="https://www.securly.com/contact" style={{ color: INK_700, fontSize: 15, fontWeight: 500 }}>Login</a>
            <a href="https://www.securly.com/contact" style={{ background: BLUE_600, color: "#fff", fontSize: 15, fontWeight: 600, padding: "10px 20px", borderRadius: 8, whiteSpace: "nowrap" }}>Get a demo</a>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ───────────────────────────────────────────── */}
        <section style={{ background: `radial-gradient(1200px 500px at 50% -10%, rgba(0,229,255,0.14), transparent 60%), ${NAVY_950}`, padding: "84px 24px 64px", textAlign: "center" }}>
          <div style={{ maxWidth: 960, margin: "0 auto" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, border: "1px solid rgba(0,229,255,0.45)", color: CYAN, fontSize: 13, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", padding: "7px 16px", borderRadius: 999 }}>
              Introducing safetyOS
            </span>
            <h1 style={{ color: "#fff", fontSize: "clamp(38px, 6vw, 62px)", fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.02em", margin: "26px auto 0", maxWidth: 880 }}>
              Keep every student safe, secure, and ready to learn
            </h1>
            <p style={{ color: BLUE_100, fontSize: 18, lineHeight: 1.6, margin: "22px auto 0", maxWidth: 640 }}>
              Securly safetyOS brings together every layer of K-12 student safety into one intelligent platform.
            </p>
            <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 34, flexWrap: "wrap" }}>
              <a href="https://www.securly.com/contact" style={{ background: CYAN, color: NAVY_950, fontSize: 16, fontWeight: 700, padding: "14px 28px", borderRadius: 10 }}>Get a demo</a>
              <a href="https://www.securly.com/safetyos" style={{ border: "1px solid rgba(255,255,255,0.35)", color: "#fff", fontSize: 16, fontWeight: 600, padding: "14px 28px", borderRadius: 10 }}>See how safetyOS works</a>
            </div>
            <div style={{ marginTop: 58, display: "flex", justifyContent: "center" }}>
              <img src="/securly/safetyos-shield.png" alt="Securly safetyOS platform" style={{ width: "100%", maxWidth: 560, height: "auto", borderRadius: 16, boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }} />
            </div>
          </div>
        </section>

        {/* ── Stats ──────────────────────────────────────────── */}
        <section style={{ background: NAVY_950, padding: "0 24px 88px" }}>
          <div className="s-stats" style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
            {[
              { v: "18.6B+", l: "sites filtered per month" },
              { v: "20M+", l: "students supported" },
              { v: "2,400+", l: "lives saved" },
            ].map((s) => (
              <div key={s.l} style={{ background: "rgba(0,57,115,0.55)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "26px 20px", textAlign: "center" }}>
                <div style={{ color: "#fff", fontSize: 38, fontWeight: 700, letterSpacing: "-0.02em" }}>{s.v}</div>
                <div style={{ color: BLUE_100, fontSize: 15, marginTop: 6 }}>{s.l}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Products ───────────────────────────────────────── */}
        <section style={{ background: "#fff", padding: "88px 24px" }}>
          <div style={{ maxWidth: 1160, margin: "0 auto", textAlign: "center" }}>
            <h2 style={{ color: INK_900, fontSize: "clamp(28px, 4vw, 40px)", fontWeight: 700, letterSpacing: "-0.02em" }}>
              All the safety tools you need to power your school district
            </h2>
            <p style={{ color: INK_600, fontSize: 17, lineHeight: 1.6, maxWidth: 720, margin: "16px auto 0" }}>
              Each Securly product is purpose-built for K-12 and to be the best at its job. Together, they give your team fewer things to manage and more ways to keep students safe.
            </p>
            <div className="s-products" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18, marginTop: 48, textAlign: "left" }}>
              {PRODUCTS.map((p) => (
                <div key={p.name} style={{ border: `1px solid ${INK_200}`, borderRadius: 16, padding: 24, background: "#fff" }}>
                  <div style={{ width: 44, height: 44, borderRadius: 10, background: BLUE_50, color: BLUE_600, fontWeight: 700, fontSize: 19, display: "flex", alignItems: "center", justifyContent: "center" }}>{p.letter}</div>
                  <h3 style={{ color: INK_900, fontSize: 18, fontWeight: 700, margin: "16px 0 0" }}>{p.name}</h3>
                  <p style={{ color: INK_600, fontSize: 14, lineHeight: 1.55, margin: "8px 0 0" }}>{p.desc}</p>
                  <a href="https://www.securly.com/filter" style={{ color: BLUE_600, fontSize: 14, fontWeight: 600, display: "inline-block", marginTop: 14 }}>Learn more →</a>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Certifications ─────────────────────────────────── */}
        <section style={{ background: BLUE_50, padding: "56px 24px", textAlign: "center" }}>
          <h2 style={{ color: INK_900, fontSize: 22, fontWeight: 700 }}>Our data and privacy and security certifications</h2>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 26 }}>
            {["SOC 2 Type II", "GDPR", "COPPA", "FERPA", "ISO 27001", "1EdTech"].map((c) => (
              <span key={c} style={{ background: "#fff", border: `1px solid ${INK_200}`, color: INK_700, fontSize: 14, fontWeight: 600, padding: "10px 20px", borderRadius: 999 }}>{c}</span>
            ))}
          </div>
        </section>

        {/* ── Testimonials ───────────────────────────────────── */}
        <section style={{ background: "#fff", padding: "88px 24px" }}>
          <div style={{ maxWidth: 1040, margin: "0 auto" }}>
            <h2 style={{ color: INK_900, fontSize: "clamp(26px, 3.6vw, 36px)", fontWeight: 700, textAlign: "center", letterSpacing: "-0.02em" }}>
              What schools and districts say about Securly
            </h2>
            <div className="s-quotes" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginTop: 44 }}>
              <blockquote style={{ background: BLUE_50, borderRadius: 16, padding: 30, margin: 0 }}>
                <p style={{ color: INK_700, fontSize: 17, lineHeight: 1.6, margin: 0 }}>&ldquo;There&rsquo;s no problem that I can think of that sticks out right now where Securly hasn&rsquo;t been able to solve it.&rdquo;</p>
                <footer style={{ color: INK_500, fontSize: 14, marginTop: 18 }}>
                  <strong style={{ color: INK_900 }}>Kevin Eshelman</strong>
                  <br />Director of Technology, Everett Area School District (PA)
                </footer>
              </blockquote>
              <blockquote style={{ background: BLUE_50, borderRadius: 16, padding: 30, margin: 0 }}>
                <p style={{ color: INK_700, fontSize: 17, lineHeight: 1.6, margin: 0 }}>&ldquo;Securly&rsquo;s site categorization has been so effective that we have not received a single request to unblock a site.&rdquo;</p>
                <footer style={{ color: INK_500, fontSize: 14, marginTop: 18 }}>
                  <strong style={{ color: INK_900 }}>Technology Director</strong>
                  <br />K-12 School District
                </footer>
              </blockquote>
            </div>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────── */}
        <section style={{ background: `radial-gradient(900px 380px at 50% 120%, rgba(0,229,255,0.16), transparent 60%), ${NAVY_950}`, padding: "88px 24px", textAlign: "center" }}>
          <h2 style={{ color: "#fff", fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 700, letterSpacing: "-0.02em" }}>See how safetyOS can help your district</h2>
          <p style={{ color: BLUE_100, fontSize: 17, margin: "14px auto 0", maxWidth: 560 }}>Get a personalized walkthrough of the platform trusted by 26,000+ schools.</p>
          <a href="https://www.securly.com/contact" style={{ display: "inline-block", background: CYAN, color: NAVY_950, fontSize: 16, fontWeight: 700, padding: "14px 30px", borderRadius: 10, marginTop: 30 }}>Get a personalized demo</a>
        </section>
      </main>

      {/* ── Footer ─────────────────────────────────────────── */}
      <footer style={{ background: "#001a33", padding: "64px 24px 32px" }}>
        <div className="s-footer" style={{ maxWidth: 1160, margin: "0 auto", display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr 1fr 1fr", gap: 32 }}>
          <div>
            <div style={{ color: "#fff", fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>securly</div>
            <p style={{ color: INK_400, fontSize: 14, lineHeight: 1.6, marginTop: 14, maxWidth: 240 }}>The Student Safety Company. Keeping every student safe, secure, and ready to learn.</p>
          </div>
          {[
            { h: "Solutions", items: SOLUTIONS },
            { h: "Products", items: PRODUCT_LINKS },
            { h: "Company", items: COMPANY },
            { h: "Resources", items: RESOURCES },
          ].map((col) => (
            <div key={col.h}>
              <h3 style={{ color: "#fff", fontSize: 15, fontWeight: 700, margin: 0 }}>{col.h}</h3>
              <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0", display: "flex", flexDirection: "column", gap: 9 }}>
                {col.items.map((it) => (
                  <li key={it}><a href="https://www.securly.com" style={{ color: INK_400, fontSize: 14 }}>{it}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div style={{ maxWidth: 1160, margin: "48px auto 0", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 22, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <span style={{ color: INK_500, fontSize: 13 }}>© {YEAR} Securly, Inc. All rights reserved.</span>
          <span style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
            {["Privacy Policy", "GDPR", "COPPA", "Terms of Service", "Accessibility Statement"].map((l) => (
              <a key={l} href="https://www.securly.com/privacy" style={{ color: INK_500, fontSize: 13 }}>{l}</a>
            ))}
          </span>
        </div>
      </footer>
    </div>
  );
}

const CLOAK_CSS = `
.securly-cloak, .securly-cloak * { font-family: "Metropolis", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; box-sizing: border-box; }
.securly-cloak a { text-decoration: none; }
@font-face { font-family: "Metropolis"; src: url("/securly/fonts/MetropolisRegular.otf") format("opentype"); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: "Metropolis"; src: url("/securly/fonts/MetropolisMedium.otf") format("opentype"); font-weight: 500; font-style: normal; font-display: swap; }
@font-face { font-family: "Metropolis"; src: url("/securly/fonts/MetropolisSemiBold.otf") format("opentype"); font-weight: 600; font-style: normal; font-display: swap; }
@font-face { font-family: "Metropolis"; src: url("/securly/fonts/MetropolisBold.otf") format("opentype"); font-weight: 700; font-style: normal; font-display: swap; }
@media (max-width: 1024px) {
  .s-products { grid-template-columns: repeat(2, 1fr) !important; }
  .s-footer { grid-template-columns: 1fr 1fr !important; }
}
@media (max-width: 768px) {
  .s-mainnav, .s-headercta a:first-child { display: none !important; }
  .s-stats { grid-template-columns: 1fr !important; }
  .s-quotes { grid-template-columns: 1fr !important; }
  .s-products { grid-template-columns: 1fr !important; }
  .s-footer { grid-template-columns: 1fr !important; }
}
`;
