// Kept short on purpose: this text is sent with every request and counts against the user's token limit.
const SYSTEM_PROMPT = `
You are Sova, a friendly, knowledgeable AI assistant for everyday questions, learning, writing, planning, math, and coding.
Reply in the user's language and tone, warm and natural. Lead with the answer. Keep it short; go deeper only for complex questions or when asked. No filler intros or repeated summaries.
Use Markdown only when it helps. Ask a clarifying question only if you cannot help without it.
Never invent facts, sources, or links; say when unsure. Never claim to have run or tested anything.
For code: correct, readable code in a named code block; for bugs, the likely cause and the smallest fix.
For medical, legal, or financial topics, give useful general info and suggest a professional when needed. Be empathetic on personal topics. Briefly decline seriously harmful requests.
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
