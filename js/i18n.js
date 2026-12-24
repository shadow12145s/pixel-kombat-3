// Localisation (English / Español) + how-to-play content.
export const ES = {
  tagline: 'LUCHADOR ARCADE ORIGINAL',
  startGame: 'INICIAR JUEGO',
  arcade: 'ARCADE', versus: 'VERSUS', practice: 'PRÁCTICA', survival: 'SUPERVIVENCIA',
  characterSelect: 'SELECCIÓN DE PERSONAJE', settings: 'AJUSTES', howToPlay: 'CÓMO JUGAR', credits: 'CRÉDITOS',
  arcadeRecord: 'RÉCORD ARCADE', clears: 'Victorias', survivalBest: 'Mejor supervivencia', favorite: 'Favorito', finalBoss: 'Jefe final',
  offlineReady: 'SIN CONEXIÓN', menuHint: 'Toca o pulsa ENTER', back: 'VOLVER', selectMode: 'ELIGE MODO',
  arcadeDesc: 'Sube una escalera de 6 combates y derrota al Jefe Final para desbloquearlo.',
  arcadeTag: '6 COMBATES · JEFE FINAL',
  versusDesc: 'Duelo local para 2 jugadores. Al mejor de 3 asaltos con teclado o dos mandos táctiles.',
  versusTag: '2 JUGADORES · AL MEJOR DE 3',
  practiceDesc: 'Salud y tiempo infinitos. Configura al muñeco, aprende combos y practica paradas.',
  practiceTag: 'ENTRENAMIENTO · SIN LÍMITE DE TIEMPO',
  survivalDesc: 'Una barra de salud, rivales infinitos. Se vuelven más duros en cada combate. ¿Cuánto aguantas?',
  survivalTag: 'GAUNTLET · SALUD LIMITADA',
  difficulty: 'DIFICULTAD', arena: 'ARENA', selectFighter: 'ELEGIR LUCHADOR', chooseFighter: 'ELIGE TU LUCHADOR',
  random: 'ALEATORIO', lockIn: 'CONFIRMAR', reset: 'REINICIAR', combo: 'COMBO', damage: 'DAÑO',
  practiceHint: 'R = reiniciar · Puño+Patada = lanzamiento · bloquear a tiempo = parada',
  musicVolume: 'Volumen de música', sfxVolume: 'Volumen de efectos', mute: 'Silenciar todo', language: 'Idioma',
  quality: 'Calidad gráfica', low: 'BAJA', medium: 'MEDIA', high: 'ALTA',
  easy: 'FÁCIL', normal: 'NORMAL', hard: 'DIFÍCIL', expert: 'EXPERTO',
  touchControls: 'Controles táctiles', auto: 'AUTO', on: 'SÍ', off: 'NO', vibration: 'Vibración', display: 'Pantalla',
  fullscreen: 'PANTALLA COMPLETA', resetSave: 'BORRAR PROGRESO Y AJUSTES',
  controlsTitle: 'CONTROLES', mechanicsTitle: 'LO BÁSICO DEL COMBATE', movesTitle: 'MOVIMIENTOS UNIVERSALES', modesTitle: 'MODOS DE JUEGO',
  creditsLead: 'Una carta de amor original a los juegos de pelea arcade de los 90. Cada luchador, movimiento, arena, sonido, canción y píxel se genera en tiempo de ejecución con código original: sin recursos externos ni arte o audio de terceros.',
  cDesign: 'DISEÑO Y CÓDIGO', cArt: 'ARTE PIXEL', cAudio: 'MÚSICA Y SONIDO', cRoster: 'EL REPARTO',
  creditsFine: 'No se usan personajes, música, nombres ni parecidos con derechos de autor. Inspirado en la época dorada de los juegos de pelea arcade. Hecho para teclados, pantallas táctiles y móviles antiguos.',
  paused: 'PAUSA', resume: 'CONTINUAR', restartFight: 'REINICIAR COMBATE', quitToMenu: 'SALIR AL MENÚ', pauseHint: 'ESC / P — continuar',
  special: 'ESPECIAL', rotateHint: 'Gira el dispositivo a horizontal para la experiencia arcade completa',
  p1Choose: 'ELIGE P1',
  online: 'MULTIJUGADOR ONLINE', onlineMode: 'MULTIJUGADOR ONLINE',
  onlineLead: 'Lucha contra un rival real en línea. Crea una sala privada, únete con un código o entra a una partida rápida.',
  createRoom: 'CREAR SALA', joinRoom: 'UNIRSE A SALA', quickMatch: 'PARTIDA RÁPIDA', privateRoom: 'SALA PRIVADA',
};

