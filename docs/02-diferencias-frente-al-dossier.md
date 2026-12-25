# Diferencias frente al dossier y decisiones tomadas en esta etapa

> **Cómo leer los encabezados.** Los `v0.x.y` de este documento numeran **rondas de trabajo**, no publicaciones: sirven para ordenar qué se decidió cuándo y tras qué revisión. La versión del paquete y la del motor son otra cosa y salen del código (`package.json`, `src/engine/version.ts`); el README las publica. La versión del motor sigue a la física desde el 14-10-2026: sube con cada cambio de la huella del motor (U-46, cerrada; ver «La versión del motor sigue a la física» al final).

Referencia: dossier v1.0 (06-09-2026). Se listan sólo desviaciones o precisiones; lo que coincide no se repite.

## Investigación propia añadida

| Fuente nueva o reverificada | Qué aporta | Consecuencia |
| --- | --- | --- |
| Guía rápida JB77395XX (2020, 16 pp) leída íntegra | Confirma seleccionar→girar→pulsar (p.8), banda gris con alarma previa (p.8), colores y tonos (p.9), tecla de pausa de audio 2 min (p.4), ↑O2 2 min +100 % adulto (p.12), Standby→Pause Ventilation/Cancel (p.14), cinco vistas del presente (p.13), plazo de cancelación no cuantificado (p.9) | Marcas D directas en `evidence.json` (E-001…E-009) |
| Ficha JB23840CO (2014, 8 pp) leída íntegra | Rangos y escalones, bloqueos 2–40 s / 2–60 s, familias de temporización, precisión de monitorización, tendencias, capturas | Reglas de ajuste con evidencia por tramo; familia 2 elegida por O |
| Guía de resolución de problemas JB79437XX (2020) leída íntegra | Plimit impide entregar todo el VT en VC; Pmax limita en adaptativos; alarma de Ppico evaluada antes de refrescar pantalla; auto-disparo por fuga | Evaluación de Pmáx sobre valor bruto por sub-paso (ALM-05) |
| Curso «Modos de ventilación invasiva» JB72469XX (ES, 2020, 49 diapositivas) — no citado en el dossier | En VC, al alcanzar el límite el flujo baja para sostener la presión; el ventilador ajusta el flujo en las respiraciones siguientes; cotas de PRVC (PEEP+Pmin…Pmax−2; ±3/resp; −0,5 tras alarma); compensación de tubo limitada a Pmax−5 | Nueva brecha U-19 (adaptación de flujo no implementada); cotas guardadas para la etapa de adaptativos |
| Guía SW10 (ManualMachine) | HTTP 403 | Sus citas quedan «D-secundario» (fin de inspiración por Pmáx) |
| URM Rev F (GE/ASPR) | HTTP 502 el 06-09-2026; leído el 13-10-2026 desde la captura oficial archivada en el Internet Archive (2024-08-08; 510 pp; sha256 en `evidence.json`, R21) | Prioridades, retardos y filtros de alarma (8-8 a 8-27), curvas como datos medidos (9-8), System Check y compliance del sistema respiratorio adulto 1,977–2,411 mL/cmH₂O (6-5, 13-21): E-105 a E-107 |

## Desviaciones respecto a propuestas del dossier

1. **Vista básica sin curvas, dividida y tabulada**: el dossier las mapea; aquí se desactivan con motivo (composición no observada, U-04) en lugar de construirlas como decoración.
2. **Pplat de panel**: el dossier deja abierto (U-13) cómo lo obtiene el equipo. Decisión: sólo con pausa ≥ 0,1 s y meseta estable; sin pausa el panel muestra `---`. La fixture P1 (35 sin pausa aparente) se conserva como transcripción, no como comportamiento del motor.
3. **BM-03** *(superado en v0.3: A/C PC está habilitado)*: el dossier lo formula como «PC ideal». Cuando se escribió esto el modo no existía y BM-03 se ejecutaba sobre el integrador de fuente de presión del modelo, declarada como prueba de modelo y no de modo (mismas cifras analíticas: 0,432332 L, 1 y 0,135335 L/s). Hoy `enabledModes` incluye `AC_PC` y el banco de presión control corre contra el modo real (`tests/bench/pc.test.ts`).
4. **BM-06**: mis primeras cifras analíticas sumaban PEEP dos veces (error que la regla 3 prohíbe); el motor tenía razón. Cifras correctas registradas en el test: Plimit 25 se alcanza a 0,6 s (VT 0,38647 L); Pmáx 30 a 0,8 s (VT 0,4 L).
5. **Estabilidad del bloqueo**: la primera versión evaluaba sólo el último 30 % de la ventana y dejaba pasar un esfuerzo a mitad del bloqueo (PRC-02 lo detectó). Ahora se evalúa toda la ventana tras un arranque de min(0,5 s, 30 %).
6. **Hora del resultado**: se toma del instante exacto del fin de la maniobra en tiempo simulado, no del paso del reloj (desfase de 4 ms detectado por PRC-01).
7. **Presión en el cruce de Pmáx/Plimit**: se fija exactamente al umbral en el instante del cruce; antes se registraba la presión hipotética del flujo completo (Ppico 205 en SC-09).
8. **Pestaña oculta** *(superado en v0.2: la reanudación es manual)*: política P = pausa explícita al ocultar y reanudación automática al volver sin recuperar el tiempo perdido; la discontinuidad queda en el registro y en la barra de navegación. El dossier admite cualquiera de las dos políticas si es explícita.
9. **FR y VMesp** *(sustituido el 13-10-2026 por la ventana del equipo: el último minuto más una respiración, URM SW10 13-23, E-109)*: ventana de 8 respiraciones (Σ VTesp / Σ periodo × 60) en vez de ventana temporal de 60 s, para evitar cuantización en los primeros segundos. Documentado en cada muestra (`windowMs`).
10. **Escalas de curvas**: automáticas y estables: crecen en el acto —nunca recortan la señal— y encogen sólo tras una ventana entera cabiendo en menos, al volver el barrido al origen (E-081). Sin escala manual por canal: fijarla recortaría la señal contra el techo (P). Las curvas dibujan cada muestra del motor (E-080) y, congeladas, conservan el trazado elegido; al recorrer la historia pasan a continuo (E-082).
11. **Audio**: patrones D; timbre, frecuencias y cadencia P; sin certificación normativa.
12. **Bias flow** *(superado en v0.3: modelado y editable)*: figuraba como control D del modo sin efecto en el modelo mínimo. Hoy actúa como tope del flujo espiratorio (`controller.ts`), condiciona el disparo por flujo, se edita en el menú de sincronización como «Flujo de base» (2–10 L/min) y su efecto está medido en `tests/unit/review3.test.ts`.
13. **Tipografía e iconos**: sustitutos del sistema y glifos Unicode (U-02/U-03); no se afirma resolución nativa.

## Lo que no se afirma

- Ningún porcentaje de fidelidad frente al equipo (U-18).
- Ninguna equivalencia de versión de firmware (U-01).
- Ninguna validación clínica ni conformidad normativa de alarmas.

## Revisión adversarial de contexto limpio (06-09-2026)

Un agente revisor independiente leyó el motor contra las 12 reglas críticas y reprodujo empíricamente los hallazgos. Resultado: 13 hallazgos (1 alto, 5 medios, 7 bajos). Todos los altos y medios y la mayoría de los bajos quedaron corregidos con prueba de regresión (`tests/unit/review.test.ts`):

| # | Hallazgo | Arreglo |
| --- | --- | --- |
| 1 (alto) | Al terminar ↑O2 por temporizador o por espera se restauraba el ajuste de FiO2 pero no el mezclador: pantalla 21 %, sensor 100 % | El evento `settingsApplied` es la única fuente del objetivo del mezclador |
| 2 | Orden manual y disparo en el mismo sub-paso apilaban una respiración con espiración de 4 ms | La orden manual tiene precedencia y nunca queda pendiente |
| 3 | Espera durante un bloqueo espiratorio en curso creaba una respiración fantasma y activaba alarmas en espera | El controlador cierra el bloqueo sin reanudar; los eventos se drenan antes de apagar la monitorización |
| 4 | Poner un límite en Off dejaba la alarma activa para siempre | Off resuelve y reconoce (U-27) |
| 5 | Una inspiración acortada por Pmáx acortaba el periodo: FR medida 15,8 con FR 15 | El temporizador de FR gobierna la obligatoria (U-26) |
| 6 | Inicialización, comandos e importación sin validar podían congelar el motor o producir NaN | Validación de dominios y de paciente en constructor, comandos e importación; tope de sub-pasos; evento de discontinuidad si se agota la guarda |
| 7 | Importar una sesión heredaba perturbaciones del escenario anterior | Se limpian al importar |
| 8 | Pplat de ciclo podía publicarse válida en una respiración terminada por Pmáx | Siempre null con motivo |
| 9 | La curva de volumen tidal tomaba su base al final del paso, no al inicio real de la respiración | El evento de inicio lleva el volumen exacto |
| 10 | La vista previa de la UI validaba sin los ajustes pendientes | Se valida contra activos + pendientes, como el motor |
| 11 | Reseleccionar la misma tecla descartaba el borrador | Conserva el borrador |
| 12 | Literales de unidades en vez de `units.ts` | Sustituidos |
| 13 | Varios: pausa pre-empted por Plimit mal etiquetada; flujo inverso dentro de un sub-paso limitado; bloqueo espiratorio nunca ejecutado con paciente que dispara; pausa de audio no reproducible en replay | Corregidos (válvula unidireccional en la integración; U-28; la pausa de audio es estado del motor) |

También señaló dos pruebas vacías: BM-08 usaba una referencia numérica del mismo orden de error que el paso fino (ahora usa la solución analítica) y PHY-10 pasaba con inspiraciones de duración cero (ahora exige volumen y tiempo positivos y trata la oclusión total como caso aparte).

## v0.2 · adopción del sistema visual y de interacción de «R860 Lab» (06-09-2026)

A petición del usuario se conservó el motor, el protocolo y las pruebas de este proyecto y se sustituyó la capa de interfaz por el diseño de R860 Lab v1.1 (código MIT; nota de licencia en `LICENSES/R860-LAB-MIT.txt`): `assets/styles.css`, los símbolos SVG de `index.html`, la estructura de interacción de `src/app.js`, el estilo de dibujo de `src/plots.js` y los textos de ayuda de `src/help.js`, portados a TypeScript sobre los cuadros del motor propio.

Desviaciones respecto al dossier que esto implica:

- **Marca de simulación**: el mandato pedía «SIMULACIÓN EDUCATIVA · NO USO CLÍNICO» siempre visible en el marco. El usuario pidió eliminar las franjas llamativas. Se conserva de forma discreta: franja inferior de la página, firma del bisel, encabezado de cada diálogo, marca de agua de las capturas PNG y aviso en la superposición de espera. Registrado como U-29.
- **Cromado exterior, iconos y otras vistas** (bucles, tabla, tendencias, registro): reinterpretación de R860 Lab, no observación de las fotografías. Las vistas ya no están desactivadas: se alimentan de los mismos cuadros del motor (bucles y tendencias por ciclo, tabla con calidad y origen, registro de eventos).
- **Pestaña oculta**: la reanudación pasa a ser manual (aviso + botón Reanudar), como en R860 Lab. La banda dice «En pausa · pestaña oculta».
- **Etiquetas**: se conservan las observadas (Ppico, PEEPe, Pplat, Pmedia, VMesp, FR, VTesp, FiO₂, Bloqueo insp/esp, EN ESPERA, punto decimal); se añaden ΔP estática y Cstat de bloqueo con antigüedad («Med. mm:ss»).
- **Códigos D/P/U fuera de la interfaz del alumno**: la procedencia vive en evidence.json, gaps.json y en la guía; los diálogos hablan en lenguaje clínico.

Defectos de R860 Lab documentados en su memoria técnica (H1 balance de fuga en PC, H2 restauración JSON laxa, H3 cronómetro SBT, H4 FR/VM antiguas, H5 panel de maniobra tapando controles) no se heredan: PC/SBT/fuga no existen aquí; la importación se valida (SEC-03, H6); FR/VM llevan calidad «antiguo» y ventana publicada; el panel de maniobra se cierra al cambiar de vista con una acción explícita.

## v0.3 · presión control, ajuste libre y bloqueos honestos (06-09-2026)

