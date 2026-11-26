import { prerenderToNodeStream } from "react-dom/static";
import App from "./App";
import { routes } from "./routes";

function escapeHtml(text) {
    return text
        .replaceAll("&", "&amp;")
        .replaceAll('"', "&quot;")
        .replaceAll("<", "&lt;");
}

export function renderPages(template) {
    return Promise.all(
        Object.entries(routes).map(
            async ([pathname, { title, description }]) => {
                const { prelude } = await prerenderToNodeStream(
                    <App initialPath={pathname} />,
                );
                let html = "";
                for await (const chunk of prelude.setEncoding("utf8"))
                    html += chunk;
                const filename =
                    pathname === "/"
                        ? "index.html"
                        : `${pathname.slice(1)}.html`;
                return [
                    filename,
                    template
                        .replace(
                            /<title>[^<]+<\/title>/,
                            () =>
                                `<title>${escapeHtml(title)}</title>`,
                        )
                        .replace(
                            /(<meta name="description" content=")[^"]*/,
                            (_, start) =>
                                start + escapeHtml(description),
                        )
                        .replace("<!--app-->", () => html),
                ];
            },
        ),
    );
}
