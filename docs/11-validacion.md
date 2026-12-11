# Validación externa del motor frente a estudios publicados

Registro: E-141 en `src/profiles/adulto-referencia/evidence.json` (fuentes C24–C31). Pruebas: `tests/validacion/`
(`disparoCiclado.test.ts`, VAL-01…09; `mecanica.test.ts`, VAL-10…14; instrumentos en `banco.ts`). Cifras del modelo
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
modelo consigo mismo.

## 2. Política de tolerancia y marcas

- **Estudios con media ± DE**: z = (modelo − media)/DE. *Dentro* si |z| ≤ 1; *en el borde* si 1 < |z| ≤ 2; *fuera*
  si |z| > 2 o si el sentido del cambio entre condiciones es el contrario al publicado. La prueba exige |z| ≤ 2 y el
  sentido del estudio. ±2 DE es el intervalo en que cae la mayoría de los pacientes de un grupo así; el modelo es «un
  paciente verosímil», no la media.
- **Bancos con rango entre equipos**: *dentro* si la cifra del modelo cae en el rango publicado.
- **Una sola media sin DE** (Tantucci): factor 2 alrededor de la media, declarado como elección.
- **Lo que queda fuera no se afloja**: queda como `it.fails` con la cifra medida en el comentario. Si un día la física
  lo corrige, la prueba se pone en verde-inesperado y obliga a pasarla a `it`. Cada `it.fails` va precedido de una
  prueba de validez del banco («el banco mide…»), para que un fallo de medición no pase por el fallo esperado.
- **Columna «cifra»**: *O* = la cifra se lee tal cual en el resumen de PubMed y se compara con la misma magnitud; *P* =
  hay un paso de interpretación (definición distinta, condición no publicada elegida). Aquí O no es la O de
  `evidence.json` (observado en las fotografías P1–P3): en el registro, E-141 lleva D (cifras de los resúmenes) y P
  (condiciones elegidas).

## 3. Resultados

