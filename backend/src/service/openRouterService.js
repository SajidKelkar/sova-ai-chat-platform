import openRouter from "../config/openRouter.js";

const positiveInteger = (name, fallback) => {
    const value = Number(process.env[name]);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

const REQUEST_TIMEOUT_MS = positiveInteger("OPENROUTER_TIMEOUT_MS", 50_000);
// Optional cap on the length of a reply. Unset by default because reasoning models count
// their hidden reasoning against this limit and can end up returning an empty answer.
const MAX_OUTPUT_TOKENS = positiveInteger("MAX_OUTPUT_TOKENS", 0);

const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 800;
// Only retry quick failures. A slow failure already used most of the time a user will wait.
const RETRY_DEADLINE_MS = 25_000;
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

export class EmptyAiResponseError extends Error {
    constructor() {
        super("OpenRouter returned an empty assistant response");
        this.name = "EmptyAiResponseError";
    }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isRetryableAiError = (error) =>
    error instanceof EmptyAiResponseError ||
    error?.name === "ConnectionError" ||
    (typeof error?.statusCode === "number" && RETRYABLE_STATUS_CODES.has(error.statusCode));

// Turns a provider failure into the HTTP status and message sent to the client.
// 401/403 are never forwarded: the frontend treats them as "your session expired".
export const describeAiError = (error) => {
    if (error?.name === "RequestTimeoutError") {
        return {
            status: 504,
            message: "The AI model took too long to respond. Please try again."
        };
    }

    const statusCode = error?.statusCode;

    if (statusCode === 429 || statusCode === 503 || statusCode === 502 || statusCode === 504) {
        return {
            status: 503,
            message: "The AI model is busy right now. Please try again in a moment."
        };
    }

    if (error instanceof EmptyAiResponseError) {
        return {
            status: 502,
            message: "The AI model returned an empty reply. Please try again."
        };
    }

    return {
        status: 502,
        message: "Unable to generate an AI reply right now. Please try again."
    };
};

const estimateTokens = (text) => Math.ceil(text.length / 4);

const requestOnce = async ({ model, messages }) => {
    const completion = await openRouter.chat.send(
        {
            chatRequest: {
                model,
                messages,
                ...(MAX_OUTPUT_TOKENS ? { maxTokens: MAX_OUTPUT_TOKENS } : {})
            }
        },
        { timeoutMs: REQUEST_TIMEOUT_MS }
    );

    const message = completion.choices?.[0]?.message;
    const content = message?.content ?? message?.refusal;

    const aiReply = typeof content === "string"
        ? content
        : Array.isArray(content)
            ? content
                .filter((part) => part?.type === "text" && typeof part.text === "string")
                .map((part) => part.text)
                .join("")
            : "";

    if (!aiReply.trim()) {
        throw new EmptyAiResponseError();
    }

    let promptTokens = completion.usage?.promptTokens ?? completion.usage?.prompt_tokens ?? 0;
    let completionTokens = completion.usage?.completionTokens ?? completion.usage?.completion_tokens ?? 0;
    let totalTokens = completion.usage?.totalTokens ?? completion.usage?.total_tokens ?? promptTokens + completionTokens;

    // Some providers omit usage. Estimate it so the reply is not counted as free
    // against the user's token limit.
    if (!(totalTokens > 0)) {
        promptTokens = estimateTokens(messages.map((message) => message.content).join(""));
        completionTokens = estimateTokens(aiReply);
        totalTokens = promptTokens + completionTokens;
    }

    return {
        aiReply,
        model: typeof completion.model === "string" ? completion.model : model,
        usage: {
            promptTokens,
            completionTokens,
            totalTokens
        }
    };
};

export const generateAiResponse = async ({ model, messages }) => {
    const startedAt = Date.now();

    for (let attempt = 1; ; attempt += 1) {
        try {
            return await requestOnce({ model, messages });
        } catch (error) {
            const canRetry =
                attempt < MAX_ATTEMPTS &&
                isRetryableAiError(error) &&
                Date.now() - startedAt < RETRY_DEADLINE_MS;

            if (!canRetry) {
                throw error;
            }

            await sleep(RETRY_DELAY_MS);
        }
    }
};
