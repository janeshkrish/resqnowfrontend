const NUMBER = /^[-+]?\d+(\.\d+)?$/;

/**
 * One cell of a CSV file. Spreadsheets run text that starts with = + - or @ as a formula, so a name
 * like that gets a single quote in front and is shown as it was typed. Plain numbers stay numbers.
 */
export function csvCell(value: unknown): string {
  if (value == null) return "";
  let text = String(value);
  if (/^\s*[=+\-@]/.test(text) && !NUMBER.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