| VAL | Qué se mide | Condiciones en el modelo | Fuente | Publicado | Modelo | Error | Veredicto | Cifra | Comentario |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VAL-01 | Retardo inspiratorio en PSV (inicio del esfuerzo → Pva de vuelta a PEEP) | Banco de Tassaux: SC-01 (C 50, R 10), PS 10–25 × Pmus 5–25, medio seno de 1 s a 15/min, rampa 0, disparo por omisión; media de 20 condiciones | C24 Garnier 2015 (PMID 25735713) | 75–149 ms (13 ventiladores de UCI) | 61,6 ms (52–80) | −13,4 ms bajo el más rápido (−18 %) | **fuera** (`it.fails`) | P | Más rápido que cualquiera de los trece. Definición y condiciones de Tassaux, no las de Garnier (el resumen no las da). |
| VAL-02 | Presurización a 300 y 500 ms (% del ideal: ∫(Pva − PEEP)dt / (PS·t)) | Mismo banco | C25 Tassaux 2002 (PMID 12209273) | 35–75 % y 50–85 % (Galileo – Evita 4/Servo 300) | 66,9 % y 79,7 % | dentro del rango | dentro | P | La definición del «ideal» como área es la habitual; el resumen no la escribe. |
| VAL-03a | Ciclado precoz en el restrictivo | SC-21 (C 25, R 10), misma rejilla, ciclaje 25 %, 30 s por condición | C25 Tassaux 2002 | precoz con cada equipo | precoz en 20/20 (media −0,40 s) | — | dentro | O (cualitativo) | No lo cambia ninguna perturbación de §4: la prueba es poco exigente. |
| VAL-03b | Ciclado tardío en el obstructivo | SC-16 (C 60, Rinsp 15, Rexp 25, EFL), misma rejilla | C25 Tassaux 2002 | tardío con cada equipo | media −0,08 s; tardío en 3/20 | sentido contrario en 17/20 | **fuera** (`it.fails`) | O (cualitativo) | Sólo tardío con soporte alto y esfuerzo débil. |
| VAL-04 | Retraso del ciclado (ciclado − fin del esfuerzo neural) | CC-08 (EPOC: C 60, Rinsp 15, Rexp 25, tubo 7,5; Pmus 7 a 22/min, Ti 0,8 s), PS 12, ciclaje 10 y 70 % | C26 Tassaux 2005 (PMID 16109983) | 1,26 ± 0,72 s y 0,25 ± 0,18 s | 0,84 s y 0,04 s | z −0,59 y −1,16 | dentro / en el borde | P | Soporte de los pacientes no publicado (P). El resumen no define el retraso: se usa el fin neural. |
| VAL-05 | Esfuerzos sin disparo | Igual | C26 | 9 ± 5 y 2 ± 3 /min | 3,1 y 0 /min | z −1,18 y −0,67 | en el borde / dentro | O | Ninguna perturbación de §4 lo saca de ±2 DE: DE grandes. |
| VAL-06 | PEEP intrínseca dinámica (Pmus al empezar el flujo) | Igual | C26 | 6,5 ± 2,2 y 4,8 ± 1,9 cmH₂O | 4,5 y 2,7 | z −0,91 y −1,11 | dentro / en el borde | O | Medida sobre la Pmus verdadera, sin corregir la espiración activa. |
| VAL-07 | PTP de disparo (∫Pmus del inicio del esfuerzo al disparo) | Igual | C26 | 2,1 ± 0,7 y 0,9 ± 0,8 cmH₂O·s | 1,53 y 0,58 | z −0,82 y −0,40 | dentro | O | |
| VAL-08 | Retraso del ciclado (fin del flujo − mínimo de la Pes) | CC-08, PS 5 y 15, ciclaje 5 y 40 %, PEEP 5 | C27 Chiumello 2007 (PMID 17893630) | PS 5: 0,40 ± 0,20 → 0,29 ± 0,16 s; PS 15: 0,93 ± 0,50 → 0,52 ± 0,25 s | PS 5: 0,27 → 0,16; PS 15: 1,91 → 0,38 | z −0,63, −0,83; +1,96, −0,55 | dentro; PS 15 con 5 %, en el borde | O | Pes = V/Ccw − Pmus del modelo. PEEP 0 y 6 en el estudio, 5 aquí (P). |
| VAL-09 | PEEP intrínseca dinámica al pasar del 5 al 40 % | Igual | C27 | PS 5: 3,9 ± 1,8 → 3,1 ± 2,1; PS 15: 2,4 ± 2,0 → 1,7 ± 1,4 cmH₂O | PS 5: 2,17 → 2,01; PS 15: 3,09 → 3,67 | magnitudes con \|z\| ≤ 1,41; con PS 15 sube +0,58 en vez de bajar 0,7 | **fuera** (`it.fails`, sentido) | O | Con PS 15 y 5 %, 12,4 esfuerzos/min no disparan. |
| VAL-10 | PEEP intrínseca (oclusión teleespiratoria de 4 s, Pva media del último 0,75 s − PEEP externa) | CC-03 (SDRA: C 28, R 10, tubo 8, tejido de SDRA, sigmoide), VT 425 mL (6 mL/kg), I:E 1:2; FR 17 con PEEP 12 y FR 30 con PEEP 10 | C28 Richard 2002 (PMID 12185428) | 1,3 ± 0,4 y 3,9 ± 1,1 cmH₂O | 0,54 y 1,68 | z −1,90 y −2,02 (−58 % y −57 %) | **fuera** (`it.fails`) | P | I:E no publicada (P). El sentido sí: sube con la frecuencia. |
| VAL-11 | Volumen atrapado sobre el equilibrio a la PEEP externa | Igual | C28 | 70 ± 43 y 244 ± 127 mL | 22 y 65 mL | z −1,11 y −1,41 | en el borde | P | Verdad del modelo, no espiración prolongada. Un tercio de lo publicado en las dos frecuencias. |
| VAL-12 | ΔRrs = Rmax − Rmin por oclusión teleinspiratoria a flujo constante, PEEP 0 | CC-03 y CC-05 sin latido, VT 0,5 L a 0,5 y a 1 L/s | C29 Pesenti 1991 (PMID 2064114) | SDRA 3,08 ± 1,9; sanos anestesiados 1,66 ± 0,77 cmH₂O·s/L | 0,5 L/s: 3,56 y 1,80; 1 L/s: 1,88 y 0,91 | z +0,25, +0,19; −0,63, −0,98 | dentro | P | Flujo y VT no publicados (P). El tejido sano del motor salió de D'Angelo 1989, otra cohorte de anestesiados: la mitad sana no es del todo independiente. |
| VAL-13 | Flujo de inflado con la Rrs total mínima (Rrs = (Ppico − P2)/V̇, 0,5 L) | CC-08 sin latido, PEEP 5, 0,1–1,6 L/s; con el tubo del caso y sin él | C30 Tantucci 1991 (PMID 1859064) | mínimo a 1,28 L/s de media (tolerancia ×2: 0,64–2,56) | sin mínimo interior: con tubo sube 18,8 → 25,1 (mínimo en 0,1); sin tubo baja 18,2 → 15,5 (mínimo en 1,6) | — | **fuera** (`it.fails`) | O | La forma a/V̇ + b + cV̇ sólo aparece si se suma un término cV̇ del paciente, que el modelo no tiene. |
| VAL-14a | Subida del primer al último quinto del volumen espirado, PEEP 0: τe(rs) y Rrs | CC-03 sin latido, VT 0,55 L, FR 10, I:E 1:3; método de los cinco tramos (τ por regresión V/V̇, Ceff por la presión elástica estática, Rrs = τ/Ceff − tubo − rama espiratoria) | C31 Kondili 2002 (PMID 12030718) | +52 ± 31 % y +46 ± 36 % | +89 % y +74 % | z +1,18 y +0,77 | en el borde / dentro | O | La subida es del último tramo (Rrs 9,7 → 16,8), por la cola viscoelástica, no por cierre de vía aérea. |
| VAL-14b | Efecto de PEEP 15: Rrs del final y velocidad del vaciamiento | Igual con PEEP 15 | C31 | la PEEP baja la Rrs del final y vacía más deprisa | subida de la Rrs +74 → +20 %; τe(rs) menor en los cinco tramos | — | dentro | O (cualitativo) | La Rrs del último tramo casi no cambia (16,8 → 16,4): baja la subida porque suben los primeros. |
| VAL-14c | Vaciamiento «relativamente constante» con PEEP | Igual | C31 | más uniforme con PEEP | subida de la τe(rs) +89 % → +179 % | sentido contrario | **fuera** (`it.fails`) | O (cualitativo) | |

