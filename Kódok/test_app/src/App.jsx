import { useState } from "react";
import LoginForm from "./components/LoginForm.jsx";
import RegisterForm from "./components/RegisterForm.jsx";
import Verification from "./components/Verification.jsx";
import Home from "./components/Home.jsx";
import { login, register, getUser, updateProfile } from "./api.js";
import { getUserId } from "./config.js";

const STORAGE_KEY = "belepes.session";

function readSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [session, setSession] = useState(() => {
    const saved = readSession();
    if (!saved) return null;
    const id = saved.user?.id || getUserId(saved.user, saved.token);
    if (id) return { ...saved, user: { ...saved.user, id: String(id) } };
    return saved;
  });
  const [view, setView] = useState("login");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function goTo(next) {
    setError("");
    setNotice("");
    setView(next);
  }

  async function handleLogin(credentials) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await login(credentials);
      const next = { token: data.token, user: data.user };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSession(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleRegisterDetails(details) {
    setPending(details);
    setError("");
    setView("verify");
  }

  async function handleVerified() {
    setBusy(true);
    setError("");
    try {
      await register(pending);
      setPending(null);
      setNotice("A regisztráció sikeres. Most már bejelentkezhet.");
      setView("login");
    } catch (err) {
      setError(err.message);
      setView("register");
    } finally {
      setBusy(false);
    }
  }

  async function handleProfileUpdate(values) {
    const userId = session.user.id || getUserId(session.user, session.token);
    if (!userId) throw new Error("A felhasználói azonosító nem érhető el.");

    const data = await updateProfile(session.token, userId, values);
    const updatedUser = {
      ...session.user,
      ...(data.user || data.profile || data)
    };
    const normalized = {
      id: updatedUser.id || updatedUser.Id || updatedUser.userId || updatedUser.UserId || userId,
      firstName: updatedUser.firstName || updatedUser.FirstName || values.firstName,
      lastName: updatedUser.lastName || updatedUser.LastName || values.lastName,
      email: updatedUser.email || updatedUser.Email || values.email,
      phone: updatedUser.phone || updatedUser.Phone || values.phone,
      role: updatedUser.role || updatedUser.Role || values.role || "",
      discountCategory: updatedUser.discountCategory || updatedUser.DiscountCategory || values.discountCategory || "none"
    };
    const next = { ...session, user: normalized };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  }

  async function handleProfileLoad() {
    const userId = session.user.id || getUserId(session.user, session.token);
    if (!userId) throw new Error("A felhasználói azonosító nem érhető el.");
    return getUser(session.token, userId);
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setView("login");
  }

  let content;
  if (session) {
    content = <Home user={session.user} onLogout={handleLogout} onLoad={handleProfileLoad} onUpdate={handleProfileUpdate} />;
  } else if (view === "register") {
    content = (
      <RegisterForm
        initial={pending}
        error={error}
        onSubmit={handleRegisterDetails}
        onSwitch={() => goTo("login")}
      />
    );
  } else if (view === "verify") {
    content = (
      <Verification
        email={pending.email}
        phone={pending.phone}
        busy={busy}
        error={error}
        onConfirm={handleVerified}
        onBack={() => goTo("register")}
      />
    );
  } else {
    content = (
      <LoginForm
        busy={busy}
        error={error}
        notice={notice}
        onSubmit={handleLogin}
        onSwitch={() => goTo("register")}
      />
    );
  }

  return (
    <div className="layout">
      <main className="main">
        <div className="panel">{content}</div>
      </main>
    </div>
  );
}
