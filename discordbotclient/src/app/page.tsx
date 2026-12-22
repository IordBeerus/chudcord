// Entry page — kept only as a fallback. The middleware rewrites "/" to the
// /client route handler, which serves the real Discord web client HTML at the
// root URL, so this component never renders in normal operation. If it ever
// DOES render (middleware bypassed), just reload: "/" is the only entry point
// by design, because the preview gateway only delivers the root document.

export const metadata = { title: "Discord Bot Client" };

export default function Home() {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#313338",
        color: "#b5bac1",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "sans-serif",
      }}
    >
      Loading…
    </div>
  );
}
