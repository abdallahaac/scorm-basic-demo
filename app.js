/**
 * Browser entry point for the editable authoring tool.
 *
 * Relation to the rest of the app:
 * - index.html loads this file after the D2L bundle and styles.
 * - src/main.js owns state, event handlers, preview, and export workflow.
 * - This file stays tiny so a reader can immediately see where app startup goes.
 */
import { startEditor } from "./src/main.js";

startEditor(document.querySelector("#app"));
