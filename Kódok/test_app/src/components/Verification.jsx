import { useState } from "react";
import Field from "./Field.jsx";

const CODE = "0000";

function maskEmail(email) {
  const [name, domain] = email.split("@");
  if (!domain) return email;
  return `${name.slice(0, 2)}${"*".repeat(Math.max(name.length - 2, 1))}@${domain}`;
}

function maskPhone(phone) {
  const digits = phone.replace(/\D/g, "");
  return `***${digits.slice(-3)}`;
}

export default function Verification({ email, phone, busy, error, onConfirm, onBack }) {
  const [codes, setCodes] = useState({ email: "", phone: "" });
  const [errors, setErrors] = useState({});

  function change(event) {
    const { name, value } = event.target;
    setCodes((current) => ({ ...current, [name]: value.replace(/\D/g, "").slice(0, 4) }));
  }

  function submit(event) {
    event.preventDefault();
    const found = {
      email: codes.email === CODE ? "" : "Hibás kód.",
      phone: codes.phone === CODE ? "" : "Hibás kód."
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    onConfirm();
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>Kétlépcsős megerősítés</h2>
      <p className="form-lead">
        Küldtünk egy 4 jegyű kódot a(z) {maskEmail(email)} címre és egy másikat a(z) {maskPhone(phone)} végű telefonszámra.
      </p>

      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}

      <Field
        id="code-email"
        label="E-mailben kapott kód"
        name="email"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={4}
        value={codes.email}
        onChange={change}
        error={errors.email}
      />
      <Field
        id="code-phone"
        label="SMS-ben kapott kód"
        name="phone"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={4}
        value={codes.phone}
        onChange={change}
        error={errors.phone}
      />

      <button className="button" type="submit" disabled={busy}>
        {busy ? "Regisztráció..." : "Megerősítés és regisztráció"}
      </button>

      <p className="switch">
        <button className="link" type="button" onClick={onBack} disabled={busy}>
          Vissza az adatokhoz
        </button>
      </p>
    </form>
  );
}
