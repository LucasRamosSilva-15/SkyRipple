const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

function parseSinceDate(value) {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const parsed = /^\d+$/.test(raw) ? new Date(Number(raw)) : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function parseHistoryParams({ limit = DEFAULT_LIMIT, before = null, since = null } = {}) {
  const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);

  let validBefore = null;
  if (before) {
    const parsedDate = new Date(before);
    if (!isNaN(parsedDate.getTime())) {
      validBefore = parsedDate.toISOString();
    }
  }

  const validSince = parseSinceDate(since);

  return { limit: parsedLimit, before: validSince ? null : validBefore, since: validSince };
}

module.exports = { parseHistoryParams, parseSinceDate, DEFAULT_LIMIT, MAX_LIMIT };
