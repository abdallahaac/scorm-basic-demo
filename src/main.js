/**
 * src/main.js
 *
 * General purpose:
 * Browser controller for the editable authoring app.
 *
 * Pattern:
 * - EditorApp is the Controller/Application service.
 * - It receives Repository, Factory, View, Exporter, and PreviewStore
 *   dependencies through the constructor.
 *
 * Relations:
 * - app.js calls startEditor().
 * - src/model.js provides PageRepository and BlockFactory.
 * - src/view.js provides EditorView.
 * - src/exporter.js provides PackageExporter.
 */
import { blockFactory as defaultBlockFactory, pageRepository } from "./model.js";
import { PackageExporter } from "./exporter.js";
import { EditorView } from "./view.js";

const PREVIEW_STORAGE_PREFIX = "basic-scorm-demo:preview:";

/**
 * Stores temporary preview payloads.
 */
class PreviewStore {
	/**
	 * @param {object} [options] - Store options.
	 * @param {Storage} [options.storage=window.localStorage] - Browser storage.
	 * @param {string} [options.prefix=PREVIEW_STORAGE_PREFIX] - Storage key prefix.
	 */
	constructor({ storage = window.localStorage, prefix = PREVIEW_STORAGE_PREFIX } = {}) {
		this.storage = storage;
		this.prefix = prefix;
	}

	/**
	 * Saves a temporary page preview.
	 *
	 * @param {object} page - Current unsaved page JSON.
	 * @returns {string} Preview id used in preview.html URL.
	 */
	save(page) {
		const previewId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
		this.cleanup();
		this.storage.setItem(`${this.prefix}${previewId}`, JSON.stringify(page));
		return previewId;
	}

	/**
	 * Removes old preview payloads.
	 *
	 * @returns {void}
	 */
	cleanup() {
		for (let index = this.storage.length - 1; index >= 0; index -= 1) {
			const key = this.storage.key(index);
			if (key?.startsWith(this.prefix)) this.storage.removeItem(key);
		}
	}
}

/**
 * Coordinates editor state, events, and workflow actions.
 */
export class EditorApp {
	/**
	 * @param {object} options - App dependencies.
	 * @param {HTMLElement|null} options.root - Mount node from index.html.
	 * @param {import("./model.js").PageRepository} [options.repository] - Page persistence.
	 * @param {import("./model.js").BlockFactory} [options.blockFactory] - Block creation.
	 * @param {EditorView} [options.view] - Editor renderer.
	 * @param {PackageExporter} [options.exporter] - Package exporter.
	 * @param {PreviewStore} [options.previewStore] - Preview handoff storage.
	 */
	constructor({
		root,
		repository = pageRepository,
		blockFactory = defaultBlockFactory,
		view = new EditorView({ blockFactory }),
		exporter = new PackageExporter(),
		previewStore = new PreviewStore(),
	}) {
		this.root = root;
		this.repository = repository;
		this.blockFactory = blockFactory;
		this.view = view;
		this.exporter = exporter;
		this.previewStore = previewStore;
		this.page = null;
		this.statusMessage = "";

		this.handleClick = this.handleClick.bind(this);
		this.handleInput = this.handleInput.bind(this);
	}

	/**
	 * Starts the editor.
	 *
	 * @returns {void}
	 */
	start() {
		if (!this.root) return;
		this.page = this.repository.load();
		this.root.addEventListener("click", this.handleClick);
		this.root.addEventListener("input", this.handleInput);
		this.render();
	}

	/**
	 * Renders the editor from current state.
	 *
	 * @returns {void}
	 */
	render() {
		this.view.render({
			root: this.root,
			page: this.page,
			statusMessage: this.statusMessage,
		});
	}

	/**
	 * Routes all click actions from data attributes.
	 *
	 * @param {MouseEvent} event - Click event from the editor root.
	 * @returns {Promise<void>} Resolves after async export actions.
	 */
	async handleClick(event) {
		const clickTarget = event.target instanceof Element ? event.target : null;
		const target = clickTarget?.closest("[data-action], [data-add-block], [data-export], [data-block-action]");
		if (!target || !this.root.contains(target)) return;

		if (target.dataset.action) {
			await this.runToolbarAction(target.dataset.action);
			return;
		}

		if (target.dataset.addBlock) {
			this.addBlock(target.dataset.addBlock);
			return;
		}

		if (target.dataset.export) {
			await this.exportPackage(target.dataset.export);
			return;
		}

		if (target.dataset.blockAction) {
			this.updateBlockOrder(target.dataset.blockId, target.dataset.blockAction);
		}
	}