- **A/C PC habilitado** (E-029, E-030): fase `inspPressure` con objetivo PEEP + Pinsp, rampa de primer orden (≈95 % en `riseMs`) (U-30) y tope de flujo del actuador de 160 L/min (U-31). Pplat de ciclo queda nula con motivo «sin oclusión» porque en PC no hay pausa de flujo cero garantizada; la Pplat válida sigue siendo la del bloqueo inspiratorio. Banco: BM-03 resuelto en el motor (VT 432 mL, flujo pico 60 L/min, flujo final 8,1 L/min) y pruebas por propiedades PHY-02 (R × 2 halva el flujo pico; C / 2 halva el VT; Ti > 4 τ no añade volumen; PEEP desplaza la curva sin cambiar el VT). La fisiología y las citas están en `docs/03-fisiologia-curvas.md`.
- **Ajuste con el ratón** (E-031, U-32): el deslizador del editor rápido recorre por índice la rejilla de valores admitidos (tramos de paso distinto, Off como primer paso si la regla lo permite). Así el arrastre nunca produce un valor fuera de rejilla ni fuera de dominio, y ± / deslizador / rueda de la perilla producen exactamente el mismo escalón. La escritura libre sigue permitida; fuera de rejilla se rechaza indicando el valor admitido más cercano (no se aproxima en silencio).
- **Bloqueos** (E-032): el fallo observado («no siempre gatilla la pausa») tenía dos causas. (1) Cuando Pmáx termina la inspiración, el controlador rechazaba el bloqueo inspiratorio sin dejar rastro: ahora queda como resultado no válido con motivo legible y hora, y se avisa. (2) Pulsar ▶ con una solicitud en cola la cancelaba sin decirlo: el botón pasa a «Cancelar solicitud» y la cancelación se anuncia. En móvil la ventana de bloqueo sale del monitor escalado, como el editor.
- **Lenguaje**: calidad de dato, canal, prioridad y registro de eventos en frases (sin `pmaxEndedInspiration`, `(P)` ni `SC-01` en la pantalla del alumno); el reloj del monitor muestra la hora del día (la hora de sesión sigue en la barra de señal), como en las fotos.
- **Vista básica** como en P3: tres curvas estrechas a la izquierda y seis valores grandes con unidad y límites de alarma en cian.
- **Herramientas**: oxlint (typescript-eslint no admite el paquete `typescript` 7 nativo), Prettier, cobertura v8 (82 % de líneas) y CI en GitHub Actions. `app.ts` se reformateó; la separación en módulos (`humanize.ts`) es parcial y sigue pendiente extraer lección y exportaciones.

## v0.3.1 · correcciones tras la tercera revisión adversarial (06-09-2026)

Una tercera lectura adversarial de contexto limpio revisó el motor de PC, los bloqueos, la importación y la capa de interfaz. Lo que cambió, con su marca:

- **Flujo de base espiratorio** (E-033, U-33; **P**): la válvula espiratoria de v0.3 era una fuente de presión ideal (Pva = PEEP siempre), de modo que un esfuerzo del paciente nunca deflectaba la presión y el disparo por flujo era la única señal visible. Ahora la válvula sostiene la PEEP sólo hasta un flujo de base de 10 L/min hacia el paciente; por encima, la Pva cae por debajo de PEEP (deflexión de disparo). El valor del equipo no está en las fuentes leídas y el disparo por presión no existe (U-33). La cota del flujo espiratorio pico sigue sin modelarse (U-35; resistencia de válvula no documentada).
- **Tope de flujo en PC dentro del integrador** (E-034; **P**): el tope de 160 L/min se aplicaba fuera del RK2 y producía un sobreimpulso de presión que dependía de dt; ahora se integra dentro del mismo RK2 con sub-pasos (`tests/bench/pc.test.ts`).
- **Cstat del bloqueo con PEEPtot** (E-035; **P**): si existe un bloqueo espiratorio válido reciente con la misma PEEP programada, el denominador de Cstat es Pplat − PEEPtot; si no, Pplat − PEEPe y el motivo lo dice. Antes, con auto-PEEP, la carga elástica se sobreestimaba (Natalini 2016, docs/03 §5).
- **Aviso «Presión limitada por Plimit»** (E-036; **P**, comportamiento del R860 **no verificado**): alarma de prioridad media cuando la inspiración termina limitada por Plimit, para que el alumno vea por qué el VT queda corto. R07 describe el evento, no la alarma.
- **Plimit > Pmáx** (U-34; **P**): se permite con una advertencia no bloqueante; SC-09 depende de ello. Si el equipo lo prohíbe, no está documentado en lo leído.
- **Duraciones de bloqueo por tipo** (E-018; **D** rangos, **P** aplicación): el motor exigía 1–60 s para ambos bloqueos; ahora exige 2–40 s (inspiratorio) y 2–60 s (espiratorio) según `INSP_HOLD_RULE`/`EXP_HOLD_RULE`, igual que el deslizador de la interfaz.
- **Importación** (E-037; **P**): se validan esfuerzo, sensores, modo y claves desconocidas; se aceptan sesiones de motor 0.2.0 y 0.3.0 con aviso de reproducción no idéntica (`tests/unit/session.test.ts`, `tests/unit/boundaries.test.ts`).
- **Citas de evidencia**: E-014 citaba una prueba «ALM-01» inexistente; ahora cita las pruebas reales de fin de inspiración por Pmáx (ALM-05/06, FR bajo Pmáx, dominio de fallo, VIS-04). `PROFILE.enabledModes` declara `['AC_VC', 'AC_PC']` y la interfaz lo lee.
- **Interfaz** (**P**, reinterpretación de R860 Lab): el editor emergente ya no tapa las teclas de vista; el botón ▶ del bloqueo es idempotente (repetirlo no cancela) y la cancelación tiene su propio botón «Cancelar»; la banda de alarmas es región `aria-live` y muestra el estado «reconocida»; objetivos táctiles ≥ 44 px en móvil; tema claro para el cromado exterior (el monitor conserva su paleta); cuenta atrás visible del plazo de edición (U-07) y, si vence sin confirmar, un aviso dice que el valor no se aplicó; si el motor degrada (Worker caído o guarda de sub-pasos agotada) aparece un aviso permanente en lugar de curvas congeladas en silencio.
- **Estructura**: `src/ui/app.ts` se dividió en `exports.ts` (JSON/CSV/PNG), `lesson.ts` (panel docente), `metricsTable.ts` (tabla de mediciones), `patientControls.ts`, `dom.ts` y `format.ts`; `app.ts` conserva la composición y los diálogos.
- **Cobertura honesta**: `vitest.config.ts` fija umbrales medidos (líneas 36 · ramas 31 · funciones 30 · sentencias 35; valor medido menos dos, redondeado hacia abajo). La cifra sobre todo `src/` (38,7 % de líneas) es baja porque la capa de interfaz sólo la ejercita Playwright y figura con 0 %; excluyendo `src/ui/**`, `src/render/**` y `main.ts` la cobertura medida es 87,8 % de líneas. La cifra «82 % de líneas» de la nota v0.3 no era comparable (se calculó sobre los archivos que Vitest importaba, no sobre todo `src/`). CI publica `coverage/coverage-summary.json` y falla si falta.

## v0.3.2 · cierre de las brechas U-33, U-34 y U-35 (06-09-2026)

- **Flujo de base** (E-038, D ficha JB23840CO p.2): ajuste `Flujo de base` 2–10 L/min en pasos de 0,5, en el menú de sincronización de ambos modos. Sustituye la constante de 10 L/min. Regla P derivada de la física del disparo: el umbral de disparo por flujo no puede superar el flujo de base (mensaje legible). Valor inicial 2 L/min (P).
- **Disparo por presión** (E-039, D ficha p.2): casilla «Disparo por presión» y umbral −10 a −0,25 cmH₂O con los dos tramos de paso de la ficha; dispara cuando la Pva cae bajo PEEP + umbral. Con el flujo de base ya modelado, la deflexión de presión existe y el disparo por presión es funcional.
- **Plimit frente a Pmáx** (E-040): revisadas la ficha 2014, el curso JB72469XX y la guía rápida: ninguna impone Plimit ≤ Pmáx; el curso sólo documenta Pmáx − 2 cmH₂O en PRVC y Pmáx − 5 con compensación de tubo. Se conserva el aviso no bloqueante. La brecha queda cerrada en lo público; sólo el manual de usuario completo (inaccesible: 403/502) podría añadir una regla.
- **Resistencia de la rama espiratoria** (E-041): nuevo parámetro `rExpValve` 0–6 cmH₂O·s/L (techo normativo ≤ 6 cmH₂O citado por el manual) en serie con Rexp, deslizador en «más parámetros» del panel docente, 0 por omisión para no alterar el banco. Acota el flujo espiratorio pico y eleva la Pva sobre PEEP durante la espiración (SYN-03).
- Pruebas: `tests/unit/sync.test.ts` (SYN-01…03) y e2e del diálogo de modo; 105 pruebas unitarias.

## v0.3.3 · tema negro y ajuste a pantallas bajas (06-09-2026)

- **Tema de página negro fijo** por decisión del usuario: el cromo (cabecera, panel docente, diálogos, avisos) pasa a negro puro; el monitor del equipo conserva su azul de referencia. El tema claro introducido en v0.3.1 se retiró.
- **El equipo se encoge para caber en pantallas bajas** (MacBook Air 13″): la anchura de la carcasa se limita a `(alto de ventana − 290 px) × 1120/735`, de modo que el monitor completo, con teclas y perilla, queda visible sin desplazamiento vertical (verificado a 1440×820 y 1280×740). El panel docente sigue debajo cuando no cabe al lado.

## v0.3.4 · recorrido de escenarios y poda de la interfaz (06-09-2026)

- **Escenarios verificados uno a uno** por URL y por diálogo (script reproducible en `scripts/dev/`, fuera del repositorio): SC-01 Ppico 20 / VT 500; SC-02 Plimit 35 recorta cuando C baja a 20 (Pplat 30); SC-03 PEEPi 8,15 con flujo espiratorio que no vuelve a cero; SC-04 Plimit 30 con VT 471; SC-05 esfuerzos que no disparan; SC-09 Pmáx termina la inspiración con VT 0; SC-10 VTe > VTi por el flujo de base con asistencia apagada; SC-12 FiO₂ medida 97,3 con entrega 100; SC-13 VT 306 mL tras doblar Rinsp en PC; SC-P Ppico 34 con PEEP 16.
- **Dos defectos corregidos**: SC-05 no arrancaba (disparo 3 L/min > flujo de base 2 L/min); un escenario en VC cargado tras uno en PC heredaba el modo PC (los ajustes parten ahora de los valores del perfil). SC-05 baja el esfuerzo a 0,4 cmH₂O para que realmente no dispare con 3 L/min.
- **Poda por decisión del usuario**: sin leyendas «Simulación de ventilación / Inspirado en», «REFERENCIA VISUAL», «FUERA DEL EQUIPO», pie de instrucciones, pie del panel docente ni franja «NO USO CLÍNICO» (queda la firma pequeña del bisel y «Acerca del simulador» en el pie); sin avisos rutinarios al cargar escenario, confirmar ajustes, reconocer alarmas, guardar captura o cambiar audio; tarjetas de escenario sin párrafo (descripción como tooltip); diálogos compactos (tipografía 11–15 px, rejilla de 4 columnas, lista de modos sin explicaciones).

## v0.3.5 · segunda poda y arranque inmediato (06-09-2026)

- **Calentamiento al cargar** (P, sólo presentación): al iniciar o cambiar de escenario el motor adelanta dos ciclos al instante, así la pantalla muestra curvas y valores desde el primer cuadro en vez de esperar 4–8 s a 1×. El registro de la sesión sigue empezando en t = 0.
- **Límites de alarma conservados al cambiar de escenario** (antes volvían a los valores iniciales y el usuario percibía que «la alarma no se activaba»).
- **Generación del motor** en cada cuadro: la lección se reinicia con el primer cuadro de la sesión nueva, lo que evitaba objetivos «cumplidos» con cuadros del escenario anterior. Sin aviso de «Objetivo realizado»: la lista de objetivos ya lo muestra.
- Poda: firma «SIMULACIÓN EDUCATIVA» del bisel retirada (queda «R860 LAB»); datos del modelo (τ, PEEPi, volumen absoluto, O₂, Pmus) plegados bajo «Datos del modelo»; el botón del panel docente pasa a icono en la cabecera; tarjetas de escenario con categoría a la izquierda y nivel a la derecha.

