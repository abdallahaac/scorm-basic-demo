/**
 * src/model.js
 *
 * General purpose:
 * Owns the page data model and the small domain services that create and store
 * page data.
 *
 * Pattern:
 * - BlockFactory is a Factory: it creates valid block objects.
 * - PageRepository is a Repository: it hides localStorage/seed/default loading.
 *
 * Relations:
 * - src/main.js injects these services into EditorApp.
 * - src/view.js uses BlockFactory labels/types to render controls.
 * - src/exporter.js packages the page object shape defined here.
 */

export const STORAGE_KEY = window.BASIC_SCORM_STORAGE_KEY || "basic-scorm-demo:page";

export const blockTypes = [
	{ type: "heading", label: "Heading" },
	{ type: "text", label: "Text" },
	{ type: "note", label: "Note" },
];

export const defaultPage = {
	title: "Basic SCORM authoring demo",
	metadata: {
		schemaVersion: 1,
		locale: "en",
		lastSaved: null,
	},
	blocks: [
		{
			id: createId("block"),
			type: "heading",
			content: "Editable lesson page",
		},
		{
			id: createId("block"),
			type: "text",
			content: "Edit this content directly on the page. The JSON panel updates live and both export buttons package the same content model.",
		},
		{
			id: createId("block"),
			type: "note",
			title: "What this demo keeps",
			body: "A small editor, live preview, an editable LMS package, and a production LMS package.",
		},
	],
};

/**
 * Creates valid content blocks for the editor.
 */
export class BlockFactory {
	/**
	 * @param {object} [options] - Factory options.
	 * @param {Array<{type: string, label: string}>} [options.types=blockTypes] - Allowed block types.
	 * @param {(prefix: string) => string} [options.idFactory=createId] - Id creator.
	 */
	constructor({ types = blockTypes, idFactory = createId } = {}) {
		this.types = types;
		this.idFactory = idFactory;
	}

	/**
	 * Returns the addable block types.
	 *
	 * @returns {Array<{type: string, label: string}>} Block type metadata.
	 */
	listTypes() {
		return [...this.types];
	}

	/**
	 * Creates one new block.
	 *
	 * @param {"heading"|"text"|"note"} type - Requested block type.
	 * @returns {object} New block object with id and starter fields.
	 */
	create(type) {
		if (type === "heading") {
			return { id: this.idFactory("block"), type, content: "New heading" };
		}
		if (type === "note") {
			return {
				id: this.idFactory("block"),
				type,
				title: "Note title",
				body: "Note body text.",
			};
		}
		return {
			id: this.idFactory("block"),
			type: "text",
			content: "New paragraph text.",
		};
	}

	/**
	 * Finds the display label for a block type.
	 *
	 * @param {string} type - Block type from page.blocks.
	 * @returns {string} Human-readable label.
	 */
	getLabel(type) {
		return this.types.find((item) => item.type === type)?.label || "Block";
	}
}

/**
 * Loads, saves, and resets page JSON.
 */
export class PageRepository {
	/**
	 * @param {object} [options] - Repository options.
	 * @param {Storage} [options.storage=window.localStorage] - Browser storage.
	 * @param {string} [options.storageKey=STORAGE_KEY] - Draft storage key.
	 * @param {object|null} [options.seedPage=window.BASIC_SCORM_DEMO_PAGE] - Editable package seed.
	 * @param {object} [options.starterPage=defaultPage] - Default starter content.
	 */
	constructor({
		storage = window.localStorage,
		storageKey = STORAGE_KEY,
		seedPage = window.BASIC_SCORM_DEMO_PAGE || null,
		starterPage = defaultPage,
	} = {}) {
		this.storage = storage;
		this.storageKey = storageKey;
		this.seedPage = seedPage;
		this.starterPage = starterPage;
	}

	/**
	 * Loads the current page.
	 *
	 * @returns {object} Page JSON from storage, seed data, or starter content.
	 */
	load() {
		try {
			const stored = this.storage.getItem(this.storageKey);
			if (stored) return JSON.parse(stored);
		} catch {
			// Some LMS/browser settings block localStorage.
		}
		if (this.seedPage) return clone(this.seedPage);
		return clone(this.starterPage);
	}

	/**
	 * Saves the current page.
	 *
	 * @param {object} page - Current editable page JSON.
	 * @returns {object} Copy of page with metadata.lastSaved updated.
	 */
	save(page) {
		const nextPage = {
			...page,
			metadata: {
				...page.metadata,
				lastSaved: new Date().toISOString(),
			},
		};
		this.storage.setItem(this.storageKey, JSON.stringify(nextPage));
		return nextPage;
	}

	/**
	 * Clears stored draft data.
	 *
	 * @returns {object} Fresh copy of starter content.
	 */
	reset() {
		try {
			this.storage.removeItem(this.storageKey);
		} catch {
			// Storage reset is best effort.
		}
		return clone(this.starterPage);
	}
}

export const blockFactory = new BlockFactory();
export const pageRepository = new PageRepository();

export const createBlock = (type) => blockFactory.create(type);
export const getBlockLabel = (type) => blockFactory.getLabel(type);
export const loadPage = () => pageRepository.load();
export const savePage = (page) => pageRepository.save(page);
export const resetPage = () => pageRepository.reset();

/**
 * Creates a unique id for page blocks.
 *
 * @param {string} prefix - Prefix such as "block".
 * @returns {string} Unique id string.
 */
export function createId(prefix) {
	if (window.crypto?.randomUUID) return `${prefix}-${window.crypto.randomUUID()}`;
	return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function clone(value) {
	return JSON.parse(JSON.stringify(value));
}
