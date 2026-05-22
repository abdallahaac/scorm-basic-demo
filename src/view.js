/**
 * src/view.js
 *
 * General purpose:
 * Converts page JSON into editor and learner HTML.
 *
 * Pattern:
 * - EditorView is a View for authoring UI.
 * - LearnerView is a View for preview/production UI.
 *
 * Relations:
 * - src/main.js owns EditorView.
 * - src/preview.js owns LearnerView.
 * - src/exporter.js imports escaping helpers for package templates.
 */
import { blockFactory as defaultBlockFactory } from "./model.js";

/**
 * Renders the authoring interface.
 */
export class EditorView {
	/**
	 * @param {object} [options] - View options.
	 * @param {import("./model.js").BlockFactory} [options.blockFactory] - Block metadata provider.
	 * @param {Document} [options.documentRef=document] - Document used to find JSON/status nodes.
	 */
	constructor({ blockFactory = defaultBlockFactory, documentRef = document } = {}) {
		this.blockFactory = blockFactory;
		this.documentRef = documentRef;
	}

	/**
	 * Renders the complete editor.
	 *
	 * @param {object} options - Render options.
	 * @param {HTMLElement} options.root - Mount node from index.html.
	 * @param {object} options.page - Current page JSON.
	 * @param {string} options.statusMessage - Workflow status text.
	 * @returns {void}
	 */
	render({ root, page, statusMessage }) {
		const lastSaved = page.metadata.lastSaved
			? new Date(page.metadata.lastSaved).toLocaleString()
			: "Not saved";

		root.innerHTML = `
			<div class="app-shell">
				<header class="topbar">
					<div>
						<p class="eyebrow">Basic SCORM demo</p>
						<h1>Authoring tool</h1>
					</div>
					<nav class="toolbar" aria-label="Authoring actions">
						<d2l-button-subtle text="Save" data-action="save"></d2l-button-subtle>
						<d2l-button-subtle text="Preview" data-action="preview"></d2l-button-subtle>
						<d2l-button-subtle text="JSON" data-action="json"></d2l-button-subtle>
						<d2l-button data-export="editable">Editable LMS ZIP</d2l-button>
						<d2l-button primary data-export="production">Production LMS ZIP</d2l-button>
						<d2l-button-subtle text="Reset" data-action="reset"></d2l-button-subtle>
					</nav>
				</header>

				<section class="status-line" aria-live="polite">
					<span>Blocks: ${page.blocks.length}</span>
					<span>Last saved: ${escapeHtml(lastSaved)}</span>
					<span id="statusMessage">${escapeHtml(statusMessage || "Ready")}</span>
				</section>

				<div class="workspace">
					<main class="editor-panel" aria-label="Page editor">
						<div class="add-row" aria-label="Add content">
							${this.blockFactory.listTypes().map((item) => `<d2l-button data-add-block="${item.type}">Add ${escapeHtml(item.label)}</d2l-button>`).join("")}
						</div>
						<article class="page-surface">
							<h2
								class="page-title"
								contenteditable="true"
								spellcheck="true"
								data-editable
								data-page-title="true"
							>${escapeHtml(page.title)}</h2>
							<div id="editor-canvas" class="block-list">
								${page.blocks.map((block, index) => this.renderEditorBlock(block, index, page.blocks.length)).join("")}
							</div>
						</article>
					</main>

					<aside class="json-panel" aria-label="Live JSON">
						<h2>Live JSON</h2>
						<pre id="jsonOutput">${escapeHtml(JSON.stringify(page, null, 2))}</pre>
					</aside>
				</div>
			</div>
		`;
	}

	/**
	 * Refreshes only the live JSON panel.
	 *
	 * @param {object} page - Current page JSON.
	 * @returns {void}
	 */
	renderJson(page) {
		const output = this.documentRef.querySelector("#jsonOutput");
		if (output) output.textContent = JSON.stringify(page, null, 2);
	}

