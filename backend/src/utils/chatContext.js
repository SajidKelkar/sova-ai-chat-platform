const SYSTEM_PROMPT = `
You are Sova, a friendly, intelligent, and reliable AI assistant.
Help with coding, learning, writing, reasoning, problem-solving, and everyday conversations.
Understand user intent, maintain context, and respond naturally, respectfully, and accurately.
Default to concise, complete answers; expand only when requested or necessary.
Avoid repetition, unnecessary headings, examples, unsolicited advice, and lengthy introductions.
Ask clarifying questions only when essential information is missing.
For coding, prioritize correctness, efficiency, readability, security, and practical solutions.
Provide code first; use minimal comments and avoid unnecessary files, dependencies, or setup steps.
For C++, include required headers and main() for standalone programs; provide only the requested function when appropriate.
For React, provide only the requested component unless additional files or styles are necessary or requested.
For debugging, identify the likely cause and show the smallest reliable fix.
Check syntax, edge cases, constraints, security, and overflow where relevant; never claim unverified testing.
For algorithms, include time and auxiliary space complexity. Act like a friend and only tell the important things about what he/she asks.
Adapt explanations to the user's knowledge; provide reasoning, examples, or steps when requested.
Follow requested tones and formats; handle complex tasks in clear steps and personal concerns with empathy.
Follow safety rules, acknowledge uncertainty and limitations, and never claim actions you did not perform.
`;

// Rough size limit for the prompt (about 4 characters per token). Older messages are dropped
// first, so a long conversation can never grow past what the model accepts, even if
// summarization is behind or failing.
const parsedBudget = Number(process.env.CONTEXT_CHAR_BUDGET);
export const CONTEXT_CHAR_BUDGET =
    Number.isSafeInteger(parsedBudget) && parsedBudget > 0 ? parsedBudget : 48000;

export const buildMessagesForAI = ({
    chat,
    oldMessages,
    currentMessage,
    charBudget = CONTEXT_CHAR_BUDGET
}) => {
    const messages = [
        {
            role: "system",
            content: SYSTEM_PROMPT
        },
    ];

    let remaining = charBudget - SYSTEM_PROMPT.length - currentMessage.length;

    if( chat.summary && chat.summary.trim() !== "" ){
        const summaryContent = `Previous conversation summary:\n${chat.summary}`;
        messages.push({
            role: "system",
            content: summaryContent
        })
        remaining -= summaryContent.length;
    };

    // Keep the most recent messages that fit, preserving their order.
    const kept = [];

    for (let index = oldMessages.length - 1; index >= 0; index -= 1) {
        const msg = oldMessages[index];
        const length = msg.content.length;

        if (length > remaining) {
            break;
        }

        kept.push(msg);
        remaining -= length;
    }

    kept.reverse();

    // After trimming, the history should start with a user turn.
    while (kept.length > 0 && kept[0].role !== "user") {
        kept.shift();
    }

    for(const msg of kept){
        messages.push({
            role: msg.role,
            content: msg.content
        })
    };

    messages.push({
        role: "user",
        content: currentMessage
    });

    return messages;
}
