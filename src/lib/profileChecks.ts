const INDIAN_MOBILE = /^[6-9]\d{9}$/;

/** The 10 digits of an Indian mobile number, however it was typed; "" when it is not one. */
export function indianMobile(value: string): string {
  const text = value.trim();
  if (!/^\+?[\d\s().-]+$/.test(text)) return "";
  const digits = text.replace(/\D/g, "").replace(/^0+/, "").replace(/^91(?=\d{10}$)/, "");
  return INDIAN_MOBILE.test(digits) ? digits : "";
}

/** What is wrong with one of the customer's own details, in words, or "". The server checks the same. */
export function profileProblem(field: "name" | "phone" | "birthday" | "gender", value: string, today = new Date()): string {
  const text = value.trim();
  if (field === "name" && text.length > 120) return "That name is too long. Use at most 120 characters.";
  if (field === "phone" && text && !indianMobile(text)) return "Enter a valid 10-digit mobile number.";
  if (field === "birthday" && text) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!day) return "Enter your birthday as day, month and year.";
    const local = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    if (text > local) return "Your birthday can't be in the future.";
    if (Number(day[1]) < 1900) return "Check the year of your birthday.";
  }
  return "";
}
