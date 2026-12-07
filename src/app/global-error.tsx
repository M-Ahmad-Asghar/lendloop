"use client";

/** Last-resort boundary: replaces the root layout, so it can't rely on providers or fonts. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en-GB">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#fffdf7", color: "#171717", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <main role="alert" style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 28 }}>LendLoop hit a problem</h1>
          <p>Something went wrong loading the app. Your data is safe.</p>
          <button type="button" onClick={() => retry()} style={{ marginTop: 16, height: 44, padding: "0 20px", border: "2px solid #171717", borderRadius: 8, background: "#ffd400", fontWeight: 700, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
