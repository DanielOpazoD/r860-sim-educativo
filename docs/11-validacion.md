# Validación externa del motor frente a estudios publicados

Registro: E-141 en `src/profiles/adulto-referencia/evidence.json` (fuentes C24–C31), E-142 (el esfuerzo del banco de
Tassaux; fuente C32), E-143 (el banco de Garnier para VAL-01 y el de Marjanovic para VAL-15; fuente C33), E-144 (la
causa de VAL-09b; fuente C34), E-146 (la respuesta del disparo, de 40 a 65 ms), E-147 (la apertura de la válvula
espiratoria; fuente C36), E-148 (el músculo que pierde fuerza al acortarse; fuentes C20 y C37), E-149 (la mecánica de la
EPOC; fuentes C38 y C39) y E-150 (su impulso por CO₂; fuentes C35 y C40). Pruebas: `tests/validacion/` (`disparoCiclado.test.ts`, VAL-01…09 y VAL-15; `mecanica.test.ts`,
VAL-10…14 y VAL-16; instrumentos en `banco.ts`); bancos previos en `tests/bench/` (BM-RF, BM-CO, BM-RD, BM-PS, BM-MU,
BM-EP, BM-IE). Cifras del modelo de §3 y §4 medidas el 23-12-2026: las que usan el esfuerzo de CC-08 (VAL-04…09), sobre el motor
0.9.10; las pasivas de CC-02 y CC-08, sobre el 0.9.9; VAL-10 y VAL-11, sobre el 0.9.11 (24-12-2026); las demás, sobre el 0.9.8 (§3) y el 0.9.6 (§4). Las de §6 dicen con qué motor se midieron. Recuento (§3, con la regla de §2): de 16
comparaciones, 11 dentro o en el borde, 2 con alguna parte fuera (VAL-14 y 15) y 3 indeterminadas (VAL-01, por los
componentes; VAL-07, por el soporte; VAL-13, por el tubo).

## 1. Alcance

Cada comparación reproduce en el motor las condiciones de un estudio con pacientes o con un banco de pruebas, mide lo
mismo que midió el estudio con instrumentos propios de la prueba (no con los analizadores del motor) y lo contrasta con
la cifra publicada. **No es una validación clínica del simulador** y no sustituye a la revisión docente. Dos límites:

- Un **banco de ventiladores reales** (Garnier 2015, Tassaux 2002) mide la máquina: su sensor, su válvula y su
  algoritmo de disparo. El motor simula un ventilador idealizado sobre un paciente idealizado; coincidir con el rango de
  trece equipos dice que el comportamiento es verosímil, no que sea el de un equipo concreto.
- Un **estudio con pacientes** da media ± DE de un grupo pequeño (6 a 13). El modelo es un paciente con la mecánica de
  un caso del catálogo; se compara con la distribución del grupo, no con un paciente. Lo que el resumen no da (soporte,
  I:E, forma del esfuerzo, mecánica del banco) se elige y se declara (P).

Se excluyeron las fuentes que ya se usaron para **calibrar** el motor (§5): compararse con ellas sería comparar el
modelo consigo mismo. Varias comparaciones no son independientes y lo dicen en su fila. Desde E-146 **VAL-01 y VAL-15
calibran la respuesta del disparo** (65 ms, junto con Thille 2009): que caigan dentro dice que un solo número sirve para
tres bancos a la vez, no que el motor los prediga. VAL-02 vuelve a medir, frente a otro banco, la magnitud con que se
calibró el lazo de presión, y VAL-04…07 usan el paciente de CC-08, diseñado con Tassaux 2005 como referencia. Su mecánica
está **calibrada con Malliotakis 2008** (E-149): BM-EP lo comprueba, pero no cuenta como comparación.

**El R860 sólo está en uno de los bancos comparados**, el de Marjanovic 2017 (C33): entra como VAL-15 y sigue fuera por
el retardo inspiratorio, aunque la caída de la Pva ya es la medida (§3, §6; U-60). Su predecesor de GE, el Engström, está
en el de Thille 2009 (calibración) y en el de Garnier 2015 (VAL-01): su cifra se compara además del rango de los trece.

**Qué cifra sale de dónde.** Salvo donde se dice, las cifras publicadas están en el resumen de PubMed. VAL-01 y VAL-15
usan además el texto completo y el suplemento de Garnier (ΔT 63–98, PD 7–78, el Engström 91 ms, la «presión inspiratoria
de 12», los esfuerzos de 10 y 20, las fracciones de la sinusoide) y de Marjanovic (PS 10, PEEP 10, 2 L/min, P0.1 2),
leídos una vez el 11-12-2026 y no releídos en la revisión: no hay copia en el repositorio. Las cifras del R860 están
leídas a ojo en la figura 3 de Marjanovic (± 5 ms).

## 2. Política de tolerancia y marcas

- **Estudios con media ± DE**: z = (modelo − media)/DE. *Dentro* si |z| ≤ 1; *en el borde* si 1 < |z| ≤ 2; *fuera*
  si |z| > 2 o si el sentido del cambio entre condiciones es el contrario al publicado. La prueba exige |z| ≤ 2 y el
  sentido del estudio. ±2 DE es el intervalo en que cae la mayoría de los pacientes de un grupo así; el modelo es «un
  paciente verosímil», no la media.
- **Bancos con rango entre equipos**: *dentro* si la cifra del modelo cae en el rango publicado.
- **Una sola media sin DE** (Tantucci): factor 2 alrededor de la media, declarado como elección.
- **Cada comparación se parte en tres**: lo que hoy está dentro va en un `it` (tiene que seguir pasando); lo que está
  fuera, en un `it.fails`, sin aflojar la tolerancia; y junto a cada `it.fails`, una **guarda** (`it`) que acota la
  cifra de hoy, porque un `it.fails` sólo dice «fuera» y seguiría fallando aunque la cifra se fuera al doble. Si la
  física lo corrige, el `it.fails` se pone en verde-inesperado y la guarda en rojo: las dos obligan a revisar. Cada
  `it.fails` lleva además una prueba de validez del banco («el banco mide…»), para que un fallo de medición no pase por
  el fallo esperado.
- **Indeterminado**: si el veredicto de una parte lo decide una condición no publicada (los componentes de VAL-01: la
  forma del esfuerzo, U-59; VAL-07: el soporte de los pacientes; VAL-13: si su resistencia incluye el tubo), esa parte no tiene `it` de dentro ni `it.fails`: sólo una guarda por cada candidata, y no cuenta como
  dentro. Puede convivir con otras partes de la misma comparación en un `it` o en un `it.fails`. La comparación se
  cuenta como siempre: fuera si alguna parte está fuera; dentro si todas están dentro; indeterminada si ninguna está fuera
  y alguna es indeterminada.
- **Condiciones publicadas**: cada condición publicada se comprueba en un `it`. Si una no se reproduce, la parte cuenta
  por su z sólo si una variante que sí la reproduce da el mismo veredicto, comprobado en una prueba; si no, la parte es
  indeterminada. VAL-10 la cumple (meseta y PEEP total publicadas, reproducidas con la compliance × 1,4 y comprobadas en un `it`); la mitad con soporte 5 de VAL-08 y
  VAL-09a la necesitó hasta E-150; ahora la PaCO₂ publicada se reproduce en las cuatro condiciones. Regla añadida en la segunda revisión de E-144; el recuento
  no cambia.
- **Columna «cifra»**: *O* = la cifra se lee tal cual en el resumen de PubMed y se compara con la misma magnitud, medida
  igual; *P* = hay un paso de interpretación (definición distinta o no escrita, condición no publicada elegida, verdad
  del modelo en lugar de la estimación clínica). Aquí O no es la O de `evidence.json` (observado en las fotografías
  P1–P3): en el registro, E-141 lleva D (cifras de los resúmenes) y P (condiciones elegidas).

## 3. Resultados

