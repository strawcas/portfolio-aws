import { ChatPanel } from "../components/Chatbot";

export default function ChatPage() {
    return (
        <main className="chat-page">
            <a href="/" className="chat-back">
                ← Back to home
            </a>
            <ChatPanel standalone />
            <noscript>
                Enable JavaScript to chat with Chocnut.
            </noscript>
        </main>
    );
}