Resumen: de 14 comparaciones, 8 quedan dentro o en el borde en todo lo que comparan (VAL-02, 04, 05, 06, 07, 08, 11
y 12) y 6 tienen al menos una parte fuera (VAL-01, 03b, 09, 10, 13 y 14c).

## 4. Sensibilidad: cada comparación, al revés

`VAL_SENSIBILIDAD=<modo> npx vitest run tests/validacion` cambia una condición en todas las simulaciones a la vez
(`perturbar` en `banco.ts`). Una comparación que no cambia de veredicto con la condición cambiada no la está midiendo.
Cuenta como detectado tanto una prueba que se pone roja como un `it.fails` que se pone en verde (cambió el veredicto).

| Modo | Qué cambia | Detectan | Cifras |
| --- | --- | --- | --- |
| `R2` | resistencias del paciente × 2 | VAL-01, 03 (validez), 08, 09 (validez), 10, 13 (validez) | VAL-01 99 ms (entra en el rango); VAL-10 1,24 y 3,76 (entra: §6); VAL-08 con PS 5 y 5 % ningún esfuerzo dispara; VAL-13 a 1,6 L/s la presión toca Pmáx 100 |
| `C05` | compliance del paciente ÷ 2 (sigmoide y segunda unidad incluidas) | VAL-04, 06, 07, 09, 14 (validez) | VAL-07 0,32 (z −2,55); VAL-09 con PS 15 baja 2,29 → 1,70 (el sentido se arregla) |
| `VISC0` | sin tejido viscoelástico | VAL-08, 12, 14a | VAL-12 ΔRrs = 0; VAL-14 τe(rs) −17 % |
| `PMUS2` | esfuerzo × 2 | VAL-01 | 124 ms (entra en el rango) |
| `PMUS05` | esfuerzo ÷ 2 | VAL-01, 03 (validez), 06, 08, 09 | VAL-06 1,93 (z −2,08); VAL-08 PS 5 con 5 % 0,84 (z +2,19) |
| `RAMPA` | presurización en 300 ms | VAL-01, 02, 08, 09 | VAL-02 32 % y 55 % (bajo el rango a 300 ms); VAL-08 PS 15 con 5 % 2,65 (z +3,43) |

