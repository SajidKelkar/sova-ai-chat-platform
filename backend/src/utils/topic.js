// Builds a chat title from the first message. Works on code points so emoji and other
// characters outside the BMP are never cut in half, and it collapses line breaks.
export const makeTopic = (content, maxLength = 40) => {
    const characters = Array.from(String(content).replace(/\s+/g, " ").trim());

    if (characters.length === 0) {
        return "New Chat";
    }

    if (characters.length <= maxLength) {
        return characters.join("");
    }

    return `${characters.slice(0, maxLength).join("").trimEnd()}…`;
};
