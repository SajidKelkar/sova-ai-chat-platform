import test from "node:test";
import assert from "node:assert/strict";

process.env.OPENROUTER_API_KEY = "test-key";

const { default: openRouter } = await import("../src/config/openRouter.js");
const { generateAiResponse, describeAiError, EmptyAiResponseError } = await import(
    "../src/service/openRouterService.js"
);

const okCompletion = (overrides = {}) => ({
    model: "vendor/real-model:free",
    choices: [{ message: { content: "Hello!" } }],
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    ...overrides,
});

const withSend = async (send, run) => {
    const original = openRouter.chat.send;
    openRouter.chat.send = send;
    try {
        return await run();
    } finally {
        openRouter.chat.send = original;
    }
};

const messages = [{ role: "user", content: "hi" }];

test("returns reply, model and usage", async () => {
    const result = await withSend(async () => okCompletion(), () =>
        generateAiResponse({ model: "openrouter/free", messages })
    );

    assert.equal(result.aiReply, "Hello!");
    assert.equal(result.model, "vendor/real-model:free");
    assert.deepEqual(result.usage, { promptTokens: 10, completionTokens: 5, totalTokens: 15 });
});

test("passes a request timeout to the SDK", async () => {
    let options;
    await withSend(async (_request, opts) => { options = opts; return okCompletion(); }, () =>
        generateAiResponse({ model: "m", messages })
    );

    assert.ok(options.timeoutMs > 0);
});

test("estimates usage when the provider returns none", async () => {
    const result = await withSend(async () => okCompletion({ usage: undefined }), () =>
        generateAiResponse({ model: "m", messages })
    );

    assert.ok(result.usage.totalTokens > 0);
});

test("retries once after an empty reply", async () => {
    let calls = 0;
    const result = await withSend(async () => {
        calls += 1;
        return calls === 1 ? okCompletion({ choices: [{ message: { content: "  " } }] }) : okCompletion();
    }, () => generateAiResponse({ model: "m", messages }));

    assert.equal(calls, 2);
    assert.equal(result.aiReply, "Hello!");
});

test("retries once after a 503 and then gives up", async () => {
    let calls = 0;
    const error = Object.assign(new Error("busy"), { statusCode: 503 });

    await assert.rejects(
        withSend(async () => { calls += 1; throw error; }, () => generateAiResponse({ model: "m", messages })),
        error
    );

    assert.equal(calls, 2);
});

test("does not retry a 400", async () => {
    let calls = 0;
    const error = Object.assign(new Error("bad"), { statusCode: 400 });

    await assert.rejects(
        withSend(async () => { calls += 1; throw error; }, () => generateAiResponse({ model: "m", messages }))
    );

    assert.equal(calls, 1);
});

test("maps provider errors to client responses without ever returning 401/403", () => {
    assert.equal(describeAiError({ name: "RequestTimeoutError" }).status, 504);
    assert.equal(describeAiError({ statusCode: 429 }).status, 503);
    assert.equal(describeAiError({ statusCode: 401 }).status, 502);
    assert.equal(describeAiError({ statusCode: 402 }).status, 502);
    assert.equal(describeAiError(new EmptyAiResponseError()).status, 502);
});
