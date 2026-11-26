import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import react from "eslint-plugin-react";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default defineConfig([
    globalIgnores([
        ".portfolio-checks/",
        "frontend/dist/",
        "frontend/.prerender/",
        "test-results/",
    ]),
    {
        files: ["*.mjs", "frontend/*.mjs"],
        extends: [js.configs.recommended],
        languageOptions: { globals: globals.node },
    },
    {
        files: ["e2e/**/*.mjs"],
        extends: [js.configs.recommended],
        languageOptions: {
            globals: { ...globals.node, ...globals.browser },
        },
    },
    {
        files: ["frontend/src/**/*.{js,jsx}"],
        extends: [
            js.configs.recommended,
            react.configs.flat["jsx-runtime"],
        ],
        languageOptions: {
            globals: globals.browser,
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { "react-hooks": hooks },
        rules: {
            "react/jsx-uses-vars": "error",
            "react-hooks/rules-of-hooks": "error",
            "react-hooks/exhaustive-deps": "error",
        },
    },
]);
