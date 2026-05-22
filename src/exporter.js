/**
 * src/exporter.js
 *
 * General purpose:
 * Builds downloadable files from the current page JSON.
 *
 * Pattern:
 * - PackageExporter is an application service.
 * - It depends on ZipWriter instead of knowing ZIP internals.
 *
 * Relations:
 * - src/main.js calls PackageExporter from EditorApp.
 * - src/zip.js creates the ZIP Blob.
 * - src/view.js provides escaping helpers for generated HTML/XML.
 */
import { ZipWriter } from "./zip.js";
import { escapeAttr, escapeHtml } from "./view.js";

const editableSourceFiles = [
	"app.js",
	"preview.html",
	"brightspace-core-bundle.js",
	"styles.css",
	"src/main.js",
	"src/model.js",
	"src/view.js",
	"src/exporter.js",
	"src/zip.js",
	"src/preview.js",
];

/**
 * Builds page.json, editable LMS ZIP, and production LMS ZIP downloads.
 */
export class PackageExporter {
	/**
	 * @param {object} [options] - Exporter dependencies.
	 * @param {ZipWriter} [options.zipWriter=new ZipWriter()] - ZIP utility.
	 * @param {string[]} [options.sourceFiles=editableSourceFiles] - Editable package source files.
	 */
	constructor({ zipWriter = new ZipWriter(), sourceFiles = editableSourceFiles } = {}) {
		this.zipWriter = zipWriter;
		this.sourceFiles = sourceFiles;
	}

	/**
	 * Downloads the current page JSON.
	 *
	 * @param {object} page - Current page JSON.
	 * @returns {void}
	 */
	downloadJson(page) {
		const blob = new Blob([`${JSON.stringify(page, null, 2)}\n`], {
			type: "application/json",
		});
		this.downloadBlob(blob, "page.json");
	}

	/**
	 * Downloads an LMS package.
	 *
	 * @param {object} page - Current page JSON.
	 * @param {"editable"|"production"} type - Package mode.
	 * @returns {Promise<void>} Resolves after download starts.
	 */
	async downloadPackage(page, type) {
		const files = type === "editable"
			? await this.buildEditableFiles(page)
			: await this.buildProductionFiles(page);
		const blob = this.zipWriter.createBlob(files);
		this.downloadBlob(blob, `${this.safeFileName(page.title)}-${type}-lms.zip`);
	}

	/**
	 * Builds file objects for the editable LMS package.
	 *
	 * @param {object} page - Current page JSON.
	 * @returns {Promise<Array<{path: string, content: string|Uint8Array}>>} ZIP file objects.
	 */
	async buildEditableFiles(page) {
		const filePaths = [
			"index.html",
			"imsmanifest.xml",
			"assets/data/page.json",
			...this.sourceFiles,
		];
		const files = [
			{ path: "index.html", content: this.buildEditableIndex(page) },
			{ path: "imsmanifest.xml", content: this.buildManifest(page, "Editable LMS editor", filePaths) },
			{ path: "assets/data/page.json", content: `${JSON.stringify(page, null, 2)}\n` },
		];
		files.push(...await this.readSourceFiles(this.sourceFiles));
		return files;
	}

	/**
	 * Builds file objects for the production LMS package.
	 *
	 * @param {object} page - Current page JSON.
	 * @returns {Promise<Array<{path: string, content: string}>>} ZIP file objects.
	 */
	async buildProductionFiles(page) {
		const filePaths = [
			"index.html",
			"imsmanifest.xml",
			"assets/data/page.json",
			"assets/js/runtime.js",
			"assets/css/styles.css",
			"brightspace-core-bundle.js",
		];
		return [
			{ path: "index.html", content: this.buildProductionIndex(page) },
			{ path: "imsmanifest.xml", content: this.buildManifest(page, "Production LMS course", filePaths) },
			{ path: "assets/data/page.json", content: `${JSON.stringify(page, null, 2)}\n` },
			{ path: "assets/js/runtime.js", content: this.buildRuntimeJs() },
			{ path: "assets/css/styles.css", content: this.buildProductionCss() },
			{ path: "brightspace-core-bundle.js", content: await this.fetchText("./brightspace-core-bundle.js") },
		];
	}

	/**
	 * Reads local source files for editable export.
	 *
	 * @param {string[]} paths - Root-relative file paths.
	 * @returns {Promise<Array<{path: string, content: string}>>} File objects.
	 */
	readSourceFiles(paths) {
		return Promise.all(paths.map(async (path) => ({
			path,
			content: await this.fetchText(`./${path}`),
		})));
	}

	/**
	 * Reads one text file over HTTP.
	 *
	 * @param {string} url - Relative file URL.
	 * @returns {Promise<string>} File contents.
	 */
	async fetchText(url) {
		const response = await fetch(url);
		if (!response.ok) throw new Error(`Unable to read ${url}`);
		return response.text();
	}