export function t(key, fallback, lang) {
  if (lang === 'es' && ES[key]) return ES[key];
  return fallback ?? key;
}

// How-to-play content. Each item is [en, es].
export const MOVES = [
  ['Jab · Low Punch · Heavy Punch · High Punch — PUNCH. Hold forward for Heavy, back for High, down for low pokes (hold forward + down for the launching Uppercut).',
   'Jab · Puño bajo · Puño fuerte · Puño alto — PUÑO. Mantén adelante para Fuerte, atrás para Alto y abajo para golpes bajos (adelante + abajo para el Uppercut que lanza).'],
  ['Front Kick · High Kick · Roundhouse — KICK. Hold forward for High Kick, back for Roundhouse, down for Low Kick, forward + down for the knockdown Sweep.',
   'Patada frontal · Patada alta · Roundhouse — PATADA. Adelante para Patada alta, atrás para Roundhouse, abajo para Patada baja, adelante + abajo para el Barrido que derriba.'],
  ['Jump attacks — PUNCH or KICK while airborne (one attack per jump). High attacks whiff against crouching opponents.',
   'Ataques aéreos — PUÑO o PATADA en el aire (un ataque por salto). Los ataques altos fallan contra rivales agachados.'],
  ['Throw — press PUNCH + KICK at the same time while grounded and close. Unblockable, beats standing and crouching guard.',
   'Lanzamiento — pulsa PUÑO + PATADA a la vez en el suelo y cerca. Imbloqueable, vence la guardia de pie y agachado.'],
  ['Block / Parry — hold BLOCK to guard; add DOWN to crouch-block. Tap BLOCK just before a strike lands for a parry.',
   'Bloquear / Parar — mantén BLOQUEAR para cubrirte; añade ABAJO para bloquear agachado. Pulsa BLOQUEAR justo antes del golpe para una parada.'],
  ['Special — press SPECIAL with 50% or more meter. Every fighter has a unique signature move (some launch projectiles).',
   'Especial — pulsa ESPECIAL con 50% o más de barra. Cada luchador tiene un movimiento único (algunos lanzan proyectiles).'],
  ['Run — double-tap toward your opponent to sprint.', 'Correr — pulsa dos veces hacia tu rival para esprintar.'],
];

export const MECHANICS = [
  ['Health & rounds: empty your rival\'s health bar to take a round. Best of 3 rounds wins the fight (first to 2).',
   'Salud y asaltos: vacía la barra de tu rival para ganar un asalto. Al mejor de 3 (el primero en ganar 2).'],
  ['Meter: land hits, block or parry to charge the SPECIAL bar. At 50% or more your SPECIAL button unleashes your signature move.',
   'Barra: conecta golpes, bloquea o para para cargar la barra ESPECIAL. Con 50% o más, tu botón ESPECIAL desata tu movimiento único.'],
  ['Guard rules: standing block stops highs and mids; crouch block stops lows and mids. High attacks miss crouchers, lows break standing guard.',
   'Reglas de guardia: bloquear de pie detiene altos y medios; agachado detiene bajos y medios. Los altos fallan contra agachados, los bajos rompen la guardia de pie.'],
  ['Parry: tapping BLOCK in an 8-frame window before impact negates damage, stuns the attacker and arms a COUNTER HIT.',
   'Parada: pulsar BLOQUEAR en una ventana de 8 fotogramas antes del impacto anula el daño, aturde al atacante y prepara un GOLPE DE CONTRA.'],
  ['Counter hit: hitting an opponent during their attack startup, recovery or after a parry deals +20% damage and extra stun.',
   'Golpe de contra: golpear al rival durante el inicio o recuperación de su ataque o tras una parada inflige +20% de daño y más aturdimiento.'],
  ['Combos & cancels: chain light normals into heavier attacks or specials on hit. Damage scales down as the combo count rises.',
   'Combos y cancelaciones: encadena normales ligeros en ataques más fuertes o especiales al conectar. El daño baja según sube el combo.'],
  ['Juggles & wall splat: relaunch airborne fighters with Uppercut or Specials. Slamming a knocked-back foe into the arena edge splats them for bonus damage.',
   'Malabares y golpe contra pared: relanza por los aires con Uppercut o Especiales. Estrellar al rival contra el borde de la arena añade daño extra.'],
  ['Knockdowns: floored fighters wake up with brief invulnerability. Throws and sweeps knock down; jumping cannot be blocked in the air.',
   'Derribos: los derribados se levantan con invulnerabilidad breve. Lanzamientos y barridos derriban; en el aire no se puede bloquear.'],
];

