import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const motion = "(prefers-reduced-motion: no-preference)";
const pointer = "(hover: hover) and (pointer: fine)";

function mountMagnetic(zone) {
    const button = zone.querySelector("a");
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let tween;
    function reset() {
        tween = gsap.to(button, {
            x: 0,
            y: 0,
            duration: 0.55,
            ease: "elastic.out(1, 0.5)",
            overwrite: true,
        });
    }
    zone.addEventListener(
        "pointermove",
        (event) => {
            if (
                event.pointerType === "touch" ||
                button.matches(":focus-visible")
            )
                return;
            const bounds = zone.getBoundingClientRect();
            const x = event.clientX - bounds.left - bounds.width / 2;
            const y = event.clientY - bounds.top - bounds.height / 2;
            if (
                Math.hypot(
                    x / (bounds.width / 2),
                    y / (bounds.height / 2),
                ) > 1
            ) {
                reset();
                return;
            }
            tween = gsap.to(button, {
                x: x * 0.4,
                y: y * 0.4,
                duration: 0.2,
                ease: "power3.out",
                overwrite: true,
            });
        },
        options,
    );
    zone.addEventListener("pointerleave", reset, options);
    zone.addEventListener("pointercancel", reset, options);
    button.addEventListener("focus", reset, options);
    window.addEventListener("blur", reset, options);
    return () => {
        listeners.abort();
        tween?.kill();
        gsap.set(button, { clearProps: "transform" });
    };
}

function mountCardTilt(cards) {
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    cards.forEach((card) => {
        const visual = card.querySelector(".projects-visual");
        const optionsForTilt = { duration: 0.6, ease: "power3.out" };
        const rotateX = gsap.quickTo(
            visual,
            "rotationX",
            optionsForTilt,
        );
        const rotateY = gsap.quickTo(
            visual,
            "rotationY",
            optionsForTilt,
        );
        gsap.set(visual, {
            transformPerspective: 900,
            transformOrigin: "center",
        });
        card.addEventListener(
            "pointermove",
            (event) => {
                const bounds = card.getBoundingClientRect();
                const x =
                    (event.clientX - bounds.left) / bounds.width;
                const y =
                    (event.clientY - bounds.top) / bounds.height;
                rotateX((0.5 - y) * 8);
                rotateY((x - 0.5) * 10);
                card.style.setProperty("--pointer-x", `${x * 100}%`);
                card.style.setProperty("--pointer-y", `${y * 100}%`);
            },
            options,
        );
        card.addEventListener(
            "pointerleave",
            () => {
                rotateX(0);
                rotateY(0);
            },
            options,
        );
    });
    return () => {
        listeners.abort();
        cards.forEach((card) => {
            card.style.removeProperty("--pointer-x");
            card.style.removeProperty("--pointer-y");
        });
    };
}

export function mountHomeMotion(root) {
    const find = (selector) => root.querySelector(selector);
    const all = (selector) => root.querySelectorAll(selector);
    const header = find("[data-hero-header]");
    const nav = find("[data-floating-nav]");
    const observer = new IntersectionObserver(([entry]) => {
        nav.hidden = entry.isIntersecting;
    });
    observer.observe(header);

    const media = gsap.matchMedia();
    media.add(
        motion,
        () => {
            const shell = find(".motion-shell");
            gsap.to(find(".motion-progress"), {
                scaleX: 1,
                ease: "none",
                scrollTrigger: {
                    trigger: shell,
                    start: "top top",
                    end: "bottom bottom",
                    scrub: 0.2,
                },
            });
            all(".experience-details").forEach((line) => {
                gsap.fromTo(
                    line,
                    { "--timeline-progress": 0 },
                    {
                        "--timeline-progress": 1,
                        ease: "none",
                        scrollTrigger: {
                            trigger: line,
                            start: "top 75%",
                            end: "bottom 75%",
                            scrub: 0.4,
                        },
                    },
                );
            });
            all(".projects-orbitArt").forEach((art) => {
                const float = gsap.timeline({
                    paused: true,
                    repeat: -1,
                    yoyo: true,
                });
                float
                    .to(
                        art.querySelector(".projects-subCore"),
                        {
                            y: -10,
                            rotation: -3,
                            duration: 3,
                            ease: "sine.inOut",
                        },
                        0,
                    )
                    .to(
                        art.querySelectorAll(".projects-orbitToken"),
                        {
                            y: -7,
                            duration: 2.5,
                            stagger: 0.2,
                            ease: "sine.inOut",
                        },
                        0,
                    );
                ScrollTrigger.create({
                    trigger: art,
                    start: "top bottom",
                    end: "bottom top",
                    onToggle: ({ isActive }) =>
                        isActive ? float.play() : float.pause(),
                });
            });

            gsap.to(find("[data-hero-content]"), {
                y: () => -Math.min(window.innerHeight * 0.2, 180),
                autoAlpha: 0,
                ease: "none",
                scrollTrigger: {
                    trigger: find("#top"),
                    start: "top top",
                    end: "45% top",
                    scrub: 0.35,
                    invalidateOnRefresh: true,
                },
            });
            gsap.from(
                all("[data-hero-content] h1, [data-hero-content] p"),
                {
                    y: 22,
                    opacity: 0.25,
                    duration: 1,
                    stagger: 0.15,
                    ease: "power3.out",
                    clearProps: "transform,opacity",
                },
            );

            function reveal(elements, trigger, stagger = 0) {
                gsap.from(elements, {
                    y: 28,
                    opacity: 0.25,
                    duration: 0.85,
                    stagger,
                    ease: "power3.out",
                    clearProps: "transform,opacity",
                    scrollTrigger: {
                        trigger,
                        start: "top 90%",
                        once: true,
                    },
                });
            }
            const groups = [
                [
                    ".skills-header, .experience-heading, .projects-heading, .contact-heading, .projects-bridge",
                    0.12,
                ],
                [".experience-entry", 0.15],
                [
                    ".about-content, .contact-email, .contact-profiles",
                    0.1,
                ],
            ];
            groups.forEach(([selector, stagger]) => {
                all(selector).forEach((group) =>
                    reveal(group.children, group, stagger),
                );
            });
            all(".skills-group").forEach((group) => {
                reveal(
                    group.querySelector(".skills-groupHeading"),
                    group,
                );
                reveal(
                    group.querySelectorAll(".skills-tech > *"),
                    group,
                    0.035,
                );
            });
            all(
                ".experience-highlights li, .projects-card, .about-portrait",
            ).forEach((item) => {
                reveal(item, item);
            });
            all(".projects-visual").forEach((visual) => {
                gsap.fromTo(
                    visual.firstElementChild,
                    { scale: 1.06 },
                    {
                        scale: 1,
                        ease: "none",
                        scrollTrigger: {
                            trigger: visual,
                            start: "top bottom",
                            end: "center center",
                            scrub: 0.7,
                        },
                    },
                );
            });

            let refreshFrame;
            const resizing = new ResizeObserver(() => {
                cancelAnimationFrame(refreshFrame);
                refreshFrame = requestAnimationFrame(() =>
                    ScrollTrigger.refresh(),
                );
            });
            resizing.observe(shell);
            return () => {
                resizing.disconnect();
                cancelAnimationFrame(refreshFrame);
            };
        },
        root,
    );
    media.add(
        `${pointer} and ${motion}`,
        () => mountCardTilt(all(".projects-card")),
        root,
    );
    media.add(
        `(min-width: 1024px) and ${pointer} and ${motion}`,
        () => mountMagnetic(find("[data-magnetic-zone]")),
        root,
    );

    return () => {
        observer.disconnect();
        media.revert();
    };
}
