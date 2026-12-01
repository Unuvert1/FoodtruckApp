"use client";

import { useEffect } from "react";

/**
 * The last boundary: an error thrown by the root layout itself, which every
 * other error.tsx sits inside and therefore cannot catch.
 *
 * It replaces the whole document, so it must render its own <html> and <body>
 * and cannot rely on the app's providers, fonts or stylesheet -- hence the
 * inline styles. Without this file Next shows an unstyled default page that
 * says nothing and offers no way back.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          background: "#fbfaf8",
          color: "#1d2733",
        }}
      >
        <main style={{ maxWidth: "28rem" }}>
          <h1 style={{ fontSize: "28px", margin: 0, letterSpacing: "-0.02em" }}>FoodtruckApp is having a moment</h1>
          <p role="alert" style={{ marginTop: "12px", lineHeight: 1.5, color: "#5c6660" }}>
            Something failed before the page could load. Nothing you have saved is affected.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "20px",
              height: "48px",
              padding: "0 24px",
              fontSize: "16px",
              fontWeight: 600,
              color: "#fbfaf8",
              background: "#1d2733",
              border: 0,
              borderRadius: "12px",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
          {error.digest && (
            <p style={{ marginTop: "24px", fontSize: "13px", color: "#5c6660" }}>
              Reference <code>{error.digest}</code>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
