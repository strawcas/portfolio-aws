import Header from "@/components/Header";
import Navigation from "@/components/Navigation";
import MagneticButton from "@/components/MagneticButton";
import { HiArrowUpRight } from "react-icons/hi2";
import profile from "@data/chatbot-profile.json";
import { useEffect, useRef, useState } from "react";
import { mountStars } from "./stars";

export default function Home() {
    const headingClassName =
        "w-fit max-w-full bg-linear-to-b from-white from-20% to-[#b8bacd] bg-clip-text pb-2 text-[clamp(1.75rem,5vw,3.75rem)] leading-tight font-extrabold tracking-tight text-balance text-transparent";

    const headerRef = useRef(null);
    const stars = useRef(null);
    const [showBottomNavigation, setShowBottomNavigation] =
        useState(false);

    useEffect(() => {
        const header = headerRef.current;
        if (!header) return;

        const observer = new IntersectionObserver(([entry]) => {
            setShowBottomNavigation(!entry.isIntersecting);
        });
        observer.observe(header);

        return () => observer.disconnect();
    }, []);
    useEffect(() => mountStars(stars.current, true), []);

    return (
        <>
            <div
                id="top"
                className="relative isolate flex min-h-svh w-full flex-col gap-6 overflow-hidden bg-[#040517] p-4 sm:gap-8 sm:p-8"
                style={{
                    backgroundImage: `
                    radial-gradient(
                        ellipse 55% 70% at 50% 0%,
                        rgb(255 255 255 / 0.13) 0%,
                        transparent 100%
                    ),
                    radial-gradient(
                        ellipse 45% 55% at 100% 0%,
                        rgb(167 139 250 / 0.2) 0%,
                        transparent 100%
                    )
                `,
                }}
            >
                <div
                    ref={stars}
                    className="pointer-events-none absolute inset-0"
                    data-star-field
                    aria-hidden="true"
                />

                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-40 bg-linear-to-b from-transparent to-[#040517]"
                />

                <Header ref={headerRef} />

                <main className="font-[Montserrat,sans-serif] relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center text-center">
                    <div
                        data-hero-content
                        className="flex min-h-[calc(100svh-14rem)] w-full flex-col items-center justify-center py-10 sm:min-h-[calc(100svh-16rem)] pb-44 sm:pb-10"
                    >
                        <div className="relative isolate flex w-full flex-col items-center">
                            <h1
                                className={`mt-2 ${headingClassName}`}
                            >
                                I&apos;m {profile.name}
                                <span className="mt-3 block text-[clamp(1.125rem,3vw,2.5rem)] font-semibold">
                                    {profile.role}
                                </span>
                            </h1>

                            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg sm:leading-8">
                                {profile.heroSummary}
                            </p>
                        </div>

                        <MagneticButton href="#projects">
                            Explore my work
                            <HiArrowUpRight
                                aria-hidden="true"
                                className="size-4"
                            />
                        </MagneticButton>
                    </div>
                </main>
            </div>
            {showBottomNavigation && <Navigation floating />}
        </>
    );
}
