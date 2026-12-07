import assert from "node:assert/strict";
import { test } from "node:test";
import { CategoryPolicy } from "../src/category-policy.ts";

test("@AC1 allowed() returns the five categories in order", () => {
  const policy = new CategoryPolicy();
  assert.deepEqual(policy.allowed(), [
    "Cloud_Infrastructure",
    "SaaS_Subscriptions",
    "Office_and_Hardware",
    "Utilities_and_Telecom",
    "Needs_Manual_Review",
  ]);
});

test("@AC2 isAllowed matches exactly", () => {
  const policy = new CategoryPolicy();
  assert.equal(policy.isAllowed("Cloud_Infrastructure"), true);
  assert.equal(policy.isAllowed("Marketing"), false);
  assert.equal(policy.isAllowed("cloud_infrastructure"), false);
  assert.equal(policy.isAllowed(" SaaS_Subscriptions"), false);
  assert.equal(policy.isAllowed(""), false);
});

test("@AC3 resolve returns allowed category or fallback", () => {
  const policy = new CategoryPolicy();
  assert.equal(policy.resolve("SaaS_Subscriptions"), "SaaS_Subscriptions");
  assert.equal(policy.resolve("Marketing"), "Needs_Manual_Review");
  assert.equal(policy.resolve("../public"), "Needs_Manual_Review");
});

test("@AC4 fallback returns Needs_Manual_Review", () => {
  const policy = new CategoryPolicy();
  assert.equal(policy.fallback(), "Needs_Manual_Review");
});

test("@AC5 modifying allowed() does not change the policy", () => {
  const policy = new CategoryPolicy();
  const list = policy.allowed();
  assert.equal(Object.isFrozen(list), true);
  assert.throws(() => (list as string[]).push("Marketing"), TypeError);
  assert.equal(policy.isAllowed("Marketing"), false);
  assert.equal(policy.allowed().length, 5);
  assert.deepEqual(new CategoryPolicy().allowed(), [
    "Cloud_Infrastructure",
    "SaaS_Subscriptions",
    "Office_and_Hardware",
    "Utilities_and_Telecom",
    "Needs_Manual_Review",
  ]);
});

test("@AC6 resolve sends near misses to fallback", () => {
  const policy = new CategoryPolicy();
  assert.equal(policy.resolve("cloud_infrastructure"), "Needs_Manual_Review");
  assert.equal(policy.resolve(" SaaS_Subscriptions"), "Needs_Manual_Review");
  assert.equal(policy.resolve(""), "Needs_Manual_Review");
});

test("@AC7 fallback resolves to itself", () => {
  const policy = new CategoryPolicy();
  assert.equal(policy.resolve("Needs_Manual_Review"), "Needs_Manual_Review");
  assert.equal(policy.isAllowed(policy.fallback()), true);
});