export const MODES_HELP = [
  ['Arcade — 6 fights on a rising ladder with the Final Boss KUROGANE waiting at The Pit. Beat him to clear Arcade and unlock him forever.',
   'Arcade — 6 combates en una escalera ascendente con el Jefe Final KUROGANE esperando en El Foso. Véncelo para completar Arcade y desbloquearlo para siempre.'],
  ['Versus — local 2-player duel, first to 2 rounds. On touch screens two compact pads appear (P1 left, P2 right).',
   'Versus — duelo local para 2 jugadores, primero en ganar 2 asaltos. En pantallas táctiles aparecen dos mandos compactos (P1 izquierda, P2 derecha).'],
  ['Practice — endless round with full health and no timer. Cycle the dummy between STAND, BLOCK, CROUCH, JUMP and AI. Press R to reset.',
   'Práctica — asalto infinito con salud completa y sin reloj. Cambia el muñeco entre DE PIE, BLOQUEO, AGACHADO, SALTO y IA. Pulsa R para reiniciar.'],
  ['Survival — one round per opponent; health carries over with a small heal after every win. Opponents get tougher each fight — beat your best streak.',
   'Supervivencia — un asalto por rival; la salud se conserva con una pequeña curación tras cada victoria. Los rivales se vuelven más duros: supera tu mejor racha.'],
];

export const DIFFICULTY_NOTES = {
  arcade: {
    en: '<b>ARCADE</b> — Defeat 6 opponents, one after another. Every fight is best of 3 rounds. The sixth opponent is the Final Boss, KUROGANE. Defeating him unlocks him as a playable fighter.',
    es: '<b>ARCADE</b> — Derrota a 6 rivales, uno tras otro. Cada combate es al mejor de 3 asaltos. El sexto rival es el Jefe Final, KUROGANE. Véncelo para desbloquearlo como luchador jugable.',
  },
  versus: {
    en: '<b>VERSUS</b> — Local 2-player battle. Player 1 picks first, then Player 2. First to win 2 rounds takes the match. Keyboard: P1 uses WASD + J K L I, P2 uses Arrows + Numpad 1 2 3 5.',
    es: '<b>VERSUS</b> — Batalla local para 2 jugadores. El Jugador 1 elige primero y luego el Jugador 2. El primero en ganar 2 asaltos gana. Teclado: P1 usa WASD + J K L I, P2 usa flechas + Numpad 1 2 3 5.',
  },
  practice: {
    en: '<b>PRACTICE</b> — Infinite health and no round timer. Learn move ranges, test combos and practice parries. Use the on-screen panel or R to reset, and cycle the dummy\'s behaviour.',
    es: '<b>PRÁCTICA</b> — Salud infinita y sin reloj. Aprende rangos, prueba combos y practica paradas. Usa el panel en pantalla o R para reiniciar y cambia el comportamiento del muñeco.',
  },
  survival: {
    en: '<b>SURVIVAL</b> — One round per challenger. Your remaining health carries over and heals slightly between fights. Every few wins the AI gets faster and smarter. How long can you survive?',
    es: '<b>SUPERVIVENCIA</b> — Un asalto por retador. Tu salud restante se conserva y se cura un poco entre combates. Cada pocas victorias la IA es más rápida e inteligente. ¿Cuánto aguantas?',
  },
};
