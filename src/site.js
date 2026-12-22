// Renders the static site from the catalog; the work lives in src/catalog/ behind the facade.
// Only Internet Archive embeds may load in frames, and the pages link game files only through
// the Archive: no game file is hosted here, only the Flash emulator (src/catalog/flash.js).
import { createCatalog } from './catalog/facade.js';

export { escapeHtml } from './catalog/shell.js';

// Returns [{ path, html }]: Spanish at the root, English under en/.
export const renderSite = (catalog) => createCatalog(catalog).files();