| VAL | Qué se mide | Condiciones en el modelo | Fuente | Publicado | Modelo | Error | Veredicto | Cifra | Comentario |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VAL-01 | Retardo inspiratorio en PSV (ID = ΔT + PD: inicio del esfuerzo → Pva de vuelta a PEEP) | Banco de Garnier (suplemento, D): esfuerzos de 10 y 20 cmH₂O sinusoidales a 12/min, subida 0,5 s, meseta 0,25 s y relajación 0,25 s; PEEP 5; disparo en la máxima sensibilidad (1 L/min); rampa 0; ciclado 25 %. P: la forma de la subida, tres candidatas (U-59); pulmón normal C 70/R 5, C 50/R 10 y C 100/R 5; soporte 12 y 7 (`bancoGarnier`, E-143); media de 12 condiciones | C24 Garnier 2015 (PMID 25735713; rango del resumen; lo demás, del texto completo y del suplemento) | 75–149 ms (13 ventiladores de UCI; media 100 ± 20); ΔT 63–98, PD 7–78; Engström de GE 91 ms | subida (1 − cos)/2: 110 ms (ΔT 105,3, PD 4,7); rampa: 81,9 (74, 7,8); cuarto de seno: 86 (72,3, 13,7) | frente al Engström: +19 · −9 · −5 ms | ID **dentro** con las tres formas; los componentes, **indeterminados** (U-59: dentro con la rampa y el cuarto de seno, fuera con (1 − cos)/2; guarda por forma) | P | No independiente: la respuesta del disparo (65 ms, E-146) se eligió con este banco, el de Thille y el de Marjanovic. Con 40 ms (motor 0.9.5) el ID sólo entraba con (1 − cos)/2 (81,4; 52,7 y 56,3 con las otras) y ninguna forma daba a la vez ΔT y PD. Umbral 1,3 · 1,5 · 2 L/min con (1 − cos)/2: 115,5 · 118,7 · 126,2 ms. Antes se medía en el banco de Tassaux (§6, BM-RD). |
| VAL-02 | Presurización a 300 y 500 ms (% del ideal: ∫(Pva − PEEP)dt / (PS·t)) | Mismo banco | C25 Tassaux 2002 (PMID 12209273) | 35–75 % y 50–85 % (Galileo – Evita 4/Servo 300) | 55,8 % y 72,9 % | dentro del rango | dentro | P | La definición del «ideal» como área es la habitual; el resumen no la escribe. No independiente: es el PTP de 0,3 s con que se ajustó la ganancia del lazo frente a Thille 2009 (1,68 frente a 1,6), dividido por PS·0,3 s. Con la respuesta de 40 ms, 66,1 y 79,3 %. |
| VAL-03a | Ciclado precoz en el restrictivo | SC-21 (C 25, R 10), misma rejilla, ciclaje 25 %, 30 s por condición | C25 Tassaux 2002 | precoz con cada equipo | precoz en 20/20 (media −0,36 s) | — | dentro | O (cualitativo) | Con el medio seno anterior, −0,40 s y débil (ninguna perturbación lo cambiaba); ahora lo detecta R × 2. Depende de la subida, no publicada: con una rampa hasta 1 s sólo es precoz en 10/20 (BM-CO). |
| VAL-03b | Ciclado tardío en el obstructivo | SC-16 antes de E-154 (C 60, Rinsp 15, Rexp 25, EFL), misma rejilla | C25 Tassaux 2002 | tardío con cada equipo | media +0,10 s; tardío en 20/20 (el menor, +0,04 s) | — | dentro (guarda +0,04 a +0,15 s) | O (cualitativo) | Estaba fuera (−0,08 s, tardío en 3/20) con un esfuerzo en medio seno que ya volvía a 0 al acabar su segundo: la causa era el protocolo, no el motor (§6, BM-CO). El margen es corto y su tamaño depende de la relajación, no publicada. El signo depende de medir desde el inicio de la relajación (el Ti de 1 s del estudio): desde la Pmus al 50 o al 25 % sería precoz (§6). Débil (§4). |
| VAL-04 | Retraso del ciclado (ciclado − fin del esfuerzo neural) | CC-08 (EPOC con la mecánica de C38: C 54, Rinsp 14, Rexp 25, E₂ 15,7, τ₂ 1,1 s, presión crítica 6, tubo 7,5; Pmus 7,7 ocluida a 22/min, Ti 0,8 s), PS 18, ciclaje 10 y 70 % | C26 Tassaux 2005 (PMID 16109983) | 1,26 ± 0,72 s y 0,25 ± 0,18 s | 0,87 s y −0,06 s | z −0,55 y −1,73 | dentro / en el borde | P | Soporte de los pacientes no publicado (P): el del caso, 18. Con 12 también quedan en ±2 DE (prueba). Con el 70 % el modelo cicla un poco antes que el esfuerzo. El resumen no define el retraso: se usa el fin neural. CC-08 se diseñó con este estudio como referencia (docs/08). |
| VAL-05 | Esfuerzos sin disparo | Igual | C26 | 9 ± 5 y 2 ± 3 /min | 3,0 y 0 /min | z −1,20 y −0,67 | en el borde / dentro | O | Antes de E-149, 0 y 0 con PS 12. Débil: ninguna perturbación de §4 lo saca de ±2 DE (DE grandes). |
| VAL-06 | PEEP intrínseca dinámica (Pmus al empezar el flujo inspiratorio) | Igual | C26 | 6,5 ± 2,2 y 4,8 ± 1,9 cmH₂O | 4,7 y 2,2 | z −0,82 y −1,37 | dentro / en el borde | P | El resumen dice «PEEP intrínseca», sin decir que sea la dinámica ni cómo se midió; aquí, la Pmus verdadera sin corregir la espiración activa. |
| VAL-07 | PTP de disparo (∫Pmus del inicio del esfuerzo al disparo) | Igual | C26 | 2,1 ± 0,7 y 0,9 ± 0,8 cmH₂O·s | PS 18: 1,68 y 0,48; PS 12: 0,53 con el 10 % | PS 18: z −0,59 y −0,53; PS 12: −2,24 | **indeterminado** (guarda por candidata) | O | Lo decide el soporte, que el resumen no publica: con 14 a 20 el 10 % entra; con 12 y con 10 (z −2,3), no. Hasta E-149 entraba con 12. |
| VAL-08 | Retraso del ciclado (fin del flujo − mínimo de la Pes) | CC-08, PS 5 y 15, ciclaje 5 y 40 %, PEEP 5 | C27 Chiumello 2007 (PMID 17893630) | PS 5: 0,40 ± 0,20 → 0,29 ± 0,16 s; PS 15: 0,93 ± 0,50 → 0,52 ± 0,25 s | PS 5: 0,13 → 0,08; PS 15: 0,94 → 0,23 | z −1,34, −1,31; **+0,03**, −1,16 | dentro con PS 15 y 5 % (guarda 0,8–1,1 s); en el borde en las otras tres | P | **Estaba fuera** (2,40 s, z +2,95) con el tejido sano de antes; lo arregla la mecánica medida en EPOC (1,15 s; E-149, §6), y el impulso por CO₂ lo deja en 0,94 (E-150). Las otras tres quedan peor que con el tejido sano (−0,52, −0,75 y +0,43): el modelo cicla antes que la media de los pacientes. El estudio cruzó PEEP 0 y 6 y el resumen no separa las cifras; aquí 5, la del caso. Pes = V/Ccw − Pmus del modelo. **Condiciones:** la PaCO₂ del modelo es 75 y 76 mmHg con PS 5 y 61 y 59 con PS 15 (53 ± 19; z +1,2 y +0,4), sobre la media pero en ±2 DE en las cuatro. Con el esfuerzo fijo de antes, con PS 5 pasaba de 300. Ventana de 480 s con PS 15 y 5 %. |
| VAL-09a | PEEPi dinámica en las cuatro condiciones, y su caída del 5 al 40 % con PS 5 | Igual | C27 | PS 5: 3,9 ± 1,8 → 3,1 ± 2,1; PS 15: 2,4 ± 2,0 → 1,7 ± 1,4 cmH₂O | PS 5: 2,37 → 2,33; PS 15: 4,14 → 2,37 | z −0,85, −0,37, +0,87, +0,48 | dentro / en el borde | P | Con PS 5 la caída es mínima (0,04; publicada, 0,8): el sentido es el publicado, el tamaño no. Condiciones, las de VAL-08. |
| VAL-09b | Caída de la PEEPi dinámica del 5 al 40 % con PS 15 | Igual | C27 | baja 0,7 | baja 1,77 | sentido publicado | dentro (guarda: baja de 1,6 a 2,5) | P | **Era indeterminado** (U-61): con la mecánica de antes lo decidían la amplitud y la frecuencia del esfuerzo, no publicadas. Con la medida (E-149) baja con el esfuerzo × 0,8 a × 1,5, de 12 a 30/min, con Ti neural de 0,65 a 1 s, con el esfuerzo fijo y con la compliance, la ΔR y la Rint a ±1 DE (BM-EP: entre 0,57 y 2,30; con 12/min, sólo 0,12). La caída del paciente del caso es 2,5 veces la media publicada. |
| VAL-10 | PEEP intrínseca (oclusión teleespiratoria de 4 s, Pva media del último ciclo cardíaco − PEEP externa) | CC-03 (SDRA, tubo 8, tejido de SDRA) con su compliance y su sigmoide × 1,4, para que la meseta sea la publicada; VT 425 mL (6 mL/kg), I:E 1:2; FR 17 con PEEP 12 y FR 30 con PEEP 10. Condiciones medidas: meseta 22,8 y 22,0, PEEP total 12,7 y 12,0 | C28 Richard 2002 (PMID 12185428) | 1,3 ± 0,4 y 3,9 ± 1,1 cmH₂O (meseta 23 ± 4, PEEP total 13 ± 3) | 0,66 y 2,03 | z −1,60 y −1,70 | en el borde | P | Con el latido a 80/min (antes de E-155), 0,74 y 2,10. Antes, con CC-03 sin ajustar (meseta 27,6, presión motriz 15, Crs ≈ 28 frente a ≈ 42 de los pacientes), 0,54 y 1,68: fuera por z −2,02. El «fuera» dependía de una condición publicada que no se reproducía (§6). El factor 1,4 y la I:E son P; una prueba exige que meseta y PEEP total queden dentro de las del estudio. |
| VAL-11 | Volumen atrapado sobre el equilibrio a la PEEP externa | Igual | C28 | 70 ± 43 y 244 ± 127 mL | 34 y 108 mL | z −0,84 y −1,07 | dentro / en el borde | P | Verdad del modelo, no espiración prolongada. Antes 22 y 65 mL. Débil: ninguna perturbación de §4 lo saca de ±2 DE. |
| VAL-12 | ΔRrs = Rmax − Rmin por oclusión teleinspiratoria a flujo constante, PEEP 0 | CC-03 y CC-05 sin latido, VT 0,5 L a 0,5 y a 1 L/s | C29 Pesenti 1991 (PMID 2064114) | SDRA 3,08 ± 1,9; sanos anestesiados 1,66 ± 0,77 cmH₂O·s/L | 0,5 L/s: 3,57 y 1,81; 1 L/s: 1,91 y 0,93 | z +0,26, +0,20; −0,62, −0,95 | dentro | P | Flujo y VT no publicados (P). La mitad SDRA es débil: sin tejido viscoelástico (ΔRrs 0) da z −1,62 y pasa; lo delata la mitad sana. El tejido sano del motor salió de D'Angelo 1989, otra cohorte de anestesiados: esa mitad no es del todo independiente. |
| VAL-13 | Flujo de inflado con la Rrs total mínima (Rrs = (Ppico − P2)/V̇, 0,5 L) | CC-08 sin latido, PEEP 5, 0,1–1,6 L/s; con el tubo del caso y sin él | C30 Tantucci 1991 (PMID 1859064) | mínimo a 1,28 L/s de media (tolerancia ×2: 0,64–2,56) | con tubo, mínimo interior a 0,8–1,0 L/s (31,5 → 24,7 → 26,3); sin tubo baja hasta el mayor flujo medible (30,9 → 16,8 a 1,6) | ×0,8 con tubo | **indeterminado** (guarda por candidata) | P | **Estaba fuera**: con el tejido sano la Rrs con tubo subía desde 0,1 L/s. Con el de E-149 aparece la forma a/V̇ + b + cV̇ que describe el estudio; no se ajustó a esta cifra (se había predicho ≈ 1,06). El resumen no dice si su Rrs incluye el tubo: sin él el mínimo, si lo hay, queda en 1,6 L/s o por encima. |
| VAL-14a | Subida del primer al último quinto del volumen espirado, PEEP 0: τe(rs) y Rrs | CC-03 sin latido, VT 0,55 L, FR 10, I:E 1:3, válvula abierta desde el principio (E-147: el primer quinto caía dentro de su apertura); método de los cinco tramos (τ por regresión V/V̇, Ceff por la presión elástica estática, Rrs = τ/Ceff − tubo − rama espiratoria) | C31 Kondili 2002 (PMID 12030718) | +52 ± 31 % y +46 ± 36 % | +90 % y +73 % | z +1,22 y +0,75 | en el borde / dentro | P | El resumen dice «hacia el final de la espiración», no «del primer tramo al último»; Kondili resta tubo y circuito sólo sin limitación al flujo, aquí siempre; la Ceff es la verdad del modelo. La subida es del último tramo (Rrs 9,6 → 16,6), por la cola viscoelástica. La parte de la Rrs es débil: sin tejido viscoelástico da −23 % (z −1,92) y pasa; lo delata la τe(rs) (−17 %, z −2,21). |
| VAL-14b | Efecto de PEEP 15: Rrs del final y velocidad del vaciamiento | Igual con PEEP 15 | C31 | la PEEP baja la Rrs del final y vacía más deprisa | subida de la Rrs +73 → +16 %; τe(rs) menor en los cinco tramos | — | dentro | O (cualitativo) | La Rrs del último tramo casi no cambia (16,6 → 16,1): baja la subida porque suben los primeros. |
| VAL-14c | Vaciamiento «relativamente constante» con PEEP | Igual | C31 | más uniforme con PEEP | subida de la τe(rs) +90 % → +202 % | sentido contrario | **fuera** (`it.fails`; guarda 125–235 %) | O (cualitativo) | |
| VAL-15 | Retardo de disparo e inspiratorio del R860 desde el comienzo de la caída de la Pva (DT, DI) y caída de la Pva (ΔP) | Banco de Marjanovic (texto completo y suplemento, D): PS 10, PEEP 10, disparo 2 L/min, esfuerzo sinusoidal con P0.1 = 2 cmH₂O, pulmón normal C 70/R 5. P: 12/min, 0,5 s por tramo, subida (1 − cos)/2 o cuarto de seno (`bancoMarjanovic`, E-143) | C33 Marjanovic 2017 (PMID 28624991; figura 3, leída a ojo) | R860: DT ≈ 93, DI ≈ 148 ms, ΔP ≈ 1,9 cmH₂O (los seis equipos: DI ≈ 145–155, ΔP 1,2–2,4; ninguno con DT < 50) | DT 77 · 73, DI 88 · 80 ms; ΔP 1,84 · 1,30 | DI −60 a −68 ms; ΔP −0,1 a −0,6 | ΔP **dentro** de los seis con las dos formas; DI **fuera** (`it.fails`, ±20 ms; guarda DI 74–96, DT 66–84) | P | El único dato directo del R860, y ya no independiente (E-146). Con la respuesta de 40 ms: DT 52 · 48, DI 56 · 52, ΔP 0,99 · 0,84. Con la rampa de fábrica del soporte (50 ms) el DI es 104 · 92: también fuera. Por qué el R860 presuriza más despacio en este banco, U-60. Restrictivo y obstructivo, sólo informados (DI 80 y 168–192 frente a ≈ 119 y ≈ 288). |
| VAL-16 | Resistencia espiratoria y τ de la EPOC (media de los cinco tramos; R = τ/Ceff) | CC-02 y CC-08 sin latido, VT 0,525 L, FR 15, I:E 1:4,5, sin PEEP (las de C38; P) | C39 Kondili 2011 (PMID 21276320) | 42,7 ± 17,8 cmH₂O·s/L y 2,51 ± 1,2 s | CC-02: 22,3 y 1,20; CC-08: 16,1 y 0,87 | z −1,15, −1,09; −1,49, −1,37 | en el borde | P | Mismo grupo que C38. Las dos pacientes vacían más deprisa que la media de esos diez EPOC. El resumen no da VT, FR ni PEEP, ni dice si resta el tubo o si la cifra es la media de los tramos. Débil: ninguna perturbación de §4 lo saca de ±2 DE. |

