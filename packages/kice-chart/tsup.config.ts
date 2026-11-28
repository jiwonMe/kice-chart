import { defineConfig } from "tsup";

const external = ["react", "react-dom", "react/jsx-runtime", "ztd-charts"];
const esbuildOptions = (o: { charset?: string }) => {
  o.charset = "utf8";
};

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
      react: "src/react.tsx",
      ztd: "src/ztd.ts",
    },
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: false,
    clean: false,
    splitting: true,
    treeshake: true,
    target: "es2020",
    external,
    esbuildOptions,
  },
]);
