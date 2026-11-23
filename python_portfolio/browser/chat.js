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

function messageBubble({ role, text }) {
    const bubble = document.createElement("p");
    bubble.className = "chat-bubble";
    bubble.dataset.role = role;
    const speaker = document.createElement("span");
    speaker.className = "sr-only";
    speaker.textContent = role === "user" ? "You: " : "Chocnut: ";
    bubble.append(speaker, text);
    return bubble;
}

export function setupChat(root) {
    const limits = JSON.parse(root.dataset.chatLimits);
    const dialog = root.querySelector("[data-chat-dialog]");
    const launcher = root.querySelector("[data-chat-launcher]");
    const scroll = root.querySelector("[data-chat-scroll]");
    const log = root.querySelector("[data-chat-messages]");
    const status = root.querySelector("[data-chat-status]");
    const error = root.querySelector("[data-chat-error]");
    const form = root.querySelector("[data-chat-form]");
    const input = root.querySelector("[data-chat-input]");
    const send = root.querySelector("[data-chat-send]");
    const clear = root.querySelector("[data-chat-clear]");
    let messages;
    let pending;

    function scrollToLatest() {
        scroll.scrollTop = scroll.scrollHeight;
    }

    function syncForm() {
        send.disabled = Boolean(pending) || !input.value.trim();
        status.textContent = pending ? "Thinking…" : "";
        scrollToLatest();
    }

    function restore() {
        messages = readHistory(limits);
        log.replaceChildren(...messages.map(messageBubble));
        scrollToLatest();
    }

    function append(message) {
        messages = trimHistory([...messages, message], limits);
        log.append(messageBubble(message));
        while (log.childElementCount > messages.length) {
            log.firstElementChild.remove();
        }
        saveHistory(messages);
        scrollToLatest();
    }

    function discardPending() {
        pending?.abort();
        pending = undefined;
    }

    function setOpen(open) {
        dialog.hidden = !open;
        launcher.setAttribute("aria-expanded", String(open));
        launcher.setAttribute(
            "aria-label",
            open ? "Close Chocnut's chat" : "Open Chocnut's chat",
        );
        launcher.title = open ? "Close chat" : "Chat with Chocnut";
        (open ? input : launcher).focus({ preventScroll: true });
        if (open) scrollToLatest();
    }

    clear.addEventListener("click", () => {
        discardPending();
        messages = [];
        saveHistory(messages);
        log.replaceChildren();
        input.value = "";
        error.textContent = "";
        syncForm();
        status.textContent = "Chat cleared.";
        input.focus();
    });

    input.addEventListener("input", () => {
        send.disabled = Boolean(pending) || !input.value.trim();
    });
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const message = { role: "user", text: input.value.trim() };
        if (pending || !validMessage(message, limits)) return;

        append(message);
        input.value = "";
        input.focus();
        error.textContent = "";
        const request = new AbortController();
        pending = request;
        syncForm();

        try {
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages }),
                signal: request.signal,
            });
            if (pending !== request) return;
            if (!response.ok) {
                error.textContent =
                    response.status === 429 ? throttled : unavailable;
                return;
            }
            const data = await response.json();
            if (pending !== request) return;
            const reply = { role: "model", text: data?.reply };
            if (!validMessage(reply, limits))
                throw new Error("Invalid chat reply");
            append(reply);
        } catch {
            if (pending === request) error.textContent = unavailable;
        } finally {
            if (pending === request) {
                pending = undefined;
                syncForm();
            }
        }
    });

    if (dialog) {
        launcher.addEventListener("click", () =>
            setOpen(dialog.hidden),
        );
        root.querySelector("[data-chat-close]").addEventListener(
            "click",
            () => setOpen(false),
        );
        root.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !dialog.hidden) {
                event.stopPropagation();
                setOpen(false);
            }
        });
    }
    window.addEventListener("pagehide", discardPending);
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) {
            restore();
            syncForm();
        }
    });
    restore();
    input.disabled = false;
    clear.disabled = false;
    root.hidden = false;
}
