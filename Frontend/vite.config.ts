
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "vendor-react", test: /node_modules[\\/](react|react-dom|react-router|react-router-dom)/ },
            { name: "vendor-markdown", test: /node_modules[\\/](react-markdown|remark-gfm|unified|remark|rehype|mdast|micromark)/ },
          ],
        },
      },
    },
  },
});