## v0.3.6 · Plimit como indicador, arranque con ventana llena y pasada de diseño (06-09-2026)

- **Plimit ya no es alarma**: cuando la inspiración termina limitada por Plimit, aparece una etiqueta «Plimit» junto a Ppico (E-036 pasa de alarma P a indicador P). Motivo: el usuario no configuró ninguna alarma y Plimit es un ajuste, no un límite de alarma; la conducta del R860 al respecto sigue sin verificar.
- **Carga de escenario**: medida en 0,2 s entre el toque y el primer cuadro; el motor adelanta tres ciclos (mínimo 12 s) para que la ventana de curvas aparezca llena; las curvas se siembran con el historial de la sesión nueva (antes el historial anterior filtraba las muestras nuevas y la pantalla quedaba vacía); velo con indicador giratorio sobre el monitor hasta el primer cuadro.
- **Diseño**: escala tipográfica 10/11/12/13/15 px y espaciado de 8 px en cabecera, título de escenario, panel docente (etiquetas cortas: «Compliance (C)», «Resistencia insp.», «Esfuerzo (Pmus)»), barra de señal y botones; sin subtítulo «Mecánica del paciente virtual» ni descargo de la lección.
- **Móvil**: la cabecera ya no ensancha el viewport de disposición (hacía inestables las capas fijas); botones del título de la ventana de bloqueo de 44 px y geometría estable.

## v0.3.7 · Pmáx como único techo visible (06-09-2026)

- Por decisión del usuario, **Pmáx es el techo de presión que el alumno ve y ajusta**; Plimit pasa a «Avanzado» en el menú de modo y por omisión queda en su máximo (100 cmH₂O), donde no actúa. Sólo el escenario «Mayor resistencia inspiratoria» lo baja a 30 para enseñar la diferencia entre limitar y terminar la inspiración. El aviso «Plimit por encima de Pmáx» no se muestra cuando Plimit está en su máximo. La tecla rápida de Plimit añadida en el PR #7 se retira.

## v0.3.8 · lectura de volumen con dispersión y manómetro amortiguado (07-09-2026)

- **El volumen mostrado deja de ser el volumen verdadero** (E-042, U-36): el sensor de flujo lee cada respiración con una ganancia 1 ± 2,5 % (uniforme, determinista a partir de la semilla), así que VTesp y VMesp cambian entre ciclos alrededor del VT programado, como en un equipo real. La envolvente está documentada en la ficha 2014 (lecturas de volumen ±10 % o ±10 mL; administración ±10 % del ajuste); la dispersión típica es P. VTi y VTe comparten la ganancia, de modo que la fuga mostrada sigue siendo nula, y las alarmas de volumen comparan el valor medido, como el equipo. El volumen del modelo (`BreathRecord.vtExp`) y las referencias analíticas del banco no cambian: el banco corre con el ruido apagado.
- **La columna de presión desciende amortiguada** (E-043): sube siguiendo la señal y baja con una constante de 0,11 s, para que el final de la inspiración se vea como un movimiento y no como un salto. Es amortiguación de presentación y sólo afecta a la columna: las curvas, las métricas y las alarmas usan la señal instantánea.
- **Ajuste fino visual**: la barra de señal se alinea con el ancho del equipo, el bisel inferior cede 19 px de alto al monitor y los selectores de la barra son más bajos.

## v0.4.0 · mecánica del tejido: relajación de esfuerzo y resistencia de Rohrer (07-09-2026)

Primer bloque de las mejoras de fidelidad acordadas con el usuario el 07-09-2026.

- **Relajación viscoelástica** (E-044): el elástico deja de ser un resorte puro. Un cuerpo de Maxwell opcional (elastancia E2 en serie con un amortiguador de constante τ2) reproduce la relajación de esfuerzo: al ocluir, la presión cae de inmediato lo resistivo (Ppico → P1 = R·Q exacto) y después decae exponencialmente hasta la meseta estática P2 = P0 + V/Cest. Con E2 = 0 el modelo se reduce **exactamente** al compartimento único, así que todas las referencias analíticas del banco siguen valiendo. Validado contra la solución cerrada: V − Vve = Q·τ2·(1 − e^(−t/τ2)) e independencia del paso de integración.
- **Consecuencia emergente**: la relajación produce atrapamiento por sí sola. En SC-14, con espiración de 3 s, aparece una auto-PEEP verdadera de 1,3 cmH₂O sin tocar la resistencia espiratoria, y la Cstat medida sólo recupera la compliance real cuando se usa la PEEP total de un bloqueo espiratorio (E-035).
- **Criterio de meseta replanteado** (E-045, U-38): antes exigía presión plana en toda la ventana, lo que con relajación rechazaba cualquier bloqueo. Ahora separa la **deriva** en el tramo final (¿ya se asentó?) de la **excursión contra la tendencia** en toda la ventana (esfuerzo, fuga u oscilación). Una relajación es monótona y no invalida; un esfuerzo mueve la presión en ambos sentidos y sigue invalidando con motivo propio («meseta perturbada»).
- **Resistencia de Rohrer** (E-046): K2 pasa de existir sin uso a ser un control del panel docente. Con K2 = 5, duplicar el flujo multiplica la caída resistiva por 2,4 en vez de por 2, y la meseta no cambia.
- **Defecto propio corregido** (E-047): la respiración siguiente a un bloqueo espiratorio tomaba como PEEPe la presión de la oclusión, lo que falseaba el ΔP y el motivo declarado de la Cstat. Ahora la PEEPe de referencia viene de la última espiración sin ocluir.
- **Escenario SC-14 «La meseta que sigue bajando»**: con E2 20 y τ2 1,5 s, un bloqueo de 2 s se declara no válido porque la presión aún no se asienta y uno de 5 s sí es válido. Panel docente: nuevos controles de E2, τ2 y K2, y lectura de la presión viscoelástica en «Datos del modelo».

## v0.4.1 · curva presión-volumen sigmoidea (07-09-2026)

Segundo bloque de las mejoras de fidelidad acordadas.

- **Compliance dependiente del volumen** (E-048, U-39): curva sigmoidea de Venegas opcional, V(P) = a + b/(1 + e^(−(P−c)/d)), anclada en V(P0) = 0. La compliance deja de ser un número único: vale b/(4d) en su máximo (P = c) y cae a los dos lados; los codos de máxima curvatura quedan en c ± 1,317·d. Fuera del intervalo útil la presión se prolonga con la tangente del borde, así que el modelo nunca devuelve infinitos aunque el ventilador insista por encima de la capacidad. Sin `sigmoid` el modelo es exactamente el lineal anterior.
- **Escenario SC-15 «Titular la PEEP sobre la curva P-V»**: con b 1,6 L, c 18 y d 5, la Cstat medida con bloqueo inspiratorio dibuja la U invertida esperada. Medido en la interfaz: 39 mL/cmH₂O a PEEP 5, 68 a PEEP 12, 74 a PEEP 18 y 32 a PEEP 24. (Desde 0.9.11 el VT es 400: 43 a PEEP 5, 70 a 12, 75 a 15, 69 a 18 y 57 a 20; con 24 el VT ya no cabe y corta la Pmáx: E-154.)
- **Panel docente**: controles de capacidad, punto de máxima compliance y anchura, más lectura de la compliance local al volumen actual y de la posición de los codos.

## v0.4.2 · espiración obstructiva: limitación al flujo y calibre dependiente del volumen (07-09-2026)

Tercer bloque de fidelidad mecánica. Hasta ahora la espiración era siempre un vaciamiento exponencial hacia la PEEP, por obstructivo que fuera el paciente.

- **Limitación al flujo espiratorio** (E-049, U-40): resistor de Starling. Por debajo de la presión crítica del segmento colapsable, el flujo deja de depender de la presión aguas abajo y queda fijado por el retroceso elástico y la resistencia aguas arriba, Qmax = (Pel − Pcrít)/(f·Rexp). Reproduce las tres consecuencias clásicas: espirar con más fuerza no saca más gas, el pulmón atrapa hasta que su retroceso iguala Pcrít (la PEEP total la fija el colapso, no la PEEP programada), y la limitación desaparece cuando la PEEP externa alcanza ese punto. Validado contra la solución analítica: durante la limitación el volumen decae hacia C·Pcrít con τ = f·Rexp·C.
- **Calibre dependiente del volumen** (E-050): Rexp(V) = Rexp·(1 + ganancia·(1 − V/Vref)). Sin él, el flujo espiratorio es exactamente proporcional al volumen y la rama espiratoria del bucle flujo-volumen es una **recta** (comprobado: desviación de la cuerda < 0,01 L/s). Con él la rama se hunde por debajo de la cuerda: es el bucle excavado del obstructivo.
- **Escenario SC-16 «Espiración estrangulada»**: colapso por debajo de 8 cmH₂O y resistencia que se triplica al vaciarse. Medido en la interfaz: con PEEP 3 la auto-PEEP es 6,0 cmH₂O; al subir la PEEP a 8 el estrangulamiento desaparece y el escalón que el paciente debe vencer para disparar cae a 2,7, mientras la PEEP total sólo pasa de 9,0 a 10,7. (Desde 0.9.11 el tramo que colapsa es más resistente y la PEEP total queda entre 9 y 10 con las dos: E-154.)
- Panel docente: controles de presión crítica de colapso y de estrechamiento al vaciarse.

## v0.4.3 · dos unidades alveolares en paralelo: pendelluft y doble constante de tiempo (07-09-2026)

Cuarto bloque de fidelidad mecánica, y el que más cambia la forma de la espiración.

- **Segunda unidad en paralelo** (E-051, U-41): una unidad alveolar adicional con su propia compliance y resistencias, compartiendo el nodo de la vía aérea con la principal. El nodo se resuelve por bisección, así que las ramas pueden ser no lineales (Rohrer y limitación al flujo siguen actuando sobre la unidad principal) sin perder robustez. Los integradores avanzan ahora el par de volúmenes.
- **Consecuencias comprobadas contra su solución analítica**: con el circuito ocluido el gas pasa de una unidad a otra y la diferencia de presiones decae con τ = (R1+R2)·C1·C2/(C1+C2) hacia la presión común (V1+V2)/(C1+C2), sin que entre ni salga gas del pulmón. La presión del nodo con flujo nulo es la media ponderada por las conductancias.
- **En las curvas**: el vaciamiento deja de ser una sola exponencial y la constante aparente al final del flujo espiratorio es más del 50 % mayor que al principio; la meseta de una oclusión depende de su duración (en SC-17, 13,8 cmH₂O con 2 s frente a 13,5 con 10 s), mientras que con una sola unidad no cambia (< 0,05 cmH₂O). La auto-PEEP verdadera pasa a calcularse como la presión de equilibrio de todas las unidades.
- **Escenario SC-17 «Dos pulmones en uno»** y controles del panel docente para la compliance y la resistencia de la segunda unidad.

## v0.4.4 · revisión crítica: apertura de la válvula, coherencia interna y rendimiento (07-09-2026)

Ronda de corrección, no de adición. Tras cuatro bloques de física nueva, revisé lo construido y arreglé lo que no se sostenía.

- **Apertura de la válvula espiratoria** (E-052, U-42): salda la deuda que dejé anotada en v0.3.6. La válvula ya no pasa de cerrada a abierta de golpe; su resistencia decae en 40 ms, así que la Pva parte de la presión alveolar y desciende hasta la PEEP, y el flujo espiratorio alcanza su pico tras la apertura. El banco analítico usa válvula ideal (0 ms), de modo que las referencias siguen exactas. La amortiguación de presentación del manómetro se reduce de 0,11 a 0,07 s: ahora acompaña a una transición física real en lugar de sustituirla.
- **El esfuerzo entra en el reparto entre unidades** (corrección): con dos compartimentos, el esfuerzo es común y no altera el reparto entre ramas, pero sí la Pva, y la limitación al flujo se conmuta comparando la Pva con la presión crítica. Antes se resolvía el nodo con esfuerzo nulo, lo que podía conmutar la limitación en el punto equivocado.
- **Compliance mostrada frente a compliance de integración** (E-053): la del panel es ahora la del sistema completo (suma de unidades); el sub-paso de los integradores usa la constante de tiempo más corta de las ramas. Antes se usaba la misma cantidad para las dos cosas.
- **Duplicación eliminada**: `flowForPaw` reimplementaba la resolución de la rama principal; ahora la reutiliza, de modo que no pueden divergir.
- **Rendimiento medido, no supuesto**: el paso del motor cuesta 0,5 µs con un compartimento lineal y unos 3 µs con las no linealidades activadas, es decir más de mil veces el tiempo real. La bisección del nodo no era un problema en esas configuraciones, así que **no se optimizó nada** en esta ronda. (La cuarta revisión encontró después que una segunda unidad rígida y rápida sí lo era; se corrigió en v0.4.6.)

