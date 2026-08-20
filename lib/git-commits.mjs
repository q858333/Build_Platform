const recordSeparator = "\x1e";
const fieldSeparator = "\x1f";

export function parseRecentCommits(output) {
  return String(output || "")
    .split(recordSeparator)
    .map((record) => record.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((record) => {
      const [hash = "", subject = "", author = "", date = ""] = record.split(fieldSeparator);
      return { hash, subject, author, date };
    });
}
