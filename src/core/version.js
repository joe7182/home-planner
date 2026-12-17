// Versions recorded in every saved project and shown in the UI and report footers (delivery decision §6).
// APP_VERSION: semantic version of the tool. CALC_VERSION: bumped whenever a formula or a default value changes, so a
// saved result can be reproduced or explained. History: CHANGELOG.md.
export { APP_VERSION, SCHEMA_VERSION } from './model/common.js';
export const CALC_VERSION = '0.15.1';
