import tseslint from "typescript-eslint";

export default tseslint.config(...tseslint.configs.strict, {
  ignores: ["node_modules/**"],
});
