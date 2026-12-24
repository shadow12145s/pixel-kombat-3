// Shared gameplay barrel re-exporting existing PIXEL KOMBAT 3 core modules.
// Zero duplication: Mobile, PC, and TV editions run the exact same engine, rules,
// fighters, stages, combat, animations, audio, and persistence.
export { Engine, VIEW_W, VIEW_H, GROUND_Y, STEP, clamp } from '../js/engine.js';
export { Game, ARCADE_LADDER } from '../js/game.js';
export { SaveSystem, DEFAULT_SAVE } from '../js/save.js';
export { AudioSystem } from '../js/audio.js';
export { CHARACTERS, getChar, blankInput } from '../js/fighters.js';
export { STAGES, getStageDef } from '../js/stages.js';
export { drawPreview, renderPortrait } from '../js/animation.js';
export { t, MOVES, MECHANICS, MODES_HELP, DIFFICULTY_NOTES } from '../js/i18n.js';
