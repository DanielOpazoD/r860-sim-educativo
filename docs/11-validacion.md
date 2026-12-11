# Validación externa del motor frente a estudios publicados

Registro: E-141 en `src/profiles/adulto-referencia/evidence.json` (fuentes C24–C31) y E-142 (el esfuerzo del banco de
Tassaux; fuente C32). Pruebas: `tests/validacion/`
(`disparoCiclado.test.ts`, VAL-01…09; `mecanica.test.ts`, VAL-10…14; instrumentos en `banco.ts`); bancos previos en
`tests/bench/` (BM-RF, BM-CO). Cifras del modelo
medidas el 11-12-2026 sobre el motor 0.9.5, sin cambiar la física.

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
modelo consigo mismo. Tres comparaciones no son del todo independientes y lo dicen en su fila: VAL-01 y VAL-02 vuelven
a medir, frente a otro banco, magnitudes con que se calibró el lazo de presión (Thille 2009), y VAL-04…07 usan el
paciente de CC-08, diseñado con Tassaux 2005 como referencia.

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
- **Columna «cifra»**: *O* = la cifra se lee tal cual en el resumen de PubMed y se compara con la misma magnitud, medida
  igual; *P* = hay un paso de interpretación (definición distinta o no escrita, condición no publicada elegida, verdad
  del modelo en lugar de la estimación clínica). Aquí O no es la O de `evidence.json` (observado en las fotografías
  P1–P3): en el registro, E-141 lleva D (cifras de los resúmenes) y P (condiciones elegidas).

## 3. Resultados

