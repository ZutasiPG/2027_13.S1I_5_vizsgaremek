import { useState } from "react";
import Field from "./Field.jsx";
import { validateEmail, validatePassword } from "../validation.js";

export default function LoginForm({ onSubmit, onSwitch, busy, error, notice }) {
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});

  function change(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  function submit(event) {
    event.preventDefault();
    const found = {
      email: validateEmail(values.email),
      password: values.password ? "" : "Adja meg a jelszót."
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    onSubmit({ email: values.email.trim(), password: values.password });
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>Bejelentkezés</h2>
      <p className="form-lead">Adja meg a regisztrációkor használt adatait.</p>

      {notice ? <p className="banner banner-ok" role="status">{notice}</p> : null}
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}

      <Field
        id="login-email"
        label="E-mail cím"
        name="email"
        type="email"
        autoComplete="email"
        value={values.email}
        onChange={change}
        error={errors.email}
      />
      <Field
        id="login-password"
        label="Jelszó"
        name="password"
        type="password"
        autoComplete="current-password"
        value={values.password}
        onChange={change}
        error={errors.password}
      />

      <button className="button" type="submit" disabled={busy}>
        {busy ? "Bejelentkezés..." : "Bejelentkezés"}
      </button>

      <p className="switch">
        Még nincs fiókja?{" "}
        <button className="link" type="button" onClick={onSwitch}>
          Regisztráció
        </button>
      </p>
    </form>
  );
}