## v0.4.5 · asincronías: comprobar antes de añadir (07-09-2026)

Antes de escribir un modelo de asincronías comprobé qué hacía ya el motor. Resultado: **no hacía falta código nuevo**.

- **Doble disparo** (E-054): con tiempo inspiratorio neural de 2 s y mecánico de 1 s, el esfuerzo sobrevive al ciclado y dispara una segunda respiración exactamente al terminar el periodo refractario del disparo (1,25 s tras la anterior, medido). La respiración apilada entra sobre un pulmón sin vaciar y su presión pico sube varios cmH₂O.
- **El apilamiento genera atrapamiento por sí solo**: con el mismo pulmón y las mismas resistencias, activar el disparo asistido eleva la PEEP intrínseca más de 3 cmH₂O sobre la que produce el esfuerzo solo. Es el hallazgo más útil del escenario y no estaba previsto.
- **Esfuerzos inefectivos**: al subir la resistencia espiratoria, los mismos esfuerzos dejan de disparar (menos de la cuarta parte de dobles disparos) y aparece la muesca característica en el flujo espiratorio, de más de 5 L/min, sobre un vaciamiento que sin esfuerzo es estrictamente monótono.
- **Esfuerzos inefectivos en la presión** (U-43 revisada): el regulador de PEEP tiene ancho de banda finito (caída 3 cmH₂O·s/L de demanda no compensada, recuperación integral τ 0,1 s), así que un esfuerzo que tira gas hunde la Pva transitoriamente y la muesca también se ve en la presión — medido 0,74 cmH₂O con Pmus 8 (0,47 desde el motor 0.9.8, E-148) — y el regulador la repone antes del siguiente ciclo. Cuando el esfuerzo no supera la PEEP intrínseca la huella sigue quedando sólo en el flujo.
- **Escenario SC-18 «Doble disparo y esfuerzos que no llegan»**: medido en la interfaz, la frecuencia medida sube a 24/min con FR programada de 15 y, tras la perturbación a los 40 s, las respiraciones vuelven a ser mandatorias.

## v0.4.6 · cuarta revisión adversarial: corregir lo que la física nueva rompió (07-09-2026)

Tres revisiones independientes de contexto limpio, que ejecutaron el simulador en vez de leerlo, encontraron que la extensión a dos unidades alveolares se había añadido a la capa del modelo sin propagarla al controlador, a la pantalla ni al manejo de fallos. Todo lo de esta sección son defectos propios.

- **Divergencia silenciosa** (E-056): con dos unidades y un umbral de presión alcanzado al empezar un paso, el controlador generaba un tramo de duración nula y el elemento viscoelástico dividía por él. El resultado era NaN publicado con calidad «válida», sin alarma ni evento: exactamente lo contrario del contrato del proyecto. Corregido en el origen (los integradores rechazan tramos nulos y la elastancia cero ya no multiplica un NaN) y con defensa en profundidad: ningún valor no finito sale con calidad válida y el simulador registra una discontinuidad la primera vez que el modelo deja de dar números finitos. Barrido de 40 combinaciones: 0 divergencias.
- **El circuito y el tope del ventilador se aplicaban a una rama** (E-055): la resistencia en serie y el tope de flujo llegaban sólo a la unidad principal, así que la segunda quedaba conectada a una fuente ideal. Con dos unidades en presión control el flujo pico llegaba a 4760 L/min contra un tope de 160. Ahora son restricciones del nodo: se resuelve la presión del nodo y después se reparte entre ramas.
- **La presión publicada durante una oclusión era la de una unidad**, no la del nodo (hasta 3,6 cmH₂O de error, por encima de la tolerancia declarada), y **la curva de volumen dibujaba sólo una unidad** mientras el número mostraba el total: 26 % de contradicción en pantalla, justo en el escenario cuyo asunto es que hay dos unidades.
- **Órdenes del panel docente que descuadraban el estado** (E-057): fijar el volumen absoluto inventaba hasta 32 cmH₂O de presión viscoelástica; quitar la segunda unidad hacía desaparecer 161 mL de gas; y al salir de espera la primera Cstat salía un 18 % baja porque el pulmón estaba a presión ambiente mientras la interfaz declaraba PEEP. Ahora el ventilador presuriza a PEEP al salir de espera (U-44), y las órdenes reparten y conservan.
- **Un elástico descrito por dos funciones distintas**: la presión de equilibrio usaba la sigmoide sin extender mientras la meseta usaba la extendida, y discrepaban un 7 % por encima de la capacidad. Ahora ambas salen de `pelStatic`.
- **Rendimiento real**: la bisección del nodo con una segunda unidad rígida y rápida bajaba a 11 veces el tiempo real. Se resolvió el nodo en forma cerrada cuando las ramas son lineales, que es el caso habitual: dos unidades normales pasan de 2,3 a 0,8 µs por paso y el caso rígido de 281 a 49 µs. El guardián de regresión de la suite **cuenta evaluaciones del solucionador, no tiempo de reloj**: con ramas lineales el nodo se resuelve en forma cerrada y cuesta cero bisecciones, y la combinación más adversa (Rohrer + limitación al flujo + segunda unidad muy rígida) cuesta 10038 evaluaciones por paso. Contar es determinista; medir el reloj en integración continua producía un test que caducaba en un runner compartido, y así fue: el PR #17 se integró con la comprobación en rojo por esa causa. Las cifras en microsegundos de arriba son medidas locales, documentadas como dato, no como puerta de integración.
- **Interfaz**: escribir un valor fuera de rango en la PEEP ya no la convierte en silencio a Off; sólo se apaga escribiendo «off» o 0. Los escenarios SC-14 y SC-17 comprobaban una tarea que no correspondía al texto, y el de dos unidades tenía una diferencia de meseta de 0,23 cmH₂O, por debajo de lo que muestra la pantalla: ahora es de unos 2 cmH₂O y la tarea compara las dos mediciones.
- **Documentación**: el README y los documentos de arquitectura y fisiología seguían describiendo un motor de un compartimento, llegando a afirmar que no había pendelluft ni sobredistensión. Los umbrales de cobertura estaban siete puntos por debajo de lo medido y decían estar a dos.

## v0.4.7 · la documentación deja de sostenerse en la memoria (07-09-2026)

Una revisión adversarial de ingeniería tomó afirmaciones concretas del README y de `docs/`, las verificó ejecutando el proyecto y encontró **doce falsas**. Ninguna era invención: todas fueron ciertas alguna vez y el código las dejó atrás. La lección no es revisar con más cuidado — eso ya se intentó — sino que un número escrito a mano dentro de la prosa caduca sin avisar.

- **Lo que era falso**: la cobertura publicada en el README (38,7 / 33,1 / 32,7 / 37,4 con umbrales «36 · 31 · 30 · 35») cuando los umbrales reales de `vitest.config.ts` eran 42 · 38 · 35 · 41; el recuento de pruebas y de revisiones adversariales; «15 escenarios» cuando hay catorce de enseñanza más SC-P; que `npm run check` midiera cobertura, que no la mide; que A/C PC no estuviera habilitado y que el flujo de base no fuera editable, ambos superados en v0.3; que la única referencia al perfil concreto viviera en `src/profiles/index.ts`, cuando `src/ui/app.ts` lo importa; el tamaño del verificador de capas; y un comentario de `simulator.ts` que prometía que la bandera de divergencia dejaba de publicar métricas como válidas, cuando esa bandera sólo evita repetir el evento y quien invalida los datos es `MetricEngine.sample`. El propio README se contradecía: su primera línea enumeraba sigmoide, Rohrer y dos compartimentos, y su sección de límites seguía diciendo «modelo mecánico lineal».
- **La corrección de fondo**: `scripts/doc-facts.py` inyecta los números en bloques marcados `<!-- hechos:clave -->` a partir de la cobertura, de las salidas de prueba y del propio código; `npm run docs:facts -- --check` no escribe nada y falla si la prosa quedó atrás. Corre en integración continua **después** de la cobertura y de Playwright, contra artefactos recién producidos. El reparto entre lo generado y lo escrito a mano está en `docs/04-arquitectura.md` §7.
- **El verificador de capas era burlable, y la revisión lo burló**: un `export * from '../ui/format'` dentro de `domain` pasaba lint, tipos y la puerta. Ahora reconoce las cuatro formas que dejan dependencia en tiempo de ejecución — importación normal, re-exportación, importación por efecto secundario e importación dinámica — y su límite (analiza texto, no árbol de sintaxis) queda escrito en vez de supuesto.
- **Lo que se declara en vez de esconderse**: que `src/ui/app.ts` importe el perfil concreto es deuda conocida y ahora es U-45, con el arreglo anotado. `docs/00-primera-entrega.md` lleva un aviso al principio de que es una instantánea fechada que no se actualiza.
- **Lo que la automatización no puede sostener** es que la prosa describa el código de hoy. Para eso queda la práctica que encontró estos errores: pedir a un revisor sin contexto que tome diez afirmaciones cualesquiera y las verifique ejecutando, no leyendo.

## v0.4.8 · lo que dos revisores encontraron ejecutando el motor (07-09-2026)

Todos los defectos de esta tanda salieron de ejecutar el simulador, no de leerlo: uno de los revisores escribió su propio integrador RK4 de dos unidades con paso de 10 µs para contrastar trayectorias, y el otro introdujo catorce defectos deliberados para ver cuáles detectaba la suite.

- **El filtro de meseta aceptaba la peor medición**. La ventana sobre la que medía la deriva crecía con la oclusión, así que el criterio no era monótono: con dos unidades de constantes muy dispares, un bloqueo de 2 s pasaba como válido —con la Cstat un 40 % baja, porque el pendelluft aún no había terminado— mientras uno de 5 s se rechazaba por inestable y uno de 15 s volvía a pasar. Ahora la deriva es una **tasa** (cmH₂O/s) sobre un tramo final de duración fija, que es la pregunta correcta —¿se asentó ya la presión?— y su respuesta no depende de cuánto se haya esperado. El umbral, 0,45 cmH₂O/s, está calibrado sobre tres mecánicas y la tabla de calibración está en el propio código.
- **La métrica contradecía a la curva**. El anillo de muestras sólo guardaba una por paso fijo, al final, así que un cruce de Pmáx a mitad de paso no aparecía nunca: con Pmáx 7 y PEEP 5 el equipo mostraba Ppico 7 con la curva plana en 5. Ahora cada instante de transición resuelto dentro del paso deja su muestra, y la curva pasa por los puntos que la métrica declara.
- **La espiración no tenía techo de máquina**. El tope inspiratorio del actuador (160 L/min) existía; el espiratorio no, y con resistencia baja y gradiente alto el modelo llegaba a −2949 L/min. Se añade un techo de 200 L/min, por encima de todo lo fisiológico —el escenario más obstructivo llega a −149— para que sólo actúe en lo irreal (E-061, U-50).
- **Había dos curvas elásticas donde debía haber una**. El volumen de equilibrio usaba la sigmoide cruda y la meseta la prolongada por la tangente, así que por encima del codo superior el pulmón arrancaba a una presión distinta de la PEEP programada: 47,8 con PEEP 50, y hasta 27 cmH₂O de diferencia con sigmoides estrechas que el panel docente admite. Ahora el volumen de equilibrio es el inverso exacto de la presión elástica, comprobado a 9 decimales en todo el dominio.
- **Conmutar la segunda unidad creaba gas**. Quitarla ya conservaba el volumen; añadirla le daba a la unidad nueva su propio volumen de equilibrio sin quitárselo a la principal, unos 150 mL de la nada. Es una acción docente, no un suceso físico: ahora reparte el gas que hay hasta igualar presiones.
- **La guarda de finitud vivía en un solo camino**. Las métricas la cumplían y los procedimientos no. Ahora es una función compartida. En la práctica el NaN lo atrapa antes la comprobación de perturbación, así que esto es defensa en profundidad, y la prueba lo dice en vez de fingir otra cosa.
- **Un flujo exactamente nulo era un dato legítimo que se descartaba**: `qEnd: f(...) || q` sustituía el cero del final de una espiración por el flujo del sub-paso anterior. Se cambia por una comprobación explícita de finitud.