| VAL | Qué se mide | Condiciones en el modelo | Fuente | Publicado | Modelo | Error | Veredicto | Cifra | Comentario |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VAL-01 | Retardo inspiratorio en PSV (inicio del esfuerzo → Pva de vuelta a PEEP) | Banco de Tassaux: SC-01 (C 50, R 10), PS 10–25 × Pmus 5–25 a 15/min, esfuerzo de 1 s (subida en medio seno hasta el pico a 0,5 s, meseta hasta 1 s y relajación exponencial de 0,15 s después: `esfuerzoBancoTassaux`, E-142), PEEP 5, rampa 0, disparo por omisión; media de 20 condiciones | C24 Garnier 2015 (PMID 25735713) | 75–149 ms (13 ventiladores de UCI) | 64,4 ms (56–84) | −10,6 ms bajo el más rápido (−14 %) | **fuera** (`it.fails`; guarda 50–75 ms) | P | Más rápido que cualquiera de los trece. Definición y condiciones de Tassaux, no las de Garnier (el resumen no las da). No independiente: el disparo y el lazo se calibraron con el retardo del banco de Thille 2009 (66 ms frente a < 70). |
| VAL-02 | Presurización a 300 y 500 ms (% del ideal: ∫(Pva − PEEP)dt / (PS·t)) | Mismo banco | C25 Tassaux 2002 (PMID 12209273) | 35–75 % y 50–85 % (Galileo – Evita 4/Servo 300) | 66,1 % y 79,3 % | dentro del rango | dentro | P | La definición del «ideal» como área es la habitual; el resumen no la escribe. No independiente: es el PTP de 0,3 s con que se ajustó la ganancia del lazo frente a Thille 2009 (1,97 frente a 1,6), dividido por PS·0,3 s. |
| VAL-03a | Ciclado precoz en el restrictivo | SC-21 (C 25, R 10), misma rejilla, ciclaje 25 %, 30 s por condición | C25 Tassaux 2002 | precoz con cada equipo | precoz en 20/20 (media −0,37 s) | — | dentro | O (cualitativo) | Con el medio seno anterior, −0,40 s y débil (ninguna perturbación lo cambiaba); ahora lo detecta R × 2. Depende de la subida, no publicada: con una rampa hasta 1 s sólo es precoz en 10/20 (BM-CO). |
| VAL-03b | Ciclado tardío en el obstructivo | SC-16 (C 60, Rinsp 15, Rexp 25, EFL), misma rejilla | C25 Tassaux 2002 | tardío con cada equipo | media +0,09 s; tardío en 20/20 (el menor, +0,04 s) | — | dentro (guarda +0,04 a +0,15 s) | O (cualitativo) | Estaba fuera (−0,08 s, tardío en 3/20) con un esfuerzo en medio seno que ya volvía a 0 al acabar su segundo: la causa era el protocolo, no el motor (§6, BM-CO). El margen es corto y su tamaño depende de la relajación, no publicada. El signo depende de medir desde el inicio de la relajación (el Ti de 1 s del estudio): desde la Pmus al 50 o al 25 % sería precoz (§6). Débil (§4). |
| VAL-04 | Retraso del ciclado (ciclado − fin del esfuerzo neural) | CC-08 (EPOC: C 60, Rinsp 15, Rexp 25, tubo 7,5; Pmus 7 a 22/min, Ti 0,8 s), PS 12, ciclaje 10 y 70 % | C26 Tassaux 2005 (PMID 16109983) | 1,26 ± 0,72 s y 0,25 ± 0,18 s | 0,84 s y 0,04 s | z −0,59 y −1,16 | dentro / en el borde | P | Soporte de los pacientes no publicado (P). El resumen no define el retraso: se usa el fin neural. CC-08 se diseñó con este estudio como referencia (docs/08). |
| VAL-05 | Esfuerzos sin disparo | Igual | C26 | 9 ± 5 y 2 ± 3 /min | 3,1 y 0 /min | z −1,18 y −0,67 | en el borde / dentro | O | Débil: ninguna perturbación de §4 lo saca de ±2 DE (DE grandes). |
| VAL-06 | PEEP intrínseca dinámica (Pmus al empezar el flujo inspiratorio) | Igual | C26 | 6,5 ± 2,2 y 4,8 ± 1,9 cmH₂O | 4,5 y 2,7 | z −0,91 y −1,11 | dentro / en el borde | P | El resumen dice «PEEP intrínseca», sin decir que sea la dinámica ni cómo se midió; aquí, la Pmus verdadera sin corregir la espiración activa. |
| VAL-07 | PTP de disparo (∫Pmus del inicio del esfuerzo al disparo) | Igual | C26 | 2,1 ± 0,7 y 0,9 ± 0,8 cmH₂O·s | 1,53 y 0,58 | z −0,82 y −0,40 | dentro | O | |
| VAL-08 | Retraso del ciclado (fin del flujo − mínimo de la Pes) | CC-08, PS 5 y 15, ciclaje 5 y 40 %, PEEP 5 | C27 Chiumello 2007 (PMID 17893630) | PS 5: 0,40 ± 0,20 → 0,29 ± 0,16 s; PS 15: 0,93 ± 0,50 → 0,52 ± 0,25 s | PS 5: 0,27 → 0,16; PS 15: 1,91 → 0,38 | z −0,63, −0,83; +1,96, −0,55 | dentro; PS 15 con 5 %, en el borde | P | El estudio cruzó PEEP 0 y 6 y el resumen no separa las cifras por PEEP; aquí 5, la del caso. Pes = V/Ccw − Pmus del modelo. |
| VAL-09a | PEEPi dinámica en las cuatro condiciones, y su caída del 5 al 40 % con PS 5 | Igual | C27 | PS 5: 3,9 ± 1,8 → 3,1 ± 2,1; PS 15: 2,4 ± 2,0 → 1,7 ± 1,4 cmH₂O | PS 5: 2,17 → 2,01; PS 15: 3,09 → 3,67 | z −0,96, −0,52, +0,34, +1,41 | dentro / en el borde | P | Ahora en un `it`: antes sólo se comprobaba dentro del `it.fails`. |
| VAL-09b | Caída de la PEEPi dinámica del 5 al 40 % con PS 15 | Igual | C27 | baja 0,7 | sube 0,58 | sentido contrario | **fuera** (`it.fails`; guarda +0,2 a +1,0) | P | Con PS 15 y 5 %, 12,4 esfuerzos/min no disparan. |
| VAL-10 | PEEP intrínseca (oclusión teleespiratoria de 4 s, Pva media del último 0,75 s − PEEP externa) | CC-03 (SDRA, tubo 8, tejido de SDRA) con su compliance y su sigmoide × 1,4, para que la meseta sea la publicada; VT 425 mL (6 mL/kg), I:E 1:2; FR 17 con PEEP 12 y FR 30 con PEEP 10. Condiciones medidas: meseta 22,8 y 22,3, PEEP total 12,8 y 12,3 | C28 Richard 2002 (PMID 12185428) | 1,3 ± 0,4 y 3,9 ± 1,1 cmH₂O (meseta 23 ± 4, PEEP total 13 ± 3) | 0,79 y 2,29 | z −1,28 y −1,47 | en el borde | P | Antes, con CC-03 sin ajustar (meseta 27,6, presión motriz 15, Crs ≈ 28 frente a ≈ 42 de los pacientes), 0,54 y 1,68: fuera por z −2,02. El «fuera» dependía de una condición publicada que no se reproducía (§6). El factor 1,4 y la I:E son P; una prueba exige que meseta y PEEP total queden dentro de las del estudio. |
| VAL-11 | Volumen atrapado sobre el equilibrio a la PEEP externa | Igual | C28 | 70 ± 43 y 244 ± 127 mL | 43 y 121 mL | z −0,64 y −0,97 | dentro | P | Verdad del modelo, no espiración prolongada. Antes 22 y 65 mL. Débil: ninguna perturbación de §4 lo saca de ±2 DE. |
| VAL-12 | ΔRrs = Rmax − Rmin por oclusión teleinspiratoria a flujo constante, PEEP 0 | CC-03 y CC-05 sin latido, VT 0,5 L a 0,5 y a 1 L/s | C29 Pesenti 1991 (PMID 2064114) | SDRA 3,08 ± 1,9; sanos anestesiados 1,66 ± 0,77 cmH₂O·s/L | 0,5 L/s: 3,56 y 1,80; 1 L/s: 1,88 y 0,91 | z +0,25, +0,19; −0,63, −0,98 | dentro | P | Flujo y VT no publicados (P). La mitad SDRA es débil: sin tejido viscoelástico (ΔRrs 0) da z −1,62 y pasa; lo delata la mitad sana. El tejido sano del motor salió de D'Angelo 1989, otra cohorte de anestesiados: esa mitad no es del todo independiente. |
| VAL-13 | Flujo de inflado con la Rrs total mínima (Rrs = (Ppico − P2)/V̇, 0,5 L) | CC-08 sin latido, PEEP 5, 0,1–1,6 L/s; con el tubo del caso y sin él | C30 Tantucci 1991 (PMID 1859064) | mínimo a 1,28 L/s de media (tolerancia ×2: 0,64–2,56) | sin mínimo interior: con tubo sube 18,8 → 25,1 (mínimo en 0,1); sin tubo baja 18,2 → 15,5 (mínimo en 1,6) | — | **fuera** (`it.fails`; guarda de la forma y de los extremos) | P | El resumen no dice si la Rrs incluye el tubo; la prueba compara con el tubo del caso. La forma a/V̇ + b + cV̇ sólo aparece con un término cV̇ del paciente, que el modelo no tiene. |
| VAL-14a | Subida del primer al último quinto del volumen espirado, PEEP 0: τe(rs) y Rrs | CC-03 sin latido, VT 0,55 L, FR 10, I:E 1:3; método de los cinco tramos (τ por regresión V/V̇, Ceff por la presión elástica estática, Rrs = τ/Ceff − tubo − rama espiratoria) | C31 Kondili 2002 (PMID 12030718) | +52 ± 31 % y +46 ± 36 % | +89 % y +74 % | z +1,18 y +0,77 | en el borde / dentro | P | El resumen dice «hacia el final de la espiración», no «del primer tramo al último»; Kondili resta tubo y circuito sólo sin limitación al flujo, aquí siempre; la Ceff es la verdad del modelo. La subida es del último tramo (Rrs 9,7 → 16,8), por la cola viscoelástica. La parte de la Rrs es débil: sin tejido viscoelástico da −23 % (z −1,92) y pasa; lo delata la τe(rs) (−17 %, z −2,21). |
| VAL-14b | Efecto de PEEP 15: Rrs del final y velocidad del vaciamiento | Igual con PEEP 15 | C31 | la PEEP baja la Rrs del final y vacía más deprisa | subida de la Rrs +74 → +20 %; τe(rs) menor en los cinco tramos | — | dentro | O (cualitativo) | La Rrs del último tramo casi no cambia (16,8 → 16,4): baja la subida porque suben los primeros. |
| VAL-14c | Vaciamiento «relativamente constante» con PEEP | Igual | C31 | más uniforme con PEEP | subida de la τe(rs) +89 % → +179 % | sentido contrario | **fuera** (`it.fails`; guarda 125–235 %) | O (cualitativo) | |

