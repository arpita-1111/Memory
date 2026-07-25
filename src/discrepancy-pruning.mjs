const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function normalize(value) {
  return String(value ?? "").trim();
}

function valueKey(value) {
  return typeof value === "object" && value !== null ? JSON.stringify(value) : String(value);
}

function typeWeight(entryType) {
  const type = String(entryType || "").toLowerCase();
  if (type === "declared_fact") return 1.0;
  if (type === "user_verified_fact") return 0.9;
  if (type === "app_observation") return 0.7;
  if (type === "app_assumption") return 0.4;
  return 0.5;
}

function decayFactor(record, createdTime) {
  const days = Math.max(0, (Date.now() - createdTime) / (1000 * 60 * 60 * 24));
  const category = String(record.category || "");
  const decayRate = ["fitness", "location", "travel"].some((cat) => category.includes(cat)) ? 0.05 : 0.01;
  return Math.max(0.1, 1.0 - days * decayRate);
}

function scoreGroup(records) {
  let aggregateScore = 0;
  let latestCreatedAt = 0;

  for (const r of records) {
    const confidence = r.confidence !== undefined ? Number(r.confidence) : 0.5;
    const createdTime = Date.parse(r.created_at || new Date());
    if (createdTime > latestCreatedAt) latestCreatedAt = createdTime;
    aggregateScore += typeWeight(r.entry_type) * confidence * decayFactor(r, createdTime);
  }

  return { aggregateScore, latestCreatedAt };
}

export function pruneExpiredContradictions(records = []) {
  const grouped = {};
  for (const r of records) {
    const path = r.field_path || r.path || "";
    if (!path) continue;
    grouped[path] ||= [];
    grouped[path].push(r);
  }

  const kept = [];
  const pruned = [];

  for (const fieldRecords of Object.values(grouped)) {
    if (fieldRecords.length === 1) {
      kept.push(fieldRecords[0]);
      continue;
    }

    const valueGroups = {};
    for (const r of fieldRecords) {
      const key = valueKey(r.value);
      valueGroups[key] ||= [];
      valueGroups[key].push(r);
    }

    const ranked = Object.values(valueGroups)
      .map((groupRecords) => ({ records: groupRecords, ...scoreGroup(groupRecords) }))
      .sort((left, right) => right.aggregateScore - left.aggregateScore);

    const winnerGroup = ranked[0];
    const now = Date.now();

    ranked.forEach((group, index) => {
      const isWinner = index === 0;
      group.records.forEach((record) => {
        const createdTime = Date.parse(record.created_at || new Date());
        const ageMs = now - createdTime;

        if (isWinner || ageMs <= THIRTY_DAYS_MS) {
          kept.push(record);
        } else {
          pruned.push(record);
        }
      });
    });
  }

  return { kept, pruned };
}