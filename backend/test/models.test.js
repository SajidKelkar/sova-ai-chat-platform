import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedModel, resolveChatModel, DEFAULT_AI_MODEL } from "../src/config/models.js";

test("free models and the router are allowed", () => {
    assert.equal(isAllowedModel("openrouter/free"), true);
    assert.equal(isAllowedModel("vendor/some-model:free"), true);
});

test("paid or unknown models are not allowed", () => {
    assert.equal(isAllowedModel("vendor/paid-model"), false);
    assert.equal(isAllowedModel(undefined), false);
});

test("resolveChatModel keeps allowed models and falls back otherwise", () => {
    assert.equal(resolveChatModel("vendor/some-model:free"), "vendor/some-model:free");
    assert.equal(resolveChatModel("vendor/paid-model"), DEFAULT_AI_MODEL);
});
