import Header from "@/components/Header";
import Navigation from "@/components/Navigation";
import MagneticButton from "@/components/MagneticButton";
import StarField from "@/components/StarField";
import { HiArrowUpRight } from "react-icons/hi2";
import profile from "@data/chatbot-profile.json";
import { useEffect, useRef, useState } from "react";

export default function Home() {
    const headingClassName =
        "w-fit max-w-full bg-linear-to-b from-white from-20% to-[#b8bacd] bg-clip-text text-[clamp(2rem,11vw,3.125rem)] leading-[1.04] font-extrabold tracking-tight text-balance text-transparent sm:pb-2 sm:text-[clamp(2.5rem,5vw,3.75rem)] sm:leading-tight";

    const headerRef = useRef(null);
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

    return (
        <>
            <div
                id="top"
                className="relative isolate flex min-h-svh w-full flex-col gap-4 overflow-hidden bg-[#040517] p-4 max-[360px]:gap-2 sm:gap-8 sm:p-8"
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
                <StarField background />

                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-40 bg-linear-to-b from-transparent to-[#040517]"
                />

                <Header ref={headerRef} />

                <main className="font-[Montserrat,sans-serif] relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-2 text-left max-[360px]:px-0 sm:px-0 sm:text-center">
                    <div
                        data-hero-content
                        className="flex w-full flex-1 flex-col items-start pt-[clamp(0rem,calc(18svh-6.5rem),4.5rem)] pb-[var(--footer-clearance)] sm:min-h-[calc(100svh-16rem)] sm:flex-none sm:items-center sm:justify-center sm:py-10"
                    >
                        <div className="relative isolate flex w-full flex-col items-start sm:items-center">
                            <h1
                                className={`${headingClassName} sm:mt-2`}
                            >
                                <span className="block">
                                    I&apos;m {profile.name}
                                </span>
                                <span className="mt-2 block text-[clamp(1.125rem,3vw,2.5rem)] leading-tight font-semibold sm:mt-3">
                                    {profile.role}
                                </span>
                            </h1>

                            <p className="mt-4 max-w-xl text-base leading-6 text-slate-400 max-[360px]:mt-2 max-[360px]:text-[15px] max-[360px]:leading-5 sm:mt-6 sm:text-lg sm:leading-8">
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
