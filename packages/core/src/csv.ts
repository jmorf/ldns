/** Keep untrusted DNS and certificate values in one literal spreadsheet cell. */
export function csvCell(value: string): string {
  const text = /^(?:[\t\r\n]|\s*[=+@\-])/.test(value) ? "'" + value : value;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
