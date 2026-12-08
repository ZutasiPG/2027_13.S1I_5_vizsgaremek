import { useState } from "react";
import Field from "./Field.jsx";
import {
  validateEmail,
  validatePassword,
  validatePhone,
  validateRequired
} from "../validation.js";

export default function RegisterForm({ initial, onSubmit, onSwitch, error }) {
  const [values, setValues] = useState(
    initial || { lastName: "", firstName: "", email: "", phone: "", password: "" }
  );
  const [errors, setErrors] = useState({});

  function change(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  function submit(event) {
    event.preventDefault();
    const found = {
      lastName: validateRequired(values.lastName, "Adja meg a vezetéknevet."),
      firstName: validateRequired(values.firstName, "Adja meg a keresztnevet."),
      email: validateEmail(values.email),
      phone: validatePhone(values.phone),
      password: validatePassword(values.password)
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    onSubmit({
      lastName: values.lastName.trim(),
      firstName: values.firstName.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      password: values.password
    });
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>Regisztráció</h2>
      <p className="form-lead">A következő lépésben megerősítjük az e-mail címét és telefonszámát.</p>

      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}

      <div className="row">
        <Field
          id="reg-last"
          label="Vezetéknév"
          name="lastName"
          autoComplete="family-name"
          value={values.lastName}
          onChange={change}
          error={errors.lastName}
        />
        <Field
          id="reg-first"
          label="Keresztnév"
          name="firstName"
          autoComplete="given-name"
          value={values.firstName}
          onChange={change}
          error={errors.firstName}
        />
      </div>
      <Field
        id="reg-email"
        label="E-mail cím"
        name="email"
        type="email"
        autoComplete="email"
        value={values.email}
        onChange={change}
        error={errors.email}
      />
      <Field
        id="reg-phone"
        label="Telefonszám"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="+36 30 123 4567"
        value={values.phone}
        onChange={change}
        error={errors.phone}
      />
      <Field
        id="reg-password"
        label="Jelszó"
        name="password"
        type="password"
        autoComplete="new-password"
        value={values.password}
        onChange={change}
        error={errors.password}
      />

      <button className="button" type="submit">Tovább a megerősítéshez</button>

      <p className="switch">
        Már van fiókja?{" "}
        <button className="link" type="button" onClick={onSwitch}>
          Bejelentkezés
        </button>
      </p>
    </form>
  );
}
