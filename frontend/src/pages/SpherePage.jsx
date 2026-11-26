import { useEffect, useRef, useState } from "react";

export default function SpherePage() {
    const container = useRef(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        let cleanup;
        import("../components/sphere.js")
            .then(({ mountSphere }) => {
                if (active) cleanup = mountSphere(container.current);
            })
            .catch(() => {
                if (active) setFailed(true);
            });
        return () => {
            active = false;
            cleanup?.();
        };
    }, []);
    return (
        <main
            data-sphere
            aria-label="Particle sphere"
            className="h-[500px] w-[500px] max-w-full"
        >
            {failed && (
                <p className="p-4">
                    The particle sphere requires WebGL.
                </p>
            )}
            <noscript>
                <p className="p-4">
                    The particle sphere requires JavaScript.
                </p>
            </noscript>
            <div ref={container} className="h-full w-full" />
        </main>
    );
}