Resumen, con la regla de §2 (fuera si alguna parte está fuera; dentro si todas están dentro; indeterminada si ninguna
está fuera y alguna es indeterminada): de 16 comparaciones, 11 quedan dentro o en el borde en todo lo que comparan
(VAL-02, 03, 04, 05, 06, 08, 09, 10, 11, 12 y 16), 2 tienen al menos una parte fuera (VAL-14c y 15) y 3 son
indeterminadas (VAL-01: el ID dentro, los componentes según la forma del esfuerzo, U-59; VAL-07: según el soporte; VAL-13:
según se cuente el tubo).

Historia del recuento: 14 comparaciones, 8 dentro y 6 fuera, en la primera versión (VAL-10 salía fuera porque la
compliance del paciente no reproducía la meseta del estudio y VAL-03b porque el esfuerzo del banco no reproducía el de
Tassaux); 10 dentro, 4 fuera y 1 indeterminada con el motor 0.9.5 (VAL-01 fuera por los componentes); hoy, tras subir la
respuesta del disparo a 65 ms, VAL-01 deja de estar fuera y VAL-15 gana la caída de la Pva, y VAL-08 pasa a fuera porque
ahora se mide con una ventana que converge (480 s): con ella ya estaba fuera en el 0.9.5 (z +2,11), y la respuesta de 65 ms
lo alejó 0,3 DE más (+2,41 en el 0.9.6; +2,43 con la válvula nueva; +2,95 con el músculo de E-148). Con la mecánica de EPOC
medida (E-149, motor 0.9.9) VAL-08 y VAL-09b entran, VAL-13 deja de estar fuera, VAL-07 pasa de dentro a indeterminada y se
añade VAL-16. Con el impulso por CO₂ de la EPOC (E-150, motor 0.9.10) el recuento no cambia, pero VAL-08 y VAL-09a dejan de
medirse con una PaCO₂ que los pacientes no tenían.

## 4. Sensibilidad: cada comparación, al revés

`VAL_SENSIBILIDAD=<modo> npx vitest run tests/validacion` cambia una condición en todas las simulaciones a la vez
(`perturbar` en `banco.ts`). Las dos últimas filas cambian el motor (`TRIGGER_DELAY_S` en `src/engine/trigger.ts`, 0,065
s hoy) en una copia de trabajo que se deshizo después: no hay modo para eso, porque el banco no toca `src/`. Una
comparación que no cambia de veredicto con la condición cambiada no la está midiendo. Lo que mide la EPOC se volvió a medir: VAL-04…09
con el motor 0.9.10 (su impulso por CO₂ amortigua lo que se le cambia) y VAL-13 y 16 con el 0.9.9. Cuenta como detectado una prueba
que se pone roja: un `it` de dentro, una guarda o un `it.fails` que se pone en verde. Lo demás es del motor 0.9.6 (*medido*, 23-12-2026). En VAL-01 y VAL-15 las cifras van por forma: (1 − cos)/2 · rampa · cuarto de
seno, o (1 − cos)/2 · cuarto de seno.

| Perturbación | Qué cambia | Detectan | Cifras |
| --- | --- | --- | --- |
| `R2` | resistencias del paciente × 2 | VAL-01 (guardas por forma y de componentes), VAL-15 guarda, 03 (validez, restrictivo y obstructivo), 07 (guarda con PS 12), 08 guarda, 09a (PS 15: z +2,09 y +2,93), 09b guarda (baja 0,78), la condición de PaCO₂ (119 y 122 con PS 5) y su guarda, 13 (validez y guarda) | VAL-01 135,7 · 91,3 · 86,7 ms (sigue en 75–149); VAL-15 DI 100 · 88 ms, ΔP 2,38 · 1,21 (sigue fuera por el DI); VAL-03 restrictivo precoz sólo en 6/20 y esfuerzos débiles sin disparo en el obstructivo; VAL-04 0,46 s y VAL-08 con PS 15 y 5 % 0,37 s (z −1,11 los dos: la paciente hace el doble de fuerza y el flujo cae antes); VAL-13 a 1,6 L/s la presión toca Pmáx. VAL-10 no: 1,80 y 4,75 siguen dentro |
| `C05` | compliance del paciente ÷ 2 (sigmoide y segunda unidad incluidas) | VAL-03 obstructivo (media −0,002 s, tardío en 11/20), 04 (70 %: z −2,69), 06 (z −2,25), 07 (las dos guardas), 08 guarda (0,14 s), 09a (con PS 5 no baja), 09b (baja sólo 0,07), 10 (condiciones y PEEPi), 14b, 14 (validez y guarda) | VAL-01 y VAL-15 no (105,3 ms; DI 84 · 80); VAL-10 meseta 38,7 y PEEPi z −2,36 |
| `VISC0` | sin tejido viscoelástico | VAL-06 (70 %: 3,3, más que con el 10 %, 2,7), 07 (las dos guardas), 08 guarda (1,73 s), 09b (sube 1,12), 10, 12, 13 (las dos guardas), 14a, 14c guarda | VAL-10 0,31 (z −2,47); VAL-12 ΔRrs = 0 (sólo la mitad sana sale de ±2 DE); VAL-13 con tubo sube desde 0,1 L/s, sin tubo es plana; VAL-14a τe(rs) −17 % |
| `PMUS2` | esfuerzo × 2 | VAL-01 (ID y guardas), VAL-15 (ΔP y guarda), 02, 08 guarda (0,27 s), 09b guarda (baja 0,39), guarda de PaCO₂ con PS 5 (63) | VAL-01 201,8 · 187,4 · 192,4 ms (con 40 cmH₂O la demanda supera el tope de la válvula); VAL-15 DI 576 · 80, ΔP 15,1 · 2,6; VAL-02 47,4 % a 500 ms; VAL-03 obstructivo sigue tardío (+0,06 s, 20/20) |
| `PMUS05` | esfuerzo ÷ 2 | VAL-01 (guardas por forma y de componentes), VAL-15 ΔP, 03 (validez y obstructivo: los esfuerzos de 2,5 no disparan en el obstructivo), 08 guarda, la condición de PaCO₂ (115 y 118 con PS 5) y su guarda | VAL-01 122,3 · 83,4 · 82,2 ms (en el rango); VAL-15 ΔP 1,10 · 0,62; VAL-06 2,10 (z −2,00); VAL-08 con PS 15 y 5 % 1,25 s (z +0,64); VAL-09b baja 2,02: el impulso repone gran parte del esfuerzo que se le quita |
| `RAMPA` | presurización en 300 ms | VAL-01 (ID y guardas), VAL-15 (guarda, y el `it.fails` del DI pasa), 02, 03b guarda | VAL-02 23,5 % y 49,1 % (fuera); VAL-01 152,7 · 120,7 · 131,7 ms; VAL-15 DI 144 · 116; VAL-03 obstructivo más tardío (+0,16 s) |
| `TRIGGER_DELAY_S` 0 | sin retardo de disparo | VAL-01 (validez, ID y guardas), VAL-15 (ΔP y guarda), 02, 07 (guarda con PS 12) | VAL-01 24,7 · 8 · 6,7 ms (en el banco de Tassaux, 22,6); VAL-15 DI 12 · 8, ΔP 0,1; VAL-02 81 % a 300 ms; VAL-03 obstructivo +0,09 s; VAL-08 PS 15 con 5 % z −0,05; VAL-09b baja 1,72 |
| `TRIGGER_DELAY_S` 0,2 | retardo de disparo de 200 ms | VAL-01 (ID y guardas), VAL-15 (ΔP y guarda), 02, 07 (guarda con PS 12) | VAL-01 285 · 230 · 260 ms (en el banco de Tassaux, 232); VAL-15 DI 396 · 224, ΔP 9,4 · 3,7; VAL-02 −7 % a 300 ms; VAL-03 obstructivo +0,13 s; VAL-08 PS 15 con 5 % z +0,11; VAL-09b baja 1,80 |

