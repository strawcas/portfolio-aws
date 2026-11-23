import * as THREE from "three";

export function mountSphere(container) {
    const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
    });
    const canvas = renderer.domElement;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.z = 5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const particleCount = 5000;
    const radius = 1.8;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
        const theta = 2 * Math.PI * Math.random();
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.cos(phi);
        positions[i * 3 + 2] =
            radius * Math.sin(phi) * Math.sin(theta);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3),
    );
    const material = new THREE.PointsMaterial({
        color: "#a5bfff",
        size: 0.018,
        transparent: true,
        opacity: 0.85,
        sizeAttenuation: true,
    });
    const sphere = new THREE.Points(geometry, material);
    scene.add(sphere);

    canvas.tabIndex = 0;
    canvas.setAttribute(
        "aria-label",
        "Particle sphere. Drag or use the left and right arrow keys to rotate.",
    );
    container.append(canvas);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let pointerId;
    let previousX;
    let previousTime;
    let angularVelocity = 0;
    let frame;

    const draw = () => renderer.render(scene, camera);
    function stopMomentum() {
        cancelAnimationFrame(frame);
        angularVelocity = 0;
    }

    function animate(time) {
        sphere.rotation.y +=
            angularVelocity * Math.min(time - previousTime, 50);
        angularVelocity *= 0.995;
        previousTime = time;
        draw();
        if (Math.abs(angularVelocity) > 0.00001)
            frame = requestAnimationFrame(animate);
    }

    canvas.addEventListener("pointerdown", (event) => {
        if (pointerId !== undefined || event.button !== 0) return;
        stopMomentum();
        pointerId = event.pointerId;
        previousX = event.clientX;
        previousTime = event.timeStamp;
        canvas.setPointerCapture(pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
        if (pointerId !== event.pointerId) return;
        const rotation = (event.clientX - previousX) * 0.005;
        sphere.rotation.y += rotation;
        angularVelocity =
            rotation / Math.max(event.timeStamp - previousTime, 1);
        previousX = event.clientX;
        previousTime = event.timeStamp;
        draw();
    });
    canvas.addEventListener("pointerup", (event) => {
        if (pointerId !== event.pointerId) return;
        pointerId = undefined;
        if (
            !reduced.matches &&
            event.timeStamp - previousTime < 150
        ) {
            previousTime = performance.now();
            frame = requestAnimationFrame(animate);
        }
    });
    canvas.addEventListener("lostpointercapture", () => {
        if (pointerId === undefined) return;
        pointerId = undefined;
        stopMomentum();
    });
    canvas.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
            return;
        event.preventDefault();
        stopMomentum();
        sphere.rotation.y += event.key === "ArrowLeft" ? -0.15 : 0.15;
        draw();
    });
    reduced.addEventListener("change", stopMomentum);

    const resize = new ResizeObserver(() => {
        const { clientWidth, clientHeight } = container;
        if (!clientWidth || !clientHeight) return;
        camera.aspect = clientWidth / clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(clientWidth, clientHeight);
        draw();
    });
    resize.observe(container);
    window.addEventListener("pagehide", ({ persisted }) => {
        stopMomentum();
        if (persisted) return;
        resize.disconnect();
        reduced.removeEventListener("change", stopMomentum);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
    });
}
