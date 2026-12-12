import { Navigate, Route, Routes } from "react-router-dom";

export type Session = { role: "ops_viewer" | "ops_manager" | "super_admin" } | null;

// Server enforces authorisation; this guard is only UX (deny by default).
export function App({ session }: { session: Session }) {
  return (
    <Routes>
      <Route path="/login" element={<h1>Sign in</h1>} />
      <Route
        path="/dashboard"
        element={session ? <h1>Dashboard</h1> : <Navigate to="/login" replace />}
      />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
