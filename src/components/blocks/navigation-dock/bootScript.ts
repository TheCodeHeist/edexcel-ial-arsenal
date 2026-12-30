import initialModel from './initial-model.js?raw';
import boot from './navigation-boot.js?raw';

// Identical inline source/hash on every shell route; only trusted template
// data changes. Stored values never become markup or executable source.
export const navigationBoot = `(function(){\n${initialModel.replace(/^export /gm,'')}\n${boot}\n})();`;
