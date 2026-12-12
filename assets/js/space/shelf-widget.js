// Bundle a small public projection. The host page needs no credentialed
// requests or access to the blog's other resources.
import catalogues from '@params';
import { registerShelves } from './shelf-embed.js';

registerShelves(catalogues);
