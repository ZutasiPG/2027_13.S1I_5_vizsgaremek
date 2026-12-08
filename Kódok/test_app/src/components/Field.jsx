export default function Field({ label, error, id, ...inputProps }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? "true" : "false"} {...inputProps} />
      {error ? <p className="field-error">{error}</p> : null}
    </div>
  );
}