Resumen: de 14 comparaciones, 10 quedan dentro o en el borde en todo lo que comparan (VAL-02, 03, 04, 05, 06, 07, 08,
10, 11 y 12) y 4 tienen al menos una parte fuera (VAL-01, 09b, 13 y 14c). En la primera versión eran 8 y 6: VAL-10
salía fuera porque la compliance del paciente no reproducía la meseta del estudio, y VAL-03b porque el esfuerzo del
banco no reproducía el de Tassaux (§6).

## 4. Sensibilidad: cada comparación, al revés

`VAL_SENSIBILIDAD=<modo> npx vitest run tests/validacion` cambia una condición en todas las simulaciones a la vez
(`perturbar` en `banco.ts`). Las dos últimas filas cambian el motor (`TRIGGER_DELAY_S` en `src/engine/trigger.ts`, 0,04
s hoy) en una copia de trabajo que se deshizo después: no hay modo para eso, porque el banco no toca `src/`. Una
comparación que no cambia de veredicto con la condición cambiada no la está midiendo. Cuenta como detectado una prueba
que se pone roja: un `it` de dentro, una guarda o un `it.fails` que se pone en verde. Las filas de VAL-01…03 se
volvieron a medir con el esfuerzo corregido del banco de Tassaux (E-142), también con `TRIGGER_DELAY_S`; las demás
comparaciones no usan ese banco y no cambian.

