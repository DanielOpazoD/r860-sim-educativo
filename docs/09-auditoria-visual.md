# Auditoría visual frente a las pantallas del equipo (13-10-2026)

**Qué se comparó.** La pantalla del simulador, capturada a 1280×860 en SC-13 (A/C PC, vista de curvas) y SC-22 (A/C VC con fuga), frente a dos referencias del CARESCAPE R860:

- **Las pantallas del manual de referencia** (URM SW10 2065490-001 Rev F, R21). Son capturas de 1024×768 incrustadas en el PDF: vistas Basic, Basic Waveform y Advanced Waveform (3-12 y 3-13). No se copian aquí porque son imágenes de GE.
- **Las transcripciones de las fotografías P1 y P3** que ya están en el repositorio (fixtures visuales, `docs/capturas/vis-01-p1-fixture-desktop-1440.png` y `vis-02-p3-fixture-desktop-1440.png`).

Las fotografías originales (IMG_0278, IMG_0284 e IMG_0297) no estaban en este equipo durante la auditoría. Lo que depende de ellas queda pendiente (al final).

Capturas propias: `docs/capturas/aud-01-pc-sc13-curvas.png` y `docs/capturas/aud-02-fuga-sc22-volumen.png`.

## Lo que coincide

| Elemento | Equipo (manual y P1/P3) | Simulador |
| --- | --- | --- |
| Fila superior | Menú, tipo de paciente, banda de alarmas con «Config. de alarmas», teclas favoritas configurables | Igual; favoritas ↑O₂, Bloqueo insp, Bloqueo esp, Resp manual |
| Vista de curvas | Pva, flujo y volumen apilados a la izquierda, con su unidad arriba a la derecha | Igual |
| Valores medidos | Dos columnas: rótulo arriba, número grande y unidad debajo | Igual |
| Barra de presión | Escala 0–60, línea de Pmáx en rojo, Ppico y PEEP rotuladas, VTesp y FiO₂ al pie | Igual; el pie sigue a P1 (VTesp grande, FiO₂ abajo) |
| Vista básica | Seis casillas grandes (FiO₂, PEEPe, Ppico, VMesp, VT, FR) | Alternador de 6 casillas grandes, como en P3 |
| Fila inferior | Modo actual, ajustes del modo, EN ESPERA y conexión | Igual |
| Curva de volumen con fuga | Datos que recibe el ventilador (9-8): con fuga la rama espiratoria no vuelve a cero | Igual desde el bloque H (`aud-02`): termina en VTi − VTe y se reinicia |

## Diferencias deliberadas, ya documentadas

| Diferencia | Equipo | Simulador | Por qué |
| --- | --- | --- | --- |
| Límites de alarma junto a cada valor | Opcional: la casilla «Alarm Limits» de la configuración de alarmas los muestra u oculta (URM 8-6; las pantallas del manual la tienen activada) | Ocultos; se ajustan en «Config. de alarmas» | Decisión docente (docs/02, «Pantalla única y monitor más limpio»), equivalente a esa casilla desactivada |
| Colores de las curvas | Configurables en el equipo: blanco, verde, rojo, amarillo o azul (URM 23-6) | Los de la transcripción de P1 | El manual no fija un color: no hay discrepancia |
| Rótulos | Inglés en el manual | Español, como en las fotografías P1 y P3 del equipo localizado (E-025) | Observado (O) |

## Resuelto: la banda de alarmas en reposo vuelve al verde

El manual (en las tres vistas) y la transcripción de P1 muestran la banda **verde** con «No Alarms» / «Sin alarmas» cuando no hay alarmas. Desde la ronda v0.5.2 el simulador la mostraba del azul del monitor, por contraste (3,22:1 el título y 2,74:1 el subtítulo sobre el verde claro de entonces). Tras esta auditoría vuelve al verde, con un tono más profundo y texto blanco que cumple el mínimo AA (CTR-01, que ahora también exige que el reposo sea verde). Desde la pasada de paleta (abajo) es el verde amarillento de las capturas, #2b6f1a → #36832a: 6,2:1 y 4,7:1.

## Paleta y acabado del equipo (13-10-2026)

Las capturas del manual son la imagen que genera el propio equipo, sin cámara de por medio, así que sus colores se pueden medir. Se midieron en las vistas Basic, Basic Waveform, Advanced Waveform, Flow-Volume y en la de alarma de VTesp bajo (3-12 a 3-14 y 8-8) y la pantalla se ajustó a ellas (E-118, D). Capturas propias: `docs/capturas/aud-04-paleta-curvas.png`, `aud-05-paleta-alarma.png` y `aud-06-paleta-bucles.png`.