## v0.4.9 · lo que fallaba en silencio (07-09-2026)

El contrato del proyecto dice que nada falla en silencio. La revisión encontró cuatro sitios donde no se cumplía, todos en la frontera del programa.

- **`?speed=abc` congelaba el motor diciendo que corría.** El parámetro se convertía a `Number` sin comprobar nada, el acumulador del reloj quedaba en NaN y no se ejecutaba ni un paso, mientras la barra seguía anunciando la sesión en marcha. Lo mismo con `?autopause=abc`. Y `?seed=abc` era peor por sutil: `mulberry32(NaN)` produce exactamente la misma secuencia que `mulberry32(0)`, así que se perdía la única fuente de aleatoriedad del motor sin el menor aviso. Ahora los parámetros numéricos se validan con su rango, los que no se entienden se descartan y el aviso los nombra uno por uno.
- **El protocolo del Worker no se defendía.** Aunque la interfaz valide, el anfitrión recibe mensajes tipados de un canal que puede traer cualquier cosa: una velocidad no finita ahora se rechaza con `initError` y motivo, en vez de aceptarse.
- **Dos promesas podían quedar colgadas para siempre.** Al degradar el Worker se respondía a las órdenes pendientes con un `commandResult`, pero los callbacks de exportar e importar sesión sólo resolvían con su propio mensaje y lo ignoraban; y exportar sin simulación no respondía nada. La interfaz se quedaba esperando sin decir palabra. Ahora `exportSession` devuelve `null` cuando el motor no la entrega, `importSession` devuelve el motivo, y la acción de guardar avisa en vez de no hacer nada.
- **Un atajo de compatibilidad que habría hecho daño si se hubiera cumplido.** `wireDegraded` trataba `onDegraded` como propiedad asignable *o* como método de suscripción; pero una propiedad ya asignada **es** una función, así que esa rama habría llamado `onDegraded(onDegraded)`. La forma de suscripción no existe: se elimina.

## v0.5.0 · pruebas que puedan fallar (07-09-2026)

Un revisor introdujo catorce defectos deliberados en el motor y comprobó cuáles detectaba la suite completa —unitaria, banco y Playwright—. Detectó **seis**. Ocho pasaron sin que nada se quejara, entre ellos multiplicar la presión media por 1,1, multiplicar por mil el presupuesto de pasos del reloj y desactivar entero el diccionario que traduce los códigos internos a lenguaje clínico. La cobertura no mide esto: `planSteps` estaba al 100 % de líneas por ejecutarse en cada paso, y no tenía **ni una** prueba.

- **Cinco pruebas que no podían fallar**, encontradas y corregidas: una aserción tautológica pegada al final de un test que trataba de otra cosa (`expect(new Simulator(...).init).toBeTruthy()`); un `expect(['invalid','completed']).toContain(fase)` que aceptaba los dos desenlaces opuestos del escenario que describía; dos llamadas finales sin ninguna aserción; una propiedad de fast-check que devolvía `true` en los extremos, de modo que una parte de las 300 corridas no comprobaba nada y aun así contaba como superada (ahora se **descartan** con `pre`, que es lo que fast-check entiende por «este caso no aplica»); y una prueba mía de la ronda anterior cuya única aserción incondicional pasaba con cualquier número finito.
- **Los cinco mutantes supervivientes comprobados tienen ahora quien los mate**, y está verificado en los dos sentidos: se aplicó cada mutante, se vio fallar la prueba, y se revirtió. Dos de las pruebas nuevas hubo que rehacerlas porque en su primera forma **no mataban** a su mutante: la de la presión media seguía comparando el valor consigo mismo, y la de la fuga suponía que la dispersión del sensor podía hacerla negativa cuando la misma ganancia se aplica a VTinsp y a VTesp y se cancela en el cociente. La referencia de Pmedia se calcula ahora por trapecios sobre la traza dibujada, que es otro camino; y la fuga negativa se provoca bajando la PEEP, que hace que el pulmón devuelva el gas retenido y exhale más de lo que recibió.
- **Las ramas «inalcanzables» eran alcanzables.** Se daban por muertas las dos ramas booleanas del controlador de edición porque las teclas rápidas son numéricas; pero el controlador acepta cualquier ajuste, y ahora una prueba fija su comportamiento en vez de suponerlo.

## v0.5.1 · revisión de curvas, mecánica y botones (07-09-2026)

Revisión de fidelidad hecha en dos frentes: sondas del motor contra la forma cerrada para lo conceptual, y capturas de la pantalla real para lo gráfico.

**Lo que se comprobó y está bien.** Trece ajustes en A/C VC y ocho en A/C PC, cada uno contra su predicción analítica: el flujo constante sale de VT/Ti; la Ppico es PEEP + R·Q + VT/C; el pico espiratorio es (VT/C)/R; la PEEP intrínseca coincide con VT·k/(1−k), k = e^(−Te/τ), a dos decimales; una pausa del 30 % comprime el flujo a VT/(0,7·Ti) y sube la Ppico en consecuencia. **Plimit y Pmáx quedan bien diferenciados**, que es la distinción clínica que más se confunde: con el mismo techo de 15 cmH₂O, Pmáx **termina** la inspiración (Ti 1,00 → 0,50 s, VTe 500 → 250 mL) y Plimit **mantiene** la presión y sigue llenando (Ti 1,00 s, VTe 407 mL, que es exactamente 500 − 250·e⁻¹). En presión control, subir la PEEP sin tocar Pinsp deja el VT igual, y alargar la rampa baja el flujo pico y el volumen. La FiO₂ no tiene efecto mecánico alguno. El pie del menú de modo («Ti 1,00 s · Te 3,00 s · ciclo 4,00 s · flujo 30,0 L/min») coincide con el cálculo. El barrido borra con hueco, sin línea de unión. Y un ajuste físicamente imposible —disparo por flujo mayor que el flujo de base— ya se rechaza con su motivo en vez de producir un ventilador que ignora todos los esfuerzos.

**Lo que estaba mal y se corrigió.**

- **El eje de volumen recortaba la señal del apilamiento.** Su suelo era un 10 % fijo de la escala superior y no miraba el mínimo de los datos. En SC-18 la traza baja a −516 mL contra un suelo de −60: la curva hundiéndose bajo la línea de base —que es *la* señal de que el pulmón está devolviendo gas de respiraciones apiladas— se dibujaba como una barra plana pegada al borde. Ahora el suelo baja hasta el mínimo real y lleva su marca en el eje, así que la excursión se ve **y se mide**.
- **Las etiquetas de la configuración de alarmas pegaban el nombre a la unidad**: «PpicocmH₂O», «VTespmL», «PEEPecmH₂O». La unidad es una anotación, no parte del nombre.

**Lo que quedaba como límite conocido, ya resuelto (bloque A de fidelidad, 13-10-2026).** La rama espiratoria valía 0: la Pva espiratoria era **exactamente** la PEEP, la rama espiratoria del bucle presión-volumen una vertical perfecta y los picos espiratorios altos (−149 L/min en SC-17). Hoy vale 3 cmH₂O·s/L por omisión, derivados del banco de Pinède 2021 con el Carescape, y la válvula abre en 110 ms (mismo banco): SC-17 da −88 L/min. Activarla rompía SC-18 porque la resistencia frenaba también el gas que el paciente inhala durante la espiración, que llega por la rama inspiratoria; ahora sólo frena el que sale.

## v0.5.2 · que se entienda de un vistazo qué está haciendo el ventilador (07-09-2026)

Dos evaluaciones de contexto limpio —una clínica, una de diseño— coincidieron desde lados opuestos en el mismo diagnóstico: el motor está por delante de lo que la interfaz deja aprender de él. La física se comprueba con seis decimales; el **estado** —qué significa cada color, qué valor se está mostrando, qué se está vigilando— no estaba diseñado con ese rigor. Esta ronda va sobre el estado.

- **Plimit dejaba de proteger justo cuando hacía falta.** La precedencia estaba invertida: Pmáx se evaluaba sin compararlo con Plimit y contra la presión que produciría el flujo *ordenado*, no contra la que la máquina dejaría alcanzar. Con Plimit 30 y Pmáx 40, subir la resistencia de 69 a 70 cmH₂O·s/L llevaba el volumen entregado de **314 mL a cero**, con la Ppico publicada en 40 y la curva plana en 5. Físicamente Plimit habría recortado el flujo y la vía aérea nunca llega a 40. Ahora gana el umbral que se cruza antes —el más bajo, porque la presión sube de forma monótona— y el volumen decrece de forma continua: 470 · 354 · 314 · 310 · 307 · 276 · 192 · 119 · 61 mL para resistencias de 40 a 400. Con los dos umbrales iguales gana Pmáx, que es la acción de seguridad. Es el defecto más grave que ha tenido este proyecto: rompía el vínculo entre el número y la curva, que es lo único que un curso de curvas tiene que establecer.
- **Un solo contrato de estado del ajuste.** La cara del equipo muestra ahora siempre lo que el ventilador **entrega**. El borrador vive en el editor, que está abierto al lado y lo enseña en grande; antes se pintaba también en la tecla con el mismo tratamiento que un ajuste vigente, de modo que escribir 99 en la PEEP hacía que el equipo dijera «PEEP 99» —un valor que nunca se entregaría—. Un cambio confirmado y aún sin aplicar se anuncia en la propia tecla como «5 → 10». Con eso sobran los otros dos canales que decían lo mismo: el listón que tapaba cinco de los siete botones de vista y el subtítulo «· ajustes pendientes». Queda el aviso efímero del momento de confirmar.
- **El color significa alarma, y sólo alarma.** En reposo la banda era un bloque verde de 620 px: lo más luminoso y ancho de la pantalla comunicaba *ausencia* de información, y no llegaba al contraste exigido (3,22:1 el título, 2,74:1 el subtítulo). Ahora en reposo es del azul del monitor y se retira, con el texto a 8,6:1. El valor que alarma pasa de un relleno semitransparente que daba **1,41:1** contra el fondo —el estado más crítico era el de menor contraste de la pantalla— a un bloque ámbar sólido con el número en negro: 3,31:1 el relleno y 8,2:1 el número. Los tonos están calculados, no elegidos a ojo. Los estados con color se miden en los dos extremos de su degradado y el subtítulo perdió la opacidad que lo hundía (2,1:1 en la banda media): prioridad alta 6,8:1 y 5,4:1, prioridad media 6,8:1 y 8,7:1 —ámbar con texto oscuro, como la celda que alarma—, alarma previa 7,3:1 y 5,5:1; las cifras pequeñas de la columna numérica quedan por encima de 6,7:1. La prioridad va además en palabras («Prioridad alta · …»), la luz roja del bisel parpadea (D) salvo con «reducir movimiento», y las regiones vivas que hablaban cada respiración o cada segundo (fase, cuenta atrás) callan: el plazo de edición se anuncia una sola vez.
- **Monitor vertical en teléfono.** Por debajo de 700 px la pantalla se desplazaba de lado y la columna numérica entera quedaba fuera de la vista (empezaba en x = 419 con la zona visible acabando en 392). Ahora el monitor mide 626 px lógicos y crece a lo alto: curvas arriba, las cifras debajo en tres columnas, teclas de cabecera y de ajuste en varias filas, datos grandes en 2 × 3, bucles apilados; el manómetro se retira porque la curva de Pva y la Ppico ya lo dicen. La escala sale de la anchura real del monitor (`views.ts`), y la prueba móvil exige que cada cifra quede dentro de la pantalla y mida ≥ 16 px efectivos, que el monitor quepa en su ventana y que las curvas conserven su proporción. Desde el 24-12-2026 son seis cifras, las de «Curvas grandes», si no se elige otra cosa: con las trece no se veía ninguna tecla de ajuste sin bajar la página (docs/09).
- **Menos ruido en la cara del equipo.** El motivo de pausa decía «pausa automática en t = 12000 ms (captura)» —texto de depuración que además no cabía y se cortaba al 38 %—; el instante exacto queda ahora en el registro, que es donde sirve, y el token inglés «autopause» desaparece del log clínico. El selector de velocidad se quedaba **en blanco** cuando la velocidad efectiva no era una de sus cinco opciones, mientras el motor corría a otra cosa; ahora la añade. Y en la vista de datos grandes el volumen medido se llamaba «Volumen tidal», igual que el ajuste, a treinta centímetros de él: ahora es «VTesp».
- **«Bloqueo» tenía tres sentidos.** Los dos del equipo —«Bloqueo insp/esp»— están documentados en la guía del fabricante (E-018, marca D) y se quedan como están: son su terminología, no una elección nuestra. El tercero era nuestro: el candado pasa de «Bloquear controles» a «Proteger los mandos».

