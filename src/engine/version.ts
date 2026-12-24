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
// 0.9.5: impulso químico opcional (`effort.chemo`, E-140): la amplitud de cada esfuerzo sigue a la PaCO₂ con un umbral
// apneico, retardo circulatorio y constante del quimiorreceptor. Apagado por omisión, y sin `chemo` el esfuerzo es el
// de antes, aritmética incluida: los 34 escenarios anteriores conservan su huella exacta. Lo usa el caso CC-11.
// 0.9.6: respuesta del disparo de 65 ms (antes 40; E-146), calibrada con los tres bancos publicados. Cambia toda
// respiración disparada por el paciente; las mandatorias por tiempo son las de antes.
// 0.9.7: la válvula espiratoria abre como un orificio cuya área crece (E-147), no como una resistencia que decae desde
// 200. Cambia los primeros 110 ms de toda espiración, y con ellos todas las huellas.
// 0.9.8: el músculo inspiratorio pierde fuerza al acortarse (E-148): la Pmus depende del flujo y del volumen, y la amplitud
// del esfuerzo pasa a ser la de la vía ocluida. Cambia toda respiración con esfuerzo; las pasivas son las de antes.
// 0.9.9: la EPOC de CC-02 y CC-08 toma la mecánica que se midió en EPOC ventilados (E-149): tejido viscoelástico, compliance,
// resistencia y presión crítica. El motor no cambia; cambian sus pacientes, y con ellos lo que reproduce una sesión suya.
// 0.9.10: piso de vigilia opcional del impulso químico (`chemo.minFactor`, por omisión 0: como antes), y la EPOC de CC-08 hace
// más fuerza cuando su PaCO₂ pasa de la habitual (E-150). Todos los escenarios conservan su huella exacta: con el soporte de
// partida CC-08 está por debajo de la habitual.
// 0.9.11: datos de los pacientes, sin cambio de ecuaciones (E-154). La neumonía de CC-01, la EPOC, el SDRA de SC-24 y SC-25 y
// la obesidad de CC-09 oxigenan como su diagnóstico y ninguna lección parte con un pH fuera de 7,30–7,50. SC-15 a VT 400, SC-16
// con el tramo que colapsa más resistente y el aire ya atrapado. El latido de CC-01, 02, 03, 05 y 09 pasa a 75/min (E-155). El
// perfil «Obstructivo» ya no colapsa.
export const ENGINE_VERSION = '0.9.11';
/**
 * Versiones cuyas sesiones se aceptan con aviso: se reproducen con la física de hoy, que puede diferir de la que las
 * grabó; los ajustes que faltan toman el valor por omisión.
 */
export const ACCEPTED_ENGINE_VERSIONS = [
  '0.2.0',
  '0.3.0',
  '0.4.0',
  '0.7.0',
  '0.8.0',
  '0.9.0',
  '0.9.1',
  '0.9.2',
  '0.9.3',
  '0.9.4',
  '0.9.5',
  '0.9.6',
  '0.9.7',
  '0.9.8',
  '0.9.9',
  '0.9.10',
  '0.9.11',
];
export const SESSION_SCHEMA_VERSION = '1.0.0';
