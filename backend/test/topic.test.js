import test from "node:test";
import assert from "node:assert/strict";
import { makeTopic } from "../src/utils/topic.js";

test("short messages are used as they are", () => {
    assert.equal(makeTopic("Hello there"), "Hello there");
});

test("line breaks and repeated spaces are collapsed", () => {
    assert.equal(makeTopic("Fix\n\nmy   code"), "Fix my code");
});

test("long messages are shortened with an ellipsis", () => {
    const topic = makeTopic("word ".repeat(30), 20);
    assert.ok(topic.endsWith("…"));
    assert.ok(Array.from(topic).length <= 21);
});

test("emoji are never cut in half", () => {
    const topic = makeTopic("😀".repeat(50), 40);
    assert.equal(Array.from(topic).filter((c) => c === "😀").length, 40);
    assert.ok(!topic.includes("\uFFFD"));
});

test("empty input falls back to a default title", () => {
    assert.equal(makeTopic("   "), "New Chat");
});
