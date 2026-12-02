"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", background: "#f8f7fc", color: "#242238" }}>
        <div style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Terjadi kesalahan</h1>
          <p style={{ color: "#716f86" }}>Coba lagi ya. Kalau terus terjadi, periksa konfigurasi Supabase.</p>
          <button onClick={reset} style={{ marginTop: 16, padding: "8px 16px", borderRadius: 10, border: 0, background: "#6b5ae3", color: "#fff", fontWeight: 700 }}>
            Coba lagi
          </button>
        </div>
      </body>
    </html>
  );
}
