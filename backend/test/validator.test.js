import test from "node:test";
import assert from "node:assert/strict";
import { signupSchema, loginSchema } from "../src/validators/user.Validator.js";

const valid = { name: "Sajid", age: 20, email: " Test@Example.com ", password: "Str0ng!Pass" };

test("accepts a valid signup and normalises the email", () => {
    const result = signupSchema.safeParse(valid);
    assert.equal(result.success, true);
    assert.equal(result.data.email, "test@example.com");
});

test("accepts a long passphrase up to 72 bytes", () => {
    const password = "Aa1!" + "x".repeat(60);
    assert.equal(signupSchema.safeParse({ ...valid, password }).success, true);
});

test("rejects passwords longer than 72 bytes", () => {
    const password = "Aa1!" + "x".repeat(70);
    assert.equal(signupSchema.safeParse({ ...valid, password }).success, false);
});

test("rejects weak passwords with a readable message", () => {
    const result = signupSchema.safeParse({ ...valid, password: "short" });
    assert.equal(result.success, false);
    assert.match(result.error.issues[0].message, /at least 8/);
});

test("login schema requires a valid email and a password", () => {
    assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success, true);
    assert.equal(loginSchema.safeParse({ email: "nope", password: "x" }).success, false);
    assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "" }).success, false);
});
