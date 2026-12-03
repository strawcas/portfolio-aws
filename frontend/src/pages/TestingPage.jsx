import StarField from "@/components/StarField";

export default function TestingPage() {
    return (
        <main
            className="relative h-screen w-full overflow-hidden"
            aria-label="Shooting stars"
        >
            <StarField />
            <span
                className="shooting-star top-[45%] left-[55%] hidden motion-reduce:block"
                style={{ "--star-angle": "45deg" }}
                aria-hidden="true"
            />
        </main>
    );
}
