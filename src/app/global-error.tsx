"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", background: "#f8f7fc", color: "#242238" }}>
        <div style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Something went wrong</h1>
          <p style={{ color: "#716f86" }}>Please try again. If this keeps happening, check your Supabase configuration.</p>
          <button onClick={reset} style={{ marginTop: 16, padding: "8px 16px", borderRadius: 10, border: 0, background: "#6b5ae3", color: "#fff", fontWeight: 700 }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
