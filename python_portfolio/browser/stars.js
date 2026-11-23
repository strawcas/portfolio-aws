import { gsap } from "gsap";

export function mountStars(field, background) {
    const random = gsap.utils.random;
    const fixed = [];
    if (background) {
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < 100; i += 1) {
            const star = document.createElement("div");
            star.className = "fixed-star";
            Object.assign(star.style, {
                left: `${random(0, 100)}%`,
                top: `${random(0, 100)}%`,
                opacity: random(0.3, 0.7),
                scale: random(0.6, 0.8),
            });
            fragment.append(star);
            fixed.push(star);
        }
        field.append(fragment);
    }

    const media = gsap.matchMedia();
    media.add(
        "(prefers-reduced-motion: no-preference)",
        () => {
            if (fixed.length) {
                gsap.to(fixed, {
                    opacity: 0.9,
                    duration: () => random(1.5, 3),
                    repeat: -1,
                    yoyo: true,
                    ease: "sine.inOut",
                });
            }
            const moving = new Map();
            const timer = window.setInterval(() => {
                if (document.hidden) return;
                const star = document.createElement("div");
                const angle = random(35, 55);
                const radians = (angle * Math.PI) / 180;
                const distance = random(500, 800);
                star.className = "shooting-star";
                star.style.left = `${random(0, 100)}%`;
                star.style.top = `${random(0, 100)}%`;
                star.style.setProperty("--star-angle", `${angle}deg`);
                field.append(star);
                const tween = gsap.to(star, {
                    x: distance * Math.cos(radians),
                    y: distance * Math.sin(radians),
                    opacity: 0,
                    duration: random(0.8, 1.5),
                    ease: "none",
                    onComplete: () => {
                        star.remove();
                        moving.delete(star);
                    },
                });
                moving.set(star, tween);
            }, 1000);
            return () => {
                clearInterval(timer);
                for (const [star, tween] of moving) {
                    tween.kill();
                    star.remove();
                }
            };
        },
        field,
    );
    return () => {
        media.revert();
        field.replaceChildren();
    };
}