**Comparaciones débiles** (su verde dice poco):

- **No las detecta ninguna perturbación**: VAL-05 (con DE
  de 5 y 3 esfuerzos/min, ±2 DE abarca de 0 a 19; con esfuerzo ÷ 2, 11,8/min), VAL-11 (R × 2 lo lleva a 91 y 241
  mL, C ÷ 2 a 12 y 32, siempre dentro de ±2 DE) y VAL-16 (R × 2 lo acerca: 45,0 y 26,6 cmH₂O·s/L).
- **Poca discriminación**: VAL-03b sólo exige una τ inspiratoria ≥ ≈ 0,45 s. La única perturbación que lo cambia por su
  sentido es C ÷ 2 (−0,002 s), y el pulmón normal SC-01 ya es tardío en 14/20. R × 2 y esfuerzo ÷ 2 sólo lo tumban por
  la prueba de validez (esfuerzos sin disparo). Una guarda (+0,04 a +0,15 s) delata la deriva hacia un ciclado más
  tardío (presurización de 300 ms: +0,16 s).
- **No ven el disparo**: VAL-04…06 y VAL-07 con PS 18 siguen dentro con retardo de disparo 0 y 200 ms (VAL-05 2,3 y
  7,9/min; VAL-07 1,24 y 2,22). Con E-150 tampoco lo ven VAL-08 ni su guarda (0,90 y 0,99 s).
- **Media comparación débil**: la mitad SDRA de VAL-12 y la parte de la Rrs de VAL-14a no salen de ±2 DE sin tejido
  viscoelástico (z −1,62 y −1,92); las delatan la otra mitad y la τe(rs).
- VAL-12 no cambia con R × 2, como debe: ΔRrs es del tejido, no de la vía aérea.
- **VAL-01 ve el esfuerzo × 2, la rampa y la respuesta del disparo, pero no la mecánica**: con R × 2, C ÷ 2 o el esfuerzo
  ÷ 2 el ID sigue en 75–149 ms (sólo lo delatan las guardas), como cabe esperar de un retardo que fijan la pendiente del
  esfuerzo, el umbral y la respuesta. El umbral no lo da Garnier («máxima sensibilidad sin autodisparo»; en Thille,
  1,3 ± 0,8 L/min con PEEP): de 1 a 2 L/min, con (1 − cos)/2, va de 110 a 126,2 ms, todos en el rango.
- **La forma de la subida del esfuerzo del ASL 5000 (U-59)** ya no decide el ID de VAL-01, pero sí sus componentes: con
  (1 − cos)/2 el ΔT (105,3 ms) pasa de los 98 del equipo más lento y la PD (4,7) no llega a los 7 del más rápido.

## 5. Fuentes leídas y descartadas, y circularidad parcial

| Fuente | Por qué no entra |
| --- | --- |
| Thille 2009 (C04), Thille 2008 | Calibraron el lazo de presión y el disparo (`docs/03` §3.1) y el caso CC-06: serían el modelo comparado consigo mismo. |
| Pinède 2021 (C07) | Calibró la válvula espiratoria. |
| Telias 2020, Armaganidis, Ranieri | Usados en el diseño del esfuerzo o la mecánica. |
| Garnier 2015, «% de la curva ideal» 57–86 % | La define el texto completo (área neta de la Pva sobre la de una presión cuadrada), pero su ventana y el objetivo de cada nivel de soporte no se pueden reproducir sin más; queda fuera. |
| Eissa 1991, Lourens 2000, Alberti 1995, Murata 2010, Kondili 2004 (EPOC) | El resumen no da cifras comparables. |
| Aerts 1999 | Cifras en grados de un índice gráfico, sin equivalente en el motor. |
| Brunner 1995 | Perros y simulador mecánico. |
| Yamada y Du 2000 | Es un modelo, no medidas. |
| Leung 1997, Parthasarathy 1998, Jubran 1995 | Sin cifra comparable con condiciones reproducibles. |
| Mancebo 2000 | P0.1 frente a PEEP: en la P0.1 del motor la PEEP sólo influye a través de la PaCO₂, y sólo con impulso químico (E-150); la comparación mediría la gasometría, no la respuesta a la PEEP. |
| Nava 1995, Chiumello 2001 y 2003, Delgado 2017, Ferreira 2008, Richard 2002 (banco) | Soporte de base o rampa no traducibles a los ajustes del equipo, o sin cifra en el resumen. |

Entran, pero **no son del todo independientes**:

- **VAL-01 y VAL-02** vuelven a medir, frente a otros bancos (Garnier, Tassaux 2002), las dos magnitudes con que se
  calibró el lazo de presión frente a Thille 2009 (C04, SYN-05): el retardo inspiratorio (66 ms frente a < 70) y el PTP
  de 0,3 s (1,97 frente a 1,6; 1,68 hoy). Que caigan cerca de lo publicado es en parte herencia de esa calibración.
- **VAL-01 y VAL-15** calibran además la respuesta del disparo desde E-146: ya no son una comparación ciega.
- **VAL-04…07** usan el paciente de CC-08, que se diseñó con Tassaux 2005 como referencia (commit 1326449; docs/08:
  «1,26 → 0,25 s»). No se ajustó parámetro alguno para dar sus cifras, pero el caso se eligió para que el ciclado tardío
  se viera.
- **VAL-12, mitad sana**: el tejido sano del motor salió de D'Angelo 1989, otra cohorte de anestesiados.

Los textos completos de Thille 2008 (Springer) y Lourens no se pudieron leer; el de Garnier (BJA) y su suplemento sí, el
11-12-2026 (E-143), y de ahí salen las condiciones de VAL-01, el ΔT, la PD y la cifra del Engström; el de Marjanovic
2017 y su suplemento también (VAL-15). Se leyeron una vez y no se releyeron en la revisión (§1). El de Thille 2009 no se
releyó (PMC pidió CAPTCHA y HAL cerró el acceso automático): sus cifras son las de la nota de C04. El de Chiumello 2007
(VAL-08 y VAL-09) es de pago y no se leyó. El resto sale de los resúmenes de PubMed (efetch, 11-12-2026); el de Thille
2008 (C34) se usa en BM-PS sólo como dato del protocolo, no como comparación (calibró CC-06).

## 6. Lo que queda fuera y por qué (hipótesis), y lo corregido

Hipótesis, no comprobadas salvo donde se dice:

- **VAL-13, sin mínimo de la Rrs en el paciente de antes** (*medido*; corregido en E-149, abajo): el término a/V̇ del
  tejido sano era pequeño frente al cV̇ del tubo. La otra explicación que se probó, un término cV̇ del propio paciente, se
  descartó en el banco BM-RF (`tests/bench/resistenciaFlujo.test.ts`), aislado del motor: un Rohrer del paciente
  de 0,6 a 1,5 cmH₂O·s²/L² (K1 = R − 0,5) pone un mínimo interior en ≈ 1 L/s, pero sólo sin el tubo y poco profundo
  (0,2 cmH₂O·s/L); con el tubo 7,5 (K2 6) no hay mínimo con ningún K2 del paciente. En los casos de EPOC cambiaría lo
  que ve el alumno un 0–3 % y no mejora VAL-03b ni VAL-09b. Se probó en el motor y no se incorporó: sumaba un
  parámetro y la distinción «K1 frente a R a 0,5 L/s» sin fidelidad visible, y el pase de VAL-13 sin tubo habría sido
  circular (el K2 sale de la ventana que deja el propio mínimo).
  Ese banco conserva el paciente de entonces (`cc08AntesE149`).
- **VAL-15, el R860 de Marjanovic presuriza más despacio** (U-60, *hipótesis*): los seis equipos de ese banco tardan
  ≈ 145–155 ms en volver a la basal cuando equipos de la misma clase tardan ≈ 95–100 en los de Thille y Garnier. Los
  autores lo atribuyen a otra mecánica y a BTPS; la mecánica está reproducida aquí. La mitad de la discrepancia sí era del
  motor: la respuesta del disparo (E-146, abajo).
- **VAL-14c, la PEEP no uniforma el vaciamiento** (*medido*): la subida del final es la cola viscoelástica, que la PEEP
  no cambia, y la sigmoide hace caer la compliance efectiva de los primeros tramos con PEEP 15. Kondili la atribuye al
  cierre de vía aérea, que el motor no modela.

**La EPOC tiene la mecánica que se midió en EPOC** (E-149, motor 0.9.9; *medido* en el banco BM-EP,
`tests/bench/mecanicaEpoc.test.ts`). Con soporte 15 y ciclaje al 5 % la paciente de CC-08 ciclaba 2,40 s tarde; los
pacientes de Chiumello, 0,93 ± 0,50. No era el disparo, ni el criterio de ciclado, ni el esfuerzo, sino la mecánica pasiva: la
paciente era una vía aérea estrecha con el tejido de un pulmón sano, algo más distensible y resistente que los medidos. Malliotakis 2008 (C38, texto completo, D) midió diez EPOC agudizados,
ventilados y pasivos. Con su mismo protocolo (VT 0,525 L y 15/min, lo más cercano que admite el equipo; tubo 8,0; sin PEEP):