	/**
	 * Creates editable package index.html.
	 *
	 * @param {object} page - Current page JSON.
	 * @returns {string} Complete HTML document.
	 */
	buildEditableIndex(page) {
		const seedJson = JSON.stringify(page).replace(/</g, "\\u003c");
		const storageKey = `basic-scorm-demo:editable:${Date.now()}:${this.safeFileName(page.title)}`;
		return `<!doctype html>
<html lang="${escapeAttr(page.metadata?.locale || "en")}">
	<head>
		<meta charset="UTF-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1.0" />
		<title>${escapeHtml(page.title)} - editable LMS editor</title>
		<script>
			window.BASIC_SCORM_DEMO_PAGE = ${seedJson};
			window.BASIC_SCORM_STORAGE_KEY = "${escapeAttr(storageKey)}";
		</script>
		<script type="module" src="./brightspace-core-bundle.js"></script>
		<link rel="stylesheet" href="./styles.css" />
	</head>
	<body>
		<div id="app"></div>
		<script type="module" src="./app.js"></script>
	</body>
</html>
`;
	}

	/**
	 * Creates production package index.html.
	 *
	 * @param {object} page - Current page JSON.
	 * @returns {string} Complete HTML document.
	 */
	buildProductionIndex(page) {
		return `<!doctype html>
<html lang="${escapeAttr(page.metadata?.locale || "en")}">
	<head>
		<meta charset="UTF-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1.0" />
		<title>${escapeHtml(page.title)}</title>
		<script type="module" src="./brightspace-core-bundle.js"></script>
		<link rel="stylesheet" href="./assets/css/styles.css" />
	</head>
	<body class="learner-only">
		<main id="course" class="course-shell"></main>
		<script type="module" src="./assets/js/runtime.js"></script>
	</body>
</html>
`;
	}

	/**
	 * Creates SCORM 1.2-style imsmanifest.xml.
	 *
	 * @param {object} page - Current page JSON.
	 * @param {string} label - Package label.
	 * @param {string[]} filePaths - Files included in the ZIP.
	 * @returns {string} XML manifest.
	 */
	buildManifest(page, label, filePaths) {
		const title = `${page.title} - ${label}`;
		return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${escapeAttr(this.safeFileName(title))}" version="1.0"
	xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
	xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
	<metadata>
		<schema>ADL SCORM</schema>
		<schemaversion>1.2</schemaversion>
	</metadata>
	<organizations default="org">
		<organization identifier="org">
			<title>${escapeHtml(title)}</title>
			<item identifier="item" identifierref="resource">
				<title>${escapeHtml(title)}</title>
			</item>
		</organization>
	</organizations>
	<resources>
		<resource identifier="resource" type="webcontent" adlcp:scormtype="sco" href="index.html">
			${filePaths.filter((path) => path !== "imsmanifest.xml").map((path) => `<file href="${escapeAttr(path)}" />`).join("\n\t\t\t")}
		</resource>
	</resources>
</manifest>
`;
	}

	/**
	 * Creates the production learner runtime.
	 *
	 * @returns {string} JavaScript module source.
	 */
	buildRuntimeJs() {
		return `const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (match) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#039;",
}[match]));

const renderBlock = (block) => {
	if (block.type === "heading") return \`<h2>\${escapeHtml(block.content)}</h2>\`;
	if (block.type === "note") {
		return \`
			<d2l-alert type="default">
				<strong>\${escapeHtml(block.title)}</strong>
				<div>\${escapeHtml(block.body)}</div>
			</d2l-alert>
		\`;
	}
	return \`<p>\${escapeHtml(block.content)}</p>\`;
};

const response = await fetch(new URL("../data/page.json", import.meta.url));
const page = await response.json();
document.title = page.title || "SCORM page";
document.documentElement.lang = page.metadata?.locale || "en";
document.querySelector("#course").innerHTML = \`
	<article class="course">
		<header class="course-header">
			<p class="eyebrow">Learner view</p>
			<h1>\${escapeHtml(page.title)}</h1>
		</header>
		<div class="course-content">\${(page.blocks || []).map(renderBlock).join("")}</div>
	</article>
\`;
`;
	}

	/**
	 * Creates the production learner CSS.
	 *
	 * @returns {string} CSS source.
	 */
	buildProductionCss() {
		return `body {
	margin: 0;
	background: #f6f7f9;
	color: #1f2933;
	font-family: Arial, sans-serif;
	line-height: 1.5;
}

.course-shell {
	margin: 0 auto;
	max-width: 900px;
	padding: 2rem;
}

.course {
	background: #ffffff;
	border: 1px solid #d7dde6;
	border-radius: 8px;
	padding: 2rem;
}

.eyebrow {
	color: #4b5563;
	font-size: 0.78rem;
	font-weight: 700;
	letter-spacing: 0;
	margin: 0 0 0.35rem;
	text-transform: uppercase;
}

h1,
h2 {
	line-height: 1.25;
}

@media (max-width: 640px) {
	.course-shell {
		padding: 1rem;
	}

	.course {
		padding: 1.25rem;
	}
}
`;
	}

	/**
	 * Triggers a browser download.
	 *
	 * @param {Blob} blob - Download data.
	 * @param {string} fileName - Suggested file name.
	 * @returns {void}
	 */
	downloadBlob(blob, fileName) {
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = url;
		link.download = fileName;
		document.body.appendChild(link);
		link.click();
		link.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	/**
	 * Converts text into a simple file name.
	 *
	 * @param {*} value - Page title or fallback value.
	 * @returns {string} Safe file name.
	 */
	safeFileName(value) {
		return String(value || "basic-scorm-demo")
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/(^-|-$)/g, "")
			.slice(0, 60) || "basic-scorm-demo";
	}
}

export const packageExporter = new PackageExporter();
export const downloadJson = (page) => packageExporter.downloadJson(page);
export const downloadPackage = (page, type) => packageExporter.downloadPackage(page, type);
