/**
 * server.cjs
 *
 * General purpose:
 * Serves this build-free demo over localhost so browser ES modules, fetch()
 * calls, styles, and the D2L bundle load from a normal HTTP origin.
 *
 * How it relates to the other files:
 * - package.json runs this file through npm run dev.
 * - src/exporter.js uses fetch() against this server to read files into ZIPs.
 * - index.html and preview.html are served as static files from this workspace.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
const port = Number(process.argv[2] || 5174);

/**
 * MIME types needed by the simple static server.
 *
 * Reason:
 * Browser modules require JavaScript to be served with a JavaScript MIME type.
 */
const mimeTypes = {
	".css": "text/css; charset=utf-8",
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
};

/**
 * Handles one static file request.
 *
 * @param {import("node:http").IncomingMessage} request - Browser HTTP request.
 * @param {import("node:http").ServerResponse} response - HTTP response writer.
 * @returns {void}
 *
 * Reason:
 * This tiny server replaces a bundler. It resolves the requested path inside
 * the repo, blocks path traversal, reads the file, and writes it with a MIME type.
 */
const server = http.createServer((request, response) => {
	const url = new URL(request.url, `http://${request.headers.host}`);
	const requestedPath = decodeURIComponent(url.pathname);
	const relativePath = requestedPath === "/" ? "index.html" : requestedPath.slice(1);
	const filePath = path.resolve(root, relativePath);

	if (filePath !== root && !filePath.startsWith(rootPrefix)) {
		response.writeHead(403);
		response.end("Forbidden");
		return;
	}

	fs.readFile(filePath, (error, data) => {
		if (error) {
			response.writeHead(404);
			response.end("Not found");
			return;
		}
		response.writeHead(200, {
			"Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
		});
		response.end(data);
	});
});

/**
 * Starts the local server.
 *
 * @returns {void}
 *
 * Reason:
 * The demo needs an HTTP origin for ES module imports and export-time fetch()
 * file reads.
 */
server.listen(port, "127.0.0.1", () => {
	console.log(`Basic SCORM authoring demo running at http://localhost:${port}`);
});
