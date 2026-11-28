import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 2,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "off", launchOptions: { args: ["--no-proxy-server"] } },
  webServer: {
    command: "npx next start -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    env: { COMMERCE_MODE: "mock", COMMERCE_DATA_DIR: ".data-e2e", RELEASE_ZIP_PATH: "../../release/financial-decision-lab-developer-edition.zip" },
  },
});