| Perturbación | Qué cambia | Detectan | Cifras |
| --- | --- | --- | --- |
| `R2` | resistencias del paciente × 2 | VAL-01, 03 (validez, restrictivo y obstructivo), 08, 09a y guarda, 13 (validez y guarda) | VAL-01 111 ms (entra en el rango); VAL-03 restrictivo precoz sólo en 6/20 y esfuerzos débiles sin disparo en el obstructivo; con PS 5 y 5 % casi ningún esfuerzo dispara (22,8 sin disparo/min); VAL-13 a 1,6 L/s la presión toca Pmáx. VAL-10 no: 1,80 y 4,75 siguen dentro |
| `C05` | compliance del paciente ÷ 2 (sigmoide y segunda unidad incluidas) | VAL-03 obstructivo (media −0,005 s, tardío en 11/20), 04, 06, 07, 09b y guarda, 10 (condiciones y PEEPi), 14b, 14 (validez y guarda) | VAL-07 0,32 (z −2,55); VAL-09 con PS 15 baja (se arregla el sentido); VAL-10 meseta 38,7 y PEEPi z −2,36 |
| `VISC0` | sin tejido viscoelástico | VAL-08, 10, 12, 13 guarda, 14a, 14c guarda | VAL-10 0,31 (z −2,47); VAL-12 ΔRrs = 0 (sólo la mitad sana sale de ±2 DE); VAL-14a τe(rs) −17 % |
| `PMUS2` | esfuerzo × 2 | VAL-01 y guarda, 09a, 09b y guarda | VAL-01 127 ms; VAL-03 obstructivo sigue tardío (+0,06 s, 20/20) |
| `PMUS05` | esfuerzo ÷ 2 | VAL-01 y guarda, 03 (validez y obstructivo: los esfuerzos de 2,5 no disparan en el obstructivo), 06, 08, 09b y guarda | VAL-01 79,6 ms; VAL-06 1,93 (z −2,08) |
| `RAMPA` | presurización en 300 ms | VAL-01 y guarda, 02, 08, 09b y guarda | VAL-02 31 % y 55 %; VAL-01 88 ms; VAL-03 obstructivo más tardío (+0,15 s) |
| `TRIGGER_DELAY_S` 0 | sin retardo de disparo | VAL-01 guarda, 02 | VAL-01 22,6 ms (antes de las guardas seguía «fallo esperado»); VAL-02 81 % a 300 ms; VAL-03 obstructivo +0,09 s |
| `TRIGGER_DELAY_S` 0,2 | retardo de disparo de 200 ms | VAL-01 guarda, 02, 08, 09b y guarda | VAL-01 232 ms; VAL-02 −7 % a 300 ms; VAL-03 obstructivo +0,13 s; VAL-08 PS 15 con 5 % z +3,75 |

**Comparaciones débiles** (su verde dice poco):