| | Ppico | P1 | P2 | PEEPi | Rint | ΔR | Rrs | Cst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pacientes | 35,0 ± 5,1 | 22,3 ± 4,1 | 16,7 ± 3,1 | 7,1 ± 1,6 | 17,6 ± 3,7 | 7,7 ± 2,2 | 25,4 ± 4,1 | 54,3 ± 9,0 |
| CC-08 antes (z) | 24,8 (−2,0) | 11,5 (−2,6) | 10,5 (−2,0) | 1,8 (−3,3) | 18,3 (+0,2) | 1,4 (−2,9) | 19,7 (−1,4) | 59,9 (+0,6) |
| **CC-08** (0.9.9) | 35,0 | 22,5 | 16,9 | 7,1 | 17,3 | 7,7 | 25,0 | 53,6 |
| **CC-02** (0.9.9, Rexp 40) | 35,5 | 23,0 | 17,6 | 7,8 | 17,3 | 7,5 | 24,8 | 53,6 |

- **Qué se ajustó**: compliance 54, Rinsp 14, E₂ 15,7 y presión crítica 6, sólo a esa tabla: es una **calibración**. τ₂ no
  está publicada: la del tejido sano, 1,1 s (P). La resistencia espiratoria de cada caso no cambia (P); VAL-16 la compara.
- **Qué parte hace cada cambio** (soporte 15 y 5 %, 480 s): sólo compliance y Rinsp, 1,60 s (z +1,34); sólo el tejido, 1,71 s
  (+1,57); sólo la presión crítica, 2,40 (nada); todo, 1,15 (+0,43). El retraso lo acortan los dos primeros por igual; el
  sentido de VAL-09b, sólo el tejido (sin él la PEEPi sube del 5 al 40 %, de 3,15 a 3,34).
- **Lo que el modelo simplifica**: Malliotakis atribuye la ΔR al tejido y a las constantes de tiempo desiguales; aquí la da
  entera el tejido (P).
- **Qué se había visto antes de fijarlos**: un barrido del tejido y de la resistencia ya mostraba que un tejido más pesado
  acercaba VAL-08. No eligió los valores, pero sí la idea: que VAL-08 entre pesa menos que una predicción a ciegas. VAL-13
  sí se predijo antes de medirlo (≈ 1,06 L/s; salió 0,8–1,0).
- **Qué mejora**: VAL-08 con soporte 15 y 5 % (2,40 → 1,15 s), VAL-09b (deja de depender de lo que no se publica) y VAL-13.
  Las 16 cifras de VAL-04 a VAL-09: z cuadrático medio 1,15 → 0,99 (en VAL-04…07 cambia también el soporte, de 12 a 18);
  con E-150, midiendo igual los dos, 1,02 → 0,97.
- **Hasta dónde aguanta**: 16 variantes de esfuerzo y de mecánica (±1 DE), con las ocho cifras de VAL-08 y VAL-09 en ±2 DE
  y el sentido publicado (|z| máximo 1,89; con E-150, 1,78). De τ₂ dependía con el esfuerzo fijo: de 0,8 a 2 s entraba (z
  +1,47 a −0,22) y con 0,6, no (+2,67). Con E-150 ya no: de 0,6 a 2 s, z entre +0,09 y −0,21.
- **Qué empeora**: con soporte 5 y el esfuerzo fijo la PaCO₂ del modelo pasa de ≈ 190–200 a 303–342 mmHg
  (lo corrige E-150); las otras tres cifras de VAL-08 se alejan de la media sin salir de ±2 DE, y VAL-07 con soporte 12 sale.
- **Descartado**: Rexp 40 también en CC-08. Se acerca más a Kondili 2011 (22,3 frente a 16,1), pero con soporte 15 la
  PaCO₂ sube a 86–95 mmHg.
- **CC-06 conserva la mecánica de antes** (tejido sano, presión crítica 9; U-63): está calibrado con otro estudio (Thille
  2008), y en un barrido de 768 combinaciones con el tejido medido ninguna plausible daba a la vez sus esfuerzos perdidos y
  su VT (lo mejor, 40 % y 7,6 mL/kg con soporte 20; publicado, 45 % y 10,2; hoy, 43 % y 8,7).

**La respuesta del disparo, de 40 a 65 ms** (*medido* en el banco BM-RD, `tests/bench/retardoDisparo.test.ts`, E-146,
motor 0.9.6, medido de nuevo con el 0.9.7). Con 40 ms el modelo respondía antes y dejaba caer menos la Pva que cualquier equipo medido. Se barrió la
respuesta con el lazo de hoy en los tres bancos a la vez (ms; Garnier con el cuarto de seno, C 70/R 5; Marjanovic con la
rampa de fábrica, 50 ms):

| Respuesta | Thille: ΔT · ID · peor | Garnier: ΔT · PD · ID | Marjanovic: DT · DI · ΔP | Error (ms²) | VAL-08, PS 15 y 5 %, 480 s |
| --- | --- | --- | --- | --- | --- |
| 40 ms | 59 · 62 · 84 | 46 · 11 · 57 | 48 · 64 · 0,84 | 3115 | z +2,11 |
| 55 | 73 · 80 · 100 | 61 · 15 · 76 | 63 · 80 · 1,14 | 1443 | z +2,31 |
| 60 | 78 · 85 · 104 | 66 · 16 · 82 | 68 · 84 · 1,23 | 1191 | z +2,42 |
| **65** | 83 · 89 · 108 | 71 · 17 · 88 | 73 · 92 · 1,30 | **1086** | z +2,43 |
| 70 | 88 · 93 · 112 | 76 · 17 · 93 | 78 · 96 · 1,41 | 1130 | z +2,54 |
| 75 | 93 · 99 · 116 | 81 · 19 · 100 | 83 · 100 · 1,52 | 1357 | z +2,53 |
| Publicado | 58 · 94 · 122 con soporte 5 (13 equipos) | 79 · 21 · 100; Engström 91 | R860: ≈ 93 · ≈ 148 · ≈ 1,9 (seis: 1,2–2,4) | — | 0,93 ± 0,50 s |

El error es la suma de los cuadrados de las tres diferencias del tiempo hasta presurizar (ΔT, ΔT y DT). Cada fila se
midió con el motor 0.9.7 y `TRIGGER_DELAY_S` cambiado en un paquete aparte. **El mínimo depende de la forma del
esfuerzo**, que no está publicada (U-59): con la rampa también es 65; con (1 − cos)/2 es 55 (995 frente a 1278 con 65).

- **Lo que se abandona, y por qué.** El criterio fijado en E-143 antes de medir sólo admitía un cambio del motor si el
  banco de Thille seguía por debajo de 70 ms, la cifra del Engström. Era una de las tres cifras publicadas de equipos de
  GE, y las otras dos no la acompañan (91 ms el mismo Engström en Garnier; ≈ 148 el R860 en Marjanovic). El criterio nuevo
  (la menor distancia conjunta a los tres bancos) se escribió después de ver los
  barridos: es una calibración, no una predicción cumplida.
- **Un contraste que no entró en la elección**: el PTP de 0,3 s en el banco de Thille queda en 1,68 cmH₂O·s de media (1,90
  con esfuerzo fuerte y 1,52 con muy fuerte) frente a 1,6 (1,8 y 1,4) publicados; con 40 ms era 1,97.
- **Lo que no se consigue**: el retardo inspiratorio del R860 (≈ 148 ms). Se probaron 75 combinaciones (barrido de
  trabajo, sin guion en el repositorio) con una válvula con
  inercia y menos ganancia; las que se acercan (128 ms) llevan el banco de Garnier a 118–141 ms, lejos del Engström, y
  alejan más VAL-08. No se adopta ninguna.
- **Coste**: en el banco de Thille dejan de disparar 3 de 96 esfuerzos (2 con 40 ms), los débiles con soporte 20, y el
  retraso de VAL-08 con soporte 15 y 5 % se aleja (z +2,11 a +2,43).

**La apertura de la válvula espiratoria** (E-147, motor 0.9.7). Con la forma anterior el flujo espiratorio quedaba
retenido casi toda la apertura y la Pva hacía un escalón. Porcentaje del pico del flujo a los 20 · 40 · 60 · 80 ms de
empezar la espiración, con la mecánica del mismo paciente:

| | 20 | 40 | 60 | 80 ms | PTP espiratorio, banco de Pinède |
| --- | --- | --- | --- | --- | --- |
| Motor 0.9.6 | 6 | 10 | 17 | 33 | 5,81 cmH₂O·s |
| Área a ritmo constante, también en 110 ms (descartada) | 39 | 69 | 85 | 94 | 3,90 |
| **Área que frena al llegar al tope (0.9.7)** | 60 | 88 | 98 | 100 | 3,48 |
| Medido | 57 | 88 | 100 | 95 (PB840, C36, cinco respiraciones) | 2,4 (2,1–2,4; Carescape, C07) |

La forma se eligió con el PB840, que no es un R860 y se muestrea cada 20 ms; el banco de Pinède no entró en la elección y
mejora, pero sigue alto. **El dato no separa la forma del tiempo de apertura**: los 110 ms son del Carescape, y con el área a
ritmo constante en 72 ms (el equipo más rápido de Pinède) el PB840 se ajusta igual o mejor (error 3,1 puntos frente a 6,5) y
el banco de Pinède da lo mismo (3,57 frente a 3,48). Se eligió la forma que encaja con los 110 ms medidos en el equipo de la
misma marca (U-42).

**El músculo pierde fuerza al acortarse** (E-148, motor 0.9.8; *medido* en el banco BM-MU, `tests/bench/musculo.test.ts`).
Hasta el 0.9.7 el músculo hacía la misma presión con flujo que con la vía ocluida (U-56). Frente a los factores de Bertoni
2019 (C20, texto completo, D):

| Factor | Pacientes (IC 95 %) | Motor 0.9.7 | Motor 0.9.8 | Otras seis combinaciones |
| --- | --- | --- | --- | --- |
| k1 = Pmus/ΔPocc | 0,74 (0,69–0,78) | 1,00 | 0,73 | 0,66–0,80 |
| k2 = ΔPes/ΔPocc | 0,66 (0,61–0,70) | 0,90 | 0,65 | 0,56–0,72 |

