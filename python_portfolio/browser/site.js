import { setupChat } from "./chat.js";
import { mountHomeMotion } from "./home-motion.js";
import { mountStars } from "./stars.js";

function mountPage(root) {
    const cleanups = [];
    if (root.dataset.page === "home") {
        cleanups.push(mountHomeMotion(root));
    }
    const starField = root.querySelector("[data-star-field]");
    if (starField) {
        cleanups.push(
            mountStars(starField, root.dataset.page === "home"),
        );
    }
    const sphere = root.querySelector("[data-sphere]");
    if (sphere) {
        import("./sphere.js")
            .then(({ mountSphere }) => mountSphere(sphere))
            .catch(() => {
                sphere.querySelector(
                    "[data-sphere-fallback]",
                ).hidden = false;
            });
    }
    return () => cleanups.forEach((cleanup) => cleanup());
}

function setupPlayer(player) {
    const audio = player.querySelector("audio");
    const button = player.querySelector("button");
    const sync = () => {
        const playing = !audio.paused && !audio.ended && !audio.error;
        button.setAttribute("aria-pressed", String(playing));
        button.setAttribute(
            "aria-label",
            `${playing ? "Pause" : "Play"} trees for the wood by Amie Blu`,
        );
    };
    for (const event of [
        "play",
        "playing",
        "pause",
        "ended",
        "emptied",
        "error",
    ]) {
        audio.addEventListener(event, sync);
    }
    button.addEventListener("click", async () => {
        if (!audio.paused) {
            audio.pause();
            return;
        }
        try {
            await audio.play();
        } catch {
            sync();
        }
    });
    sync();
    player.hidden = false;
}

function setupPageNavigation(root, unmountPage) {
    const pages = new Set(["/", "/projects"]);
    if (!pages.has(location.pathname)) return;

    let renderedPath = location.pathname;
    let pendingRequest;

    function positionPage(url, savedY) {
        const target = url.hash
            ? document.getElementById(url.hash.slice(1))
            : null;
        const landmark = target ?? root.querySelector("main");
        landmark.tabIndex = -1;
        landmark.focus({ preventScroll: true });
        if (Number.isFinite(savedY)) {
            window.scrollTo({ top: savedY, behavior: "instant" });
        } else if (target) {
            target.scrollIntoView({ behavior: "instant" });
        } else {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }

    // Keep the audio element alive while replacing the server-rendered page.
    async function navigate(url, addEntry, savedY) {
        pendingRequest?.abort();
        const request = new AbortController();
        pendingRequest = request;
        try {
            const response = await fetch(url, {
                signal: request.signal,
            });
            if (!response.ok)
                throw new Error(`HTTP ${response.status}`);
            const html = new DOMParser().parseFromString(
                await response.text(),
                "text/html",
            );
            const content = html.querySelector("#page-content");
            const description = html.querySelector(
                'meta[name="description"]',
            );
            if (!content || !description)
                throw new Error("Page content missing");
            if (request.signal.aborted) return;

            if (addEntry) {
                history.replaceState({ scrollY: window.scrollY }, "");
                history.pushState(null, "", url);
            }
            renderedPath = url.pathname;
            unmountPage();
            root.replaceChildren(...content.childNodes);
            root.dataset.page = content.dataset.page;
            document.title = html.title;
            document.querySelector(
                'meta[name="description"]',
            ).content = description.content;
            positionPage(url, savedY);
            unmountPage = mountPage(root);
        } catch {
            if (request.signal.aborted) return;
            if (addEntry) location.assign(url);
            else location.reload();
        }
    }

    document.addEventListener("click", (event) => {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        )
            return;
        const link = event.target.closest("a[href]");
        if (
            !link ||
            (link.target && link.target !== "_self") ||
            link.hasAttribute("download")
        )
            return;
        const url = new URL(link.href);
        if (
            url.origin !== location.origin ||
            !pages.has(url.pathname)
        )
            return;
        if (url.pathname === location.pathname) {
            pendingRequest?.abort();
            return;
        }
        event.preventDefault();
        void navigate(url, true);
    });

    window.addEventListener("popstate", (event) => {
        const url = new URL(location.href);
        if (url.pathname !== renderedPath) {
            void navigate(url, false, event.state?.scrollY);
        } else {
            pendingRequest?.abort();
        }
    });
}

const page = document.querySelector("#page-content");
setupChat(document.querySelector("[data-chat]"));
setupPlayer(document.querySelector("[data-player]"));
setupPageNavigation(page, mountPage(page));
