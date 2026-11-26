const storageKey = "chocnut:chat:v1";
const unavailable =
    "I couldn't reply just now. Please try again in a moment.";
const throttled =
    "Too many messages. Please wait a moment before trying again.";

function characterCount(text) {
    return Array.from(text).length;
}

function validMessage(message, limits) {
    return (
        message !== null &&
        typeof message === "object" &&
        Object.keys(message).length === 2 &&
        (message.role === "user" || message.role === "model") &&
        typeof message.text === "string" &&
        message.text.trim().length > 0 &&
        characterCount(message.text) <=
            (message.role === "user"
                ? limits.inputChars
                : limits.replyChars)
    );
}

function trimHistory(messages, limits) {
    const recent = messages.slice(-limits.messages);
    let characters = recent.reduce(
        (total, message) => total + characterCount(message.text),
        0,
    );
    while (
        recent.length &&
        (characters > limits.historyChars ||
            recent[0].role === "model")
    ) {
        characters -= characterCount(recent.shift().text);
    }
    return recent;
}

function readHistory(limits) {
    try {
        const source = window.sessionStorage.getItem(storageKey);
        if (source === null) return [];
        if (source.length <= limits.requestBytes) {
            const messages = JSON.parse(source);
            if (
                Array.isArray(messages) &&
                messages.length <= limits.messages &&
                messages.every((message) =>
                    validMessage(message, limits),
                ) &&
                trimHistory(messages, limits).length ===
                    messages.length
            ) {
                return messages;
            }
        }
    } catch {
        // Malformed JSON and unavailable storage both start with an empty transcript.
    }
    saveHistory([]);
    return [];
}

function saveHistory(messages) {
    try {
        if (messages.length) {
            window.sessionStorage.setItem(
                storageKey,
                JSON.stringify(messages),
            );
        } else {
            window.sessionStorage.removeItem(storageKey);
        }
    } catch {
        // Keep the in-memory conversation when tab storage is unavailable.
    }
}

export {
    unavailable,
    throttled,
    validMessage,
    trimHistory,
    readHistory,
    saveHistory,
};
