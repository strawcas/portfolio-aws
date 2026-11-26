import {
    createContext,
    useContext,
    useEffect,
    useId,
    useRef,
    useState,
} from "react";
import { HiMiniPaperAirplane, HiMiniXMark } from "react-icons/hi2";
import limits from "@data/chat-limits.json";
import {
    readHistory,
    saveHistory,
    throttled,
    trimHistory,
    unavailable,
    validMessage,
} from "../chat-history";

const Conversation = createContext(null);
const greetings = [
    "Hi, I'm Chocnut, Joseph's cat.",
    "I'm here to help you.",
    "What do you need to know?",
];

export function ChatProvider({ children }) {
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState("");
    const [ready, setReady] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const [status, setStatus] = useState("");
    const active = useRef(null);

    useEffect(() => {
        setMessages(readHistory(limits));
        setReady(true);
        return () => {
            active.current?.abort();
            active.current = null;
        };
    }, []);

    function clear() {
        active.current?.abort();
        active.current = null;
        setPending(false);
        setMessages([]);
        saveHistory([]);
        setDraft("");
        setError("");
        setStatus("Chat cleared.");
    }

    async function send() {
        const message = { role: "user", text: draft.trim() };
        if (
            !ready ||
            active.current ||
            !validMessage(message, limits)
        )
            return;

        const transcript = trimHistory(
            [...messages, message],
            limits,
        );
        const request = new AbortController();
        active.current = request;
        setMessages(transcript);
        saveHistory(transcript);
        setDraft("");
        setError("");
        setPending(true);
        setStatus("Thinking…");
        try {
            const result = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: transcript }),
                signal: request.signal,
            });
            if (active.current !== request) return;
            if (!result.ok) {
                setError(
                    result.status === 429 ? throttled : unavailable,
                );
                return;
            }
            const data = await result.json();
            if (active.current !== request) return;
            const reply = { role: "model", text: data?.reply };
            if (!validMessage(reply, limits))
                throw new Error("Invalid chat reply");
            const history = trimHistory(
                [...transcript, reply],
                limits,
            );
            setMessages(history);
            saveHistory(history);
        } catch {
            if (active.current === request) setError(unavailable);
        } finally {
            if (active.current === request) {
                active.current = null;
                setPending(false);
                setStatus("");
            }
        }
    }

    return (
        <Conversation.Provider
            value={{
                messages,
                draft,
                setDraft,
                pending,
                status,
                error,
                ready,
                clear,
                send,
            }}
        >
            {children}
        </Conversation.Provider>
    );
}

