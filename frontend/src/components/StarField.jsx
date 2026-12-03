const flights = [
    { left: "36%", top: "23%", angle: "42deg", delay: "-180ms" },
    { left: "68%", top: "11%", angle: "51deg", delay: "1s" },
    { left: "16%", top: "54%", angle: "37deg", delay: "2s" },
    { left: "50%", top: "39%", angle: "46deg", delay: "3s" },
    { left: "22%", top: "16%", angle: "54deg", delay: "4s" },
    { left: "72%", top: "56%", angle: "39deg", delay: "5s" },
];

export default function StarField({ background = false }) {
    return (
        <div
            className={`pointer-events-none absolute inset-0 ${background ? "star-field-background" : ""}`}
            data-star-field
            aria-hidden="true"
        >
            {flights.map(({ left, top, angle, delay }) => (
                <span
                    key={delay}
                    className="shooting-star hidden motion-safe:block"
                    style={{
                        left,
                        top,
                        "--star-angle": angle,
                        "--star-delay": delay,
                    }}
                />
            ))}
        </div>
    );
}
