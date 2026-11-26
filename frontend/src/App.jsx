import { useEffect, useLayoutEffect, useRef, useState } from "react";
import MusicPlayer from "./components/MusicPlayer";
import { ChatProvider, ChatLauncher } from "./components/Chatbot";
import { routes } from "./routes";

export default function App({ initialPath }) {
    const [location, setLocation] = useState({
        pathname: initialPath,
    });
    const [ready, setReady] = useState(false);
    const content = useRef(null);
    const path = location.pathname.replace(/\/$/, "") || "/";
    const { Page, title, description } = routes[path] ?? routes["/"];

    useEffect(() => {
        setReady(true);
        const previousRestoration = history.scrollRestoration;
        history.scrollRestoration = "manual";

        function click(event) {
            if (
                event.defaultPrevented ||
                event.button ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey
            )
                return;
            const link = event.target.closest("a[href]");
            if (
                !link ||
                link.hasAttribute("download") ||
                (link.target && link.target !== "_self")
            )
                return;

            const url = new URL(link.href);
            if (
                url.origin !== window.location.origin ||
                !Object.hasOwn(routes, url.pathname) ||
                url.pathname === window.location.pathname
            )
                return;

            event.preventDefault();
            history.replaceState({ scrollY: window.scrollY }, "");
            history.pushState(null, "", url);
            setLocation({ pathname: url.pathname, hash: url.hash });
        }

        function pop(event) {
            setLocation({
                pathname: window.location.pathname,
                hash: window.location.hash,
                scrollY: event.state?.scrollY,
            });
        }

        document.addEventListener("click", click);
        window.addEventListener("popstate", pop);
        return () => {
            document.removeEventListener("click", click);
            window.removeEventListener("popstate", pop);
            history.scrollRestoration = previousRestoration;
        };
    }, []);

    useLayoutEffect(() => {
        document.title = title;
        document.querySelector('meta[name="description"]').content =
            description;
        if (location.hash === undefined) return;

        let fragment = location.hash.slice(1);
        try {
            fragment = decodeURIComponent(fragment);
        } catch {
            /* invalid escape */
        }
        const target = fragment && document.getElementById(fragment);
        const landmark =
            target ||
            content.current.querySelector("main") ||
            content.current;
        landmark.tabIndex = -1;
        landmark.focus({ preventScroll: true });
        if (Number.isFinite(location.scrollY)) {
            window.scrollTo({
                top: location.scrollY,
                behavior: "instant",
            });
        } else if (target) {
            target.scrollIntoView({ behavior: "instant" });
        } else {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [location, title, description]);

    return (
        <ChatProvider>
            <div
                id="page-content"
                data-page={path.slice(1) || "home"}
                ref={content}
            >
                <Page />
            </div>
            <MusicPlayer ready={ready} />
            <ChatLauncher visible={ready && path !== "/chat"} />
        </ChatProvider>
    );
}