No cuenta como comparación de §3: dos constantes se ajustaron a k1, y k2 comparte la Pmus. El paciente del banco (C 40, R
12, ΔPocc 21,6, soporte 5) es P. Efecto en §3: VAL-09b pasa a bajar con el paciente de CC-08 (0,17 → 0,45; 0,7 en los
pacientes); VAL-08 con soporte 15 y 5 % se aleja (z +2,43 → +2,95) y VAL-05 pierde sus esfuerzos inefectivos con el 10 %
(4,1 → 0/min; 9 ± 5 en los pacientes, z −1,80). **En conjunto las 16 cifras de VAL-04 a VAL-09 quedan algo peor**: z
cuadrático medio 1,0 con el músculo isométrico y 1,15 con éste. No es la amplitud elegida: con 7 · 7,2 · 7,35 · 7,5 · 7,7 ·
7,9 cmH₂O da 1,21 · 1,20 · 1,18 · 1,16 · 1,15 · 1,12. El paciente de CC-08 estaba ajustado con el músculo de antes; no se
reajustó su mecánica a estas cifras porque los estudios no la publican (U-61). El recuento no cambia. Las amplitudes de los casos se reexpresaron como
ocluidas para conservar lo calibrado con Thille 2008 en CC-06 (con soporte 20 no dispara el 43 %; 45 % en el estudio).

**VAL-09b hasta el motor 0.9.8, causa medida e indeterminado entonces** (hoy está dentro: E-149, arriba; *medido* en el banco
BM-PS, que conserva el paciente, el músculo isométrico y la Pmus 7 de entonces porque es el registro de ese diagnóstico; `tests/bench/peepiSoporte.test.ts`, E-144; las cifras
de este apartado son del motor 0.9.5 y de ventanas de 60 s, que se quedan cortas con soporte 15 y 5 %). **Con el 0.9.7 y
480 s**, que convergen (subida con soporte 15; retraso de VAL-08 con el 5 %):

| Variante | Subida | Retraso | Conclusión |
| --- | --- | --- | --- |
| CC-08 | −0,17 | 2,14 s | casi no cambia: el +0,58 era en parte de la ventana |
| H1 · impulso químico | +2,07 | 3,12 | sigue descartada |
| H2 · 26 · 18 · 15 · 12/min | +0,78 · +0,17 · −2,59 · −2,10 | 2,51 · 2,04 · 1,99 · 1,89 | se corrige entre 18 y 15, como antes |
| H6 · espiración activa 1 · 2 · 4 | −1,21 · −1,58 · −1,95 | 2,53 · 2,67 · 2,61 | corrige y aleja el retraso, como antes |
| H7 · Rinsp 10 · 5 | +0,10 · −0,25 | 1,36 · 0,88 | **no corrige el sentido** (los −0,40 eran de la ventana); el retraso sí cae |
| Pmus × 0,5 · 0,75 · 1,25 · 1,5 · 2 | +0,01 · +1,10 · −0,65 · −2,76 · −1,11 | 3,11 · 2,86 · 1,56 · 1,00 · 0,50 | con la mitad de esfuerzo ya no baja |
| C ÷ 2 | −0,59 | 0,43 | baja, como antes |

El veredicto no cambia: el sentido lo siguen decidiendo condiciones no publicadas (frecuencia, amplitud del esfuerzo y
compliance); la resistencia inspiratoria deja de ser una de ellas.
Las hipótesis se escribieron antes de medir (commit aparte). Del texto de Chiumello sólo se leyó el resumen (el completo
es de pago): no da frecuencia, VT, P0.1 ni esfuerzos inefectivos por condición, y da que sólo con soporte 5 el 40 % bajó
el VT y el esfuerzo. Thille 2008 (C34, resumen) da en pacientes con esfuerzos inefectivos frecuencia, esfuerzo y PaCO₂
sin cambio al bajar el soporte de 20 a 13, en contra de la hipótesis principal (que el impulso y la frecuencia bajen con
más soporte). PEEPi en cmH₂O, «subida» = 40 % − 5 % con PS 15 («baja» es < −0,35, la mitad de la caída publicada):

| Hipótesis | Variante | Subida con PS 15 | Perdidos/min, PS 15 y 5 % | Retraso VAL-08, PS 15 y 5 % (0,93 ± 0,50 s) | Conclusión |
| --- | --- | --- | --- | --- | --- |
| — | VAL-09 con CC-08 | +0,58 (3,09 → 3,67) | 12,4 | 1,91 | sentido contrario |
| H1 · impulso químico (`effort.chemo`, E-140) | las cuatro condiciones, 240 s | +2,08 (1,53 → 3,62) | 15,5 (Pmus 2,6) | 3,07 | descartada: empeora; con PS 5 el 40 % no baja VT ni Pmus |
| H2 · frecuencia neural con PS 15 | 26 · 18 · 15 · 12/min | +1,22 · −0,01 · −2,10 · −1,99 | 17,6 · 8,3 · 4,1 · 0 | 2,44 · 1,92 · 1,89 · 1,86 | se corrige entre 18 y 15; no adoptable (no publicada) |
| H3 · PEEPi como caída de la Pes | misma traza | +0,61 | 12,4 | 1,91 | descartada (difiere 0,01–0,14) |
| H4 · PEEP externa 0 y 6 | el diseño publicado | +0,58 | 12,4 | 1,91 | descartada: idéntica a PEEP 5 (pulmón lineal sin limitación al flujo) |
| H5 · esfuerzos perdidos | mecanismo | — | 1 en la inspiración, 4 en el refractario, 7 en espiración | — | 1:1 estricto; el retroceso elástico supera la Pmus |
| H6 · espiración activa | 1 · 2 · 4 cmH₂O | −1,23 · −1,61 · −1,76 | 12,4 · 12,4 · 10,3 | 2,46 · 2,60 · 2,08 | no confirmada: aleja VAL-08; no se adopta |
| H7 · resistencia inspiratoria del paciente (el tubo 7,5 aparte) | Rinsp 10 · 5 | −0,11 · −0,40 | 9,3 · 6,2 | 1,26 · 0,89 | sólo se corrige con una vía aérea que no es de EPOC (5); no adoptable |
| Revisión · amplitud del esfuerzo (22/min) | Pmus × 0,75 · 1,25 · 1,5 · 2 · 0,5 | +1,23 · −0,90 · −2,48 · −1,09 · −0,40 | 14,5 · 8,3 · 0 · 0 · 15,5 | 2,78 · 1,48 · 0,92 · 0,48 · 3,13 | no monótono: sube con 5,25 y 7 cmH₂O; baja con 3,5 y con 8,75 o más |
| Revisión · compliance (22/min) | C ÷ 2 | −0,59 | 0 | 0,41 | baja |

Con soporte 15 y 5 % la inspiración mecánica (2,24 s) casi llena el período neural (2,73 s): el esfuerzo siguiente cae al
final de la inspiración o al empezar la espiración, con el pulmón 0,63 L por encima, y no dispara; el que sigue dispara
tras ≈ 3 s de espiración, con menos PEEPi (3,09 frente a 3,67 con el 40 %, que es 1:1 sin perdidos). Los 11 perdidos que
empiezan en espiración no llegan al umbral de disparo (flujo máximo +0,9 L/min frente a 2). Al empezar el esfuerzo, el
retroceso elástico sobre la Pva (Pst − Pva) es 6,3–11,9 cmH₂O en 10 de ellos (2,0 en el que empieza 0,02 s tras el
ciclado, con la Pva aún bajando; 10,1 en su pico de Pmus), frente a una Pmus máxima de 6,4–7,7; los 7 de plena
espiración empiezan 0,28–1,80 s tras el ciclado. En 10 de los 11 el retroceso supera la Pmus todo el tramo; en el otro
el neto llega a −0,19 cmH₂O (6,30 frente a 6,44, 1,80 s tras el ciclado), sin alcanzar el umbral. Es el esfuerzo
inefectivo fisiológico, no el disparo del motor. **Desviación del protocolo:** la predicción de H5 («≥ 90 % de los
perdidos en la inspiración o el refractario») falló, su criterio de parada («más del 10 % en espiración: sospechoso el
disparo; se documenta y se para») se cumplió tal como se escribió, y no se paró; el diagnóstico añadido después lo
descarta (el criterio suponía la PEEPi media, ≈ 3, y no la del comienzo de la espiración). Parar no habría cambiado la
decisión: el motor no se toca en ningún caso.

El sentido lo deciden condiciones del paciente que Chiumello no publica (U-61): la frecuencia neural (con 15/min las dos
PEEPi caen en ±1 DE, 3,95 → 1,85), la amplitud del esfuerzo (con 480 s sube con 5,25 cmH₂O, casi no cambia con 3,5 y 7 y baja con 8,75 o más) y la
compliance (÷ 2 baja). La resistencia inspiratoria no decide el sentido, pero con Rinsp 5 el retraso de VAL-08 es el de
los pacientes (0,88 s). Con Pmus × 1,25 (8,75
cmH₂O) las ocho cifras de VAL-08 y VAL-09 quedan en ±2 DE (|z| máximo 1,59) con el sentido publicado, y el retraso con
soporte 15 y 5 % pasa de 1,91 s (z +1,96) a 1,48 (z +1,11); tampoco esta candidata reproduce las condiciones con
soporte 5: su PaCO₂ es 121,2 y 125,0 mmHg (z +3,6 y +3,8, *medido*). Las mediciones de amplitud y compliance son de la revisión
adversarial, que las midió; aquí se reprodujeron (*medido*). La medida a 26/min (Thille 2008) se añadió después de ver
las demás y **no decide el veredicto**: con 26/min el sentido también se corrige con C ÷ 2 (−1,22), Pmus × 1,5 (−1,63)
y × 2 (−1,12), y su cohorte (destete difícil con más del 10 % de esfuerzos inefectivos) no es la de Chiumello. Con la
regla de §2, VAL-09b es **indeterminado**: una guarda por candidata (CC-08, +0,2 a +1,0; Pmus × 1,25, −1,5 a −0,35 con
las ocho cifras en ±2 DE). La primera versión de E-144 lo contaba como fuera con el argumento de Thille; la revisión lo
corrigió. El protocolo no cambia: ninguna candidata es preferible con lo publicado, y CC-08 es el paciente del caso. Las
perturbaciones de §4 que lo detectan (C ÷ 2, esfuerzo × 2 y ÷ 2, rampa 300 ms; sin tejido viscoelástico, la guarda de
Pmus × 1,25) también le dan la vuelta: el sentido es frágil, como cabe esperar de un patrón 1:1 que depende de si el
esfuerzo cae antes o después del final de la inspiración.

