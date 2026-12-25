import { fileURLToPath, URL } from "node:url";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  publicDir: "static/imagenes",
  build: {
    rollupOptions: {
      input: {
        storefront: resolve(root, "index.html"),
        admin: resolve(root, "admin.html")
      }
    }
  }
});
