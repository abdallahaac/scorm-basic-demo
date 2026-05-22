/**
 * src/preview.js
 *
 * General purpose:
 * Starts the learner preview page.
 *
 * Pattern:
 * - PreviewApp is a tiny controller for preview.html.
 *
 * Relations:
 * - src/main.js writes unsaved page JSON to localStorage.
 * - PreviewApp reads that JSON and delegates rendering to LearnerView.
 */
import { LearnerView } from "./view.js";

const PREVIEW_STORAGE_PREFIX = "basic-scorm-demo:preview:";

/**
 * Preview page controller.
 */
class PreviewApp {
	/**
	 * @param {object} options - App dependencies.
	 * @param {HTMLElement|null} options.root - Learner mount node.
	 * @param {Storage} [options.storage=window.localStorage] - Browser storage.
	 * @param {LearnerView} [options.view=new LearnerView()] - Learner renderer.
	 * @param {string} [options.prefix=PREVIEW_STORAGE_PREFIX] - Preview storage prefix.
	 */
	constructor({
		root,
		storage = window.localStorage,
		view = new LearnerView(),
		prefix = PREVIEW_STORAGE_PREFIX,
	}) {
		this.root = root;
		this.storage = storage;
		this.view = view;
		this.prefix = prefix;
	}

	/**
	 * Starts preview rendering.
	 *
	 * @returns {void}
	 */
	start() {
		if (!this.root) return;
		const page = this.getPreviewPage();
		if (page) {
			this.view.render({ root: this.root, page });
			return;
		}
		this.renderError();
	}

	/**
	 * Reads temporary preview page JSON.
	 *
	 * @returns {object|null} Page JSON or null.
	 */
	getPreviewPage() {
		const previewId = new URLSearchParams(window.location.search).get("preview");
		if (!previewId) return null;
		try {
			const stored = this.storage.getItem(`${this.prefix}${previewId}`);
			return stored ? JSON.parse(stored) : null;
		} catch {
			return null;
		}
	}

	/**
	 * Shows a preview failure state.
	 *
	 * @returns {void}
	 */
	renderError() {
		if (!this.root) return;
		this.root.innerHTML = `
			<section class="course">
				<h1>Preview unavailable</h1>
				<p>Return to the editor and open preview again.</p>
			</section>
		`;
	}
}

new PreviewApp({
	root: document.querySelector("#course"),
}).start();
