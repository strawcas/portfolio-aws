const links = [
    {
        href: "#skills",
        label: "SKILLSET",
        visibility: "hidden min-[420px]:block",
    },
    { href: "#experience", label: "EXPERIENCE" },
    { href: "#projects", label: "PROJECTS" },
    {
        href: "#education",
        label: "EDUCATION",
        visibility: "hidden min-[493px]:block",
    },
    { href: "#about", label: "ABOUT-ME" },
    { href: "#contact", label: "CONTACT" },
];

export default function Navigation({ floating = false }) {
    return (
        <nav
            aria-label={
                floating ? "Floating navigation" : "Main navigation"
            }
            className={
                floating
                    ? "fixed bottom-[var(--floating-navigation-bottom)] left-1/2 z-50 hidden w-max max-w-[calc(100%-2rem)] -translate-x-1/2 md:block"
                    : "order-last w-full xl:absolute xl:left-1/2 xl:order-none xl:w-auto xl:-translate-x-1/2"
            }
        >
            <ul className="mx-auto flex w-fit max-w-full items-center justify-center gap-x-2 rounded-2xl border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] whitespace-nowrap text-white/80 backdrop-blur-md min-[360px]:gap-x-4 min-[360px]:px-3 min-[686px]:gap-x-6 min-[686px]:px-6 min-[686px]:text-sm xl:gap-x-8 xl:rounded-full [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
                {links.map(({ href, label, visibility }) => (
                    <li key={href} className={visibility}>
                        <a
                            href={href}
                            className="transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                        >
                            {label}
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
