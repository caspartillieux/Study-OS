# Anthropic TypeScript SDK (browser bundle)

`anthropic-sdk-1.20.0.js` is the official `@anthropic-ai/sdk` package, version
1.20.0, bundled into one ES module for the browser with esbuild:

    echo 'export { default } from "@anthropic-ai/sdk";' > entry.mjs
    npx esbuild entry.mjs --bundle --format=esm --platform=browser --minify \
      --legal-comments=none --outfile=anthropic-sdk-1.20.0.js

It is loaded only when you send a message in the in-app Claude chat with your
own API key. Licence: see `LICENSE` (from the package).
