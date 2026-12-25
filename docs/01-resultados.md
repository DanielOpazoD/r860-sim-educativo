# Resultados de pruebas ejecutadas · v0.9.11 (adulto A/C VC + A/C PC + CPAP/PS · interfaz Ventila Lab)

Generado el 2026-12-25T01:16:56 con `npm run results:doc` a partir de `test-results/vitest.json` y `test-results/e2e-results.json` (salidas reales). Motor 0.9.11 · perfil ventila-adulto-v1 · dt 4 ms · semilla 1 · t0 2026-08-18T21:04:05-04:00 · Node 26.13.1 · Chromium (Playwright 1.63.0, build 1243).

## Niveles de validación

- **L0 visual**: capturas deterministas en `docs/capturas/` con JSON de metadatos. Comparación por zonas con P1/P3 hecha por la IA constructora; sin baseline aprobada por revisor humano.
- **L1 interacción**: Playwright (abajo).
- **L2 modelo analítico**: Vitest, banco BM-01…BM-08 y PC, físicas y regresiones.
- **L3 revisión experta**: pendiente.

## Vitest · 1645 pasadas / 0 fallidas / 1645 totales

| Archivo | Prueba | Estado | ms |
| --- | --- | --- | --- |
| `bench/bm.test.ts` | BM-01 · VC con flujo constante (banco lineal pasivo) › Tinsp 1 s, Ppico 20 cmH2O, presión elástica al ocluir 15 cmH2O | passed | 27 |
| `bench/bm.test.ts` | BM-02 · Cstat y resistencia desde la misma respiración › Cstat = 500/(15−5) = 50 mL/cmH2O; R = (20−15)/0.5 = 10 | passed | 10 |
| `bench/bm.test.ts` | BM-03 · Fuente de presión ideal (modelo, no modo PC) › ΔP 10 sobre PEEP 5, R 10, C 0.05, 1 s: VT ≈ 0.432332 L; Q0 = 1 L/s; Qfin ≈ 0.135335 L/s | passed | 1 |
| `bench/bm.test.ts` | BM-04 · Espiración incompleta (atrapamiento) › Rexp 20, C 0.05, exceso 0.5 L, Te 0.5 s: exceso final ≈ 0.303265 L; presión elástica extra ≈ 6.0653 cmH2O | passed | 1 |
| `bench/bm.test.ts` | BM-05 · Unidades › 0.5 L/s → 30 L/min; 0.5 L·1 s → 500 mL; C 0.05 → 50 mL/cmH2O | passed | 0 |
| `bench/bm.test.ts` | BM-05 · Unidades › el motor no confunde unidades: VTesp de banco = 500 mL exactos | passed | 13 |
| `bench/bm.test.ts` | BM-06 · Presión limitada: Plimit y Pmáx producen respuestas distintas › Plimit 25 (< Pmáx 40): el flujo cae para mantener 25 durante el Tinsp restante; VT real < VT programado; ciclo por tiempo | passed | 12 |
| `bench/bm.test.ts` | BM-06 · Presión limitada: Plimit y Pmáx producen respuestas distintas › Pmáx 30 (< Plimit 60): alcanzar Pmáx TERMINA la inspiración a 0.8 s; VT = 0.4 L; alarma Pmáx activa | passed | 7 |
| `bench/bm.test.ts` | BM-06 · Presión limitada: Plimit y Pmáx producen respuestas distintas › no fuerza el volumen objetivo bajo límites: VTesp medido difiere del VT programado | passed | 22 |
| `bench/bm.test.ts` | BM-07 · Conservación de volumen (sin fuga) › por respiración: VTinsp − VTesp = ΔV absoluto; acumulado en 10 respiraciones | passed | 32 |
| `bench/bm.test.ts` | BM-08 · Convergencia con el paso de integración › errores de VT decrecientes para dt = 4, 2, 1 ms en la respiración limitada por presión (RK2) | passed | 29 |
| `bench/bm.test.ts` | BM-08 · Convergencia con el paso de integración › los tiempos de evento (Ppico, Tinsp) no dependen del paso cuando el evento no cae en un múltiplo de dt | passed | 18 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · el protocolo anterior reproduce el «fuera» de VAL-03 (medio seno, fin a 1 s) | passed | 3 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H1: alargar la τ inspiratoria hasta 1,5 s no da mayoría tardía con el medio seno | passed | 33648 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H2: con el esfuerzo sostenido hasta 1 s el obstructivo cicla tarde en las 20 condiciones, sea cual sea la forma | passed | 100266 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H2: el restrictivo sigue precoz con el esfuerzo sostenido (la comparación no es «todo tarde») | passed | 30207 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H2: con el esfuerzo sostenido el retraso crece con la τ, y con la τ del restrictivo es precoz | passed | 101937 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H3: medido al pico del medio seno sería tardío, pero el estudio da 1 s de tiempo inspiratorio | passed | 8453 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H4: el motor cicla en el mismo paso que la traza, y siempre por flujo | passed | 0 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · H5, H6 y H7: lazo ideal, sin limitación al flujo y disparo lento no cambian el signo | passed | 24686 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · contraste C32: medio seno de 1,6 s en un obstructivo de C 50 y R 20 cicla precoz, como en el ASL 5000 | passed | 240 |
| `bench/cicladoObstructivo.test.ts` | BM-CO · ciclado del obstructivo en el banco de Tassaux, hipótesis por separado › BM-CO · el protocolo corregido cicla tarde en el obstructivo en las 20 condiciones | passed | 0 |
| `bench/circuito.test.ts` | BM-CC circuito compresible › el pulmón recibe ≈ VT·C/(C+Cc) y la meseta baja acorde | passed | 69 |
| `bench/circuito.test.ts` | BM-CC circuito compresible › la Cstat del bloqueo inspiratorio sale ≈ C + Cc | passed | 59 |
| `bench/circuito.test.ts` | BM-CC circuito compresible › la descompresión al espirar nunca supera el tope del actuador | passed | 28 |
| `bench/circuito.test.ts` | BM-CC-VE circuito compresible con tejido viscoelástico › el bloqueo inspiratorio conserva el gas y la meseta cae hacia la estática | passed | 82 |
| `bench/circuito.test.ts` | BM-CC-VE circuito compresible con tejido viscoelástico › el bloqueo espiratorio conserva el gas | passed | 60 |
| `bench/circuito.test.ts` | BM-CC-VE circuito compresible con tejido viscoelástico › con pausa en cada ciclo el VT espirado iguala al inspirado | passed | 118 |
| `bench/disparoReverso.test.ts` | BM-RT · disparo reverso en SC-24 › el umbral del apilamiento sale de la mecánica: 0,68 s con Pmus 9, 0,75 con 8 y 0,8 con 7 | passed | 550 |
| `bench/disparoReverso.test.ts` | BM-RT · disparo reverso en SC-24 › con latencia 0,5 s (mitad del ciclo, Baedorf Kassis 0,47) la Pmus máxima cae a inicio+0,5+0,8 ±0,02 s y todas son mandatory | passed | 103 |
| `bench/disparoReverso.test.ts` | BM-RT · disparo reverso en SC-24 › con latencia 0,8 s (apilamiento; Baedorf Kassis 0,68) aparecen asistidas que entran sobre un pulmón sin vaciar | passed | 122 |
| `bench/disparoReverso.test.ts` | BM-RT · disparo reverso en SC-24 › sin `reverse` las trazas de Pva son idénticas a las del esfuerzo apagado sin reverse | passed | 133 |
| `bench/espiracionActiva.test.ts` | BM-EA espiración activa › el pico de flujo espiratorio crece ≥15 % con expAmplitude 8 | passed | 100 |
| `bench/espiracionActiva.test.ts` | BM-EA espiración activa › en estado estable VTe ≈ VTi y el pulmón vacía por debajo de su FRC pasiva | passed | 140 |
| `bench/espiracionActiva.test.ts` | BM-EA espiración activa › con limitación al flujo espiratorio, a igual volumen el flujo activo no supera al pasivo en más de 3 % (Starling) | passed | 216 |
| `bench/impulsoEpoc.test.ts` | BM-IE · impulso químico del EPOC despierto (E-145, U-62) › soporte 5: sin impulso la PaCO₂ pasa de 170; con brecha 13 queda en ±1 DE de Chiumello (53 ± 19) | passed | 9526 |
| `bench/impulsoEpoc.test.ts` | BM-IE · impulso químico del EPOC despierto (E-145, U-62) › HA falla: con impulso, CC-08 con su programación ya cumple los criterios del caso sin tocar el ciclaje | passed | 12062 |
| `bench/impulsoEpoc.test.ts` | BM-IE · impulso químico del EPOC despierto (E-145, U-62) › HD: con impulso, bajar el soporte a 8 también aprobaría (disparan todos con pH ≥ 7,25); sin él, el pH lo frena | passed | 13118 |
| `bench/impulsoEpoc.test.ts` | BM-IE · impulso químico del EPOC despierto (E-145, U-62) › sin piso de vigilia: con soporte 20, CC-06 baja la Pmus y pierde más esfuerzos que el calibrado con Thille | passed | 13026 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › el impulso del caso es el propuesto: brecha 13 y piso 1 | passed | 5 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HA · con su programación y con su solución el factor es 1 y la mecánica es la del esfuerzo fijo | passed | 27755 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HB · con soporte 5 la PaCO₂ queda en 65–80 mmHg (sin impulso, sobre 250), bajo el tope del impulso | passed | 7358 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · brecha 13: con el 5 %, ni bajar el soporte ni bajarlo y volver a subirlo resuelve el caso (≤ 5 % del tiempo) | passed | 52252 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · brecha 8: con el 5 %, ni bajar el soporte ni bajarlo y volver a subirlo resuelve el caso (≤ 5 % del tiempo) | passed | 10634 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · brecha 20: con el 5 %, ni bajar el soporte ni bajarlo y volver a subirlo resuelve el caso (≤ 5 % del tiempo) | passed | 10296 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · el instante en que se ajusta no abre el atajo: soporte 14 y 15 con el 5 %, desde ocho momentos, no aprueba al comprobar (60 a 150 s) | passed | 25274 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HC · CC-06 lleva el mismo impulso, y con soporte 20, 14 y 13 (lo calibrado con Thille) es el paciente de antes | passed | 9961 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HC · CC-06 con soporte 8: la PaCO₂ queda en 62–72 mmHg (sin impulso, sobre 95) y él hace más fuerza | passed | 3411 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · CC-06, brecha 13: bajar de más el soporte no lo resuelve en ningún segundo; 14 y 15, en todos | passed | 17616 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · CC-06, brecha 8: bajar de más el soporte no lo resuelve en ningún segundo; 14 y 15, en todos | passed | 27223 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · CC-06: sin mirar el pH, el VT aprobaba con soporte 5, 6 y 8 mientras el esfuerzo se pasa de largo | passed | 26963 |
| `bench/impulsoEpoc.test.ts` | BM-IE · segunda vuelta: el impulso en la CC-08 de hoy (E-150) › HD · CC-06: bajar a 5 y volver a subir no abre el atajo (≤ 5 % del tiempo), y la solución aprueba en cuanto la sangre lleva un minuto bien | passed | 44808 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › tabla: antes (amplitud fija) y después (controlador químico) | passed | 1 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › apagado: el banco sin controlador es el motor de hoy, respiración a respiración | passed | 2026 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › zona rítmica estable: PS 5, 8 y 10 y A/C VC sin oscilación sostenida ni apnea | passed | 1 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › infraasistencia (PS 5): el esfuerzo sube y la PaCO₂ sube mucho menos que con amplitud fija | passed | 0 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › sobreasistencia (PS 15 y 20): la PaCO₂ baja poco, el esfuerzo cae y la apnea lleva al respaldo, estable | passed | 0 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › A/C PC por encima de lo que pide: esfuerzos débiles, parte inefectivos, sin respiración periódica | passed | 0 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › respiración periódica de la sobreasistencia: PS 12 con tiempo de apnea 45 s (Meza 1998), sin respaldo | passed | 1519 |
| `bench/impulsoQuimico.test.ts` | BM-IQ · impulso químico (banco aislado del motor) › límites: brecha 4 o retardo 15 s oscilan ya en la zona rítmica; con los depósitos reales la brecha 4 no | passed | 13890 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · la mecánica pasiva de la EPOC es la que se midió (Malliotakis 2008) › CC-08: las ocho cifras a menos de 0,25 DE de la media publicada | passed | 7687 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · la mecánica pasiva de la EPOC es la que se midió (Malliotakis 2008) › CC-02, con más resistencia espiratoria (40): las ocho a menos de 0,6 DE | passed | 11686 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · la mecánica pasiva de la EPOC es la que se midió (Malliotakis 2008) › la CC-08 de antes, con el tejido sano y sin limitación al flujo, quedaba fuera: ΔR y PEEPi a más de −2,5 DE | passed | 1314 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Pmus × 0,8: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 29136 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Pmus × 0,9: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 26768 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Pmus × 1,25: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 14473 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Pmus × 1,5: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 13853 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › 12/min: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 21147 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › 15/min: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 13012 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › 26/min: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 9195 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › 30/min: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 8840 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Ti neural 0,65 s: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 15255 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Ti neural 1 s: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 9898 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › compliance −1 DE: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 7201 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › compliance +1 DE: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 5516 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › ΔR −1 DE: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 5302 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › ΔR +1 DE: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 4548 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Rint −1 DE: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 5383 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › Rint +1 DE: las ocho cifras en ±2 DE, y el retraso y la PEEPi bajan del 5 al 40 % con los dos soportes | passed | 12174 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › sin el impulso de E-150 (esfuerzo fijo) la PaCO₂ con soporte 5 pasa de 270 mmHg, y el veredicto es el mismo | passed | 16135 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · VAL-08 y VAL-09 ya no dependen de lo que el estudio no publica › τ₂ de 0,6 a 2 s con la misma ΔR: el retraso con soporte 15 y 5 % sigue en ±2 DE; sin impulso, con 0,6 s no entraba | passed | 36670 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · qué parte del cambio adelanta el ciclado (soporte 15) › compliance y Rinsp, o el tejido, lo acortan por igual; la presión crítica, nada | passed | 19605 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · qué parte del cambio adelanta el ciclado (soporte 15) › que la PEEPi baje del 5 al 40 % lo decide el tejido: sin él, sube | passed | 16933 |
| `bench/mecanicaEpoc.test.ts` | BM-EP · la lección de CC-08 › con soporte 18 y 5 % cerca de la mitad de los esfuerzos no dispara; desde el 15 % disparan todos y la PEEPi sigue bajando | passed | 11168 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · un paciente como los de Bertoni 2019: Pmus/ΔPocc en 0,69–0,78 y ΔPes/ΔPocc en 0,61–0,70 | passed | 116 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · isométrico (un pulmón de banco): la Pmus es la programada, como hasta el motor 0.9.7 | passed | 85 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · otra mecánica, otro esfuerzo y más soporte: k1 entre 0,60 y 0,85, y baja con el flujo y con el esfuerzo | passed | 421 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · la ley: hipérbola de Hill en el flujo, recta en el volumen | passed | 1 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · con la vía ocluida conserva toda la fuerza (P0.1 y ΔPocc no cambian) y espirando no la gana | passed | 3 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · un subpaso de duración 0 y un volumen impuesto no son flujo: ni devuelven ni quitan fuerza de golpe | passed | 0 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · en VC, al tocar Plimit con esfuerzo, el flujo no da un pico de una muestra | passed | 165 |
| `bench/musculo.test.ts` | BM-MU · fuerza-velocidad y longitud-tensión del músculo inspiratorio (E-148) › BM-MU · la espiración activa (Pmus negativa) no cambia con el flujo | passed | 1 |
| `bench/pc.test.ts` | BM-03 · A/C PC ideal (rampa 0) en el motor › ΔP 10 sobre PEEP 5, R 10, C 0.05, Tinsp 1 s: VT ≈ 0.432332 L; Q0 = 1 L/s; Qfin ≈ 0.135335 L/s; Ppico = PEEP + Pinsp | passed | 29 |
| `bench/pc.test.ts` | BM-03 · A/C PC ideal (rampa 0) en el motor › con rampa de 200 ms el VT coincide con la referencia numérica independiente (< 1 %) | passed | 14 |
| `bench/pc.test.ts` | BM-03 · A/C PC ideal (rampa 0) en el motor › tope de flujo del actuador (160 L/min): con R muy baja la presión no alcanza el objetivo de inmediato | passed | 14 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › duplicar R halva el flujo pico y reduce el VT; Ppico no cambia | passed | 11 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › halvar C reduce el VT (hacia C·ΔP) y acorta la constante de tiempo | passed | 17 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › alargar Tinsp aumenta el VT hasta saturar; el flujo cae a ~cero (fase plana del flujo) | passed | 16 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › cambiar PEEP en PC conserva el volumen y desplaza la línea base: mismo VT (ΔP relativo), Ppico = nuevo PEEP + Pinsp | passed | 70 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › el esfuerzo del paciente aumenta el flujo y el VT con la misma presión de vía aérea | passed | 48 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › BM-07 en PC: conservación de volumen por respiración | passed | 43 |
| `bench/pc.test.ts` | PHY-02 · en PC el flujo y el VT dependen de R, C, Tinsp y esfuerzo; la presión no › validación PC: PEEP + Pinsp ≥ Pmáx y rampa > Tinsp se rechazan con explicación; el cambio VC → PC es transacción de siguiente respiración | passed | 15 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · instrumentos: la base se mide igual que VAL-08 y VAL-09 (asincronia, la misma traza) | passed | 1928 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H1 descartada: con impulso químico la PEEPi sube aún más con soporte 15 y el 40 % no baja VT ni Pmus con soporte 5 | passed | 0 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · condición de VAL-08/09a: con soporte 5 e impulso químico la PaCO₂ queda en ±2 DE y las cuatro cifras de soporte 5 siguen en ±2 DE y bajan del 5 al 40 % | passed | 0 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H2 (sólo sensibilidad): el sentido se corrige entre 18 y 15/min; con 26/min (Thille 2008) sigue al revés | passed | 0 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H3 descartada: la PEEPi como caída de la Pes difiere < 0,3 cmH₂O y también sube con soporte 15 | passed | 0 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H4 descartada: con PEEP 0 y 6 las cifras son las de PEEP 5 (pulmón lineal sin limitación al flujo) | passed | 1 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H5: alternancia 1:1; los perdidos no disparan porque el retroceso elástico supera la Pmus, no por el disparo | passed | 1 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H6 no confirmada: la espiración activa corrige el sentido con 1, 2 y 4 cmH₂O, pero aleja el retraso de VAL-08 | passed | 0 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · H7 (sólo sensibilidad): la resistencia inspiratoria no corrige el sentido, pero con Rinsp 5 el retraso cae a 0,88 s | passed | 0 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · CC-08: con su soporte (12) y su músculo de hoy (E-148) la PEEPi baja al ciclar antes desde el 10 %; con soporte 15, del 5 al 40 y al 50 % baja | passed | 14490 |
| `bench/peepiSoporte.test.ts` | BM-PS · PEEPi dinámica con soporte 15 y ciclaje 5 → 40 % (VAL-09b) › BM-PS · revisión: con 22/min la PEEPi sube con Pmus × 0,75 y baja con Pmus × 1,25, 1,5 y 2 y con C ÷ 2; con 26/min baja con C ÷ 2 y Pmus × 1,5 y × 2 | passed | 92573 |
| `bench/reclutamiento.test.ts` | BM-RC · reclutamiento y curva P-V con histéresis › por debajo de la apertura no recluta: r se mantiene 0 y la Cstat es la basal (≈30 mL/cmH₂O) | passed | 46 |
| `bench/reclutamiento.test.ts` | BM-RC · reclutamiento y curva P-V con histéresis › mantener presión por encima de la apertura abre la capacidad ganable: r sube y la meseta baja al mismo VT | passed | 63 |
| `bench/reclutamiento.test.ts` | BM-RC · reclutamiento y curva P-V con histéresis › histéresis: la PEEP decremental devuelve más compliance que la ascendente al mismo nivel | passed | 115 |
| `bench/reclutamiento.test.ts` | BM-RC · reclutamiento y curva P-V con histéresis › por debajo del cierre se desrecluta con su propia constante de tiempo | passed | 67 |
| `bench/reclutamiento.test.ts` | BM-RC · reclutamiento y curva P-V con histéresis › quitar el reclutamiento devuelve el modelo exactamente al lineal | passed | 57 |
| `bench/reclutamientoDistribuido.test.ts` | BM-RD · reclutamiento distribuido (banco aislado, condición previa) › N clases: máximo interior de Cstat en la decremental (≥ 10 % sobre PEEP 20 y PEEP 6) e histéresis | passed | 91 |
| `bench/reclutamientoDistribuido.test.ts` | BM-RD · reclutamiento distribuido (banco aislado, condición previa) › el máximo interior no depende de un ajuste fino de la distribución | passed | 203 |
| `bench/reclutamientoDistribuido.test.ts` | BM-RD · reclutamiento distribuido (banco aislado, condición previa) › con un solo par de umbrales el desreclutamiento es un acantilado y la incremental un peldaño | passed | 35 |
| `bench/reguladorPeep.test.ts` | BM-RP · regulador de PEEP: caída transitoria bajo demanda, recuperación en régimen › con fuga estable que el flujo de base cubre la Pva tardía se queda en PEEP: la acción integral no deja caída permanente | passed | 256 |
| `bench/reguladorPeep.test.ts` | BM-RP · regulador de PEEP: caída transitoria bajo demanda, recuperación en régimen › la caída máxima crece con la amplitud del esfuerzo y baja con más flujo de base | passed | 498 |
| `bench/reguladorPeep.test.ts` | BM-RP · regulador de PEEP: caída transitoria bajo demanda, recuperación en régimen › en un escenario con esfuerzo la PEEPe medida se conserva: la traza pre-disparo no se contamina | passed | 53 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · Rrs de la EPOC frente al flujo (VAL-13, Tantucci 1991) › sin el tubo, con K2 = 1 la Rrs tiene un mínimo interior dentro de la tolerancia de Tantucci (0,64–2,56 L/s) | passed | 1 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · Rrs de la EPOC frente al flujo (VAL-13, Tantucci 1991) › la ventana de K2 que da el mínimo en tolerancia con el tejido de CC-08 es ≈ 0,6–1,5 | passed | 0 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · Rrs de la EPOC frente al flujo (VAL-13, Tantucci 1991) › con el tubo 7,5 del caso (K2 6) no hay mínimo interior con ningún K2 del paciente: la comparación es sin tubo | passed | 0 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · Rrs de la EPOC frente al flujo (VAL-13, Tantucci 1991) › con V̇ref 0,5 la Rrs a 0,5 L/s apenas cambia (≤ 0,3 cmH₂O·s/L) y a 1,6 L/s sube ≈ K2·(1,6 − 0,5) | passed | 0 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · Ppico − P2 en VC a flujo constante › EPOC: a 0,5 L/s igual que hoy (±0,2) y a 1 L/s ≈ K2·(1 − 0,5)·1 = 0,5 cmH₂O más | passed | 0 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · Ppico − P2 en VC a flujo constante › Rmax con el tubo: EPOC 18–24 y sano 12–17 cmH₂O·s/L, la EPOC por encima del sano a los dos flujos | passed | 1 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · ciclado del soporte en el obstructivo (VAL-03b, Tassaux 2002) › el banco mide el ciclado en las 20 condiciones | passed | 0 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · ciclado del soporte en el obstructivo (VAL-03b, Tassaux 2002) › con K2 = 1 el ciclado del obstructivo apenas cambia: sigue sin ser tardío de media (VAL-03b no mejora) | passed | 0 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › CC-08 (soporte, tubo): con K2 del paciente 0 la traza es idéntica paso a paso a la del motor de hoy | passed | 167 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › SC-16 (VC, limitación al flujo): con K2 del paciente 0 la traza es idéntica paso a paso a la del motor de hoy | passed | 237 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › SC-03 (VC, lineal: solución cerrada del nodo): con K2 del paciente 0 la traza es idéntica paso a paso a la del motor de hoy | passed | 104 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › SC-19 (soporte, lineal): con K2 del paciente 0 la traza es idéntica paso a paso a la del motor de hoy | passed | 149 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › CC-08 con K2 = 1: el flujo inspiratorio del soporte no añade oscilaciones | passed | 149 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › K2 = 1, presión control 15, rampa 0, pasiva: el paso de 4 ms da las mismas respiraciones que el de 1 ms (VT ± 1 %, Ti ± 8 ms) | passed | 507 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › K2 = 1, soporte 12, rampa 0, esfuerzo regular: el paso de 4 ms da las mismas respiraciones que el de 1 ms (VT ± 1 %, Ti ± 8 ms) | passed | 617 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › en el cruce por flujo cero (oclusión y cambio de fase) la Pva no salta: K2·/V̇/·V̇ se anula con el flujo | passed | 122 |
| `bench/resistenciaFlujo.test.ts` | BM-RF · estabilidad, identidad con K2 = 0 y coste › coste: K2 del paciente no añade bisecciones donde ya había un término no lineal; en las ramas lineales, sí | passed | 690 |
| `bench/retardoDisparo.test.ts` | BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado › BM-RD · instrumentos: todos los esfuerzos del banco de Tassaux disparan y la respuesta es TRIGGER_DELAY_S en todos | passed | 3 |
| `bench/retardoDisparo.test.ts` | BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado › BM-RD · (a) Garnier y Thille miden lo mismo que VAL-01; la definición de Marjanovic acorta la cifra, no la alarga | passed | 1060 |
| `bench/retardoDisparo.test.ts` | BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado › BM-RD · (b) con 65 ms el ID de Garnier cae dentro con las tres formas y el de Thille queda en la media de los trece | passed | 1 |
| `bench/retardoDisparo.test.ts` | BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado › BM-RD · (b) componentes: ΔT y PD a la vez dentro de los de los trece con la rampa y el cuarto de seno; con (1 − cos)/2, los dos fuera | passed | 0 |
| `bench/retardoDisparo.test.ts` | BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado › BM-RD · sensibilidad al umbral de disparo (subida (1 − cos)/2): el ID crece con el umbral y queda en el rango de 1 a 2 L/min | passed | 0 |
| `bench/retardoDisparo.test.ts` | BM-RD · retardo inspiratorio del soporte en cada banco, hipótesis por separado › BM-RD · (c) en el banco de Marjanovic la caída de la Pva es la de los seis equipos y el DI sigue por debajo del R860, también con la rampa de fábrica | passed | 210 |
| `bench/transpulmonar.test.ts` | BM-PL-01 · funciones puras › Pes = pesOffset + V/Ccw − Pmus; Palv = Pel − Pmus; PL = Palv − Pes | passed | 2 |
| `bench/transpulmonar.test.ts` | BM-PL-01 · funciones puras › la pared es un solo parámetro: el de la circulación, con el adulto por omisión | passed | 0 |
| `bench/transpulmonar.test.ts` | BM-PL-02 · VC pasiva: ΔPL = ΔP·(1 − Crs/Ccw) › banco lineal, Crs 50 y Ccw 200 mL/cmH₂O: error < 1e-9 | passed | 38 |
| `bench/transpulmonar.test.ts` | BM-PL-02 · VC pasiva: ΔPL = ΔP·(1 − Crs/Ccw) › banco lineal, Crs 50 y Ccw 100 mL/cmH₂O: error < 1e-9 | passed | 32 |
| `bench/transpulmonar.test.ts` | BM-PL-02 · VC pasiva: ΔPL = ΔP·(1 − Crs/Ccw) › banco lineal, Crs 50 y Ccw 67 mL/cmH₂O: error < 1e-9 | passed | 36 |
| `bench/transpulmonar.test.ts` | BM-PL-03 · CC-03 con VT 600: la misma Pplat, otra PL según la pared › Ccw 200 mL/cmH₂O: ΔPL = ΔP·(1 − Cstat/Ccw) y PL,plat = Pplat·(1 − Cstat/Ccw) | passed | 0 |
| `bench/transpulmonar.test.ts` | BM-PL-03 · CC-03 con VT 600: la misma Pplat, otra PL según la pared › Ccw 67 mL/cmH₂O: ΔPL = ΔP·(1 − Cstat/Ccw) y PL,plat = Pplat·(1 − Cstat/Ccw) | passed | 0 |
| `bench/transpulmonar.test.ts` | BM-PL-03 · CC-03 con VT 600: la misma Pplat, otra PL según la pared › la Pplat y la ΔP no cambian con la pared; la PL sí: ≈ 29 con la pared normal y ≈ 20 con la rígida | passed | 0 |
| `bench/transpulmonar.test.ts` | BM-PL-04 · PS con esfuerzo: el pulmón ve más que la vía aérea (P-SILI) › Pmus 20 ocluida y PS 5: ΔPL > ΔPva, y la Pes baja con el músculo | passed | 109 |
| `bench/transpulmonar.test.ts` | BM-PL-05 · sin músculo, la Pes sólo sigue al volumen y al latido › Pes − (pesOffset + V/Ccw) es exactamente −latido en cada paso de la VC pasiva | passed | 74 |
| `bench/transpulmonar.test.ts` | BM-PL-05 · sin músculo, la Pes sólo sigue al volumen y al latido › en una oclusión espiratoria larga, sin latido: la Pes no se mueve salvo el latido | passed | 55 |
| `bench/transpulmonar.test.ts` | BM-PL-05 · sin músculo, la Pes sólo sigue al volumen y al latido › en una oclusión espiratoria larga, con latido: la Pes no se mueve salvo el latido | passed | 48 |
| `bench/transpulmonar.test.ts` | BM-PL-06 · la transmisión pleural de la circulación no cambia › CC-04 con la pared por omisión: GC 5.14532755179 L/min | passed | 175 |
| `bench/transpulmonar.test.ts` | BM-PL-06 · la transmisión pleural de la circulación no cambia › CC-04 con pared rígida: GC 4.47329360669 L/min | passed | 172 |
| `bench/transpulmonar.test.ts` | BM-PL-06 · la transmisión pleural de la circulación no cambia › endurecer la pared con una orden mueve a la vez la Pes y la transmisión pleural | passed | 6 |
| `bench/transpulmonar.test.ts` | BM-PL-07 · la PL no se publica cuando la oclusión no separa pulmón y pared › bloqueo espiratorio válido con músculo: la PEEPtot del equipo sí, la PL,ee no (esfuerzoDuranteBloqueo) | passed | 21 |
| `bench/transpulmonar.test.ts` | BM-PL-07 · la PL no se publica cuando la oclusión no separa pulmón y pared › bloqueo inspiratorio válido con músculo: la Pplat sí, la PL de meseta y la ΔPL no (esfuerzoDuranteBloqueo) | passed | 25 |
| `bench/transpulmonar.test.ts` | BM-PL-07 · la PL no se publica cuando la oclusión no separa pulmón y pared › con una pared tan distensible como el sistema entero: paredFueraDelModelo | passed | 18 |
| `bench/transpulmonar.test.ts` | BM-PL-08 · VC disparada por el paciente: la referencia de la Pes es la del músculo relajado › Pmus 4, oclusión pasiva de una respiración asistida: ΔPL = ΔP·(1 − Crs/Ccw) | passed | 77 |
| `bench/transpulmonar.test.ts` | BM-PL-08 · VC disparada por el paciente: la referencia de la Pes es la del músculo relajado › Pmus 8, oclusión pasiva de una respiración asistida: ΔPL = ΔP·(1 − Crs/Ccw) | passed | 74 |
| `bench/transpulmonar.test.ts` | BM-PL-09 · PL,ee + ΔPL es la PL de meseta directa; la de cociente de elastancias es otra cifra › CC-03, VT 600, Ccw 200: identidad exacta y la curva coincide con la directa | passed | 58 |
| `bench/transpulmonar.test.ts` | BM-PL-09 · PL,ee + ΔPL es la PL de meseta directa; la de cociente de elastancias es otra cifra › CC-03, VT 600, Ccw 67: identidad exacta y la curva coincide con la directa | passed | 58 |
| `bench/transpulmonar.test.ts` | BM-PL-09 · PL,ee + ΔPL es la PL de meseta directa; la de cociente de elastancias es otra cifra › CC-03, VT 600, Ccw 200: la media de 24 bloqueos es la de los textos, 11.6 · 19.7 · 31.3 · 29 | passed | 2120 |
| `bench/transpulmonar.test.ts` | BM-PL-09 · PL,ee + ΔPL es la PL de meseta directa; la de cociente de elastancias es otra cifra › CC-03, VT 600, Ccw 67: la media de 24 bloqueos es la de los textos, 7.5 · 13.8 · 21.3 · 20.3 | passed | 2088 |
| `bench/transpulmonar.test.ts` | BM-PL-10 · con una pared más distensible que el sistema, la curva no publica un pulmón imposible › Crs 50, Ccw 30: Pes y PL son NaN en el cuadro y en el anillo; la PL,ee tampoco se publica | passed | 17 |
| `bench/transpulmonar.test.ts` | BM-PL-10 · con una pared más distensible que el sistema, la curva no publica un pulmón imposible › Crs 50, Ccw 50: Pes y PL son NaN en el cuadro y en el anillo; la PL,ee tampoco se publica | passed | 17 |
| `bench/transpulmonar.test.ts` | BM-PL-10 · con una pared más distensible que el sistema, la curva no publica un pulmón imposible › en el límite de dentro (Crs/Ccw < 0,9) la PL sube con el volumen en toda la respiración | passed | 36 |
| `bench/viscoelasticoReferencia.test.ts` | BM-VE · preset sano de viscoelasticidad en una oclusión de 3 s › P1 − P2 queda en 0,8–2,5 cmH₂O y P2 ≈ P0 + VT/Crs | passed | 98 |
| `bench/viscoelasticoReferencia.test.ts` | BM-VE · preset sano de viscoelasticidad en una oclusión de 3 s › con el preset SDRA la diferencia P1 − P2 es más del doble que la sana | passed | 87 |
| `bench/viscoelasticoReferencia.test.ts` | BM-VE · preset TET 7,0 mm (K₂ 9,2) › a 0,5 L/s la presión pico sube ≈ K₂·Q² = 2,3 ± 0,4 cmH₂O respecto a K₂ 0 | passed | 41 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-01 · el banco mide el retardo en las 12 condiciones con cada forma de la subida (validez de las comparaciones de abajo) | passed | 3 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-01 · retardo inspiratorio medio dentro del rango de los trece equipos (75–149 ms) con las tres formas de la subida | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-01 · guarda por forma: (1 − cos)/2 100–120 ms, rampa 76–90, cuarto de seno 78–95 | passed | 2 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-01 · guarda de los componentes: con la rampa y el cuarto de seno, ΔT y PD dentro de los de los trece; con (1 − cos)/2, los dos fuera | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-15 · el banco de Marjanovic dispara todos los esfuerzos con las dos formas (validez de la comparación) | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-15 · la Pva cae antes de presurizar como en los seis equipos (1,2–2,4 cmH₂O), con las dos formas | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-15 · guarda: en el pulmón normal, DI 74–96 ms y DT 66–84 ms con las dos formas | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-15 · retardo inspiratorio del R860 en el pulmón normal (DI ≈ 148 ± 20 ms), con alguna de las dos formas | passed | 7 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-02 · presurización a 300 y 500 ms dentro del rango de los equipos de UCI (35–75 % y 50–85 % del ideal) | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-03 · el banco mide el ciclado en las 20 condiciones de cada pulmón (validez de la comparación) | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-03 · ciclado precoz en el restrictivo en todas las condiciones del protocolo | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-03 · guarda: en el obstructivo el retraso medio está entre +0,04 y +0,15 s | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · disparo y presurización (bancos de pulmón activo) › VAL-03 · ciclado tardío en el obstructivo: de media y en la mayoría de las condiciones | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Tassaux 2005) › VAL-04 · retraso del ciclado: 1,26 ± 0,72 s con el 10 % y 0,25 ± 0,18 s con el 70 % | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Tassaux 2005) › VAL-05 · esfuerzos sin disparo: 9 ± 5 /min con el 10 % y 2 ± 3 /min con el 70 % | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Tassaux 2005) › VAL-06 · PEEP intrínseca dinámica: 6,5 ± 2,2 con el 10 % y 4,8 ± 1,9 cmH₂O con el 70 % | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Tassaux 2005) › VAL-07 · guarda, candidata soporte 18: PTP de disparo 2,1 ± 0,7 con el 10 % y 0,9 ± 0,8 cmH₂O·s con el 70 %, en ±2 DE | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Tassaux 2005) › VAL-07 · guarda, candidata soporte 12: el PTP de disparo del 10 % queda entre 0,5 y 0,68 cmH₂O·s, bajo ±2 DE | passed | 1058 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Tassaux 2005) › VAL-04…06 · con soporte 12 las seis cifras siguen en ±2 DE | passed | 1929 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Chiumello 2007) › VAL-08/09 · condiciones: la PaCO₂ del modelo queda en ±2 DE de la de los pacientes (53 ± 19 mmHg) en las cuatro | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Chiumello 2007) › VAL-08/09 · guarda: con soporte 5 la PaCO₂ está entre 70 y 82 mmHg, sobre la media publicada | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Chiumello 2007) › VAL-08 · retraso del ciclado (fin del flujo − Pes mínima) en ±2 DE en las cuatro condiciones, y baja del 5 al 40 % | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Chiumello 2007) › VAL-08 · guarda: con soporte 15 y 5 % el retraso del modelo está entre 0,8 y 1,1 s (publicado, 0,93 ± 0,5) | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Chiumello 2007) › VAL-09 · PEEPi dinámica dentro de ±2 DE en las cuatro condiciones, y baja del 5 al 40 % con soporte 5 | passed | 0 |
| `validacion/disparoCiclado.test.ts` | VAL · ciclado en la EPOC (Chiumello 2007) › VAL-09 · con soporte 15 la PEEPi dinámica baja del 5 al 40 %, como en los pacientes (guarda: entre 1,6 y 2,5 cmH₂O) | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · atrapamiento con frecuencia alta en el SDRA (Richard 2002) › VAL-10 · condiciones del estudio: meseta 23 ± 4 y PEEP total 13 ± 3 cmH₂O con las dos frecuencias | passed | 1 |
| `validacion/mecanica.test.ts` | VAL · atrapamiento con frecuencia alta en el SDRA (Richard 2002) › VAL-10 · PEEP intrínseca: 1,3 ± 0,4 con FR 17 y 3,9 ± 1,1 cmH₂O con FR 30 | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · atrapamiento con frecuencia alta en el SDRA (Richard 2002) › VAL-11 · volumen atrapado: 70 ± 43 mL con FR 17 y 244 ± 127 mL con FR 30 | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · resistencia por oclusión a flujo constante › VAL-12 · resistencia adicional ΔRrs: 3,08 ± 1,9 en el SDRA (CC-03) y 1,66 ± 0,77 en el sano (CC-05) | passed | 203 |
| `validacion/mecanica.test.ts` | VAL · resistencia por oclusión a flujo constante › VAL-13 · el banco mide la Rrs en todos los flujos (validez de la comparación de abajo) | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · resistencia por oclusión a flujo constante › VAL-13 · guarda, candidata con el tubo: la Rrs de la EPOC es mínima con un flujo de 0,64–2,56 L/s (1,28 de media) al inflar 0,5 L | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · resistencia por oclusión a flujo constante › VAL-13 · guarda, candidata sin el tubo: la Rrs baja en todo el rango medible, hasta 1,6 L/s | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · vaciamiento por tramos en el SDRA (Kondili 2002) › VAL-14 · con PEEP 0 la τe(rs) sube 52 ± 31 % y la Rrs 46 ± 36 % del primer tramo al último | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · vaciamiento por tramos en el SDRA (Kondili 2002) › VAL-14 · el banco mide los cinco tramos con PEEP 0 y con PEEP 15 (validez de la comparación de abajo) | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · vaciamiento por tramos en el SDRA (Kondili 2002) › VAL-14 · con PEEP 15 la Rrs sube menos del primer tramo al último y cada tramo se vacía más deprisa | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · vaciamiento por tramos en el SDRA (Kondili 2002) › VAL-14 · guarda: con PEEP 15 la τe(rs) sube entre el 125 y el 235 % del primer tramo al último | passed | 0 |
| `validacion/mecanica.test.ts` | VAL · vaciamiento por tramos en el SDRA (Kondili 2002) › VAL-14 · con PEEP 15 la τe(rs) se vuelve más uniforme entre tramos que con PEEP 0 | passed | 3 |
| `validacion/mecanica.test.ts` | VAL · resistencia espiratoria de la EPOC (Kondili 2011) › VAL-16 · CC-02: R espiratoria 42,7 ± 17,8 cmH₂O·s/L y τ 2,51 ± 1,2 s, media de los cinco tramos | passed | 188 |
| `validacion/mecanica.test.ts` | VAL · resistencia espiratoria de la EPOC (Kondili 2011) › VAL-16 · CC-08: R espiratoria 42,7 ± 17,8 cmH₂O·s/L y τ 2,51 ± 1,2 s, media de los cinco tramos | passed | 177 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › ppeakLow: 30 dispara (high); 10 resuelve | passed | 52 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › vteLow: 0.6 dispara (medium); 0.4 resuelve | passed | 42 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › vteHigh: 0.4 dispara (medium); 0.6 resuelve | passed | 30 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › mveLow: 10 dispara (high); 5 resuelve | passed | 48 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › mveHigh: 5 dispara (high); 10 resuelve | passed | 45 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › rrLow: 20 dispara (high); 10 resuelve | passed | 45 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › rrHigh: 10 dispara (medium); 20 resuelve | passed | 45 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › peepeLow: 8 dispara (high); 3 resuelve | passed | 27 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › peepeHigh: 5 dispara (medium); 20 resuelve | passed | 27 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › fio2Low: 0.3 dispara (high); 0.18 resuelve | passed | 25 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › fio2High: 0.24 dispara (high); 0.99 resuelve | passed | 27 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › Pmáx: bajar el techo por debajo de la presión alcanzada activa la alarma alta y termina la inspiración | passed | 22 |
| `unit/alarmLimits.test.ts` | ALM-10 · cada límite de alarma dispara en su escenario bajo/alto y se resuelve › los límites configurados se conservan al cargar otro escenario | passed | 41 |
| `unit/alarmLimits.test.ts` | ALM-11 · el audio suena según prioridad › alta: ráfaga de 10 tonos; media: 3; sin alarma: nada; vuelve a sonar tras la cadencia | passed | 0 |
| `unit/alarmLimits.test.ts` | ALM-URM-AUDIO · sonido de alarma como el equipo › suena la de más prioridad que se ve; las filtradas no suenan | passed | 0 |
| `unit/alarmLimits.test.ts` | ALM-URM-AUDIO · sonido de alarma como el equipo › una alta sin resolver ni reconocer pasa a alerta a los 30 s: más tono y más volumen | passed | 0 |
| `unit/alarmLimits.test.ts` | ALM-URM-AUDIO · sonido de alarma como el equipo › la pausa de audio calla todo menos la desconexión | passed | 0 |
| `unit/alarmLimits.test.ts` | ALM-URM-AUDIO · sonido de alarma como el equipo › la baja suena una vez y no se repite; alta y media se repiten | passed | 0 |
| `unit/alarms.test.ts` | ALM · estados separados (activa, reconocida, resuelta, audio) › ALM-02: reconocer una alarma cuya condición persiste: sigue activa | passed | 30 |
| `unit/alarms.test.ts` | ALM · estados separados (activa, reconocida, resuelta, audio) › ALM-03: resolver sin reconocer deja estado pendiente (banda gris) distinguible de activa | passed | 31 |
| `unit/alarms.test.ts` | ALM · estados separados (activa, reconocida, resuelta, audio) › ALM-07: límite Off no es cero; dato ausente no genera alarma ni valor normal | passed | 0 |
| `unit/alarms.test.ts` | ALM · estados separados (activa, reconocida, resuelta, audio) › ALM-05/06: la alarma Pmáx se traza al valor bruto; varias alarmas concurrentes conservan todas las condiciones | passed | 13 |
| `unit/alarms.test.ts` | ALM · estados separados (activa, reconocida, resuelta, audio) › FiO2: límites sobre el sensor con retardo; sesgo del instructor separa objetivo y medición (SC-12) | passed | 98 |
| `unit/alarms.test.ts` | ALM-URM · el sistema de alarmas se comporta como el del manual › filtros: con el paciente desconectado, las de volumen y FR salen de la lista y la banda sólo cuenta la desconexión | passed | 54 |
| `unit/alarms.test.ts` | ALM-URM · el sistema de alarmas se comporta como el del manual › Ppico alta retira Ppico baja: el motor de alarmas lo aplica en la lista y en la banda | passed | 0 |
| `unit/alarms.test.ts` | ALM-URM · el sistema de alarmas se comporta como el del manual › tras un bloqueo, VMesp bajo y FR baja esperan 60 s aunque la condición se cumpla | passed | 99 |
| `unit/alarms.test.ts` | ALM-URM · el sistema de alarmas se comporta como el del manual › las alarmas de FiO2 esperan 60 s tras cambiar la FiO2: el sensor tarda en seguir al mezclador | passed | 97 |
| `unit/alarms.test.ts` | ALM-URM · el sistema de alarmas se comporta como el del manual › al pasar de espera a ventilar, VTesp bajo espera 60 s y la desconexión 10 | passed | 89 |
| `unit/alarms.test.ts` | ALM-URM · el sistema de alarmas se comporta como el del manual › la apnea no se habilita durante un bloqueo | passed | 0 |
| `unit/alarms.test.ts` | ALM-PLIMIT · Plimit alcanzada y VT no entregado › Plimit alcanzada salta en la primera respiración recortada; VT no entregado espera seis seguidas | passed | 45 |
| `unit/alarms.test.ts` | ALM-PLIMIT · Plimit alcanzada y VT no entregado › un VT corto por menos del 20 % no cuenta; en presión control no se evalúa | passed | 95 |
| `unit/alarms.test.ts` | ALM-PLIMIT · Plimit alcanzada y VT no entregado › la pausa de audio las rebaja a prioridad baja hasta que se resuelven; las demás conservan la suya | passed | 53 |
| `unit/asynchrony.test.ts` | ASI-01 · doble disparo con Ti neural mayor que el mecánico › el esfuerzo que sobrevive al ciclado dispara una segunda respiración en cuanto pasa el periodo refractario | passed | 77 |
| `unit/asynchrony.test.ts` | ASI-01 · doble disparo con Ti neural mayor que el mecánico › la respiración apilada entra sobre un pulmón sin vaciar: más volumen y más presión | passed | 56 |
| `unit/asynchrony.test.ts` | ASI-01 · doble disparo con Ti neural mayor que el mecánico › el apilamiento genera atrapamiento por sí solo: sin obstrucción ninguna, la PEEP intrínseca sube | passed | 552 |
| `unit/asynchrony.test.ts` | ASI-01 · doble disparo con Ti neural mayor que el mecánico › sin control asistido el mismo esfuerzo no dispara nada: el ciclado sigue siendo por tiempo | passed | 61 |
| `unit/asynchrony.test.ts` | ASI-02 · esfuerzos inefectivos cuando aparece auto-PEEP › el mismo esfuerzo deja de disparar al subir la resistencia espiratoria, porque antes debe vencer la PEEP intrínseca | passed | 344 |
| `unit/asynchrony.test.ts` | ASI-02 · esfuerzos inefectivos cuando aparece auto-PEEP › el esfuerzo inefectivo deja su huella en la curva de flujo: el vaciamiento deja de ser monótono | passed | 109 |
| `unit/asynchrony.test.ts` | ASI-02 · esfuerzos inefectivos cuando aparece auto-PEEP › la Pva se deforma durante un esfuerzo inefectivo y el regulador la recupera antes del siguiente ciclo | passed | 288 |
| `unit/asynchrony.test.ts` | ASI-02 · esfuerzos inefectivos cuando aparece auto-PEEP › sin esfuerzo la vía es la de siempre: la Pva espiratoria se queda en PEEP | passed | 162 |
| `unit/atajosMenuCurvas.test.ts` | ATA · los atajos de letra funcionan con el foco en un botón; Espacio no, y nada al escribir | passed | 65 |
| `unit/atajosMenuCurvas.test.ts` | MEN · el menú «…» se recorre con flechas, Inicio y Fin | passed | 36 |
| `unit/atajosMenuCurvas.test.ts` | CUR · cinta y cursores sólo donde hay curvas congeladas | passed | 30 |
| `unit/atajosMenuCurvas.test.ts` | CUR · quitar la comparación impide que vuelva sola al cambiar el paciente; sin ayudas el botón dice por qué | passed | 66 |
| `unit/boundaries.test.ts` | setAlarmLimits se valida como cualquier ajuste › rechaza texto, NaN, negativos, claves desconocidas, null y bajo ≥ alto; acepta Off y valores en rejilla | passed | 18 |
| `unit/boundaries.test.ts` | setAlarmLimits se valida como cualquier ajuste › increaseO2Start con delta negativo, NaN o > 100 % se rechaza; setSpeed no numérico se ignora | passed | 38 |
| `unit/boundaries.test.ts` | importación acotada › rechaza finalSimTimeMs enorme, negativo o textual, breaths ausente y comandos sin carga útil | passed | 9 |
| `unit/boundaries.test.ts` | cliente del motor: fallo del Worker no es silencioso › si el Worker nunca saluda, degrada al modo en página, avisa y sigue funcionando | passed | 74 |
| `unit/boundaries.test.ts` | cliente del motor: la sesión reiniciada tras caer el Worker es una sesión nueva › el respaldo en página publica otra generación, aunque sólo rehaga el init | passed | 41 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › con Pmus ≈ 0 sólo dibuja Pva y anota que coincide con la presión total | passed | 2 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › con Pmus negativa el eje X incluye el cero con margen negativo | passed | 0 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › con Pva negativa aunque la presión total sea positiva el eje X incluye negativos | passed | 0 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › con volumen negativo el eje Y incluye el cero con margen negativo | passed | 0 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › el esfuerzo se evalúa por ciclo: ciclo pasado pasivo + actual activo no dice «Sin esfuerzo» | passed | 0 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › el pie va bajo los números del eje, sin pisarlos, y los dos ejes dicen su unidad | passed | 1 |
| `unit/bucleDocente.test.ts` | BLD · bucle docente con presión muscular › no lanza con una traza vacía | passed | 1 |
| `unit/bucles.test.ts` | arrowIndices · flechas de sentido del bucle › devuelve tres posiciones repartidas por el ciclo | passed | 2 |
| `unit/bucles.test.ts` | arrowIndices · flechas de sentido del bucle › con menos de 8 muestras no dibuja flechas | passed | 0 |
| `unit/bucles.test.ts` | BUC-01 · el bucle sólo dibuja señal › sin recta de cierre con la respiración en curso, ni diagonal desde el volumen del ciclo anterior | passed | 4 |
| `unit/bucles.test.ts` | BUC-01 · el bucle sólo dibuja señal › se apoya en 0; si el volumen baja de verdad, el eje llega hasta él y la traza no se recorta | passed | 2 |
| `unit/bucles.test.ts` | la barra de presión rotula cada marca con su valor exacto (80 en tercios decía 27 y 53) | passed | 1 |
| `unit/captura.test.ts` | CAP-01 · la captura exportada dice lo mismo que el monitor › SC-09 en alarma alta: prioridad arriba, mensaje del alumno debajo y Ppico con borde rojo | passed | 50 |
| `unit/captura.test.ts` | CAP-01 · la captura exportada dice lo mismo que el monitor › sin alarmas: «Sin alarmas», ningún borde de prioridad, y la línea de fuga con su cifra | passed | 231 |
| `unit/captura.test.ts` | CAP-01 · la captura exportada dice lo mismo que el monitor › en modo examen, las cifras que la pantalla tapa salen con «?» | passed | 27 |
| `unit/capturas.test.ts` | VR-02 · las referencias de la regresión visual corresponden al spec › el spec declara estados y algunos también en el teléfono | passed | 1 |
| `unit/capturas.test.ts` | VR-02 · las referencias de la regresión visual corresponden al spec › macOS: las referencias son exactamente las del spec | passed | 1 |
| `unit/capturas.test.ts` | VR-02 · las referencias de la regresión visual corresponden al spec › Linux: no hay referencias huérfanas | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-00 · formato › cada caso declara tema, viñeta, pregunta, criterios con pruebas existentes y referencias verificadas | passed | 14 |
| `unit/casosClinicos.test.ts` | CAS-00 · formato › los casos no tienen lección guiada: se evalúan al entregar | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-01 · presión pico alta por resistencia › la mecánica produce la viñeta: Ppico ≈ 29 con Pplat normal (≈ 15) | passed | 227 |
| `unit/casosClinicos.test.ts` | CAS-01 · presión pico alta por resistencia › sin medir la meseta no se resuelve, aunque la respuesta sea correcta | passed | 155 |
| `unit/casosClinicos.test.ts` | CAS-01 · presión pico alta por resistencia › midiendo y respondiendo bien se resuelve; con otra respuesta, no | passed | 169 |
| `unit/casosClinicos.test.ts` | CAS-01 · presión pico alta por resistencia › un bloqueo anterior al último ajuste ya no cuenta | passed | 233 |
| `unit/casosClinicos.test.ts` | CAS-02 · progreso › cuenta los intentos y un caso resuelto no vuelve a «intentado» | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-02 · progreso › resolverlo tras ver la solución es «resuelto con ayuda»; verla después no quita lo resuelto sin ayuda | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-02 · progreso › en un diagnóstico, acertar después de que se juzgara mala la respuesta es «resuelto con ayuda» | passed | 2 |
| `unit/casosClinicos.test.ts` | CAS-02 · progreso › «Mostrar valores» cuenta como ayuda: resolverlo después es «resuelto con ayuda» | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-02 · progreso › lee el formato anterior (entregar revelaba la solución) y descarta lo que no entiende | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada criterio tiene una pista que no da la cifra de la solución › los once casos, con una pista por criterio (y por respuesta en los de diagnóstico) | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada criterio tiene una pista que no da la cifra de la solución › ninguna pista contiene una cifra de la solución ni de sus alternativas | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada criterio tiene una pista que no da la cifra de la solución › evaluar devuelve la pista de cada criterio y no toca el progreso ni el caso | passed | 293 |
| `unit/casosClinicos.test.ts` | CAS-ESP · entre dos comprobaciones hay una espera corta de tiempo simulado › hasta 5 s simulados tras la última comprobación no se puede volver a comprobar | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-02 · EPOC: atrapamiento › la viñeta: PEEP intrínseca ≈ 8 y pH de equilibrio ≈ 7,49 (hipocapnia aguda tamponada); no se resuelve sin tocar nada | passed | 1728 |
| `unit/casosClinicos.test.ts` | CAS-02 · EPOC: atrapamiento › recién abierto, el pH de equilibrio espera: no se da por bueno el de las primeras respiraciones | passed | 2921 |
| `unit/casosClinicos.test.ts` | CAS-02 · EPOC: atrapamiento › FR 12 e I:E 1:4 lo resuelve; alargar sólo el I:E o bajar el VT, no | passed | 9065 |
| `unit/casosClinicos.test.ts` | CAS-02 · EPOC: atrapamiento › sin ventilar menos no se resuelve: quitar la PEEP baja la total a ≈ 10, pero la intrínseca sube y el pH sigue en 7,49 | passed | 17109 |
| `unit/casosClinicos.test.ts` | CAS-02b · EPOC con limitación al flujo: la PEEP externa hasta la presión crítica no infla › bajo la presión crítica (6) la PEEP externa casi no infla (Ranieri 1993): con la frecuencia corregida, 7,3 sin ella y 8,0 con 5; por encima se suma | passed | 9381 |
| `unit/casosClinicos.test.ts` | CAS-03 · SDRA: VT protector › la viñeta: con VT 600 la meseta pasa el codo superior (Pplat ≈ 33, ΔP ≈ 23) y el pH es 7,40 | passed | 246 |
| `unit/casosClinicos.test.ts` | CAS-03 · SDRA: VT protector › 6 mL/kg todavía deja la presión motriz en 15 o más (Terragni); 400 mL con FR 28 lo resuelve; sin subir la FR, acidosis | passed | 1808 |
| `unit/casosClinicos.test.ts` | CAS-03 · SDRA: VT protector › curva no lineal: la Cstat cae al subir el VT o la PEEP, y la PEEP alta sube la presión motriz (Roupie, Grasso) | passed | 3585 |
| `unit/casosClinicos.test.ts` | CAS-03 · SDRA: VT protector › el índice de estrés sube con el VT y con la PEEP, y con el latido se lee igual que sin él | passed | 3506 |
| `unit/casosClinicos.test.ts` | CAS-04 · PEEP decremental › medir, abrir con PEEP 20 y volver a 11 lo resuelve; sin abrir, no | passed | 3838 |
| `unit/casosClinicos.test.ts` | CAS-04 · PEEP decremental › el bloqueo que cierra la solución baja la DO₂ un momento: la línea espera, no dice que esté mal | passed | 4929 |
| `unit/casosClinicos.test.ts` | CAS-05 · hipercapnia › la viñeta: PaCO₂ 87 y pH 7,14 de equilibrio (con el bicarbonato de la hipercapnia aguda) | passed | 349 |
| `unit/casosClinicos.test.ts` | CAS-05 · hipercapnia › VT 500 con FR 14 o VT 400 con FR 22 lo resuelven; FR 18 sola no basta; VT 600 se pasa de 8 mL/kg | passed | 2149 |
| `unit/casosClinicos.test.ts` | CAS-06 · esfuerzos inefectivos › como en Thille: con soporte 20 cerca de la mitad de los esfuerzos no dispara con VT ≈ 10 mL/kg; con 13 disparan todos con ≈ 6 | passed | 5260 |
| `unit/casosClinicos.test.ts` | CAS-06 · esfuerzos inefectivos › bajar de más: a los tres minutos hace más fuerza y el VT ya pasa de 5 mL/kg, pero la acidemia lo suspende (E-151) | passed | 3147 |
| `unit/casosClinicos.test.ts` | CAS-06 · esfuerzos inefectivos › la ventilación alveolar cambia mucho menos que el VT: con 12–13 queda en su equilibrio de EPOC y con 20 sólo algo más baja | passed | 2513 |
| `unit/casosClinicos.test.ts` | CAS-06 · esfuerzos inefectivos › la solución (soporte 14) aprueba en cualquier instante: el VT se juzga con la media del último minuto | passed | 2123 |
| `unit/casosClinicos.test.ts` | CAS-06 · esfuerzos inefectivos › antes de un minuto tras el último ajuste no se puede juzgar la sincronía: pendiente, no mal | passed | 1215 |
| `unit/casosClinicos.test.ts` | CAS-06 · esfuerzos inefectivos › sin haber tocado nada, la espera pide ajustar: el minuto solo no resuelve el caso | passed | 1008 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › la solución no pasa por «mal» ni parpadea, y un ajuste malo no pasa por «bien» | passed | 3304 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › CC-02 con FR 10 y la PEEP total medida no se resuelve en ningún momento | passed | 2028 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › con el ventilador en espera no llegará ninguna respiración: no se cumple, y no se pide esperar | passed | 2110 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › pasar por la espera no resuelve nada: las siete respiraciones se cuentan desde que se reanuda | passed | 897 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › también se cuentan desde un cambio del paciente | passed | 881 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › al cumplirse dice la cifra y la de ahora | passed | 349 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › fuera de rango dice también adónde va: la PaCO₂ de ahora puede estar de paso por el objetivo | passed | 2731 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › un valor que al redondear parecería dentro del rango lleva un decimal más; sin equilibrio que leer queda la pista | passed | 354 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › en espera no da cifra: la de «equilibrio» crece sin ventilación, y dentro del rango salía «fuera de 35–45» | passed | 438 |
| `unit/casosClinicos.test.ts` | CAS-EQ · un valor de equilibrio no se juzga hasta 7 respiraciones después del ajuste › P/F y DO₂ no dicen su cifra al fallar: la PEEP se buscaría a base de comprobar | passed | 389 |
| `unit/casosClinicos.test.ts` | CAS-07 · autodisparo por fuga › fuga y latido: con 5 L/min sigue el autodisparo, con 6 cesa; con 8 L/min también, pero se insensibiliza de más | passed | 9052 |
| `unit/casosClinicos.test.ts` | CAS-07 · autodisparo por fuga › tras corregir el umbral, los disparos del anterior no dicen «Aún hay autodisparo» | passed | 14443 |
| `unit/casosClinicos.test.ts` | CAS-08 · ciclado tardío › con 5 % el ventilador insufla más de 1 s de más; con 25 % termina con la paciente y disparan todos | passed | 1135 |
| `unit/casosClinicos.test.ts` | CAS-08 · ciclado tardío › el pH se juzga en la sangre, un minuto entero: tras un soporte 5 largo, corregir aprueba cuando la PaCO₂ lleva un minuto baja | passed | 3549 |
| `unit/casosClinicos.test.ts` | CAS-08 · ciclado tardío › bajar el soporte un rato y volver a subirlo, sin tocar el ciclaje, no resuelve el caso | passed | 4033 |
| `unit/casosClinicos.test.ts` | CAS-09 · obesidad mórbida: la meseta no es la del pulmón › la viñeta: Pplat 32–33 con PL de meseta < 20 y PL teleespiratoria < 0 (Pes,ee ≈ 17); sin tocar nada no se resuelve | passed | 669 |
| `unit/casosClinicos.test.ts` | CAS-09 · obesidad mórbida: la meseta no es la del pulmón › la pleura de reposo alta es un parámetro del canal esofágico (Pes de reposo 11; Behazin: 12,5 ± 3,9), no un P0 que mueva el volumen | passed | 178 |
| `unit/casosClinicos.test.ts` | CAS-09 · obesidad mórbida: la meseta no es la del pulmón › subir la PEEP a 22 lo resuelve: PL,ee ≈ +1,5 y PL de meseta ≈ 22,8 (11,7 la directa) con Pplat ≈ 40,5; la mecánica no cambia | passed | 894 |
| `unit/casosClinicos.test.ts` | CAS-09 · obesidad mórbida: la meseta no es la del pulmón › bajar el VT sin tocar la PEEP no lo resuelve: la meseta baja de 30 pero la PL,ee sigue negativa, y sube la PaCO₂ | passed | 862 |
| `unit/casosClinicos.test.ts` | CAS-09 · obesidad mórbida: la meseta no es la del pulmón › subir la PEEP de más no lo resuelve: con 27 la PL de meseta pasa de 25 | passed | 708 |
| `unit/casosClinicos.test.ts` | CAS-09 · obesidad mórbida: la meseta no es la del pulmón › los bloqueos tienen que ser posteriores al último ajuste | passed | 338 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › la viñeta: a PEEP 8, Cstat ≈ 32, presión motriz ≈ 12, PaO₂/FiO₂ ≈ 130 y < 1 cmH₂O de PEEP intrínseca; sin tocar nada no se resuelve | passed | 145 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › la decremental de la solución pasa por un máximo en 12 (≈ 37,3) y vuelve a caer a 10, con el cierre ya empezado | passed | 2276 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › estado estable tras reabrir: con la PEEP del máximo (12) se pierde lo que dos por encima (14) sostiene | passed | 37007 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › la solución (reabrir, fijar 14 y esperar) aprueba; con 13, 15 o 16 también; con 12 no por sí misma; con 18, por el margen | passed | 16146 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › la P/F de equilibrio no se da por buena antes de los tres minutos; si no llega, se dice enseguida | passed | 4460 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › sin volver a abrir, fijar 14 tras titular no lo resuelve: lo cerrado al bajar no se reabre (≈ 73 %, P/F ≈ 158) | passed | 1228 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › sin abrir, la titulación no cuenta; y una decremental que no baja del máximo no lo encuadra | passed | 845 |
| `unit/casosClinicos.test.ts` | CAS-10 · SDRA reclutable: la PEEP por la Cstat máxima de la decremental, y un poco por encima › subiendo la PEEP la Cstat apenas cambia hasta 16; tras abrir, la misma PEEP da hasta un 20 % más; la PEEP cuesta gasto | passed | 2811 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › como en la viñeta: con soporte 18, VT ≈ 11 mL/kg, la PaCO₂ cae, el impulso se apaga y salta el respaldo por apnea | passed | 960 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › la PaCO₂ parte de la habitual, no de un equilibrio con el esfuerzo fijo, y el receptor la ve con retardo | passed | 89 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › desde el respaldo: volver a CPAP/PS con 18 lo repite; con 16 a veces; con 14 o 15 oscila; con 13 o menos respira sin pausas | passed | 7700 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › el vaivén no aprueba: con 14, 15 o 16, ni a 1 min ni a 3 ni en ningún momento de 10 min; con 8 aprueba a los 3 min | passed | 11452 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › un disparo sensible no aprueba: con 1 L/min el latido dispara sin esfuerzo, también con soporte 8 | passed | 18627 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › con soporte 8, cinco minutos después: PaCO₂ ≈ 40, Pmus ≈ 6 cmH₂O y VT ≈ 6,5 mL/kg | passed | 6428 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › bajar el soporte no saca del respaldo: hay que confirmar el modo; ni la frecuencia mínima ni quedarse en él resuelven | passed | 4892 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › el estado de partida aprueba los tres | passed | 8 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › respaldo activo ahora: falla «soporte» | passed | 13 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › otro modo: falla «soporte» | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › una respiración asistida (del respaldo) en la ventana: falla «soporte» | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › una obligatoria en la ventana: falla «soporte» | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › una respiración sin esfuerzo (autodisparo): falla «esfuerzo» y no «disparo» | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › todas sin esfuerzo: fallan «disparo» y «esfuerzo» aunque el equipo las llame espontáneas | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-11 · sobreasistencia en el destete: el soporte apaga el impulso químico (E-140) › cada condición de los criterios cuenta por sí sola › faltan esfuerzos (un 10 % sin respiración): falla «disparo» | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-AUD · los casos de sincronía no se resuelven con atajos › imponer una frecuencia mínima no cuenta como esfuerzos que disparan (CC-06, CC-08) | passed | 2237 |
| `unit/casosClinicos.test.ts` | CAS-AUD · los casos de sincronía no se resuelven con atajos › CC-08: bajar el soporte hasta la acidosis o ciclar antes que la paciente no resuelve el caso | passed | 3989 |
| `unit/casosClinicos.test.ts` | CAS-AUD · los casos de sincronía no se resuelven con atajos › CC-06: soporte alto con ciclado precoz no resuelve el caso | passed | 1302 |
| `unit/casosClinicos.test.ts` | CAS-AUD · los casos de sincronía no se resuelven con atajos › CC-07: apagar el disparo asistido o pasar a CPAP/PS no elimina el autodisparo «a la buena» | passed | 9345 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › cada caso declara pasos, y los de ajuste cambian la programación | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-01: la solución y sus alternativas aprueban todos los criterios | passed | 433 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-02: la solución y sus alternativas aprueban todos los criterios | passed | 1833 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-03: la solución y sus alternativas aprueban todos los criterios | passed | 477 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-04: la solución y sus alternativas aprueban todos los criterios | passed | 808 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-05: la solución y sus alternativas aprueban todos los criterios | passed | 816 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-06: la solución y sus alternativas aprueban todos los criterios | passed | 1547 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-07: la solución y sus alternativas aprueban todos los criterios | passed | 3043 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-08: la solución y sus alternativas aprueban todos los criterios | passed | 902 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-09: la solución y sus alternativas aprueban todos los criterios | passed | 358 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-10: la solución y sus alternativas aprueban todos los criterios | passed | 7173 |
| `unit/casosClinicos.test.ts` | CAS-SOL · la solución que muestra el desarrollo resuelve el caso › CC-11: la solución y sus alternativas aprueban todos los criterios | passed | 2989 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-02, CC-06, CC-07, CC-08, CC-09, CC-10 y CC-11 son mixtos | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-02: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 1335 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-06: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 941 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-07: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 2789 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-08: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 556 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-09: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 217 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-10: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 3369 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › CC-11: con la solución aprueba la respuesta correcta y no aprueba ninguna equivocada | passed | 2098 |
| `unit/casosClinicos.test.ts` | CAS-SOL · en un caso mixto, el ajuste correcto no basta: también hay que nombrar el problema › en un mixto la respuesta se juzga aunque falte el ajuste; en CC-01 (diagnóstico) sólo con lo medido | passed | 596 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › ocho de once casos evalúan el diagnóstico (antes, uno: CC-01) | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-02: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-06: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-07: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-08: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-09: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 3 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-10: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 4 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › CC-11: título, tema, descripción, viñeta y objetivo no nombran el problema | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › el objetivo de CC-06 y CC-08 no dice qué mando tocar | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › mientras no se responde, el diagnóstico queda pendiente; se resuelve al juzgar la respuesta, ver la solución o aprobar | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-DIA · los casos piden nombrar el problema y sus títulos no lo nombran › la mecánica se oculta en examen siempre y en un caso sin resolver hasta «Mostrar valores» o la solución | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-11: más soporte adelanta la apnea; durante ella la Pmus es plana; con 2 L/min el latido dispara al ventilador | passed | 7855 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-02: sin fuga (el VT espirado es el inspirado) y la PEEP de 5 queda bajo la presión crítica | passed | 329 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-06: el ventilador cuenta menos respiraciones que esfuerzos (no hay doble disparo) y el VT pasa de 8 mL/kg | passed | 732 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-08: el ventilador cuenta menos respiraciones que sus esfuerzos (la viñeta) y la insuflación dura más que su esfuerzo | passed | 655 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-09: la PL teleespiratoria es negativa con la programación inicial; sin PEEP intrínseca que sume a la meseta; con PEEP 10 se hunde más (≈ −5); y la mecánica no cambia con la PEEP (no hay cierre ni reclutamiento) | passed | 1338 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-10: tras abrir, la Cstat a PEEP 24 cae a ≈ 24 (la sobredistensión está arriba) y la de PEEP 8 es mayor que antes; la PEEP intrínseca es < 1 | passed | 839 |
| `unit/casosClinicos.test.ts` | CAS-OPC · lo que dicen las opciones de los mixtos es cierto en el modelo › CC-07: las respiraciones de más no las pide nadie (sin esfuerzo en el modelo) y la fuga supera el umbral | passed | 827 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › la explicación, un párrafo por bloque separado por una línea en blanco, siempre como texto | passed | 78 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › el renglón no parte un signo de su cifra ni una cifra de su unidad | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › CC-05: inicio, tu entrega, la solución y la otra válida, con los pasos en orden | passed | 19 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › CC-02: la auto-PEEP y cómo medirla se ven desde el inicio, con su esquema; la solución sólo al entregar | passed | 96 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › «Lo que el modelo sabía» dice la variable que enseña el caso, con coma decimal | passed | 442 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › CC-09 enciende la curva Pes/PL al abrirse, sin tocar la preferencia; los demás escenarios siguen la elegida | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › CC-04: los pasos dicen el camino (5 → 20 → 11) y la tabla, la PEEP final | passed | 15 |
| `unit/casosClinicos.test.ts` | CAS-SOL · el desarrollo muestra la solución en una tabla › CC-01: sin ajustes que cambiar, lo dice y deja sólo la medición; un cambio de modo del alumno aparece | passed | 3 |
| `unit/casosClinicos.test.ts` | OXI-09 · CC-04: abrir el pulmón mejora la oxigenación, y volver a cerrarlo la pierde › desreclutado a PEEP 5 está bajo 200; abierto y a PEEP 11 sube al menos un 50 %, y el caso lo exige | passed | 948 |
| `unit/casosClinicos.test.ts` | OXI-09 · CC-04: abrir el pulmón mejora la oxigenación, y volver a cerrarlo la pierde › de vuelta a PEEP 5 cae otra vez, y no al instante: con el desreclutamiento y la muestra arterial | passed | 2000 |
| `unit/casosClinicos.test.ts` | OXI-09 · CC-04: abrir el pulmón mejora la oxigenación, y volver a cerrarlo la pierde › no hay atajo: ni subir la PEEP sin abrir ni tocar la FiO₂ resuelve la oxigenación | passed | 2432 |
| `unit/casosClinicos.test.ts` | OXI-09b · CC-04: hiperventilar no es un atajo › VT 800 y FR 35 abren el pulmón a la fuerza y suben el P/F, pero sin las mediciones de antes y después no se resuelve | passed | 468 |
| `unit/casosClinicos.test.ts` | OXI-10 · CC-03: objetivo de oxigenación de ARDSNet › con la solución la PaO₂ de equilibrio queda en el objetivo (55–80 mmHg), y la hipercapnia permisiva la baja poco | passed | 486 |
| `unit/casosClinicos.test.ts` | OXI-10 · CC-03: objetivo de oxigenación de ARDSNet › el shunt no ve la FiO₂: de 0,5 a 0,21 la PaO₂ sólo baja a ≈ 55 | passed | 994 |
| `unit/casosClinicos.test.ts` | OXI-10 · CC-03: objetivo de oxigenación de ARDSNet › con VT 400 y FR 28 el pH de equilibrio vuelve a ≈ 7,40, el del desarrollo | passed | 421 |
| `unit/casosClinicos.test.ts` | CP-08 · CC-04: la mejor PEEP por entrega de O₂ › arranca bajo el umbral; abierto a PEEP 11 lo pasa; a 16 ya no, aunque siga abierto | passed | 1157 |
| `unit/casosClinicos.test.ts` | CP-08 · CC-04: la mejor PEEP por entrega de O₂ › PEEP 20 con el pulmón abierto entrega menos O₂ que cerrado a PEEP 5 | passed | 623 |
| `unit/casosClinicos.test.ts` | CP-08 · CC-04: la mejor PEEP por entrega de O₂ › no hay atajo con la volemia: PEEP 20 con volemia 18 sube la DO₂, pero la PEEP final queda fuera de 10–12 | passed | 992 |
| `unit/casosClinicos.test.ts` | CP-08 · CC-04: la mejor PEEP por entrega de O₂ › no hay atajo: con FiO₂ 1,0 la PEEP de más no cumple aunque la DO₂ suba | passed | 590 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada pista es cierta en el estado en que se muestra › un criterio de rango con mínimo y máximo no da la dirección: el alumno puede estar por arriba o por abajo | passed | 0 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada pista es cierta en el estado en que se muestra › el texto que el alumno lee no nombra «Entregar», que ya no existe: el botón es «Comprobar» | passed | 1 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada pista es cierta en el estado en que se muestra › CC-03 con VT 425 y FR 35: el pH sale alto y la presión motriz no baja de 15 por el VT, y la FR la empeora; las pistas lo nombran | passed | 734 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada pista es cierta en el estado en que se muestra › CC-04 al empezar: la DO₂ es baja porque el pulmón está cerrado, y la pista no culpa a la PEEP de sobrar | passed | 142 |
| `unit/casosClinicos.test.ts` | CAS-PIS · cada pista es cierta en el estado en que se muestra › CC-04 abierto, medido y vuelto a cerrar: las pistas no lo mandan a repetir lo que ya hizo | passed | 625 |
| `unit/cifrasAntes.test.ts` | ANT-01 · «antes» sólo lo dice la cifra que cambió de verdad › un paso de lectura cuenta; el redondeo y el ruido del sensor, no | passed | 2 |
| `unit/cifrasAntes.test.ts` | ANT-01 · «antes» sólo lo dice la cifra que cambió de verdad › sin dato antes o ahora, o con la misma lectura, no hay nada que comparar | passed | 0 |
| `unit/cifrasAntes.test.ts` | ANT-02 · las cifras «antes» son las del momento de la curva «Antes» › cada cambio asentado se compara con lo que había justo antes; varios seguidos, con el primero | passed | 132 |
| `unit/cifrasAntes.test.ts` | ANT-02 · las cifras «antes» son las del momento de la curva «Antes» › la comparación que pide la persona no se renueva; quitarla o apagar las ayudas quita también las cifras | passed | 147 |
| `unit/cifrasAntes.test.ts` | ANT-02 · las cifras «antes» son las del momento de la curva «Antes» › un bloqueo baja la FR del monitor durante un minuto: no se le atribuye al cambio, ni antes ni después de él | passed | 164 |
| `unit/cifrasAntes.test.ts` | ANT-02 · las cifras «antes» son las del momento de la curva «Antes» › la casilla lo escribe y lo lee el lector de pantalla; en examen, sin estimar, no lo revela | passed | 117 |
| `unit/circuitoIdentidad.test.ts` | CIR-01 identidad con circuito incompresible › SC-01 con Cc = 0 da la misma traza que sin el campo | passed | 71 |
| `unit/circuitoIdentidad.test.ts` | CIR-01 identidad con circuito incompresible › SC-13 con Cc = 0 da la misma traza que sin el campo | passed | 38 |
| `unit/circuitoIdentidad.test.ts` | CIR-02 PC con circuito compresible › el pulmón recibe lo mismo y el sensor de la máquina ve más flujo | passed | 42 |
| `unit/circuitoIdentidad.test.ts` | CIR-02 PC con circuito compresible › el flujo del sensor nunca supera el tope del actuador: pulmón, fuga y compresión comparten un solo presupuesto | passed | 37 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › todo autor nombrado en un caso está entre las referencias de ese caso | passed | 32 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › las guías vigentes acompañan a los dos casos que reclutan, sin decir que desaconsejan titular la PEEP | passed | 1 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › lo que se atribuye a un autor es lo que dice su resumen | passed | 0 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › CC-05 no quita el intercambiador sin poner otra humidificación | passed | 0 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › cada ficha consta en «Referencias verificadas» de docs/08 | passed | 4 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › el desarrollo de cada caso va en tres o cuatro bloques, no en un párrafo único | passed | 1 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › cada «Autor año» de la ayuda sale enlazado | passed | 4 |
| `unit/citas.test.ts` | CIT · citas de los casos, la ayuda y las fuentes › cada ficha enlaza a su artículo por https —ni búsquedas ni http— y «Fuentes» enseña su cita completa | passed | 3 |
| `unit/clockStartup.test.ts` | autopausa no alineada se detiene en el primer paso que alcanza el objetivo | passed | 35 |
| `unit/clockStartup.test.ts` | el calentamiento de SC-12 aplica el sesgo en 10000 ms | passed | 35 |
| `unit/clockStartup.test.ts` | cambiar escenario descarta la autopausa del mundo anterior | passed | 31 |
| `unit/clockStartup.test.ts` | autopausa 0 → 0, una sola vez, también durante calentamiento | passed | 2 |
| `unit/clockStartup.test.ts` | autopausa 1 → 4, una sola vez, también durante calentamiento | passed | 4 |
| `unit/clockStartup.test.ts` | autopausa 12000 → 12000, una sola vez, también durante calentamiento | passed | 16 |
| `unit/clockStartup.test.ts` | autopausa 12001 → 12004, una sola vez, también durante calentamiento | passed | 16 |
| `unit/clockStartup.test.ts` | autopausa 12003 → 12004, una sola vez, también durante calentamiento | passed | 14 |
| `unit/clockStartup.test.ts` | autopausa 12004 → 12004, una sola vez, también durante calentamiento | passed | 16 |
| `unit/clockStartup.test.ts` | SC-02: un único init conserva la pausa y programa perturbaciones desde cero | passed | 16 |
| `unit/clockStartup.test.ts` | SC-12: un único init conserva la pausa y programa perturbaciones desde cero | passed | 15 |
| `unit/clockStartup.test.ts` | sin eventos, calentamiento y avance normal producen el mismo estado | passed | 31 |
| `unit/clockStartup.test.ts` | autopausas sucesivas: la segunda se arma al cumplirse la primera; cambiar de escenario las descarta | passed | 96 |
| `unit/clockStartup.test.ts` | autopausas sucesivas fuera de orden: el motor no arranca | passed | 0 |
| `unit/cobertura.test.ts` | TIM-04 · presupuesto de pasos del reloj › reparte el tiempo acumulado en pasos enteros y guarda el resto | passed | 1 |
| `unit/cobertura.test.ts` | TIM-04 · presupuesto de pasos del reloj › al superar el presupuesto descarta el exceso en vez de dar un salto gigante | passed | 0 |
| `unit/cobertura.test.ts` | TIM-04 · presupuesto de pasos del reloj › un acumulado imposible no produce pasos | passed | 0 |
| `unit/cobertura.test.ts` | DAT-04 · la guarda del denominador de la Cstat › con menos de 1 cmH2O de presión motriz no se publica una compliance inventada | passed | 64 |
| `unit/cobertura.test.ts` | DAT-04 · la guarda del denominador de la Cstat › con presión motriz suficiente devuelve el VT de la misma respiración dividido por ella, sin redondear | passed | 35 |
| `unit/cobertura.test.ts` | Pmedia y fuga con referencia independiente, no consigo mismas › la presión media publicada es la integral de la curva dibujada, calculada aparte | passed | 36 |
| `unit/cobertura.test.ts` | Pmedia y fuga con referencia independiente, no consigo mismas › la fuga publicada nunca es negativa, ni cuando el pulmón exhala más de lo que recibió | passed | 90 |
| `unit/cobertura.test.ts` | La sesión exportada sólo contiene lo que el motor aceptó › un comando rechazado no entra en el registro exportable | passed | 10 |
| `unit/cobertura.test.ts` | Las teclas booleanas se pueden editar por el mismo camino que las numéricas › seleccionar, girar y confirmar una tecla booleana da el valor interno booleano | passed | 0 |
| `unit/cobertura.test.ts` | Formatos de pantalla y lenguaje del alumno › las unidades se escriben como en el equipo | passed | 0 |
| `unit/cobertura.test.ts` | Formatos de pantalla y lenguaje del alumno › el reloj de sesión no retrocede ni con entradas absurdas | passed | 0 |
| `unit/cobertura.test.ts` | Formatos de pantalla y lenguaje del alumno › la relación I:E se escribe como la lee un clínico | passed | 0 |
| `unit/cobertura.test.ts` | Formatos de pantalla y lenguaje del alumno › los códigos internos se traducen a lenguaje clínico, y lo desconocido no se inventa | passed | 1 |
| `unit/cobertura.test.ts` | Los ejes de las curvas tienen que caber los datos › el suelo del eje de volumen baja hasta el mínimo real | passed | 0 |
| `unit/cobertura.test.ts` | Los ejes de las curvas tienen que caber los datos › sin excursión negativa el suelo se queda en la holgura del 5 % | passed | 0 |
| `unit/cobertura.test.ts` | Los ejes de las curvas tienen que caber los datos › usa escalones legibles sin reservar presión y flujo innecesarios | passed | 0 |
| `unit/cobertura.test.ts` | Los ejes de las curvas tienen que caber los datos › ningún rótulo del eje es un número redondeado: el tope y su mitad son enteros | passed | 2 |
| `unit/cobertura.test.ts` | Los ejes de las curvas tienen que caber los datos › un flujo pequeño usa la escala de ±40, y bajar 33 mL no cuesta 300 de panel | passed | 0 |
| `unit/cobertura.test.ts` | Los ejes de las curvas tienen que caber los datos › los demás ejes siguen cabiendo sus extremos | passed | 0 |
| `unit/commandHandlers.test.ts` | ARQ-02 · manejadores de comandos › hay exactamente un manejador por tipo de comando declarado en el dominio | passed | 2 |
| `unit/commandHandlers.test.ts` | ARQ-02 · manejadores de comandos › un tipo desconocido se rechaza sin lanzar y sin registrar | passed | 6 |
| `unit/commandHandlers.test.ts` | ARQ-02 · manejadores de comandos › los manejadores sólo ven el contexto: setVentilation y registro pasan por la interfaz | passed | 1 |
| `unit/commandPalette.test.ts` | Paleta de comandos › normaliza mayúsculas y diacríticos | passed | 2 |
| `unit/commandPalette.test.ts` | Paleta de comandos › tampoco cuentan los guiones ni los subíndices | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › busca desde el principio de las palabras: «talla» no encuentra «pantalla» | passed | 2 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «auto-PEEP» y Enter: su entrada es la primera | passed | 1 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «autopeep» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «peep» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «meseta» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «pausa inspiratoria» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «pausa espiratoria» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «tiempo inspiratorio» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «pco2» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «SaO2» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «PaO2» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «sincronía» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «atrapamiento» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «compliance» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «resistencia» y Enter: su entrada es la primera | passed | 1 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «driving pressure» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión motriz» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «plateau» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «gasometría» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «pH» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «PaCO2» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «CO2» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «P/F» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «datos del modelo» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «VT» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «volumen corriente» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «FR» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «frecuencia» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «trigger» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «FiO2» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión control» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión soporte» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «I:E» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «velocidad» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «asincronía» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «asistida controlada» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «pico» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión pico» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «P 0.1» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «TI» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «AC» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «PL» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «hambre de flujo» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «PaO₂/FiO₂» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «PSV» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «en» y Enter: su entrada es la primera | passed | 1 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «en es» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «en esp» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión de oclusión» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva de flujo» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva de presión» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curvas de volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva presión volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva de presión volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva presión-volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «presión-volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «curva flujo volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «flujo-volumen» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «bucles» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «fuga» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › «volumen minuto» y Enter: su entrada es la primera | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › el nombre completo de cada entrada, con sus signos, la encuentra la primera | passed | 4 |
| `unit/commandPalette.test.ts` | Paleta de comandos › una acción va antes que un caso o un perfil, que cambian de paciente | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › devuelve todos los comandos en el orden original con la consulta vacía | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › encuentra texto con diacríticos ignorados | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › requiere que coincidan todos los tokens | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › prioriza coincidencias de prefijo y conserva el orden dentro de cada bloque | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › incluye las palabras clave en la búsqueda | passed | 0 |
| `unit/commandPalette.test.ts` | Paleta de comandos › no devuelve elementos sin coincidencia | passed | 0 |
| `unit/commands.test.ts` | registro de comandos de la interfaz › no repite identificadores | passed | 2 |
| `unit/commands.test.ts` | registro de comandos de la interfaz › todo data-action de la página y de las plantillas existe en el registro | passed | 2 |
| `unit/commands.test.ts` | registro de comandos de la interfaz › la paleta y los atajos sólo apuntan a comandos registrados y sin duplicados | passed | 1 |
| `unit/commands.test.ts` | registro de comandos de la interfaz › describe el atajo con la tecla visible | passed | 0 |
| `unit/commands.test.ts` | registro de comandos de la interfaz › rechaza identificadores desconocidos | passed | 0 |
| `unit/compensacionVt.test.ts` | VTC-01 · compensación del VT entregado en volumen control › Plimit a mitad de la inspiración: la primera respiración queda corta y las siguientes completan el VT | passed | 79 |
| `unit/compensacionVt.test.ts` | VTC-01 · compensación del VT entregado en volumen control › VT imposible bajo Plimit (R 60, como SC-04): sigue corto y salta «VT no entregado» | passed | 84 |
| `unit/compensacionVt.test.ts` | VTC-01 · compensación del VT entregado en volumen control › al subir Plimit, el flujo vuelve al nominal: VT exacto y sin pausa | passed | 66 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › .alarm-band: texto ≥ 4.5:1 sobre ambos extremos | passed | 2 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › .alarm-band.high: texto ≥ 4.5:1 sobre ambos extremos | passed | 0 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › .alarm-band.medium: texto ≥ 4.5:1 sobre ambos extremos | passed | 0 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › .alarm-band.previous: texto ≥ 4.5:1 sobre ambos extremos | passed | 0 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › el subtítulo de la banda no lleva opacidad: hereda el color medido | passed | 0 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › sin alarmas la banda es verde, como en las pantallas del manual SW10 y en la fotografía P1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-01 · la banda de alarmas contrasta en todos sus estados y en los dos extremos del degradado › la prioridad media es ámbar con texto oscuro, como la celda que alarma | passed | 0 |
| `unit/contraste.test.ts` | CTR-02 · las cifras pequeñas de la columna numérica contrastan sobre el fondo del monitor › .numeric .numeric-age ≥ 6:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-02 · las cifras pequeñas de la columna numérica contrastan sobre el fondo del monitor › .numeric-label ≥ 6:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-02 · las cifras pequeñas de la columna numérica contrastan sobre el fondo del monitor › .numeric-unit ≥ 6:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-02 · las cifras pequeñas de la columna numérica contrastan sobre el fondo del monitor › .numeric .numeric-value .sin-dato ≥ 6:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-02 · las cifras pequeñas de la columna numérica contrastan sobre el fondo del monitor › .numeric.desactualizada .numeric-value ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-03 · la prioridad va en palabras y la luz roja parpadea salvo con «reducir movimiento» › alarmBandLabel antepone la prioridad y respeta los estados sin alarma | passed | 1 |
| `unit/contraste.test.ts` | CTR-03 · la prioridad va en palabras y la luz roja parpadea salvo con «reducir movimiento» › la luz del bisel de prioridad alta lleva animación, y la regla de reducir movimiento la anula | passed | 1 |
| `unit/contraste.test.ts` | CTR-04 · los chips de estado y la procedencia son legibles sobre el monitor › .q-ok: texto ≥ 4.5:1 sobre su fondo | passed | 1 |
| `unit/contraste.test.ts` | CTR-04 · los chips de estado y la procedencia son legibles sobre el monitor › .q-warn: texto ≥ 4.5:1 sobre su fondo | passed | 1 |
| `unit/contraste.test.ts` | CTR-04 · los chips de estado y la procedencia son legibles sobre el monitor › .q-off: texto ≥ 4.5:1 sobre el fondo del monitor | passed | 0 |
| `unit/contraste.test.ts` | CTR-04 · los chips de estado y la procedencia son legibles sobre el monitor › .q-src: texto ≥ 4.5:1 sobre el fondo del monitor | passed | 0 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › la pantalla es azul pizarra: azul dominante pero poco saturado, y su extremo claro es el que miden los contrastes | passed | 0 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › las teclas son de grafito: gris neutro, con rótulo blanco | passed | 0 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › el valor en alarma lleva un borde de la prioridad que se distingue del fondo (≥ 3:1) y la cifra sigue blanca | passed | 0 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › en espera: panel y tecla tostados del equipo (#e7dab8) con texto oscuro legible, y el botón de iniciar naranja | passed | 1 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › las ventanas del equipo son de grafito, como la configuración de alarmas del manual, con texto legible | passed | 1 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › las filas de la ventana de alarmas se leen: su caja es de la ventana, no la rosa o crema del exterior | passed | 1 |
| `unit/contraste.test.ts` | CTR-05 · los colores del equipo › la X roja de una medición de bloqueo sin resultado se lee sobre la ventana (texto grande, ≥ 3:1) | passed | 0 |
| `unit/contraste.test.ts` | CTR-06 · la paleta del monitor, en un solo sitio › declara la paleta medida y ninguna hoja del monitor repite sus colores como literal | passed | 3 |
| `unit/contraste.test.ts` | CTR-06 · la paleta del monitor, en un solo sitio › el canvas usa los mismos valores que la hoja (MON_CSS ↔ --mon-*) | passed | 0 |
| `unit/contraste.test.ts` | CTR-06 · la paleta del monitor, en un solo sitio › los gráficos del exterior usan los mismos valores que su hoja (SHELL_CSS ↔ --shell-*) | passed | 0 |
| `unit/contraste.test.ts` | CTR-06 · la paleta del monitor, en un solo sitio › las curvas, la captura exportada y los diagramas de Fundamentos no escriben colores a mano: vienen de monitorPalette.ts | passed | 1 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › el bisel sigue siendo el que se mide aquí | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-pantalla-claro | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-pantalla | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-pantalla-borde | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-grafito-alto | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-grafito-bajo | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-ventana | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-ventana-barra | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-bloqueo-alto | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-bloqueo-bajo | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-nav-alto | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-nav-bajo | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-reposo-alto | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-reposo-bajo | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-banda-alta-a | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-banda-alta-b | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-banda-previa-a | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre --mon-banda-previa-b | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre el bisel #3a4047 | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › amarillo sobre el bisel #23282d | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › oscuro sobre el ámbar de la banda media y el tostado de la espera | passed | 0 |
| `unit/contraste.test.ts` | CTR-07 · el anillo de foco del equipo contrasta 3:1 donde aparece › el anillo de las hojas del equipo es éste y no otro | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › el fondo de los diagramas es la pizarra del monitor | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › texto texto (#dbe3ec) ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › texto formula (#e6ecf2) ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › texto resistiva (#ffd27a) ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › texto elastica (#7ce0b8) ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › texto peep (#9fd0f0) ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › texto peepi (#ffb0c8) ≥ 4.5:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › trazo traza (#ffffff) ≥ 3:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › trazo inactiva (#7d93ad) ≥ 3:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › trazo eje (#7d93ad) ≥ 3:1 | passed | 0 |
| `unit/contraste.test.ts` | CTR-08 · los diagramas de Fundamentos contrastan sobre la pizarra › rótulos de las siluetas: apagado sobre su ficha y activo sobre la suya | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › tickCurvas (#dbe3ec) ≥ 4,5:1 sobre #3b4f68 | passed | 2 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › ejeTiempo (#dbe3ec) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › tickBucles (#dbe3ec) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › tickTendencias (#dbe3ec) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › anotacion (#c4e5f2) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › antes (#f3d593) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › referencia (#eed49d) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › marcaPplat (#ffe49a) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › marcaPpico (#ffc9c4) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › lectura (#ffd27a) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › cambioModo (#9ef0cf) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › lineaPeep (#ffd66e) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › lineaVt (#9fd7ff) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › pes (#9fd7ff) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › pl (#ffb8dd) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › mesetaResistiva (#ffd27a) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › mesetaElastica (#7ce0b8) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-03 · el texto de ejes de las gráficas en canvas contrasta sobre el fondo del monitor › mesetaPeep (#9fd0f0) ≥ 4,5:1 sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-09 · los gráficos del panel claro contrastan sobre blanco › trazo (#111827) ≥ 4,5:1 sobre #ffffff | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-09 · los gráficos del panel claro contrastan sobre blanco › eje (#3f4a57) ≥ 4,5:1 sobre #ffffff | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-09 · los gráficos del panel claro contrastan sobre blanco › esfuerzo (#6b4fd0) ≥ 4,5:1 sobre #ffffff | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › PEEP (#ffd66e99) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › VT (bucles) (#9fd7ff99) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › Pmáx (#ff7b7be8) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › ciclado (#ffd36e90) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › marcas de inicio y fin (#b4dcf090) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › referencia en la curva (#edc87eb3) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › referencia en el bucle (#edc87ecc) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › bucle previo (#b7c4d4aa) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › unión de las congeladas (#c4f5ffaa) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › cambio de modo (#9ef0cfcc) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › cursor A (#ffffffd0) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › cursor de barrido (#e6ecf288) sobre #3b4f68 | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › PEEP (#ffd66e99) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › VT (bucles) (#9fd7ff99) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › Pmáx (#ff7b7be8) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › ciclado (#ffd36e90) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › marcas de inicio y fin (#b4dcf090) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › referencia en la curva (#edc87eb3) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › referencia en el bucle (#edc87ecc) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › bucle previo (#b7c4d4aa) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › unión de las congeladas (#c4f5ffaa) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › cambio de modo (#9ef0cfcc) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › cursor A (#ffffffd0) sobre #2c405a | passed | 0 |
| `unit/contrastePlots.test.ts` | CTR-10 · las líneas de las ayudas contrastan 3:1 sobre la pizarra › cursor de barrido (#e6ecf288) sobre #2c405a | passed | 0 |
| `unit/corazonPulmon.test.ts` | CP-01 · la presión que llega a la pleura depende de la rigidez del pulmón › Cpulmón / (Cpulmón + Cpared): 0,25 con 50 mL/cmH₂O, 0,15 con 30, y nunca más que con un pulmón normal | passed | 2 |
| `unit/corazonPulmon.test.ts` | CP-02 · retorno venoso de Guyton › GC = (Pmsf − Pad)/Rrv y PAM = Pad + GC·Rvs, con la abdominal compensando la mitad de la subida pleural | passed | 0 |
| `unit/corazonPulmon.test.ts` | CP-02 · retorno venoso de Guyton › un gradiente nulo no da un gasto negativo | passed | 0 |
| `unit/corazonPulmon.test.ts` | CP-03 · banco SC-01 en reposo › GC ≈ 5 L/min, Pad ≈ 4 mmHg, PAM ≈ 89 mmHg y DO₂ ≈ 1000 mL/min, con el gradiente de retorno cerca de 4–8 mmHg | passed | 70 |
| `unit/corazonPulmon.test.ts` | CP-04 · la PEEP cuesta gasto, más al hipovolémico y menos con el pulmón rígido › SC-01 de PEEP 5 a 15: el gasto baja entre un 5 y un 20 %, y la PAM también | passed | 124 |
| `unit/corazonPulmon.test.ts` | CP-04 · la PEEP cuesta gasto, más al hipovolémico y menos con el pulmón rígido › hipovolémico (Pmsf 9): de un gasto más bajo y cae más en proporción | passed | 235 |
| `unit/corazonPulmon.test.ts` | CP-04 · la PEEP cuesta gasto, más al hipovolémico y menos con el pulmón rígido › el mismo cambio de PEEP con un pulmón de 28 mL/cmH₂O cuesta menos gasto que con uno de 50 | passed | 234 |
| `unit/corazonPulmon.test.ts` | CP-05 · el gasto cierra el círculo con la oxigenación › menos gasto baja la PvO₂ y con ella la PaO₂, mucho más con shunt que en un pulmón sano | passed | 0 |
| `unit/corazonPulmon.test.ts` | CP-06 · CC-04: la DO₂ tiene un máximo frente a la PEEP › de PEEP 5 a 15 sin maniobra: cae el gasto y sube la PaO₂ (abre una parte) | passed | 265 |
| `unit/corazonPulmon.test.ts` | CP-06 · CC-04: la DO₂ tiene un máximo frente a la PEEP › abierto, la DO₂ es mayor a PEEP 11 que a 16 y a 20; y cerrado a PEEP 5, menor que abierto a 11 | passed | 515 |
| `unit/corazonPulmon.test.ts` | CP-07 · validación y límites › acepta lo plausible y rechaza lo imposible o desconocido | passed | 1 |
| `unit/corazonPulmon.test.ts` | CP-07 · validación y límites › la circulación no realimenta la mecánica: otra volemia deja la misma presión y el mismo volumen | passed | 49 |
| `unit/corazonPulmon.test.ts` | CP-07 · validación y límites › los parámetros que faltan son los del adulto por omisión | passed | 0 |
| `unit/corazonPulmon.test.ts` | CP-09 · dinámica, espera y cableado › una presión media negativa no sube el gasto por encima del de presión cero | passed | 0 |
| `unit/corazonPulmon.test.ts` | CP-09 · dinámica, espera y cableado › el gasto sigue al cambio de PEEP en segundos, no al instante (τ 10 s) | passed | 114 |
| `unit/corazonPulmon.test.ts` | CP-09 · dinámica, espera y cableado › en espera, sin presión positiva, el gasto vuelve al de presión cero | passed | 205 |
| `unit/corazonPulmon.test.ts` | CP-09 · dinámica, espera y cableado › en el motor, menos volemia baja la PaO₂ de un pulmón con shunt (el gasto entra en el Fick) | passed | 95 |
| `unit/curvas.test.ts` | CUR-01 · la curva llega a donde dicen el número y la alarma › cada respiración que Pmáx corta se ve tocar Pmáx en la curva | passed | 130 |
| `unit/curvas.test.ts` | CUR-01 · la curva llega a donde dicen el número y la alarma › también en una sesión larga: a los 21 min el pico de Pmáx sigue en la curva | passed | 5013 |
| `unit/curvas.test.ts` | CUR-01 · la curva llega a donde dicen el número y la alarma › con el diezmado de antes esos picos no llegaban a la pantalla: la prueba mide algo | passed | 140 |
| `unit/curvas.test.ts` | CUR-01 · la curva llega a donde dicen el número y la alarma › lo que se dibuja no depende de cómo el motor agrupe las muestras en cuadros | passed | 1143 |
| `unit/curvas.test.ts` | CUR-01 · la curva llega a donde dicen el número y la alarma › la traza no crece sin tope: guarda 120 s, descarta lo más antiguo y no repite instantes | passed | 10 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › cada escenario declara un descriptor fisiológico verificable | passed | 0 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-01 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 160 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-02 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 210 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-03 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 117 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-04 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 195 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-05 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 109 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-09 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 114 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-18 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 464 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-17 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 148 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-16 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 251 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-15 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 160 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-14 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 75 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-10 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 119 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-12 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 134 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-24 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 381 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-13 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 284 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-19 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 146 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-20 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 81 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-21 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 90 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-22 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 438 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-23 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 71 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-25 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 71 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-26 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 92 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-27 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 114 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › SC-P conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 91 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-01 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 85 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-02 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 195 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-03 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 89 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-04 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 81 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-05 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 72 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-06 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 117 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-07 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 640 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-08 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 122 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-09 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 98 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-10 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 133 |
| `unit/curvas.test.ts` | Curvas de todos los escenarios › CC-11 conserva señales válidas y cumple su descriptor tras las perturbaciones | passed | 134 |
| `unit/curvas.test.ts` | Análisis educativo de curvas › calcula ΔP, Ti y τ espiratoria entre dos cursores sin inventar τ con flujos no válidos | passed | 0 |
| `unit/curvas.test.ts` | Análisis educativo de curvas › la escala fija conserva su encuadre pero crece si una señal lo supera | passed | 2 |
| `unit/curvas.test.ts` | Análisis educativo de curvas › marca inicio, ciclado, Ppico, fin espiratorio y Pplat medida; la Pmus del modelo no se marca | passed | 5 |
| `unit/curvas.test.ts` | Análisis educativo de curvas › extrae descriptores cuantitativos de una ventana | passed | 1 |
| `unit/curvas.test.ts` | CUR-02 · la escala no cambia de tamaño en mitad del barrido › SC-18: con la escala de cada cuadro el eje encoge a medio barrido; con histéresis nunca, y nada se recorta | passed | 4908 |
| `unit/curvas.test.ts` | CUR-02 · la escala no cambia de tamaño en mitad del barrido › SC-09 igual: al cortar Pmáx las escalas no se desploman a medio barrido | passed | 743 |
| `unit/curvas.test.ts` | CUR-02 · la escala no cambia de tamaño en mitad del barrido › la regla: crece en el acto, y encoge sólo tras una ventana entera y con el barrido en el origen | passed | 0 |
| `unit/curvas.test.ts` | CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo › en continuo el eje rotula el tiempo de simulación y el cursor lo recorre de borde a borde | passed | 0 |
| `unit/curvas.test.ts` | CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo › en barrido el eje rotula la fase, y el cursor cae en la pasada que se ve a cada lado de la unión | passed | 0 |
| `unit/curvas.test.ts` | CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo › la muestra más cercana es la misma que recorriendo la traza entera | passed | 1 |
| `unit/curvas.test.ts` | CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo › los dos últimos ciclos se encuentran igual buscando desde el final | passed | 0 |
| `unit/curvas.test.ts` | CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo › la respiración de referencia se alinea al inicio del último ciclo visible | passed | 0 |
| `unit/curvas.test.ts` | CUR-03 · congeladas, el eje y el cursor dicen el mismo tiempo › el lector no escribe un cero con signo | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › gana el primer candidato que cabe, no pisa nada y no tacha la traza | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › sin ninguno limpio, el primero que sólo cruza la traza; y ninguno si se pide limpio | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › encima de otro nombre o de un punto, nunca: queda la marca sin nombre | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › no se sale del panel | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › las presiones se reparten a la vez: las dos con nombre y en el orden de su valor | passed | 1 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › entre dos repartos completos, el que no tacha la curva; y un nombre no se pega al punto de otro si hay sitio | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › un nombre solo nunca queda junto al punto del otro («Pplat 19» a la altura de la Ppico) | passed | 0 |
| `unit/curvas.test.ts` | CUR-08 · una sola regla de sitio para todos los rótulos de la curva › un rótulo que toca el hueco del barrido no se escribe («in esp.»); a los dos lados, sí | passed | 0 |
| `unit/curvas.test.ts` | CUR-05 · los rótulos de fase no tachan la traza › el alto de la traza se mide en el tramo del rótulo, también con un tramo que lo cruza entero | passed | 0 |
| `unit/curvas.test.ts` | CUR-05 · los rótulos de fase no tachan la traza › el velo de un rótulo nunca tapa la traza: no se pinta si pasa por su caja | passed | 0 |
| `unit/curvas.test.ts` | CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás › al cambiar a mitad de pasada se oculta la pasada anterior y se conserva entera la pasada en curso | passed | 0 |
| `unit/curvas.test.ts` | CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás › tras volver el cursor al origen, de la pasada anterior sólo queda lo posterior al cambio | passed | 0 |
| `unit/curvas.test.ts` | CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás › una ventana entera después ya no oculta nada, y sin cambio tampoco | passed | 0 |
| `unit/curvas.test.ts` | CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás › la marca cae donde el equipo aplica el modo —el inicio de la primera respiración nueva—, no al confirmar | passed | 50 |
| `unit/curvas.test.ts` | CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás › al pasar a CPAP/PS la marca cae donde A/C habría entregado su respiración, que ya no existe | passed | 37 |
| `unit/curvas.test.ts` | CUR-06 · un cambio de modo se ve como uno solo: marcado y sin la pasada anterior detrás › confirmar el modo vigente (como para salir del respaldo) no es un cambio | passed | 27 |
| `unit/curvas.test.ts` | CUR-07 · con la respiración de referencia a la vista, los ejes no se mueven salvo para no recortar › la regla: sin tocar un borde nada se mueve; al tocarlo crece sólo ese eje, en el acto; y no encoge | passed | 0 |
| `unit/curvas.test.ts` | CUR-07 · con la respiración de referencia a la vista, los ejes no se mueven salvo para no recortar › un pico que iba a recortarse hace crecer la escala en el acto, y no antes | passed | 877 |
| `unit/curvas.test.ts` | CUR-07 · con la respiración de referencia a la vista, los ejes no se mueven salvo para no recortar › la respiración de transición de un cambio de paciente no hace crecer la escala | passed | 2014 |
| `unit/curvas.test.ts` | CUR-09 · lo que se dibuja en los bordes de la ventana › en barrido, la pasada anterior no asoma a la izquierda del cursor | passed | 12 |
| `unit/curvas.test.ts` | CUR-09 · lo que se dibuja en los bordes de la ventana › «Ciclado» junto al borde derecho pasa a la izquierda de su línea, entero y sin pisar «PEEP» | passed | 4 |
| `unit/curvas.test.ts` | CUR-09 · lo que se dibuja en los bordes de la ventana › una lectura en el mismo borde del panel conserva su nombre | passed | 3 |
| `unit/curvas.test.ts` | CUR-09 · lo que se dibuja en los bordes de la ventana › una respiración que empieza justo al volver el barrido se rotula a la izquierda, y la que acaba, a la derecha | passed | 7 |
| `unit/curvas.test.ts` | CUR-09 · lo que se dibuja en los bordes de la ventana › «Antes · Después» va en la franja del título: comparar no mueve ni quita ningún rótulo de la curva | passed | 22 |
| `unit/curvas.test.ts` | CUR-09 · lo que se dibuja en los bordes de la ventana › con Pmáx pegada al techo del panel, su nombre va debajo de la línea y se lee entero | passed | 4 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › ningún rótulo pisa a otro ni tapa un punto, en ordenador y en teléfono, con todo encendido | passed | 549 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › con la meseta anotada ceden las fases; la PEEPtot que restó la ΔP se escribe aunque cruce la curva | passed | 35 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › la cuenta de la meseta no se mueve porque aparezca una fase: es la fase la que busca sitio alrededor (CC-03, SC-09, SC-15) | passed | 557 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › las letras de los cursores van a lo largo de su línea: no se pisan, no tapan un nombre y cambian de lado en el borde | passed | 22 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › el punto de una lectura sin sitio no baja a la curva, donde parecería una medida de presión (SC-24) | passed | 7 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › «Antes · Después», dentro del panel, le deja su sitio a la cuenta de la meseta (CC-04) | passed | 8 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › «Antes · Después», dentro del panel, no deja sin nombre a una presión que lo tenía (SC-25) | passed | 324 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › la guía de la Ppico no tacha su nombre (SC-P) | passed | 3 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › ninguna guía de la meseta tacha un nombre, tampoco el de una fase (SC-01, CC-03) | passed | 115 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › una fase no tacha la curva: se aparta de ella (SC-09) o, si no hay hueco, se queda sin nombre (SC-16) | passed | 7 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › en el panel bajo del teléfono la marca del suelo del eje no se monta con el cero | passed | 7 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › la lectura larga de un punto llega a la unidad: la unidad se quita, que ya la dice | passed | 5 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › un cambio de paciente junto a la Ppico no la tapa: se escriben los dos | passed | 12 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › una lectura sobre el pico cambia de línea; la Ppico conserva su sitio | passed | 4 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › dos lecturas distintas muy juntas se escriben las dos | passed | 3 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › en trazado continuo «PEEP» no salta de lado: si se aparta, se queda donde estaba | passed | 9 |
| `unit/curvas.test.ts` | CUR-12 · quién cede cuando los rótulos no caben › la Ppico se marca en la insuflación, no en el pico que da la válvula al soltar el bloqueo (SC-02) | passed | 1 |
| `unit/curvasGrandes.test.ts` | CG · tamaño lógico del monitor en «Curvas grandes» › llena el sitio que hay: ancho y alto lógicos por la escala dan los de la ventana | passed | 1 |
| `unit/curvasGrandes.test.ts` | CG · tamaño lógico del monitor en «Curvas grandes» › nunca baja de 960 × 600 px lógicos: las teclas y las seis cifras caben siempre | passed | 0 |
| `unit/curvasGrandes.test.ts` | CG · tamaño lógico del monitor en «Curvas grandes» › en una pantalla grande la letra deja de crecer (1,25) y el resto es para las curvas | passed | 1 |
| `unit/curvasGrandes.test.ts` | CG · tamaño lógico del monitor en «Curvas grandes» › una caja sin tamaño (pestaña oculta) no da una escala nula ni infinita | passed | 0 |
| `unit/densidadTiles.test.ts` | DEN · densidad de casillas numéricas › CORE_METRICS tiene las seis casillas de la vista del equipo | passed | 3 |
| `unit/densidadTiles.test.ts` | DEN · densidad de casillas numéricas › cada clave de CORE_METRICS existe en la columna numérica (METRICS) | passed | 0 |
| `unit/dialogos.test.ts` | resumen de práctica TXT › lo fallado sale «No cumplido», la respuesta con su texto y los ajustes en unidades clínicas | passed | 39 |
| `unit/dialogos.test.ts` | resumen de práctica TXT › lo que aún no se puede juzgar sale «Pendiente», no «No cumplido» | passed | 16 |
| `unit/dialogos.test.ts` | fuentes de la guía › son las referencias clínicas del modelo y de los casos, sin repetir | passed | 1 |
| `unit/effort.test.ts` | Pmus · formas del pulso de esfuerzo › halfSine se conserva: pico a mitad del Ti y cero después | passed | 1 |
| `unit/effort.test.ts` | Pmus · formas del pulso de esfuerzo › riseRelax: subida sinusoidal hasta el pico en Ti y relajación exponencial | passed | 0 |
| `unit/effort.test.ts` | Pmus · formas del pulso de esfuerzo › riseRelax: la relajación por omisión cae a la velocidad medida en personas, en unidades absolutas (E-156) | passed | 1 |
| `unit/effort.test.ts` | Pmus · formas del pulso de esfuerzo › riseRelax: `relaxTauS` es el área de la relajación por unidad de pico: 0,15 s por omisión, 0,2 en SC-24 (E-156) | passed | 8 |
| `unit/effort.test.ts` | Pmus · formas del pulso de esfuerzo › validateEffort rechaza una forma desconocida y una τ de relajación no positiva | passed | 1 |
| `unit/effort.test.ts` | Pmus · variabilidad determinista respiración a respiración › sin variability (o con fracciones 0) el pulso queda bit a bit periódico | passed | 10 |
| `unit/effort.test.ts` | Pmus · variabilidad determinista respiración a respiración › con ±10 % cada pico queda en rango y los períodos no son todos iguales | passed | 10 |
| `unit/effort.test.ts` | Pmus · variabilidad determinista respiración a respiración › la misma semilla repite la serie; otra semilla la cambia | passed | 2 |
| `unit/effort.test.ts` | Pmus · disparo reverso (entrainment) › sin `reverse`, pmusAt es idéntico en todas las muestras (bit a bit) | passed | 7 |
| `unit/effort.test.ts` | Pmus · disparo reverso (entrainment) › la evocada arranca en onset + delayS y hace pico en +tiS, aunque la amplitud espontánea sea 0 | passed | 0 |
| `unit/effort.test.ts` | Pmus · disparo reverso (entrainment) › con ratio 2 sólo evoca en una de cada dos respiraciones de máquina | passed | 0 |
| `unit/effort.test.ts` | Pmus · disparo reverso (entrainment) › una notificación nueva sobrescribe la evocada pendiente | passed | 0 |
| `unit/effort.test.ts` | Pmus · disparo reverso (entrainment) › disabled o reverse ausente anulan la evocada; validateEffort acota los campos | passed | 0 |
| `unit/esfuerzoEspiratorio.test.ts` | EA esfuerzo espiratorio › sin el campo o en 0 el pmusAt es idéntico (con y sin variabilidad) | passed | 33 |
| `unit/esfuerzoEspiratorio.test.ts` | EA esfuerzo espiratorio › con expAmplitude la Pmus baja en medio seno negativo y vuelve a 0 | passed | 2 |
| `unit/esfuerzoEspiratorio.test.ts` | EA esfuerzo espiratorio › la forma es continua: /ΔPmus/ entre muestras consecutivas < 1 cmH2O | passed | 1 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › hay escenarios con esfuerzo que comprobar | passed | 3 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-05 · Esfuerzo débil | passed | 15 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-18 · Doble disparo y esfuerzos que no llegan | passed | 11 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-10 · Maniobra inválida | passed | 12 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-19 · Presión de soporte: el paciente manda | passed | 34 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-20 · Ciclado tardío: el ventilador inspira más que el paciente | passed | 29 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-26 · Hambre de flujo | passed | 20 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › SC-27 · Ciclado precoz | passed | 16 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › CC-06 · Destete difícil en EPOC | passed | 30 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › CC-08 · Incomodidad en presión de soporte | passed | 17 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › CC-11 · Alarmas de apnea en el destete | passed | 44 |
| `unit/esfuerzoP01.test.ts` | P01-01 · el P0.1 implícito y el trabajo del esfuerzo cuentan lo mismo (Telias 2020) › el esfuerzo débil (SC-05) es bajo por las dos medidas | passed | 23 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › riseRelax de 8 cmH₂O y Ti 0,8 s en A/C VC: P0.1 1.56 ± 0,005 | passed | 130 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › riseRelax de 8 cmH₂O y Ti 0,8 s en CPAP/PS: P0.1 1.56 ± 0,005 | passed | 101 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › halfSine de 8 cmH₂O y Ti 0,8 s en A/C VC: P0.1 3.06 ± 0,005 | passed | 87 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › halfSine de 8 cmH₂O y Ti 0,8 s en CPAP/PS: P0.1 3.06 ± 0,005 | passed | 58 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › sin esfuerzo (Pmus 0) no hay P0.1: «sin esfuerzo detectado», y vuelve a ventilar tras la espera | passed | 52 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › en CPAP/PS antes del primer ciclo se rechaza «sin respiración en curso», como el bloqueo espiratorio | passed | 1 |
| `unit/esfuerzoP01.test.ts` | P01-02 · la P0.1 medida con la vía ocluida es la del esfuerzo a 100 ms › comparte la máquina de estados de los bloqueos: cola única, cancelación en cola y en curso, espera, duración validada | passed | 105 |
| `unit/esfuerzoP01.test.ts` | P01-03 · ΔPocc del bloqueo espiratorio con esfuerzo › con Pmus 8 la ΔPocc es válida e igual a la Pva mínima menos la PEEP total; la PEEPi sigue inválida con motivo | passed | 54 |
| `unit/esfuerzoP01.test.ts` | P01-03 · ΔPocc del bloqueo espiratorio con esfuerzo › sin esfuerzo la PEEP total es válida y la ΔPocc no: «sin esfuerzo detectado» | passed | 31 |
| `unit/esfuerzoP01.test.ts` | P01-04 · con latido la P0.1 se lee sin él, o no se publica › banco con el latido de los casos (±0,45 cmH₂O, 80/min): 30 fases | passed | 1484 |
| `unit/esfuerzoP01.test.ts` | P01-04 · con latido la P0.1 se lee sin él, o no se publica › CC-08 (EPOC, dos compartimentos, latido) sin variabilidad: 30 fases del esfuerzo | passed | 2336 |
| `unit/esfuerzoP01.test.ts` | P01-04 · con latido la P0.1 se lee sin él, o no se publica › esfuerzos de 1,2 y 1,5 cmH₂O con latido, en 20 fases: nunca «sin esfuerzo detectado», y la P0.1 es la del músculo | passed | 1096 |
| `unit/esfuerzoP01.test.ts` | P01-04 · con latido la P0.1 se lee sin él, o no se publica › un esfuerzo de 0,3 cmH₂O bajo el latido no se confunde con él: «sin esfuerzo detectado» | passed | 60 |
| `unit/esfuerzoP01.test.ts` | P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo › sin esfuerzo y con fuga de 4,4 L/min: ni P0.1 ni ΔPocc (banco, SC-22, CC-07) | passed | 1614 |
| `unit/esfuerzoP01.test.ts` | P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo › fuga pequeña (0,1 L/min, deriva tolerada) y esfuerzo de 1,5 cmH₂O, en 20 fases: válida y la del músculo | passed | 2538 |
| `unit/esfuerzoP01.test.ts` | P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo › fuga de 4,4 L/min con esfuerzos de 0,3–1,5 cmH₂O: nunca una P0.1 válida | passed | 8016 |
| `unit/esfuerzoP01.test.ts` | P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo › una P0.1 pequeña no aguanta el sesgo de la base: fuga de 4,4 L/min y esfuerzo de 0,3 en CPAP/PS, inválida | passed | 103 |
| `unit/esfuerzoP01.test.ts` | P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo › esfuerzo de 8 cmH₂O con fuga en CPAP/PS: la P0.1 no sale válida (antes, 0,077 válida) | passed | 161 |
| `unit/esfuerzoP01.test.ts` | P01-05 · con fuga la presión ocluida baja sola: «fuga», no esfuerzo › fuga o desconexión que empiezan con la vía ya ocluida, antes del esfuerzo o con él: inválida | passed | 354 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › espiración activa de 4 cmH₂O durante la oclusión: inválida (antes, 0,69–0,71 válida frente a 1,56) | passed | 361 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › CC-06: la base que se asienta (tejido viscoelástico) no es espiración activa: P0.1 válida y la del músculo | passed | 1633 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › banco con tejido viscoelástico (E₂ 3, τ₂ 1,1 s, el sano de los casos): 10 fases válidas, error ≤ 0,005 | passed | 257 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › espiración activa de 1 cmH₂O con un esfuerzo de 0,3 y latido: su relajación nunca sale como P0.1 | passed | 1000 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › el esfuerzo que empieza a 0,11 s de ocluir no tiene 0,2 s de base: «el esfuerzo empezó sin base estable antes» | passed | 19 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › una base que oscila más de 0,3 cmH₂O de pico a pico (sin latido que restar) invalida el inicio: «base oscilante» | passed | 1 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › una base que baja a más de 0,1 cmH₂O/s (fuga sin salto) invalida el inicio: «fuga» | passed | 1 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › una base recta que sube a más de 0,5 cmH₂O/s invalida el inicio aunque no se frene: «subía antes de caer» | passed | 0 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › una base que se frena tanto que movería la lectura más de 0,05 cmH₂O invalida el inicio; una que se frena poco, no | passed | 1 |
| `unit/esfuerzoP01.test.ts` | P01-06 · la Pva que sube antes de caer no es esfuerzo inspiratorio › SC-10 (30/min: la cola del esfuerzo anterior aún se relaja en la base): P0.1 y ΔPocc válidas en 10 fases | passed | 944 |
| `unit/esfuerzoP01.test.ts` | P01-07 · ΔPocc: sólo con el esfuerzo entero a la vista, desde la PEEP total sin latido › la oclusión empieza con el esfuerzo en curso y no cabe otro: «esfuerzo en curso al ocluir» | passed | 43 |
| `unit/esfuerzoP01.test.ts` | P01-07 · ΔPocc: sólo con el esfuerzo entero a la vista, desde la PEEP total sin latido › el esfuerzo empieza al final y la oclusión termina antes de que la Pva vuelva: «la presión no volvió» | passed | 43 |
| `unit/esfuerzoP01.test.ts` | P01-07 · ΔPocc: sólo con el esfuerzo entero a la vista, desde la PEEP total sin latido › reposo que cae: la fuga lo baja tramo a tramo; un esfuerzo que hunde el último tramo entero, no | passed | 1 |
| `unit/esfuerzoP01.test.ts` | P01-07 · ΔPocc: sólo con el esfuerzo entero a la vista, desde la PEEP total sin latido › SC-18 y CC-06 sin fuga, bloqueos de 5 y 10 s: nunca «fuga»; la ΔPocc válida es el pico del músculo | passed | 5644 |
| `unit/esfuerzoP01.test.ts` | P01-07 · ΔPocc: sólo con el esfuerzo entero a la vista, desde la PEEP total sin latido › SC-20 (variabilidad) y CC-08 (latido): la ΔPocc es el pico del músculo en esa oclusión | passed | 214 |
| `unit/esfuerzoP01.test.ts` | P01-08 · circuito, espera y fin de la maniobra › con compliance de circuito la P0.1 es la del músculo por 1/(1 + Cc·E): la caída se reparte con el circuito | passed | 80 |
| `unit/esfuerzoP01.test.ts` | P01-08 · circuito, espera y fin de la maniobra › con circuito y latido (Cc 2 y 5 mL/cmH₂O, esfuerzos de 1,5 y 3, 8 fases): válida y la del músculo por 1/(1 + Cc·E) | passed | 2836 |
| `unit/esfuerzoP01.test.ts` | P01-08 · circuito, espera y fin de la maniobra › pasar a espera con una P0.1 o un bloqueo en cola lo cierra «detenido al pasar a espera»; después se puede pedir otro | passed | 124 |
| `unit/esfuerzoP01.test.ts` | P01-08 · circuito, espera y fin de la maniobra › un solo inicio: la publicación usa el inicio con que el controlador cerró la oclusión, sin buscarlo otra vez | passed | 57 |
| `unit/esfuerzoP01.test.ts` | P01-08 · circuito, espera y fin de la maniobra › tras la P0.1 la respiración siguiente es la del paciente: espontánea en CPAP/PS, asistida en A/C con disparo | passed | 94 |
| `unit/esfuerzoP01.test.ts` | P01-08 · circuito, espera y fin de la maniobra › si el paciente dispara antes de que el flujo se anule en 3 espiraciones, la P0.1 se rechaza con motivo | passed | 39 |
| `unit/evidencia.test.ts` | EVI · el registro de evidencia sólo cita lo que existe › identificadores únicos, con forma E-nnn y U-nn, y fuentes únicas | passed | 4 |
| `unit/evidencia.test.ts` | EVI · el registro de evidencia sólo cita lo que existe › cada afirmación lleva su marca D, D-secundario, O, P o U | passed | 1 |
| `unit/evidencia.test.ts` | EVI · el registro de evidencia sólo cita lo que existe › las fuentes citadas están en la lista de fuentes | passed | 2 |
| `unit/evidencia.test.ts` | EVI · el registro de evidencia sólo cita lo que existe › los archivos que la implementan existen | passed | 7 |
| `unit/evidencia.test.ts` | EVI · el registro de evidencia sólo cita lo que existe › las pruebas citadas existen: el archivo, y en él cada identificador; los escenarios, en la lista de escenarios | passed | 7 |
| `unit/evidencia.test.ts` | EVI · el registro de evidencia sólo cita lo que existe › las referencias E-nnn y U-nn de la documentación y del código existen | passed | 18 |
| `unit/exactitudVolumen.test.ts` | VTD-01 · volumen y presiones caben en la especificación del equipo (URM SW10 13-20) › la ganancia del canal de volumen por omisión: 1σ ≤ 2 % y nunca fuera de ± 10 % | passed | 54 |
| `unit/exactitudVolumen.test.ts` | VTD-01 · volumen y presiones caben en la especificación del equipo (URM SW10 13-20) › A/C VC 500 mL, pulmón pasivo y canal por omisión: entregado exacto; medido con media y σ dentro de la cota | passed | 209 |
| `unit/exactitudVolumen.test.ts` | VTD-01 · volumen y presiones caben en la especificación del equipo (URM SW10 13-20) › A/C VC 300 mL, pulmón pasivo y canal por omisión: entregado exacto; medido con media y σ dentro de la cota | passed | 187 |
| `unit/exactitudVolumen.test.ts` | VTD-01 · volumen y presiones caben en la especificación del equipo (URM SW10 13-20) › A/C PC: presión inspiratoria y PEEP dentro de ± 2 cmH₂O del ajuste y con 1σ ≤ 1 (13-20, «Inspired pressure control», «PEEP control») | passed | 100 |
| `unit/examen.test.ts` | EXM · el veredicto de la estimación informa lo correcto cerca de cero › dentro del medio dígito mostrado es exacto, aunque no sea idéntico | passed | 2 |
| `unit/examen.test.ts` | EXM · el veredicto de la estimación informa lo correcto cerca de cero › contra un cero real informa la diferencia absoluta, no un porcentaje | passed | 2 |
| `unit/examen.test.ts` | EXM · el veredicto de la estimación informa lo correcto cerca de cero › lejos de cero informa el porcentaje redondeado | passed | 0 |
| `unit/expValve.test.ts` | VAL-01 · la válvula espiratoria abre en ≈ 110 ms, como el Carescape en banco › con válvula ideal la Pva salta a PEEP en un paso y el flujo arranca en su pico | passed | 75 |
| `unit/expValve.test.ts` | VAL-01 · la válvula espiratoria abre en ≈ 110 ms, como el Carescape en banco › con la apertura del equipo la Pva parte cerca de la presión alveolar y desciende hasta la PEEP | passed | 50 |
| `unit/expValve.test.ts` | VAL-01 · la válvula espiratoria abre en ≈ 110 ms, como el Carescape en banco › el flujo espiratorio alcanza su pico después de abrirse la válvula, no en el primer instante | passed | 45 |
| `unit/expValve.test.ts` | VAL-01 · la válvula espiratoria abre en ≈ 110 ms, como el Carescape en banco › la apertura no cambia el volumen espirado ni la PEEP total de forma apreciable | passed | 86 |
| `unit/expValve.test.ts` | VAL-01 · la válvula espiratoria abre en ≈ 110 ms, como el Carescape en banco › una apertura fuera de 0–200 ms se rechaza | passed | 1 |
| `unit/expValve.test.ts` | VAL-03 · el comienzo de la espiración tiene la forma medida en un equipo real (E-147) › el flujo llega a ≈ 57, 88 y 100 % de su pico a los 20, 40 y 60 ms (± 10) | passed | 0 |
| `unit/expValve.test.ts` | VAL-03 · el comienzo de la espiración tiene la forma medida en un equipo real (E-147) › la Pva baja en cada paso, sin escalón: a los 40 ms ha recorrido más de la mitad del camino a la PEEP | passed | 4 |
| `unit/expValve.test.ts` | VAL-02 · la rama espiratoria del equipo frena lo que sale, no lo que entra › con la rama por omisión la Pva queda sobre la PEEP en R_rama·/Q/ mientras se espira | passed | 51 |
| `unit/expValve.test.ts` | VAL-02 · la rama espiratoria del equipo frena lo que sale, no lo que entra › un esfuerzo tardío inhala lo mismo con rama o sin ella: ese gas viene del flujo de base por la rama inspiratoria | passed | 391 |
| `unit/flowLimitation.test.ts` | EFL-01 · limitación al flujo frente a su solución analítica › sin limitación el flujo espiratorio es (Pel − Paw)/Rexp; con ella queda en (Pel − pcrit)/(f·Rexp) | passed | 1 |
| `unit/flowLimitation.test.ts` | EFL-01 · limitación al flujo frente a su solución analítica › es independiente del esfuerzo espiratorio y de la presión aguas abajo: eso es la meseta de flujo | passed | 0 |
| `unit/flowLimitation.test.ts` | EFL-01 · limitación al flujo frente a su solución analítica › con Paw ≥ pcrit no hay colapso y el flujo vuelve a ser el de la ecuación de movimiento | passed | 0 |
| `unit/flowLimitation.test.ts` | EFL-01 · limitación al flujo frente a su solución analítica › durante la limitación el volumen decae hacia C·pcrit con tau = f·Rexp·C, no hacia el volumen de PEEP | passed | 2 |
| `unit/flowLimitation.test.ts` | EFL-01 · limitación al flujo frente a su solución analítica › el resultado no depende del paso de integración | passed | 2 |
| `unit/flowLimitation.test.ts` | EFL-02 · consecuencias en el ventilador › con PEEP por debajo del punto crítico el pulmón atrapa hasta que el retroceso iguala pcrit | passed | 334 |
| `unit/flowLimitation.test.ts` | EFL-02 · consecuencias en el ventilador › subir la PEEP hasta el punto crítico quita la limitación sin aumentar apenas la PEEP total | passed | 551 |
| `unit/flowLimitation.test.ts` | EFL-02 · consecuencias en el ventilador › sin limitación el mismo pulmón no atrapa nada a PEEP 3 | passed | 57 |
| `unit/flowLimitation.test.ts` | EFL-02 · consecuencias en el ventilador › una limitación fuera de rango se rechaza | passed | 1 |
| `unit/flowLimitation.test.ts` | EFL-03 · resistencia espiratoria dependiente del volumen › la resistencia crece al vaciarse y coincide con la nominal en el volumen de referencia | passed | 0 |
| `unit/flowLimitation.test.ts` | EFL-03 · resistencia espiratoria dependiente del volumen › sin dependencia la relación flujo-volumen es una recta; con ella la rama queda por debajo de la cuerda | passed | 120 |
| `unit/flowLimitation.test.ts` | EFL-03 · resistencia espiratoria dependiente del volumen › una dependencia fuera de rango se rechaza | passed | 0 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › el generador es determinista y acotado: misma semilla, misma secuencia; ganancia dentro de ±fracción | passed | 4 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › fracción 0 devuelve ganancia exacta y no altera la secuencia posterior | passed | 0 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › el VTe mostrado varía ~±2,5 % entre ciclos mientras el volumen verdadero del modelo no cambia | passed | 89 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › VTi y VTe comparten la ganancia del sensor: la fuga mostrada sigue siendo nula | passed | 31 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › el banco analítico no lleva ruido: VTe mostrado = VTe verdadero | passed | 19 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › la reproducción de una sesión repite las mismas lecturas (mismo semilla, misma secuencia) | passed | 79 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › las alarmas de volumen comparan el valor medido, no el verdadero | passed | 30 |
| `unit/flowSensor.test.ts` | SEN-01 · variabilidad del canal de volumen › una variabilidad fuera de 0–10 % se rechaza | passed | 1 |
| `unit/fuga.test.ts` | LEAK-01 · lo entregado no es lo recibido › VC con fuga 4,4 L/min a 10 cmH₂O: VTi es el programado, VTe lo que vuelve, y la diferencia es la fuga | passed | 628 |
| `unit/fuga.test.ts` | LEAK-01 · lo entregado no es lo recibido › sin fuga nada cambia: el registro es el de siempre | passed | 200 |
| `unit/fuga.test.ts` | LEAK-06 · la fuga es un orificio: crece con la raíz de la presión, no en proporción › reproduce la curva presión-flujo publicada de un orificio calibrado (ResMed AirFit F20) con error ≤ 3 % | passed | 11 |
| `unit/fuga.test.ts` | LEAK-06 · la fuga es un orificio: crece con la raíz de la presión, no en proporción › es simétrica: si el nodo queda bajo el ambiente entra aire; sin fuga, nada | passed | 3 |
| `unit/fuga.test.ts` | LEAK-07 · la curva de volumen es la del equipo: con fuga no vuelve a cero › sube a lo entregado, termina la espiración en VTi − VTe y se reinicia al empezar la respiración siguiente | passed | 378 |
| `unit/fuga.test.ts` | LEAK-02 · la PEEP se sostiene mientras el flujo de base cubra la fuga › con base 4 L/min y fuga de 3 a la PEEP la Pva espiratoria queda en 5; con base 2 cae por debajo de 4 | passed | 2004 |
| `unit/fuga.test.ts` | LEAK-03 · autodisparo: el sensor ve la fuga como si fuera el paciente › paciente pasivo, fuga 3 L/min a la PEEP y umbral 2: asistidas; umbral 4: ninguna | passed | 914 |
| `unit/fuga.test.ts` | LEAK-04 · en soporte la fuga retrasa el ciclado: el flujo medido no cae al umbral › la inspiración soportada dura más con fuga que sin ella | passed | 458 |
| `unit/fuga.test.ts` | LEAK-05 · desconexión: sin presión, sin volumen, alarma alta que se resuelve al reconectar › con el circuito abierto Ppico < 1 y VTe ≈ 0; la alarma se activa, y al cerrar el circuito se resuelve y queda por reconocer | passed | 195 |
| `unit/fuga.test.ts` | LEAK-05 · desconexión: sin presión, sin volumen, alarma alta que se resuelve al reconectar › la fuga se valida en 0–60 L/min y la desconexión es booleana | passed | 1 |
| `unit/fuga.test.ts` | LEAK-08 · la fuga medida es la que escapa: un pulmón que se llena no la finge › sin fuga es 0 con esfuerzos que se apilan, al subir la PEEP y al volver de la espera | passed | 4399 |
| `unit/fuga.test.ts` | LEAK-08 · la fuga medida es la que escapa: un pulmón que se llena no la finge › en apnea el pulmón se vacía sin que ninguna respiración lo cuente, y al entrar el respaldo tampoco es una fuga | passed | 1504 |
| `unit/fuga.test.ts` | LEAK-08 · la fuga medida es la que escapa: un pulmón que se llena no la finge › la cifra declara las respiraciones que junta | passed | 813 |
| `unit/fuga.test.ts` | LEAK-08 · la fuga medida es la que escapa: un pulmón que se llena no la finge › con fuga es el gas que escapa, también con esfuerzos y cuando en la espiración entra más del que sale | passed | 25107 |
| `unit/gasometria.test.ts` | GAS-01 · ecuaciones › equilibrio alveolar y pH de referencia | passed | 1 |
| `unit/gasometria.test.ts` | GAS-01 · ecuaciones › en apnea, pasado el tramo rápido, la PaCO₂ sube 0,863·VCO₂/C mmHg por minuto | passed | 7 |
| `unit/gasometria.test.ts` | GAS-01 · ecuaciones › una respiración menor que el espacio muerto no ventila el alvéolo | passed | 1 |
| `unit/gasometria.test.ts` | GAS-01 · ecuaciones › el espacio muerto fisiológico reproduce las dos medianas de Fletcher y Jonson (0,44 con VT 0,45; 0,31 con 0,75) | passed | 0 |
| `unit/gasometria.test.ts` | GAS-01 · ecuaciones › el gas que mueve un esfuerzo que no dispara entra y sale de la vía aérea: no ventila | passed | 0 |
| `unit/gasometria.test.ts` | GAS-07 · tamponamiento agudo: el bicarbonato sigue a la PaCO₂ en minutos › +1 mEq/L por cada 10 mmHg de hipercapnia aguda y −2 por cada 10 de hipocapnia aguda (reglas de Boston) | passed | 0 |
| `unit/gasometria.test.ts` | GAS-07 · tamponamiento agudo: el bicarbonato sigue a la PaCO₂ en minutos › en el EPOC hipercápnico crónico el bicarbonato habitual es el de su PaCO₂ habitual, no el de 40 | passed | 0 |
| `unit/gasometria.test.ts` | GAS-07 · tamponamiento agudo: el bicarbonato sigue a la PaCO₂ en minutos › el pH de equilibrio usa el bicarbonato de la PaCO₂ de equilibrio | passed | 0 |
| `unit/gasometria.test.ts` | GAS-05 · V̇A del último minuto › una ventilación regular da (VT − VD)·FR en cualquier fase del ciclo | passed | 0 |
| `unit/gasometria.test.ts` | GAS-05 · V̇A del último minuto › en apnea la V̇A baja y llega a 0 cuando las respiraciones salen de la ventana | passed | 0 |
| `unit/gasometria.test.ts` | GAS-02 · banco SC-01: la ventilación del pulmón fija la PaCO₂ › la primera respiración fija el equilibrio y la PaCO₂ se mantiene | passed | 435 |
| `unit/gasometria.test.ts` | GAS-02 · banco SC-01: la ventilación del pulmón fija la PaCO₂ › el CO₂ no realimenta la mecánica: presiones y volúmenes idénticos con otra gasometría | passed | 68 |
| `unit/gasometria.test.ts` | GAS-06 · equilibrio inicial con atrapamiento › se fija con la ventilación ya estable, no con la primera respiración | passed | 85 |
| `unit/gasometria.test.ts` | GAS-03 · cinética: la PaCO₂ sigue a la ventilación con el tramo lento de los tejidos › duplicar la frecuencia lleva la PaCO₂ hacia la mitad y, pasado el tramo rápido, recorre ≈ 63 % en una τ | passed | 143 |
| `unit/gasometria.test.ts` | GAS-03 · cinética: la PaCO₂ sigue a la ventilación con el tramo lento de los tejidos › más espacio muerto con el mismo VT sube la PaCO₂ de equilibrio | passed | 177 |
| `unit/gasometria.test.ts` | GAS-03 · cinética: la PaCO₂ sigue a la ventilación con el tramo lento de los tejidos › el espacio muerto de la vía aérea pesa más con VT bajos; el alveolar, igual con cualquier VT | passed | 0 |
| `unit/gasometria.test.ts` | GAS-04 · validación y reproducción › rechaza valores fuera de rango y claves desconocidas | passed | 1 |
| `unit/gasometria.test.ts` | GAS-04 · validación y reproducción › la sesión reproducida da la misma gasometría | passed | 101 |
| `unit/gasometria.test.ts` | GAS-08 · cinética de dos compartimentos (adulto real) › apnea: el primer minuto sube rápido y después 3,4–4,4 mmHg/min, como en los anestesiados con el tubo ocluido | passed | 24 |
| `unit/gasometria.test.ts` | GAS-08 · cinética de dos compartimentos (adulto real) › en equilibrio la sangre venosa queda ≈ 6 mmHg por encima de la arterial, y en proporción a la producción | passed | 31 |
| `unit/gasometria.test.ts` | GAS-08 · cinética de dos compartimentos (adulto real) › tras una hiperventilación aguda el primer minuto de apnea sube más: el gradiente venoarterial está abierto (Gentz) | passed | 69 |
| `unit/gasometria.test.ts` | GAS-08 · cinética de dos compartimentos (adulto real) › ±10 % de VT: la PaCO₂ apenas se mueve en diez respiraciones y recorre la mayor parte en 20 min; bajando, más lento | passed | 208 |
| `unit/gasometria.test.ts` | GAS-08 · cinética de dos compartimentos (adulto real) › la muestra arterial no oscila con cada respiración; el alvéolo sí | passed | 15 |
| `unit/gasometria.test.ts` | GAS-09 · aceleración docente del equilibrio › el tramo lento es ≈ 10 veces más corto que en el adulto real con cualquier V̇A habitual | passed | 0 |
| `unit/gasometria.test.ts` | GAS-09 · aceleración docente del equilibrio › el mismo camino en una décima parte del tiempo y hacia el mismo equilibrio | passed | 57 |
| `unit/gasometria.test.ts` | GAS-09 · aceleración docente del equilibrio › la muestra arterial tampoco oscila con la aceleración | passed | 16 |
| `unit/gasometria.test.ts` | GAS-09 · aceleración docente del equilibrio › banco: bajar la FR de 15 a 10 lleva la PaCO₂ a su nuevo equilibrio en minutos, no en media hora | passed | 392 |
| `unit/gasometria.test.ts` | GAS-AUD · la ventana de equilibrio y los bloqueos no inventan cinéticas › SC-02: la PaCO₂ a los 30 s no depende del paso (dt 2, 4 y 8 ms) | passed | 145 |
| `unit/gasometria.test.ts` | GAS-AUD · la ventana de equilibrio y los bloqueos no inventan cinéticas › SC-04: la PaCO₂ a los 30 s no depende del paso (dt 2, 4 y 8 ms) | passed | 141 |
| `unit/gasometria.test.ts` | GAS-AUD · la ventana de equilibrio y los bloqueos no inventan cinéticas › SC-09: la PaCO₂ a los 30 s no depende del paso (dt 2, 4 y 8 ms) | passed | 132 |
| `unit/gasometria.test.ts` | GAS-AUD · la ventana de equilibrio y los bloqueos no inventan cinéticas › el pH de equilibrio no cae durante un bloqueo inspiratorio (CC-03) | passed | 110 |
| `unit/gasometria.test.ts` | GAS-AUD-2 · la primera orden del alumno no congela una PaCO₂ sin asentar › SC-16 y CC-08: tocar la FiO₂ en el primer cuadro deja la PaCO₂ como sin tocar nada | passed | 460 |
| `unit/holdsDosUnidades.test.ts` | Cstat y resistencia insp. con dos unidades en paralelo: válidas y marcadas «aprox.» › bloqueo insp válido en un pulmón de dos unidades: cstat y raw traen reason twoCompartments y quality valid | passed | 54 |
| `unit/holdsDosUnidades.test.ts` | Cstat y resistencia insp. con dos unidades en paralelo: válidas y marcadas «aprox.» › un solo compartimento: mismas muestras sin la marca de aproximación | passed | 22 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › la huella se tomó con esta versión del motor, y sus sesiones se aceptan (U-46) | passed | 2 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › cubre todos los escenarios y ninguno más | passed | 1 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-01 · Exploración libre | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-02 · Menor compliance | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-03 · Mayor resistencia espiratoria | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-04 · Mayor resistencia inspiratoria | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-05 · Esfuerzo débil | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-09 · Oclusión de ensayo | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-18 · Doble disparo y esfuerzos que no llegan | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-17 · Dos pulmones en uno | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-16 · Espiración estrangulada | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-15 · Titular la PEEP sobre la curva P-V | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-14 · La meseta que sigue bajando | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-10 · Maniobra inválida | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-12 · Sensor de O2 sesgado | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-24 · Disparo reverso | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-13 · Presión control: la misma mecánica, otra variable controlada | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-19 · Presión de soporte: el paciente manda | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-20 · Ciclado tardío: el ventilador inspira más que el paciente | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-21 · Ventilación protectora: la presión de distensión y la potencia | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-22 · Fuga en el circuito: lo que entra no es lo que vuelve | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-23 · Desconexión: sin presión y sin volumen | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-25 · Reclutamiento y PEEP decremental | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-26 · Hambre de flujo | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-27 · Ciclado precoz | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › SC-P · Referencia de tus fotografías | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-01 · Presión pico alta | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-02 · Exacerbación de EPOC | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-03 · SDRA: volumen corriente protector | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-04 · PEEP decremental tras reclutamiento | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-05 · Hipercapnia con pulmones sanos | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-06 · Destete difícil en EPOC | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-07 · Taquipnea en una paciente sedada | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-08 · Incomodidad en presión de soporte | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-09 · Meseta alta en obesidad mórbida | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-10 · Elegir la PEEP en un SDRA | passed | 0 |
| `unit/huella.test.ts` | HUE-01 · la física de cada escenario no cambia sin querer › CC-11 · Alarmas de apnea en el destete | passed | 0 |
| `unit/humanize.test.ts` | textos internos del motor › traduce todos los códigos de razón emitidos por engine, history y app | passed | 2 |
| `unit/humanize.test.ts` | textos internos del motor › el motivo breve de una casilla cabe en su línea y nunca corta una palabra | passed | 1 |
| `unit/humanize.test.ts` | textos internos del motor › el mismo código se explica según la medición: al índice de estrés no le falta una resta | passed | 1 |
| `unit/humanize.test.ts` | textos internos del motor › traduce la mecánica del escenario a etiquetas y capitaliza la frase | passed | 1 |
| `unit/humanize.test.ts` | textos internos del motor › nombra el modo CPAP/PS y sus ajustes con su escala y unidad, no con cmH₂O para todo | passed | 0 |
| `unit/humanize.test.ts` | textos internos del motor › omite la razón user al pausar y no expone comandos internos rechazados | passed | 0 |
| `unit/impulsoQuimico.test.ts` | IQ-01 · el quimiorreceptor del generador › factor 1 a la PaCO₂ habitual, 0 en el umbral apneico y por debajo, lineal entre ambos y con tope | passed | 49 |
| `unit/impulsoQuimico.test.ts` | IQ-01 · el quimiorreceptor del generador › en el umbral apneico no hay esfuerzo: la Pmus queda plana | passed | 156 |
| `unit/impulsoQuimico.test.ts` | IQ-01 · el quimiorreceptor del generador › el receptor ve la PaCO₂ con retardo y luego la filtra con su constante de tiempo | passed | 34 |
| `unit/impulsoQuimico.test.ts` | IQ-01 · el quimiorreceptor del generador › el factor se fija al empezar cada esfuerzo: dentro de un pulso no cambia | passed | 205 |
| `unit/impulsoQuimico.test.ts` | IQ-01 · el quimiorreceptor del generador › sin `chemo` el generador no cambia: la misma Pmus con cualquier PaCO₂ | passed | 297 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › los valores por omisión son los del banco: brecha 6, retardo 6 s, τ 20 s, tope 3 y sin piso | passed | 16 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › al encenderse, el receptor parte de la PaCO₂ habitual con su retardo lleno: la PaCO₂ de ahora llega a los 6 s | passed | 1 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › un tope que no es el de omisión se respeta | passed | 140 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › con variabilidad el impulso también escala cada esfuerzo: en el umbral apneico no hay ninguno | passed | 608 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › la contracción espiratoria activa se escala con el mismo factor que la inspiratoria | passed | 390 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › la PaCO₂ habitual es la del paciente, no 40: un retenedor crónico (60) respira con su amplitud a 60 | passed | 274 |
| `unit/impulsoQuimico.test.ts` | IQ-04 · lo que una mutación dejaba pasar (revisión física) › si el impulso se enciende con la gasometría aún fijando su equilibrio, el receptor espera a que termine | passed | 384 |
| `unit/impulsoQuimico.test.ts` | IQ-05 · piso de vigilia (`minFactor`, E-150) › con piso 1 la hipocapnia no baja el esfuerzo, y sobre la habitual sube con la misma pendiente | passed | 328 |
| `unit/impulsoQuimico.test.ts` | IQ-05 · piso de vigilia (`minFactor`, E-150) › un piso intermedio deja esfuerzo bajo el umbral apneico, y no cambia lo que hay entre ambos | passed | 109 |
| `unit/impulsoQuimico.test.ts` | IQ-02 · validación › acepta los valores por omisión y rechaza los que salen de su rango | passed | 1 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › apagado: sin `chemo` (o con la clave vacía) el esfuerzo es el de siempre, aunque la PaCO₂ se aparte | passed | 39098 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › zona rítmica estable, PS 5: sin respiración periódica, respaldo ni esfuerzos perdidos | passed | 16667 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › zona rítmica estable, PS 8: sin respiración periódica, respaldo ni esfuerzos perdidos | passed | 14010 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › zona rítmica estable, PS 10: sin respiración periódica, respaldo ni esfuerzos perdidos | passed | 5943 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › zona rítmica estable, A/C VC 500 × 12: sin respiración periódica, respaldo ni esfuerzos perdidos | passed | 6165 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › infraasistencia (PS 5): el esfuerzo sube y la PaCO₂ sube menos que con el impulso fijo | passed | 12071 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › sobreasistencia (PS 15): el esfuerzo cae, llega la apnea y el respaldo, y la PaCO₂ apenas baja | passed | 17497 |
| `unit/impulsoQuimico.test.ts` | IQ-03 · el lazo cerrado en el motor (valores por omisión) › sobreasistencia (PS 20): el esfuerzo cae, llega la apnea y el respaldo, y la PaCO₂ apenas baja | passed | 8679 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › mueve el flujo al final de la espiración ≈ ±2 L/min, como el grupo sin autodisparo de Imanaka (2,0 ± 0,9) | passed | 148 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › la meseta y la PEEP total se leen promediando un ciclo cardíaco: el mismo número que sin latido | passed | 98 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › no cuenta como esfuerzo: en un paciente pasivo el bloqueo sigue siendo de mecánica pasiva | passed | 38 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › la constante de tiempo se sigue midiendo: la recta se ajusta junto con el latido | passed | 105 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › en la EPOC de CC-02 no se da una τ: con limitación al flujo y ese tejido el vaciamiento no es exponencial (E-149) | passed | 294 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › el índice de estrés se lee descontando el latido: el mismo número que sin latido, respiración a respiración | passed | 93 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › en CC-01, 02, 03, 05 y 09 el latido cae en otro punto de cada respiración, al abrir y con la solución; CC-10 no, a propósito | passed | 0 |
| `unit/latido.test.ts` | LAT · oscilación cardiogénica › rechaza frecuencias y amplitudes fuera de rango | passed | 0 |
| `unit/lazyView.test.ts` | secciones cargadas bajo demanda › comparte la carga en curso y no renderiza si se abandona la sección antes de terminar | passed | 12 |
| `unit/lazyView.test.ts` | secciones cargadas bajo demanda › un fallo no vuelve a importar desde render y explica que la recuperación reinicia la simulación | passed | 3 |
| `unit/leccion.test.ts` | LEC-01 · cumplir un objetivo se anuncia, salvo lo que ya se cumplía al abrir › dice cuál es y cuántos van | passed | 1 |
| `unit/leccion.test.ts` | LEC-01 · cumplir un objetivo se anuncia, salvo lo que ya se cumplía al abrir › el último anuncia la secuencia completa y dónde repasarla | passed | 0 |
| `unit/leccion.test.ts` | LEC-01 · cumplir un objetivo se anuncia, salvo lo que ya se cumplía al abrir › un objetivo de texto largo cabe en un aviso de una línea | passed | 0 |
| `unit/leccion.test.ts` | LEC-01 · cumplir un objetivo se anuncia, salvo lo que ya se cumplía al abrir › en SC-01 nada se cumple al abrir: el primer bloqueo se anuncia aunque llegue en el primer segundo | passed | 57 |
| `unit/leccion.test.ts` | LEC-01 · cumplir un objetivo se anuncia, salvo lo que ya se cumplía al abrir › en SC-13 el primer objetivo ya se cumple con el primer cuadro visible, y sólo ése se calla | passed | 22 |
| `unit/leccion.test.ts` | LEC-02 · toda tarea nombra una prueba que existe › SC-09 no pide deshacer una perturbación automática que no aparece en Eventos | passed | 0 |
| `unit/leccion.test.ts` | LEC-02 · toda tarea nombra una prueba que existe › cada `test` de cada lección está en la tabla de pruebas | passed | 1 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › banco pasivo (SC-01): nada que anotar y el flujo vuelve a cero | passed | 239 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › SC-18: Ti neural 2 s frente a Ti mecánico 1 s da dobles disparos; con Rexp 75 ninguno vuelve a disparar | passed | 502 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › un esfuerzo regular a 48–50/min no es un doble disparo: espira 0,76–0,81 s, el doble que las apiladas de SC-18 | passed | 664 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › «Esfuerzo inefectivo» (Pmus 3 a 20/min, Rexp 35): esfuerzos inefectivos, sin dobles ni autodisparos | passed | 354 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › SC-22: la fuga dispara respiraciones que nadie pidió | passed | 1469 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › SC-09: desde la oclusión, cada inspiración se corta por Pmáx | passed | 104 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › CC-02: el flujo espiratorio no vuelve a cero y la lectura manda a medir la PEEP total | passed | 855 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › lo medido vale mientras la PEEP total siga siendo ésa: caduca por lo que la mueve, no por un ajuste cualquiera | passed | 3126 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › con flujo limitado, otra PEEP caduca la medida aunque la total no se mueva: la intrínseca es otra | passed | 751 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › resuelto, el latido no hace pasar por aire atrapado lo que el caso da por bueno | passed | 603 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › CC-06 y CC-08 sin responder: las asincronías se marcan como «Asincronía», sin su nombre, su porqué ni su remedio | passed | 272 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › CC-02 sin responder: la lectura dice lo que hace el flujo, sin nombrar el aire atrapado ni mandar a medirlo | passed | 241 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › SC-20: el soporte sigue cuando el esfuerzo ya terminó y la lectura dice «ciclado tardío» y que se suba el % de ciclado | passed | 229 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › SC-24: cada mandatoria evoca una contracción («disparo reverso»), y la apilada no se atribuye a que el paciente siguiera inspirando | passed | 185 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › VC con VT 400 y Pmus 12: el paciente pide más flujo del que entrega el equipo («hambre de flujo») | passed | 450 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › SC-10: el esfuerzo que llega 0,2 s después de la mandatoria hunde la Pva desde lo que ya había subido («hambre de flujo») | passed | 315 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › PS con ciclado al 60 % y Ti neural 1,4 s: el soporte corta mientras el paciente sigue inspirando («ciclado precoz») | passed | 243 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › CC-08: con ciclado al 5 % la lectura dice «ciclado tardío»; con el 25 % de la solución, casi nunca | passed | 621 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › CC-08 con ciclado al 5 %: la línea bajo el equipo sigue diciendo «Esfuerzo inefectivo» aunque la misma respiración cicle tarde | passed | 483 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › controles negativos: SC-01, SC-13 y SC-19 no dan lecturas nuevas en 60 s; el disparo reverso nunca sale en SC-18, CC-06 ni CC-08 | passed | 1656 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › el disparo reverso no se afirma sobre esfuerzos propios que caen a latencia fija al tocar la FR; con acoplamiento 1:2 sí | passed | 2171 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › el frenazo del flujo espiratorio con el esfuerzo vivo también delata el ciclado precoz (traza sintética) | passed | 0 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › en soporte sin esfuerzo la curva plana se explica; con esfuerzo, frecuencia mínima, respaldo o en A/C, calla | passed | 78 |
| `unit/lecturaEnVivo.test.ts` | LEC-V · la lectura en vivo nombra lo que pasa en la curva › los rótulos sobre la curva son cortos | passed | 409 |
| `unit/lienzo.test.ts` | LIE-01 · el lienzo se rehace cuando cambia la densidad de la pantalla › pasa de 1× a 2× y vuelve, sin perder su tamaño lógico | passed | 2 |
| `unit/lienzo.test.ts` | LIE-01 · el lienzo se rehace cuando cambia la densidad de la pantalla › por encima de 2× se queda en 2× (el coste de pintar crece con el cuadrado) | passed | 0 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › con músculo y meseta estable el equipo publica lo que mide; el modelo la marca como no pasiva | passed | 17 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › Aula: las tarjetas conservan el número del equipo y añaden el aviso del modelo sólo con esfuerzo | passed | 11 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › detecta esfuerzo al arranque del bloqueo aunque desaparezca antes de la ventana final | passed | 5 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › control pasivo: Pplat15, Cstat50, deltaP10 | passed | 3 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › Plimit 12: balance por canal y flujo final | passed | 44 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › Plimit 100: balance por canal y flujo final | passed | 37 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › AC_VC: reproducción determinista con fuga y oclusión | passed | 341 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › AC_PC: reproducción determinista con fuga y oclusión | passed | 287 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › CPAP_PS: reproducción determinista con fuga y oclusión | passed | 130 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › oclusión con fuga 0: Paw es presión del nodo, Q ventilador cero | passed | 22 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › oclusión con fuga 6: Paw es presión del nodo, Q ventilador cero | passed | 125 |
| `unit/measurementFidelity.test.ts` | fidelidad de medición: señal, validez y canales › VTi cero no produce porcentaje válido ni una etiqueta UI válida | passed | 7 |
| `unit/measurementFidelity.test.ts` | cierre de coherencia de pausa y SC-18 › pausa estable: conserva presión observada; esfuerzo=false | passed | 6 |
| `unit/measurementFidelity.test.ts` | cierre de coherencia de pausa y SC-18 › pausa estable: conserva presión observada; esfuerzo=true | passed | 6 |
| `unit/measurementFidelity.test.ts` | cierre de coherencia de pausa y SC-18 › pausa: no pierde el esfuerzo inicial aunque la cola y Pmus final sean pasivos | passed | 6 |
| `unit/measurementFidelity.test.ts` | cierre de coherencia de pausa y SC-18 › SC-18: el objetivo acepta la maniobra con esfuerzo tras la perturbación, no cancelaciones ni resultados previos | passed | 115 |
| `unit/measurementFidelity.test.ts` | MED-VTE · el VT espirado es la integral con signo del flujo que ve el sensor › sin fuga, en régimen sale lo que entró: con latido, esfuerzos que no disparan o espiración activa | passed | 4057 |
| `unit/measurementFidelity.test.ts` | MED-VTE · el VT espirado es la integral con signo del flujo que ve el sensor › con el VT programado, el paciente del caso con latido devuelve exactamente lo insuflado | passed | 103 |
| `unit/mecanica.test.ts` | MEC-01 · la resistencia sale de la misma oclusión que la distensibilidad › en el banco lineal da exactamente el número del modelo | passed | 50 |
| `unit/mecanica.test.ts` | MEC-01 · la resistencia sale de la misma oclusión que la distensibilidad › al triplicar la resistencia el número la sigue, y la distensibilidad no se mueve | passed | 60 |
| `unit/mecanica.test.ts` | MEC-01 · la resistencia sale de la misma oclusión que la distensibilidad › la resistencia inspiratoria NO predice el vaciamiento, y por eso la constante se mide aparte | passed | 28 |
| `unit/mecanica.test.ts` | MEC-02 · cuando la resta no mide una resistencia, no se publica un número › en presión control no hay un caudal único que dividir, y se dice | passed | 29 |
| `unit/mecanica.test.ts` | MEC-02 · cuando la resta no mide una resistencia, no se publica un número › con Plimit recortando la entrega tampoco, aunque el modo sea volumen control | passed | 35 |
| `unit/mecanica.test.ts` | MEC-02 · cuando la resta no mide una resistencia, no se publica un número › con esfuerzo durante la rampa la resta ya no es sólo del pulmón | passed | 32 |
| `unit/mecanica.test.ts` | MEC-02 · cuando la resta no mide una resistencia, no se publica un número › si la meseta se rechaza, la resistencia y la constante caen con ella | passed | 37 |
| `unit/mecanica.test.ts` | MEC-03 · la constante de tiempo se lee en la curva, y sólo si la curva es una recta › en un compartimento lineal sale exactamente (Rexp + Rrama) × C, sin ninguna maniobra | passed | 46 |
| `unit/mecanica.test.ts` | MEC-03 · la constante de tiempo se lee en la curva, y sólo si la curva es una recta › en el obstructivo sale la resistencia espiratoria, que es el triple de la inspiratoria | passed | 25 |
| `unit/mecanica.test.ts` | MEC-03 · la constante de tiempo se lee en la curva, y sólo si la curva es una recta › con la espiración estrangulada la recta deja de ajustar y no se publica un número | passed | 117 |
| `unit/mecanica.test.ts` | MEC-03 · la constante de tiempo se lee en la curva, y sólo si la curva es una recta › con tejido viscoelástico tampoco: la relajación sigue durante toda la espiración | passed | 45 |
| `unit/mecanica.test.ts` | MEC-03 · la constante de tiempo se lee en la curva, y sólo si la curva es una recta › si el paciente hace fuerza durante la espiración, el vaciamiento no es pasivo y se dice | passed | 50 |
| `unit/mechanicsPresets.test.ts` | PRE · presets de mecánica del paciente › K₂ crece al bajar el diámetro del TET | passed | 2 |
| `unit/mechanicsPresets.test.ts` | PRE · presets de mecánica del paciente › todos los presets caben en los rangos de sus deslizadores | passed | 1 |
| `unit/mechanicsPresets.test.ts` | PRE · presets de mecánica del paciente › los grupos de paciente cubren cada control fisiológico exactamente una vez | passed | 1 |
| `unit/mechanicsPresets.test.ts` | PRE · presets de mecánica del paciente › 'none' reproduce los valores por omisión (sin viscoelasticidad, sin tubo) | passed | 0 |
| `unit/mechanicsPresets.test.ts` | PRE · el control de compliance actúa también sobre la curva sigmoidea › duplicar C duplica la capacidad de la curva y conserva sus codos | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-01 · meseta anotada: los corchetes salen del resultado del bloqueo › SC-01 con VT 500: R·Q = Ppico − Pplat ≈ 5 y ΔP = Pplat − PEEPe ≈ 10, las cifras del ProcedureResult | passed | 139 |
| `unit/mesetaAnotada.test.ts` | MES-01 · meseta anotada: los corchetes salen del resultado del bloqueo › nada si la meseta no es válida, si hubo esfuerzo o si la respiración no es la del bloqueo | passed | 67 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › con hueco tras la meseta, los rótulos van a su derecha, sin pisarse ni salirse del panel | passed | 1 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › si ahí ya hay un rótulo («cambio de paciente», una marca de modo), se desplaza o cambia de lado sin pisarlo | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › sin hueco a la derecha (la meseta acaba en el borde), los rótulos van a la izquierda | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › en las curvas del teléfono la resta entera no cabe; con la cifra sola, sí | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › medida con el bloqueo espiratorio, la PEEPtot conserva su nombre: es la cifra que se fue a buscar | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › cada resta se escribe junto a su corchete: «R·Q», nunca en el tramo de ΔP | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › con tramos cortos (R·Q de 1 cmH₂O) los dos rótulos se separan una línea | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › no tacha la traza: si la siguiente respiración sube por donde iría un rótulo, busca otro sitio | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › nunca encima de otro rótulo ni de un punto: si no cabe, el corchete queda sin nombre | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › con la Ppico junto al techo o la PEEP junto al suelo, los nombres se arriman al borde del panel (SC-P) | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › antes que pasar por encima de un nombre, los corchetes se quedan sin alguno de los suyos (SC-25 con 24 s) | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › si a un lado de la columna no cabe, el rótulo va al otro | passed | 0 |
| `unit/mesetaAnotada.test.ts` | MES-02 · regla de colocación de los corchetes › un punto en la columna no la descarta: el de PEEPtot está en el nivel donde acaba (SC-01 a 24 s) | passed | 0 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › no hay frame | passed | 1 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › en espera | passed | 32 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › muestra ausente | passed | 20 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › traduce quality=valid a tono ok y etiqueta «Válido» | passed | 10 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › traduce quality=stale a tono warn y etiqueta «Antiguo» | passed | 10 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › traduce quality=inProgress a tono warn y etiqueta «En curso» | passed | 10 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › traduce quality=invalid a tono warn y etiqueta «No válido» | passed | 11 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › traduce quality=unavailable a tono off y etiqueta «No disponible» | passed | 10 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › un valor válido del modo anterior se lee «Antiguo», con el motivo en el detalle | passed | 10 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › seguirCambioDeModo: del modo anterior hasta la primera respiración nueva; FiO₂ y el bloqueo nunca | passed | 11 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › abrevia el origen ventilator | passed | 9 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › abrevia el origen airwayModule | passed | 10 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › abrevia el origen procedure | passed | 9 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › abrevia el origen derivedModel | passed | 9 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › abrevia el origen fixture | passed | 9 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › sin bloqueo inspiratorio | passed | 9 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › muestra válida de bloqueo informa el tiempo transcurrido y conserva el detalle completo | passed | 16 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › bloqueo existente sin muestra | passed | 13 |
| `unit/metricStatus.test.ts` | metricStatus · calidad compacta y procedencia › bloqueo inspiratorio no válido | passed | 18 |
| `unit/metricStatus.test.ts` | DATA_TABLE_GROUPS · cobertura de la tabla › incluye todas las mediciones exactamente una vez | passed | 1 |
| `unit/metricasEquipo.test.ts` | MON · FR y VMesp: el último minuto más una respiración › la ventana cubre un minuto entero y no más de una respiración de sobra, a cualquier FR | passed | 447 |
| `unit/metricasEquipo.test.ts` | MON · FR y VMesp: el último minuto más una respiración › tras bajar el VT, el VMesp tarda un minuto en asentarse: a los 30 s va por la mitad del camino | passed | 169 |
| `unit/metricasEquipo.test.ts` | MON · resolución de pantalla del equipo › VMesp en pasos de 0,01 hasta 1 L/min y de 0,1 desde ahí; VT en pasos de 0,1 mL bajo 50 | passed | 0 |
| `unit/metricasEquipo.test.ts` | MON · en alarma, el límite violado se muestra junto al valor › VTesp bajo el límite de 600 mL: la casilla dice «Mín. 600»; sin alarma, nada | passed | 18 |
| `unit/metricasEquipo.test.ts` | MON · en alarma, el límite violado se muestra junto al valor › Pmáx alcanzada: la casilla de Ppico dice «Máx.» con el valor de Pmáx | passed | 23 |
| `unit/numericSteps.test.ts` | pasos numéricos según las reglas del perfil adulto › cruza el escalón de VT de 300 a 325 mL y vuelve a 300 | passed | 2 |
| `unit/numericSteps.test.ts` | pasos numéricos según las reglas del perfil adulto › un campo requerido vacío vuelve al mínimo al decrementar | passed | 0 |
| `unit/numericSteps.test.ts` | pasos numéricos según las reglas del perfil adulto › conserva Off en el mínimo y sube desde Off al mínimo permitido | passed | 0 |
| `unit/numericSteps.test.ts` | pasos numéricos según las reglas del perfil adulto › convierte Off y los límites de VT entre índices del deslizador y valores | passed | 0 |
| `unit/numericSteps.test.ts` | NUM-COMA · el número escrito se lee con coma o con punto, y lo demás no es un número › acepta coma y punto decimales, signo y espacios alrededor | passed | 0 |
| `unit/numericSteps.test.ts` | NUM-COMA · el número escrito se lee con coma o con punto, y lo demás no es un número › rechaza lo que no es un número en vez de recortarlo | passed | 0 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-15 · la Cstat pasa por un máximo: a PEEP 18 ya no llega a 70 y a PEEP 15 sí; los tres objetivos se cumplen | passed | 764 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-16 · la PEEP total la fija el colapso: con PEEP 3 y con 8 queda entre 9 y 10, y la intrínseca cae de ≈ 6 a menos de 2 | passed | 2367 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-04 · Plimit recorta la entrega: los tres objetivos se cumplen | passed | 374 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-05 · esfuerzos que no disparan: los tres objetivos se cumplen | passed | 285 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-19 · presión de soporte: espontáneas, PS a 15 y apnea con recuperación | passed | 422 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-20 · ciclado tardío: el Ti supera al esfuerzo hasta subir el ciclaje al 50 % | passed | 277 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-21 · ventilación protectora: ΔP alta, VT reducido con ΔP < 15 y potencia bajo 15 J/min | passed | 575 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-22 · fuga: se ve en la tabla, dispara sola y se calla subiendo el umbral | passed | 2413 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-23 · desconexión: alarma, reconexión que la resuelve y reconocimiento que limpia la banda | passed | 179 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-17 · pendelluft: la meseta corta que se pide es una que el equipo acepta | passed | 786 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › un objetivo que no se cumple ya no bloquea a los que vienen detrás | passed | 29 |
| `unit/objetivos.test.ts` | OBJ · las lecciones se pueden terminar › SC-09 · la lección de alarmas sigue siendo terminable con los límites puestos | passed | 406 |
| `unit/objetivos.test.ts` | ALM · los límites por omisión vigilan sin molestar › ninguno viene en Off salvo la PEEP espiratoria, como en las fotografías | passed | 0 |
| `unit/objetivos.test.ts` | ALM · los límites por omisión vigilan sin molestar › sólo el escenario de asincronías alarma, y por lo que debe | passed | 14080 |
| `unit/objetivos.test.ts` | OBJ · las comparaciones exigen la cronología que piden › SC-02 · «antes del cambio» rechaza una meseta medida después (el falso logro) | passed | 0 |
| `unit/objetivos.test.ts` | OBJ · las comparaciones exigen la cronología que piden › SC-02 · la tarea de PEEP exige llegar a 8 y medir la meseta después del ajuste | passed | 0 |
| `unit/objetivos.test.ts` | OBJ · las comparaciones exigen la cronología que piden › SC-25 · la decremental exige una medida previa a la apertura y otra posterior | passed | 0 |
| `unit/objetivos.test.ts` | OBJ · las comparaciones exigen la cronología que piden › SC-25 · la medida «dereclutada» deja de contar una vez abierto el pulmón | passed | 0 |
| `unit/objetivos.test.ts` | OBJ · las comparaciones exigen la cronología que piden › SC-02 en el simulador: medir sólo después de los 20 s deja «antes» sin cumplir | passed | 103 |
| `unit/occlusionVariability.test.ts` | la pausa conserva Pmus inicial al cruzar la frontera de un período variable | passed | 31 |
| `unit/oxigenacion.test.ts` | OXI-01 · curva de disociación (Severinghaus 1979) › la ecuación da los puntos de la curva estándar y su inversa vuelve al mismo PO₂ | passed | 29 |
| `unit/oxigenacion.test.ts` | OXI-02 · adulto sano en aire ambiente › PaO₂ 85–100 mmHg, SaO₂ ≥ 96 %, PaO₂/FiO₂ > 400 y gradiente A-a normal | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-02 · adulto sano en aire ambiente › la sangre venosa cierra el balance de Fick: CaO₂ − CvO₂ = VO₂/GC | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-03 · ecuación del gas alveolar: la hipoventilación también baja la PaO₂ › PaCO₂ + 20 mmHg → PAO₂ − 25 mmHg con R 0,8, y la PaO₂ cae | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-04 · el shunt no responde a la FiO₂; el V/Q bajo, sí › shunt 30 %: de FiO₂ 0,5 a 1,0 la PaO₂ sube menos de 50 mmHg y no llega a una PaO₂/FiO₂ normal | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-04 · el shunt no responde a la FiO₂; el V/Q bajo, sí › V/Q bajo con el mismo gasto y sin shunt: la misma subida de FiO₂ la lleva sobre 300 | passed | 1 |
| `unit/oxigenacion.test.ts` | OXI-04b · cifras frente a un cálculo independiente › shunt 30 %, FiO₂ 0,5 | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-04b · cifras frente a un cálculo independiente › shunt 30 %, FiO₂ 1,0 | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-04b · cifras frente a un cálculo independiente › V/Q bajo 30 %, FiO₂ 0,5 | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-04b · cifras frente a un cálculo independiente › V/Q bajo 30 %, FiO₂ 1,0 | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-04c · cinética › sigue a su equilibrio con τ = 30 s: a un τ ha recorrido el 63 % del camino | passed | 51 |
| `unit/oxigenacion.test.ts` | OXI-04c · cinética › mientras la gasometría fija el estado inicial no hay retraso | passed | 4 |
| `unit/oxigenacion.test.ts` | OXI-04c · cinética › el equilibrio que se informa usa la PaCO₂ de equilibrio, no la de ahora | passed | 1 |
| `unit/oxigenacion.test.ts` | OXI-05 · el shunt reclutable depende de la fracción reclutada › shunt = base + reclutable × (1 − reclutado) | passed | 1 |
| `unit/oxigenacion.test.ts` | OXI-05 · el shunt reclutable depende de la fracción reclutada › sin parte reclutable, abrir no cambia nada | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-06 · límites del modelo › la PAO₂ no baja del suelo aunque la PaCO₂ sea absurda, y todo sigue siendo finito | passed | 0 |
| `unit/oxigenacion.test.ts` | OXI-06 · límites del modelo › la validación rechaza un shunt imposible y una clave desconocida | passed | 2 |
| `unit/oxigenacion.test.ts` | OXI-07 · en el motor › SC-01 arranca ya en su equilibrio y se mantiene en él | passed | 487 |
| `unit/oxigenacion.test.ts` | OXI-07 · en el motor › subir la FiO₂ sube la PaO₂ en segundos, no al instante: sigue al mezclador y a la muestra arterial | passed | 1213 |
| `unit/oxigenacion.test.ts` | OXI-07 · en el motor › en apnea la PaO₂ cae, porque sube la PaCO₂ | passed | 464 |
| `unit/oxigenacion.test.ts` | OXI-07 · en el motor › es determinista: dos corridas dan la misma cifra | passed | 392 |
| `unit/oxigenacion.test.ts` | OXI-07 · en el motor › la oxigenación no realimenta la mecánica: otro shunt deja la misma presión y el mismo volumen | passed | 300 |
| `unit/oxigenacion.test.ts` | OXI-08 · CC-03: un SDRA moderado y poco reclutable › arranca con PaO₂/FiO₂ ≈ 140 (Berlín moderado), la de su viñeta, y subir la PEEP casi no la cambia | passed | 614 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-01: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 316 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-02: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 101 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-03: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 419 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-04: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 140 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-05: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 428 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-09: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 55 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-18: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 179 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-17: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 443 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-16: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 571 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-15: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 322 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-14: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 307 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-10: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 382 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-12: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 38 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-24: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 203 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-13: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 162 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-19: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 393 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-20: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 383 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-21: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 266 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-22: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 2322 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-23: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 272 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-25: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 277 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-26: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 197 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-27: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 289 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-P: el pH que se ve está entre 7,30 y 7,50 hasta que la lección cambia al paciente | passed | 227 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-21 parte con pH 7,45 ± 0,02 | passed | 109 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-01: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 125 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-02: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 82 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-03: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 92 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-04: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 81 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-05: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 101 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-09: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 123 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-18: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 121 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-17: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 128 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-16: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 262 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-15: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 124 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-14: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 126 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-10: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 130 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-12: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 176 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-24: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 186 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-13: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 177 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-19: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 220 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-20: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 185 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-21: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 110 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-22: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 1035 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-23: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 109 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-25: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 69 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-26: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 76 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-27: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 118 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › SC-P: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 74 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-01: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 150 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-02: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 473 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-03: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 130 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-04: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 141 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-05: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 94 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-06: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 214 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-07: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 1597 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-08: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 156 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-09: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 121 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-10: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 166 |
| `unit/oxigenacion.test.ts` | OXI-11 · ningún escenario arranca con un paciente que nadie dejaría así › CC-11: SaO₂ ≥ 90 % a los 30 s, con su FiO₂ | passed | 288 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › SC-24: un SDRA moderado de Berlín, 100 < PaO₂/FiO₂ ≤ 200 | passed | 1374 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › SC-25: un SDRA moderado de Berlín, 100 < PaO₂/FiO₂ ≤ 200 | passed | 1029 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-03: un SDRA moderado de Berlín, 100 < PaO₂/FiO₂ ≤ 200 | passed | 1533 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-04: un SDRA moderado de Berlín, 100 < PaO₂/FiO₂ ≤ 200 | passed | 1279 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-10: un SDRA moderado de Berlín, 100 < PaO₂/FiO₂ ≤ 200 | passed | 1269 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-02: EPOC con FiO₂ 0,3 y SaO₂ entre 88 y 94 %; ya no oxigena como un pulmón sano | passed | 2850 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-06: EPOC con FiO₂ 0,3 y SaO₂ entre 88 y 94 %; ya no oxigena como un pulmón sano | passed | 1363 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-08: EPOC con FiO₂ 0,3 y SaO₂ entre 88 y 94 %; ya no oxigena como un pulmón sano | passed | 1270 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › SC-20: EPOC con FiO₂ 0,3 y SaO₂ entre 88 y 94 %; ya no oxigena como un pulmón sano | passed | 1145 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › la EPOC con FiO₂ 0,23 da una PaO₂ dentro de lo que midió Díaz (1997) con ventilación no invasiva: 57 ± 9 mmHg | passed | 3557 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › la EPOC queda dentro de lo que midió Barberà (1997) en la exacerbación: PaO₂/FiO₂ 245 ± 58, sin más shunt que un sano | passed | 6749 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-01: la neumonía tiene el shunt y la V/Q baja que midió Gea (1991) en las ventiladas; con FiO₂ 0,4, SaO₂ de 90 a 95 % | passed | 1073 |
| `unit/oxigenacion.test.ts` | OXI-12 · la oxigenación de cada paciente es la de su diagnóstico (E-154) › CC-09: la obesidad mórbida oxigena peor que un pulmón sano con la misma FiO₂ | passed | 856 |
| `unit/oxigenoEquipo.test.ts` | O2-URM · mezclador, sensor y pantalla de FiO2 › el mezclador no salta: de 21 a 90 % llega al 90 % del paso en menos de 30 s, no al instante | passed | 69 |
| `unit/oxigenoEquipo.test.ts` | O2-URM · mezclador, sensor y pantalla de FiO2 › la FiO2 mostrada es la media móvil de 10 s del sensor: un salto se ve como una rampa de 10 s | passed | 49 |
| `unit/patientControls.test.ts` | Controles del paciente › en SC-24, escribir 0 en «Esfuerzo (Pmus)» conserva el disparo reverso | passed | 72 |
| `unit/patientControls.test.ts` | Controles del paciente › un paciente pasivo sigue apagado al escribir 0 | passed | 1 |
| `unit/patientControls.test.ts` | Controles del paciente › la variabilidad del esfuerzo muestra la mayor de las dos | passed | 0 |
| `unit/patientControls.test.ts` | Controles del paciente › la latencia sin disparo reverso no crea uno de amplitud 0 | passed | 1 |
| `unit/patientControls.test.ts` | Controles del paciente › los parámetros de una función apagada piden activarla primero | passed | 0 |
| `unit/patientControls.test.ts` | Controles del paciente › los extremos de los deslizadores llevan coma decimal | passed | 1 |
| `unit/patientProfiles.test.ts` | Perfiles del paciente › resuelve los escenarios de referencia y coincide con cada estado propio | passed | 2 |
| `unit/patientProfiles.test.ts` | Perfiles del paciente › compara ignorando claves indefinidas y con tolerancia numérica | passed | 0 |
| `unit/patientProfiles.test.ts` | Perfiles del paciente › genera hints desde los parámetros del escenario | passed | 14 |
| `unit/patientProfiles.test.ts` | Perfiles del paciente › resume bajo el nombre lo que define al perfil: C y R si es pasivo, el esfuerzo si respira | passed | 0 |
| `unit/patientProfiles.test.ts` | PRF-03 · «Obstructivo» es sólo lo que dicen sus cifras: compliance y resistencias, sin colapso › no hereda el colapso de SC-16 ni una resistencia que crece al vaciarse | passed | 0 |
| `unit/patientProfiles.test.ts` | PRF-03 · «Obstructivo» es sólo lo que dicen sus cifras: compliance y resistencias, sin colapso › con FR 15 la PEEP intrínseca es ≈ 2.4, y la constante de tiempo, los 1,98 s de (30 + 3)·0,060 | passed | 235 |
| `unit/patientProfiles.test.ts` | PRF-03 · «Obstructivo» es sólo lo que dicen sus cifras: compliance y resistencias, sin colapso › con FR 25 la PEEP intrínseca es ≈ 5.7, y la constante de tiempo, los 1,98 s de (30 + 3)·0,060 | passed | 192 |
| `unit/patientProfiles.test.ts` | PRF-02 · «Esfuerzo inefectivo»: esfuerzos que se ven y no disparan › con el banco (FR 15, disparo 2 L/min) ningún esfuerzo dispara, pero mueve la presión y el flujo | passed | 1192 |
| `unit/patientProfiles.test.ts` | PRF-02 · «Esfuerzo inefectivo»: esfuerzos que se ven y no disparan › con SC-05 (FR 12, disparo 3 L/min) ningún esfuerzo dispara, pero mueve la presión y el flujo | passed | 1204 |
| `unit/patientProfiles.test.ts` | PRF-01 · el perfil que respira lleva el ritmo en A/C › sólo «Esfuerzo normal» pide FR: 12/min, cuyo ciclo (5 s) supera su período más largo (4 s + 20 % = 4,8 s) | passed | 0 |
| `unit/patientProfiles.test.ts` | PRF-01 · el perfil que respira lleva el ritmo en A/C › AC_VC con FR 12: el paciente dispara todas y ninguna se apila | passed | 2377 |
| `unit/patientProfiles.test.ts` | PRF-01 · el perfil que respira lleva el ritmo en A/C › AC_PC con FR 12: el paciente dispara todas y ninguna se apila | passed | 2051 |
| `unit/patientProfiles.test.ts` | PRF-01 · el perfil que respira lleva el ritmo en A/C › AC_VC con la FR 15 por omisión sí se apilan: la prueba mide algo | passed | 1387 |
| `unit/patientProfiles.test.ts` | PRF-01 · el perfil que respira lleva el ritmo en A/C › AC_PC con la FR 15 por omisión sí se apilan: la prueba mide algo | passed | 1453 |
| `unit/peepe.test.ts` | PEEPe medida antes de la deflexión de disparo › CPAP/PS con esfuerzo: la PEEPe queda en la PEEP programada, no en el fondo del valle de disparo | passed | 56 |
| `unit/peepe.test.ts` | PEEPe medida antes de la deflexión de disparo › banco pasivo A/C VC: la PEEPe sigue en la PEEP programada (sin regresión) | passed | 35 |
| `unit/physics.test.ts` | PHY-06 · cambiar PEEP conserva el volumen pulmonar; no se suma PEEP dos veces › PEEP 5 → 10: V continuo en el instante del cambio, PEEPe medida sube a 10 y Pplat = 10 + VT/C = 20 | passed | 79 |
| `unit/physics.test.ts` | PHY-06 · cambiar PEEP conserva el volumen pulmonar; no se suma PEEP dos veces › la curva de volumen tidal se reinicia por respiración sin reiniciar el volumen absoluto | passed | 17 |
| `unit/physics.test.ts` | PHY-07 · el vaciamiento determina la auto-PEEP (BM-04 en el motor) › Rexp 30 y Texp corto producen PEEPtot > PEEP; alargar la espiración la reduce | passed | 172 |
| `unit/physics.test.ts` | PHY-08 · R, C y Pmus cambian señales y métricas distintas › subir Rinsp sube Ppico y no Pplat; bajar C sube ambas | passed | 19 |
| `unit/physics.test.ts` | PHY-08 · R, C y Pmus cambian señales y métricas distintas › el esfuerzo dispara respiraciones asistidas (no espontáneas) sólo si supera el trigger | passed | 82 |
| `unit/physics.test.ts` | PHY-10 · dominio de fallo del ensayo › resistencia alta (Rinsp 60) y C baja (5 mL/cmH2O): sin NaN ni infinitos; Pmáx termina la inspiración con volumen parcial | passed | 41 |
| `unit/plotsViewCinta.test.ts` | CUR-10 · al congelar, A cae en el inicio de la última respiración y B en su ciclado › barrido | passed | 94 |
| `unit/plotsViewCinta.test.ts` | CUR-10 · al congelar, A cae en el inicio de la última respiración y B en su ciclado › continuo | passed | 48 |
| `unit/plotsViewCinta.test.ts` | CUR-10 · al congelar, A cae en el inicio de la última respiración y B en su ciclado › barrido con un bloqueo a la vista | passed | 72 |
| `unit/plotsViewCinta.test.ts` | CUR-11 · la cinta sobre las curvas › congelada a propósito lo sigue diciendo en pausa; una sesión nueva la suelta | passed | 52 |
| `unit/plotsViewCinta.test.ts` | CUR-11 · la cinta sobre las curvas › tocar en pausa da la lectura con unidades y sin instante: bajo el equipo en escritorio, en la cinta en el teléfono | passed | 102 |
| `unit/plotsViewCinta.test.ts` | CUR-11 · la cinta sobre las curvas › en el teléfono dice que nadie dispara en CPAP/PS mientras dure, salvo en examen; en escritorio basta la línea | passed | 112 |
| `unit/plotsViewCinta.test.ts` | CUR-12 · la ayuda de los cursores se lee: hereda el color del inspector, no el de la página clara | passed | 3 |
| `unit/potencia.test.ts` | POT-01 · VC pasivo: la integral coincide con la solución cerrada y con la fórmula de flujo constante › banco SC-01: energía = PEEP·VT + R·Q·VT + VT²/(2C) = 7,5 cmH₂O·L → 11,0 J/min | passed | 83 |
| `unit/potencia.test.ts` | POT-01 · VC pasivo: la integral coincide con la solución cerrada y con la fórmula de flujo constante › a igual VT, subir la frecuencia sube la potencia casi en proporción; bajar el VT la baja más que en proporción | passed | 166 |
| `unit/potencia.test.ts` | POT-02 · PC pasivo: energía = (PEEP + Pinsp) · VT cuando la presión es constante › BM-03 PC con rampa 0: (5 + 10) · 0,4323 = 6,48 cmH₂O·L por respiración | passed | 48 |
| `unit/potencia.test.ts` | POT-03 · calidad: en espera no hay dato; antes de dos respiraciones, en curso › sigue la ventana de FR y VMesp | passed | 15 |
| `unit/prefs.test.ts` | preferencias de interfaz › usa valores por omisión cuando el JSON está corrupto | passed | 2 |
| `unit/prefs.test.ts` | preferencias de interfaz › descarta una ventana de curvas desconocida sin perder valores válidos | passed | 0 |
| `unit/prefs.test.ts` | preferencias de interfaz › acepta las preferencias de ayudas sólo cuando son booleanas | passed | 1 |
| `unit/prefs.test.ts` | preferencias de interfaz › combina cambios con las preferencias existentes | passed | 0 |
| `unit/prefs.test.ts` | preferencias de interfaz › no lanza si localStorage falla al leer, escribir o borrar | passed | 1 |
| `unit/prefs.test.ts` | preferencias de interfaz › migra una vez la clave antigua de preferencias | passed | 0 |
| `unit/prefs.test.ts` | preferencias de interfaz › guarda la densidad de casillas en las preferencias y migra la clave suelta | passed | 0 |
| `unit/prefs.test.ts` | preferencias de interfaz › recuerda la pantalla elegida y descarta un valor que no existe | passed | 0 |
| `unit/prefs.test.ts` | preferencias de interfaz › restablecer borra las preferencias de vista y conserva bienvenida y último escenario | passed | 0 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › PRC-01: el resultado del bloqueo conserva su hora y valores tras muchas respiraciones (abrir/cerrar ventana) | passed | 205 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › PRC-02: bloqueo con esfuerzo del escenario (SC-10) resulta inválido por meseta perturbada; sin Cstat fabricada | passed | 18 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › PRC-03: cancelar dos veces es seguro; ↑O2 restaura una sola vez y respeta una edición del usuario | passed | 176 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › PRC-05: un segundo bloqueo mientras hay uno en cola se rechaza con motivo | passed | 0 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › un bloqueo cancelado en curso deja resultado «cancelled» con duración parcial y no borra el válido anterior del historial | passed | 14 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › resp manual: se pide en cualquier fase y se entrega tras 0,25 s de espiración (URM SW10 7-9) | passed | 14 |
| `unit/procedures.test.ts` | PRC · procedimientos con elegibilidad, cancelación, restauración idempotente y resultado fechado › DAT-04: la Cstat del bloqueo combina el VT y la meseta de la misma respiración ocluida | passed | 17 |
| `unit/procedures.test.ts` | espera (standby) como transacción › entrar en espera detiene la entrega, las métricas pasan a no disponibles y la numeración continúa al reanudar | passed | 33 |
| `unit/profiles.test.ts` | ARQ-01 · perfil inyectado en el motor › defaultInit declara el perfil; profileFor resuelve el de referencia y rechaza ids desconocidos | passed | 2 |
| `unit/profiles.test.ts` | ARQ-01 · perfil inyectado en el motor › el motor rechaza una inicialización cuyo profileId no coincide con el perfil inyectado | passed | 1 |
| `unit/profiles.test.ts` | ARQ-01 · perfil inyectado en el motor › el motor usa las reglas del perfil inyectado (no un módulo concreto) | passed | 1 |
| `unit/profiles.test.ts` | ARQ-01 · perfil inyectado en el motor › una sesión sin profileId (anterior a 0.3.3) se importa con el perfil de referencia; un profileId desconocido se rechaza | passed | 21 |
| `unit/profiles.test.ts` | ARQ-01 · perfil inyectado en el motor › una sesión guardada con el identificador anterior al cambio de nombre se importa y se reproduce igual | passed | 47 |
| `unit/proteccion.test.ts` | PROT-01 · el estimador recupera el exponente que se le da › sobre curvas sintéticas acierta a tres decimales | passed | 2 |
| `unit/proteccion.test.ts` | PROT-01 · el estimador recupera el exponente que se le da › con latido descuenta la sinusoide: el mismo exponente en cualquier fase cardíaca | passed | 13 |
| `unit/proteccion.test.ts` | PROT-01 · el estimador recupera el exponente que se le da › con muestras insuficientes devuelve null en vez de un número inventado | passed | 0 |
| `unit/proteccion.test.ts` | PROT-02 · sobre el motor distingue los tres regímenes › un pulmón lineal da exactamente la recta | passed | 60 |
| `unit/proteccion.test.ts` | PROT-02 · sobre el motor distingue los tres regímenes › con sigmoide, subir la PEEP lleva el índice de reclutamiento a sobredistensión | passed | 98 |
| `unit/proteccion.test.ts` | PROT-03 · no se publica cuando la forma no es del pulmón › en presión control no hay rampa a flujo constante | passed | 42 |
| `unit/proteccion.test.ts` | PROT-03 · no se publica cuando la forma no es del pulmón › con esfuerzo del paciente la curva es suya y del ventilador, no del pulmón | passed | 51 |
| `unit/proteccion.test.ts` | PROT-03 · no se publica cuando la forma no es del pulmón › con la presión recortada por un techo la forma ya no es la del pulmón | passed | 42 |
| `unit/proteccion.test.ts` | PROT-03 · no se publica cuando la forma no es del pulmón › y la métrica lo publica como no disponible con su motivo, nunca como válida | passed | 40 |
| `unit/proteccion.test.ts` | PROT-04 · la lectura y la curva de titulación › cada banda del índice tiene su lectura | passed | 37 |
| `unit/proteccion.test.ts` | PROT-04 · la lectura y la curva de titulación › la titulación ordena por PEEP y señala la mejor distensibilidad | passed | 0 |
| `unit/proteccion.test.ts` | PROT-04 · la lectura y la curva de titulación › sin puntos no inventa ninguno | passed | 0 |
| `unit/proteccion.test.ts` | PROT-05 · la lectura no atribuye al pulmón lo que es del circuito › con fuga el índice se muestra pero no se interpreta como reclutamiento (auditoría: 0,84 en un pulmón lineal) | passed | 450 |
| `unit/proteccion.test.ts` | PROT-05 · la lectura no atribuye al pulmón lo que es del circuito › con circuito compresible tampoco se infiere régimen: la compresión contamina el flujo del pulmón | passed | 88 |
| `unit/rampa.test.ts` | Rampa exponencial en PC › riseMs 200: 90 % del escalón a los 0,2 s, ≈63 % a τ = 0,087 s, sin sobrepasar PEEP + Pinsp | passed | 22 |
| `unit/rampa.test.ts` | Rampa exponencial en PC › riseMs 0: el escalón es inmediato, la primera muestra ya es PEEP + Pinsp | passed | 8 |
| `unit/rangosEquipo.test.ts` | RAN-URM · ajustes › I:E de 1:9 a 4:1 en pasos de 0,1 en las dos partes | passed | 4 |
| `unit/rangosEquipo.test.ts` | RAN-URM · ajustes › Tinsp de respaldo de 0,25 a 15 s: 0,05 hasta 1 s, 0,1 hasta 4 s y 0,25 hasta 15 s | passed | 1 |
| `unit/rangosEquipo.test.ts` | RAN-URM · ajustes › tiempo de apnea de 5 a 60 s: de 1 en 1 hasta 20 y de 5 en 5 después | passed | 0 |
| `unit/rangosEquipo.test.ts` | RAN-URM · ajustes › los valores de fábrica del perfil caen en la rejilla | passed | 0 |
| `unit/rangosEquipo.test.ts` | RAN-URM · límites de alarma › VTesp: de 0,5 en 0,5 mL hasta 20, de 1 hasta 100, de 5 hasta 350, de 25 hasta 1000 y de 50 después | passed | 0 |
| `unit/rangosEquipo.test.ts` | RAN-URM · límites de alarma › VMesp: de 0,01 L/min bajo 1, de 0,1 hasta 10 y de 1 después; sin Off en invasiva | passed | 0 |
| `unit/rangosEquipo.test.ts` | RAN-URM · límites de alarma › FiO2 baja no se apaga; FiO2 alta sí | passed | 6 |
| `unit/rangosEquipo.test.ts` | RAN-URM · límites de alarma › los límites por omisión y los de todos los escenarios caen en la rejilla del equipo | passed | 1 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › el equilibrio escala con la fracción reclutada: V(r) = C·(1 + r·frac)·(P − P0) | passed | 2 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › al arrancar ventilado sólo nace abierto si la distensión ya supera pOpen | passed | 0 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › la banda pClose–pOpen conserva el estado: eso ES la histéresis | passed | 1 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › reclutar baja la presión elástica al mismo volumen y sube la compliance local | passed | 0 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › quitar recruit devuelve la fracción abierta a 0 | passed | 0 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › sin recruit el modelo es exactamente el de siempre | passed | 0 |
| `unit/reclutamiento.test.ts` | RC-01 · modelo de reclutamiento con histéresis › la validación exige 0 < frac ≤ 1, pClose < pOpen y constantes de tiempo en rango | passed | 1 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › sin dist, o con n = 1, una sola clase con el par de siempre; con n clases, cuantiles comonótonos de igual peso | passed | 1 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › cada clase con su histéresis: subir abre las de apertura baja, bajar cierra las de cierre alto | passed | 0 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › abrir y cerrar no crean ni destruyen volumen: una oclusión que recluta deja V igual y baja la presión | passed | 0 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › con n = 1 CC-04 es el de siempre: incremental ≈ 28 y decremental ≈ 42, idénticas con y sin dist | passed | 1240 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › CC-10: la decremental tras abrir tiene un máximo interior de Cstat, ≥ 10 % sobre PEEP 20 y sobre PEEP 6 | passed | 790 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › CC-10: histéresis — la incremental queda por debajo de la decremental en todo el rango | passed | 1452 |
| `unit/reclutamiento.test.ts` | RC-02 · reclutamiento con umbrales dispersos › la validación de dist: n entero 1–12 y dispersiones 0–15 | passed | 0 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › doble: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 886 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › inefectivo: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 704 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › autodisparo: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 4727 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › atrapado: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 490 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › hambre: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 539 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › cicladoPrecoz: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 655 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › cicladoTardio: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 468 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › reverso: con cada semilla, la curva visible contiene la lectura esperada en toda la ventana y ninguna otra respuesta de la lista | passed | 399 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › la ventana termina antes de las perturbaciones del escenario: lo que se pregunta no cambia a mitad | passed | 0 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › la lista tiene un ítem por tipo y la serie elige seis distintos, en un orden que depende de la semilla | passed | 2 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · cada curva de la práctica está atada al motor › juzga la respuesta y dice qué era, con la frase de la lectura en vivo | passed | 0 |
| `unit/reconocerCurvas.test.ts` | LEC-RC · progreso guardado en este navegador › guarda la mejor serie y los fallos por tipo, y tolera lo que no entiende | passed | 1 |
| `unit/reconocerCurvas.test.ts` | SC-26 · hambre de flujo › semilla 1: la Pva cae más de 3 cmH₂O bajo la PEEP; en PC o con Ti 0,5 s, no más de 0,5 | passed | 381 |
| `unit/reconocerCurvas.test.ts` | SC-26 · hambre de flujo › semilla 2: la Pva cae más de 3 cmH₂O bajo la PEEP; en PC o con Ti 0,5 s, no más de 0,5 | passed | 396 |
| `unit/reconocerCurvas.test.ts` | SC-26 · hambre de flujo › semilla 3: la Pva cae más de 3 cmH₂O bajo la PEEP; en PC o con Ti 0,5 s, no más de 0,5 | passed | 395 |
| `unit/reconocerCurvas.test.ts` | SC-27 · ciclado precoz › semilla 1: Ti mecánico / Ti neural < 0,6 con ciclado al 60 % y > 0,8 con el 25 % | passed | 202 |
| `unit/reconocerCurvas.test.ts` | SC-27 · ciclado precoz › semilla 2: Ti mecánico / Ti neural < 0,6 con ciclado al 60 % y > 0,8 con el 25 % | passed | 189 |
| `unit/reconocerCurvas.test.ts` | SC-27 · ciclado precoz › semilla 3: Ti mecánico / Ti neural < 0,6 con ciclado al 60 % y > 0,8 con el 25 % | passed | 185 |
| `unit/reconocerCurvas.test.ts` | Entrada en la interfaz › al menos 20 de los escenarios se pueden abrir desde la interfaz (casos, perfiles, «Explorar libremente» y la práctica) | passed | 0 |
| `unit/reconocerCurvas.test.ts` | LEC-IQ · la lectura en vivo con el impulso químico › CC-11: en la apnea y el respaldo no hay autodisparo ni inefectivos; con disparo de 2 L/min, el latido autodispara | passed | 2057 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › sin bloqueo sólo se lee la Ppico; las otras tres dicen qué falta | passed | 40 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › tras un bloqueo válido las cuatro fórmulas cuadran entre sí | passed | 35 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › la Ppico no lleva rango de referencia, porque no tiene uno | passed | 29 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › las otras tres llevan su fuente enlazada junto a la cifra | passed | 28 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › la Cstat informa y no juzga: 47 mL/cmH₂O es corriente en un intubado con el pulmón normal | passed | 28 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › el veredicto se decide sobre el número que se muestra, no sobre el crudo | passed | 26 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › una meseta alta se marca fuera de su referencia | passed | 26 |
| `unit/resumen.test.ts` | RES · el resumen dice lo mismo que el monitor › con la meseta rechazada no se publica ningún número derivado | passed | 36 |
| `unit/resumen.test.ts` | RES · con atrapamiento aéreo la resta es contra la PEEP total › las identidades de la pantalla cuadran, y el esquema no contradice a la tarjeta | passed | 90 |
| `unit/resumen.test.ts` | RES · con atrapamiento aéreo la resta es contra la PEEP total › el motor dice qué PEEP hay en la resta, y lo dice bien | passed | 89 |
| `unit/review.test.ts` | H1 · ↑O2: ajuste, mezclador y sensor vuelven juntos (regla 1) › fin por temporizador restaura también el mezclador | passed | 250 |
| `unit/review.test.ts` | H1 · ↑O2: ajuste, mezclador y sensor vuelven juntos (regla 1) › fin por espera restaura también el mezclador | passed | 3 |
| `unit/review.test.ts` | H2 · orden manual y disparo en el mismo sub-paso: sin respiraciones apiladas › con esfuerzo fuerte y control asistido, una orden manual produce exactamente una respiración manual y ninguna espiración de un sub-paso | passed | 82 |
| `unit/review.test.ts` | H3 · espera durante un bloqueo espiratorio en curso › no emite respiraciones fantasma, no activa alarmas en espera y el bloqueo queda cancelado | passed | 31 |
| `unit/review.test.ts` | H4 · poner un límite en Off resuelve la alarma activa (Off = no se evalúa, no estado congelado) › VTesp bajo activa → Off → resuelta y reconocida; banda verde | passed | 18 |
| `unit/review.test.ts` | H5 · una inspiración acortada por Pmáx no acorta el periodo obligatorio › FR medida ≈ FR programada aunque cada inspiración termine a 0.8 s por Pmáx | passed | 54 |
| `unit/review.test.ts` | H6 · validación de inicialización, comandos e importación › el constructor rechaza FR negativa y un paciente con tau < 1 ms | passed | 1 |
| `unit/review.test.ts` | H6 · validación de inicialización, comandos e importación › requestHold con duración no numérica o fuera de rango se rechaza; setPatient con R diminuta se rechaza | passed | 7 |
| `unit/review.test.ts` | H6 · validación de inicialización, comandos e importación › importSession rechaza ajustes fuera de dominio y pacientes degenerados | passed | 6 |
| `unit/review.test.ts` | H7 · importar una sesión no hereda perturbaciones del escenario previo › tras cargar SC-02 (C cambia a 20 s) e importar una sesión de banco, la C importada permanece | passed | 93 |
| `unit/review.test.ts` | H8 · Pplat de ciclo nunca es válida en una respiración terminada por Pmáx › con pausa programada y Pmáx durante la pausa, pplatCycle es null con motivo endedByPmax | passed | 10 |
| `unit/review.test.ts` | H13 · bloqueo espiratorio con paciente que dispara continuamente › se ejecuta al final de la espiración aunque la termine un disparo, y resulta inválido con motivo | passed | 27 |
| `unit/review.test.ts` | audio en pausa como estado del motor (replay) › audioPause fija audioPauseUntilMs = t + 120 s y el replay lo reproduce | passed | 27 |
| `unit/review3.test.ts` | R3-01 · tope de flujo del actuador en PC sin sobreimpulso ni Pmáx falsa › C 5 mL/cmH₂O, R 0.5, Pmáx 17: la presión no supera PEEP + Pinsp y la inspiración termina por tiempo | passed | 54 |
| `unit/review3.test.ts` | R3-01 · tope de flujo del actuador en PC sin sobreimpulso ni Pmáx falsa › la Ppico con tope activo no depende del paso de integración (4 ms vs 1 ms) | passed | 73 |
| `unit/review3.test.ts` | R3-02 · el VTi nunca es negativo en PC tras bajar la PEEP › PEEP 10 → 5 con Pinsp 3: el volumen que sale cuenta como espirado | passed | 24 |
| `unit/review3.test.ts` | R3-03 · flujo de base espiratorio: el esfuerzo hunde la Pva y no inhala sin límite › sin asistencia, un esfuerzo de 8 cmH₂O en espiración baja la Pva por debajo de PEEP y VTe − VTi queda acotado por el flujo de base | passed | 131 |
| `unit/review3.test.ts` | R3-03 · flujo de base espiratorio: el esfuerzo hunde la Pva y no inhala sin límite › con asistencia, el mismo esfuerzo sigue disparando por flujo (2 L/min) | passed | 41 |
| `unit/review3.test.ts` | R3-04 · aviso «Presión limitada por Plimit» › con Plimit 7 el cuadro marca «limitado por Plimit» y salta la alarma media del equipo; al subir Plimit los dos desaparecen | passed | 21 |
| `unit/review3.test.ts` | R3-04 · aviso «Presión limitada por Plimit» › Plimit por encima de Pmáx se acepta con aviso no bloqueante | passed | 0 |
| `unit/review3.test.ts` | R3-05 · Cstat del bloqueo inspiratorio usa PEEPtot cuando hay bloqueo espiratorio válido › con atrapamiento (Rexp 30, FR 30) la Cstat vuelve a 50 mL/cmH₂O tras medir PEEPtot | passed | 68 |
| `unit/review3.test.ts` | R3-05 · Cstat del bloqueo inspiratorio usa PEEPtot cuando hay bloqueo espiratorio válido › tras cambiar la mecánica la PEEPtot medida antes no contamina la Cstat nueva (auditoría: publicaba 118,9) | passed | 80 |
| `unit/review3.test.ts` | R3-06 · fronteras: claves, modo, esfuerzo, sensores, duración de bloqueo y espera › confirmSettings rechaza claves desconocidas y modos inexistentes sin tocar los ajustes | passed | 1 |
| `unit/review3.test.ts` | R3-06 · fronteras: claves, modo, esfuerzo, sensores, duración de bloqueo y espera › el constructor rechaza esfuerzo y sensores no finitos o fuera de rango | passed | 1 |
| `unit/review3.test.ts` | R3-06 · fronteras: claves, modo, esfuerzo, sensores, duración de bloqueo y espera › la duración del bloqueo debe estar en la rejilla de su tipo (insp 2–40, esp 2–60) | passed | 0 |
| `unit/review3.test.ts` | R3-06 · fronteras: claves, modo, esfuerzo, sensores, duración de bloqueo y espera › pasar a espera durante un bloqueo lo cierra con motivo «cancelledByStandby», no «cancelado por el usuario» | passed | 12 |
| `unit/review3.test.ts` | R3-07 · sesiones: PC se reimporta; versiones de motor aceptadas o rechazadas de forma explícita › una sesión en A/C PC exporta e importa sin error | passed | 15 |
| `unit/review3.test.ts` | R3-07 · sesiones: PC se reimporta; versiones de motor aceptadas o rechazadas de forma explícita › engineVersion 0.2.0 se acepta con aviso; 0.1.0 se rechaza; esfuerzo absurdo en init se rechaza | passed | 4 |
| `unit/review3.test.ts` | R3-08 · un arranque fallido nunca es silencioso › el anfitrión responde initError y el cliente lo notifica por onDegraded | passed | 1 |
| `unit/review3.test.ts` | R3-08 · un arranque fallido nunca es silencioso › una orden pendiente al degradar el Worker se responde como rechazada en vez de quedar colgada | passed | 15 |
| `unit/review3.test.ts` | R3-09 · bloqueo inspiratorio rechazado por Pmáx queda registrado › SC-09-like (Rinsp 400): resultado inválido, con motivo y hora | passed | 30 |
| `unit/review4.test.ts` | R4-01 · ningún número no finito sale como válido › un tramo de duración nula no produce NaN, ni siquiera con elastancia viscoelástica cero | passed | 2 |
| `unit/review4.test.ts` | R4-01 · ningún número no finito sale como válido › el barrido de dos unidades con Plimit ya no diverge a ningún paso | passed | 286 |
| `unit/review4.test.ts` | R4-01 · ningún número no finito sale como válido › si el modelo divergiera, la métrica se publica como inválida y queda un evento en el registro | passed | 29 |
| `unit/review4.test.ts` | R4-02 · el circuito y el tope del ventilador son restricciones del nodo › con la válvula cerrada ninguna unidad sortea la resistencia en serie | passed | 0 |
| `unit/review4.test.ts` | R4-02 · el circuito y el tope del ventilador son restricciones del nodo › el tope de flujo del actuador acota el flujo TOTAL, no sólo el de una rama | passed | 0 |
| `unit/review4.test.ts` | R4-02 · el circuito y el tope del ventilador son restricciones del nodo › en presión control con dos unidades el flujo pico respeta el tope del actuador | passed | 118 |
| `unit/review4.test.ts` | R4-02 · el circuito y el tope del ventilador son restricciones del nodo › el flujo de base acota lo que el paciente puede inhalar en espiración también con dos unidades | passed | 280 |
| `unit/review4.test.ts` | R4-03 · lo que se publica es lo que se mide › durante una oclusión la Pva es la del nodo, no la de una unidad | passed | 24 |
| `unit/review4.test.ts` | R4-03 · lo que se publica es lo que se mide › la curva de volumen suma las dos unidades: coincide con el VT entregado | passed | 24 |
| `unit/review4.test.ts` | R4-04 · órdenes de banco que dejan el estado coherente › fijar el volumen absoluto no inventa presión viscoelástica ni descuadra el total | passed | 19 |
| `unit/review4.test.ts` | R4-04 · órdenes de banco que dejan el estado coherente › quitar la segunda unidad conserva el gas en vez de hacerlo desaparecer | passed | 25 |
| `unit/review4.test.ts` | R4-04 · órdenes de banco que dejan el estado coherente › al reanudar tras espera la primera Cstat usa la PEEP y no cero | passed | 56 |
| `unit/review4.test.ts` | R4-05 · el elástico se describe con una sola función › la presión de equilibrio coincide con la meseta real de una oclusión larga, también con sigmoide | passed | 36 |
| `unit/review4.test.ts` | R4-06 · la forma cerrada del nodo coincide con la bisección › con ramas lineales el nodo resuelto en forma cerrada da el mismo flujo total pedido | passed | 1 |
| `unit/review4.test.ts` | R4-06 · la forma cerrada del nodo coincide con la bisección › con ramas no lineales cae a la bisección y sigue invirtiendo | passed | 0 |
| `unit/review4.test.ts` | R4-07 · el solucionador del nodo no se dispara › con ramas lineales el nodo se resuelve en forma cerrada: cero bisecciones | passed | 14 |
| `unit/review4.test.ts` | R4-07 · el solucionador del nodo no se dispara › la combinación más costosa se mantiene acotada | passed | 2734 |
| `unit/review5.test.ts` | R5-01 · el criterio de meseta es monótono en la duración de la oclusión › esperar más nunca empeora la tasa de deriva medida | passed | 3 |
| `unit/review5.test.ts` | R5-01 · el criterio de meseta es monótono en la duración de la oclusión › con dos unidades muy dispares, el bloqueo corto se rechaza y el largo se acepta | passed | 128 |
| `unit/review5.test.ts` | R5-02 · la métrica no puede contradecir a la curva › el Ppico publicado aparece en alguna muestra de la pantalla | passed | 20 |
| `unit/review5.test.ts` | R5-03 · la espiración tiene techo de máquina › ninguna combinación deja pasar más flujo espiratorio del que abre la válvula | passed | 25 |
| `unit/review5.test.ts` | R5-04 · un solo elástico › el volumen de equilibrio es el inverso exacto de la presión elástica, también fuera del codo | passed | 1 |
| `unit/review5.test.ts` | R5-04 · un solo elástico › con sigmoide estrecha y PEEP alta el pulmón arranca exactamente en la PEEP | passed | 1 |
| `unit/review5.test.ts` | R5-05 · conmutar la segunda unidad no crea ni destruye gas › añadirla reparte el gas que hay en vez de inventar el suyo | passed | 17 |
| `unit/review5.test.ts` | R5-05 · conmutar la segunda unidad no crea ni destruye gas › quitarla une su gas al que queda | passed | 16 |
| `unit/review5.test.ts` | R5-06 · el contrato de calidad también cubre los procedimientos › la guarda de finitud anula el valor y quita la calidad válida | passed | 1 |
| `unit/review5.test.ts` | R5-06 · el contrato de calidad también cubre los procedimientos › con el modelo divergido ningún valor del bloqueo sale válido | passed | 22 |
| `unit/review5.test.ts` | R5-07 · Plimit protege sin dejar de ventilar › dentro de un tramo actúa el umbral que se cruza antes, que es el más bajo | passed | 0 |
| `unit/review5.test.ts` | R5-07 · Plimit protege sin dejar de ventilar › con Pmáx por debajo de Plimit, o iguales, manda Pmáx | passed | 0 |
| `unit/review5.test.ts` | R5-07 · Plimit protege sin dejar de ventilar › el volumen entregado decrece de forma continua al subir la resistencia | passed | 237 |
| `unit/review5.test.ts` | R5-07 · Plimit protege sin dejar de ventilar › con Pmáx por debajo de Plimit manda Pmáx, que es la acción de seguridad | passed | 24 |
| `unit/review6.test.ts` | R6-01 · un número que no lo es no puede congelar el motor › una velocidad no finita se rechaza con motivo en vez de dejar el reloj en NaN | passed | 7 |
| `unit/review6.test.ts` | R6-01 · un número que no lo es no puede congelar el motor › una autopausa no finita se rechaza igual | passed | 1 |
| `unit/review6.test.ts` | R6-02 · ninguna promesa del cliente queda colgada › exportar sin simulación responde en vez de esperar para siempre | passed | 1 |
| `unit/review6.test.ts` | R6-02 · ninguna promesa del cliente queda colgada › una exportación pendiente al degradar el Worker se resuelve como fallo | passed | 41 |
| `unit/review6.test.ts` | R6-02 · ninguna promesa del cliente queda colgada › si el Worker muere con la sesión en marcha, el respaldo reinicia pausado y lo anuncia (auditoría) | passed | 26 |
| `unit/review6.test.ts` | R6-02 · ninguna promesa del cliente queda colgada › una importación pendiente al degradar se resuelve con el motivo, no con silencio | passed | 21 |
| `unit/review7.test.ts` | R7-01 · la PEEP total no se certifica mientras sigue subiendo › en un pulmón que redistribuye despacio una oclusión corta se rechaza con motivo | passed | 353 |
| `unit/review7.test.ts` | R7-01 · la PEEP total no se certifica mientras sigue subiendo › alargando la oclusión el mismo pulmón sí da una PEEP total, y ya casi no le falta nada | passed | 626 |
| `unit/review7.test.ts` | R7-01 · la PEEP total no se certifica mientras sigue subiendo › un pulmón que vacía rápido no paga el criterio: a los 2 s ya está asentado | passed | 361 |
| `unit/review7.test.ts` | R7-01 · la PEEP total no se certifica mientras sigue subiendo › el listón del bloqueo espiratorio es más estrecho que el del inspiratorio, y eso es deliberado | passed | 0 |
| `unit/review7.test.ts` | R7-02 · si la lección pide un bloqueo espiratorio, dice cuánto tiene que durar › todo objetivo «validExp» se cumple con la duración que su propio texto nombra | passed | 227 |
| `unit/review7.test.ts` | R7-03 · un límite recién puesto se compara enseguida con lo último medido › subir el límite de VTesp bajo por encima de lo entregado alarma sin esperar a la respiración siguiente | passed | 109 |
| `unit/review7.test.ts` | R7-03 · un límite recién puesto se compara enseguida con lo último medido › bajarlo otra vez lo resuelve igual de rápido | passed | 103 |
| `unit/review7.test.ts` | R7-03 · un límite recién puesto se compara enseguida con lo último medido › en espera no se inventa una alarma con la última respiración de antes | passed | 35 |
| `unit/review7.test.ts` | R7-04 · lo que la tarea dice que se verá es lo que se ve › SC-02 · la PEEP que la tarea nombra deja sitio bajo Pmáx; la que descarta, no | passed | 239 |
| `unit/review7.test.ts` | R7-04 · lo que la tarea dice que se verá es lo que se ve › SC-13 · en PC el VT que devuelve I:E 1:1 es el de la mecánica nueva, no el de antes | passed | 147 |
| `unit/security.test.ts` | SEC-01 · inspección estática: sin WebUSB/WebSerial/Bluetooth ni conexiones externas en el código fuente › ninguna referencia a navigator.usb/serial/bluetooth, WebSocket, fetch externo ni eval | passed | 17 |
| `unit/security.test.ts` | SEC-01 · inspección estática: sin WebUSB/WebSerial/Bluetooth ni conexiones externas en el código fuente › sin dependencias de ejecución en package.json (aplicación local, sin backend) | passed | 0 |
| `unit/selloMedida.test.ts` | MED-01 · sello relativo de las medidas, en tiempo de simulación › «hace 12 s», «hace 3 min», «hace 1 h»; nunca negativo | passed | 2 |
| `unit/session.test.ts` | TIM · reproducibilidad › TIM-02: misma inicialización y comandos → mismos registros de respiración | passed | 146 |
| `unit/session.test.ts` | TIM · reproducibilidad › TIM-01: la cadencia de lectura de cuadros no altera la fisiología | passed | 77 |
| `unit/session.test.ts` | TIM · reproducibilidad › setPatient y setEffort reemplazan mecánica opcional y se reproducen desde la sesión | passed | 9 |
| `unit/session.test.ts` | TIM · reproducibilidad › rechaza reemplazos parciales de paciente y esfuerzo | passed | 0 |
| `unit/session.test.ts` | VER-01 · la versión del motor de una sesión decide si se importa y con qué aviso (U-46) › una sesión de este motor se importa sin aviso | passed | 13 |
| `unit/session.test.ts` | VER-01 · la versión del motor de una sesión decide si se importa y con qué aviso (U-46) › una de un motor anterior aceptado se importa y se reproduce, avisando que puede no ser idéntica | passed | 167 |
| `unit/session.test.ts` | VER-01 · la versión del motor de una sesión decide si se importa y con qué aviso (U-46) › una de un motor desconocido se rechaza diciendo cuáles se aceptan | passed | 10 |
| `unit/session.test.ts` | VER-01 · la versión del motor de una sesión decide si se importa y con qué aviso (U-46) › el aviso llega del motor a la interfaz: el cliente lo devuelve con la importación | passed | 53 |
| `unit/session.test.ts` | VER-01 · la versión del motor de una sesión decide si se importa y con qué aviso (U-46) › una sin versión del motor se rechaza: no se sabe con qué física se grabó | passed | 10 |
| `unit/session.test.ts` | SEC-03 · importación robusta › rechaza JSON malformado, tamaño excesivo, comandos no permitidos, números no finitos y claves desconocidas | passed | 6 |
| `unit/session.test.ts` | SEC-03 · importación robusta › rechaza un paciente incompleto y campos opcionales nulos sin lanzar excepciones (auditoría) | passed | 5 |
| `unit/session.test.ts` | SEC-03 · importación robusta › rechaza replace no booleano en comandos de sesión importados | passed | 5 |
| `unit/session.test.ts` | SEC-03 · importación robusta › la reproducción hasta t no aplica comandos previstos para después de t | passed | 180 |
| `unit/session.test.ts` | SES-AUD · el tope de reproducción es el mismo al guardar y al abrir › una sesión de 4 h justas se reabre; una de 4 h y un paso avisa al guardarla y se rechaza con un motivo legible | passed | 5 |
| `unit/session.test.ts` | SES-AUD · el tope de reproducción es el mismo al guardar y al abrir › con el paso mínimo, el tope cuenta pasos: 4 h a 0,5 ms (un archivo de 1 kB) se rechaza | passed | 5 |
| `unit/session.test.ts` | SES-AUD · apagar un componente se reproduce igual › apagar la curva sigmoide (SC-15), la segunda unidad (SC-17) y la variabilidad (SC-19) sobrevive al archivo | passed | 430 |
| `unit/shellContrast.test.ts` | contraste del tema exterior › mantiene una relación WCAG 2 de al menos 4.5:1 | passed | 2 |
| `unit/sigmoid.test.ts` | SIG-01 · la sigmoide contra su forma analítica › está anclada en V(P0) = 0 y es su propia inversa en todo el intervalo útil | passed | 1 |
| `unit/sigmoid.test.ts` | SIG-01 · la sigmoide contra su forma analítica › la compliance máxima vale b/(4d) en P = c y es simétrica alrededor de ese punto | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-01 · la sigmoide contra su forma analítica › el mismo incremento de volumen cuesta mucha más presión arriba que en la zona media: eso es el pico de sobredistensión | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-01 · la sigmoide contra su forma analítica › por encima de la capacidad la presión sigue siendo finita y monótona (extensión tangente) | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-01 · la sigmoide contra su forma analítica › sin sigmoide el modelo sigue siendo lineal | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-02 · titulación de PEEP sobre la sigmoide › la compliance medida dibuja una U invertida: baja colapsada, máxima cerca de c y baja otra vez por sobredistensión | passed | 226 |
| `unit/sigmoid.test.ts` | SIG-02 · titulación de PEEP sobre la sigmoide › el volumen inicial de equilibrio usa la sigmoide, no la compliance lineal | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-02 · titulación de PEEP sobre la sigmoide › una sigmoide fuera de rango se rechaza | passed | 1 |
| `unit/sigmoid.test.ts` | SIG-03 · los parámetros de SC-15 caen dentro de lo publicado (E-125) › compliance máxima dentro de una desviación de 67 ± 18 mL/cmH₂O, y es la de la curva del motor | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-03 · los parámetros de SC-15 caen dentro de lo publicado (E-125) › capacidad dentro de una desviación de 1836 ± 680 mL | passed | 0 |
| `unit/sigmoid.test.ts` | SIG-03 · los parámetros de SC-15 caen dentro de lo publicado (E-125) › codos en c ∓ 1,317·d: 11,4 y 24,6 cmH₂O, los que cita el escenario | passed | 0 |
| `unit/soporte.test.ts` | PHY-03a · con esfuerzo, el paciente manda: espontáneas a PEEP + PS cicladas por flujo › todas las respiraciones son espontáneas, la Ppico es PEEP + PS y terminan al 25 % del flujo pico | passed | 157 |
| `unit/soporte.test.ts` | PHY-03a · con esfuerzo, el paciente manda: espontáneas a PEEP + PS cicladas por flujo › el ciclaje espiratorio gobierna el Ti: 50 % acorta la inspiración frente a 25 %, y una resistencia alta la alarga (ciclado tardío) | passed | 382 |
| `unit/soporte.test.ts` | PHY-03a · con esfuerzo, el paciente manda: espontáneas a PEEP + PS cicladas por flujo › cuando el flujo no cae al umbral, el tope de tiempo del soporte corta la inspiración | passed | 50 |
| `unit/soporte.test.ts` | PHY-03b · respaldo: apnea con alarma y respiraciones por presión; frecuencia mínima › sin esfuerzo: apnea a los 20 s (alarma alta), respaldo a PEEP + Pinsp de respaldo durante Tinsp de respaldo, a 12/min | passed | 40 |
| `unit/soporte.test.ts` | PHY-03b · respaldo: apnea con alarma y respiraciones por presión; frecuencia mínima › cuando el paciente vuelve a disparar, la apnea se resuelve pero el respaldo sigue hasta que se confirma el modo | passed | 79 |
| `unit/soporte.test.ts` | PHY-03b · respaldo: apnea con alarma y respiraciones por presión; frecuencia mínima › un ajuste rápido (FiO2) no termina el respaldo: sólo confirmar el modo | passed | 45 |
| `unit/soporte.test.ts` | PHY-03b · respaldo: apnea con alarma y respiraciones por presión; frecuencia mínima › respaldo por VMesp: en CPAP/PS, un VMesp bajo la mitad de su límite bajo pasa al respaldo aunque haya disparos | passed | 233 |
| `unit/soporte.test.ts` | PHY-03b · respaldo: apnea con alarma y respiraciones por presión; frecuencia mínima › frecuencia mínima 10/min con paciente a 6/min: entran obligatorias por presión entre las espontáneas y no hay apnea | passed | 114 |
| `unit/soporte.test.ts` | PHY-03c · validación y cambio de modo › PEEP + PS y PEEP + Pinsp de respaldo deben quedar bajo Pmáx; el ciclaje sólo admite su rejilla de 5 % | passed | 1 |
| `unit/soporte.test.ts` | PHY-03c · validación y cambio de modo › al pasar de A/C VC a CPAP/PS con paciente activo no se cuela la obligatoria del temporizador: se espera al paciente | passed | 42 |
| `unit/soporte.test.ts` | PHY-03c · validación y cambio de modo › una sesión de un motor anterior sin los ajustes de CPAP/PS se importa completándolos con el valor por omisión | passed | 11 |
| `unit/soporte.test.ts` | SUP-URM · ciclado por presión, rampa propia y Tsupp del equipo › si algo empuja el gas de vuelta de golpe (tos), la inspiración termina al pasar PEEP + PS + 2,5 cmH₂O | passed | 83 |
| `unit/soporte.test.ts` | SUP-URM · ciclado por presión, rampa propia y Tsupp del equipo › la rampa del soporte llega al 90 % de PS en el tiempo programado, como define el equipo la PS Rise Time | passed | 19 |
| `unit/soporte.test.ts` | SUP-URM · ciclado por presión, rampa propia y Tsupp del equipo › Tsupp: el tope de la inspiración soportada es 4 s en adultos | passed | 0 |
| `unit/soporte.test.ts` | PHY-03d · retardos del respaldo › tras confirmar el modo, la apnea vuelve a alarmar enseguida pero el respaldo espera 10 s | passed | 35 |
| `unit/soporte.test.ts` | PHY-03d · retardos del respaldo › por VMesp, tras confirmar el modo el respaldo no vuelve antes de 60 s aunque el VMesp siga bajo | passed | 388 |
| `unit/soporte.test.ts` | PHY-03d · retardos del respaldo › los plazos: 10 s desde el fin del respaldo para las dos causas, y desde el modo 10 s la apnea y 60 s el VMesp | passed | 77 |
| `unit/soporte.test.ts` | SUP-AUD · CPAP/PS no se atasca ni produce NaN › un bloqueo espiratorio a la espera del primer disparo se rechaza con motivo y el paciente sigue ventilando | passed | 41 |
| `unit/soporte.test.ts` | SUP-AUD · CPAP/PS no se atasca ni produce NaN › respaldo con Tinsp de respaldo 6 s: cada respiración deja al menos 0,25 s de espiración y el flujo es finito | passed | 44 |
| `unit/soporte.test.ts` | SUP-AUD · CPAP/PS no se atasca ni produce NaN › respaldo con Tinsp de respaldo 15 s: cada respiración deja al menos 0,25 s de espiración y el flujo es finito | passed | 77 |
| `unit/sync.test.ts` | SYN-01 · flujo de base programable › con flujo de base 10 L/min el paciente toma hasta 10 L/min sin hundir la Pva; con 2 L/min la hunde antes | passed | 208 |
| `unit/sync.test.ts` | SYN-01 · flujo de base programable › el disparo por flujo no puede superar el flujo de base (motivo legible) | passed | 1 |
| `unit/sync.test.ts` | SYN-02 · disparo por presión › con umbral −2 cmH₂O el esfuerzo dispara asistidas; con −10 no llega y las respiraciones siguen siendo mandatorias | passed | 123 |
| `unit/sync.test.ts` | SYN-02 · disparo por presión › todo el rango de umbral admitido dispara cuando el esfuerzo lo alcanza (regresión: −3 o menos quedaban inertes) | passed | 208 |
| `unit/sync.test.ts` | SYN-02 · disparo por presión › con el circuito abierto la espiración nunca sostiene PEEP y el esfuerzo no dispara (guarda LEAK-05) | passed | 57 |
| `unit/sync.test.ts` | SYN-02 · disparo por presión › el disparo por presión ignora el umbral de flujo (flujo de disparo alto no bloquea) | passed | 56 |
| `unit/sync.test.ts` | SYN-03 · resistencia de la rama espiratoria › con 3 cmH₂O·s/L la Pva queda por encima de PEEP al inicio de la espiración y el flujo pico espiratorio baja; el VT espirado se conserva | passed | 122 |
| `unit/sync.test.ts` | SYN-03 · resistencia de la rama espiratoria › se valida en 0–6 y se conserva en la sesión | passed | 1 |
| `unit/sync.test.ts` | SYN-04 · retardo de respuesta del disparo: el trabajo de disparo aparece en la curva de presión › la respiración empieza 65 ms después de cruzar el umbral, por flujo o por presión; en ese lapso la Pva cae bajo PEEP | passed | 473 |
| `unit/sync.test.ts` | SYN-04 · retardo de respuesta del disparo: el trabajo de disparo aparece en la curva de presión › del inicio del esfuerzo a la presurización, dentro del banco de Thille 2009 (42–88 ms), más con débil o por presión | passed | 147 |
| `unit/sync.test.ts` | SYN-04 · retardo de respuesta del disparo: el trabajo de disparo aparece en la curva de presión › más flujo de base o menos esfuerzo, menos trabajo de disparo; el disparo por presión lo multiplica | passed | 591 |
| `unit/sync.test.ts` | SYN-04 · retardo de respuesta del disparo: el trabajo de disparo aparece en la curva de presión › sin disparo asistido la espiración termina por el temporizador y la caída del esfuerzo queda contenida | passed | 149 |
| `unit/sync.test.ts` | SYN-05 · presurización del soporte como en el banco de Thille 2009: el lazo de presión tiene ganancia finita › retardo inspiratorio medio como el de los trece equipos (94 ms), y el peor caso bajo los 122 ms que miden con soporte 5 | passed | 0 |
| `unit/sync.test.ts` | SYN-05 · presurización del soporte como en el banco de Thille 2009: el lazo de presión tiene ganancia finita › la Pva tarda más en volver sobre la PEEP cuanto más tira el paciente y menos cuanto mayor es el soporte | passed | 0 |
| `unit/sync.test.ts` | SYN-05 · presurización del soporte como en el banco de Thille 2009: el lazo de presión tiene ganancia finita › el producto presión-tiempo de 0,3 s queda en el rango del banco y sube con el soporte | passed | 0 |
| `unit/sync.test.ts` | SYN-05 · presurización del soporte como en el banco de Thille 2009: el lazo de presión tiene ganancia finita › la fuente ideal (ganancia 0, banco analítico) vuelve sobre la PEEP en el mismo instante del disparo | passed | 33 |
| `unit/teachingHonesty.test.ts` | ΔP mostrada 14.9 respeta el criterio exclusivo <15 | passed | 41 |
| `unit/teachingHonesty.test.ts` | ΔP mostrada 15 respeta el criterio exclusivo <15 | passed | 23 |
| `unit/teachingHonesty.test.ts` | ΔP mostrada 15.1 respeta el criterio exclusivo <15 | passed | 19 |
| `unit/teachingHonesty.test.ts` | el corte de 15 de la ΔP se rotula como del simulador: Amato no fijó ninguno | passed | 1 |
| `unit/teachingHonesty.test.ts` | b≈1 describe la forma global sin excluir procesos regionales | passed | 14 |
| `unit/teachingHonesty.test.ts` | SC-04 declara práctica del ajuste, sin certificar un efecto | passed | 0 |
| `unit/teachingHonesty.test.ts` | SC-22: el objetivo del disparo exige que el autodisparo cese, no sólo el ajuste | passed | 1232 |
| `unit/teachingHonesty.test.ts` | HON-01 · advertencias de escenario y ayudas sin marcas internas de evidencia | passed | 3 |
| `unit/teachingHonesty.test.ts` | HON-02 · la nota de ΔP dice PEEPe sin bloqueo espiratorio previo y PEEP total con él (CC-02) | passed | 342 |
| `unit/teachingViewPorQue.test.ts` | EDU · un «Por qué» abierto sigue abierto mientras se lee › las cifras cambian en cada respiración; ni lo cierran, ni abren otro, ni quitan el foco | passed | 177 |
| `unit/temporizacion.test.ts` | TMP-01 · la respiración siguiente llega a su hora › Pmáx acorta cada inspiración y las obligatorias siguen cada 60/FR s | passed | 63 |
| `unit/temporizacion.test.ts` | TMP-01 · la respiración siguiente llega a su hora › bloqueo inspiratorio de 2 s: Ti + bloqueo + Texp completo; después, el ritmo de siempre | passed | 44 |
| `unit/temporizacion.test.ts` | TMP-01 · la respiración siguiente llega a su hora › bloqueo espiratorio de 2 s: al terminar empieza la siguiente | passed | 39 |
| `unit/textosPva.test.ts` | PVA-01 · el monitor dice «Pva» y el Aula también › ninguna cadena visible de src/ui ni del HTML dice «Paw» (los identificadores internos sí pueden) | passed | 30 |
| `unit/textosPva.test.ts` | PVA-01 · el monitor dice «Pva» y el Aula también › el recorrido de cadenas no confunde comentarios con texto | passed | 0 |
| `unit/tokens.test.ts` | tokens CSS › declara todas las propiedades personalizadas usadas por las parciales | passed | 2 |
| `unit/tokens.test.ts` | tokens CSS › cada propiedad declarada tiene quien la lea: en una hoja, en el HTML o en el código | passed | 38 |
| `unit/tokens.test.ts` | tokens CSS › centraliza los neutros fusionados de 08-minimal.css en sus tokens | passed | 1 |
| `unit/tokens.test.ts` | tokens CSS › no redefine un selector dentro de la misma hoja ni reparte más de los ya conocidos entre hojas | passed | 2 |
| `unit/tokens.test.ts` | tokens CSS › reserva !important para [hidden], movimiento reducido e impresión | passed | 31 |
| `unit/tokens.test.ts` | tokens CSS › usa la escala --type-* en el exterior en vez de px sueltos | passed | 0 |
| `unit/transpulmonarUi.test.ts` | PLU-01 · tabla de mediciones › un grupo propio rotulado como del modelo, sólo en la tabla | passed | 2 |
| `unit/transpulmonarUi.test.ts` | PLU-01 · tabla de mediciones › la PL de meseta dice su método, y su ayuda que el directo (PL,ee + ΔPL, la curva) da otra cifra | passed | 0 |
| `unit/transpulmonarUi.test.ts` | PLU-01 · tabla de mediciones › sin bloqueos pide el suyo; con ellos publica PL,plat, PL,ee y ΔPL con su procedencia «Modelo» | passed | 66 |
| `unit/transpulmonarUi.test.ts` | PLU-01 · tabla de mediciones › con una pared fuera del modelo la fila dice por qué no hay número | passed | 31 |
| `unit/transpulmonarUi.test.ts` | PLU-02 · curva Pes/PL › la traza recibe Pes y PL del motor, y sin ellas sigue como antes | passed | 10 |
| `unit/transpulmonarUi.test.ts` | PLU-02 · curva Pes/PL › escala de 5 en 5 con el cero a la vista | passed | 1 |
| `unit/transpulmonarUi.test.ts` | PLU-02 · curva Pes/PL › apagada por omisión; la preferencia guardada la recuerda | passed | 1 |
| `unit/transpulmonarUi.test.ts` | PLU-03 · con la pared fuera del modelo la curva no dibuja la PL y dice por qué › Crs 50 con Ccw 30: el motor manda NaN, la traza se corta y el rótulo lo dice | passed | 16 |
| `unit/transpulmonarUi.test.ts` | PLU-03 · con la pared fuera del modelo la curva no dibuja la PL y dice por qué › con la pared del adulto el rótulo no lo dice | passed | 13 |
| `unit/transpulmonarUi.test.ts` | PLU-04 · el CSV de la señal del equipo no lleva la Pes ni la PL del modelo › cada fila tiene tantos campos como el encabezado, aunque los puntos traigan Pes y PL | passed | 5 |
| `unit/twoCompartment.test.ts` | PEN-01 · pendelluft con el circuito ocluido › el gas pasa de la unidad rápida a la lenta y las presiones convergen con tau = (R1+R2)·C1·C2/(C1+C2) | passed | 6 |
| `unit/twoCompartment.test.ts` | PEN-01 · pendelluft con el circuito ocluido › el reparto no depende del paso de integración | passed | 1 |
| `unit/twoCompartment.test.ts` | PEN-01 · pendelluft con el circuito ocluido › la presión del nodo con flujo impuesto es la media ponderada por las conductancias | passed | 0 |
| `unit/twoCompartment.test.ts` | PEN-02 · consecuencias en las curvas › el vaciamiento deja de ser una sola exponencial: al final domina la constante lenta | passed | 148 |
| `unit/twoCompartment.test.ts` | PEN-02 · consecuencias en las curvas › la meseta de una oclusión depende de su duración: el pendelluft sigue moviendo gas | passed | 138 |
| `unit/twoCompartment.test.ts` | PEN-02 · consecuencias en las curvas › con una sola unidad la meseta no depende de la duración | passed | 118 |
| `unit/twoCompartment.test.ts` | PEN-02 · consecuencias en las curvas › el volumen absoluto del panel docente suma las dos unidades | passed | 19 |
| `unit/twoCompartment.test.ts` | PEN-03 · SC-17: la meseta, la Cstat y la resistencia aparente dependen de la oclusión › con 2 s la presión aún cae demasiado deprisa: el equipo no da la meseta por válida | passed | 107 |
| `unit/twoCompartment.test.ts` | PEN-03 · SC-17: la meseta, la Cstat y la resistencia aparente dependen de la oclusión › entre 4 y 15 s la meseta baja alrededor de 1 cmH₂O (pendelluft) | passed | 0 |
| `unit/twoCompartment.test.ts` | PEN-03 · SC-17: la meseta, la Cstat y la resistencia aparente dependen de la oclusión › la Cstat sale baja y se acerca a la del pulmón (60 mL/cmH₂O) con la oclusión larga; la resistencia aparente, más del doble | passed | 0 |
| `unit/typeScale.test.ts` | escala tipográfica del monitor › no declara tamaños en px inferiores a 10 fuera de la serigrafía | passed | 5 |
| `unit/typeScale.test.ts` | TIP-02 · una sola escala tipográfica para el monitor › once pasos crecientes, ninguno bajo 10 px, iguales en la hoja y en el canvas | passed | 1 |
| `unit/typeScale.test.ts` | TIP-02 · una sola escala tipográfica para el monitor › las hojas del monitor no declaran tamaños fuera de la escala | passed | 1 |
| `unit/uiActions.test.ts` | despacha acciones delegadas, preferencias y atajos sin activarlos al escribir | passed | 4635 |
| `unit/uiActions.test.ts` | PRF-01 · «Esfuerzo normal» baja la FR de A/C para llevar el ritmo, se deshace con el perfil y no toca un caso | passed | 59 |
| `unit/uiActions.test.ts` | la paleta conserva texto literal, búsqueda, foco, selección y cancelación | passed | 64 |
| `unit/uiActions.test.ts` | los perfiles mantienen sus etiquetas como texto y sus botones conservan ARIA | passed | 178 |
| `unit/uiActions.test.ts` | EDI-01 · un valor cambiado sin confirmar no se pierde en silencio al pasar a otra tecla, a Modo o a un bloqueo | passed | 2597 |
| `unit/uiActions.test.ts` | EDI-02 · la I:E también se escribe: «4», «1:4» y «2:1» valen; lo que no está en la lista se explica | passed | 1207 |
| `unit/uiActions.test.ts` | EDI-03 · con un valor no admitido, Enter no hace nada: queda lo escrito y el motivo, sin aviso ni «NaN» | passed | 2038 |
| `unit/uiActions.test.ts` | BLO-01 · el botón del bloqueo dice «Cancelar» en cola y en curso; qué cancela va en su nombre accesible | passed | 184 |
| `unit/uiActions.test.ts` | BAN-01 · la banda dice a qué velocidad va la simulación y si está parada | passed | 79 |
| `unit/uiActions.test.ts` | BAN-02 · la ventana de alarmas las ordena por prioridad, no por llegada | passed | 38 |
| `unit/uiActions.test.ts` | APR-01 · en móvil, ir al espacio educativo cierra el panel de bloqueo, que es fijo y taparía el texto | passed | 164 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › construye texto literal e iconos SVG sin convertir datos en etiquetas | passed | 88 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › lista y elige casos en el panel, preservando IDs, temas y viñetas literales | passed | 138 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › CC-01: la respuesta se juzga sólo con la meseta medida, y acertar tras fallarla cuenta como resuelto con ayuda | passed | 174 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › recién ajustado, el equilibrio queda pendiente: «–» y «Falta esperar»; el objetivo sigue a la vista y se puede reiniciar | passed | 160 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › la solución pedida nada más ajustar no da por equilibrio lo que aún se mueve: lo escribe una vez, al llegar | passed | 185 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › en el teléfono, comprobar lleva la hoja a la lista de criterios; en escritorio no se mueve nada | passed | 48 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › el objetivo sigue a la vista falte algo o no; el porqué va bajo la respuesta sólo en un diagnóstico | passed | 94 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › la cuenta atrás entre comprobaciones no rehace el panel: el foco sigue en el enlace | passed | 52 |
| `unit/uiDom.test.ts` | Casos, Aula y texto recibido › muestra la gasometría del modelo, limpia la reflexión al cambiar de caso y no evalúa sesiones importadas | passed | 137 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › mantiene el ajuste vigente hasta confirmar y permite cancelar el borrador | passed | 1037 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › ofrece duraciones válidas y conserva selección sin duplicar solicitudes de bloqueo | passed | 270 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › una medición de bloqueo sin resultado se marca con una X roja, como el equipo; sin medir, un guion | passed | 147 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › en espera, como el equipo: barra de presión tostada y teclas de procedimiento grises e inactivas | passed | 327 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › selecciona modos en el equipo y descarta el borrador al cerrar | passed | 174 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › valida límites de alarma antes de enviarlos y permite Off | passed | 115 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › la luz del bisel como la del equipo: prioridad a la derecha y mitad azul durante la pausa de audio | passed | 51 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › la lista de alarmas da valor y umbral en unidades de pantalla, con su unidad | passed | 67 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › la tabla de mediciones conserva sus filas entre cuadros: sólo cambian valor y estado | passed | 132 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › VMesp y FiO2 baja no se apagan, como en el equipo: el campo vacío es un error con el mínimo | passed | 92 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › «Fuga % N» encabeza el grupo de volumen como en el equipo: un entero, «—» sin dato | passed | 675 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › actualiza métricas, enmascara examen y fija la referencia al abrir la estimación | passed | 75 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › conserva eventos literales, orden inverso y alarma destacada | passed | 24 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › abre fundamentos con diagramas SVG y cambia de tema sin perder ocultación de examen | passed | 133 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › el Aula abre en la pestaña del tema del caso; la que se elige se respeta hasta cargar otro | passed | 111 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › «Desarrollo ↓» sólo está cuando hay algo que leer | passed | 44 |
| `unit/uiDom.test.ts` | edición, medición y navegación de diálogos › la trayectoria de la PaCO₂ empieza con el paciente nuevo: el cuadro del anterior no deja un punto | passed | 27 |
| `unit/uiDom.test.ts` | referencias del caso › muestran autor y año; sin año, la referencia tal cual | passed | 23 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › INT-01: seleccionar PEEP y girar sin confirmar no emite cambios | passed | 3 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › INT-02: confirmar una edición válida emite un único evento con el nuevo valor interno | passed | 1 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › INT-03: cancelar o vencer el plazo descarta el borrador (plazo identificado como propuesto) | passed | 1 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › INT-06: la rueda sin selección no altera nada; el bloqueo de pantalla impide editar | passed | 0 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › un valor inválido produce explicación y no se aproxima: VT hasta hacer el flujo > 160 L/min | passed | 0 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › PEEP: bajar desde 1 lleva a Off y subir desde Off lleva a 1 (Off no es 0) | passed | 0 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › con el campo vacío o ilegible, un paso parte del valor vigente: antes saltaba al máximo (VT 2000, FR 120) | passed | 1 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › seleccionar otra tecla descarta el borrador anterior sin aplicarlo | passed | 0 |
| `unit/uiState.test.ts` | INT · seleccionar/editar/confirmar/cancelar como transacciones › vista previa muestra consecuencias cruzadas (Tinsp y flujo derivados) antes de confirmar | passed | 0 |
| `unit/uiState.test.ts` | menú de modo como transacción › cancelar restaura todos los ajustes; confirmar entrega sólo los cambiados | passed | 0 |
| `unit/validation.test.ts` | escalones por tramo (D ficha 2014) en ambos sentidos › VT: 300 → 325 al subir; 300 → 295 al bajar; 1000 → 1050 / 975 | passed | 2 |
| `unit/validation.test.ts` | escalones por tramo (D ficha 2014) en ambos sentidos › 285 mL está en rejilla; 287 no; 300 no se convierte en 325 al cambiar de vista | passed | 0 |
| `unit/validation.test.ts` | escalones por tramo (D ficha 2014) en ambos sentidos › trigger de flujo: 3.0 → 3.5 al subir; 3.0 → 2.9 al bajar | passed | 0 |
| `unit/validation.test.ts` | escalones por tramo (D ficha 2014) en ambos sentidos › I:E de 0,1 en 0,1 (URM 13-12): 1:1.5 sube a 1:1.4 y baja a 1:1.6; 1:1.1 → 1:1 → 1.1:1; extremos 1:9 y 4:1 | passed | 1 |
| `unit/validation.test.ts` | escalones por tramo (D ficha 2014) en ambos sentidos › propiedad: subir y bajar desde un valor en rejilla (no extremo) devuelve el mismo valor | passed | 35 |
| `unit/validation.test.ts` | restricciones cruzadas (P sobre rangos D) › VT 2 L con Tinsp 0.5 s exige 240 L/min > 160: inválido con explicación, sin aproximar | passed | 0 |
| `unit/validation.test.ts` | restricciones cruzadas (P sobre rangos D) › FR 120 con I:E 4:1 deja Texp 0.1 s < 0.25: inválido | passed | 0 |
| `unit/validation.test.ts` | restricciones cruzadas (P sobre rangos D) › Pmáx ≤ PEEP es inválido; el banco es válido y deriva flujo 0.5 L/s | passed | 0 |
| `unit/validation.test.ts` | rejilla de valores admitidos (deslizador por índice) › gridValues enumera cada tramo con su paso y sin duplicar fronteras | passed | 5 |
| `unit/validation.test.ts` | rejilla de valores admitidos (deslizador por índice) › nearestGridValue devuelve un valor admitido y el más cercano | passed | 3 |
| `unit/viscoelastic.test.ts` | VIS-01 · modelo viscoelástico contra su solución analítica › con E2 = 0 el modelo es exactamente el de un compartimento | passed | 2 |
| `unit/viscoelastic.test.ts` | VIS-01 · modelo viscoelástico contra su solución analítica › inflado a flujo constante: la separación V − Vve sigue Q·tau·(1 − e^(−t/tau)) y no depende del paso | passed | 0 |
| `unit/viscoelastic.test.ts` | VIS-01 · modelo viscoelástico contra su solución analítica › oclusión: caída inmediata resistiva (Ppico − P1 = R·Q) y luego decaimiento exponencial hasta la meseta estática | passed | 0 |
| `unit/viscoelastic.test.ts` | VIS-01 · modelo viscoelástico contra su solución analítica › tras 6 constantes la meseta está a menos de 1 % del valor estático | passed | 0 |
| `unit/viscoelastic.test.ts` | VIS-02 · consecuencias en el ventilador › el bloqueo inspiratorio mide una meseta por encima de la estática y la Cstat resultante subestima la compliance | passed | 55 |
| `unit/viscoelastic.test.ts` | VIS-02 · consecuencias en el ventilador › una pausa corta no da meseta de ciclo: la presión sigue cayendo y se declara inestable | passed | 18 |
| `unit/viscoelastic.test.ts` | VIS-02 · consecuencias en el ventilador › sin relajación la misma pausa sí da meseta estable | passed | 17 |
| `unit/viscoelastic.test.ts` | VIS-03 · resistencia no lineal de Rohrer › con K2 = 5, duplicar el flujo multiplica la caída resistiva por 2,4 en vez de por 2 | passed | 8 |
| `unit/viscoelastic.test.ts` | VIS-03 · resistencia no lineal de Rohrer › K2 no cambia la meseta: la carga elástica es la misma | passed | 17 |
| `unit/viscoelastic.test.ts` | VIS-03 · resistencia no lineal de Rohrer › K2 fuera de 0–50 se rechaza | passed | 1 |
| `unit/viscoelastic.test.ts` | VIS-04 · la PEEPe de referencia no se contamina con la oclusión previa › tras un bloqueo espiratorio con atrapamiento, el ΔP y la Cstat del siguiente bloqueo usan PEEP, no PEEP total | passed | 63 |

## Playwright · 623 pasadas / 0 fallidas / 127 omitidas (por diseño: la prueba móvil sólo corre en el proyecto móvil)

| Proyecto | Archivo | Prueba | Estado | ms |
| --- | --- | --- | --- | --- |
| desktop-1280 | `build.spec.ts` | ARR-01 · si la app no llega a montarse, la pantalla lo dice en vez de parecer un monitor sano | passed | 579 |
| desktop-1280 | `build.spec.ts` | ARR-02 · un escenario mal escrito en la dirección se avisa, y en minúsculas se reconoce | passed | 649 |
| desktop-1280 | `build.spec.ts` | ARR-03 · si el programa no se descarga, el aviso sale en el acto y no a los 15 s | passed | 285 |
| desktop-1280 | `build.spec.ts` | ARR-04 · la página a medio montar no se enseña, y sin JavaScript no queda en blanco | passed | 953 |
| desktop-1280 | `build.spec.ts` | el build carga los Fundamentos sólo al llegar a ellos y reutiliza su módulo sin red | passed | 1049 |
| desktop-1280 | `build.spec.ts` | una carga fallida deja el simulador operativo y permite recuperar los Fundamentos | passed | 2454 |
| desktop-1280 | `clinicalCases.spec.ts` | CC-01: se elige en el panel, se resuelve en el ventilador con la mecánica oculta y se revela al aprobar | passed | 4778 |
| desktop-1280 | `clinicalCases.spec.ts` | CC-03: «Comprobar» marca con × lo que falta y su pista sin revelar la solución; con VT 400, FR 28 y un bloqueo se resuelve y la revela | passed | 15801 |
| desktop-1280 | `clinicalCases.spec.ts` | cada caso se lee entero en el panel sin desplazarse, con el título en una línea, antes y después de comprobar | skipped | 2230 |
| desktop-1280 | `clinicalCases.spec.ts` | durante la espera entre comprobaciones el foco del teclado sigue en el enlace de la referencia | passed | 6177 |
| desktop-1280 | `clinicalCases.spec.ts` | el panel abre en Paciente (perfiles, mecánica y eventos) en escritorio y cerrado en móvil; Casos tiene la lista | passed | 838 |
| desktop-1280 | `clinicalCases.spec.ts` | el resumen de práctica se descarga con el caso y su estado | passed | 968 |
| desktop-1280 | `clinicalCases.spec.ts` | la URL heredada ?view=teaching lleva a los Fundamentos y el monitor sigue en Curvas | passed | 980 |
| desktop-1280 | `clinicalCases.spec.ts` | la pregunta y la respuesta caben en el panel sin desplazarse | passed | 694 |
| desktop-1280 | `clinicalCases.spec.ts` | seis curvas con la lectura en vivo apagada; al responder, la marca sobre la curva y la frase; al terminar, la puntuación guardada | passed | 3137 |
| desktop-1280 | `clinicalCases.spec.ts` | volver al caso en curso no lo reinicia; elegir otro caso carga su paciente y limpia la reflexión | passed | 2652 |
| desktop-1280 | `clinicalCases.spec.ts` | «Aula» lleva a los Fundamentos bajo el equipo; en escritorio el caso sigue a la vista y nada desborda | passed | 980 |
| desktop-1280 | `clinicalCases.spec.ts` | «Salir del caso» vuelve a la exploración libre con el panel Paciente abierto | passed | 850 |
| desktop-1280 | `clinicalCases.spec.ts` | «Ver solución» revela el desarrollo sin aprobar y el caso queda como resuelto con ayuda | passed | 1007 |
| desktop-1280 | `clockStartup.spec.ts` | SC-02 respeta paused=1 durante el arranque | passed | 1231 |
| desktop-1280 | `clockStartup.spec.ts` | SC-12 respeta paused=1 durante el arranque | passed | 1113 |
| desktop-1280 | `clockStartup.spec.ts` | autopause=12001 detiene el reloj a 12004 | passed | 532 |
| desktop-1280 | `controls.spec.ts` | Descripción de variables muestra el glosario y las ayudas persisten al recargar | passed | 1590 |
| desktop-1280 | `controls.spec.ts` | Modo: el paso de VT cruza 300 mL por la regla, slider sincroniza y Cancelar no aplica | passed | 1856 |
| desktop-1280 | `controls.spec.ts` | NUM-COMA · «2,5» escrito con el teclado es 2,5: ni 25 ni Off, también con el navegador en inglés | passed | 2413 |
| desktop-1280 | `controls.spec.ts` | PREF-V · cada opción de la vista se mantiene al cambiar las demás y al recargar | passed | 1339 |
| desktop-1280 | `controls.spec.ts` | Paciente: − y deslizador modifican la mecánica simulada | passed | 708 |
| desktop-1280 | `controls.spec.ts` | VIS-V · «Personalizar vista» es una sola hoja bajo su botón: todo a la vista, sin velo sobre las curvas y sin desborde | passed | 1207 |
| desktop-1280 | `controls.spec.ts` | la barra de arriba, una sola, lleva Pausar, Equipo completo (en escritorio), Ayudas y Vista; Sesión y la versión, en Más opciones | passed | 509 |
| desktop-1280 | `controls.spec.ts` | la ventana de vista atrapa el foco y se cierra con Escape, con su botón o con un clic fuera | passed | 1559 |
| desktop-1280 | `controls.spec.ts` | las preferencias de ayudas no se escriben en una referencia fotográfica | passed | 688 |
| desktop-1280 | `controls.spec.ts` | los estados activos sobreviven al cierre y la pausa conserva la velocidad | passed | 955 |
| desktop-1280 | `controls.spec.ts` | los segmentados de Pantalla cambian sus controles y las preferencias persisten al recargar | passed | 1214 |
| desktop-1280 | `controls.spec.ts` | límites: Off vuelve al mínimo, admite Off y confirma sólo el borrador válido | passed | 1107 |
| desktop-1280 | `controls.spec.ts` | minRate respeta Off y su mínimo; switches y ayudas responden al teclado y al foco | passed | 1511 |
| desktop-1280 | `curvasGrandes.spec.ts` | ANT · tras bajar el VT, la Ppico y el VTesp dicen «antes…»; y una Pplat medida de nuevo, también | passed | 5540 |
| desktop-1280 | `curvasGrandes.spec.ts` | a 768 px la barra cabe en una línea y cada botón recibe su toque | passed | 1698 |
| desktop-1280 | `curvasGrandes.spec.ts` | a 826 px la barra cabe en una línea y cada botón recibe su toque | passed | 582 |
| desktop-1280 | `curvasGrandes.spec.ts` | con el panel Paciente abierto hay menos de 40 controles a la vista (antes, 49) | passed | 1742 |
| desktop-1280 | `curvasGrandes.spec.ts` | el caso y las curvas se ven a la vez: abrir un caso no cambia la vista | passed | 787 |
| desktop-1280 | `curvasGrandes.spec.ts` | el dibujo del lienzo tiene el tamaño de su caja: ni estirado ni recortado | passed | 446 |
| desktop-1280 | `curvasGrandes.spec.ts` | en espera y al volver, la disposición es la misma | passed | 1141 |
| desktop-1280 | `curvasGrandes.spec.ts` | en una tableta de 800 px las curvas van a todo lo ancho; debajo, el panel del caso y después el Aula | passed | 931 |
| desktop-1280 | `curvasGrandes.spec.ts` | en una ventana baja, el nombre del caso trae el panel a la vista | passed | 1995 |
| desktop-1280 | `curvasGrandes.spec.ts` | es la vista por omisión y a 1366 × 768 las curvas ocupan al menos el 35 % de la pantalla (antes, 13,8 %) | passed | 1237 |
| desktop-1280 | `curvasGrandes.spec.ts` | la captura PNG es la pantalla del equipo, sin curvas estiradas, y el lienzo vuelve a su tamaño | passed | 1669 |
| desktop-1280 | `curvasGrandes.spec.ts` | la fuga sólo se lee cuando la hay (SC-22), no con un circuito estanco | passed | 3081 |
| desktop-1280 | `curvasGrandes.spec.ts` | medir la Pplat no tapa las curvas: la ventana de bloqueo queda a su lado | passed | 3560 |
| desktop-1280 | `curvasGrandes.spec.ts` | pantalla táctil de 844 × 390: ajustar y bloquear con el dedo, con 44 px en cada botón | passed | 1146 |
| desktop-1280 | `curvasGrandes.spec.ts` | seis cifras, con la ΔP bajo la Pplat, y las flechas las recorren en el orden que se ve | passed | 1123 |
| desktop-1280 | `curvasGrandes.spec.ts` | tableta de 1024 × 768: ajustar y bloquear con el dedo, con 44 px en cada botón | passed | 1014 |
| desktop-1280 | `curvasGrandes.spec.ts` | tableta de 768 × 1024: ajustar y bloquear con el dedo, con 44 px en cada botón | passed | 935 |
| desktop-1280 | `curvasGrandes.spec.ts` | un ajuste se cambia sin salir: la PEEP pasa de 5 a 6 y el editor no tapa su tecla | passed | 5035 |
| desktop-1280 | `curvasGrandes.spec.ts` | una alarma no mueve las curvas ni su banda las pisa | passed | 803 |
| desktop-1280 | `curvasGrandes.spec.ts` | una cifra que no está entre las seis aparece mientras alarma | passed | 685 |
| desktop-1280 | `curvasGrandes.spec.ts` | una dirección con una pantalla que no existe se avisa y abre la de siempre | passed | 851 |
| desktop-1280 | `curvasGrandes.spec.ts` | «Equipo completo» y «Curvas grandes» van y vuelven; la elección se recuerda al recargar | passed | 1129 |
| desktop-1280 | `facil.spec.ts` | 10 s después de confirmar CPAP/PS con el paciente pasivo, FR, VMesp y VTesp se atenúan; FiO₂ no | passed | 5790 |
| desktop-1280 | `facil.spec.ts` | CC-01: tras «Comprobar» la pregunta sigue a la vista; acertado, el porqué bajo la respuesta | passed | 2998 |
| desktop-1280 | `facil.spec.ts` | a 1440×900, en exploración libre no se ve «Aula» ni desplazándose; desde CC-01 sí, y la paleta la abre | skipped | 241 |
| desktop-1280 | `facil.spec.ts` | a 2× el botón dice «Pausar» y luego «Reanudar», sin la velocidad | passed | 951 |
| desktop-1280 | `facil.spec.ts` | a 390×844, tras tocar «Obstructivo» la hoja se cierra y las curvas se ven | skipped | 779 |
| desktop-1280 | `facil.spec.ts` | al abrir, la casilla Pplat lleva «Bloqueo insp» y Cstat y ΔP no; tras un bloqueo, su valor y «hace N s» | passed | 2749 |
| desktop-1280 | `facil.spec.ts` | al abrir, ningún texto visible dice «Banco»; la bienvenida cuenta los casos que hay | passed | 572 |
| desktop-1280 | `facil.spec.ts` | al abrir, una línea de tres cifras; «de → a» tras cambiar el VT; P/F en un caso que la juzga; el resto en «Datos del modelo» | passed | 9774 |
| desktop-1280 | `facil.spec.ts` | la primera fila de la lista de la cabecera devuelve VT 500, A/C VC y C 50; la paleta la encuentra con «empezar» | passed | 5931 |
| desktop-1280 | `facil.spec.ts` | ningún botón dice sólo «Panel»; en el teléfono «Paciente y casos» cabe junto al nombre del escenario | passed | 686 |
| desktop-1280 | `facil.spec.ts` | tras confirmar un VT nuevo, «Antes · Después», «Inicio», «Ppico» y el resto quedan cada uno en su sitio | passed | 7512 |
| desktop-1280 | `facil.spec.ts` | «A/C VC», «CPAP/PS» y «Respaldo A/C PC» a 1440 y a 390 px | skipped | 943 |
| desktop-1280 | `instrument.spec.ts` | device dialog follows visible monitor bounds, scrolls internally, and resets before global personalization | passed | 1840 |
| desktop-1280 | `instrument.spec.ts` | mode edits stay draft on cancel and confirming sends only changed settings | passed | 4778 |
| desktop-1280 | `instrument.spec.ts` | resizing to 390×844 recomputes device dialog bounds without horizontal overflow | passed | 584 |
| desktop-1280 | `interaction.spec.ts` | ACC-01 · teclado: Tab llega a la tecla, Enter la abre, flechas ajustan, Enter confirma, Escape cancela | passed | 2032 |
| desktop-1280 | `interaction.spec.ts` | ALM-02/03 (UI) · reconocer no resuelve; resolver sin reconocer deja banda gris; reconocer después la limpia | passed | 5205 |
| desktop-1280 | `interaction.spec.ts` | CC-01 en examen: el panel Paciente y «Datos del modelo» muestran «?» en la mecánica (ni R 25 ni τ) | passed | 1002 |
| desktop-1280 | `interaction.spec.ts` | CC-01 fuera del examen: la mecánica queda tras «Mostrar valores», que cuenta como ayuda | passed | 934 |
| desktop-1280 | `interaction.spec.ts` | CC-06: antes de responder, la marca está en la curva sin nombre; tras responder, la línea dice «Esfuerzo inefectivo» | passed | 730 |
| desktop-1280 | `interaction.spec.ts` | CC-08: la línea sigue nombrando el esfuerzo inefectivo aunque la misma respiración cicle tarde | passed | 1813 |
| desktop-1280 | `interaction.spec.ts` | Casillas vive en Pantalla y se oculta fuera de Curvas | passed | 1917 |
| desktop-1280 | `interaction.spec.ts` | Comparar última respiración dibuja el ciclo previo atenuado bajo la traza actual | passed | 4023 |
| desktop-1280 | `interaction.spec.ts` | IMP-02 · sin Worker, la sesión importada se ve en las curvas | passed | 2994 |
| desktop-1280 | `interaction.spec.ts` | INT-01 · seleccionar PEEP y girar sin confirmar no cambia ajustes ni motor | passed | 1435 |
| desktop-1280 | `interaction.spec.ts` | INT-02 · confirmar edición válida: se aplica en la siguiente respiración | passed | 1606 |
| desktop-1280 | `interaction.spec.ts` | INT-02b · valor escrito fuera de rejilla se rechaza con explicación, no se aproxima | passed | 739 |
| desktop-1280 | `interaction.spec.ts` | INT-03 · cancelar y vencimiento del plazo no mutan ajustes | passed | 4246 |
| desktop-1280 | `interaction.spec.ts` | INT-04 · EN ESPERA: cancelar sigue ventilando; confirmar entra en espera; iniciar reanuda | passed | 1718 |
| desktop-1280 | `interaction.spec.ts` | INT-05 · cambiar de vista 100 veces no reinicia ni duplica el motor | passed | 2143 |
| desktop-1280 | `interaction.spec.ts` | INT-06 · rueda sin selección, flechas sin selección y bloqueo de controles no cambian nada | passed | 1349 |
| desktop-1280 | `interaction.spec.ts` | MES-E1 · tras un bloqueo válido en SC-01 la curva lleva R·Q y ΔP con las cifras del bloqueo | passed | 2832 |
| desktop-1280 | `interaction.spec.ts` | MES-E2 · examen: el bloqueo válido no se anota | passed | 3154 |
| desktop-1280 | `interaction.spec.ts` | MES-E2 · sin ayudas: el bloqueo válido no se anota | passed | 3258 |
| desktop-1280 | `interaction.spec.ts` | MES-E3 · con esfuerzo (SC-10) la meseta no es válida y no se anota | passed | 3180 |
| desktop-1280 | `interaction.spec.ts` | MES-E4 · pulsar un corchete abre el Aula en Presiones | passed | 4017 |
| desktop-1280 | `interaction.spec.ts` | MES-E5 · en frío, de la casilla Pplat a su valor en dos clics | passed | 1597 |
| desktop-1280 | `interaction.spec.ts` | MES-E5b · si la meseta no se asienta, el panel propone 6 s y al repetir mide (EPOC de CC-02); otro paciente vuelve a 3 s | passed | 4164 |
| desktop-1280 | `interaction.spec.ts` | MES-E5c · con una fuga la presión no se asienta por más tiempo que se le dé: el panel no pasa de 6 s | passed | 3847 |
| desktop-1280 | `interaction.spec.ts` | MES-E6 · la definición de una casilla aparece al pasar el puntero y no tapa ninguna cifra | passed | 847 |
| desktop-1280 | `interaction.spec.ts` | Modo explica en texto los modos que no se simulan | passed | 586 |
| desktop-1280 | `interaction.spec.ts` | P01-E · P0.1 desde el panel de bloqueos en SC-19: un valor con su hora | passed | 3095 |
| desktop-1280 | `interaction.spec.ts` | PRC-01 (UI) · bloqueo inspiratorio válido, con hora, que persiste al cerrar y reabrir el panel | passed | 3379 |
| desktop-1280 | `interaction.spec.ts` | Pausar, velocidad y Congelar viven en .signal-toolbar y no se confunden | passed | 942 |
| desktop-1280 | `interaction.spec.ts` | SC-01: de VT 500 a 625 los ejes se mantienen y el pico de volumen sube ≥ 1,2× en el panel | passed | 6764 |
| desktop-1280 | `interaction.spec.ts` | SC-09 · la oclusión se resuelve con controles visibles: reconocer y Restablecer mecánica | passed | 2777 |
| desktop-1280 | `interaction.spec.ts` | SC-24 nombra el disparo reverso bajo el equipo; en examen y con las ayudas apagadas se oculta | passed | 965 |
| desktop-1280 | `interaction.spec.ts` | SEC-01/02 · sin tráfico externo; marca de simulación discreta presente en todas las vistas y en el bisel | passed | 1792 |
| desktop-1280 | `interaction.spec.ts` | TIM-03 · pestaña oculta: pausa discreta y reanudación manual sin salto de reloj | passed | 3180 |
| desktop-1280 | `interaction.spec.ts` | TIM-03b · una pestaña que nace oculta también se pausa, con su motivo | passed | 2457 |
| desktop-1280 | `interaction.spec.ts` | VER-02 · una sesión de otro motor avisa en una franja que sigue al reanudar; una desconocida se rechaza (U-46) | passed | 1369 |
| desktop-1280 | `interaction.spec.ts` | abrir el circuito en la Y dispara la alarma alta; deshacer la resuelve y reconocer devuelve la banda al azul | passed | 4207 |
| desktop-1280 | `interaction.spec.ts` | aplica, deshace y restablece mecánica con perfiles completos | passed | 1423 |
| desktop-1280 | `interaction.spec.ts` | aplicar un perfil en Paciente conserva sesión, tiempo, ajustes y lo hecho en la práctica | passed | 2120 |
| desktop-1280 | `interaction.spec.ts` | cada tarjeta deja como máximo un párrafo visible fuera de «Por qué» | passed | 2898 |
| desktop-1280 | `interaction.spec.ts` | cargar SC-24 muestra la amplitud evocada 8 en el panel del paciente | passed | 1091 |
| desktop-1280 | `interaction.spec.ts` | cargar un caso con los mandos protegidos los suelta del todo: las teclas de ajuste vuelven a abrir el editor | passed | 1116 |
| desktop-1280 | `interaction.spec.ts` | cuatro controles a la vista (con las dos resistencias); la mecánica avanzada sale de la barra en cinco pestañas, un grupo a la vez | passed | 1488 |
| desktop-1280 | `interaction.spec.ts` | el Menú del equipo conserva sólo sus cinco entradas funcionales | passed | 746 |
| desktop-1280 | `interaction.spec.ts` | el bucle Pva·V con presión total se ve en el panel docente | passed | 775 |
| desktop-1280 | `interaction.spec.ts` | el campo vacío no vale como cero y el Resumen no revela las cifras tapadas | passed | 2218 |
| desktop-1280 | `interaction.spec.ts` | el contexto del encabezado muestra el caso y abre la lista de casos en el panel, sin diálogo | passed | 893 |
| desktop-1280 | `interaction.spec.ts` | el cursor cae donde apunta el puntero: el centro de la rejilla es el centro de la ventana | passed | 5738 |
| desktop-1280 | `interaction.spec.ts` | el cursor se maneja con el teclado, se anuncia, y sigue midiendo al recorrer la historia | passed | 5336 |
| desktop-1280 | `interaction.spec.ts` | el diálogo de personalización cierra con Escape y devuelve el foco | passed | 903 |
| desktop-1280 | `interaction.spec.ts` | el interruptor vive en el menú «…» y no en el monitor | passed | 553 |
| desktop-1280 | `interaction.spec.ts` | en el teléfono, con la hoja de un caso abierta, la lectura sale sobre la curva sin mover la página | skipped | 102 |
| desktop-1280 | `interaction.spec.ts` | en pausa, tocar la curva basta para leerla; reanudar la suelta, salvo que la congelara la persona | passed | 5551 |
| desktop-1280 | `interaction.spec.ts` | escritorio agrupa las opciones en ⋯ y Audio alterna aria-checked | passed | 2334 |
| desktop-1280 | `interaction.spec.ts` | la barra muestra como máximo cinco controles interactivos | passed | 708 |
| desktop-1280 | `interaction.spec.ts` | la escala alterna entre automática y fija | passed | 979 |
| desktop-1280 | `interaction.spec.ts` | la línea pide la PEEP total; tras el bloqueo dice cuánto dio, y otro ajuste la vuelve a pedir | passed | 24492 |
| desktop-1280 | `interaction.spec.ts` | la pantalla de protección lee el índice de estrés y construye la titulación con lo medido | passed | 7794 |
| desktop-1280 | `interaction.spec.ts` | la pantalla de ventilación muestra la gasometría del modelo y el monitor nunca la muestra | passed | 2306 |
| desktop-1280 | `interaction.spec.ts` | la primera visita ofrece explorar o casos clínicos; la bienvenida no se repite | passed | 1837 |
| desktop-1280 | `interaction.spec.ts` | la selección de 6 casillas grandes persiste y vuelve a 13 sin romper la tabla | passed | 1494 |
| desktop-1280 | `interaction.spec.ts` | la tecla muestra lo entregado; la propuesta confirmada se anuncia aparte con su flecha | passed | 807 |
| desktop-1280 | `interaction.spec.ts` | la velocidad se actualiza desde el menú y Escape devuelve el foco | passed | 1401 |
| desktop-1280 | `interaction.spec.ts` | la versión vive en Más opciones y ya no existe el listón de seguridad | passed | 1217 |
| desktop-1280 | `interaction.spec.ts` | los controles de tiempo caben sin desbordar el ancho del viewport | passed | 534 |
| desktop-1280 | `interaction.spec.ts` | los paneles laterales: uno a la vez, Esc devuelve el foco y se cierran al ir a Casos | passed | 1238 |
| desktop-1280 | `interaction.spec.ts` | los perfiles están deshabilitados en una referencia fotográfica | passed | 597 |
| desktop-1280 | `interaction.spec.ts` | los valores medidos se ocultan hasta que el alumno los estima | passed | 5553 |
| desktop-1280 | `interaction.spec.ts` | recorrer la historia desplaza la ventana en el tiempo | passed | 5382 |
| desktop-1280 | `interaction.spec.ts` | restablecer preferencias borra las de vista, conserva bienvenida y escenario, y avisa que se aplicará al recargar | passed | 924 |
| desktop-1280 | `interaction.spec.ts` | restaura escenario, vista y ventana de curvas al recargar | passed | 974 |
| desktop-1280 | `interaction.spec.ts` | sin bloqueo no inventa números; con bloqueo enseña la cuenta con los del monitor | passed | 2737 |
| desktop-1280 | `interaction.spec.ts` | subir PEEP por encima de la apertura recluta; bajarla por encima del cierre lo conserva | passed | 5100 |
| desktop-1280 | `interaction.spec.ts` | tocar o pulsar la curva congelada basta para medir | passed | 5424 |
| desktop-1280 | `interaction.spec.ts` | un `speed` ilegible se descarta con aviso y el motor avanza igual | passed | 1193 |
| desktop-1280 | `interaction.spec.ts` | un escenario de la dirección tiene prioridad sobre el guardado | passed | 447 |
| desktop-1280 | `interaction.spec.ts` | una intervención conserva automáticamente la última respiración completa como «Antes» | passed | 1581 |
| desktop-1280 | `interaction.spec.ts` | una sesión importada no evalúa el caso clínico que estaba abierto | passed | 1206 |
| desktop-1280 | `interaction.spec.ts` | una velocidad personalizada de la URL aparece entre las opciones | passed | 1091 |
| desktop-1280 | `interaction.spec.ts` | «Restrictivo»: la respiración de transición no lleva el eje de flujo más allá de ±120 | passed | 8834 |
| desktop-1280 | `interaction.spec.ts` | «TET 7,0 mm» fija el deslizador K₂ a 9,2 y moverlo a mano deja «Personalizado» | passed | 1638 |
| desktop-1280 | `measurementFidelity.spec.ts` | SC-09 prolongada: fuga sin denominador muestra motivo | passed | 4304 |
| desktop-1280 | `measurementFidelity.spec.ts` | SC-18: el bloqueo espiratorio con esfuerzo no delata el músculo en la cara del equipo | passed | 13631 |
| desktop-1280 | `measurementFidelity.spec.ts` | meseta estable con esfuerzo: el equipo muestra lo que mide y el Aula avisa que no es mecánica pasiva | passed | 1268 |
| desktop-1280 | `measurementFidelity.spec.ts` | pausa de ciclo: el equipo publica la meseta estable con o sin esfuerzo, sin delatar el músculo | passed | 1531 |
| desktop-1280 | `mobile.spec.ts` | Paciente conserva targets táctiles; la mecánica avanzada se abre a pantalla completa sobre la hoja | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | a 320 px las cinco velocidades caben enteras | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | a 320 px, durante el bloqueo caben «Cancelar», de 44 px, y las dos cifras con su unidad | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | a las seis cifras se suma la fuga cuando la hay (SC-22) y la que alarma | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | con el teclado abierto, «Modo y ajustes» sube hasta arriba y deja sitio a los campos | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | con la hoja abierta se ven Pva y Flujo; las respuestas miden 44 px y «Comprobar» se alcanza | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | con la hoja del caso abierta, el editor y el bloqueo quedan encima: se confirma un ajuste y se inicia | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | con la ventana de bloqueo abierta se llega a todas las teclas de ajuste, y los avisos salen sobre ella | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | con una red lenta, el hueco del equipo dice «Cargando…» tras un segundo y lo quita al montarse | passed | 3447 |
| desktop-1280 | `mobile.spec.ts` | datos grandes: los seis valores a la vista en dos columnas; bucles apilados; la alarma no se recorta | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | en Bucles, la barra para cambiar de vista queda en la pantalla | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | en los límites de alarma, la ayuda de los mínimos y de los máximos se lee entera | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | en ninguno de los tres modos se sale de su tecla el nombre de un ajuste | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | guía: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | la ayuda de un campo se lee entera bajo él, también la de la columna derecha | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | la cabecera muestra Buscar y ⋯; el menú añade Sesión | skipped | 123 |
| desktop-1280 | `mobile.spec.ts` | la captura PNG es la misma desde Curvas, Bucles y Tabla, y las curvas vuelven a su tamaño | passed | 1532 |
| desktop-1280 | `mobile.spec.ts` | la hoja del panel docente abre, cierra con el botón o Escape y devuelve el foco | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | la hoja vuelve a la columna del panel al ensanchar el viewport | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | la ventana arranca en 12 s y el tiempo a 2× | passed | 495 |
| desktop-1280 | `mobile.spec.ts` | las cuatro pestañas dan la misma ventana, en el mismo sitio | passed | 781 |
| desktop-1280 | `mobile.spec.ts` | límites: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | medido el bloqueo, tocar la hoja del caso cierra su panel: «Comprobar» y su resultado quedan a la vista | skipped | 1 |
| desktop-1280 | `mobile.spec.ts` | menú: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | modos: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | nada flota sobre los ajustes: Pausar y Personalizar quedan en la cabecera, siempre a la vista | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | sin caso arranca con el panel cerrado; al entrar a un caso, su hoja se abre sola | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | sin cerrar el editor se llega a todas las teclas, y con los mandos protegidos el bloqueo tampoco responde | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | sin desbordamiento; seis cifras legibles y las nueve teclas de ajuste a la vista; el editor, abajo, no tapa las curvas | skipped | 0 |
| desktop-1280 | `mobile.spec.ts` | sin desborde al cargar, abrir Menú y cambiar cada vista | skipped | 0 |
| desktop-1280 | `palette.spec.ts` | Ctrl+K abre la paleta y permite aplicar un perfil | passed | 553 |
| desktop-1280 | `palette.spec.ts` | Enter abre lo que se busca: «auto-PEEP», «velocidad», «P/F» y «caso 5» | passed | 906 |
| desktop-1280 | `palette.spec.ts` | Escape cierra la paleta y devuelve el foco al botón | passed | 513 |
| desktop-1280 | `palette.spec.ts` | desde el Aula, lo que sale en el equipo se trae a la vista: el bloqueo no se abre por encima del borde | passed | 715 |
| desktop-1280 | `palette.spec.ts` | filtra vistas y ejecuta la selección con las flechas | passed | 588 |
| desktop-1280 | `palette.spec.ts` | la cabecera no desborda horizontalmente | passed | 333 |
| desktop-1280 | `palette.spec.ts` | permite cargar un caso clínico por su identificador y lo presenta en el panel | passed | 619 |
| desktop-1280 | `palette.spec.ts` | una consulta sin coincidencias no ejecuta nada | passed | 562 |
| desktop-1280 | `pc.spec.ts` | Escape cierra primero el diálogo y el reloj del monitor muestra la hora del día | passed | 512 |
| desktop-1280 | `pc.spec.ts` | PEEP: el primer paso del deslizador es Off, no 0 | passed | 538 |
| desktop-1280 | `pc.spec.ts` | VTesp bajo y FR alta configurados en el diálogo se activan mientras ventila y se reflejan en la banda | passed | 1413 |
| desktop-1280 | `pc.spec.ts` | bloqueo inspiratorio rechazado por Pmáx: resultado no válido con motivo legible en el panel, sin aviso que lo tape | passed | 3334 |
| desktop-1280 | `pc.spec.ts` | cambiar a A/C PC desde el menú de modos: teclas rápidas, curvas y VT esperado | passed | 3356 |
| desktop-1280 | `pc.spec.ts` | deslizador recorre sólo valores admitidos; ± y deslizador coinciden; escritura fuera de rejilla sugiere el más cercano | passed | 1652 |
| desktop-1280 | `pc.spec.ts` | el VTesp mostrado cambia entre ciclos alrededor del volumen programado | passed | 13079 |
| desktop-1280 | `pc.spec.ts` | la columna de presión desciende de forma progresiva al terminar la inspiración | passed | 9207 |
| desktop-1280 | `pc.spec.ts` | menú de modo: flujo de base y disparo por presión; el disparo por flujo no puede superar el flujo de base | passed | 1949 |
| desktop-1280 | `pc.spec.ts` | ▶ es idempotente mientras hay solicitud; «Cancelar» la anula y se anuncia | passed | 932 |
| desktop-1280 | `ps.spec.ts` | SC-19: apnea provocada → alarma alta y respaldo; al deshacerla la apnea se resuelve y el respaldo sigue hasta confirmar el modo | passed | 7242 |
| desktop-1280 | `ps.spec.ts` | cambiar a CPAP/PS desde el menú de modos: bloque de respaldo, teclas rápidas y respiraciones espontáneas | passed | 6445 |
| desktop-1280 | `ps.spec.ts` | proteger los mandos con un ajuste cambiado sin confirmar dice que no se aplicó | passed | 713 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · alarma-alta | passed | 3098 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · aula | passed | 1865 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · bloqueo | passed | 2374 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · bloqueo-anotado | passed | 3721 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · bucles | passed | 3507 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · curvas | passed | 3287 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · curvas-grandes | passed | 2143 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · curvas-grandes-alarma | passed | 3264 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · curvas-grandes-bloqueo | passed | 3642 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · datos-grandes | passed | 2314 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · datos-modelo | passed | 3279 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · editor | passed | 2098 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · espera | passed | 1873 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · fuga | passed | 2483 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · guia | passed | 1041 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · limites | passed | 2264 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · modos | passed | 2065 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · panel | passed | 1587 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · practica-curvas | passed | 842 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · sesion | passed | 1085 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · tabla | passed | 3098 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · tendencias | passed | 6423 |
| desktop-1280 | `regresion.spec.ts` | VR-01 · vista | passed | 939 |
| desktop-1280 | `teachingHonesty.spec.ts` | SC-25 mantiene sus límites visibles en los Fundamentos | passed | 2046 |
| desktop-1280 | `teachingHonesty.spec.ts` | la apnea del Aula lleva lo medido en pacientes, con su cita | passed | 1629 |
| desktop-1280 | `teachingHonesty.spec.ts` | la ayuda del bloqueo anuncia la maniobra que está abierta | passed | 1019 |
| desktop-1280 | `transpulmonar.spec.ts` | PLU-E2E-01 · la tabla publica PL,ee, PL de meseta y ΔPL, marcadas como del modelo | passed | 3353 |
| desktop-1280 | `transpulmonar.spec.ts` | PLU-E2E-02 · la curva Pes/PL está apagada por omisión y se recuerda al encenderla | passed | 1250 |
| desktop-1280 | `transpulmonar.spec.ts` | PLU-E2E-03 · CC-09 abre con la curva Pes/PL encendida, sin guardarla, y los bloqueos dan la PL que juzga el caso | passed | 5244 |
| desktop-1280 | `visual.spec.ts` | DAT-08 · grupos y estado Pplat cambian al completar un bloqueo válido | passed | 3417 |
| desktop-1280 | `visual.spec.ts` | VIS · el exterior usa tema claro y conserva el fondo del equipo | passed | 532 |
| desktop-1280 | `visual.spec.ts` | VIS · en «Datos del modelo» cada cifra va pegada a su rótulo y el bucle no se deforma | passed | 555 |
| desktop-1280 | `visual.spec.ts` | VIS · los paneles laterales se quedan dentro de la pantalla cuando el panel va bajo el equipo | skipped | 833 |
| desktop-1280 | `visual.spec.ts` | VIS · panel Paciente compacto a 1440 px: gases, perfiles, mecánica y eventos sin desplazarse | skipped | 87 |
| desktop-1280 | `visual.spec.ts` | VIS-01 + DAT-02 · P1: panel denso y bloqueo; Pplat de bloqueo 32 y Cstat 19 fechados | passed | 789 |
| desktop-1280 | `visual.spec.ts` | VIS-02 + DAT-01 · P3: datos grandes; FiO2 set 100 / medida 97; VT set 285 / VTesp 295 | passed | 567 |
| desktop-1280 | `visual.spec.ts` | VIS-03 · banco SC-01 a t = 12 s: curvas, números y manómetro | passed | 1059 |
| desktop-1280 | `visual.spec.ts` | VIS-04 · alarma de Pmáx (SC-09): banda roja, luz del bisel y celda resaltada | passed | 2576 |
| desktop-1280 | `visual.spec.ts` | VIS-05 · vistas de bucles, tabla, tendencias y registro son funcionales | passed | 2116 |
| desktop-1280 | `visual.spec.ts` | VIS-06 · A/C PC: presión cuadrada con rampa, flujo decelerante y volumen exponencial; vista básica como P3 | passed | 2176 |
| desktop-1280 | `visual.spec.ts` | VIS-08 · CPAP/PS (SC-19): presión a PEEP + PS, flujo cortado al 25 % del pico, volumen del paciente | passed | 1667 |
| desktop-1280 | `visual.spec.ts` | no usa iconos informativos y sus descendientes caben | passed | 349 |
| desktop-1440 | `build.spec.ts` | ARR-01 · si la app no llega a montarse, la pantalla lo dice en vez de parecer un monitor sano | passed | 346 |
| desktop-1440 | `build.spec.ts` | ARR-02 · un escenario mal escrito en la dirección se avisa, y en minúsculas se reconoce | passed | 668 |
| desktop-1440 | `build.spec.ts` | ARR-03 · si el programa no se descarga, el aviso sale en el acto y no a los 15 s | passed | 334 |
| desktop-1440 | `build.spec.ts` | ARR-04 · la página a medio montar no se enseña, y sin JavaScript no queda en blanco | passed | 832 |
| desktop-1440 | `build.spec.ts` | el build carga los Fundamentos sólo al llegar a ellos y reutiliza su módulo sin red | passed | 1034 |
| desktop-1440 | `build.spec.ts` | una carga fallida deja el simulador operativo y permite recuperar los Fundamentos | passed | 2308 |
| desktop-1440 | `clinicalCases.spec.ts` | CC-01: se elige en el panel, se resuelve en el ventilador con la mecánica oculta y se revela al aprobar | passed | 4354 |
| desktop-1440 | `clinicalCases.spec.ts` | CC-03: «Comprobar» marca con × lo que falta y su pista sin revelar la solución; con VT 400, FR 28 y un bloqueo se resuelve y la revela | passed | 16250 |
| desktop-1440 | `clinicalCases.spec.ts` | cada caso se lee entero en el panel sin desplazarse, con el título en una línea, antes y después de comprobar | passed | 7315 |
| desktop-1440 | `clinicalCases.spec.ts` | durante la espera entre comprobaciones el foco del teclado sigue en el enlace de la referencia | passed | 6229 |
| desktop-1440 | `clinicalCases.spec.ts` | el panel abre en Paciente (perfiles, mecánica y eventos) en escritorio y cerrado en móvil; Casos tiene la lista | passed | 732 |
| desktop-1440 | `clinicalCases.spec.ts` | el resumen de práctica se descarga con el caso y su estado | passed | 758 |
| desktop-1440 | `clinicalCases.spec.ts` | la URL heredada ?view=teaching lleva a los Fundamentos y el monitor sigue en Curvas | passed | 767 |
| desktop-1440 | `clinicalCases.spec.ts` | la pregunta y la respuesta caben en el panel sin desplazarse | skipped | 333 |
| desktop-1440 | `clinicalCases.spec.ts` | seis curvas con la lectura en vivo apagada; al responder, la marca sobre la curva y la frase; al terminar, la puntuación guardada | passed | 3198 |
| desktop-1440 | `clinicalCases.spec.ts` | volver al caso en curso no lo reinicia; elegir otro caso carga su paciente y limpia la reflexión | passed | 2228 |
| desktop-1440 | `clinicalCases.spec.ts` | «Aula» lleva a los Fundamentos bajo el equipo; en escritorio el caso sigue a la vista y nada desborda | passed | 1188 |
| desktop-1440 | `clinicalCases.spec.ts` | «Salir del caso» vuelve a la exploración libre con el panel Paciente abierto | passed | 1265 |
| desktop-1440 | `clinicalCases.spec.ts` | «Ver solución» revela el desarrollo sin aprobar y el caso queda como resuelto con ayuda | passed | 960 |
| desktop-1440 | `clockStartup.spec.ts` | SC-02 respeta paused=1 durante el arranque | passed | 1028 |
| desktop-1440 | `clockStartup.spec.ts` | SC-12 respeta paused=1 durante el arranque | passed | 1047 |
| desktop-1440 | `clockStartup.spec.ts` | autopause=12001 detiene el reloj a 12004 | passed | 558 |
| desktop-1440 | `controls.spec.ts` | Descripción de variables muestra el glosario y las ayudas persisten al recargar | passed | 1120 |
| desktop-1440 | `controls.spec.ts` | Modo: el paso de VT cruza 300 mL por la regla, slider sincroniza y Cancelar no aplica | passed | 2236 |
| desktop-1440 | `controls.spec.ts` | NUM-COMA · «2,5» escrito con el teclado es 2,5: ni 25 ni Off, también con el navegador en inglés | passed | 1778 |
| desktop-1440 | `controls.spec.ts` | PREF-V · cada opción de la vista se mantiene al cambiar las demás y al recargar | passed | 1514 |
| desktop-1440 | `controls.spec.ts` | Paciente: − y deslizador modifican la mecánica simulada | passed | 954 |
| desktop-1440 | `controls.spec.ts` | VIS-V · «Personalizar vista» es una sola hoja bajo su botón: todo a la vista, sin velo sobre las curvas y sin desborde | passed | 896 |
| desktop-1440 | `controls.spec.ts` | la barra de arriba, una sola, lleva Pausar, Equipo completo (en escritorio), Ayudas y Vista; Sesión y la versión, en Más opciones | passed | 1295 |
| desktop-1440 | `controls.spec.ts` | la ventana de vista atrapa el foco y se cierra con Escape, con su botón o con un clic fuera | passed | 1069 |
| desktop-1440 | `controls.spec.ts` | las preferencias de ayudas no se escriben en una referencia fotográfica | passed | 661 |
| desktop-1440 | `controls.spec.ts` | los estados activos sobreviven al cierre y la pausa conserva la velocidad | passed | 910 |
| desktop-1440 | `controls.spec.ts` | los segmentados de Pantalla cambian sus controles y las preferencias persisten al recargar | passed | 1336 |
| desktop-1440 | `controls.spec.ts` | límites: Off vuelve al mínimo, admite Off y confirma sólo el borrador válido | passed | 1414 |
| desktop-1440 | `controls.spec.ts` | minRate respeta Off y su mínimo; switches y ayudas responden al teclado y al foco | passed | 1949 |
| desktop-1440 | `curvasGrandes.spec.ts` | ANT · tras bajar el VT, la Ppico y el VTesp dicen «antes…»; y una Pplat medida de nuevo, también | passed | 5565 |
| desktop-1440 | `curvasGrandes.spec.ts` | a 768 px la barra cabe en una línea y cada botón recibe su toque | passed | 536 |
| desktop-1440 | `curvasGrandes.spec.ts` | a 826 px la barra cabe en una línea y cada botón recibe su toque | passed | 806 |
| desktop-1440 | `curvasGrandes.spec.ts` | con el panel Paciente abierto hay menos de 40 controles a la vista (antes, 49) | passed | 1636 |
| desktop-1440 | `curvasGrandes.spec.ts` | el caso y las curvas se ven a la vez: abrir un caso no cambia la vista | passed | 874 |
| desktop-1440 | `curvasGrandes.spec.ts` | el dibujo del lienzo tiene el tamaño de su caja: ni estirado ni recortado | passed | 795 |
| desktop-1440 | `curvasGrandes.spec.ts` | en espera y al volver, la disposición es la misma | passed | 1058 |
| desktop-1440 | `curvasGrandes.spec.ts` | en una tableta de 800 px las curvas van a todo lo ancho; debajo, el panel del caso y después el Aula | passed | 456 |
| desktop-1440 | `curvasGrandes.spec.ts` | en una ventana baja, el nombre del caso trae el panel a la vista | passed | 781 |
| desktop-1440 | `curvasGrandes.spec.ts` | es la vista por omisión y a 1366 × 768 las curvas ocupan al menos el 35 % de la pantalla (antes, 13,8 %) | passed | 666 |
| desktop-1440 | `curvasGrandes.spec.ts` | la captura PNG es la pantalla del equipo, sin curvas estiradas, y el lienzo vuelve a su tamaño | passed | 1400 |
| desktop-1440 | `curvasGrandes.spec.ts` | la fuga sólo se lee cuando la hay (SC-22), no con un circuito estanco | passed | 3025 |
| desktop-1440 | `curvasGrandes.spec.ts` | medir la Pplat no tapa las curvas: la ventana de bloqueo queda a su lado | passed | 3330 |
| desktop-1440 | `curvasGrandes.spec.ts` | pantalla táctil de 844 × 390: ajustar y bloquear con el dedo, con 44 px en cada botón | passed | 885 |
| desktop-1440 | `curvasGrandes.spec.ts` | seis cifras, con la ΔP bajo la Pplat, y las flechas las recorren en el orden que se ve | passed | 556 |
| desktop-1440 | `curvasGrandes.spec.ts` | tableta de 1024 × 768: ajustar y bloquear con el dedo, con 44 px en cada botón | passed | 1026 |
| desktop-1440 | `curvasGrandes.spec.ts` | tableta de 768 × 1024: ajustar y bloquear con el dedo, con 44 px en cada botón | passed | 1045 |
| desktop-1440 | `curvasGrandes.spec.ts` | un ajuste se cambia sin salir: la PEEP pasa de 5 a 6 y el editor no tapa su tecla | passed | 5385 |
| desktop-1440 | `curvasGrandes.spec.ts` | una alarma no mueve las curvas ni su banda las pisa | passed | 702 |
| desktop-1440 | `curvasGrandes.spec.ts` | una cifra que no está entre las seis aparece mientras alarma | passed | 1175 |
| desktop-1440 | `curvasGrandes.spec.ts` | una dirección con una pantalla que no existe se avisa y abre la de siempre | passed | 1093 |
| desktop-1440 | `curvasGrandes.spec.ts` | «Equipo completo» y «Curvas grandes» van y vuelven; la elección se recuerda al recargar | passed | 1379 |
| desktop-1440 | `facil.spec.ts` | 10 s después de confirmar CPAP/PS con el paciente pasivo, FR, VMesp y VTesp se atenúan; FiO₂ no | passed | 6274 |
| desktop-1440 | `facil.spec.ts` | CC-01: tras «Comprobar» la pregunta sigue a la vista; acertado, el porqué bajo la respuesta | passed | 3312 |
| desktop-1440 | `facil.spec.ts` | a 1440×900, en exploración libre no se ve «Aula» ni desplazándose; desde CC-01 sí, y la paleta la abre | passed | 1240 |
| desktop-1440 | `facil.spec.ts` | a 2× el botón dice «Pausar» y luego «Reanudar», sin la velocidad | passed | 698 |
| desktop-1440 | `facil.spec.ts` | a 390×844, tras tocar «Obstructivo» la hoja se cierra y las curvas se ven | skipped | 94 |
| desktop-1440 | `facil.spec.ts` | al abrir, la casilla Pplat lleva «Bloqueo insp» y Cstat y ΔP no; tras un bloqueo, su valor y «hace N s» | passed | 3158 |
| desktop-1440 | `facil.spec.ts` | al abrir, ningún texto visible dice «Banco»; la bienvenida cuenta los casos que hay | passed | 1128 |
| desktop-1440 | `facil.spec.ts` | al abrir, una línea de tres cifras; «de → a» tras cambiar el VT; P/F en un caso que la juzga; el resto en «Datos del modelo» | passed | 9468 |
| desktop-1440 | `facil.spec.ts` | la primera fila de la lista de la cabecera devuelve VT 500, A/C VC y C 50; la paleta la encuentra con «empezar» | passed | 5377 |
| desktop-1440 | `facil.spec.ts` | ningún botón dice sólo «Panel»; en el teléfono «Paciente y casos» cabe junto al nombre del escenario | passed | 837 |
| desktop-1440 | `facil.spec.ts` | tras confirmar un VT nuevo, «Antes · Después», «Inicio», «Ppico» y el resto quedan cada uno en su sitio | passed | 8147 |
| desktop-1440 | `facil.spec.ts` | «A/C VC», «CPAP/PS» y «Respaldo A/C PC» a 1440 y a 390 px | passed | 5808 |
| desktop-1440 | `instrument.spec.ts` | device dialog follows visible monitor bounds, scrolls internally, and resets before global personalization | passed | 1474 |
| desktop-1440 | `instrument.spec.ts` | mode edits stay draft on cancel and confirming sends only changed settings | passed | 4902 |
| desktop-1440 | `instrument.spec.ts` | resizing to 390×844 recomputes device dialog bounds without horizontal overflow | passed | 505 |
| desktop-1440 | `interaction.spec.ts` | ACC-01 · teclado: Tab llega a la tecla, Enter la abre, flechas ajustan, Enter confirma, Escape cancela | passed | 2480 |
| desktop-1440 | `interaction.spec.ts` | ALM-02/03 (UI) · reconocer no resuelve; resolver sin reconocer deja banda gris; reconocer después la limpia | passed | 4715 |
| desktop-1440 | `interaction.spec.ts` | CC-01 en examen: el panel Paciente y «Datos del modelo» muestran «?» en la mecánica (ni R 25 ni τ) | passed | 1146 |
| desktop-1440 | `interaction.spec.ts` | CC-01 fuera del examen: la mecánica queda tras «Mostrar valores», que cuenta como ayuda | passed | 871 |
| desktop-1440 | `interaction.spec.ts` | CC-06: antes de responder, la marca está en la curva sin nombre; tras responder, la línea dice «Esfuerzo inefectivo» | passed | 920 |
| desktop-1440 | `interaction.spec.ts` | CC-08: la línea sigue nombrando el esfuerzo inefectivo aunque la misma respiración cicle tarde | passed | 2145 |
| desktop-1440 | `interaction.spec.ts` | Casillas vive en Pantalla y se oculta fuera de Curvas | passed | 1266 |
| desktop-1440 | `interaction.spec.ts` | Comparar última respiración dibuja el ciclo previo atenuado bajo la traza actual | passed | 3670 |
| desktop-1440 | `interaction.spec.ts` | IMP-02 · sin Worker, la sesión importada se ve en las curvas | passed | 2922 |
| desktop-1440 | `interaction.spec.ts` | INT-01 · seleccionar PEEP y girar sin confirmar no cambia ajustes ni motor | passed | 743 |
| desktop-1440 | `interaction.spec.ts` | INT-02 · confirmar edición válida: se aplica en la siguiente respiración | passed | 1646 |
| desktop-1440 | `interaction.spec.ts` | INT-02b · valor escrito fuera de rejilla se rechaza con explicación, no se aproxima | passed | 992 |
| desktop-1440 | `interaction.spec.ts` | INT-03 · cancelar y vencimiento del plazo no mutan ajustes | passed | 3956 |
| desktop-1440 | `interaction.spec.ts` | INT-04 · EN ESPERA: cancelar sigue ventilando; confirmar entra en espera; iniciar reanuda | passed | 1963 |
| desktop-1440 | `interaction.spec.ts` | INT-05 · cambiar de vista 100 veces no reinicia ni duplica el motor | passed | 2117 |
| desktop-1440 | `interaction.spec.ts` | INT-06 · rueda sin selección, flechas sin selección y bloqueo de controles no cambian nada | passed | 1527 |
| desktop-1440 | `interaction.spec.ts` | MES-E1 · tras un bloqueo válido en SC-01 la curva lleva R·Q y ΔP con las cifras del bloqueo | passed | 2781 |
| desktop-1440 | `interaction.spec.ts` | MES-E2 · examen: el bloqueo válido no se anota | passed | 3208 |
| desktop-1440 | `interaction.spec.ts` | MES-E2 · sin ayudas: el bloqueo válido no se anota | passed | 3098 |
| desktop-1440 | `interaction.spec.ts` | MES-E3 · con esfuerzo (SC-10) la meseta no es válida y no se anota | passed | 3135 |
| desktop-1440 | `interaction.spec.ts` | MES-E4 · pulsar un corchete abre el Aula en Presiones | passed | 4037 |
| desktop-1440 | `interaction.spec.ts` | MES-E5 · en frío, de la casilla Pplat a su valor en dos clics | passed | 1708 |
| desktop-1440 | `interaction.spec.ts` | MES-E5b · si la meseta no se asienta, el panel propone 6 s y al repetir mide (EPOC de CC-02); otro paciente vuelve a 3 s | passed | 4075 |
| desktop-1440 | `interaction.spec.ts` | MES-E5c · con una fuga la presión no se asienta por más tiempo que se le dé: el panel no pasa de 6 s | passed | 3886 |
| desktop-1440 | `interaction.spec.ts` | MES-E6 · la definición de una casilla aparece al pasar el puntero y no tapa ninguna cifra | passed | 823 |
| desktop-1440 | `interaction.spec.ts` | Modo explica en texto los modos que no se simulan | passed | 1751 |
| desktop-1440 | `interaction.spec.ts` | P01-E · P0.1 desde el panel de bloqueos en SC-19: un valor con su hora | passed | 4699 |
| desktop-1440 | `interaction.spec.ts` | PRC-01 (UI) · bloqueo inspiratorio válido, con hora, que persiste al cerrar y reabrir el panel | passed | 4852 |
| desktop-1440 | `interaction.spec.ts` | Pausar, velocidad y Congelar viven en .signal-toolbar y no se confunden | passed | 1091 |
| desktop-1440 | `interaction.spec.ts` | SC-01: de VT 500 a 625 los ejes se mantienen y el pico de volumen sube ≥ 1,2× en el panel | passed | 6583 |
| desktop-1440 | `interaction.spec.ts` | SC-09 · la oclusión se resuelve con controles visibles: reconocer y Restablecer mecánica | passed | 2833 |
| desktop-1440 | `interaction.spec.ts` | SC-24 nombra el disparo reverso bajo el equipo; en examen y con las ayudas apagadas se oculta | passed | 1186 |
| desktop-1440 | `interaction.spec.ts` | SEC-01/02 · sin tráfico externo; marca de simulación discreta presente en todas las vistas y en el bisel | passed | 1012 |
| desktop-1440 | `interaction.spec.ts` | TIM-03 · pestaña oculta: pausa discreta y reanudación manual sin salto de reloj | passed | 3518 |
| desktop-1440 | `interaction.spec.ts` | TIM-03b · una pestaña que nace oculta también se pausa, con su motivo | passed | 2020 |
| desktop-1440 | `interaction.spec.ts` | VER-02 · una sesión de otro motor avisa en una franja que sigue al reanudar; una desconocida se rechaza (U-46) | passed | 1775 |
| desktop-1440 | `interaction.spec.ts` | abrir el circuito en la Y dispara la alarma alta; deshacer la resuelve y reconocer devuelve la banda al azul | passed | 5204 |
| desktop-1440 | `interaction.spec.ts` | aplica, deshace y restablece mecánica con perfiles completos | passed | 1284 |
| desktop-1440 | `interaction.spec.ts` | aplicar un perfil en Paciente conserva sesión, tiempo, ajustes y lo hecho en la práctica | passed | 3196 |
| desktop-1440 | `interaction.spec.ts` | cada tarjeta deja como máximo un párrafo visible fuera de «Por qué» | passed | 1931 |
| desktop-1440 | `interaction.spec.ts` | cargar SC-24 muestra la amplitud evocada 8 en el panel del paciente | passed | 970 |
| desktop-1440 | `interaction.spec.ts` | cargar un caso con los mandos protegidos los suelta del todo: las teclas de ajuste vuelven a abrir el editor | passed | 1399 |
| desktop-1440 | `interaction.spec.ts` | cuatro controles a la vista (con las dos resistencias); la mecánica avanzada sale de la barra en cinco pestañas, un grupo a la vez | passed | 1124 |
| desktop-1440 | `interaction.spec.ts` | el Menú del equipo conserva sólo sus cinco entradas funcionales | passed | 851 |
| desktop-1440 | `interaction.spec.ts` | el bucle Pva·V con presión total se ve en el panel docente | passed | 824 |
| desktop-1440 | `interaction.spec.ts` | el campo vacío no vale como cero y el Resumen no revela las cifras tapadas | passed | 2476 |
| desktop-1440 | `interaction.spec.ts` | el contexto del encabezado muestra el caso y abre la lista de casos en el panel, sin diálogo | passed | 603 |
| desktop-1440 | `interaction.spec.ts` | el cursor cae donde apunta el puntero: el centro de la rejilla es el centro de la ventana | passed | 5964 |
| desktop-1440 | `interaction.spec.ts` | el cursor se maneja con el teclado, se anuncia, y sigue midiendo al recorrer la historia | passed | 5277 |
| desktop-1440 | `interaction.spec.ts` | el diálogo de personalización cierra con Escape y devuelve el foco | passed | 904 |
| desktop-1440 | `interaction.spec.ts` | el interruptor vive en el menú «…» y no en el monitor | passed | 972 |
| desktop-1440 | `interaction.spec.ts` | en el teléfono, con la hoja de un caso abierta, la lectura sale sobre la curva sin mover la página | skipped | 95 |
| desktop-1440 | `interaction.spec.ts` | en pausa, tocar la curva basta para leerla; reanudar la suelta, salvo que la congelara la persona | passed | 7057 |
| desktop-1440 | `interaction.spec.ts` | escritorio agrupa las opciones en ⋯ y Audio alterna aria-checked | passed | 2842 |
| desktop-1440 | `interaction.spec.ts` | la barra muestra como máximo cinco controles interactivos | passed | 464 |
| desktop-1440 | `interaction.spec.ts` | la escala alterna entre automática y fija | passed | 1158 |
| desktop-1440 | `interaction.spec.ts` | la línea pide la PEEP total; tras el bloqueo dice cuánto dio, y otro ajuste la vuelve a pedir | passed | 24980 |
| desktop-1440 | `interaction.spec.ts` | la pantalla de protección lee el índice de estrés y construye la titulación con lo medido | passed | 7274 |
| desktop-1440 | `interaction.spec.ts` | la pantalla de ventilación muestra la gasometría del modelo y el monitor nunca la muestra | passed | 2054 |
| desktop-1440 | `interaction.spec.ts` | la primera visita ofrece explorar o casos clínicos; la bienvenida no se repite | passed | 930 |
| desktop-1440 | `interaction.spec.ts` | la selección de 6 casillas grandes persiste y vuelve a 13 sin romper la tabla | passed | 1106 |
| desktop-1440 | `interaction.spec.ts` | la tecla muestra lo entregado; la propuesta confirmada se anuncia aparte con su flecha | passed | 1137 |
| desktop-1440 | `interaction.spec.ts` | la velocidad se actualiza desde el menú y Escape devuelve el foco | passed | 821 |
| desktop-1440 | `interaction.spec.ts` | la versión vive en Más opciones y ya no existe el listón de seguridad | passed | 768 |
| desktop-1440 | `interaction.spec.ts` | los controles de tiempo caben sin desbordar el ancho del viewport | passed | 473 |
| desktop-1440 | `interaction.spec.ts` | los paneles laterales: uno a la vez, Esc devuelve el foco y se cierran al ir a Casos | passed | 1234 |
| desktop-1440 | `interaction.spec.ts` | los perfiles están deshabilitados en una referencia fotográfica | passed | 619 |
| desktop-1440 | `interaction.spec.ts` | los valores medidos se ocultan hasta que el alumno los estima | passed | 5461 |
| desktop-1440 | `interaction.spec.ts` | recorrer la historia desplaza la ventana en el tiempo | passed | 5600 |
| desktop-1440 | `interaction.spec.ts` | restablecer preferencias borra las de vista, conserva bienvenida y escenario, y avisa que se aplicará al recargar | passed | 914 |
| desktop-1440 | `interaction.spec.ts` | restaura escenario, vista y ventana de curvas al recargar | passed | 1183 |
| desktop-1440 | `interaction.spec.ts` | sin bloqueo no inventa números; con bloqueo enseña la cuenta con los del monitor | passed | 2816 |
| desktop-1440 | `interaction.spec.ts` | subir PEEP por encima de la apertura recluta; bajarla por encima del cierre lo conserva | passed | 5505 |
| desktop-1440 | `interaction.spec.ts` | tocar o pulsar la curva congelada basta para medir | passed | 5420 |
| desktop-1440 | `interaction.spec.ts` | un `speed` ilegible se descarta con aviso y el motor avanza igual | passed | 854 |
| desktop-1440 | `interaction.spec.ts` | un escenario de la dirección tiene prioridad sobre el guardado | passed | 539 |
| desktop-1440 | `interaction.spec.ts` | una intervención conserva automáticamente la última respiración completa como «Antes» | passed | 2544 |
| desktop-1440 | `interaction.spec.ts` | una sesión importada no evalúa el caso clínico que estaba abierto | passed | 969 |
| desktop-1440 | `interaction.spec.ts` | una velocidad personalizada de la URL aparece entre las opciones | passed | 603 |
| desktop-1440 | `interaction.spec.ts` | «Restrictivo»: la respiración de transición no lleva el eje de flujo más allá de ±120 | passed | 8847 |
| desktop-1440 | `interaction.spec.ts` | «TET 7,0 mm» fija el deslizador K₂ a 9,2 y moverlo a mano deja «Personalizado» | passed | 2387 |
| desktop-1440 | `measurementFidelity.spec.ts` | SC-09 prolongada: fuga sin denominador muestra motivo | passed | 4382 |
| desktop-1440 | `measurementFidelity.spec.ts` | SC-18: el bloqueo espiratorio con esfuerzo no delata el músculo en la cara del equipo | passed | 13868 |
| desktop-1440 | `measurementFidelity.spec.ts` | meseta estable con esfuerzo: el equipo muestra lo que mide y el Aula avisa que no es mecánica pasiva | passed | 1383 |
| desktop-1440 | `measurementFidelity.spec.ts` | pausa de ciclo: el equipo publica la meseta estable con o sin esfuerzo, sin delatar el músculo | passed | 1536 |
| desktop-1440 | `mobile.spec.ts` | Paciente conserva targets táctiles; la mecánica avanzada se abre a pantalla completa sobre la hoja | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | a 320 px las cinco velocidades caben enteras | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | a 320 px, durante el bloqueo caben «Cancelar», de 44 px, y las dos cifras con su unidad | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | a las seis cifras se suma la fuga cuando la hay (SC-22) y la que alarma | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | con el teclado abierto, «Modo y ajustes» sube hasta arriba y deja sitio a los campos | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | con la hoja abierta se ven Pva y Flujo; las respuestas miden 44 px y «Comprobar» se alcanza | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | con la hoja del caso abierta, el editor y el bloqueo quedan encima: se confirma un ajuste y se inicia | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | con la ventana de bloqueo abierta se llega a todas las teclas de ajuste, y los avisos salen sobre ella | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | con una red lenta, el hueco del equipo dice «Cargando…» tras un segundo y lo quita al montarse | passed | 3394 |
| desktop-1440 | `mobile.spec.ts` | datos grandes: los seis valores a la vista en dos columnas; bucles apilados; la alarma no se recorta | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | en Bucles, la barra para cambiar de vista queda en la pantalla | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | en los límites de alarma, la ayuda de los mínimos y de los máximos se lee entera | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | en ninguno de los tres modos se sale de su tecla el nombre de un ajuste | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | guía: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | la ayuda de un campo se lee entera bajo él, también la de la columna derecha | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | la cabecera muestra Buscar y ⋯; el menú añade Sesión | skipped | 87 |
| desktop-1440 | `mobile.spec.ts` | la captura PNG es la misma desde Curvas, Bucles y Tabla, y las curvas vuelven a su tamaño | passed | 1558 |
| desktop-1440 | `mobile.spec.ts` | la hoja del panel docente abre, cierra con el botón o Escape y devuelve el foco | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | la hoja vuelve a la columna del panel al ensanchar el viewport | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | la ventana arranca en 12 s y el tiempo a 2× | passed | 440 |
| desktop-1440 | `mobile.spec.ts` | las cuatro pestañas dan la misma ventana, en el mismo sitio | passed | 808 |
| desktop-1440 | `mobile.spec.ts` | límites: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | medido el bloqueo, tocar la hoja del caso cierra su panel: «Comprobar» y su resultado quedan a la vista | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | menú: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | modos: cerrar, campos, deslizadores, interruptores y pestañas | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | nada flota sobre los ajustes: Pausar y Personalizar quedan en la cabecera, siempre a la vista | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | sin caso arranca con el panel cerrado; al entrar a un caso, su hoja se abre sola | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | sin cerrar el editor se llega a todas las teclas, y con los mandos protegidos el bloqueo tampoco responde | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | sin desbordamiento; seis cifras legibles y las nueve teclas de ajuste a la vista; el editor, abajo, no tapa las curvas | skipped | 0 |
| desktop-1440 | `mobile.spec.ts` | sin desborde al cargar, abrir Menú y cambiar cada vista | skipped | 0 |
| desktop-1440 | `palette.spec.ts` | Ctrl+K abre la paleta y permite aplicar un perfil | passed | 741 |
| desktop-1440 | `palette.spec.ts` | Enter abre lo que se busca: «auto-PEEP», «velocidad», «P/F» y «caso 5» | passed | 1633 |
| desktop-1440 | `palette.spec.ts` | Escape cierra la paleta y devuelve el foco al botón | passed | 613 |
| desktop-1440 | `palette.spec.ts` | desde el Aula, lo que sale en el equipo se trae a la vista: el bloqueo no se abre por encima del borde | passed | 980 |
| desktop-1440 | `palette.spec.ts` | filtra vistas y ejecuta la selección con las flechas | passed | 605 |
| desktop-1440 | `palette.spec.ts` | la cabecera no desborda horizontalmente | passed | 569 |
| desktop-1440 | `palette.spec.ts` | permite cargar un caso clínico por su identificador y lo presenta en el panel | passed | 706 |
| desktop-1440 | `palette.spec.ts` | una consulta sin coincidencias no ejecuta nada | passed | 675 |
| desktop-1440 | `pc.spec.ts` | Escape cierra primero el diálogo y el reloj del monitor muestra la hora del día | passed | 844 |
| desktop-1440 | `pc.spec.ts` | PEEP: el primer paso del deslizador es Off, no 0 | passed | 1130 |
| desktop-1440 | `pc.spec.ts` | VTesp bajo y FR alta configurados en el diálogo se activan mientras ventila y se reflejan en la banda | passed | 3112 |
| desktop-1440 | `pc.spec.ts` | bloqueo inspiratorio rechazado por Pmáx: resultado no válido con motivo legible en el panel, sin aviso que lo tape | passed | 3221 |
| desktop-1440 | `pc.spec.ts` | cambiar a A/C PC desde el menú de modos: teclas rápidas, curvas y VT esperado | passed | 3217 |
| desktop-1440 | `pc.spec.ts` | deslizador recorre sólo valores admitidos; ± y deslizador coinciden; escritura fuera de rejilla sugiere el más cercano | passed | 1809 |
| desktop-1440 | `pc.spec.ts` | el VTesp mostrado cambia entre ciclos alrededor del volumen programado | passed | 12669 |
| desktop-1440 | `pc.spec.ts` | la columna de presión desciende de forma progresiva al terminar la inspiración | passed | 9393 |
| desktop-1440 | `pc.spec.ts` | menú de modo: flujo de base y disparo por presión; el disparo por flujo no puede superar el flujo de base | passed | 1808 |
| desktop-1440 | `pc.spec.ts` | ▶ es idempotente mientras hay solicitud; «Cancelar» la anula y se anuncia | passed | 1566 |
| desktop-1440 | `ps.spec.ts` | SC-19: apnea provocada → alarma alta y respaldo; al deshacerla la apnea se resuelve y el respaldo sigue hasta confirmar el modo | passed | 7430 |
| desktop-1440 | `ps.spec.ts` | cambiar a CPAP/PS desde el menú de modos: bloque de respaldo, teclas rápidas y respiraciones espontáneas | passed | 6552 |
| desktop-1440 | `ps.spec.ts` | proteger los mandos con un ajuste cambiado sin confirmar dice que no se aplicó | passed | 1001 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · alarma-alta | skipped | 236 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · aula | skipped | 240 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · bloqueo | skipped | 118 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · bloqueo-anotado | skipped | 193 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · bucles | skipped | 300 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · curvas | skipped | 434 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · curvas-grandes | skipped | 181 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · curvas-grandes-alarma | skipped | 155 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · curvas-grandes-bloqueo | skipped | 182 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · datos-grandes | skipped | 1133 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · datos-modelo | skipped | 201 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · editor | skipped | 323 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · espera | skipped | 105 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · fuga | skipped | 273 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · guia | skipped | 456 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · limites | skipped | 219 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · modos | skipped | 213 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · panel | skipped | 300 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · practica-curvas | skipped | 266 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · sesion | skipped | 327 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · tabla | skipped | 353 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · tendencias | skipped | 305 |
| desktop-1440 | `regresion.spec.ts` | VR-01 · vista | skipped | 293 |
| desktop-1440 | `teachingHonesty.spec.ts` | SC-25 mantiene sus límites visibles en los Fundamentos | passed | 1771 |
| desktop-1440 | `teachingHonesty.spec.ts` | la apnea del Aula lleva lo medido en pacientes, con su cita | passed | 1930 |
| desktop-1440 | `teachingHonesty.spec.ts` | la ayuda del bloqueo anuncia la maniobra que está abierta | passed | 1153 |
| desktop-1440 | `transpulmonar.spec.ts` | PLU-E2E-01 · la tabla publica PL,ee, PL de meseta y ΔPL, marcadas como del modelo | passed | 3741 |
| desktop-1440 | `transpulmonar.spec.ts` | PLU-E2E-02 · la curva Pes/PL está apagada por omisión y se recuerda al encenderla | passed | 1360 |
| desktop-1440 | `transpulmonar.spec.ts` | PLU-E2E-03 · CC-09 abre con la curva Pes/PL encendida, sin guardarla, y los bloqueos dan la PL que juzga el caso | passed | 5592 |
| desktop-1440 | `visual.spec.ts` | DAT-08 · grupos y estado Pplat cambian al completar un bloqueo válido | passed | 3038 |
| desktop-1440 | `visual.spec.ts` | VIS · el exterior usa tema claro y conserva el fondo del equipo | passed | 819 |
| desktop-1440 | `visual.spec.ts` | VIS · en «Datos del modelo» cada cifra va pegada a su rótulo y el bucle no se deforma | passed | 638 |
| desktop-1440 | `visual.spec.ts` | VIS · los paneles laterales se quedan dentro de la pantalla cuando el panel va bajo el equipo | passed | 738 |
| desktop-1440 | `visual.spec.ts` | VIS · panel Paciente compacto a 1440 px: gases, perfiles, mecánica y eventos sin desplazarse | passed | 941 |
| desktop-1440 | `visual.spec.ts` | VIS-01 + DAT-02 · P1: panel denso y bloqueo; Pplat de bloqueo 32 y Cstat 19 fechados | passed | 1105 |
| desktop-1440 | `visual.spec.ts` | VIS-02 + DAT-01 · P3: datos grandes; FiO2 set 100 / medida 97; VT set 285 / VTesp 295 | passed | 1025 |
| desktop-1440 | `visual.spec.ts` | VIS-03 · banco SC-01 a t = 12 s: curvas, números y manómetro | passed | 1388 |
| desktop-1440 | `visual.spec.ts` | VIS-04 · alarma de Pmáx (SC-09): banda roja, luz del bisel y celda resaltada | passed | 3385 |
| desktop-1440 | `visual.spec.ts` | VIS-05 · vistas de bucles, tabla, tendencias y registro son funcionales | passed | 2538 |
| desktop-1440 | `visual.spec.ts` | VIS-06 · A/C PC: presión cuadrada con rampa, flujo decelerante y volumen exponencial; vista básica como P3 | passed | 2228 |
| desktop-1440 | `visual.spec.ts` | VIS-08 · CPAP/PS (SC-19): presión a PEEP + PS, flujo cortado al 25 % del pico, volumen del paciente | passed | 1826 |
| desktop-1440 | `visual.spec.ts` | no usa iconos informativos y sus descendientes caben | passed | 1365 |
| mobile | `build.spec.ts` | ARR-01 · si la app no llega a montarse, la pantalla lo dice en vez de parecer un monitor sano | passed | 296 |
| mobile | `build.spec.ts` | ARR-02 · un escenario mal escrito en la dirección se avisa, y en minúsculas se reconoce | passed | 902 |
| mobile | `build.spec.ts` | ARR-03 · si el programa no se descarga, el aviso sale en el acto y no a los 15 s | passed | 442 |
| mobile | `build.spec.ts` | ARR-04 · la página a medio montar no se enseña, y sin JavaScript no queda en blanco | passed | 1166 |
| mobile | `build.spec.ts` | el build carga los Fundamentos sólo al llegar a ellos y reutiliza su módulo sin red | passed | 1314 |
| mobile | `build.spec.ts` | una carga fallida deja el simulador operativo y permite recuperar los Fundamentos | passed | 2469 |
| mobile | `clinicalCases.spec.ts` | CC-01: se elige en el panel, se resuelve en el ventilador con la mecánica oculta y se revela al aprobar | passed | 4567 |
| mobile | `clinicalCases.spec.ts` | CC-03: «Comprobar» marca con × lo que falta y su pista sin revelar la solución; con VT 400, FR 28 y un bloqueo se resuelve y la revela | passed | 15830 |
| mobile | `clinicalCases.spec.ts` | cada caso se lee entero en el panel sin desplazarse, con el título en una línea, antes y después de comprobar | skipped | 204 |
| mobile | `clinicalCases.spec.ts` | durante la espera entre comprobaciones el foco del teclado sigue en el enlace de la referencia | passed | 6408 |
| mobile | `clinicalCases.spec.ts` | el panel abre en Paciente (perfiles, mecánica y eventos) en escritorio y cerrado en móvil; Casos tiene la lista | passed | 772 |
| mobile | `clinicalCases.spec.ts` | el resumen de práctica se descarga con el caso y su estado | passed | 1319 |
| mobile | `clinicalCases.spec.ts` | la URL heredada ?view=teaching lleva a los Fundamentos y el monitor sigue en Curvas | passed | 1121 |
| mobile | `clinicalCases.spec.ts` | la pregunta y la respuesta caben en el panel sin desplazarse | passed | 2498 |
| mobile | `clinicalCases.spec.ts` | seis curvas con la lectura en vivo apagada; al responder, la marca sobre la curva y la frase; al terminar, la puntuación guardada | passed | 4806 |
| mobile | `clinicalCases.spec.ts` | volver al caso en curso no lo reinicia; elegir otro caso carga su paciente y limpia la reflexión | passed | 2233 |
| mobile | `clinicalCases.spec.ts` | «Aula» lleva a los Fundamentos bajo el equipo; en escritorio el caso sigue a la vista y nada desborda | passed | 1177 |
| mobile | `clinicalCases.spec.ts` | «Salir del caso» vuelve a la exploración libre con el panel Paciente abierto | passed | 1095 |
| mobile | `clinicalCases.spec.ts` | «Ver solución» revela el desarrollo sin aprobar y el caso queda como resuelto con ayuda | passed | 1305 |
| mobile | `clockStartup.spec.ts` | SC-02 respeta paused=1 durante el arranque | passed | 1233 |
| mobile | `clockStartup.spec.ts` | SC-12 respeta paused=1 durante el arranque | passed | 1460 |
| mobile | `clockStartup.spec.ts` | autopause=12001 detiene el reloj a 12004 | passed | 1436 |
| mobile | `controls.spec.ts` | Descripción de variables muestra el glosario y las ayudas persisten al recargar | passed | 1290 |
| mobile | `controls.spec.ts` | Modo: el paso de VT cruza 300 mL por la regla, slider sincroniza y Cancelar no aplica | passed | 2286 |
| mobile | `controls.spec.ts` | NUM-COMA · «2,5» escrito con el teclado es 2,5: ni 25 ni Off, también con el navegador en inglés | passed | 3985 |
| mobile | `controls.spec.ts` | PREF-V · cada opción de la vista se mantiene al cambiar las demás y al recargar | passed | 1800 |
| mobile | `controls.spec.ts` | Paciente: − y deslizador modifican la mecánica simulada | passed | 1272 |
| mobile | `controls.spec.ts` | VIS-V · «Personalizar vista» es una sola hoja bajo su botón: todo a la vista, sin velo sobre las curvas y sin desborde | passed | 847 |
| mobile | `controls.spec.ts` | la barra de arriba, una sola, lleva Pausar, Equipo completo (en escritorio), Ayudas y Vista; Sesión y la versión, en Más opciones | passed | 880 |
| mobile | `controls.spec.ts` | la ventana de vista atrapa el foco y se cierra con Escape, con su botón o con un clic fuera | passed | 1539 |
| mobile | `controls.spec.ts` | las preferencias de ayudas no se escriben en una referencia fotográfica | passed | 1418 |
| mobile | `controls.spec.ts` | los estados activos sobreviven al cierre y la pausa conserva la velocidad | passed | 1312 |
| mobile | `controls.spec.ts` | los segmentados de Pantalla cambian sus controles y las preferencias persisten al recargar | passed | 1765 |
| mobile | `controls.spec.ts` | límites: Off vuelve al mínimo, admite Off y confirma sólo el borrador válido | passed | 1887 |
| mobile | `controls.spec.ts` | minRate respeta Off y su mínimo; switches y ayudas responden al teclado y al foco | passed | 2465 |
| mobile | `curvasGrandes.spec.ts` | ANT · tras bajar el VT, la Ppico y el VTesp dicen «antes…»; y una Pplat medida de nuevo, también | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | a 768 px la barra cabe en una línea y cada botón recibe su toque | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | a 826 px la barra cabe en una línea y cada botón recibe su toque | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | con el panel Paciente abierto hay menos de 40 controles a la vista (antes, 49) | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | el caso y las curvas se ven a la vez: abrir un caso no cambia la vista | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | el dibujo del lienzo tiene el tamaño de su caja: ni estirado ni recortado | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | en espera y al volver, la disposición es la misma | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | en una tableta de 800 px las curvas van a todo lo ancho; debajo, el panel del caso y después el Aula | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | en una ventana baja, el nombre del caso trae el panel a la vista | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | es la vista por omisión y a 1366 × 768 las curvas ocupan al menos el 35 % de la pantalla (antes, 13,8 %) | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | la captura PNG es la pantalla del equipo, sin curvas estiradas, y el lienzo vuelve a su tamaño | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | la fuga sólo se lee cuando la hay (SC-22), no con un circuito estanco | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | medir la Pplat no tapa las curvas: la ventana de bloqueo queda a su lado | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | pantalla táctil de 844 × 390: ajustar y bloquear con el dedo, con 44 px en cada botón | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | seis cifras, con la ΔP bajo la Pplat, y las flechas las recorren en el orden que se ve | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | tableta de 1024 × 768: ajustar y bloquear con el dedo, con 44 px en cada botón | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | tableta de 768 × 1024: ajustar y bloquear con el dedo, con 44 px en cada botón | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | un ajuste se cambia sin salir: la PEEP pasa de 5 a 6 y el editor no tapa su tecla | skipped | 1 |
| mobile | `curvasGrandes.spec.ts` | una alarma no mueve las curvas ni su banda las pisa | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | una cifra que no está entre las seis aparece mientras alarma | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | una dirección con una pantalla que no existe se avisa y abre la de siempre | skipped | 0 |
| mobile | `curvasGrandes.spec.ts` | «Equipo completo» y «Curvas grandes» van y vuelven; la elección se recuerda al recargar | skipped | 0 |
| mobile | `facil.spec.ts` | 10 s después de confirmar CPAP/PS con el paciente pasivo, FR, VMesp y VTesp se atenúan; FiO₂ no | passed | 6238 |
| mobile | `facil.spec.ts` | CC-01: tras «Comprobar» la pregunta sigue a la vista; acertado, el porqué bajo la respuesta | passed | 3501 |
| mobile | `facil.spec.ts` | a 1440×900, en exploración libre no se ve «Aula» ni desplazándose; desde CC-01 sí, y la paleta la abre | skipped | 1085 |
| mobile | `facil.spec.ts` | a 2× el botón dice «Pausar» y luego «Reanudar», sin la velocidad | passed | 2436 |
| mobile | `facil.spec.ts` | a 390×844, tras tocar «Obstructivo» la hoja se cierra y las curvas se ven | passed | 2094 |
| mobile | `facil.spec.ts` | al abrir, la casilla Pplat lleva «Bloqueo insp» y Cstat y ΔP no; tras un bloqueo, su valor y «hace N s» | passed | 4066 |
| mobile | `facil.spec.ts` | al abrir, ningún texto visible dice «Banco»; la bienvenida cuenta los casos que hay | passed | 1115 |
| mobile | `facil.spec.ts` | al abrir, una línea de tres cifras; «de → a» tras cambiar el VT; P/F en un caso que la juzga; el resto en «Datos del modelo» | passed | 9808 |
| mobile | `facil.spec.ts` | la primera fila de la lista de la cabecera devuelve VT 500, A/C VC y C 50; la paleta la encuentra con «empezar» | passed | 6754 |
| mobile | `facil.spec.ts` | ningún botón dice sólo «Panel»; en el teléfono «Paciente y casos» cabe junto al nombre del escenario | passed | 1408 |
| mobile | `facil.spec.ts` | tras confirmar un VT nuevo, «Antes · Después», «Inicio», «Ppico» y el resto quedan cada uno en su sitio | passed | 8120 |
| mobile | `facil.spec.ts` | «A/C VC», «CPAP/PS» y «Respaldo A/C PC» a 1440 y a 390 px | passed | 6410 |
| mobile | `instrument.spec.ts` | device dialog follows visible monitor bounds, scrolls internally, and resets before global personalization | passed | 1439 |
| mobile | `instrument.spec.ts` | mode edits stay draft on cancel and confirming sends only changed settings | passed | 6483 |
| mobile | `instrument.spec.ts` | resizing to 390×844 recomputes device dialog bounds without horizontal overflow | passed | 871 |
| mobile | `interaction.spec.ts` | ACC-01 · teclado: Tab llega a la tecla, Enter la abre, flechas ajustan, Enter confirma, Escape cancela | passed | 1823 |
| mobile | `interaction.spec.ts` | ALM-02/03 (UI) · reconocer no resuelve; resolver sin reconocer deja banda gris; reconocer después la limpia | passed | 4989 |
| mobile | `interaction.spec.ts` | CC-01 en examen: el panel Paciente y «Datos del modelo» muestran «?» en la mecánica (ni R 25 ni τ) | passed | 1109 |
| mobile | `interaction.spec.ts` | CC-01 fuera del examen: la mecánica queda tras «Mostrar valores», que cuenta como ayuda | passed | 1282 |
| mobile | `interaction.spec.ts` | CC-06: antes de responder, la marca está en la curva sin nombre; tras responder, la línea dice «Esfuerzo inefectivo» | passed | 1248 |
| mobile | `interaction.spec.ts` | CC-08: la línea sigue nombrando el esfuerzo inefectivo aunque la misma respiración cicle tarde | passed | 2873 |
| mobile | `interaction.spec.ts` | Casillas vive en Pantalla y se oculta fuera de Curvas | passed | 2004 |
| mobile | `interaction.spec.ts` | Comparar última respiración dibuja el ciclo previo atenuado bajo la traza actual | passed | 4245 |
| mobile | `interaction.spec.ts` | IMP-02 · sin Worker, la sesión importada se ve en las curvas | passed | 3438 |
| mobile | `interaction.spec.ts` | INT-01 · seleccionar PEEP y girar sin confirmar no cambia ajustes ni motor | passed | 1100 |
| mobile | `interaction.spec.ts` | INT-02 · confirmar edición válida: se aplica en la siguiente respiración | passed | 1885 |
| mobile | `interaction.spec.ts` | INT-02b · valor escrito fuera de rejilla se rechaza con explicación, no se aproxima | passed | 1022 |
| mobile | `interaction.spec.ts` | INT-03 · cancelar y vencimiento del plazo no mutan ajustes | passed | 4140 |
| mobile | `interaction.spec.ts` | INT-04 · EN ESPERA: cancelar sigue ventilando; confirmar entra en espera; iniciar reanuda | passed | 1988 |
| mobile | `interaction.spec.ts` | INT-05 · cambiar de vista 100 veces no reinicia ni duplica el motor | passed | 2177 |
| mobile | `interaction.spec.ts` | INT-06 · rueda sin selección, flechas sin selección y bloqueo de controles no cambian nada | passed | 1841 |
| mobile | `interaction.spec.ts` | MES-E1 · tras un bloqueo válido en SC-01 la curva lleva R·Q y ΔP con las cifras del bloqueo | passed | 3206 |
| mobile | `interaction.spec.ts` | MES-E2 · examen: el bloqueo válido no se anota | passed | 3411 |
| mobile | `interaction.spec.ts` | MES-E2 · sin ayudas: el bloqueo válido no se anota | passed | 3383 |
| mobile | `interaction.spec.ts` | MES-E3 · con esfuerzo (SC-10) la meseta no es válida y no se anota | passed | 3374 |
| mobile | `interaction.spec.ts` | MES-E4 · pulsar un corchete abre el Aula en Presiones | passed | 3645 |
| mobile | `interaction.spec.ts` | MES-E5 · en frío, de la casilla Pplat a su valor en dos clics | passed | 1913 |
| mobile | `interaction.spec.ts` | MES-E5b · si la meseta no se asienta, el panel propone 6 s y al repetir mide (EPOC de CC-02); otro paciente vuelve a 3 s | passed | 4199 |
| mobile | `interaction.spec.ts` | MES-E5c · con una fuga la presión no se asienta por más tiempo que se le dé: el panel no pasa de 6 s | passed | 4103 |
| mobile | `interaction.spec.ts` | MES-E6 · la definición de una casilla aparece al pasar el puntero y no tapa ninguna cifra | passed | 1057 |
| mobile | `interaction.spec.ts` | Modo explica en texto los modos que no se simulan | passed | 893 |
| mobile | `interaction.spec.ts` | P01-E · P0.1 desde el panel de bloqueos en SC-19: un valor con su hora | passed | 4341 |
| mobile | `interaction.spec.ts` | PRC-01 (UI) · bloqueo inspiratorio válido, con hora, que persiste al cerrar y reabrir el panel | passed | 4751 |
| mobile | `interaction.spec.ts` | Pausar, velocidad y Congelar viven en .signal-toolbar y no se confunden | passed | 1606 |
| mobile | `interaction.spec.ts` | SC-01: de VT 500 a 625 los ejes se mantienen y el pico de volumen sube ≥ 1,2× en el panel | passed | 6848 |
| mobile | `interaction.spec.ts` | SC-09 · la oclusión se resuelve con controles visibles: reconocer y Restablecer mecánica | passed | 2930 |
| mobile | `interaction.spec.ts` | SC-24 nombra el disparo reverso bajo el equipo; en examen y con las ayudas apagadas se oculta | passed | 1015 |
| mobile | `interaction.spec.ts` | SEC-01/02 · sin tráfico externo; marca de simulación discreta presente en todas las vistas y en el bisel | passed | 1429 |
| mobile | `interaction.spec.ts` | TIM-03 · pestaña oculta: pausa discreta y reanudación manual sin salto de reloj | passed | 3464 |
| mobile | `interaction.spec.ts` | TIM-03b · una pestaña que nace oculta también se pausa, con su motivo | passed | 2427 |
| mobile | `interaction.spec.ts` | VER-02 · una sesión de otro motor avisa en una franja que sigue al reanudar; una desconocida se rechaza (U-46) | passed | 1862 |
| mobile | `interaction.spec.ts` | abrir el circuito en la Y dispara la alarma alta; deshacer la resuelve y reconocer devuelve la banda al azul | passed | 6209 |
| mobile | `interaction.spec.ts` | aplica, deshace y restablece mecánica con perfiles completos | passed | 1666 |
| mobile | `interaction.spec.ts` | aplicar un perfil en Paciente conserva sesión, tiempo, ajustes y lo hecho en la práctica | passed | 2547 |
| mobile | `interaction.spec.ts` | cada tarjeta deja como máximo un párrafo visible fuera de «Por qué» | passed | 1182 |
| mobile | `interaction.spec.ts` | cargar SC-24 muestra la amplitud evocada 8 en el panel del paciente | passed | 1296 |
| mobile | `interaction.spec.ts` | cargar un caso con los mandos protegidos los suelta del todo: las teclas de ajuste vuelven a abrir el editor | passed | 1222 |
| mobile | `interaction.spec.ts` | cuatro controles a la vista (con las dos resistencias); la mecánica avanzada sale de la barra en cinco pestañas, un grupo a la vez | passed | 2565 |
| mobile | `interaction.spec.ts` | el Menú del equipo conserva sólo sus cinco entradas funcionales | passed | 1147 |
| mobile | `interaction.spec.ts` | el bucle Pva·V con presión total se ve en el panel docente | passed | 1399 |
| mobile | `interaction.spec.ts` | el campo vacío no vale como cero y el Resumen no revela las cifras tapadas | passed | 1392 |
| mobile | `interaction.spec.ts` | el contexto del encabezado muestra el caso y abre la lista de casos en el panel, sin diálogo | passed | 916 |
| mobile | `interaction.spec.ts` | el cursor cae donde apunta el puntero: el centro de la rejilla es el centro de la ventana | passed | 5883 |
| mobile | `interaction.spec.ts` | el cursor se maneja con el teclado, se anuncia, y sigue midiendo al recorrer la historia | passed | 5886 |
| mobile | `interaction.spec.ts` | el diálogo de personalización cierra con Escape y devuelve el foco | passed | 1095 |
| mobile | `interaction.spec.ts` | el interruptor vive en el menú «…» y no en el monitor | passed | 1603 |
| mobile | `interaction.spec.ts` | en el teléfono, con la hoja de un caso abierta, la lectura sale sobre la curva sin mover la página | passed | 5238 |
| mobile | `interaction.spec.ts` | en pausa, tocar la curva basta para leerla; reanudar la suelta, salvo que la congelara la persona | passed | 5987 |
| mobile | `interaction.spec.ts` | escritorio agrupa las opciones en ⋯ y Audio alterna aria-checked | skipped | 244 |
| mobile | `interaction.spec.ts` | la barra muestra como máximo cinco controles interactivos | passed | 866 |
| mobile | `interaction.spec.ts` | la escala alterna entre automática y fija | passed | 1485 |
| mobile | `interaction.spec.ts` | la línea pide la PEEP total; tras el bloqueo dice cuánto dio, y otro ajuste la vuelve a pedir | passed | 24864 |
| mobile | `interaction.spec.ts` | la pantalla de protección lee el índice de estrés y construye la titulación con lo medido | passed | 6799 |
| mobile | `interaction.spec.ts` | la pantalla de ventilación muestra la gasometría del modelo y el monitor nunca la muestra | passed | 2179 |
| mobile | `interaction.spec.ts` | la primera visita ofrece explorar o casos clínicos; la bienvenida no se repite | passed | 1333 |
| mobile | `interaction.spec.ts` | la selección de 6 casillas grandes persiste y vuelve a 13 sin romper la tabla | passed | 1478 |
| mobile | `interaction.spec.ts` | la tecla muestra lo entregado; la propuesta confirmada se anuncia aparte con su flecha | passed | 913 |
| mobile | `interaction.spec.ts` | la velocidad se actualiza desde el menú y Escape devuelve el foco | passed | 1122 |
| mobile | `interaction.spec.ts` | la versión vive en Más opciones y ya no existe el listón de seguridad | passed | 975 |
| mobile | `interaction.spec.ts` | los controles de tiempo caben sin desbordar el ancho del viewport | passed | 1139 |
| mobile | `interaction.spec.ts` | los paneles laterales: uno a la vez, Esc devuelve el foco y se cierran al ir a Casos | skipped | 541 |
| mobile | `interaction.spec.ts` | los perfiles están deshabilitados en una referencia fotográfica | passed | 888 |
| mobile | `interaction.spec.ts` | los valores medidos se ocultan hasta que el alumno los estima | passed | 6218 |
| mobile | `interaction.spec.ts` | recorrer la historia desplaza la ventana en el tiempo | passed | 5598 |
| mobile | `interaction.spec.ts` | restablecer preferencias borra las de vista, conserva bienvenida y escenario, y avisa que se aplicará al recargar | passed | 1251 |
| mobile | `interaction.spec.ts` | restaura escenario, vista y ventana de curvas al recargar | passed | 1554 |
| mobile | `interaction.spec.ts` | sin bloqueo no inventa números; con bloqueo enseña la cuenta con los del monitor | passed | 3111 |
| mobile | `interaction.spec.ts` | subir PEEP por encima de la apertura recluta; bajarla por encima del cierre lo conserva | passed | 5768 |
| mobile | `interaction.spec.ts` | tocar o pulsar la curva congelada basta para medir | passed | 5641 |
| mobile | `interaction.spec.ts` | un `speed` ilegible se descarta con aviso y el motor avanza igual | passed | 1114 |
| mobile | `interaction.spec.ts` | un escenario de la dirección tiene prioridad sobre el guardado | passed | 744 |
| mobile | `interaction.spec.ts` | una intervención conserva automáticamente la última respiración completa como «Antes» | passed | 2264 |
| mobile | `interaction.spec.ts` | una sesión importada no evalúa el caso clínico que estaba abierto | passed | 990 |
| mobile | `interaction.spec.ts` | una velocidad personalizada de la URL aparece entre las opciones | passed | 1669 |
| mobile | `interaction.spec.ts` | «Restrictivo»: la respiración de transición no lleva el eje de flujo más allá de ±120 | passed | 8965 |
| mobile | `interaction.spec.ts` | «TET 7,0 mm» fija el deslizador K₂ a 9,2 y moverlo a mano deja «Personalizado» | passed | 1541 |
| mobile | `measurementFidelity.spec.ts` | SC-09 prolongada: fuga sin denominador muestra motivo | passed | 4797 |
| mobile | `measurementFidelity.spec.ts` | SC-18: el bloqueo espiratorio con esfuerzo no delata el músculo en la cara del equipo | passed | 14271 |
| mobile | `measurementFidelity.spec.ts` | meseta estable con esfuerzo: el equipo muestra lo que mide y el Aula avisa que no es mecánica pasiva | passed | 2101 |
| mobile | `measurementFidelity.spec.ts` | pausa de ciclo: el equipo publica la meseta estable con o sin esfuerzo, sin delatar el músculo | passed | 2309 |
| mobile | `mobile.spec.ts` | Paciente conserva targets táctiles; la mecánica avanzada se abre a pantalla completa sobre la hoja | passed | 1904 |
| mobile | `mobile.spec.ts` | a 320 px las cinco velocidades caben enteras | passed | 821 |
| mobile | `mobile.spec.ts` | a 320 px, durante el bloqueo caben «Cancelar», de 44 px, y las dos cifras con su unidad | passed | 1626 |
| mobile | `mobile.spec.ts` | a las seis cifras se suma la fuga cuando la hay (SC-22) y la que alarma | passed | 1615 |
| mobile | `mobile.spec.ts` | con el teclado abierto, «Modo y ajustes» sube hasta arriba y deja sitio a los campos | passed | 1014 |
| mobile | `mobile.spec.ts` | con la hoja abierta se ven Pva y Flujo; las respuestas miden 44 px y «Comprobar» se alcanza | passed | 1213 |
| mobile | `mobile.spec.ts` | con la hoja del caso abierta, el editor y el bloqueo quedan encima: se confirma un ajuste y se inicia | passed | 4176 |
| mobile | `mobile.spec.ts` | con la ventana de bloqueo abierta se llega a todas las teclas de ajuste, y los avisos salen sobre ella | passed | 9387 |
| mobile | `mobile.spec.ts` | con una red lenta, el hueco del equipo dice «Cargando…» tras un segundo y lo quita al montarse | passed | 4537 |
| mobile | `mobile.spec.ts` | datos grandes: los seis valores a la vista en dos columnas; bucles apilados; la alarma no se recorta | passed | 3388 |
| mobile | `mobile.spec.ts` | en Bucles, la barra para cambiar de vista queda en la pantalla | passed | 1381 |
| mobile | `mobile.spec.ts` | en los límites de alarma, la ayuda de los mínimos y de los máximos se lee entera | passed | 1812 |
| mobile | `mobile.spec.ts` | en ninguno de los tres modos se sale de su tecla el nombre de un ajuste | passed | 1713 |
| mobile | `mobile.spec.ts` | guía: cerrar, campos, deslizadores, interruptores y pestañas | passed | 1701 |
| mobile | `mobile.spec.ts` | la ayuda de un campo se lee entera bajo él, también la de la columna derecha | passed | 1212 |
| mobile | `mobile.spec.ts` | la cabecera muestra Buscar y ⋯; el menú añade Sesión | passed | 744 |
| mobile | `mobile.spec.ts` | la captura PNG es la misma desde Curvas, Bucles y Tabla, y las curvas vuelven a su tamaño | passed | 2662 |
| mobile | `mobile.spec.ts` | la hoja del panel docente abre, cierra con el botón o Escape y devuelve el foco | passed | 1460 |
| mobile | `mobile.spec.ts` | la hoja vuelve a la columna del panel al ensanchar el viewport | passed | 2595 |
| mobile | `mobile.spec.ts` | la ventana arranca en 12 s y el tiempo a 2× | passed | 1612 |
| mobile | `mobile.spec.ts` | las cuatro pestañas dan la misma ventana, en el mismo sitio | passed | 2146 |
| mobile | `mobile.spec.ts` | límites: cerrar, campos, deslizadores, interruptores y pestañas | passed | 1290 |
| mobile | `mobile.spec.ts` | medido el bloqueo, tocar la hoja del caso cierra su panel: «Comprobar» y su resultado quedan a la vista | passed | 3790 |
| mobile | `mobile.spec.ts` | menú: cerrar, campos, deslizadores, interruptores y pestañas | passed | 2145 |
| mobile | `mobile.spec.ts` | modos: cerrar, campos, deslizadores, interruptores y pestañas | passed | 1574 |
| mobile | `mobile.spec.ts` | nada flota sobre los ajustes: Pausar y Personalizar quedan en la cabecera, siempre a la vista | passed | 1402 |
| mobile | `mobile.spec.ts` | sin caso arranca con el panel cerrado; al entrar a un caso, su hoja se abre sola | passed | 1981 |
| mobile | `mobile.spec.ts` | sin cerrar el editor se llega a todas las teclas, y con los mandos protegidos el bloqueo tampoco responde | passed | 1081 |
| mobile | `mobile.spec.ts` | sin desbordamiento; seis cifras legibles y las nueve teclas de ajuste a la vista; el editor, abajo, no tapa las curvas | passed | 1771 |
| mobile | `mobile.spec.ts` | sin desborde al cargar, abrir Menú y cambiar cada vista | passed | 4116 |
| mobile | `palette.spec.ts` | Ctrl+K abre la paleta y permite aplicar un perfil | passed | 1283 |
| mobile | `palette.spec.ts` | Enter abre lo que se busca: «auto-PEEP», «velocidad», «P/F» y «caso 5» | passed | 1997 |
| mobile | `palette.spec.ts` | Escape cierra la paleta y devuelve el foco al botón | passed | 1651 |
| mobile | `palette.spec.ts` | desde el Aula, lo que sale en el equipo se trae a la vista: el bloqueo no se abre por encima del borde | passed | 1196 |
| mobile | `palette.spec.ts` | filtra vistas y ejecuta la selección con las flechas | passed | 1281 |
| mobile | `palette.spec.ts` | la cabecera no desborda horizontalmente | passed | 984 |
| mobile | `palette.spec.ts` | permite cargar un caso clínico por su identificador y lo presenta en el panel | passed | 1044 |
| mobile | `palette.spec.ts` | una consulta sin coincidencias no ejecuta nada | passed | 1073 |
| mobile | `pc.spec.ts` | Escape cierra primero el diálogo y el reloj del monitor muestra la hora del día | passed | 1253 |
| mobile | `pc.spec.ts` | PEEP: el primer paso del deslizador es Off, no 0 | passed | 930 |
| mobile | `pc.spec.ts` | VTesp bajo y FR alta configurados en el diálogo se activan mientras ventila y se reflejan en la banda | passed | 1570 |
| mobile | `pc.spec.ts` | bloqueo inspiratorio rechazado por Pmáx: resultado no válido con motivo legible en el panel, sin aviso que lo tape | passed | 1877 |
| mobile | `pc.spec.ts` | cambiar a A/C PC desde el menú de modos: teclas rápidas, curvas y VT esperado | passed | 3098 |
| mobile | `pc.spec.ts` | deslizador recorre sólo valores admitidos; ± y deslizador coinciden; escritura fuera de rejilla sugiere el más cercano | passed | 2444 |
| mobile | `pc.spec.ts` | el VTesp mostrado cambia entre ciclos alrededor del volumen programado | passed | 13414 |
| mobile | `pc.spec.ts` | la columna de presión desciende de forma progresiva al terminar la inspiración | passed | 9117 |
| mobile | `pc.spec.ts` | menú de modo: flujo de base y disparo por presión; el disparo por flujo no puede superar el flujo de base | passed | 2296 |
| mobile | `pc.spec.ts` | ▶ es idempotente mientras hay solicitud; «Cancelar» la anula y se anuncia | passed | 1340 |
| mobile | `ps.spec.ts` | SC-19: apnea provocada → alarma alta y respaldo; al deshacerla la apnea se resuelve y el respaldo sigue hasta confirmar el modo | passed | 7453 |
| mobile | `ps.spec.ts` | cambiar a CPAP/PS desde el menú de modos: bloque de respaldo, teclas rápidas y respiraciones espontáneas | passed | 5754 |
| mobile | `ps.spec.ts` | proteger los mandos con un ajuste cambiado sin confirmar dice que no se aplicó | passed | 880 |
| mobile | `regresion.spec.ts` | VR-01 · alarma-alta | passed | 3822 |
| mobile | `regresion.spec.ts` | VR-01 · aula | skipped | 130 |
| mobile | `regresion.spec.ts` | VR-01 · bloqueo | skipped | 889 |
| mobile | `regresion.spec.ts` | VR-01 · bloqueo-anotado | passed | 3301 |
| mobile | `regresion.spec.ts` | VR-01 · bucles | skipped | 919 |
| mobile | `regresion.spec.ts` | VR-01 · curvas | passed | 1855 |
| mobile | `regresion.spec.ts` | VR-01 · curvas-grandes | skipped | 115 |
| mobile | `regresion.spec.ts` | VR-01 · curvas-grandes-alarma | skipped | 124 |
| mobile | `regresion.spec.ts` | VR-01 · curvas-grandes-bloqueo | skipped | 223 |
| mobile | `regresion.spec.ts` | VR-01 · datos-grandes | skipped | 467 |
| mobile | `regresion.spec.ts` | VR-01 · datos-modelo | skipped | 586 |
| mobile | `regresion.spec.ts` | VR-01 · editor | skipped | 171 |
| mobile | `regresion.spec.ts` | VR-01 · espera | passed | 2017 |
| mobile | `regresion.spec.ts` | VR-01 · fuga | skipped | 541 |
| mobile | `regresion.spec.ts` | VR-01 · guia | passed | 1248 |
| mobile | `regresion.spec.ts` | VR-01 · limites | passed | 1675 |
| mobile | `regresion.spec.ts` | VR-01 · modos | passed | 1689 |
| mobile | `regresion.spec.ts` | VR-01 · panel | passed | 774 |
| mobile | `regresion.spec.ts` | VR-01 · practica-curvas | passed | 1503 |
| mobile | `regresion.spec.ts` | VR-01 · sesion | skipped | 114 |
| mobile | `regresion.spec.ts` | VR-01 · tabla | skipped | 477 |
| mobile | `regresion.spec.ts` | VR-01 · tendencias | skipped | 110 |
| mobile | `regresion.spec.ts` | VR-01 · vista | skipped | 420 |
| mobile | `teachingHonesty.spec.ts` | SC-25 mantiene sus límites visibles en los Fundamentos | passed | 1536 |
| mobile | `teachingHonesty.spec.ts` | la apnea del Aula lleva lo medido en pacientes, con su cita | passed | 1447 |
| mobile | `teachingHonesty.spec.ts` | la ayuda del bloqueo anuncia la maniobra que está abierta | passed | 1209 |
| mobile | `transpulmonar.spec.ts` | PLU-E2E-01 · la tabla publica PL,ee, PL de meseta y ΔPL, marcadas como del modelo | passed | 3653 |
| mobile | `transpulmonar.spec.ts` | PLU-E2E-02 · la curva Pes/PL está apagada por omisión y se recuerda al encenderla | passed | 1678 |
| mobile | `transpulmonar.spec.ts` | PLU-E2E-03 · CC-09 abre con la curva Pes/PL encendida, sin guardarla, y los bloqueos dan la PL que juzga el caso | passed | 6508 |
| mobile | `visual.spec.ts` | DAT-08 · grupos y estado Pplat cambian al completar un bloqueo válido | passed | 2888 |
| mobile | `visual.spec.ts` | VIS · el exterior usa tema claro y conserva el fondo del equipo | passed | 881 |
| mobile | `visual.spec.ts` | VIS · en «Datos del modelo» cada cifra va pegada a su rótulo y el bucle no se deforma | passed | 943 |
| mobile | `visual.spec.ts` | VIS · los paneles laterales se quedan dentro de la pantalla cuando el panel va bajo el equipo | skipped | 177 |
| mobile | `visual.spec.ts` | VIS · panel Paciente compacto a 1440 px: gases, perfiles, mecánica y eventos sin desplazarse | skipped | 124 |
| mobile | `visual.spec.ts` | VIS-01 + DAT-02 · P1: panel denso y bloqueo; Pplat de bloqueo 32 y Cstat 19 fechados | passed | 1323 |
| mobile | `visual.spec.ts` | VIS-02 + DAT-01 · P3: datos grandes; FiO2 set 100 / medida 97; VT set 285 / VTesp 295 | passed | 1444 |
| mobile | `visual.spec.ts` | VIS-03 · banco SC-01 a t = 12 s: curvas, números y manómetro | passed | 1235 |
| mobile | `visual.spec.ts` | VIS-04 · alarma de Pmáx (SC-09): banda roja, luz del bisel y celda resaltada | passed | 3862 |
| mobile | `visual.spec.ts` | VIS-05 · vistas de bucles, tabla, tendencias y registro son funcionales | passed | 3792 |
| mobile | `visual.spec.ts` | VIS-06 · A/C PC: presión cuadrada con rampa, flujo decelerante y volumen exponencial; vista básica como P3 | passed | 2613 |
| mobile | `visual.spec.ts` | VIS-08 · CPAP/PS (SC-19): presión a PEEP + PS, flujo cortado al 25 % del pico, volumen del paciente | passed | 2406 |
| mobile | `visual.spec.ts` | no usa iconos informativos y sus descendientes caben | passed | 1120 |

## Capturas (docs/capturas)

| Archivo | Contenido | Metadatos |
| --- | --- | --- |
| `vis-01-p1-fixture-desktop-1440.png` | vis-01-p1-fixture | desktop-1440 1440×1000 · t=0 ms · motor worker |
| `vis-02-p3-fixture-desktop-1440.png` | vis-02-p3-fixture | desktop-1440 1440×1000 · t=0 ms · motor worker |
| `vis-03-live-sc01-t12s-desktop-1440.png` | vis-03-live-sc01-t12s | desktop-1440 1440×1000 · t=12000 ms · motor worker |
| `vis-03-mobile-mobile.png` | vis-03-mobile | mobile 412×839 · t=8000 ms · motor worker |
| `vis-04-alarm-sc09-t20s-desktop-1440.png` | vis-04-alarm-sc09-t20s | desktop-1440 1440×1000 · t=20000 ms · motor worker |
| `vis-05-loops-desktop-1440.png` | vis-05-loops | desktop-1440 1440×1000 · t=16000 ms · motor worker |
| `vis-06-pc-sc13-t16s-desktop-1440.png` | vis-06-pc-sc13-t16s | desktop-1440 1440×1000 · t=16000 ms · motor worker |
| `vis-07-basic-p3-layout-desktop-1440.png` | vis-07-basic-p3-layout | desktop-1440 1440×1000 · t=16000 ms · motor worker |

## Identificadores de prueba presentes

Un identificador cuenta como habilitado sólo si todas las pruebas que lo citan pasan. ACC-01, ALM-02, ALM-03, ALM-05, ALM-07, ALM-10, ALM-11, BM-01, BM-02, BM-03, BM-04, BM-05, BM-06, BM-07, BM-08, DAT-01, DAT-02, DAT-04, DAT-08, INT-01, INT-02, INT-03, INT-04, INT-05, INT-06, PHY-02, PHY-03, PHY-06, PHY-07, PHY-08, PHY-10, PRC-01, PRC-02, PRC-03, PRC-05, SEC-01, SEC-03, TIM-01, TIM-02, TIM-03, TIM-04, VIS-01, VIS-02, VIS-03, VIS-04, VIS-05, VIS-06, VIS-08.


## No ejecutado en esta etapa

ALM-04 automatizada de extremo a extremo (pausa de audio); PHY-05 (fuga no modelada); PRC-04 (SBT); DAT-05 en UI; DAT-06 en UI; CFG-04; ACC-02 automatizada; auditoría de accesibilidad formal; revisión experta L3; contraste con equipo de demostración.
