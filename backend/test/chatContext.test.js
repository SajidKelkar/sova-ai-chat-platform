import test from "node:test";
import assert from "node:assert/strict";
import { buildMessagesForAI } from "../src/utils/chatContext.js";

const msg = (role, content) => ({ role, content });

test("puts system prompt first and the current message last", () => {
    const result = buildMessagesForAI({
        chat: { summary: "" },
        oldMessages: [msg("user", "hi"), msg("assistant", "hello")],
        currentMessage: "how are you?",
    });

    assert.equal(result[0].role, "system");
    assert.deepEqual(result.at(-1), { role: "user", content: "how are you?" });
    assert.equal(result.length, 4);
});

test("includes the stored summary as a second system message", () => {
    const result = buildMessagesForAI({
        chat: { summary: "User likes Rust." },
        oldMessages: [],
        currentMessage: "next",
    });

    assert.equal(result[1].role, "system");
    assert.match(result[1].content, /User likes Rust\./);
});

test("drops the oldest messages when over the character budget", () => {
    const old = [
        msg("user", "a".repeat(400)),
        msg("assistant", "b".repeat(400)),
        msg("user", "c".repeat(400)),
        msg("assistant", "d".repeat(400)),
    ];

    const systemLength = buildMessagesForAI({
        chat: { summary: "" },
        oldMessages: [],
        currentMessage: "now",
    })[0].content.length;

    // Room for the system prompt, the current message and exactly two 400-character messages.
    const result = buildMessagesForAI({
        chat: { summary: "" },
        oldMessages: old,
        currentMessage: "now",
        charBudget: systemLength + 3 + 850,
    });

    const history = result.slice(1, -1);
    assert.deepEqual(history, [old[2], old[3]]);
});

test("a trimmed history never starts with an assistant message", () => {
    const old = [
        msg("user", "a".repeat(400)),
        msg("assistant", "b".repeat(400)),
        msg("user", "c".repeat(400)),
        msg("assistant", "d".repeat(400)),
    ];

    const systemLength = buildMessagesForAI({
        chat: { summary: "" },
        oldMessages: [],
        currentMessage: "now",
    })[0].content.length;

    // Room for three messages: b, c, d. The leading assistant message "b" must be removed.
    const result = buildMessagesForAI({
        chat: { summary: "" },
        oldMessages: old,
        currentMessage: "now",
        charBudget: systemLength + 3 + 1250,
    });

    assert.deepEqual(result.slice(1, -1), [old[2], old[3]]);
});

test("always keeps the current message even with a tiny budget", () => {
    const result = buildMessagesForAI({
        chat: { summary: "" },
        oldMessages: [msg("user", "x".repeat(500)), msg("assistant", "y".repeat(500))],
        currentMessage: "must stay",
        charBudget: 10,
    });

    assert.equal(result.length, 2);
    assert.equal(result.at(-1).content, "must stay");
});