## v0.5.3 · lecciones que se pueden terminar y alarmas que vigilan (07-09-2026)

- **Un objetivo imposible es peor que no tener objetivo**: el alumno cree que hace mal lo que hace bien. Había dos, y como sólo se evaluaba el primer pendiente y se devolvía sin mirar los demás, arrastraban a los que venían detrás. **SC-04** exigía ver el VTesp por debajo del 90 % del programado, pero con la perturbación de Rinsp 10 → 40 el recorte era del 6 % (469 mL de 500): imposible, y con él morían sus otros dos objetivos. La perturbación pasa a Rinsp 10 → 60, que recorta al 70 % (352 mL) y hace visible lo que el escenario dice enseñar. **SC-17** pedía medir una meseta con una oclusión de 2 s en un pulmón donde 2 y 3 s se rechazan por inestables —correctamente, porque la presión sigue cayendo—; la tarea pide ahora 4 s, que es la más corta que el equipo da por asentada, y el texto deja de prometer una caída de «unos 2 cmH₂O» cuando la observable es de 1,0.
- **La regla de evaluación era una cerradura.** Ahora se evalúan todos los objetivos pendientes; la lista sigue numerada, pero el orden es una sugerencia.
- **SC-05 no estaba roto, sólo mal medido.** Su objetivo comprobaba que la FR *media* superara a la programada, que es un sustituto de lo que la tarea pide («consigue una respiración asistida»): con la ventana móvil de ocho respiraciones hacen falta muchos disparos seguidos para moverla. Ahora se cuentan las asistidas cuando ocurren. La cifra del enunciado también estaba mal: el esfuerzo mueve 1,37 L/min, no «unos 2».
- **Los once límites de alarma llegaban en Off.** Un ventilador de enseñanza cuyo estado inicial es «no se evalúa ninguna alarma» enseña lo contrario de lo que debe. Se dimensionaron sobre los ajustes por omisión y se comprobaron escenario por escenario: sólo dispara SC-18, con VTesp bajo en la respiración que no llega y VTesp alto en la apilada. Es una decisión P y está escrita entera en el propio código, con su criterio.
- **Corrección sobre la marcha del límite de Ppico baja.** Lo puse primero en 8 cmH₂O y lo justifiqué como «lo más parecido a una alarma de desconexión que este modelo permite». Las dos cosas estaban mal: este modelo **no simula fuga ni desconexión** (docs/03 §8), así que ese argumento no se sostenía, y 8 lo había elegido porque no disparara en ningún escenario — optimizar para el silencio, no para que la alarma signifique algo. Las propias fotografías del proyecto dicen qué hace un clínico: **P1 pone el límite bajo en 22 con una Ppico medida de 38, y P3 en 20 con 33**, es decir un 40 % por debajo de la presión de trabajo. Con la Ppico de 20 del escenario por omisión, eso da **12**. Con 12 dispara únicamente en SC-18, en la respiración apilada que no llega a entrar (Ppico 9,6), que es exactamente lo que una alarma de presión pico baja debe detectar; el siguiente escenario más bajo es SC-13, con 15.
- **Efecto secundario que vale la pena**: con límites puestos, un ventilador que entrega 0 mL ya no alarma sólo por Pmáx, sino también por VTesp y VMesp bajos. Eso obligó a corregir una prueba de extremo a extremo que daba por hecho que Pmáx era la única alarma posible, y de paso hace más fiel el escenario de alarmas: resolver la causa deja la banda gris —resuelta, pendiente de reconocer— hasta que se reconocen también las que se activaron después.

## v0.5.4 · cuatro deudas de arquitectura, y dos que no se pagan todavía (07-09-2026)

Ronda de mantenibilidad. Cada cambio se eligió por lo que ahorra a quien venga después, no por prolijidad.

- **El perfil deja de entrar por la interfaz** (cierra U-45). `src/ui/app.ts` importaba `REFERENCE_PROFILE` y era el único punto fuera de `src/profiles` que nombraba un equipo concreto — justo lo que la inyección de perfil existe para evitar, y lo que `docs/04` afirmaba que no ocurría. Ahora lo elige `src/main.ts`, que es la raíz de composición, y se lo entrega a `startApp` en `AppOptions.profile`. El verificador de capas autoriza a `main` —y sólo a `main`— a alcanzar `profiles`. Un perfil pediátrico se cambia en una línea, sin tocar la interfaz.
- **El ayudante de DOM deja de mentir sobre el nulo.** `$` era `document.querySelector(s) as T`: un selector que no encontraba nada devolvía `null` disfrazado de elemento, y el fallo aparecía después y en otro sitio, como «Cannot set properties of null», sin decir qué selector había fallado. Ahora lanza con el nombre del selector. La suite de extremo a extremo entera —91 pruebas en tres resoluciones y todas las vistas— pasa sin un solo elemento ausente, así que no había ningún fallo latente escondido detrás del `as`; a partir de ahora, si aparece uno, se sabrá en el acto.
- **El formateador numérico sale de la capa de dibujo.** `format` vivía en `render/plots.ts` y lo importaban ocho módulos de interfaz: la capa que dibuja en canvas era también la capa de formato, y no se podía sustituir sin tocar toda la interfaz. Se va a `domain/units.ts` como `formatNumber`, junto a las demás conversiones hacia la presentación, con el contrato del dato ausente («—», nunca 0) donde corresponde. `render` pasa a poder importar `domain`, que es la capa que no depende de nadie; lo que sigue sin poder es alcanzar el motor, la app o la interfaz. Seis de los ocho módulos ya no tocan `render` en absoluto.
- **La jerarquía de seguridad sale del `switch`.** `thresholdCrossing(paw0, paw1, plimit, pmax)` es aritmética pura: qué techo actúa dentro del tramo y en qué fracción. Aquí estuvo el peor defecto que ha tenido el proyecto, y estaba enterrado en un `case` de 40 líneas donde sólo se podía comprobar arrancando un simulador entero. Ahora tiene sus propias pruebas, incluidas las del empate y las del orden invertido.

**Lo que no se hizo, y por qué.** Una revisión propuso partir `VcSettings` en tipos por modo y extraer una estrategia por modo del controlador, y trocear `patient.ts` en elástico, resistivo y nodo. Las dos son buenas ideas **en el momento equivocado**: se pagan cuando se añada CPAP/PS y cuando se añada la histéresis (U-47), porque entonces el trabajo lo pide el código y no una intuición. Hacerlas ahora sería abstraer para un solo uso y arriesgar el módulo más probado del proyecto sin nada que lo justifique. Al añadir CPAP/PS (v0.4.0) la partición no hizo falta: la respiración soportada reutiliza la fuente de presión de PC con dos datos por respiración —presión sobre PEEP y duración máxima— y una sola condición de ciclado; los ajustes nuevos llevan `allowedModes` en sus reglas y el diálogo de modo decide qué mostrar. La estrategia por modo se dejará para cuando un tercer modo la pida.

## v0.6.0 · pestaña «Resumen»: las cuatro presiones, su fórmula y su referencia (08-09-2026)

Una vista docente breve que ordena lo que el simulador ya mide. **No calcula física**: cada número sale de lo que el motor publica con su calidad y su procedencia, de modo que la pestaña no puede decir algo distinto del resto del monitor.

- **Un esquema de la respiración con las dos cargas separadas.** La curva de presión con PEEP, Pplat y Ppico marcadas, y tres llaves a la derecha que reparten la altura: la resistiva (Ppico − Pplat = R·Q), la elástica (ΔP) y la PEEP. Está dibujado a la escala de lo medido en esa respiración, no es una figura fija.
- **Cuatro tarjetas encadenadas**, cada una con su fórmula y la misma fórmula con los números de la respiración en curso: `Ppico = PEEP + R·Q + VT/C → 20,0 = 5,0 + 5,0 + 10,0`, `Pplat = PEEP + ΔP`, `ΔP = Pplat − PEEPtot`, `Cstat = VT / ΔP`. Cada una usa la magnitud de la anterior, que es como se enseñan.
- **La Ppico va sin rango de referencia, a propósito.** No tiene uno: sube con el flujo y con la resistencia sin que el pulmón haya cambiado. Inventarle un «normal» sería enseñar algo falso, y por eso la tarjeta lo dice explícitamente y el techo de seguridad se sitúa donde corresponde, en la meseta.
- **Los rangos son de literatura clínica, no del fabricante**, y así están marcados: meseta ≤ 30 cmH₂O (ARDS Network, NEJM 2000) y presión motriz < 15 cmH₂O, que es un corte docente del simulador (Amato, NEJM 2015, la asoció a la mortalidad sin fijar uno; la guía de Hohmann, Respiration 2026, aconseja ≤ 14 en el SDRA). La distensibilidad estática no lleva veredicto: se enseña junto a lo medido en adultos intubados (54 [44–64] mL/cmH₂O con pulmón normal; Arnal, Respir Care 2018), que no es un límite. La fuente C01 de `evidence.json` deja escrito que no es documentación del equipo. El pie recuerda que valen para un paciente **pasivo** en ventilación controlada y que no son ajustes sugeridos para ningún paciente.
- **Sin bloqueo inspiratorio válido no se rellena nada**: meseta, presión motriz y distensibilidad muestran «—» y cada tarjeta dice qué hacer para medirla. La Ppico sí se lee siempre, pero su desglose en carga resistiva y elástica no, y la tarjeta distingue las dos cosas en lugar de decir «falta el dato» sobre un número que está a la vista.
- **El veredicto frente al rango se decide sobre el valor redondeado como se muestra.** Con la cifra cruda, una meseta de 30,04 aparecería como «30,0» y a la vez marcada por encima de 30: la tarjeta se contradiría a sí misma.
- Cabe en la pantalla sin desplazarse en escritorio —las cuatro tarjetas en una fila—, y la prueba de extremo a extremo lo comprueba; en móvil se apilan y el desplazamiento es correcto.

## v0.6.1 · ventilación protectora en la pestaña «Resumen» (08-09-2026)

El resumen pasa a tener dos pantallas breves en vez de una: **Presiones** (lo de v0.6.0) y **Protección**. Y se quita del pie la aclaración de que los rangos vienen de literatura clínica y no del fabricante: eso es disciplina interna del proyecto, vive en `evidence.json` y no es algo que el alumno necesite leer en pantalla. Queda sólo la advertencia que sí importa y no es obvia: las referencias valen para un paciente **pasivo** en ventilación controlada.

- **Índice de estrés.** Es la pieza que un simulador puede enseñar y un libro no, porque necesita una curva viva. Es el exponente b del ajuste Paw(t) = a·t^b + c sobre la rampa de inspiración a **flujo constante**: como el volumen crece con el tiempo, esa forma es la de la curva presión-volumen dentro del volumen corriente. Se resuelve por regresión lineal sobre log(Paw − c) frente a log(t), tomando como c la presión al abrirse el flujo —que con flujo constante no cambia durante la rampa—, así que no hay iteraciones ni valores iniciales que elegir. La pantalla muestra las tres siluetas y resalta la que corresponde.
  - Verificado recuperando exponentes conocidos sobre curvas sintéticas: 0,600 · 0,800 · 1,000 · 1,300 · 1,800, exactos a tres decimales.
  - Verificado sobre el motor: un pulmón lineal da **1,000** exacto, y con la sigmoide subir la PEEP lo lleva de **0,640 → 0,903 → 0,996 → 1,028 → 1,074** de forma monótona. Los tres regímenes son alcanzables sobre el mismo pulmón cambiando sólo la PEEP, que es exactamente la lección.
  - **No se publica cuando la forma no es del pulmón**, y dice por qué: en presión control no hay rampa a flujo constante; con esfuerzo del paciente la curva es suya y del ventilador; con la presión recortada por Plimit o Pmáx la forma está truncada. Tres motivos distintos, tres mensajes distintos.
