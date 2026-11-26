import { useEffect, useRef } from "react";
import { mountStars } from "../components/stars";

export default function TestingPage() {
    const field = useRef(null);
    useEffect(() => mountStars(field.current, false), []);
    return (
        <main
            className="relative h-screen w-full overflow-hidden"
            aria-label="Shooting stars"
        >
            <div
                ref={field}
                className="pointer-events-none absolute inset-0"
                data-star-field
                aria-hidden="true"
            />
            <span
                className="shooting-star top-[45%] left-[55%] hidden motion-reduce:block"
                style={{ "--star-angle": "45deg" }}
                aria-hidden="true"
            />
        </main>
    );
}
