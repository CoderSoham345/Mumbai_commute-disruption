/** Reads an upstream timestamp as epoch ms, or returns null if it is not a shape we accept. */
export function parseTimestamp(value: unknown): number | null {
  let ms = NaN;
  if (typeof value === "number") {
    // Below 1e11 it is seconds: as ms that is 1973, and 1e11 seconds is the year 5138.
    ms = value < 1e11 ? value * 1000 : value;
  } else if (typeof value === "string") {
    // Our own formatIST output, "28/12/2026, 15:30:00", rearranged into ISO order.
    const iso = value.replace(/^(\d{2})\/(\d{2})\/(\d{4}), (\d{2}:\d{2}:\d{2})$/, "$3-$2-$1T$4");
    const match = iso.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/);
    const day = iso.slice(0, 10);
    // Date.parse rolls 30 Feb over to 2 March. toJSON gives null, not a RangeError, for month 13.
    if (match && new Date(`${day}T00:00:00Z`).toJSON()?.startsWith(day)) {
      // No zone means IST (no feed documentation says), never the host's local time.
      ms = Date.parse(match[3] ? iso : `${iso}+05:30`);
    }
  }
  // NaN fails both comparisons; 8.64e15 is the largest time a Date can hold.
  return ms > 0 && ms <= 8.64e15 ? ms : null;
}