- **Titulación de PEEP con las mediciones del propio alumno.** Cada bloqueo inspiratorio válido deja un punto (PEEP, Cstat) y la pantalla dibuja la curva que él construyó, señalando el máximo. Con menos de dos puntos no se dibuja nada y se dice cuántos faltan. **No hay ningún punto precalculado ni interpolado**: si la curva no aparece es porque no se ha medido, no porque falle.
- El índice de estrés entra también en la tabla de mediciones, con su calidad y su procedencia, como cualquier otro dato.
- *(13-10-2026)* En los casos clínicos, que laten, la sinusoide cardíaca se descuenta antes del ajuste (E-103): sin eso el índice de una misma mecánica saltaba entre 0,93 y 1,10 según la fase del latido.

## v0.6.2 · la presión motriz con atrapamiento aéreo (08-09-2026)

Defecto propio de la ronda anterior, encontrado por una revisión clínica de contexto limpio y del peor tipo posible para esta herramienta: **la pantalla que existe para enseñar la presión motriz enseñaba una falsa en cuanto había auto-PEEP**.

La pestaña restaba siempre la PEEP espiratoria, mientras que el motor —correctamente— pone en el denominador la PEEP total cuando el alumno la ha medido con un bloqueo espiratorio. En SC-03, con auto-PEEP de 8,3 cmH₂O, la misma pantalla mostraba a la vez:

- la tarjeta de presión motriz: **10,0**
- la llave del esquema «elástica, ΔP»: **18,4**
- y la sustitución `Pplat = PEEP + ΔP → 23,4 = 5,0 + 10,0`, que suma **15**

Dos presiones motrices distintas y una identidad que no cuadra, en un obstructivo, que es justo el caso donde el concepto importa.

- **La corrección**: la PEEP del denominador se recupera exactamente de la propia resta, `Pplat − ΔP`, así que la pantalla no puede volver a discrepar del motor por construcción. Las cuatro sustituciones cuadran ahora en el mismo caso: `27,5 = 13,3 + 4,2 + 10,0`, `23,3 = 13,3 + 10,0`, `10,0 = 23,3 − 13,3`, `50 = 500 / 10,0`.
- **El arreglo mejoró la figura**: el esquema dibuja ahora cuatro niveles y la **PEEP intrínseca como su propia llave** (8,3 cmH₂O), y la curva de la vía aérea vuelve a la PEEP programada mientras la total va como línea aparte — que es la verdad, porque el atrapamiento es alveolar y no aparece en el trazado.
- **Y el motor mentía en la procedencia**: el motivo de la presión motriz decía siempre «Pplat − PEEPe al inicio de esa inspiración» aunque el denominador fuera la PEEP total medida. Ahora dice cuál de las dos usó, que es la distinción que esta magnitud existe para enseñar.

## Pantalla única y monitor más limpio (12-10-2026)

- **Sin límites de alarma junto a cada valor.** El equipo fotografiado (P1, P3) los muestra a la derecha de cada casilla. Se retiraron por decisión docente: el alumno lee el valor sin ruido y los límites siguen en *Alarmas*, donde se ajustan. Es una diferencia deliberada con la cara del equipo, no una omisión.
- **Sin la pista «Haz un bloqueo inspiratorio» dentro de la casilla de Pplat.** El guion basta; el motivo queda en el nombre accesible de la casilla y en su ayuda.
- **Marcas sobre la curva en enteros** («Ppico 20»), como las cifras del monitor.
- **Ayudas sobre las curvas en un solo botón** («Ayudas», junto a «Vista» en la barra de arriba): curva previa («Antes/Después») y la cifra previa de cada medida que cambia, marcas de inicio, ciclado, fin espiratorio y esfuerzo, etiquetas de Ppico y Pplat, líneas de PEEP y Pmáx y marcas de disparo se encienden y apagan juntas. Apagadas, la curva queda como en el equipo. El estado se lee en el propio botón y no se anuncia con texto.

## Auditoría visual frente a las pantallas del manual (13-10-2026)

La disposición coincide con las pantallas del manual SW10 y con las transcripciones de P1 y P3: fila superior, curvas, dos columnas de valores, barra de presión, vista de seis casillas y fila de ajustes. Las diferencias son las ya decididas (límites de alarma junto a cada valor; colores de curva, que el equipo deja configurar). La banda de alarmas en reposo, azul desde v0.5.2, vuelve al verde del equipo con un tono que cumple el contraste AA (6,6:1 y 5,0:1). Detalle y lo pendiente con las fotografías originales en `docs/09-auditoria-visual.md`.

## Rangos y pasos como en las tablas del manual (13-10-2026)

Los ajustes y los límites de alarma se contrastaron con las tablas del manual SW10 para adulto (13-12 a 13-15). Donde la ficha de 2014 no daba el paso, o el proyecto lo había propuesto, manda el manual (E-115, D):

- **I:E** de 0,1 en 0,1 en las dos partes, de 1:9 a 4:1 (antes de 0,5 en 0,5, P).
- **Tiempo de apnea** de 1 en 1 s hasta 20 y de 5 en 5 hasta 60.
- **Tinsp de respaldo** de 0,25 a 15 s: 0,05 hasta 1 s, 0,1 hasta 4 y 0,25 después (antes 0,25–4 s, P). **Pinsp de respaldo** 1–98 pasa a D.
- **VTesp bajo y alto** con los cinco tramos del equipo: 0,5 mL hasta 20, 1 hasta 100, 5 hasta 350, 25 hasta 1000 y 50 después (antes de 1 en 1).
- **VMesp bajo y alto** desde 0,01 y 0,02 L/min, de 0,01 en 0,01 bajo 1, de 0,1 hasta 10 y de 1 después. Como en el equipo, en ventilación invasiva no se apagan; tampoco la **FiO₂ baja** (antes las tres admitían Off, P). El diálogo de límites lo explica y no deja un campo vacío en ellas.

## Luz y sonido de alarma como el equipo (13-10-2026)

Lo que el manual SW10 dice de la luz y el sonido (8-6 a 8-8; High Alert Audio de fábrica, 11-10) y no se hacía (E-116, D):

- La **luz media** parpadea en amarillo, como la alta en rojo (antes quedaba fija); la **baja** es azul fija.
- Durante la **pausa de audio** la mitad izquierda de la luz queda azul y la derecha sigue con la prioridad.
- Una **alta** que nadie resuelve ni reconoce en **30 s** sube de tono y de volumen.
- La pausa de audio **no calla la desconexión** del paciente.
- El tono de **baja** suena una vez; los de alta y media se repiten.
- Las alarmas que el manual marca como rebajables bajan a prioridad baja con la pausa hasta resolverse (ver la sección siguiente).

Cadencias, frecuencias y volumen siguen siendo propuestos (U-12).

## «Plimit alcanzada» y «VT no entregado» (13-10-2026)

En v0.3.6 la alarma de Plimit se cambió por un indicador junto a Ppico, porque no estaba verificado que el equipo avisara. El manual SW10 lo documenta, así que vuelve (E-036, E-117, D):

- **Plimit alcanzada**, prioridad media, en cada respiración en que la presión llega a Plimit (8-20). El indicador junto a Ppico se mantiene.
- **VT no entregado**, prioridad media: seis respiraciones de volumen control seguidas con el VT inspirado un 20 % (o 5 mL, lo mayor) por debajo del programado (8-21). No se evalúa en presión control ni en CPAP/PS.
- Las dos son **rebajables**: la pausa de audio las pasa a prioridad baja (luz azul) hasta que se resuelven (8-7 y nota 4 de 8-8).

En SC-04, tras subir la resistencia, aparecen las dos: es lo que el equipo mostraría al recortar la entrega.

## Paleta del equipo (13-10-2026)

La pantalla deja el azul saturado heredado de R860 Lab y toma los colores medidos en las capturas del manual SW10, que son la imagen que genera el equipo (E-118, D). Fondo azul pizarra, teclas de grafito, cifras blancas en negrita, curvas de trazo blanco con flujo verde y volumen blanco, y barra de presión con tubo negro y relleno verde. El valor en alarma pasa del bloque ámbar sólido al borde del color de la prioridad, como el equipo (8-7). Detalle, medidas y contrastes en `docs/09-auditoria-visual.md`.

## La PaCO₂ llega a su equilibrio en minutos (14-10-2026)

Tras bajar la frecuencia o el VT, la PaCO₂ del modelo tardaba lo mismo que la de un paciente: τ lenta de 11,6 min con el banco y 20–30 min hasta el equilibrio. Era fiel, pero obligaba a esperar media hora para ver el efecto de un ajuste. Ahora el depósito de la sangre y los tejidos es 20 veces menor y el camino se recorre ≈ 10 veces más deprisa (E-128, P): con el banco, τ 1,2 min, y bajar la FR de 15 a 10 deja la PaCO₂ a más del 90 % de su nuevo valor en 5 min. El equilibrio no cambia, porque no depende de los depósitos.

- **Lo que no se acelera:** el pulmón. Reducirlo también agrandaría la oscilación alveolar de cada respiración y el promedio dejaría de ser el equilibrio. Por eso la aceleración del camino va de 9 a 11 veces según la ventilación, y no 20.
- **La apnea también va más rápido:** ≈ 34 mmHg/min pasado el primer minuto, frente a 3,8 en un adulto.
- **Se dice donde se explica el modelo:** «PaCO₂ ≈ 10× más rápida» en «Datos del modelo», junto a la oxigenación y la circulación (antes iba también en la cabecera de la gasometría del panel, que ahora es una sola línea de cifras), en «Acerca del simulador», en Aula · Fundamentos · Ventilación y en el desarrollo del caso de hipercapnia, que sigue enseñando que en la cabecera la gasometría de control se pide a los 20–30 min.
- **La calibración frente a lo medido** (Stock, Kobayashi, Gentz, Taskar; E-114) se sigue comprobando sobre el adulto real, con aceleración 1 (GAS-08). GAS-09 comprueba que el «≈ 10×» es verdad con V̇A de 2 a 9 L/min y que el destino es el mismo.

## La versión del motor sigue a la física (14-10-2026)

Una sesión guardada anota la versión del motor, pero el número llevaba en 0.4.0 desde el 10-09 aunque la física cambió varias veces después, la última con la PaCO₂ acelerada de la sección anterior: un archivo antiguo se reproducía con otra física, u otra gasometría, y sin aviso (U-46). El motor pasa a **0.7.0** —el número siguiente a las etiquetas de entrega de este documento, que llegaron a v0.6.2, para que no se confundan— y las sesiones de 0.2.0, 0.3.0 y 0.4.0 se siguen aceptando con el aviso «la reproducción puede no ser idéntica». Desde ahora la versión sube con cada cambio de la huella del motor: HUE-01 guarda la versión con que se tomó y se niega a actualizarse si la física cambió sin que suba (docs/04 §5).

- **La gasometría entra en la huella.** Una sesión reproducida recalcula también la PaCO₂ y el pH del modelo, aunque no realimenten la mecánica. HUE-01 suma por escenario un segundo hash con la gasometría, así que cambiar su cinética también obliga a subir la versión, si se nota en los 30 s de cada escenario. Las huellas mecánicas de los 30 escenarios quedan idénticas.
- **El aviso se queda a la vista.** Antes iba dentro del toast de importación, que se va a los 3 s. Ahora ocupa una franja bajo la cabecera que sigue al reanudar, y desaparece al cargar otro escenario o al importar una sesión sin avisos.
- **Sin versión, se rechaza.** Una sesión sin `engineVersion` se aceptaba sin aviso; ahora se rechaza, porque no se sabe con qué física se grabó. Una versión desconocida se rechaza diciendo cuáles se aceptan (VER-01, VER-02; E-037).

## Oxigenación de modelo (31-10-2026)

