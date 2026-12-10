/**
 * Versión de la física. Sube cada vez que cambia la huella del motor (HUE-01, tests/unit/huella.test.ts lo exige): así
 * una sesión guardada con la física anterior se reproduce con aviso y no en silencio con otra física (U-46).
 */
// 0.9.2: sin cambio de física. La huella HUE-01 cuenta un escenario nuevo como un cambio (SC-26 y SC-27, E-137) y
// exige subir la versión; los 30 escenarios que ya existían conservan su huella exacta.
// 0.9.3: el caso CC-09 (obesidad mórbida y presión transpulmonar, E-138), y la Pes de reposo como parámetro del paciente
// (`pesOffsetCmH2O`, por omisión el −3 de antes). Sólo la usa el canal esofágico derivado, que no realimenta la mecánica:
// los 32 escenarios anteriores conservan su huella exacta.
// 0.9.4: reclutamiento con umbrales dispersos (`recruit.dist`: n clases con pOpen/pClose en cuantiles de dos normales,
// E-139) y el caso CC-10, que lo usa. Sin `dist` el modelo es el de antes, aritmética incluida: los 33 escenarios
// anteriores conservan su huella exacta.
export const ENGINE_VERSION = '0.9.4';
/**
 * Versiones cuyas sesiones se aceptan con aviso: se reproducen con la física de hoy, que puede diferir de la que las
 * grabó; los ajustes que faltan toman el valor por omisión.
 */
export const ACCEPTED_ENGINE_VERSIONS = ['0.2.0', '0.3.0', '0.4.0', '0.7.0', '0.8.0', '0.9.0', '0.9.1', '0.9.2', '0.9.3', '0.9.4'];
export const SESSION_SCHEMA_VERSION = '1.0.0';