	/**
	 * Updates page JSON from live contenteditable input.
	 *
	 * @param {InputEvent} event - Input event from an editable field.
	 * @returns {void}
	 */
	handleInput(event) {
		const inputTarget = event.target instanceof Element ? event.target : null;
		const editable = inputTarget?.closest("[data-editable]");
		if (!editable || !this.root.contains(editable)) return;

		const value = editable.textContent.trim();
		if (editable.dataset.pageTitle === "true") {
			this.page.title = value || "Untitled SCORM page";
			this.view.renderJson(this.page);
			return;
		}

		const block = this.page.blocks.find((item) => item.id === editable.dataset.blockId);
		if (!block) return;

		block[editable.dataset.field] = value;
		this.view.renderJson(this.page);
	}

	/**
	 * Executes toolbar actions.
	 *
	 * @param {string} action - Toolbar action id.
	 * @returns {Promise<void>} Resolves after async action, if any.
	 */
	async runToolbarAction(action) {
		if (action === "save") {
			this.save();
			return;
		}
		if (action === "reset") {
			this.reset();
			return;
		}
		if (action === "preview") {
			this.openPreview();
			return;
		}
		if (action === "json") {
			this.exporter.downloadJson(this.page);
			this.setStatus("Downloaded page.json.");
		}
	}

	/**
	 * Saves page state through PageRepository.
	 *
	 * @returns {void}
	 */
	save() {
		try {
			this.page = this.repository.save(this.page);
			this.statusMessage = "Saved in this browser.";
			this.render();
		} catch {
			this.setStatus("Save failed because browser storage is unavailable.");
		}
	}

	/**
	 * Resets the editor to starter content.
	 *
	 * @returns {void}
	 */
	reset() {
		if (!window.confirm("Reset this demo page to the starter content?")) return;
		this.page = this.repository.reset();
		this.statusMessage = "Reset to starter content.";
		this.render();
	}

	/**
	 * Adds a new content block.
	 *
	 * @param {"heading"|"text"|"note"} type - Block type to add.
	 * @returns {void}
	 */
	addBlock(type) {
		this.page.blocks.push(this.blockFactory.create(type));
		this.statusMessage = "Added a content block.";
		this.render();
	}

	/**
	 * Moves or deletes one block.
	 *
	 * @param {string} blockId - Target block id.
	 * @param {"up"|"down"|"delete"} action - Block action.
	 * @returns {void}
	 */
	updateBlockOrder(blockId, action) {
		const index = this.page.blocks.findIndex((block) => block.id === blockId);
		if (index === -1) return;

		if (action === "delete") {
			this.page.blocks.splice(index, 1);
		} else if (action === "up" && index > 0) {
			[this.page.blocks[index - 1], this.page.blocks[index]] = [this.page.blocks[index], this.page.blocks[index - 1]];
		} else if (action === "down" && index < this.page.blocks.length - 1) {
			[this.page.blocks[index], this.page.blocks[index + 1]] = [this.page.blocks[index + 1], this.page.blocks[index]];
		}

		this.statusMessage = "Page structure updated.";
		this.render();
	}

	/**
	 * Downloads an LMS package.
	 *
	 * @param {"editable"|"production"} type - Package mode.
	 * @returns {Promise<void>} Resolves after download starts.
	 */
	async exportPackage(type) {
		this.setStatus(`Preparing ${type} package...`);
		try {
			await this.exporter.downloadPackage(this.page, type);
			this.setStatus(`Downloaded ${type} LMS package.`);
		} catch (error) {
			console.error(error);
			this.setStatus("Export failed. Run the demo from npm run dev so local files can be read.");
		}
	}

	/**
	 * Opens learner preview in a new tab.
	 *
	 * @returns {void}
	 */
	openPreview() {
		let previewId;
		try {
			previewId = this.previewStore.save(this.page);
		} catch {
			this.setStatus("Preview needs localStorage, but this browser blocked it.");
			return;
		}

		const previewUrl = new URL("./preview.html", window.location.href);
		previewUrl.searchParams.set("preview", previewId);
		const previewWindow = window.open(previewUrl.href, "_blank");
		if (!previewWindow) {
			this.setStatus("The browser blocked the preview tab.");
			return;
		}
		previewWindow.opener = null;
		this.setStatus("Preview opened in a new tab.");
	}

	/**
	 * Updates status text.
	 *
	 * @param {string} message - User-facing status.
	 * @returns {void}
	 */
	setStatus(message) {
		this.statusMessage = message;
		const status = document.querySelector("#statusMessage");
		if (status) status.textContent = this.statusMessage;
	}
}

/**
 * Starts the authoring editor from app.js.
 *
 * @param {HTMLElement|null} mountNode - #app element.
 * @returns {void}
 */
export function startEditor(mountNode) {
	new EditorApp({ root: mountNode }).start();
}