- **No las detecta ninguna perturbación**: VAL-05 (con DE
  de 5 y 3 esfuerzos/min, ±2 DE abarca de 0 a 19; con retardo de 200 ms, 8,3/min) y VAL-11 (R × 2 lo lleva a 91 y 241
  mL, C ÷ 2 a 12 y 32, siempre dentro de ±2 DE).
- **Poca discriminación**: VAL-03b sólo exige una τ inspiratoria ≥ ≈ 0,45 s. La única perturbación que lo cambia por su
  sentido es C ÷ 2 (−0,005 s), y el pulmón normal SC-01 ya es tardío en 14/20. R × 2 y esfuerzo ÷ 2 sólo lo tumban por
  la prueba de validez (esfuerzos sin disparo). Una guarda (+0,04 a +0,15 s) delata la deriva hacia un ciclado más
  tardío (presurización de 300 ms: +0,15 s).
- **No ven el disparo**: VAL-04…07 siguen dentro con retardo de disparo 0 y 200 ms (VAL-05 3,1 y 8,3/min; VAL-07 1,39 y
  2,27).
- **Media comparación débil**: la mitad SDRA de VAL-12 y la parte de la Rrs de VAL-14a no salen de ±2 DE sin tejido
  viscoelástico (z −1,62 y −1,92); las delatan la otra mitad y la τe(rs).
- VAL-12 no cambia con R × 2, como debe: ΔRrs es del tejido, no de la vía aérea.

## 5. Fuentes leídas y descartadas, y circularidad parcial

| Fuente | Por qué no entra |
| --- | --- |
| Thille 2009 (C04), Thille 2008 | Calibraron el lazo de presión y el disparo (`docs/03` §3.1) y el caso CC-06: serían el modelo comparado consigo mismo. |
| Pinède 2021 (C07) | Calibró la válvula espiratoria. |
| Telias 2020, Armaganidis, Ranieri | Usados en el diseño del esfuerzo o la mecánica. |
| Garnier 2015, «% de la curva ideal» 57–86 % | La definición de la métrica no está en el resumen. |
| Eissa 1991, Lourens 2000, Alberti 1995, Murata 2010, Kondili 2004 (EPOC) | El resumen no da cifras comparables. |
| Aerts 1999 | Cifras en grados de un índice gráfico, sin equivalente en el motor. |
| Brunner 1995 | Perros y simulador mecánico. |
| Yamada y Du 2000 | Es un modelo, no medidas. |
| Leung 1997, Parthasarathy 1998, Jubran 1995 | Sin cifra comparable con condiciones reproducibles. |
| Mancebo 2000 | P0.1 frente a PEEP: sin impulso químico, la P0.1 del motor no depende de la PEEP; la comparación sería trivial. |
| Nava 1995, Chiumello 2001 y 2003, Delgado 2017, Ferreira 2008, Richard 2002 (banco) | Soporte de base o rampa no traducibles a los ajustes del equipo, o sin cifra en el resumen. |

Entran, pero **no son del todo independientes**:

- **VAL-01 y VAL-02** vuelven a medir, frente a otros bancos (Garnier, Tassaux 2002), las dos magnitudes con que se
  calibró el lazo de presión frente a Thille 2009 (C04, SYN-05): el retardo inspiratorio (66 ms frente a < 70) y el PTP
  de 0,3 s (1,97 frente a 1,6). Que caigan cerca de lo publicado es en parte herencia de esa calibración.
- **VAL-04…07** usan el paciente de CC-08, que se diseñó con Tassaux 2005 como referencia (commit 1326449; docs/08:
  «1,26 → 0,25 s»). No se ajustó parámetro alguno para dar sus cifras, pero el caso se eligió para que el ciclado tardío
  se viera.
- **VAL-12, mitad sana**: el tejido sano del motor salió de D'Angelo 1989, otra cohorte de anestesiados.

Los textos completos de Garnier (BJA), Thille 2008 (Springer) y Lourens no se pudieron leer: todas las cifras salen de
los resúmenes de PubMed (efetch, 11-12-2026).

## 6. Lo que queda fuera y por qué (hipótesis), y lo corregido

Hipótesis, no comprobadas salvo donde se dice:

- **VAL-01, disparo más rápido que trece equipos reales** (*inferido*): el lazo de presión y el disparo se calibraron
  con el mejor equipo de Thille 2009 (< 70 ms; media de los trece, 94). Un retardo de válvula o de filtrado de 15–40 ms
  más lo pondría en el rango; con la mitad de esfuerzo (2,5–12,5 cmH₂O) o con rampa de 300 ms ya entra (§4).
- **VAL-09b, la PEEPi sube con soporte 15** (*medido* en el modelo): con ciclaje al 5 % la mitad de los esfuerzos no
  dispara, la frecuencia de máquina cae y los que disparan llegan tras una espiración larga, con menos PEEPi. Los
  pacientes de Chiumello no tenían, de media, tantos esfuerzos perdidos (el resumen no lo dice).
- **VAL-13, sin mínimo de la Rrs** (*inferido*): la vía aérea del paciente es lineal; el único término cV̇ es el del
  tubo, y el término a/V̇ del tejido es pequeño frente a él. Con el tubo la Rrs sube desde el primer flujo; sin él sólo
  baja. *Medido* en el banco BM-RF (`tests/bench/resistenciaFlujo.test.ts`), aislado del motor: un Rohrer del paciente
  de 0,6 a 1,5 cmH₂O·s²/L² (K1 = R − 0,5) pone un mínimo interior en ≈ 1 L/s, pero sólo sin el tubo y poco profundo
  (0,2 cmH₂O·s/L); con el tubo 7,5 (K2 6) no hay mínimo con ningún K2 del paciente. En los casos de EPOC cambiaría lo
  que ve el alumno un 0–3 % y no mejora VAL-03b ni VAL-09b. Se probó en el motor y no se incorporó: sumaba un
  parámetro y la distinción «K1 frente a R a 0,5 L/s» sin fidelidad visible, y el pase de VAL-13 sin tubo habría sido
  circular (el K2 sale de la ventana que deja el propio mínimo).
- **VAL-14c, la PEEP no uniforma el vaciamiento** (*medido*): la subida del final es la cola viscoelástica, que la PEEP
  no cambia, y la sigmoide hace caer la compliance efectiva de los primeros tramos con PEEP 15. Kondili la atribuye al
  cierre de vía aérea, que el motor no modela.

**VAL-03b, corregido en el protocolo** (*medido* en el banco BM-CO, `tests/bench/cicladoObstructivo.test.ts`, E-142).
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

**Corregido tras la revisión** (*medido*): la primera versión daba VAL-10 por fuera (PEEPi 0,54 y 1,68; z −1,90 y
−2,02) y lo atribuía a una τ espiratoria corta sin heterogeneidad. No se sostenía: el resumen da meseta 23 ± 4 y PEEP
total 13 ± 3, es decir una presión motriz de ≈ 10 y una Crs de ≈ 42, y CC-03 sin ajustar daba en ese protocolo meseta
27,6 y presión motriz 15 (Crs ≈ 28). Con la compliance ajustada a la meseta publicada (× 1,4), PEEPi 0,79 y 2,29 y
volumen atrapado 43 y 121 mL, dentro de ±2 DE. El «fuera» venía de una condición del estudio que no se reproducía.

## 7. Cómo se reproduce

- `npx vitest run tests/validacion`: 24 pruebas en verde y 4 fallos esperados (`it.fails`); entra también en
  `npm run check`.
- `VAL_INFORME=1 npx vitest run tests/validacion`: imprime las cifras del modelo de la tabla de §3.
- `VAL_SENSIBILIDAD=R2|C05|VISC0|PMUS2|PMUS05|RAMPA`: la tabla de §4. Las filas de `TRIGGER_DELAY_S` exigen editar
  `src/engine/trigger.ts` en una copia y deshacerlo: no se hace en una rama.
- Las oclusiones (VAL-12 a VAL-14) quitan el latido del paciente: el clínico promedia o descarta la oscilación
  cardiogénica, y una muestra suelta a 4 ms la lleva encima (con latido, una ΔRrs salía 0,70 en vez de ≈ 1,8). En
  VAL-10 el latido se queda y la meseta y la PEEP total se promedian sobre un ciclo cardíaco (0,75 s).
- Si la física cambia (sube `ENGINE_VERSION`), estas cifras se vuelven a medir y la tabla se actualiza a mano: no son
  hechos incrustados de `docs:facts`. Las guardas lo harán notar.