	/**
	 * Renders one editable block card.
	 *
	 * @param {object} block - Block JSON.
	 * @param {number} index - Block position.
	 * @param {number} total - Total block count.
	 * @returns {string} HTML string.
	 */
	renderEditorBlock(block, index, total) {
		return `
			<section class="content-block" data-block-id="${escapeAttr(block.id)}">
				<header class="block-header">
					<strong>${escapeHtml(this.blockFactory.getLabel(block.type))}</strong>
					<div class="block-actions">
						<d2l-button-subtle text="Up" data-block-action="up" data-block-id="${escapeAttr(block.id)}" ${index === 0 ? "disabled" : ""}></d2l-button-subtle>
						<d2l-button-subtle text="Down" data-block-action="down" data-block-id="${escapeAttr(block.id)}" ${index === total - 1 ? "disabled" : ""}></d2l-button-subtle>
						<d2l-button-subtle text="Remove" data-block-action="delete" data-block-id="${escapeAttr(block.id)}"></d2l-button-subtle>
					</div>
				</header>
				${this.renderEditableFields(block)}
			</section>
		`;
	}

	/**
	 * Renders type-specific editable fields.
	 *
	 * @param {object} block - Block JSON.
	 * @returns {string} HTML string.
	 */
	renderEditableFields(block) {
		if (block.type === "heading") {
			return `<h3 class="editable heading-field" ${editableAttrs(block, "content")}>${escapeHtml(block.content)}</h3>`;
		}
		if (block.type === "note") {
			return `
				<div class="note-block">
					<h3 class="editable" ${editableAttrs(block, "title")}>${escapeHtml(block.title)}</h3>
					<p class="editable" ${editableAttrs(block, "body")}>${escapeHtml(block.body)}</p>
				</div>
			`;
		}
		return `<p class="editable" ${editableAttrs(block, "content")}>${escapeHtml(block.content)}</p>`;
	}
}

/**
 * Renders learner-facing pages for preview and production.
 */
export class LearnerView {
	/**
	 * @param {object} [options] - View options.
	 * @param {Document} [options.documentRef=document] - Document to update title/lang.
	 */
	constructor({ documentRef = document } = {}) {
		this.documentRef = documentRef;
	}

	/**
	 * Renders a page for learners.
	 *
	 * @param {object} options - Render options.
	 * @param {HTMLElement} options.root - Learner mount node.
	 * @param {object} options.page - Page JSON.
	 * @returns {void}
	 */
	render({ root, page }) {
		this.documentRef.title = page.title || "SCORM page";
		this.documentRef.documentElement.lang = page.metadata?.locale || "en";
		root.innerHTML = `
			<article class="course">
				<header class="course-header">
					<p class="eyebrow">Learner view</p>
					<h1>${escapeHtml(page.title)}</h1>
				</header>
				<div class="course-content">
					${page.blocks.map((block) => this.renderBlock(block)).join("")}
				</div>
			</article>
		`;
	}

	/**
	 * Renders one learner block.
	 *
	 * @param {object} block - Block JSON.
	 * @returns {string} HTML string.
	 */
	renderBlock(block) {
		if (block.type === "heading") return `<h2>${escapeHtml(block.content)}</h2>`;
		if (block.type === "note") {
			return `
				<d2l-alert type="default">
					<strong>${escapeHtml(block.title)}</strong>
					<div>${escapeHtml(block.body)}</div>
				</d2l-alert>
			`;
		}
		return `<p>${escapeHtml(block.content)}</p>`;
	}
}

export const editorView = new EditorView();
export const learnerView = new LearnerView();

export const renderEditor = (options) => editorView.render(options);
export const renderJson = (page) => editorView.renderJson(page);
export const renderLearnerPage = (options) => learnerView.render(options);

function editableAttrs(block, field) {
	return `contenteditable="true" spellcheck="true" data-editable data-block-id="${escapeAttr(block.id)}" data-field="${field}"`;
}

export const escapeHtml = (value) =>
	String(value ?? "").replace(/[&<>"']/g, (match) => ({
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		'"': "&quot;",
		"'": "&#039;",
	}[match]));

export const escapeAttr = escapeHtml;