export function ChatPanel({
    standalone = false,
    titleId,
    open = true,
    onClose,
    inputRef,
}) {
    const {
        messages,
        draft,
        setDraft,
        pending,
        status,
        error,
        ready,
        clear,
        send,
    } = useContext(Conversation);
    const inputId = useId();
    const scroll = useRef(null);
    const input = useRef(null);
    const field = inputRef ?? input;
    const Title = standalone ? "h1" : "p";

    useEffect(() => {
        if (open)
            scroll.current.scrollTop = scroll.current.scrollHeight;
    }, [messages, status, error, open]);

    const contents = (
        <>
            <header className="chat-header">
                <img
                    src="/chocnut.gif"
                    width="36"
                    height="36"
                    alt=""
                />
                <div className="chat-identity">
                    <Title className="chat-title" id={titleId}>
                        Chocnut
                    </Title>
                    <p className="chat-subtitle">
                        Joseph&apos;s portfolio agent
                    </p>
                </div>
                {!standalone && (
                    <>
                        <a
                            href="/chat"
                            aria-label="Open full chat"
                            className="chat-action"
                        >
                            Full chat
                        </a>
                        <button
                            type="button"
                            className="chat-action chat-icon"
                            aria-label="Close chat"
                            onClick={onClose}
                        >
                            <HiMiniXMark
                                className="size-5"
                                aria-hidden="true"
                            />
                        </button>
                    </>
                )}
            </header>
            <div
                className="chat-scroll"
                ref={scroll}
                tabIndex={0}
                role="region"
                aria-label="Conversation"
            >
                <p className="chat-bubble">
                    Hi, I&apos;m Chocnut. What would you like to know
                    about Joseph&apos;s projects, skills, or
                    experience?
                </p>
                <div
                    className="chat-messages"
                    role="log"
                    aria-label="Chat messages"
                >
                    {messages.map(({ role, text }, index) => (
                        <p
                            className="chat-bubble"
                            data-role={role}
                            key={`${index}:${role}:${text}`}
                        >
                            <span className="sr-only">
                                {role === "user"
                                    ? "You: "
                                    : "Chocnut: "}
                            </span>
                            {text}
                        </p>
                    ))}
                </div>
                <p className="chat-status" role="status">
                    {status}
                </p>
                <p className="chat-error" role="alert">
                    {error}
                </p>
            </div>
            <footer className="chat-footer">
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        field.current.focus();
                        void send();
                    }}
                >
                    <label htmlFor={inputId} className="sr-only">
                        Your message
                    </label>
                    <input
                        ref={field}
                        type="text"
                        id={inputId}
                        placeholder="Ask about Joseph's work"
                        maxLength={limits.inputChars}
                        autoComplete="off"
                        spellCheck="false"
                        value={draft}
                        onChange={(event) =>
                            setDraft(event.target.value)
                        }
                        disabled={!ready}
                    />
                    <button
                        type="submit"
                        className="chat-send chat-icon"
                        aria-label="Send message"
                        disabled={!ready || pending || !draft.trim()}
                    >
                        <HiMiniPaperAirplane
                            className="size-5"
                            aria-hidden="true"
                        />
                    </button>
                </form>
                <div className="chat-privacy">
                    <p>
                        Chat history stays in this browser tab for the
                        session. Recent messages go to OpenRouter and
                        the model provider for replies. Use Clear chat
                        to remove the local history. Please skip
                        sensitive details.
                    </p>
                    <button
                        type="button"
                        className="chat-action"
                        disabled={!ready}
                        onClick={() => {
                            clear();
                            field.current.focus();
                        }}
                    >
                        Clear chat
                    </button>
                </div>
            </footer>
        </>
    );
    return standalone ? (
        <div className="chat-panel">{contents}</div>
    ) : (
        contents
    );
}

export function ChatLauncher({ visible }) {
    const [open, setOpen] = useState(false);
    const [hasOpened, setHasOpened] = useState(false);
    const [greeting, setGreeting] = useState(0);
    const launcher = useRef(null);
    const input = useRef(null);
    const dialogId = useId();
    const titleId = useId();

    useEffect(() => {
        if (!visible) setOpen(false);
        else if (open) input.current.focus({ preventScroll: true });
    }, [open, visible]);

    useEffect(() => {
        if (!visible || hasOpened || greeting >= greetings.length)
            return;
        const timer = setTimeout(
            () => setGreeting(greeting + 1),
            3500,
        );
        return () => clearTimeout(timer);
    }, [visible, hasOpened, greeting]);

    function show() {
        setHasOpened(true);
        setOpen(true);
    }

    function close() {
        setOpen(false);
        launcher.current.focus({ preventScroll: true });
    }

    return (
        <div
            className="chat-widget"
            hidden={!visible}
            onKeyDown={(event) => {
                if (event.key === "Escape" && open) {
                    event.stopPropagation();
                    close();
                }
            }}
        >
            <div
                className="chat-panel chat-dialog"
                id={dialogId}
                role="dialog"
                aria-labelledby={titleId}
                hidden={!open}
            >
                <ChatPanel
                    titleId={titleId}
                    open={open}
                    onClose={close}
                    inputRef={input}
                />
            </div>
            {!hasOpened && greeting < greetings.length && (
                <button
                    type="button"
                    className="chat-greeting"
                    onClick={show}
                >
                    {greetings[greeting]}
                </button>
            )}
            <button
                ref={launcher}
                type="button"
                className="chat-launcher"
                aria-label={
                    open
                        ? "Close Chocnut's chat"
                        : "Open Chocnut's chat"
                }
                aria-controls={dialogId}
                aria-haspopup="dialog"
                aria-expanded={open}
                title={open ? "Close chat" : "Chat with Chocnut"}
                onClick={open ? close : show}
            >
                <img
                    src="/chocnut.gif"
                    width="56"
                    height="56"
                    alt=""
                />
            </button>
        </div>
    );
}
