import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // React Three Fiber is intentionally imperative: camera and texture
    // state is mutated inside useFrame, which the React Compiler lint rules
    // do not model.
    files: [
      "src/components/atlas/**/*.{ts,tsx}",
      "src/lib/atlas/**/*.ts",
    ],
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    ".photo-test/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