| Elemento | Equipo (medido en las capturas) | Antes | Ahora |
| --- | --- | --- | --- |
| Fondo de la pantalla | Azul pizarra: #15395b en los bordes, #2b3f58 en el área de datos, #455974 hacia el centro | Azul saturado #004eaf → #0053b5 | Degradado radial #3b4f68 → #2c405a → #1b3350 |
| Teclas de arriba y de ajustes | Grafito, #1e222b a #303440, rótulo blanco | Azul con rótulo celeste | Grafito con rótulo blanco; «Modo actual», más oscura |
| Fila de vistas | Banda casi negra (#040c19 a #0d1321), botones redondos grises, el activo con halo cian | Azul | Igual que el equipo |
| Columna numérica | Rótulo y cifra blancos en negrita, unidad gris | Rótulo celeste, cifra de peso medio | Rótulo y cifra blancos en negrita (700), unidad #d6dee8 |
| Curvas | Trazo blanco; relleno de presión amarillo (Basic Waveform) o azul (Advanced), flujo verde, volumen blanco | Trazos celestes, flujo y volumen celestes | Trazo blanco; presión amarilla (como en P1), flujo verde, volumen blanco |
| Bucle flujo-volumen | Relleno verde | Trazo turquesa | Relleno verde y trazo blanco |
| Barra de presión | Panel redondeado algo más claro; tubo negro con relleno verde, marcas cian, Pmáx roja, Ppico y PEEP blancas; VTesp y FiO₂ en dos columnas | Tubo azul con relleno turquesa, Pva numérica arriba | Igual que el equipo, con «Pva» y su unidad arriba |
| Valor en alarma | Borde del color de la prioridad alrededor de la cifra y sus límites (8-7, captura 8-8) | Bloque ámbar sólido con número negro | Borde ámbar (media) o rojo (alta), cifra blanca |
| Banda sin alarmas | Verde amarillento #3c9225 | Verde azulado | Verde amarillento algo más profundo, por contraste |
| Banda con alarma | Título pequeño arriba («Alarms ①») y el mensaje debajo, en grande (8-8) | Prioridad y mensaje en una línea de 14 px | «Prioridad alta» pequeña arriba y el mensaje en 20 px debajo; el texto accesible no cambia |
| Ventanas del equipo (modos, límites, menús) | Grafito: panel gris oscuro, cajas de valor más claras, cabecera y pie más claros (configuración de alarmas, 8-6) | Azul saturado | Grafito (#2c2f36, cajas #3a3e46, cabecera #3d424b) |

Los contrastes se recalcularon sobre el extremo más claro del nuevo fondo (#3b4f68): las cifras pequeñas de la columna numérica superan 6:1, el texto de ejes 6,5:1 y los bordes de alarma 3:1 (CTR-02, CTR-03 y CTR-05). La tipografía sigue siendo Arial: el equipo usa una sans humanista en negrita que no se distribuye con el navegador.

## «Fuga %» vuelve a la columna numérica (13-10-2026)

La foto P1 (E-025, O) y las pantallas del manual (Advanced Waveform y Flow-Volume: «Leak % 5») muestran la fuga como una línea centrada sobre el grupo de VMesp y FR. La interfaz la tuvo hasta v0.1 y se perdió al pasar a la de R860 Lab en v0.2: la medición siguió en la tabla, pero no en el monitor. Vuelve en su sitio, en enteros (`aud-07-fuga.png`). Desde el 24-12-2026 descuenta lo que se queda en el pulmón y junta seis respiraciones. Antes comparaba VTinsp con VTesp en la última, y un pulmón que se llena parecía una fuga: CC-06, sin ninguna, saltaba entre 0 y 53 %, y subir 15 cmH₂O la PEEP en CC-04 daba un 100 % en una respiración y un 34 % en la siguiente. Medido con el motor: 0 en todos los escenarios sin fuga, también al subir 10 la PEEP, al pasar a CPAP/PS y al volver de la espera; con fuga, la cifra es el gas que escapa en esas seis respiraciones. La tabla de mediciones da el mismo dato con un decimal. Cuántas respiraciones junta el equipo no consta (P, E-088). En la vista de seis casillas no aparece, y en móvil va al pie de la rejilla para no dejar una fila a medias.

## Medición de bloqueo sin resultado: X roja (13-10-2026)

El manual (7-7) dice que, si el bloqueo no da Pplat o Cstat, «a red X will display indicating a failure». La ventana de bloqueo mostraba el mismo guion que antes de medir. Ahora una medición terminada sin resultado pone una ✕ roja en su casilla (≥ 3:1 sobre la ventana), con el nombre accesible «Medición no disponible»; el motivo sigue en la línea de estado (E-113).

## La espera, tostada como en el equipo (13-10-2026)

El manual describe la espera así: «the Standby quick key and the patient status (airway pressure) bar are colored tan» (3-6, figura 3-4). El simulador la tapaba entera con un beige verdoso, barra de presión incluida, con un botón verde y la tecla en oliva. Ahora (E-120, `aud-08-espera.png`):

- Un panel tostado (#e7dab8, medido en la figura) cubre sólo el área de datos.
- La barra de presión queda a la vista en su propio panel tostado, con el tubo vacío y sin marcas.
- La tecla EN ESPERA se vuelve tostada con rótulo oscuro.
- El botón de iniciar es naranja.
- Las teclas de procedimiento quedan grises e inactivas.

Los textos oscuros sobre el tostado cumplen 4,5:1.

## Curvas grandes (22-12-2026)

La réplica del equipo reparte la pantalla como el equipo: curvas, trece cifras, barra de presión, vistas, teclas y marco. En un portátil eso deja poco para lo que se viene a mirar. Medido en la app con el motor 0.9.5, en la pestaña Paciente:

| | Equipo completo | Curvas grandes |
| --- | --- | --- |
| Curvas a 1366 × 768 (% de la ventana) | 13,8 % | 36,5 % |
| Con el panel oculto | sin cambio | 52,4 % |
| Curvas a 800 × 1000 (tableta) | 2 % antes, 15,6 % ahora | 39,5 % |
| Controles a la vista a 1366 × 768 | 81 antes | 49, y 39 desde el 23-12-2026 (30 y 26 con el panel oculto) |

- **Criterio.** La vista de curvas no imita una pantalla del equipo (P: presentación docente). Usa sus mismos colores, letras, bandas y teclas, y no dice nada que el equipo no mida. La réplica no cambia y sigue siendo la que se compara con el manual y las fotografías.
- **La curva manda sobre el texto.** Los rótulos pequeños llevan un fondo del color de la pantalla cuando caen sobre el relleno, y nunca donde pasa la traza (`cajaVelo`). «PEEP» se escribía debajo del relleno y no se leía; ahora va encima, y baja al otro lado de su línea si la traza lo cruza.
- **Un control por parámetro (23-12-2026).** El panel Paciente enseñaba cuatro maneras de mover cada valor (−, +, casilla y deslizador). Ahora se lee el valor y se mueve el deslizador; el resto aparece al llegar a la fila. También salen de la vista las teclas que repetían otra: «En espera» (Menú), «Config. de alarmas» (la banda) y silenciar cuando nada suena.
- **La cifra de antes, del color de la curva de antes** (`--mon-antes`, sobre el azul pizarra). Sólo la dice la cifra que cambió.
- **Medir no tapa.** Con la ventana de bloqueo abierta la columna de cifras se ensancha y las curvas se estrechan (26 % de la ventana), en vez de quedar debajo.
- **Entre 701 y 1020 px** el monitor se quedaba en 280 px de ancho, porque una regla posterior deshacía el apilado. Ahora va a todo lo ancho, con el panel debajo y el espacio educativo después del panel.

## Teléfono y tableta (24-12-2026)

Medido en la app con el motor 0.9.11, en Chromium con emulación táctil (sin comprobar en un aparato: el teclado en pantalla):

| | Antes | Ahora |
| --- | --- | --- |
| Teclas de ajuste a la vista a 390 × 844 y a 360 × 740 | 6 y 0 de 9 | 9 y 9 |
| Curvas que tapa la ventana de ajuste | 83 % y 85 % | 0 % |
| Curvas que tapa «Personalizar vista» a 390 × 844 | 87 % | 14 % (Pva y Flujo enteras) |
| Nombre, unidad y tecla a 390 px (px en pantalla) | 7,2, 6,0 y 6,6 | 10,8, 9,6 y 9 |
| Letra de las curvas a 390 px | 6,0–7,2 | 9–11 |
| «Tendencias» | cortada en x = 378 de 573 | entera |
| Botones de ajuste y bloqueo en tableta de 1024 px | 12–33 px | 44 px |
| «Iniciar ventilación» a 390 px (alto) | 23 px | 44 px |
| Curvas que tapa la ventana de bloqueo a 390 × 664 | 38 % | 9 % |
| Grupos y estado de «Tabla», y unidades de «Datos», a 390 px | 6,0–7,2 | 10 |
| Sitio de cada tecla de vista en tableta de 1024 px (ancho) | 28 px | 44 px |

- **Seis cifras, las de «Curvas grandes»**: Ppico, Pplat y ΔP arriba; VTesp, VMesp y FR debajo. La FiO₂ y la PEEP ya están en sus teclas. Otra cifra aparece mientras alarma, y la fuga, si la hay. Las trece siguen en «Personalizar vista», y la elección se recuerda.
- **La ventana de ajuste, abajo**, como la de bloqueo. Al abrirla con el dedo no se enfoca el campo, que sacaría el teclado: se toca si se quiere escribir.
- **La letra crece sin cambiar el equipo.** El monitor del teléfono redefine los cinco pasos pequeños de `--mon-fs-*`, y sus lienzos se dibujan en menos píxeles lógicos para la misma caja (`LIENZOS` en `views.ts`). La captura PNG se dibuja siempre al tamaño del equipo, con sus curvas, desde cualquier vista (desde «Datos» salían aplastadas).
- **En tableta las ventanas no cambian de sitio**: siguen dentro del monitor escalado y sus botones se miden con su escala (`--escala`).
- **Una sola regla de sitio para los rótulos** (`src/render/rotulos.ts`): el primer hueco que cabe, no pisa otro nombre ni un punto y no tacha la curva; si no hay, el primero que sólo la cruza; encima de otro, nunca. Lo que no encuentra sitio deja sólo su punto, su corchete o su línea; el punto de una lectura, únicamente arriba, que dentro de la curva parecería una medida de presión. Los corchetes tampoco pasan por encima de un nombre si pueden evitarlo: antes se callan uno de los suyos. Eligen por este orden: los cambios de modo y de paciente; «Ppico», «Pplat» y «PEEPtot», que se reparten a la vez y en el orden de su presión (de una en una, la primera quitaba a la siguiente el sitio bueno); las lecturas en vivo, en la franja del título o arriba del panel; la cuenta de la meseta; «PEEP», a lo largo de su línea; las fases, que van después de la cuenta y por eso nunca mueven los corchetes de lado, se escriben sólo donde quedan limpias y, «Fin esp.», sólo dentro de la espiración que termina: a la derecha de su línea nombraría la respiración siguiente; y las letras A y B de los cursores. «Antes · Después» va también en la franja del título; con la cinta de «Curvas congeladas» ahí, baja al panel y les deja su sitio a la cuenta de la meseta y a «Ppico» y «Pplat». Las guías de los corchetes se interrumpen en los nombres que encuentran, salvo las letras A y B de los cursores, que se colocan después. La letra de un cursor no se escribe sobre la línea del otro.

  Medido volviendo a dibujar las mismas señales con el código de antes y con el de ahora: 34 escenarios, ventanas de 12 y 24 s, sin bloqueo, tras el inspiratorio y tras los dos, con y sin Pes/PL (24 354 cuadros en el teléfono y otros tantos en el ordenador; 12 177 en «Curvas grandes»):

| Cuadros con… | Teléfono | Ordenador | «Curvas grandes» |
| --- | --- | --- | --- |
| un nombre escrito sobre otro | 2 066 → 0 | 2 066 → 0 | 291 → 0 |
| un nombre sobre el punto de otro | 558 → 0 | 558 → 0 | 160 → 0 |
| «R·Q» en el tramo de ΔP | 385 → 0 | 385 → 0 | 373 → 0 |
| «Ppico» cruzada por la curva | 1 770 → 1 227 | 1 770 → 158 | 735 → 0 |
| «Pplat» cruzada por la curva | 1 362 → 275 | 1 362 → 5 | 785 → 0 |
| «PEEPtot» cruzada por la curva | 2 836 → 196 | 2 836 → 2 | 1 413 → 0 |
| «PEEP» cruzada por la curva | 1 217 → 1 659 | 1 217 → 0 | 276 → 0 |

  Con las curvas congeladas, los dos cursores y «Comparar», los solapes en 10 578 cuadros bajan de 13 594 a 0 en el teléfono (con la cinta ocupando la franja del título) y de 13 501 a 0 en el ordenador. El precio, en el teléfono: la fila de la presión, con su título, mide 91 px a 390 px de ancho, y 68 con Pes/PL: no siempre cabe todo, sobre todo con 24 s y los dos bloqueos. El corchete de «R·Q» se queda sin nombre en 55 de los 5 568 cuadros con la cuenta a la vista y el de «ΔP» en 9 (ninguno en el ordenador); congeladas y comparando, en 39 y 7 de 1 124. La ΔP sigue en la columna de cifras; la R·Q se obtiene restando la Pplat de la Ppico.

- **La meseta anotada, con la cifra sola si no hay ancho**: «R·Q 5.0» y «ΔP 10.1» en vez de la resta entera, que en el teléfono salía cortada por los bordes. Los nombres de fase («Inicio», «Ciclado», «Fin esp.») buscan sitio alrededor de ella, y «PEEPe» se calla donde no cabe limpia: la línea de PEEP ya lleva nombre. La PEEPtot, que es la cifra que se fue a buscar con el bloqueo espiratorio, se escribe aunque cruce la curva, si cabe en el panel.
- **Con la hoja del panel, la ventana de bloqueo o la de ajuste abiertas, la página se desplaza hasta el final del equipo**: el eje de tiempo y las teclas de ajuste ya no quedan detrás de ellas, los avisos salen encima y la ventana de ajuste se abre sobre la del bloqueo. En tableta, con las teclas de 44 px, la del bloqueo tapa la de FR.
- **Con el teclado abierto**, «Modo y ajustes» sube hasta el borde de arriba: a 390 × 664 y con 336 px de teclado, los campos tienen 190 px y no 113, y el que se escribe sigue a la vista. La ayuda de cada campo ocupa el ancho de la ventana, también en «Límites de alarma»: la de la columna derecha se cortaba 54 px, y la de un mínimo, otros tantos por la izquierda. Comprobado en Chromium y en el motor de Safari (WebKit), donde queda a 4 px o menos de su fila.
- **Durante el bloqueo, ▶ no se mueve y «Cancelar» sale en el sitio del tiempo**: con «Cancelar» bajo el dedo, un doble toque pedía el bloqueo y lo anulaba.

## Una barra y menos cosas (23-12-2026)

Había dos barras: la de arriba y otra bajo el equipo. Ahora hay una, y su sitio es para las curvas. No se añade ninguna función; medido en la app (SC-13, Curvas grandes):

| | Antes | Después |
| --- | --- | --- |
| Curvas a 1366 × 768 con el panel (% de la ventana) | 36,5 % | 39,5 % |
| Con el panel oculto | 52,4 % | 56,6 % |
| Tableta en vertical, 820 × 1180 | 34,4 % | 64,6 % |
| Alto de la cifra medida a 1366 × 768 | 31 px | 41 px |
| Controles a la vista a 1366 × 768 | 39 | 39 |

- **«Personalizar vista» sin pestañas.** Eran tres para nueve ajustes y un velo tapaba justo lo que se estaba ajustando. Ahora es una hoja pequeña bajo su botón: cada opción en una línea y la curva a la vista, cambiando.
- **La banda «Sin alarmas» de Curvas grandes deja de ser verde**: cuando no pasa nada, no pide atención. Queda el punto verde y el texto; al sonar, la banda vuelve a su color. El equipo completo conserva la verde del manual.
- **La cifra manda.** En Curvas grandes el nombre y la unidad comparten línea y el número crece; igual en las teclas de los ajustes.
- **Lista de casos sin cajas**: los once a la vista a 900 px de alto.
- **Los rótulos de la curva**: la lectura en vivo busca una línea libre y su punto baja con ella; las fases (inicio, ciclado, fin) ceden el sitio a lo que se lee; «Fin esp.» va dentro de la espiración que termina, y ninguno se escribe a medias sobre el hueco del barrido, fuera del borde ni encima de la marca de PEEP. La leyenda «Antes · Después» no se mueve de su esquina: los demás rótulos bajan una línea o, si es «Inicio», se omite (cambió con «Teléfono y tableta», arriba).
- **Datos grandes**: el eje de tiempo salía cortado, porque el lienzo medía 491 y su hueco 488. Ahora mide lo que el hueco.

## Pendiente con las fotografías originales

- Comprobar con P1–P3 los colores de las curvas y del relleno que tenía configurados ese equipo (el manual deja elegirlos) y la tipografía.
- Comprobar el área de mensajes de la izquierda de la fila de vistas. El manual muestra ahí avisos técnicos («Calibration required»); el simulador muestra la fase de la respiración.
- Revisar con P2 el acercamiento del mando y del rótulo CARESCAPE R860.
