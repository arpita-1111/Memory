import assert from "node:assert/strict";
import test from "node:test";
import { pruneExpiredContradictions } from "../src/discrepancy-pruning.mjs";

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

test("single record with no contradiction is kept", () => {
  const records = [
    { field_path: "user.city", value: "Delhi", entry_type: "declared_fact", confidence: 0.9, created_at: daysAgo(5) },
  ];
  const { kept, pruned } = pruneExpiredContradictions(records);
  assert.equal(kept.length, 1);
  assert.equal(pruned.length, 0);
});

test("two conflicting records both under 30 days are kept", () => {
  const records = [
    { field_path: "user.city", value: "Delhi", entry_type: "declared_fact", confidence: 0.9, created_at: daysAgo(5) },
    { field_path: "user.city", value: "Mumbai", entry_type: "app_observation", confidence: 0.6, created_at: daysAgo(10) },
  ];
  const { kept, pruned } = pruneExpiredContradictions(records);
  assert.equal(kept.length, 2);
  assert.equal(pruned.length, 0);
});

test("losing record older than 30 days is pruned", () => {
  const records = [
    { field_path: "user.city", value: "Delhi", entry_type: "declared_fact", confidence: 0.9, created_at: daysAgo(5) },
    { field_path: "user.city", value: "Mumbai", entry_type: "app_observation", confidence: 0.4, created_at: daysAgo(45) },
  ];
  const { kept, pruned } = pruneExpiredContradictions(records);
  assert.equal(kept.length, 1);
  assert.equal(pruned.length, 1);
  assert.equal(kept[0].value, "Delhi");
  assert.equal(pruned[0].value, "Mumbai");
});

test("winner is always kept even if older than 30 days", () => {
  const records = [
    { field_path: "user.city", value: "Delhi", entry_type: "declared_fact", confidence: 0.95, created_at: daysAgo(60) },
    { field_path: "user.city", value: "Mumbai", entry_type: "app_assumption", confidence: 0.3, created_at: daysAgo(50) },
  ];
  const { kept, pruned } = pruneExpiredContradictions(records);
  assert.equal(kept.length, 1);
  assert.equal(pruned.length, 1);
  assert.equal(kept[0].value, "Delhi");
});
