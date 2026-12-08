const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(value) {
  if (!value.trim()) return "Adja meg az e-mail címet.";
  if (!EMAIL_PATTERN.test(value.trim())) return "Az e-mail cím formátuma nem megfelelő.";
  return "";
}

export function validatePhone(value) {
  const digits = value.replace(/\D/g, "");
  if (!value.trim()) return "Adja meg a telefonszámot.";
  if (digits.length < 9 || digits.length > 15) return "A telefonszám 9 és 15 számjegy között lehet.";
  return "";
}

export function validatePassword(value) {
  if (!value) return "Adja meg a jelszót.";
  if (value.length < 8) return "A jelszó legalább 8 karakter legyen.";
  return "";
}

export function validateRequired(value, message) {
  return value.trim() ? "" : message;
}