**Validez de la mitad con soporte 5 de VAL-08 y VAL-09a, hasta el motor 0.9.9** (*medido*; M1 de la revisión; cifras del 0.9.8.
Con E-150 la PaCO₂ publicada se reproduce y esta excepción ya no hace falta). Sin impulso químico, con
soporte 5 la PaCO₂ del modelo llega a 188,8 y 200,5 mmHg (a 22/min con el espacio muerto del EPOC), a más de +7
DE de la de los pacientes (53 ± 19); con soporte 15, 48,9 y 49,4. Una prueba de condiciones lo dice (`it` con soporte
15, `it.fails` con soporte 5 y su guarda, 175–215). Decisión con la regla de condiciones publicadas de §2: esa mitad
cuenta por su z porque una variante que sí reproduce la PaCO₂ da el mismo veredicto. Es la de impulso químico (BM-PS,
H1, con el músculo de hoy): con soporte 5 la PaCO₂ es 66,6 y 66,8 (z +0,72 y +0,73); el retraso 0,227 → 0,147 s (z −0,87 y −0,90) y la PEEPi
3,14 → 3,09 (z −0,42 y −0,01), las cuatro en ±2 DE y las dos bajando del 5 al 40 %, como en los pacientes. Lo comprueba
una prueba de BM-PS. Se deja la nota de validez en sus filas: esa mitad, con el
esfuerzo fijo de CC-08, no está en las condiciones del estudio.

**El esfuerzo de CC-08 responde al CO₂** (E-150, motor 0.9.10; *medido* en el banco BM-IE, `tests/bench/impulsoEpoc.test.ts`).
Con el esfuerzo fijo, la PaCO₂ de la paciente con soporte 5 subía sin freno hacia los 300 mmHg. Ahora la amplitud crece sobre su
PaCO₂ habitual (60) un 7,7 % por mmHg, que sale de los EPOC intubados de Rialp 2015 (C35: 0,22 cmH₂O/mmHg sobre una P0.1 de 2,85;
brecha 13), y no baja con la hipocapnia (piso 1, P: vigilia). No se ajustó a Chiumello ni a Tassaux. En la tabla, la PaCO₂ y el
esfuerzo son la media del octavo minuto tras el ajuste, y se cuentan los segundos en que aprobaría, de 60 a 480 tras el ajuste.

| Soporte y ciclaje | PaCO₂ con esfuerzo fijo → ahora | Esfuerzo | Aprueba con sólo el pH de equilibrio | Aprueba hoy |
| --- | --- | --- | --- | --- |
| 5 · 5 % | 188 (y subiendo) → 75 | × 2,15 | 3 de 421 s | 0 |
| 12 · 5 % | 75 → 63 | × 1,24 | 30 | 0 |
| 14 · 5 % | 68 → 61 | × 1,11 | 164 | 0 |
| 15 · 5 % | 67 → 61 | × 1,10 | 155 | 2 |
| 16 · 5 % | 66 → 61 | × 1,07 | 14 | 0 |
| 5 y luego 15 · 5 % | 68 → 61 | × 1,11 | 164 | 12 |
| 18 · 5 % (inicio) | 56 → 56 | × 1 | 0 | 0 |
| 18 · 25 % (solución) | 46 → 46 | × 1 | 421 | 421 |

- **Por qué ahora sí y en E-145 no**: entonces la paciente empezaba con soporte 12 y 70 mmHg, sobre su habitual, y el impulso
  resolvía el caso solo. Con la mecánica de E-149 empieza con soporte 18 y ≈ 55: ni el inicio ni la solución cambian (factor 1).
- **El atajo y su freno**: bajar el soporte acorta la inspiración y ella compensa casi todo. El pH de equilibrio sale de tres
  respiraciones y con soporte 14 oscila entre 7,28 y 7,37. El de la sangre no, y en régimen estable hacer más fuerza exige una
  PaCO₂ sobre 60, que es un pH bajo 7,35. Mientras cambia, no: tras bajar el soporte y volver a subirlo la sangre se normaliza
  antes que el esfuerzo. Pedir el pH de la sangre sólo en el instante aprobaba así hasta con el soporte del inicio; por eso se
  pide el minuto entero en que se juzga la sincronía (hallazgo de la revisión).
- **Lo que queda**: con soporte 14 o 15 y el 5 % aún aprueba algún segundo suelto (hasta 33 de 421 en la búsqueda de la revisión, con
  13 y luego 15). Con soporte 15 y rampa 0 aprueba 120 de 421 s (con esfuerzo fijo, 172): el flujo cae antes y es sincronía de
  verdad, no compensación. Y dos correcciones al límite aprueban a ratos, porque la dejan en 60 mmHg y pH 7,35: soporte 14 con el 25 % (257 de 421 s) y 15 con el 50 % (129).
- **Sensibilidad a la pendiente**: con brecha 8 (C40: 0,27 kPa/kPa, 0,37 cmH₂O/mmHg) el soporte 15 con el 5 % aprueba 14 de 421 s,
  y con 20, ninguno; la solución, siempre. Con soporte 5 la PaCO₂ es 70, 75 y 81 mmHg con brecha 8, 13 y 20.
- **Qué mejora**: las condiciones de VAL-08 y VAL-09a; VAL-08 con soporte 15 y 5 %, 1,14 → 0,94 s (0,93 ± 0,50); y deja de
  depender de τ₂. VAL-04 a 07 no cambian con el impulso: se miden con soporte 18, donde el factor es 1. VAL-05 pasa de 3,8 a
  3,0/min sólo porque ahora se mide mejor (300 s de estabilización y 480 de ventana; con 240 dependía de cuándo se empezaba).
- **Lo que simplifica**: un solo receptor, frecuencia fija (en un paciente también sube), el piso plano y la cinética acelerada del
  CO₂ (U-57): al bajar el soporte el esfuerzo se pasa de largo unos dos minutos.
- **CC-06 también lo lleva (E-151)**: con soporte 20, 14 y 13, lo calibrado con Thille, es el paciente de antes; con 8 la PaCO₂ queda
  en 65 mmHg y no en 114. No añade una comparación: calibró el caso.

CC-08 con su soporte de hoy (18, motor 0.9.10; *medido*, BM-EP): con el 5 · 15 · 25 · 40 · 50 % la PEEPi es 3,6 · 4,4 · 3,1 ·
2,7 · 2,5; no disparan 10,3 de 22 esfuerzos/min con el 5 % y ninguno desde el 15 %. Lo que sigue es del paciente de antes.

CC-08 con su soporte (12): la PEEPi no es monótona con el ciclaje. Del 5 al 10 % sube (4,19 → 4,50; los esfuerzos
perdidos bajan de 8,3 a 3,1/min), con el 15 % sigue en 4,45 y baja con el 25 y el 50 % (3,54 y 2,95). Lo que enseña su
desarrollo («subir el criterio de ciclado reduce el retraso y la PEEP intrínseca»; aquí, con 25–50 %) se cumple para los
valores que propone, no como regla para cualquier subida; con soporte 15, del 5 al 25, 40 y 50 % la PEEPi sube (3,09 →
4,50, 3,67 y 3,38). Con soporte 12 y 5 % no disparan 8,3 de 22 esfuerzos/min (38 %): el desarrollo decía «alrededor de
uno de cada cuatro» y ahora dice «uno de cada tres».

**VAL-03b, corregido en el protocolo** (*medido* en el banco BM-CO, `tests/bench/cicladoObstructivo.test.ts`, E-142; cifras
del motor 0.9.5: con el 0.9.6 cambian en ≤ 0,03 s y ninguna de signo, y la fila del disparo se mide a 4 L/min).
La explicación anterior (*inferida*: la τ de SC-16, ≈ 0,9 s, más corta que la del pulmón de Tassaux) no era la causa.
BM-CO midió cada hipótesis por separado en la rejilla de VAL-03 (20 condiciones):

| Hipótesis | Retraso medio · tardías de 20 | Conclusión |
| --- | --- | --- |
| Protocolo anterior: medio seno de 1 s, fin del esfuerzo a 1 s | −0,077 s · 3 | el «fuera» |
| τ inspiratoria 1,2 y 1,5 s con el mismo medio seno | +0,015 · 4 y +0,133 · 6 | no basta |
| Esfuerzo sostenido hasta 1 s y relajado después (relajación de 0,02 a 0,3 s; subida en escalón rápido o lento, rampa o 'riseRelax') | +0,028 a +0,288 · 20 en todas | **la causa** |
| Fin del esfuerzo al pico del medio seno (0,5 s) | +0,421 · 20 | no es la definición del estudio (1 s) |
| Criterio de ciclado del motor (instante frente al leído en la traza) | diferencia 0 en todas; todas por flujo | descartado |
| Lazo de presión ideal · sin limitación al flujo · disparo a 5 L/min | −0,086 · 3 · −0,083 · 2 · −0,054 · 3 | descartados |

El medio seno se relaja dentro de su propio segundo: el 85 % de las respiraciones cicla con la Pmus ya bajando, antes
del final del esfuerzo, y el flujo cae al 25 % con ella. En el banco de Tassaux el esfuerzo lo hacía un ventilador de UCI
moviendo un compartimento con 1 s de inspiración (D, resumen de C25): la Pmus dura ese segundo y se relaja cuando ese
ventilador pasa a espiración. Otro banco con la forma semisinusoidal del ASL 5000 (C32: subida y relajación dentro del
tiempo inspiratorio, obstructivo de C 50 y R 20) midió ciclado precoz (−101 ± 7 ms), y el modelo en esas condiciones,
también (−0,26 s): con esa forma, un banco real tampoco cicla tarde. Se cambió el esfuerzo del banco de Tassaux
(`esfuerzoBancoTassaux`), no el motor: la subida en medio seno hasta 0,5 s se conserva (VAL-01 y VAL-02 leen los
primeros 0,5 s), con meseta hasta 1 s y la relajación del motor (0,15 s); la forma dentro del segundo y la relajación
son P. VAL-01 y VAL-02 cambian poco (61,6 → 64,4 ms; 66,9 y 79,7 → 66,1 y 79,3 %), por la respiración anterior, más
larga (*inferido*). Límites: el retraso es corto (+0,04 s en la peor condición) y su tamaño depende de la relajación.
Todas las respiraciones ciclan ya dentro de la relajación, con la Pmus al 65 % del pico, así que el signo depende de
dónde se fije el fin del esfuerzo (*medido*, revisión): desde el inicio de la relajación (1 s, el Ti del «paciente» del
estudio, que coincide con el mínimo de la Pes de VAL-08) +0,092 s y 20/20; desde la Pmus al 50 % (1,104 s) −0,012 s y
5/20; al 25 % (1,208 s) −0,116 s y 2/20. Lo que se valida es «cicla 44–268 ms después de que empiece a relajarse»;
con la τ 0,45 ya es tardío (+0,012 s) y el pulmón normal (SC-01) queda en el límite (−0,005 s); la parte restrictiva
depende de la subida (con una rampa hasta 1 s, precoz sólo en 10/20).