**No detecta ninguna perturbación**: VAL-05 (con DE de 5 y 3 esfuerzos/min, ±2 DE abarca de 0 a 19), VAL-11
(R × 2 lo lleva a 46 y 138 mL, C ÷ 2 a 6 y 13, siempre dentro de ±2 DE) y VAL-03a (el restrictivo cicla precoz con
cualquier cambio). Son comparaciones débiles: su verde dice poco. VAL-12 no cambia con R × 2, como debe: ΔRrs es del
tejido, no de la vía aérea.

## 5. Fuentes leídas y descartadas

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

Los textos completos de Garnier (BJA), Thille 2008 (Springer) y Lourens no se pudieron leer: todas las cifras salen de
los resúmenes de PubMed (efetch, 11-12-2026).

## 6. Lo que queda fuera y por qué (hipótesis)

Hipótesis, no comprobadas salvo donde se dice:

- **VAL-01, disparo más rápido que trece equipos reales** (*inferido*): el lazo de presión y el disparo se calibraron
  con el mejor equipo de Thille 2009 (< 70 ms; media de los trece, 94). Un retardo de válvula o de filtrado de 15–40 ms
  más lo pondría en el rango; con la mitad de esfuerzo (2,5–12,5 cmH₂O) o con rampa de 300 ms ya entra (§4).
- **VAL-03b, el obstructivo no cicla tarde** (*inferido*): con la τ inspiratoria de SC-16 (≈ 0,9 s) y el esfuerzo de
  medio seno de 1 s el flujo cae al 25 % del pico antes o justo al terminar el esfuerzo. El pulmón de dos compartimentos
  de Tassaux probablemente tenía una τ mayor (no publicada).
- **VAL-09, la PEEPi sube con soporte 15** (*medido* en el modelo): con ciclaje al 5 % la mitad de los esfuerzos no
  dispara, la frecuencia de máquina cae y los que disparan llegan tras una espiración larga, con menos PEEPi. Los
  pacientes de Chiumello no tenían, de media, tantos esfuerzos perdidos (el resumen no lo dice).
- **VAL-10, un tercio de la PEEPi de Richard** (*medido*: con R × 2, 1,24 y 3,76): el SDRA de CC-03 es un
  compartimento con τ espiratoria corta (≈ 0,36 s) y sin heterogeneidad de constantes de tiempo ni limitación al flujo.
  El resumen no da la resistencia de los pacientes; que doblarla encaje no prueba que fuera ésa la causa.
- **VAL-13, sin mínimo de la Rrs** (*inferido*): la vía aérea del paciente es lineal; el único término cV̇ es el del
  tubo, y el término a/V̇ del tejido es pequeño frente a él. Con el tubo la Rrs sube desde el primer flujo; sin él sólo
  baja. Haría falta un Rohrer del paciente del orden de 0,6 cmH₂O·s²/L² para que el mínimo cayera en 1,28 L/s.
- **VAL-14c, la PEEP no uniforma el vaciamiento** (*medido*): la subida del final es la cola viscoelástica, que la PEEP
  no cambia, y la sigmoide hace caer la compliance efectiva de los primeros tramos con PEEP 15. Kondili la atribuye al
  cierre de vía aérea, que el motor no modela.

## 7. Cómo se reproduce

- `npx vitest run tests/validacion`: 17 pruebas en verde y 6 fallos esperados (`it.fails`); entra también en
  `npm run check`.
- `VAL_INFORME=1 npx vitest run tests/validacion`: imprime las cifras del modelo de la tabla de §3.
- `VAL_SENSIBILIDAD=R2|C05|VISC0|PMUS2|PMUS05|RAMPA`: la tabla de §4.
- Las oclusiones (VAL-12 a VAL-14) quitan el latido del paciente: el clínico promedia o descarta la oscilación
  cardiogénica, y una muestra suelta a 4 ms la lleva encima (con latido, una ΔRrs salía 0,70 en vez de ≈ 1,8).
- Si la física cambia (sube `ENGINE_VERSION`), estas cifras se vuelven a medir y la tabla se actualiza a mano: no son
  hechos incrustados de `docs:facts`.