Sin PaO₂ ni shunt, la PEEP en el SDRA no se podía enseñar por su objetivo real. Ahora el motor calcula PaO₂, SaO₂ y PaO₂/FiO₂ con una mezcla venosa (E-129, P con ecuaciones D), en el panel lateral como dato del modelo. El diseño y sus decisiones están en `docs/10-diseno-oxigenacion.md`.

- **El shunt depende del reclutamiento**: abrir el pulmón y sostenerlo con PEEP lleva CC-04 de PaO₂/FiO₂ 124 a 198. Volver a PEEP 5 lo pierde, con el retraso del cierre.
- **CC-03 y CC-04 arrancan con FiO₂ 0,5** (E-130). CC-04 se evalúa también por oxigenación; CC-03 la explica en su desarrollo, pero no la evalúa: su shunt no se mueve con nada de lo que el caso pide ajustar. CC-04 exige FiO₂ ≥ 0,5: la PaO₂/FiO₂ sube al bajar la FiO₂ con shunt alto, y sin ese mínimo el caso se resolvía bajándola.
- **Cuatro escenarios cambian de FiO₂**: todos venían con 0,21 porque no tenía consecuencia, y con la oxigenación CC-05 (PaCO₂ 88) daba SaO₂ 48 %. CC-05 y SC-15 pasan a 0,4; CC-08 y SC-20, a 0,3. OXI-11 exige SaO₂ ≥ 90 % al arrancar en todos. (Desde 0.9.11 CC-02 y CC-06 usan 0,3 y SC-24 y SC-25, 0,5: E-154.)
- **La salvedad del panel pasa a «PaCO₂ ≈ 10× más rápida»**: sólo el CO₂ va acelerado (E-128).
- **Corrección de paso:** el desarrollo de CC-03 decía que con VT 400 y FR 28 el pH vuelve a ≈ 7,32. El motor da PaCO₂ 40 y pH ≈ 7,40; el texto se quedó atrás de un cambio anterior y ninguna prueba lo fijaba. Ahora OXI-10 lo fija.
- **El motor pasa a 0.8.0**: las huellas mecánicas no cambian; cambian las de gasometría, que ahora incluyen la oxigenación.

## Corazón-pulmón de modelo (05-11-2026)

La PEEP alta no tenía costo hemodinámico. Ahora el motor calcula el gasto cardíaco con el retorno venoso de Guyton, frenado por la presión pleural (E-131, P con ecuaciones D-secundario), y lo usa en el Fick de la oxigenación. Lo que sale en el panel lateral, como dato del modelo: GC, PAM y entrega de O₂.

- **Un pulmón rígido transmite menos presión a la pleura**: la misma PEEP cuesta menos gasto. Eso es fiel a lo que se describe, pero el modelo no tiene la poscarga del ventrículo derecho, y en el SDRA subestima la caída.
- **CC-04 evalúa la mejor PEEP por DO₂** (E-132). Con FiO₂ 0,5 la DO₂ de equilibrio debe pasar de 970 mL/min. Abrir y quedarse en 10–12 lo cumple; a 16 ya no. El tope de FiO₂ evita compensar con O₂ una PEEP de más.
- **La volemia y la compliance de la pared**, en la pestaña «Circulación» de «Mecánica avanzada».
- **El motor pasa a 0.9.0**: las huellas mecánicas no cambian; las de gasometría incluyen ahora el gasto.

## Revisión integral: auditoría adversarial del motor (26-11-2026)

Seis revisores sin contexto previo auditaron el motor, la gasometría, la fiabilidad y los textos, cada uno ejecutando sondas, y tres verificadores intentaron refutar cada hallazgo antes de aceptarlo. Lo que tocó la física:

- **La oclusión creaba gas con circuito compresible y tejido viscoelástico.** El reparto entre circuito y pulmón partía de la Pva del paso anterior, que con E₂ incluye la presión viscoelástica: cada paso de una pausa o de un bloqueo metía Cc·Pvisc de gas que no venía de ninguna parte. Con Cc 2 mL/cmH₂O y E₂ 3, un bloqueo de 2 s ganaba 1,6 L y topaba Pmáx; en SC-14 el pulmón llegaba a 10¹⁹ mL. Ahora parte del gas que hay en el circuito y equilibra con la misma presión que se publica: el gas total queda constante al 0,01 mL (BM-CC-VE). Ningún escenario trae Cc > 0, por eso la huella no lo notaba.
- **Un bloqueo espiratorio pedido en CPAP/PS antes del primer disparo detenía la ventilación.** No había respiración que ocluir: la orden quedaba en cola para siempre, el paso de duración nula dividía 0/0 y el flujo pasaba a NaN. Ahora se rechaza con motivo hasta el primer ciclo, y las divisiones por el paso están protegidas (SUP-AUD).
- **El respaldo por apnea con Tinsp de respaldo ≥ 5 s no espiraba.** Su cadencia fija de 12/min no dejaba espiración. Ahora el ciclo se alarga hasta dejar 0,25 s (E-133).
- **La ventana de equilibrio inicial de la PaCO₂ dependía del paso.** Se cerraba una respiración antes o después según el redondeo del reloj (SC-09: 118 mmHg a dt 4 frente a 7007 a dt 2). Ahora se cierra con margen (GAS-AUD). Un cambio hecho antes de los 20 s sigue saltando a su nuevo equilibrio al cerrar cada respiración: cerrar la ventana ante cualquier orden, que se probó, congelaba en cambio un equilibrio provisional todavía sin asentar (SC-16 en 65 mmHg en vez de 42; CC-08, +23), y la revisión adversarial lo descartó. Queda como límite conocido.
- **El equilibrio se hundía en mitad de un bloqueo.** La V̇A contaba como apnea el bloqueo de la respiración en curso: el pH de equilibrio de CC-03 caía de 7,34 a 7,24 durante el bloqueo, justo cuando se entrega el caso. Ahora se descuenta también el bloqueo en curso.
- **El motor pasa a 0.9.1**: las huellas de los 30 escenarios, mecánicas y de gasometría, no cambian (ninguno usa circuito compresible ni bloqueos en sus 30 s). Sube porque cambia la física de sesiones que sí los usan: una de 0.9.0 se reproduce con aviso.

## Datos de los pacientes (24-12-2026)

Las ecuaciones no cambian; cambian los pacientes que contradecían su propio diagnóstico (E-154, E-155).

- **La EPOC ya no oxigena como un pulmón sano**: SaO₂ 97 % con aire ambiente → 92 % con FiO₂ 0,3 (PaO₂/FiO₂ ≈ 430 → ≈ 215), dentro de lo que midió Barberà en la exacerbación (1997: 245 ± 58, con el shunt casi nulo). SC-20, que también es obstructivo y ya llevaba FiO₂ 0,3, pasa de 348 a 225 (SaO₂ 98 → 93 %).
- **SC-24 y SC-25 son SDRA también en la gasometría**: PaO₂/FiO₂ 482 y 428 → 137 y 127, con FiO₂ 0,5. CC-09, 478 → 246.
- **CC-01 está intubado por neumonía y ahora se nota**: PaO₂/FiO₂ 409 con aire ambiente → 160 con FiO₂ 0,4 (SaO₂ 92 %), con el shunt y la V/Q baja que midió Gea en neumonías ventiladas (1991).
- **Ninguna lección parte con un pH fuera de 7,30–7,50** (iban de 7,11 a 7,68). SC-15 pasa a VT 400 con la VCO₂ de un sedado; las demás cambian el espacio muerto o el CO₂ que producen o retienen. SC-03 lleva FiO₂ 0,3 y su respuesta avisa de que dar más tiempo espiratorio bajando la FR sube la PaCO₂.
- **SC-16 cumple lo que enseña**: al subir la PEEP de 3 a 8 la PEEP total queda en 9,3–9,6 (antes subía a ≈ 11) y la intrínseca cae de 6,3 a 1,6. Parte con el aire ya atrapado: la primera gasometría daba SaO₂ 62 % mientras el pulmón se llenaba.
- **El perfil «Obstructivo»** es sólo lo que dicen sus cifras (C 60, R 22/30): sin el colapso de SC-16, que nadie había pedido. «Esfuerzo débil» se llama «Esfuerzo inefectivo» y muestra la resistencia espiratoria que lo causa.
- **El latido de CC-01, 02, 03, 05 y 09 pasa a 75/min** para no caer siempre en el mismo punto de la respiración, ni al abrir ni con los ajustes de la solución. CC-10 sigue a 80: su máximo de la decremental es estrecho y con 85 cambiaba de PEEP en 30 de 200 titulaciones (con 80, en 4).
- **El motor pasa a 0.9.11.**

## La esquina del pico de la Pmus, estudiada y conservada (25-12-2026)

La curva de esfuerzo dobla de golpe en su pico: la Pmus pasa de subir a caer a su velocidad máxima en el mismo instante. Se probó a quitar esa esquina con la misma área, y se deja como estaba (E-156). **El motor no cambia.**

| Relajación (área 0,15 s por el pico) | Caída máxima, % del pico cada 10 ms | Mitad, ms | Píxeles hasta la caída máxima (26 ms cada uno) | Pruebas en rojo * |
| --- | --- | --- | --- | --- |
| Exponencial de 0,15 s (la que hay) | 6,7 | 104 | 0 | 0 |
| Dos constantes, 10 + 140 ms | 5,8 | 107 | 1,1 | 2 |
| Dos constantes, 15 + 135 ms | 5,6 | 109 | 1,4 | 3 |
| Dos constantes, 20 + 130 ms | 5,5 | 112 | 1,7 | 4 |
| Dos constantes, 30 + 120 ms | 5,2 | 116 | 2,1 | 6 |
| (1 + t/τ)·e^(−t/τ), τ 75 ms | 4,9 | 126 | 2,9 | 11 |
| *Medido en intubados en reposo, presión esofágica* | 5,6–11 | — | | |
| *Medido en intubados en reposo, presión transdiafragmática* | 6,9–10 | — | | |
| *Medido en sujetos, presión transdiafragmática* | 6,4–10 | 74–109 (un solo estudio, 5 sujetos) | | |

\* Con 15 + 135 ms, en los 61 archivos de prueba que usan el esfuerzo; con las otras tres de dos constantes, sólo en los siete donde alguna falló o podía fallar; con la última, en los 28 que corrió la revisión. Una de cada fila es una cifra de registro (BM-PS: 0,525 → 0,504 con 15 ms), no un límite.

- **La esquina apenas se distingue.** Es una simplificación del modelo: un diafragma empieza a soltarse sin ella. La Pmus se dibuja en «Datos del modelo», siempre 10 s en 386 px, 26 ms por píxel. Donde cae más deprisa, a la velocidad medida, pierde entre el 14 y el 29 % del pico por píxel (calculado): casi vertical con cualquier forma. Las candidatas redondean entre 1 y 3 píxeles, con un trazo de 1,4.
- **La exponencial cae por el borde lento de lo publicado.** Su 6,7 % cada 10 ms entra en el rango esofágico de los intubados y en el de los sujetos, y queda algo por debajo del transdiafragmático de los intubados ([Goldstone 1994](https://doi.org/10.1136/thx.49.1.54), [Esau 1983](https://doi.org/10.1152/jappl.1983.55.3.731), [Wilcox 1988](https://doi.org/10.1152/jappl.1988.65.2.675)). Su cola es unas tres veces más lenta que la medida (150 ms frente a 48–57). Las candidatas alejan el modelo de esas velocidades: caen más despacio cuanto más redondean.
- **El precio no compensa.** Bajar el soporte sin tocar el ciclaje no resuelve CC-08, y con las candidatas empezaría a parecerlo: con soporte 14, el caso aprueba 3 segundos de 91; con τ2 de 5 a 20 ms aprobaría 6, y con 30 ms o con la última forma, 9 (el tope de la prueba es 5), y también aprobaría con soporte 15 (9 y 12, hoy 0). Desde 15 ms aparece un diente más en el flujo del banco BM-RF, y habría que volver a medir las cifras de la documentación.
- **Lo que daría un pico redondo de verdad** es otro modelo: en adultos despiertos que respiran solos, la presión de los músculos inspiratorios no llega a la mitad hasta el 23 % del tiempo espiratorio ([Shee 1985](https://doi.org/10.1152/jappl.1985.58.6.1859)). Obligaría a recalibrar CC-06 y CC-08.