**VAL-01, protocolo corregido** (*medido* en el banco BM-RD, `tests/bench/retardoDisparo.test.ts`, E-143). Todo este
apartado es del motor 0.9.5 (respuesta de 40 ms) y queda como historia: el veredicto de hoy está en §3 y el cambio del
motor, arriba (E-146). La explicación anterior (*inferida*: un disparo más rápido que los trece
equipos, porque el lazo se calibró con el mejor de Thille) no era la causa del 64,4 ms. Thille 2009 y Garnier 2015 no se
contradicen: miden lo mismo (del inicio del esfuerzo a la vuelta de la Pva a la basal; Garnier lo escribe como ΔT + PD)
y el mismo equipo de GE, el Engström, predecesor del R860, da < 70 ms en uno y 91 en otro. Lo que cambia es el banco. El
texto completo y el suplemento de Garnier dan sus condiciones, y VAL-01 no las usaba: medía en el banco de Tassaux.
BM-RD escribió las hipótesis antes de medir y descompuso el retardo (ms; PD = de la apertura de la válvula a la vuelta
de la Pva):

| Banco | ID | ΔT | PD | Detección + respuesta (40 ms) + PD | Referencia |
| --- | --- | --- | --- | --- | --- |
| Tassaux (VAL-01 anterior) | 64,4 | 62,4 | 2,0 | 22,4 + 40 + 2,0 | Garnier 75–149 |
| Thille (SYN-05: 66, con la mayor de tres respiraciones) | 63,7 (peor 84) | 58,7 | 5,0 | 18,7 + 40 + 5,0 | Engström: DT < 50, ID < 70 (peor < 100) |
| Garnier, subida (1 − cos)/2, disparo 1 · 2 L/min | 81,5 · 97,7 | 80,5 · 94,7 | 1 · 3 | 40,5 + 40 + 1 · 54,7 + 40 + 3 | 13 equipos: ID 75–149, ΔT 63–98, PD 7–78; Engström 91 |
| Garnier, rampa, 1 · 2 L/min | 52,7 · 60,7 | 49 · 55,3 | 3,7 · 5,3 | 9 + 40 + 3,7 · 15,3 + 40 + 5,3 | ídem |
| Garnier, cuarto de seno, 1 · 2 L/min | 56,3 · 60 | 47,3 · 50,7 | 9 · 9,3 | 7,3 + 40 + 9 · 10,7 + 40 + 9,3 | ídem |
| Marjanovic (R860), normal, (1 − cos)/2 · cuarto de seno | DI desde la caída de la Pva 56 · 52; ΔP 0,99 · 0,84 cmH₂O | DT 52 · 48 | 4 · 4 | 40 + 40 + 4 · 16 + 40 + 4 | R860: DT ≈ 93, DI ≈ 148, ΔP ≈ 1,9 (VAL-15) |

- (a) *Definiciones*: descartada. El instrumento de VAL-01 da en el banco de Garnier lo mismo que el suyo.
- (b) *Condiciones*: parcial, y no basta para dar VAL-01 por dentro. La diferencia con el banco de Tassaux es la
  **detección**: su esfuerzo sube en cuarto de seno, con la pendiente máxima al empezar (P0.1 del 31 % de la amplitud), y
  cruza el umbral en 22 ms. La respuesta (40 ms) es la misma y el lazo apenas suma. En las condiciones de Garnier el ID
  cae en el rango sólo con la subida (1 − cos)/2 (P0.1 del 10 %); con una rampa (20 %) o un cuarto de seno, fuera. El
  criterio fijado antes de medir pedía todas las elecciones P. La forma no está publicada (U-59), la (1 − cos)/2 se
  eligió con las cifras delante, la fuente del modelo del ASL 5000 sólo dice «semionda sinusoidal» (más cerca de un seno)
  y BM-CO modeló el mismo esfuerzo del ASL (C32) como sin(πτ/Ti): no hay razón publicada para preferirla. El argumento
  del ΔT a favor de la pendiente nula (80,5 ms, en los 63–98 de los trece) mira un solo componente: con ella la PD (1 ms;
  0 en 9 de 12 condiciones y una muestra de 4 ms en las otras 3) queda bajo los trece (7–78). **Ninguna de las tres formas reproduce ΔT y PD a la vez**, y el
  −9,6 ms frente al Engström cuadra la suma, no los componentes. La PD depende de la forma (1 · 3,7 · 9 ms): con el coseno, cuando se
  abre la válvula la Pmus apenas ha salido de cero y el flujo de base cubre la demanda (*inferido*). Que además el lazo
  presurice más deprisa que los equipos es una *hipótesis*: en las métricas de área (VAL-02, 66,1 %; PTP de Thille,
  1,97 en 0,1–2,6) está dentro de su rango. Nada de lo probado mete la PD en rango sin romper la calibración (§4,
  *medido*; las cifras de la ganancia, de la revisión): con la presurización en 300 ms VAL-02 cae a 31,5 y 54,8 %; con la
  ganancia del lazo en 1,75 o 1,5 Thille sube a 80,8 u 84,5 ms (peor 124 o 132).
- (c) *Motor demasiado rápido para un R860*: no confirmada con el criterio fijado antes, que pedía Garnier y Marjanovic a
  la vez. En el banco de Garnier el modelo queda a −9,6 ms del Engström con (1 − cos)/2. El único dato directo del R860
  (Marjanovic 2017, C33, leído en su figura 3) queda muy por encima del modelo (DI ≈ 148 frente a 52–56 ms; caída de la
  Pva ≈ 1,9 frente a 0,8–1,0 cmH₂O; DT 48–52 en el suelo de 50 ms que ningún equipo bajó): entra como **VAL-15, fuera**.
  Una versión anterior de este texto decía que los autores lo atribuían al banco; atribuyen que sus retardos sean mayores
  que los de estudios anteriores a otra mecánica y a las condiciones BTPS, y la mecánica está reproducida aquí. No hay
  cambio admisible del motor: con `TRIGGER_DELAY_S` de 75 ms (copia de trabajo, deshecha) el banco de Thille sube a
  102,7 ms (peor 116) y con 105 ms a 128; se perdería el Engström de la calibración, y la caída de la Pva del banco de
  Marjanovic pasaría a 2,3 y 3,7 cmH₂O, más honda que la del R860.

Se cambió el protocolo de VAL-01, no el motor (0.9.5). VAL-01 cuenta como **fuera** por los componentes, y su ID queda
**indeterminado** (U-59): una guarda por forma
(75–90 ms con (1 − cos)/2, 45–60 con la rampa, 50–70 con el cuarto de seno) y la subcomparación de componentes en un
`it.fails` con su guarda. Lo que sí está medido: el 64,4 ms anterior era del banco, no del motor; en las condiciones
publicadas de Garnier el modelo da entre 52,7 y 97,7 ms según la forma y el umbral, y la cifra la decide una condición que
no se conoce.

**Corregido tras la revisión** (*medido*): la primera versión daba VAL-10 por fuera (PEEPi 0,54 y 1,68; z −1,90 y
−2,02) y lo atribuía a una τ espiratoria corta sin heterogeneidad. No se sostenía: el resumen da meseta 23 ± 4 y PEEP
total 13 ± 3, es decir una presión motriz de ≈ 10 y una Crs de ≈ 42, y CC-03 sin ajustar daba en ese protocolo meseta
27,6 y presión motriz 15 (Crs ≈ 28). Con la compliance ajustada a la meseta publicada (× 1,4), PEEPi 0,79 y 2,29 y
volumen atrapado 43 y 121 mL, dentro de ±2 DE. El «fuera» venía de una condición del estudio que no se reproducía.

## 7. Cómo se reproduce

- `npx vitest run tests/validacion`: 37 pruebas en verde y 2 fallos esperados (`it.fails`); entra también en
  `npm run check`. Con E-150, VAL-08/09 pierden el `it.fails` de la PaCO₂ con soporte 5. Con E-146, los componentes de VAL-01 pierden su `it.fails` y VAL-15 gana un `it` para la caída de la Pva. Con E-144, VAL-09b pierde su `it.fails` y gana la guarda de la candidata Pmus × 1,25, y VAL-08/09
  ganan las condiciones de PaCO₂ (un `it` con soporte 15, un `it.fails` con soporte 5 y su guarda); antes eran 29 y 5.
- `VAL_INFORME=1 npx vitest run tests/bench/peepiSoporte.test.ts`: las cifras de BM-PS (§6), once pruebas.
- `VAL_INFORME=1 npx vitest run tests/validacion`: imprime las cifras del modelo de la tabla de §3.
- `VAL_SENSIBILIDAD=R2|C05|VISC0|PMUS2|PMUS05|RAMPA`: la tabla de §4. Las filas de `TRIGGER_DELAY_S` exigen editar
  `src/engine/trigger.ts` en una copia y deshacerlo: no se hace en una rama.
- Las oclusiones (VAL-12 a VAL-14) quitan el latido del paciente: el clínico promedia o descarta la oscilación
  cardiogénica, y una muestra suelta a 4 ms la lleva encima (con latido, una ΔRrs salía 0,70 en vez de ≈ 1,8). En
  VAL-10 el latido se queda y la meseta y la PEEP total se promedian sobre un ciclo cardíaco (0,71 s a 85/min).
- Si la física cambia (sube `ENGINE_VERSION`), estas cifras se vuelven a medir y la tabla se actualiza a mano: no son
  hechos incrustados de `docs:facts`. Las guardas lo harán notar.
