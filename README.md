Random Raindrops is a web app that pulls random bookmarks from a Raindrop.io (https://raindrop.io/) library and displays them in a minimalistic showcase. It is built as a static site without backend dependencies, created with the use of AI.

Features:
- Randomness. Fetches random bookmarks across the entire Raindrop.io library. You can choose how many drops to roll at once—from 1 to 10 cards.

- Private Local Token. Connects to the Raindrop.io API using your personal Test Token. The token should be entered only once on the first launch—then it stays saved locally in the browser's localStorage and can be updated or deleted anytime.

- UI. Features Light and Dark modes (☀︎ / ☾) that automatically adapt to system appearance and use soft gradient placeholders for bookmarks without cover images. Also supports three view modes—standard Cards (◫), a staggered masonry Gallery (🖼︎), and a compact List (☰)—that switch instantly without reloading fetched drops.

- URL Hash Parameters. You can pass settings directly in the URL hash (#) to launch the app with preset options—especially useful when opening the site inside sandboxed views like Raindrop.io's Instant Preview:
	• token — your Raindrop.io Test Token (token=YOUR_TOKEN)
	• theme — 'light' or 'dark'
	• view — 0 (Cards), 1 (Gallery), or 2 (List)
	• count — number of cards from 1 to 10
Example: https://<username>.github.io/random-raindrops/#token=YOUR_TOKEN&theme=dark&view=1&count=6

If you run into any bugs or have questions about the app, feel free to reach out via GitHub Issues.
