import { useEffect, useState } from "react";
import Field from "./Field.jsx";
import { validateEmail, validatePhone, validateRequired } from "../validation.js";

export default function Home({ user, onLogout, onLoad, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [values, setValues] = useState({
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    email: user.email || "",
    phone: user.phone || "",
    newPassword: "",
    role: user.role || "passenger",
    discountCategory: user.discountCategory || "none"
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const isAdmin = String(user.role || "").toLowerCase() === "admin";

  useEffect(() => {
    if (!editing || !onLoad) return;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const loaded = await onLoad();
        const source = loaded.user || loaded.profile || loaded;
        setValues((current) => ({
          ...current,
          firstName: source.firstName || source.FirstName || current.firstName,
          lastName: source.lastName || source.LastName || current.lastName,
          email: source.email || source.Email || current.email,
          phone: source.phone || source.Phone || current.phone,
          role: source.role || source.Role || current.role,
          discountCategory: source.discountCategory || source.DiscountCategory || current.discountCategory
        }));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [editing, onLoad]);

  const rows = [
    ["Vezetéknév", user.lastName],
    ["Keresztnév", user.firstName],
    ["E-mail cím", user.email],
    ["Telefonszám", user.phone],
    ["Szerepkör", user.role],
    ["Kedvezmény", user.discountCategory]
  ].filter(([, value]) => value && value !== "none");

  function change(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    const found = {
      lastName: validateRequired(values.lastName, "Adja meg a vezetéknevet."),
      firstName: validateRequired(values.firstName, "Adja meg a keresztnevet."),
      email: validateEmail(values.email),
      phone: validatePhone(values.phone),
      newPassword: values.newPassword && values.newPassword.length < 6
        ? "Az új jelszó legalább 6 karakter legyen."
        : ""
    };
    setFieldErrors(found);
    setError("");
    setNotice("");
    if (Object.values(found).some(Boolean)) return;

    const payload = {
      email: values.email.trim(),
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      phone: values.phone.trim()
    };
    if (values.newPassword.trim()) payload.newPassword = values.newPassword;
    if (isAdmin) {
      payload.role = values.role;
      payload.discountCategory = values.discountCategory;
    }

    setBusy(true);
    try {
      await onUpdate(payload);
      setValues((current) => ({ ...current, newPassword: "" }));
      setNotice("Az adatok sikeresen mentve.");
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setValues({
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      email: user.email || "",
      phone: user.phone || "",
      newPassword: "",
      role: user.role || "passenger",
      discountCategory: user.discountCategory || "none"
    });
    setFieldErrors({});
    setError("");
    setEditing(false);
  }

  return (
    <section className="home">
      <h2>Üdvözöljük!</h2>
      <p className="form-lead">Sikeresen bejelentkezett.</p>

      {notice ? <p className="banner banner-ok" role="status">{notice}</p> : null}

      {editing ? (
        <form className="form" onSubmit={submit} noValidate>
          {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
          {loading ? <p className="form-lead">Adatok betöltése...</p> : null}

          <div className="row">
            <Field id="profile-last" label="Vezetéknév" name="lastName" value={values.lastName} onChange={change} error={fieldErrors.lastName} />
            <Field id="profile-first" label="Keresztnév" name="firstName" value={values.firstName} onChange={change} error={fieldErrors.firstName} />
          </div>
          <Field id="profile-email" label="E-mail cím" name="email" type="email" value={values.email} onChange={change} error={fieldErrors.email} />
          <Field id="profile-phone" label="Telefonszám" name="phone" type="tel" value={values.phone} onChange={change} error={fieldErrors.phone} />
          <Field id="profile-password" label="Új jelszó (hagyd üresen, ha nem változtatod)" name="newPassword" type="password" value={values.newPassword} onChange={change} error={fieldErrors.newPassword} />

          {isAdmin ? (
            <>
              <div className="field">
                <label htmlFor="profile-role">Szerepkör</label>
                <select id="profile-role" name="role" value={values.role} onChange={change}>
                  <option value="passenger">Utas (passenger)</option>
                  <option value="driver">Sofőr (driver)</option>
                  <option value="admin">Adminisztrátor (admin)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="profile-discount">Kedvezmény kategória</label>
                <select id="profile-discount" name="discountCategory" value={values.discountCategory} onChange={change}>
                  <option value="none">Teljes árú (none)</option>
                  <option value="student">Diák (student)</option>
                  <option value="pensioner">Nyugdíjas (pensioner)</option>
                </select>
              </div>
            </>
          ) : null}

          <div className="actions">
            <button className="button" type="submit" disabled={busy || loading}>{busy ? "Mentés..." : "Változások mentése"}</button>
            <button className="button button-quiet" type="button" onClick={cancel} disabled={busy}>Mégse</button>
          </div>
        </form>
      ) : (
        <>
          <dl className="details">
            {rows.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <div className="actions">
            <button className="button" type="button" onClick={() => setEditing(true)}>Adatok szerkesztése</button>
            <button className="button button-quiet" type="button" onClick={onLogout}>Kijelentkezés</button>
          </div>
        </>
      )}
    </section>
  );
}