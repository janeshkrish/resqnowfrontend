// Phone numbers as they are read out on a call.

const digitsOf = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "").replace(/^91(?=\d{10}$)/, "");

/** +91 98431 22760, as it is read out. */
export function phoneWords(value: string) {
  const digits = digitsOf(value);
  return digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : value;
}
export function telOf(value: string) {
  const digits = digitsOf(value);
  return digits.length === 10 ? `tel:+91${digits}` : `tel:${digits}`;
}
