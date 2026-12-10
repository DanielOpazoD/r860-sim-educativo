# Fisiología de las curvas: qué debe verse y por qué

Documento de referencia para clínicos e ingenieros que usan o auditan el simulador. Explica qué forma deben tener las curvas de presión, flujo y volumen en A/C VC, A/C PC y CPAP/PS según la mecánica que el motor implementa, y enlaza cada afirmación con la prueba automática que la comprueba. Es física de un modelo, no de un paciente: el simulador no contiene datos de pacientes reales.

Convención de marcas (la misma de `02-diferencias-frente-al-dossier.md`): **D** documentado por una fuente (manual, ficha o bibliografía citada), **O** observado en las fotografías P1/P3, **P** plausible o supuesto por diseño del simulador, **U** desconocido.

Unidades en todo el documento: presión en cmH₂O, volumen en L (la interfaz muestra mL), flujo en L/s (la interfaz muestra L/min), resistencia en cmH₂O·s/L, distensibilidad en L/cmH₂O (la interfaz muestra mL/cmH₂O), tiempo en s.

## 1. Ecuación de movimiento y modelo

El motor (`src/engine/patient.ts`) parte del modelo lineal de un compartimento, que sigue siendo el comportamiento por omisión. Sobre él se añaden, sólo si el paciente los declara, la relajación viscoelástica, la curva sigmoidea, la resistencia de Rohrer, la limitación al flujo, el calibre dependiente del volumen y una segunda unidad alveolar en paralelo (§8):

    Pva + Pmus = P0 + V/C + R(Q)·Q        Q = dV/dt        R(Q) = R1 + R2·|Q|

- **Pva** es la presión de vía aérea que impone o mide el ventilador; **Pmus** el esfuerzo muscular (positivo cuando favorece la entrada de gas); **P0** la presión de relajación (0 en todos los escenarios); **V** el volumen absoluto sobre el volumen de relajación (no se reinicia al cambiar PEEP ni al empezar una maniobra); **C** la distensibilidad del sistema respiratorio; **R1** la resistencia lineal, distinta en inspiración (`rInsp`) y espiración (`rExp`) según el signo del flujo; **R2** un término cuadrático opcional (0 en el banco y en los escenarios de lección; los casos clínicos llevan el de su tubo, ver §8).
- La forma bibliográfica equivalente es Pvent + Pmus = E·V + R·Q con E = 1/C (D: Mireles-Cabodevila y Chatburn 2025; Chatburn 2026).
- Dos formas de operar el mismo modelo: **fuente de flujo** (el ventilador impone Q y la presión resulta: `pawForFlow`) y **fuente de presión** (el ventilador impone Pva y el flujo resulta: `flowForPaw`, integrado con RK2/Heun y sub-pasos de 0,2·τ). VC usa la primera durante la inspiración; PC, la espiración y las fases limitadas por presión usan la segunda.

**Constante de tiempo.** Con presión constante, volumen y flujo siguen exponenciales con τ = R·C. La fracción del cambio total completada tras n constantes de tiempo es 1 − e^(−n):

| Tiempo | 1 τ | 2 τ | 3 τ | 4 τ | 5 τ |
| --- | --- | --- | --- | --- | --- |
| Completado | 63,2 % | 86,5 % | 95,0 % | 98,2 % | 99,3 % |

Se acepta que 3–5 τ bastan para una inspiración o espiración «completa» (D: Mireles-Cabodevila y Chatburn 2025 cita ~3 τ ≈ 95 % de la espiración; Chatburn 2026). En el banco de referencia (C 0,05 L/cmH₂O, R 10) τ = 0,5 s; con la rama espiratoria del equipo (3 cmH₂O·s/L por omisión) la τ espiratoria es (Rexp + R_rama)·C = 0,65 s, la que muestran el panel docente y el monitor (§5).

El panel docente añade, bajo la mini-curva de Pmus, un bucle **presión · volumen del pulmón** que el monitor no ofrece: dibuja el bucle Pva·V del ciclo y, superpuesta en violeta, la presión total (Pva+Pmus)·V — la presión que realmente distiende pulmón y vía aérea (Paw + Pmus = Pel + R·Q). El área entre ambos bucles es el trabajo que aporta el paciente; con Pmus ≈ 0 sólo queda el bucle de Pva, idéntico al que vería el equipo.

**Energía y potencia mecánica.** En cada inspiración el ventilador entrega al sistema respiratorio la energía ∫ Pva·dV (el área bajo la curva presión-volumen, con 1 cmH₂O·L = 0,098 J); la potencia mecánica es esa energía por la frecuencia (D: Gattinoni et al. 2016). El motor integra el área en cada sub-paso (`energyInspJ` en el registro de la respiración) y publica `mechPower` sobre la misma ventana que FR y VMesp. Para el pulmón lineal pasivo con flujo constante tiene solución cerrada, E = PEEP·VT + R·Q·VT + VT²/(2C), que es exactamente la fórmula de Gattinoni 0,098·FR·VT·[Ppico − ½(Pplat − PEEP)]: en el banco de referencia, 2,5 + 2,5 + 2,5 = 7,5 cmH₂O·L por respiración, 11,0 J/min. En PC con presión constante es (PEEP + Pinsp)·VT. En soporte de presión sólo cuenta lo que pone el ventilador: el trabajo del paciente (Pmus) no entra en Pva.

**Banco de referencia** (SC-01, `tests/helpers.ts`): C 50 mL/cmH₂O, Rinsp = Rexp = 10, PEEP 5, VT 500 mL, FR 15, I:E 1:3 → ciclo 4 s, Tinsp 1 s, Tesp 3 s, flujo 0,5 L/s (30 L/min), sin pausa, sin esfuerzo. Todos los números de este documento salen de ahí salvo indicación.

## 2. A/C VC: fuente de flujo constante

En VC el controlador (`inspFlow`) impone un flujo cuadrado Q = VT/Tflow, donde Tflow = Tinsp·(1 − pausa) (`deriveVcTiming`, P: familia «I:E, control de flujo apagado», D ficha 2014). Presión y volumen son las variables dependientes.

### 2.1 Forma esperada de cada curva (paciente pasivo)

| Curva | Inspiración (flujo) | Pausa (si está programada) | Espiración |
| --- | --- | --- | --- |
| **Pva** | Escalón inicial de R·Q sobre PEEP (5 cmH₂O en el banco) seguido de una rampa lineal de pendiente Q/C hasta Ppico | Cae de golpe en R·Q y queda plana en Pplat = PEEP + VT/C (el motor sólo publica Pplat de ciclo con pausa ≥ 0,1 s y meseta estable ≤ 0,5 cmH₂O; sin pausa muestra `---`, P) | Pva = PEEP (fuente de presión) |
| **Flujo** | Cuadrado constante (+0,5 L/s) | Cero | Negativo, decaimiento exponencial Q(t) = −(V_exceso/τ_exp)·e^(−t/τ_exp), con τ_exp = (Rexp + R_rama)·C; vuelve a cero antes del siguiente ciclo si Tesp ≥ 3–4 τ_exp |
| **Volumen** | Rampa lineal hasta VT | Plana | Exponencial hacia el volumen de equilibrio C·(PEEP − P0) |

Relaciones analíticas comprobadas en el banco:

- Ppico = PEEP + R·Q + VT/C = 5 + 10·0,5 + 0,5/0,05 = **20 cmH₂O**.
- Pplat (bloqueo inspiratorio) = PEEP + VT/C = **15 cmH₂O**; la diferencia Ppico − Pplat = R·Q = 5 aísla la carga resistiva, y Pplat − PEEP = VT/C aísla la elástica (D: Mellema 2013, Mireles-Cabodevila y Chatburn 2025).
- Cstat = VT/(Pplat − PEEPe) = 0,5/10 = **50 mL/cmH₂O**; R = (Ppico − Pplat)/Q = 5/0,5 = **10**.
- Espiración: Tesp 3 s = 6 τ_exp, por lo que el flujo espiratorio llega prácticamente a cero (residuo e⁻⁶ ≈ 0,25 %) y VTe = 500 mL.

Descripción cualitativa D (Mellema 2013): con flujo constante la presión tiene un escalón seguido de una subida casi lineal; el bloqueo inspiratorio produce la caída de PIP a Pplat y una meseta en la curva de volumen.

### 2.2 Efecto de cada parámetro en VC (paciente pasivo)

| Cambio | Pva | Flujo | Volumen | Por qué |
| --- | --- | --- | --- | --- |
| ↑ VT | ↑ Ppico y ↑ Pplat en ΔVT/C; con Tinsp fijo también ↑ R·Q | ↑ meseta del flujo (Q = VT/Tflow) | ↑ amplitud | Más volumen elástico y más flujo para entregarlo en el mismo tiempo |
| ↑ FR (I:E fijo) | Sin cambio de Ppico si Tinsp cambia poco; si Tesp < 3 τ_exp aparece PEEPi y ↑ Pplat | ↑ Q (Tinsp más corto); flujo espiratorio no llega a cero | Vaciamiento incompleto: la base de V sube | Tinsp = Tciclo·I:E/(1+I:E) se acorta; Tesp también |
| ↑ I:E hacia 1:1 (FR fija) | ↓ R·Q (Q menor), Pplat igual | ↓ meseta de flujo; Tesp más corto → riesgo de atrapamiento | Igual VT | Más Tinsp para el mismo VT |
| ↑ pausa % | ↑ Ppico (Q sube porque Tflow = Tinsp·(1 − pausa)), Pplat visible y sin cambio | ↑ Q y tramo de flujo cero | Igual VT, meseta más larga | El VT se entrega en menos tiempo |
| ↑ PEEP | Toda la curva se desplaza: Ppico y Pplat suben en ΔPEEP; V absoluto sube a C·ΔPEEP en unas 3–4 τ | Sin cambio en inspiración; transitorio de entrada hasta el nuevo equilibrio | Base absoluta más alta; VTe transitoriamente < VT | El volumen se conserva en el instante del cambio (no se suma PEEP dos veces) |
| ↓ C | ↑ Ppico y ↑ Pplat en la misma cantidad (VT/C); rampa más empinada | Sin cambio | Sin cambio | Sólo cambia la carga elástica; Ppico − Pplat se conserva |
| ↑ Rinsp | ↑ Ppico en Q·ΔR; Pplat sin cambio | Sin cambio mientras no se alcance Plimit | Sin cambio | Sólo cambia la carga resistiva |
| ↑ Rexp | Sin cambio directo; si τ_exp = (Rexp + R_rama)·C supera Tesp/3 aparece PEEPi y ↑ Pplat | Flujo espiratorio más lento, pico menor, no vuelve a cero | Vaciamiento incompleto | La espiración es pasiva y la gobierna τ_exp |
| Esfuerzo (Pmus > 0) | Concavidad hacia abajo en la rampa de presión (Pva = Pel + R·Q − Pmus); en pausa o bloqueo la meseta es inestable y se invalida | Sin cambio (el ventilador impone Q); durante la espiración, un esfuerzo que genere flujo ≥ trigger dispara una respiración asistida (tras 0,25 s refractarios, P) | Sin cambio en VC | En fuente de flujo el esfuerzo se resta de la presión, no se suma al volumen |

### 2.3 Plimit y Pmáx: dos respuestas distintas

- **Plimit** (D JB72469XX; guía JB79437XX): al alcanzarlo, el controlador pasa a `inspLimited`, una fuente de presión a Plimit con válvula de un solo sentido (Q ≥ 0). El flujo deja de ser constante y decae exponencialmente con τ = Rinsp·C; la inspiración dura el Tinsp programado (ciclado por tiempo) y **el VT entregado es menor que el programado**. Ppico = Plimit. En la curva: presión truncada en una meseta, flujo que cae, volumen que se aplana antes de VT.
- **Pmáx** (D dossier [04]; JB79437XX): al alcanzarlo, la inspiración **termina de inmediato** (`onPmax`), se registra la causa `pmax`, se activa la alarma de prioridad alta y Pplat de ciclo se declara no válida con motivo `endedByPmax`. El tiempo no usado se añade a la espiración para que la FR programada se respete (P, U-26). En la curva: inspiración corta, VT parcial, espiración inmediata.
- En el instante del cruce la presión registrada es exactamente el umbral, no la presión hipotética del flujo completo (decisión 7 de `02-diferencias`).

## 3. A/C PC: fuente de presión

En PC el controlador (`inspPressure`) impone Pva objetivo = PEEP + Pinsp con una rampa de primer orden que llega al 90 % en `riseMs` (D JB72469XX para el objetivo; el 90 % es la definición del equipo, URM SW10 5-3; forma exponencial P, τ = riseMs / ln 10; ficha 2014 D para la existencia de la rampa). Flujo y volumen son las variables dependientes (D: Messina y Olarewaju 2023; Mireles-Cabodevila y Chatburn 2025). El objetivo lo sirve un lazo de presión de ganancia finita (E-100, §3.1): la válvula no salta al flujo que haría falta, sino que lo alcanza en unas decenas de milisegundos.

### 3.1 Forma esperada (paciente pasivo, rampa 0)

Las fórmulas son las de una fuente de presión ideal, la del banco analítico (`pressureLoopGain: 0`); con el lazo del equipo la entrega se aparta de ellas sólo en los primeros milisegundos.

    Q(t) = (ΔP/R)·e^(−t/τ)        V(t) = C·ΔP·(1 − e^(−t/τ))        ΔP = Pinsp, τ = Rinsp·C

| Curva | Inspiración | Espiración |
| --- | --- | --- |
| **Pva** | Cuadrada: salta (o sube en rampa) a PEEP + Pinsp y se mantiene plana. **Ppico ≈ PEEP + Pinsp con independencia de R y C** | PEEP |
| **Flujo** | Pico inicial ΔP/R y decaimiento exponencial; si Tinsp ≥ 3–4 τ el flujo llega a ~0 antes de ciclar (fase plana) | Exponencial negativa, como en VC |
| **Volumen** | Exponencial saturante hacia C·ΔP; VT = C·ΔP·(1 − e^(−Tinsp/τ)) | Exponencial hacia el equilibrio |

Cifras del banco PC (BM-03 PC, SC-13): Pinsp 10 sobre PEEP 5, R 10, C 0,05, Tinsp 1 s = 2 τ:

- Flujo pico = 10/10 = 1 L/s = **60 L/min**; flujo al final de la inspiración = e⁻² L/s = 0,1353 L/s ≈ **8,1 L/min** (el flujo no ha llegado a cero: Tinsp es sólo 2 τ).
- VT = 0,05·10·(1 − e⁻²) = **0,4323 L ≈ 432 mL**; el máximo alcanzable con Tinsp → ∞ es C·ΔP = 500 mL.
- Ppico = 15 cmH₂O. Sin oclusión, el final de la inspiración en PC no es una meseta válida: Pplat de ciclo se publica como `noOcclusion` (P, dossier §11).

Consecuencias didácticas:

- **Flujo que vuelve a cero antes de ciclar** significa Tinsp ≥ ~3–4 τ: alargar más el Tinsp no añade volumen (sólo acorta Tesp). **Flujo que termina por encima de cero** significa Tinsp < 3 τ: el VT está por debajo de C·ΔP y alargar Tinsp lo aumentará (D: Messina y Olarewaju 2023 describen el flujo que «termina prematuramente sin volver a cero» como signo de Tinsp insuficiente).
- **Rampa** (`riseMs`): el objetivo se acerca a PEEP + Pinsp como una exponencial de primer orden (90 % en `riseMs`, τ = `riseMs` / ln 10); el flujo pico se reduce y se retrasa, y el VT baja ligeramente para el mismo Tinsp (BM-03 PC con rampa 200 ms: VT < 432 mL). La validación rechaza rampa > Tinsp.
- **Tope del actuador**: el flujo del ventilador virtual no supera 160 L/min (D ficha 2014, flujo inspiratorio adulto 2–160 L/min). Con R muy baja el flujo libre ΔP/R excedería el tope; entonces el motor entrega 160 L/min como fuente de flujo y **la presión queda por debajo del objetivo** hasta que la presión elástica sube lo suficiente (BM-03 PC, tercer caso).
- **Lazo de presión** (E-100, U-30): al empezar la respiración la válvula inspiratoria entrega el flujo de base y lo aumenta a razón de G·(objetivo − Pva), con G = 4 L/s² por cmH₂O, hasta servir lo que pide el pulmón; mientras no llega, la Pva queda bajo el objetivo. Con un paciente pasivo el efecto es un borde redondeado de pocos milisegundos; con un paciente que tira fuerte, la Pva sigue bajo PEEP después del disparo hasta que la válvula alcanza su demanda, y ese tramo se alarga con el esfuerzo y se acorta con el soporte. Calibrado con el banco de Thille 2009 (C04): retardo inspiratorio medio 66 ms (Engström < 70; media de 13 equipos 94), 84 ms con soporte 5 y esfuerzo muy fuerte (Engström < 100), producto presión-tiempo de 0,3 s 1,97 cmH₂O·s (banco 1,6; 0,1–2,6) (SYN-05). No hay sobreimpulso: el flujo de la válvula sólo crece mientras la presión no llega.

### 3.2 Efecto de cada parámetro en PC (paciente pasivo)

| Cambio | Pva | Flujo | Volumen | Por qué |
| --- | --- | --- | --- | --- |
| ↑ Pinsp | ↑ Ppico en ΔPinsp | ↑ pico (ΔP/R) | ↑ VT proporcional a ΔP | ΔP es la única consigna de volumen |
| ↑ PEEP (Pinsp fijo) | Toda la curva sube; Ppico = nuevo PEEP + Pinsp | Igual forma; transitorio de entrada de C·ΔPEEP en 3–4 τ | Mismo VT en régimen (ΔP relativo se conserva); V absoluto más alto | El volumen se conserva al cambiar; el pulmón converge al nuevo equilibrio (residuo e⁻⁶ por ciclo en el banco) |
| ↑ Tinsp (↑ I:E o ↓ FR) | Meseta más larga | Llega más cerca de cero | ↑ VT hasta saturar en C·ΔP | V = C·ΔP·(1 − e^(−Tinsp/τ)) |
| ↓ Tinsp (↑ FR con I:E fijo) | Meseta más corta | Se corta por encima de cero | ↓ VT | Menos constantes de tiempo |
| ↑ rampa | Subida inclinada en vez de escalón | Pico menor y más tardío | ↓ VT leve para el mismo Tinsp | El objetivo tarda en alcanzarse |
| ↓ C | **Sin cambio de Ppico** | Mismo pico ΔP/R; decae más rápido (τ menor) | ↓ VT hacia C·ΔP | La presión es la consigna; el volumen la consecuencia |
| ↑ Rinsp | **Sin cambio de Ppico** | ↓ pico ΔP/R (duplicar R halva el pico); decae más lento | ↓ VT para el mismo Tinsp | τ más larga: en Tinsp fijo entran menos constantes de tiempo |
| Esfuerzo (Pmus > 0) | **Sin cambio de Ppico** (la fuente de presión lo absorbe) | ↑ flujo: Q = (Pva + Pmus − Pel)/R | ↑ VT | En fuente de presión el esfuerzo se suma al gradiente que mueve gas |

**Regla de oro, opuesta en cada modo** (D: Mireles-Cabodevila y Chatburn 2025): en VC el volumen es la consigna y la presión revela la mecánica; en PC la presión es la consigna y el volumen (y el flujo) revelan la mecánica. Un cambio de R o C que en VC aparece en Ppico/Pplat, en PC aparece en VTe.

## 4. CPAP/PS: fuente de presión ciclada por el flujo del paciente

En CPAP/PS no hay frecuencia ni tiempo inspiratorio programados: el paciente dispara cada respiración (disparo por flujo o por presión, como en A/C) y el controlador (`inspSupport`) impone Pva objetivo = PEEP + PS con la rampa de primer orden del modo, que en CPAP/PS hace de PS Rise Time (D ficha 2014: «Presión Soporte sobre nivel PEEP 0 a 60 cm H2O», «Tiempo de Rampa en PS … sólo para respiración soportada»; en el equipo es un ajuste aparte, 50 ms de fábrica frente a 100 en PC, URM SW10 11-9). La diferencia está en el final, que sigue las tres reglas del equipo (URM SW10 5-4): la inspiración termina cuando el flujo inspiratorio cae al porcentaje programado de su pico (D ficha 2014: «Trigger Espiratorio: 5 a 80 % de flujo pico»), cuando la presión pasa de PEEP + PS + 2,5 cmH₂O (algo empuja el gas de vuelta más rápido de lo que el flujo cae bajo el umbral) o, si nada de eso llega, a los 4 s (Tsupp de adulto, E-110). Sin esfuerzo no hay respiración: la frecuencia mínima entrega una respiración por presión (Pinsp y Tinsp de respaldo) cuando pasan 60/FRmín s sin ninguna, y el tiempo de apnea (D 5–60 s; 30 de fábrica) dispara la alarma y el respaldo del equipo: A/C PC con los ajustes de respaldo (Pinsp, Tinsp; 12/min), en el que los disparos del paciente son asistidas por presión. El respaldo también entra si el VMesp cae bajo la mitad de su límite bajo, y no termina cuando el paciente vuelve a disparar —eso sólo resuelve la alarma de apnea— sino al confirmar el modo (URM SW10 5-11 y 8-9; alarma «Respaldo activo», media). Como en el equipo, el respaldo tiene sus retardos (8-26 y 8-27): no vuelve en los 10 s siguientes a que terminó el anterior, y tras confirmar un modo espera 10 s si es por apnea —la alarma de apnea sí salta enseguida— y 60 s si es por VMesp; tras un bloqueo y al empezar a ventilar, el de VMesp espera los 60 s de su alarma. E-084 (D), E-085 (P), E-111 (D) y E-119 (D).

### 4.1 Forma esperada (paciente activo, Pmus con subida y relajación exponencial)

    Q(t) = (PS + Pmus(t) − Pel(t))/R        cicla cuando Q ≤ ETS · Qpico        VT no es una consigna: sale de PS, Pmus, R y C

| Curva | Inspiración | Espiración |
| --- | --- | --- |
| **Pva** | Tras la muesca del disparo sube en rampa a PEEP + PS y se mantiene plana; **Ppico = PEEP + PS con independencia de R, C y del esfuerzo** (la fuente de presión lo absorbe). Con un esfuerzo fuerte la muesca dura más: el lazo de presión tarda en alcanzar la demanda (§3.1) | PEEP |
| **Flujo** | Pico temprano (PS + Pmus)/R y decaimiento; la inspiración se corta **antes de que el flujo llegue a cero**, exactamente al porcentaje de ciclaje | Exponencial negativa |
| **Volumen** | Crece mientras dura el soporte; cada respiración puede diferir de la anterior porque Pmus cambia | Hacia el equilibrio |

Cifras del banco PHY-03 (`tests/unit/soporte.test.ts`): PS 10 sobre PEEP 5, R 10, C 0,05, Pmus 8 cmH₂O en medio seno de 0,8 s a 15/min, rampa 100 ms, ciclaje 25 %:

- Ppico = **15 cmH₂O** en todas las respiraciones; flujo pico ≈ **73 L/min**; Ti ≈ **0,64 s**; VTe ≈ **570 mL**. Con ciclaje al 50 %: Ti ≈ 0,54 s y VTe ≈ 527 mL; al 10 %: Ti ≈ 0,70 s y VTe ≈ 582 mL.
- PS 15: VTe ≈ 748 mL; PS 5: ≈ 393 mL; Pmus 4 en vez de 8: ≈ 461 mL. El volumen es la suma de lo que ponen el ventilador y el paciente: **en soporte, VT no mide la mecánica, mide la mecánica más el esfuerzo**.
- R 25 (τ = 1,25 s): flujo pico ≈ 35 L/min, Ti ≈ 0,74 s, VTe ≈ 321 mL: el flujo tarda más en caer al 25 % de un pico más bajo, así que la inspiración se alarga mientras el volumen baja. Es el **ciclado tardío** del paciente obstructivo (D: Mireles-Cabodevila y Chatburn 2025 sobre asincronía de ciclado; Messina y Olarewaju 2023): el remedio en el simulador es subir el porcentaje de ciclaje.

### 4.2 Efecto de cada parámetro en CPAP/PS

| Cambio | Pva | Flujo | Volumen | Por qué |
| --- | --- | --- | --- | --- |
| ↑ PS | ↑ Ppico en ΔPS | ↑ pico (PS + Pmus)/R | ↑ VT | Más gradiente para el mismo esfuerzo |
| ↑ ciclaje (% del pico) | Meseta más corta | Se corta más arriba | ↓ VT | Termina antes de que entre el volumen lento |
| ↓ ciclaje | Meseta más larga | Llega más cerca de cero | ↑ VT leve; riesgo de Ti > Ti neural | El tope de 4 s (Tsupp) corta lo que el flujo no cierra |
| ↑ Rinsp | **Sin cambio de Ppico** | ↓ pico; decae más lento | ↓ VT y ↑ Ti | τ más larga: el 25 % del pico llega más tarde |
| ↓ C | **Sin cambio de Ppico** | Mismo pico; decae más rápido | ↓ VT y ↓ Ti | τ más corta |
| ↑ Pmus | Sin cambio de Ppico | ↑ pico y ↑ flujo durante el esfuerzo | ↑ VT | El paciente pone parte del gradiente |
| Sin esfuerzo | Respiraciones de respaldo a PEEP + Pinsp de respaldo (forma de PC) | Decaimiento de PC | C·ΔP·(1 − e^(−Tinsp/τ)) | Frecuencia mínima o apnea (alarma alta) |

**Regla de oro:** en A/C VC el volumen es la consigna; en A/C PC lo es la presión y el volumen revela la mecánica; en CPAP/PS la presión es la consigna, **el paciente decide cuándo y cuánto**, y el volumen revela la mecánica *y* el esfuerzo. FR espont y VMesp espont cuentan sólo estas respiraciones: las asistidas de A/C, aunque las dispare el paciente, las cicla el ventilador.

### 4.3 El esfuerzo con la vía ocluida: P0.1 y ΔPocc (E-136)

Sin flujo el volumen pulmonar no cambia y, sin circuito compresible, la Pva = Pel(V) − Pmus − latido: lo que cae la presión es el músculo. Pero la Pva ocluida también la mueven una fuga (el gas se escapa y la presión deriva o salta), la espiración activa (la Pva sube y cae al relajarse el músculo espiratorio), el tejido viscoelástico que se sigue asentando (la sube despacio) y la compliance del circuito, que reparte la caída: dPva = −dPmus/(1 + Cc·E) (con 2 mL/cmH₂O y E = 20, 1,50 en lugar de 1,56). Dos maniobras leen el esfuerzo en la Pva y cada perturbación deja la lectura inválida con su motivo en lugar de publicarla como esfuerzo.

**El latido, distinto del equipo (P).** Un ventilador real no conoce la frecuencia cardíaca: su P0.1 lleva el latido encima. Con el de los casos (±0,45 cmH₂O a 80/min) lo que el latido mueve la Pva en 100 ms es hasta 2·0,45·sen(π·(80/60)·0,1) = ±0,37 cmH₂O, según en qué punto del latido empiece el esfuerzo. El simulador sí conoce el latido, la presión que suma a la Pmus en cada instante, y la resta antes de leer: su P0.1 y su ΔPocc son las del músculo. Antes se estimaba ajustando una sinusoide en un ciclo cardíaco de base; con una base que no era recta (el tejido que se asienta, la subida de una espiración activa) el ajuste se desfasaba: CC-06 se desviaba 0,05–0,07 y una espiración activa de 1 cmH₂O con un esfuerzo de 0,3 salía válida (0,29).

- **P0.1** (procedimiento propio, en el panel de bloqueos). La secuencia es del simulador (P; la página del manual no se leyó): ocluye en la espiración cuando el flujo que sale es menor de 0,1 L/s y no entra gas, espera el esfuerzo (como mucho la espera elegida, 2–10 s), lo detecta cuando la Pva cae 1 cmH₂O bajo su base, sitúa el inicio prolongando la pendiente de la bajada hasta la base y publica lo que cae en los 100 ms siguientes; ahí termina la oclusión y respira el paciente. La base es la Pva sin latido en los 0,2 s antes del inicio: no puede bajar más de 0,1 cmH₂O/s (fuga), subir más de 0,5 cmH₂O/s ni frenarse más de 0,6 cmH₂O/s² (la cola de una relajación). Una base que sube despacio es el tejido que se asienta (en las bases válidas, hasta 0,38 cmH₂O/s en CC-06) y la P0.1 resta su recta. Con un esfuerzo riseRelax de 8 cmH₂O y Ti 0,8 s la P0.1 es 8·sin(π·0,1/1,6) = 1,56; con halfSine, 8·sin(π·0,1/0,8) = 3,06; con el latido de los casos, la misma cifra (30 fases del banco, también con esfuerzos de 1,2 y 1,5 cmH₂O; CC-08 en 30 de 30 fases a ≤ 0,005); en CC-06 (tejido que se asienta, latido), 1,29–1,30 frente a 1,291 en 25 de 30 fases, y en las otras cinco el esfuerzo llegó antes de 0,2 s de base. Motivos: «sin esfuerzo detectado» (ninguna caída de 1 cmH₂O bajo la base), «esfuerzo en curso al ocluir», «el esfuerzo empezó sin base estable antes», «fuga» (base que baja, salto de la Pva o reposo que cae tramo a tramo), «la presión ocluida aún subía o se frenaba antes de caer» (espiración activa, un esfuerzo que se relajaba o la presión que se equilibraba). Franjas de Telias 2020: ≤ 1,0 esfuerzo bajo, > 3,5 alto.
- **ΔPocc** (en el bloqueo espiratorio). Con esfuerzo la meseta no sirve para la PEEPi, que sigue inválida con motivo, pero se publica la ΔPocc: la mayor caída de la Pva, sin latido, bajo la PEEP total de la base que precede a un esfuerzo con inicio visible, siempre que la Pva recupere después al menos la mitad de la caída antes del fin de la oclusión. Con Pmus 8 y sin compliance de circuito, −8,00; en SC-18, −12,00 con bloqueos de 10 s (con 5 s la presión no termina de volver); en CC-06, a ≤ 0,042 del pico del músculo con bloqueos de 5 y 10 s. El reposo que cae (fuga) se juzga en el máximo de cada segundo, que no baja si un esfuerzo ocupa el último: cae en la mayoría de los tramos y 1 cmH₂O en total. Si la oclusión empieza con el esfuerzo en curso y no cabe otro entero, «esfuerzo en curso al ocluir»; si termina antes de que la presión vuelva, «la presión no volvió».

Cada P0.1 es un bloqueo para las alarmas: durante la oclusión quedan fuera las mismas que en el bloqueo espiratorio y, al terminar, VMesp bajo, FR baja y FiO₂ esperan 60 s, como tras cualquier bloqueo (P).

Límite (U-56): la Pmus del modelo no pierde fuerza con el flujo, así que sin compliance de circuito la ΔPocc es la Pmus entera (Pocc/Pmus = 1). En pacientes no es así, y por eso el simulador no convierte la ΔPocc en una Pmus estimada.

## 5. Auto-PEEP y atrapamiento aéreo

La espiración es pasiva y se resuelve como fuente de presión a PEEP: el volumen decae hacia el equilibrio con τ_exp = (Rexp + R_rama)·C, donde R_rama es la rama y la válvula espiratorias del equipo (3 cmH₂O·s/L por omisión, 0 en el banco analítico). La válvula espiratoria mantiene la PEEP mientras el paciente no demande más que el **flujo de base** programado (D ficha 2014: 2–10 L/min en pasos de 0,5; ajuste `biasFlow`, 3 L/min por omisión, el de fábrica: D, URM SW10 11-9); si un esfuerzo pide más, el circuito pasa a fuente de flujo al tope y la **Pva cae por debajo de PEEP** (la deflexión que se observa antes de un disparo, o en un esfuerzo ineficaz). El disparo puede ser **por flujo** (el paciente desvía al menos el umbral del flujo de base, por eso el umbral no puede superar el flujo de base) o **por presión** (D ficha 2014: −10 a −0,25 cmH₂O bajo PEEP). Con asistencia apagada, el flujo de base limita lo que el paciente puede inhalar durante la espiración. La **resistencia de la rama espiratoria** (0–6 cmH₂O·s/L, E-041; 3 por omisión) deja la Pva en la pieza en Y por encima de PEEP mientras sale gas, Pva = PEEP + R_rama·|Q|, y reduce el flujo espiratorio pico a (Pplat − PEEP)/(Rexp + R_rama). Sólo frena el gas que sale: lo que el paciente inhala durante la espiración le llega del flujo de base por la rama inspiratoria. El valor sale del banco de válvulas espiratorias de Pinède (2021): con el Carescape, PEEP 5 y VT 0,8 L, el producto presión-tiempo sobre la PEEP durante la espiración fue 2,4 cmH₂O·s, y en una resistencia lineal ese producto es R·VT (≈ 3). Antes valía 0 y la rama espiratoria del bucle presión-volumen era una vertical perfecta, con picos espiratorios de −149 L/min en SC-17 (hoy −88). Si el siguiente ciclo llega antes de 3–4 τ_exp, queda volumen sin espirar y su presión elástica se suma a la PEEP externa: PEEPtot = PEEPe + PEEPi, con PEEPi = V_atrapado/C. En el motor la auto-PEEP **emerge** del vaciamiento incompleto; no es un parámetro ajustable (P, escenario SC-03).

Causas en el modelo: τ_exp larga (↑ Rexp o ↑ C), Tesp corto (↑ FR, I:E alto, Tinsp largo o pausa larga) o VT grande respecto de lo que cabe vaciar. Con FR 25, I:E 1:1 y Rexp 30 (SC-03): Tesp 1,2 s frente a τ_exp (30 + 3)·0,05 ≈ 1,65 s (< 1 τ), PEEPtot claramente > PEEP.

Cómo verlo:

| Señal | Qué se observa | Fuente |
| --- | --- | --- |
| Curva de flujo | El flujo espiratorio **no vuelve a cero** antes de la siguiente inspiración; el ciclo siguiente arranca desde un flujo negativo | D: Mellema 2013 («la espiración no ha terminado cuando llega la siguiente respiración»); Messina y Olarewaju 2023 |
| Bloqueo espiratorio | El circuito se ocluye al final de la espiración (Q = 0); la presión sube desde PEEPe hasta PEEPtot; PEEPi = PEEPtot − PEEPe medida justo antes de ocluir. Válido sólo con meseta estable (≤ 0,5 cmH₂O) y duración completa; el esfuerzo lo invalida con motivo y publica en cambio la ΔPocc (§4.3) | D: Natalini et al. 2016 (oclusiones teleespiratorias de 4 s, auto-PEEP = PEEPtot − PEEP aplicada); implementación P |
| Pplat y Ppico en VC | Suben en PEEPi sin que cambien VT, R ni C; la Cstat calculada con PEEPe en el denominador queda subestimada porque la presión de partida real es PEEPtot | P (el motor usa Pplat − PEEPe y lo declara en `reason`) |
| Bucle P-V | El bucle no cierra en el mismo punto: el final de la espiración queda desplazado en volumen respecto del inicio, y toda la asa se desplaza hacia presiones más altas | P (coherente con Mellema 2013) |
| Bucle F-V | La rama espiratoria no llega al eje de flujo cero al volver al origen | P |
| Panel docente | PEEPi «verdad del modelo» al inicio del último ciclo (Pel − PEEP) y τ espiratoria; la medición del ventilador es la del bloqueo | P |

Remedios en el simulador: alargar Tesp (↓ FR, I:E más bajo, ↓ pausa), reducir VT o, si el escenario lo permite, bajar Rexp. Alargar Tesp a ≥ 3 s en SC-03 reduce PEEPi por debajo de 0,3 cmH₂O.

## 6. Bucles

| Bucle | Forma esperada en VC (flujo constante) | Forma esperada en PC | Señales de alarma |
| --- | --- | --- | --- |
| **P-V** (presión en x, volumen en y) | Asa en sentido antihorario; rama inspiratoria inclinada con un desplazamiento inicial hacia la derecha igual a R·Q; el área entre ramas crece con R y con Q; la pendiente entre inicio y fin de inspiración es la distensibilidad dinámica | Rama inspiratoria que se hace casi vertical al final (presión constante mientras entra volumen) | «Pico» o **beak** en el extremo superior: la presión sigue subiendo con poco volumen adicional (sobredistensión; el modelo lineal sólo lo reproduce si se baja C a mitad de escenario, no por sí mismo); inicio de la asa desplazado en volumen: atrapamiento |
| **F-V** (volumen en x, flujo en y) | Rama inspiratoria plana (flujo constante); rama espiratoria con pico inmediato y caída exponencial hasta el origen | Rama inspiratoria con pico inicial y decaimiento; espiratoria igual que en VC | Rama espiratoria que no llega a cero: auto-PEEP; caída espiratoria cóncava y lenta: ↑ Rexp |

Descripción D (Mellema 2013): en PC la porción final de la rama inspiratoria del P-V aparece casi vertical; el beak refleja aumentos de presión con incremento mínimo de volumen. Con compliance constante el modelo **no** genera beak espontáneo; con la sigmoide de Venegas activada (E-048) sí (§8); lo que el alumno verá es una asa lineal que rota cuando C cambia.

## 7. Verificación en el simulador

Cada afirmación anterior está anclada en una prueba automática (`npm test`). Se citan las expectativas numéricas tal como están escritas en el código; tolerancias del dossier §26: presión ±0,5 cmH₂O, volumen ±1 %.

| Afirmación | Prueba | Expectativa comprobada |
| --- | --- | --- |
| Ppico = PEEP + R·Q + VT/C; Pplat = PEEP + VT/C | BM-01 (`tests/bench/bm.test.ts`) | Tinsp 1,000 s; Ppico 20; VT 0,5 L; bloqueo insp. 2 s válido con Pplat 15 |
| Cstat y R se recuperan de la misma respiración | BM-02 | Cstat = 500/(15 − 5) = 50 mL/cmH₂O; R = (20 − 15)/0,5 = 10 |
| Fuente de presión ideal: Q y V exponenciales | BM-03 (modelo) | ΔP 10, R 10, C 0,05, 1 s: VT 0,432332 L; Q₀ 1 L/s; Q_fin 0,135335 L/s |
| Espiración incompleta produce presión elástica residual | BM-04 | Rexp 20, C 0,05, exceso 0,5 L, Te 0,5 s (= 0,5 τ): exceso final 0,303265 L; Pel extra 6,0653 cmH₂O |
| Coherencia de unidades | BM-05 | 0,5 L/s → 30 L/min; C 0,05 → 50 mL/cmH₂O; VTe de banco 500 mL |
| Plimit sostiene presión, el flujo cae, VT < programado, ciclo por tiempo | BM-06a | C 0,02, Plimit 25 < Pmáx 40: cruce a 0,6 s; Ppico 25; Tinsp 1 s; VT 0,38647 L (0,3 L a flujo + 0,1·(1 − e⁻²) L a presión); alarma Pmáx inactiva |
| Pmáx termina la inspiración y activa la alarma | BM-06b | Pmáx 30 < Plimit 60: Tinsp 0,8 s; VT 0,4 L; Ppico 30; causa `pmax`; acción `endInspiration` |
| No se fuerza el VT bajo límites | BM-06c | Ajuste VT 0,5 L; VTe medida < 0,45 L |
| Conservación de volumen sin fuga | BM-07 (VC) y «BM-07 en PC» (`pc.test.ts`) | VTinsp − VTe = ΔV absoluto por respiración y acumulado en 10 (VC) / 8 (PC) respiraciones |
| VT espirado = integral con signo del flujo del sensor | MED-VTE (`tests/unit/measurementFidelity.test.ts`) | En todos los escenarios sin fuga, entre 20 y 60 s: ΣVTi − ΣVTe = ΔV pulmonar (< 0,5 %), con latido, esfuerzos que no disparan y espiración activa; CC-05 con latido: VTe 400 mL con VT 400 |
| Curva de volumen del equipo con fuga | LEAK-07 (`tests/unit/fuga.test.ts`) | Fuga 4,4 L/min a 10 cmH₂O: la curva llega a VTi (500 mL), termina la espiración en VTi − VTe y se reinicia en la respiración siguiente; sin fuga, VTi − VTe < 1 mL |
| Sistema de alarmas del manual | ALM-URM (`tests/unit/alarms.test.ts`), ALM-10 | Filtros de la desconexión y de Ppico alta; VMesp bajo retenido 60 s tras un bloqueo; FiO₂ alta retenida 60 s tras cambiar la FiO₂; VTesp bajo retenido 60 s al salir de espera; apnea deshabilitada durante un bloqueo; prioridades de la lista del equipo |
| Índice de estrés con latido | PROT-01 (`proteccion.test.ts`), LAT (`latido.test.ts`) | Potencias b 0,6–1,8 con ±0,45 cmH₂O a 80/min, en seis fases cardíacas: error ≤ 0,02 con un ciclo de rampa, ≤ 0,04 con 0,93; en CC-03, con y sin latido a ≤ 0,02 y estable respiración a respiración (E-103) |
| SDRA no lineal (CC-03) | CAS-03 (`casosClinicos.test.ts`) | Sigmoide b 2,2 L, c 4, d 14: VT 600 → Pplat 32–35 y ΔP ≈ 23; 425 con FR 28 → ΔP > 15,1; 400 con FR 28 → ΔP ≈ 14,3 y caso resuelto; PEEP 14 → ΔP +2 y Cstat −3 mL/cmH₂O (E-102) |
| El integrador converge y los eventos no dependen del paso | BM-08 | Errores de VT decrecientes para dt 4, 2, 1 ms frente a la solución analítica; Tinsp 0,75 s idéntico con dt 4 y 1 ms |
| PC ideal en el motor: Ppico = PEEP + Pinsp, flujo decreciente, sin Pplat | BM-03 PC (`tests/bench/pc.test.ts`) | Tinsp 1 s; VT 0,432332 L; flujo pico e^(−0,004/0,5) L/s (leído al final del primer sub-paso de 4 ms); Q_fin 0,1353 L/s (≈ 8,1 L/min); Ppico 15; Pplat de ciclo `null` con motivo `noOcclusion` |
| La rampa retrasa la entrega | BM-03 PC (rampa 200 ms) | VT < 0,432332 L y dentro del 1 % de una referencia Euler a 10 µs |
| Tope del actuador 160 L/min | BM-03 PC (R 1, Pinsp 20) | Flujo pico ≤ 160/60 L/s; VT dentro del 1 % de la referencia con flujo acotado |
| Presurización del soporte como el banco de Thille 2009 | SYN-05 (`tests/unit/sync.test.ts`) | C 0,1, R 5, PEEP 5, disparo 1 L/min, rampa 0, PS 5–20, demanda 0,1/0,6/1,2 L/s: retardo inspiratorio medio 66 ms (< 70), 84 con PS 5 y esfuerzo muy fuerte (< 100); PTP de 0,3 s medio 1,97 (1,6–2,6), creciente con el soporte; con ganancia 0 la Pva vuelve sobre PEEP en el instante del disparo |
| Duplicar R halva el flujo pico y baja el VT; Ppico igual | PHY-02 (`pc.test.ts`) | Q_pico(R 20)/Q_pico(R 10) = 0,50; VT menor; Ppico igual a 6 decimales |
| Halvar C reduce el VT hacia C·ΔP y acorta τ | PHY-02 | Tinsp 3 s: VT = 0,05·10·(1 − e⁻⁶) con C 0,05 y 0,025·10·(1 − e⁻¹²) con C 0,025 |
| Tinsp más largo satura el VT; flujo final ≈ 0 | PHY-02 | Tinsp 0,5 s (= τ): VT = 0,5·(1 − e⁻¹); Tinsp 3 s (= 6 τ): VT = 0,5·(1 − e⁻⁶); flujo final < 0,01 L/s |
| Cambiar PEEP en PC conserva V y desplaza la base | PHY-02 | PEEP 5 → 10: V continuo; PEEPe 10; Ppico 20; VT ≈ 0,4323 L (±0,005) |
| El esfuerzo aumenta flujo y VT sin cambiar Ppico | PHY-02 | Pmus 5 cmH₂O a 15/min: Ppico igual; VT mayor |
| Validación PC y transacción VC → PC | PHY-02 | PEEP + Pinsp ≥ Pmáx rechazado; rampa > Tinsp rechazado; el modo cambia en la siguiente respiración; Ppico 17 con Pinsp 12 |
| CPAP/PS: espontáneas a PEEP + PS cicladas por flujo | PHY-03a (`tests/unit/soporte.test.ts`) | PS 10, PEEP 5, Pmus 8 a 15/min: todas `spontaneous` con causa `flow`; Ppico 15 (±0,5); la última muestra inspiratoria está entre el 22 y el 26 % del flujo pico; FR = FR espont ≈ 15; VMesp espont = VMesp; VTesp espont válido |
| El porcentaje de ciclaje gobierna el Ti; R alta lo alarga (ciclado tardío) | PHY-03a | Ti(50 %) < Ti(25 %) − 0,05 s; Ti(R 25) > Ti(R 10) + 0,1 s |
| Tope de tiempo del soporte | PHY-03a | τ 2 s y ciclaje 5 %: respiraciones con causa `tiMax` y Ti = 4,00 s (Tsupp de fábrica, E-110) |
| Apnea: alarma alta y respaldo por presión a 12/min | PHY-03b | Sin esfuerzo: ninguna respiración antes de 20 s; alarma `apnea` activa entre 20,0 y 20,1 s, banda roja; primera `backup` con Ppico 17 (PEEP 5 + 12) y Tinsp 1,00 s; la siguiente 5 s después |
| El disparo del paciente termina la apnea y el respaldo | PHY-03b | Tras dos de respaldo, al activar el esfuerzo aparece una `spontaneous`, la alarma se resuelve y no vuelve a haber respaldo |
| Frecuencia mínima entre espontáneas | PHY-03b | Paciente a 6/min y FRmín 10: hay `spontaneous` y `mandatory`, ninguna `backup` ni apnea; FR espont ≈ 6 y FR > FR espont + 3; Ppico 17 en las obligatorias y 15 en las espontáneas |
| Validación CPAP/PS y transacción A/C → CPAP/PS | PHY-03c | PEEP + PS ≥ Pmáx y PEEP + Pinsp de respaldo ≥ Pmáx rechazados; FRmín 60 con Tinsp 1 s rechazado; ciclaje 27 % rechazado y 30 % aceptado; tras cambiar de modo con paciente activo, todas las nuevas son `spontaneous` (sin obligatoria colada) |
| Sesiones anteriores sin los ajustes de CPAP/PS | PHY-03c | Importación aceptada con aviso «completados con el valor por omisión» |
| Retardo de disparo y trabajo de disparo | SYN-04 (`tests/unit/sync.test.ts`) | Inicio de la asistida 80 ± 4 ms tras la detección; Pva 1–3 cmH₂O bajo PEEP en ese lapso con Pmus 8 y base 4; menor con base 10 o Pmus 4; > 3 con disparo por presión a −2; sin disparo asistido la Pva no baja de PEEP |
| Potencia mecánica: integral exacta = solución cerrada = fórmula de flujo constante | POT-01 (`tests/unit/potencia.test.ts`) | Banco: 7,5 cmH₂O·L por respiración (±1 %) y 11,0 J/min = 0,098·15·0,5·[20 − ½(15 − 5)] (±1,2 %); FR 20 → ×1,25 o más; VT 0,35 → menos que ×0,7 |
| Potencia en PC con presión constante | POT-02 | Rampa 0: (PEEP + Pinsp)·VT = 15 · 0,4323 cmH₂O·L (±1 %) |
| Calidad de la potencia | POT-03 | `inProgress` con una respiración, `valid` con tres, `unavailable` en espera |
| Fuga en la Y: entregado ≠ recibido, PEEP y autodisparo | LEAK-01..04 (`tests/unit/fuga.test.ts`) | Fuga 4,4 L/min a 10 cmH₂O (≈ 3 a la PEEP, ley del orificio): VTi = VT programado, VTe < VTi, VTi − VTe = ∫Qfuga(Py) dt y el pulmón recibe VTi − fuga inspiratoria; con base 4 la PEEP se sostiene y hay autodisparo con umbral 2, ninguno con umbral 4; con base 2 la PEEP cae a bias/G; sin fuga todo idéntico |
| Circuito compresible: el sensor de la máquina ve más de lo que el pulmón recibe | BM-CC (`tests/bench/circuito.test.ts`) | C 0,05, Cc 0,002 (2 mL/cmH₂O), VC VT 0,5 L, PEEP 5, pausa 0,3 s: VT pulmonar ≈ 480,8 mL (= 500·50/52), Pplat−PEEP ≈ 9,64, Cstat del bloqueo 51,9 mL/cmH₂O ≈ C+Cc, VTi = VTe = 500 mL y el flujo espiratorio inicial no supera el tope del actuador |
| Sin compliance en el circuito todo vuelve a ser idéntico | CIR-01 (`tests/unit/circuitoIdentidad.test.ts`) | Con Cc = 0 o ausente, las trazas de 10 s de SC-01 y SC-13 son bit a bit las de antes; en PC con Cc > 0 el volumen pulmonar no cambia y el sensor ve más flujo |
| Desconexión: sin presión, sin volumen, alarma alta que se resuelve al reconectar | LEAK-05 | Circuito abierto: Ppico < 1, VTe < 5 mL, `disconnect` activa y banda roja en dos respiraciones; al cerrar el circuito se resuelve y queda pendiente de reconocer |
| Cambiar PEEP en VC no suma PEEP dos veces | PHY-06 (`tests/unit/physics.test.ts`) | PEEP 5 → 10: PEEPe 10; Pplat 20 (< 21; 25 delataría el error); Cstat 50 |
| La auto-PEEP emerge del vaciamiento | PHY-07 | Rexp 30, Tesp corto: PEEPtot > 5,5 y PEEPi > 0,5; tras alargar Tesp PEEPi menor y < 0,3 |
| R sube Ppico y no Pplat; C sube ambos | PHY-08 | Rinsp 10 → 20: Ppico +5, Pplat igual; C 0,05 → 0,025: Ppico +10 y Pplat +10 |
| Esfuerzo que supera el trigger dispara asistidas | PHY-08 | FR medida > 15 con esfuerzo activo |
| Dominio de fallo sin NaN | PHY-10 | Rinsp 60, C 5 mL/cmH₂O: Tinsp 0,05 s; VT 0,025 L; Ppico 40 (Pmáx) |
| Meseta inestable con esfuerzo se invalida | PRC-02 (`tests/unit/procedures.test.ts`), SC-10 | Bloqueo inválido por `mesetaInestable`; sin Cstat |

Escenarios que ejercitan cada fenómeno en la interfaz (`src/scenarios/index.ts`): SC-01 relaciones VC y separación resistiva/elástica; SC-02 ↓ C (Ppico y Pplat suben juntos); SC-03 ↑ Rexp y Tesp corto (auto-PEEP, bloqueo espiratorio); SC-04 ↑ Rinsp con Plimit (VTe < VT); SC-05 esfuerzo débil y trigger; SC-09 Rinsp extrema y Pmáx; SC-10 bloqueo inválido por esfuerzo; SC-12 sensor de O₂ (no mecánica); SC-13 PC con R duplicada a 30 s (flujo pico a la mitad, VTe cae, Ppico no cambia; I:E 1:1 acerca VT a 500 mL); SC-P referencia visual de las fotografías (C y R artificiales). Los escenarios SC-06, SC-07, SC-08 y SC-11 no existen en el catálogo actual.

Cobertura L3 (revisión experta clínica): pendiente, como consta en `01-resultados.md`.

## 8. Límites explícitos del modelo

| Simplificación | Consecuencia observable | Marca |
| --- | --- | --- |
| Un compartimento estático más un cuerpo de Maxwell opcional (E2, τ2) | Con E2 = 0 la presión cae de Ppico a Pplat instantáneamente. Con E2 > 0 aparece la relajación de esfuerzo: caída inmediata resistiva hasta P1 y decaimiento exponencial hasta P2, la diferencia entre elastancia dinámica y estática. Las unidades rápidas y lentas en paralelo existen desde v0.4.3 como opción (E-051): con una sola unidad no hay pendelluft | D el modelo (Mount, Bates, D'Angelo); P los valores (E-044, U-37) |
| Compliance lineal por omisión, sigmoide de Venegas opcional | Con la curva lineal el bucle P-V es una recta. Con la sigmoide aparecen el codo inferior, la compliance máxima en c y el pico de sobredistensión arriba; la compliance medida depende de la PEEP | D la ecuación; P los valores (E-048, U-39) |
| Limitación al flujo espiratorio opcional (resistor de Starling) | Sin ella la espiración es un vaciamiento exponencial hacia PEEP en cualquier obstructivo. Con ella el flujo se hace independiente del esfuerzo y de la presión aguas abajo, el pulmón atrapa hasta que su retroceso iguala la presión crítica y la PEEP externa hasta ese punto abre la vía aérea sin aumentar la PEEP total (cascada; Ranieri 1993: hasta ≈ 85 % de la PEEPi). La usan SC-16 y los casos CC-02 y CC-06 (presión crítica 9) | D el modelo; P los valores (E-049, U-40) |
| Resistencia espiratoria dependiente del volumen opcional | Con resistencia constante el flujo es exactamente proporcional al volumen y la rama espiratoria del bucle es una recta; con dependencia queda excavada | D la dependencia; P la forma y los valores (E-050, U-40) |
| Segunda unidad alveolar en paralelo opcional | Con una sola unidad el flujo espiratorio es monoexponencial y la meseta no depende de la duración de la oclusión. Con dos aparecen la cola lenta, la meseta que sigue bajando y el pendelluft con el circuito cerrado | D el modelo; P los valores y que la segunda unidad sea lineal (E-051, U-41) |
| Sin inertancia | La presión responde al flujo sin retardo; no hay oscilaciones ni sobreimpulso al inicio del flujo | P |
| Resistencia de Rohrer R(Q) = K1 + K2·\|Q\| disponible como parámetro | Con K2 > 0 la caída resistiva crece más que proporcionalmente con el flujo; con K2 = 0 (por omisión) el modelo es lineal | D el modelo; P los valores (E-046, U-37) |
| Compliance del circuito opcional (0–5 mL/cmH₂O en el panel docente; 0 por omisión = comportamiento anterior); sin inertancia | El sensor de flujo es de la máquina: con Cc > 0 el VTi se mantiene pero el pulmón recibe menos, la meseta baja y la Cstat medida por bloqueo sale ≈ C + Cc; el gas comprimido vuelve por la válvula espiratoria repartido en varios pasos (tope del actuador) | D el fenómeno; P el valor y las simplificaciones (§9) |
| Fuga en la pieza en Y como orificio, Qfuga = Q10·(Py/10)^0,56 (exponente de las curvas presión-flujo de mascarillas ResMed, E-104), sin compensación; desconexión como fuga lineal muy grande | VTi (lo entregado) supera a VTe (la integral con signo del flujo del sensor durante la espiración, E-101) y la tabla lo publica como fuga volumétrica: en régimen VTi − VTe es toda la fuga del ciclo, también la que se lleva el flujo de base al espirar; la PEEP sólo se sostiene mientras el flujo de base cubra la fuga; el sensor de flujo ve salir gas de forma continua y dispara solo si supera el umbral (autodisparo); con el circuito abierto el nodo queda en ≈ 0 cmH₂O, no vuelve volumen y se declara «Paciente desconectado» (Ppico < 3 y VTe < 20 mL). La espiración sólo evalúa el disparo si demostró sostener la PEEP (0,15 s continuos dentro de 3 cmH₂O de la programada): con el circuito abierto nunca lo hace; y como el criterio no mira la Pva del instante, un esfuerzo que la hunde dispara con cualquier umbral admitido. El equipo real compensa la fuga y detecta la desconexión con criterios propios | P (E-088, U-10) |
| Rampa de primer orden (90 % en `riseMs`; una por modo, la de CPAP/PS hace de PS Rise Time), lazo de presión de ganancia finita (G = 4 L/s² por cmH₂O) y tope de 160 L/min dentro del integrador | Forma de la subida y comportamiento con R muy baja son aproximaciones del simulador, no del equipo; el tope se aplica en cada etapa del RK2, sin sobreimpulso dependiente de dt (R3-01). La ganancia reproduce el retardo inspiratorio y el producto presión-tiempo del Engström en el banco de Thille 2009, no una medida del R860; sin sobreimpulso ni oscilación | P (tope D ficha 2014; ganancia calibrada con C04, E-100; forma U-30) |
| Apertura de la válvula espiratoria en 110 ms (0 en el banco) | La Pva no salta de Ppico a PEEP: pierde primero lo resistivo y luego baja mientras la válvula abre; el flujo espiratorio alcanza su pico tras la apertura. 110 ms es lo que midió Pinède (2021) con el Carescape (0,105–0,110 s; de 0,072 a 0,145 s entre siete ventiladores de UCI) | D el tiempo (C07); P la forma de la caída de resistencia (E-052, U-42) |
| Válvula espiratoria con flujo de base programable (2–10 L/min, 3 por omisión) y resistencia de rama espiratoria (0–6 cmH₂O·s/L, 3 por omisión, 0 en el banco analítico) | Con 0 el flujo espiratorio pico no está acotado (picos irreales con Rexp muy baja); con resistencia de rama queda acotado y la Pva sube sobre PEEP al espirar | D rangos y flujo de base de fábrica; P resistencia por omisión (E-038, E-041) |
| Circuito ideal en la inspiración: sin resistencia de rama inspiratoria ni compliance del circuito | El R860 las mide en el System Check y las compensa (URM SW10 6-6; 1,98–2,41 mL/cmH₂O y 3,00–5,93 cmH₂O·s/L, 13-21): la Pva y el VT que muestra son los de la vía aérea, que es lo que dibuja el simulador | D (E-121) |
| Disparo por flujo o por presión, referido a la PEEP programada | Sin compensación de fugas ni ventana de disparo del 80 % de Tesp | D existencia; P detalle (E-039) |
| Esfuerzo como pulso de Pmus independiente del reloj del ventilador, con dos formas ('halfSine' y 'riseRelax') | Reproduce disparo, asincronía por fase y mesetas inestables, no la modulación neural real ni la respuesta al CO₂ | P |
| Compensación del VT en VC: tras una respiración recortada por Plimit, la siguiente sube el flujo en la proporción del déficit (≤ ×1,5 por respiración, hasta 160 L/min) y al completar el VT hace pausa | El equipo «adjusts the delivered inspiratory flow as needed to maintain the set tidal volume» (URM SW10 5-11; JB72469XX); si ni con el flujo máximo cabe bajo Plimit, el VT sigue corto con «VT no entregado» | D el comportamiento; P las ganancias (E-124, U-19) |
| Canal de volumen con dispersión de lectura (±2,5 % por ciclo) separado del volumen verdadero | VTesp y VMesp mostrados cambian entre ciclos aunque el modelo entregue exactamente el VT programado; las referencias analíticas del banco se leen del volumen verdadero, con el ruido apagado | D envolvente ±10 % (ficha 2014); P dispersión típica (E-042, U-36) |
| Sigmoide unívoca más reclutamiento opcional con histéresis (`recruit`): una fracción `frac` de la capacidad elástica está cerrada mientras la distensión no supere `pOpen`; abierta, se conserva hasta caer de `pClose` (< `pOpen`). Apertura y cierre exponenciales (`tauOpenS`, `tauCloseS`); capacidad efectiva C·(1 + r·frac), también sobre la sigmoide | La PEEP decremental ya se puede enseñar: en banco, con pOpen 28/pClose 9/frac 0,6 y C basal 30, la Cstat medida a PEEP ≤ 12 vale 30 mL/cmH₂O sin haber abierto y ≈ 48 tras mantener PEEP 20 — la misma consigna, compliances distintas según la historia. Una oclusión sostenida recluta y su meseta cae al abrirse. Un único par de umbrales por compartimento: no hay continuo de unidades con umbrales dispersos | P (U-47 resuelta, E-093) |
| Espiración activa como medio seno negativo opcional (`expAmplitude`), que arranca al final de la inspiración neural y se suma a la cola de relajación | Reproduce vaciamiento bajo la FRC, pico espiratorio mayor y meseta inestable por contracción espiratoria; en PC/PS la fuente de presión absorbe el flujo negativo con Pva fija (válvula espiratoria ideal); no hay frenado espiratorio | P (U-48 parcialmente cerrada) |
| Disparo reverso (entrainment): cada respiración de máquina ('mandatory'/'backup') evoca una contracción 'riseRelax' a `delayS` del inicio de la insuflación, una de cada `ratio` | El apilamiento emerge del mecanismo normal del disparo: si la evocada sobrevive al ciclado, su demanda cruza el umbral y apila una respiración asistida. SC-24 usa la mediana de Baedorf Kassis 2021 (elastancia 29, VT 450, FR 30, PEEP 14): con Pmus 8 y latencia 0,5 s —su fenotipo a mitad del ciclo, 0,47 s— todas las respiraciones son 'mandatory'; con 0,8 s aparecen asistidas apiladas sobre un pulmón sin vaciar. El umbral no se programa: con la rama espiratoria del equipo cae entre 0,7 y 0,8 s con Pmus 8–9 (Pmus 7 todavía no apila), algo más tarde que el fenotipo con apilamiento del estudio (0,68 s, Pmus 7,4) | D las latencias y la mecánica (C05); P la forma del pulso (U-54) |
| Ciclado del soporte resuelto al final del paso de 4 ms; Ti máximo 4 s (Tsupp del equipo) y corte por presión sobre PEEP + PS + 2,5 cmH₂O; respaldo del equipo (A/C PC a 12/min) por apnea o VMesp bajo, que sigue hasta confirmar el modo | El flujo de ciclado queda hasta un paso por debajo del porcentaje exacto (≈ 0,4 % del pico con τ 0,5 s); un equipo real fija su propio tope de tiempo y su propia salida del respaldo, no publicados | P (E-085, U-52) |
| Retardo de respuesta del disparo: 40 ms tras el cruce del umbral, el mismo por flujo y por presión, sin dinámica de válvula ni compensación | Del inicio del esfuerzo a la presurización el modelo da ≈ 44 ms con esfuerzo fuerte y ≈ 52 con débil (disparo por flujo de 1 L/min, PS 10, PEEP 5), como el banco de ventiladores de UCI de Thille 2009 (media 58 ms, 42–88; < 50 con el Engström de GE). El disparo por presión es más lento sin retardo propio: el esfuerzo tiene que hundir la Pva hasta el umbral (≈ 112 ms con −1). En ese lapso el paciente sigue tirando del flujo de base: con Pmus 8 y flujo de base 4 L/min la Pva cae ≈ 1 cmH₂O bajo PEEP, ≈ 3 con disparo por presión a −2. Es el **trabajo de disparo** que se ve en la curva de presión. Con el lazo de presión del equipo (§3.1) la Pva queda bajo PEEP 52–84 ms en total según esfuerzo y soporte, media 66 (banco: < 70 con el Engström, media 94), y el tramo se alarga con esfuerzos muy fuertes y soporte bajo, como en el banco | P (E-086, E-091, U-53); D el rango de banco (C04) |
| Regulador de PEEP con ancho de banda finito: caída K·(demanda no compensada) con K = 3 cmH₂O·s/L y recuperación integral τ = 0,1 s | Una demanda inspiratoria repentina del paciente hunde la Pva transitoriamente y el regulador la repone en régimen (medido: 0,74 con Pmus 8 y base 8 L/min; 3,9 con Pmus 12; 1,6 con base 4). La caída sólo aparece cuando el esfuerzo tira gas (supera la PEEP intrínseca); un esfuerzo que no llega deja la muesca sólo en el **flujo**. Ancho de banda real del equipo no publicado | P (E-091, U-43) |
| Con dos unidades, lo que el equipo mide no es lo que el pulmón tiene | Es una propiedad del sistema real, no un defecto del modelo, y por eso importa enseñarla: en SC-17 una oclusión de 2 o 3 s no se acepta (la presión aún cae), una de 5 s da Cstat 50,9 frente a 60 verdadera (−15 %) y una resistencia aparente (Ppico−Pplat)/Q de 12,7 frente a 4,88 del paralelo; a 15 s, 54,8 y 14,4. **La fórmula que enseña SC-01 no vale en SC-17**: la lección lo enseña y la casilla añade «aprox.» a la unidad | D el fenómeno; la advertencia, en la lección y en la casilla (U-49) |
| Pulmón y pared torácica por separado como canal derivado: Pes = pesOffset + V/Ccw − Pmus y PL = Palv − Pes, con la pared lineal, sin gradiente gravitatorio y pesOffset = −3 cmH₂O | La Pes y la PL se leen del estado y no lo realimentan: la mecánica, las curvas del equipo y la huella HUE-01 no cambian. Una sola presión pleural para todo el pulmón: no hay región dependiente ni no dependiente, y la Pes no lleva el artefacto del peso del mediastino. Con este pesOffset la PL teleespiratoria del modelo no sale negativa, como sí se mide en algunos críticos en decúbito. El viscoelástico y la sigmoide son del pulmón; la pared no los tiene. Con dos unidades la Palv es la de la principal (§ «Presión esofágica y transpulmonar simuladas») | P (E-135) |
| Oxigenación de modelo | PaO₂ y SaO₂ salen de una mezcla venosa (§ «Oxigenación de modelo»), en el panel y no en el monitor. No hay SpO₂ en el equipo ni EtCO₂. La PaCO₂ y el pH son de modelo (§10), derivados de la ventilación alveolar, y no realimentan la mecánica | — |
| Sin datos de pacientes reales | Todas las cifras son analíticas o sintéticas; el simulador no valida ajustes clínicos ni pretende fidelidad numérica con el equipo (U-18) | — |

**Presión esofágica y transpulmonar simuladas (E-135).** El equipo no mide presión esofágica: el simulador la deriva del modelo para enseñar qué parte de la presión de la vía aérea distiende el pulmón. `patient.ts` separa la presión elástica del sistema en la de la pared, V/Ccw, y la del pulmón, Pel(V) − V/Ccw; la compliance de la pared es el mismo parámetro que fija la transmisión pleural del corazón-pulmón (200 mL/cmH₂O por omisión), así que endurecerla mueve a la vez la Pes y el gasto, y la transmisión de la circulación queda idéntica a la de antes (BM-PL-06).

    Pes = pesOffset + V/Ccw − Pmus        Palv = Pel(V) − Pmus        PL = Palv − Pes = Pel(V) − V/Ccw − pesOffset

La Pmus incluye el latido, que la ecuación de movimiento suma al músculo: los dos actúan sobre la pleura, aparecen en la Pes y se cancelan en la PL. **Signo y origen de pesOffset (P):** es la Pes a volumen de relajación del sistema respiratorio y sin músculo, −3 cmH₂O, subatmosférica porque en reposo el pulmón tira hacia dentro y la pared hacia fuera; con P0 = 0 deja una PL de reposo de +3. Es una elección del simulador entre los ≈ −5 de un adulto erguido y la presión pleural más alta en decúbito, no una calibración: el número absoluto de la Pes y de la PL,ee enseña el método, no reproduce a un paciente.

Los bloqueos publican tres valores, rotulados como del modelo en la tabla de mediciones (grupo «Esofágica simulada · modelo», al final de la segunda tabla). El bloqueo espiratorio, la **PL teleespiratoria** por el método directo, PEEPtot − Pes,ee. El inspiratorio, la **PL de meseta** por cociente de elastancias, Pplat·(1 − ΔPes/ΔP), y la **ΔPL**, ΔP − ΔPes; ΔP es la misma resta de la presión motriz, y ΔPes se toma contra la Pes,ee del bloqueo espiratorio previo cuando la presión motriz usó su PEEPtot, o contra la Pes del volumen del inicio de esa inspiración con el músculo relajado. Relajado aunque el paciente haya disparado la respiración: en ese instante la Pmus ya es > 0, y restarla inflaba ΔPes (en VC asistida con Pmus 4 y oclusión pasiva, ΔPL 6,06 en vez de 7,53; ahora 7,53, BM-PL-08). La Pes de la meseta se lee sin el latido, como la Pplat. Con músculo activo durante la oclusión (BM-PL-07), o con una pared casi tan distensible como el sistema (Crs/Ccw o ΔPes/ΔP ≥ 0,9, el mismo tope que la transmisión pleural), no se publican y la fila dice por qué.

**Dos métodos, dos PL de meseta.** La ΔPL es la misma por los dos; la PL de meseta no. La de la tabla, rotulada «(cociente)», es la del cociente de elastancias. La del método directo, Pplat − Pes,plat, es la PL teleespiratoria más la ΔPL y es la que dibuja la curva al final de la meseta. Difieren en PEEPtot·ΔPes/ΔP − Pes,ee: en CC-03 con VT 600 y la pared normal, 11,6 + 20,0 = 31,6 por el método directo frente a 29,2 por cociente; con la pared de 67, 7,5 + 14,0 = 21,5 frente a 20,4 (BM-PL-09). La ayuda de la fila lo dice con estas cifras: es la discrepancia que se ve en la clínica entre los dos métodos. En el banco lineal pasivo ΔPL = ΔP·(1 − Crs/Ccw) con error < 1e-9 (BM-PL-02). En CC-03 con VT 600 la misma Pplat de 33,3 es una PL de meseta de 29,0 con la pared normal y de 20,4 con una pared de 67 mL/cmH₂O (BM-PL-03). Con esfuerzo la vía aérea subestima lo que ve el pulmón: en PS 5 con Pmus 15 la Pva sube 5,0 y la PL 11,0 (BM-PL-04), el mecanismo de la lesión autoinfligida. Con Pmus 0 la Pes sólo sigue al volumen y al latido (BM-PL-05).

La **curva Pes/PL** es un cuarto panel bajo las tres del equipo, sólo líneas y con su rótulo «simuladas · modelo»; está apagada por omisión y se enciende en «Personalizar vista» → «Ayudas visuales». Las casillas del monitor no cambian. Con la pared más distensible que la compliance local del sistema (Crs/Ccw ≥ 0,9; el deslizador de la pared llega a 30 mL/cmH₂O), la PL bajaría al inflar, una compliance pulmonar negativa: el motor no publica el canal (NaN), la curva se corta y su rótulo dice «pared fuera del modelo» (BM-PL-10, PLU-03). Ningún escenario llega a ese tope con su pared (el mayor Crs/Ccw local en 30 s está por debajo de 0,6). La Pes y la PL no van al CSV de la señal, que es la del equipo (PLU-04).

**Valores de referencia (presets del panel docente, U-37).** Los deslizadores de E₂/τ₂ y K₂ valen 0 por omisión en el banco y en los escenarios de lección, que enseñan ecuaciones; **los casos clínicos sí los usan**: cada paciente lleva su tubo (8,0 mm en los hombres, 7,5 en las mujeres) y tejido viscoelástico (el sano; en el SDRA, 2× el sano, E₂ 6, el extremo bajo del rango, con el que un bloqueo de 3 s es estable; el de 2 s lo es en CC-04, no en CC-03). El panel ofrece presets fisiológicos: «Adulto sano» (E₂ 3 cmH₂O/L, τ₂ 1,1 s; sistema respiratorio total anestesiado-paralizado, D’Angelo 1989/1991, oclusión rápida a flujo constante) y «Restrictivo / SDRA» (E₂ 9, τ₂ 1,0 s; 2–3× la sana) — cifras aproximadas de literatura (P). Para el tubo endotraqueal, el preset fija el K₂ inspiratorio por diámetro interno según el método de oclusión (Anaesth Intensive Care 2011;39:410, D): 2,4 cmH₂O/(L/s)² en 9,0 mm hasta 12,8 en 6,5 mm; el término lineal K₁ del tubo se considera incluido en la resistencia del paciente (P). Con el preset sano y VC 500 mL a 0,5 L/s, una oclusión de 3 s da P1−P2 ≈ 0,87 cmH₂O (≈ 2,6 con SDRA); el TET 7,0 mm sube la Ppico ≈ 2,3 cmH₂O a 0,5 L/s (`tests/bench/viscoelasticoReferencia.test.ts`, BM-VE).

**Oscilación cardiogénica (casos clínicos).** Los pacientes de los casos laten: una presión sinusoidal de 0,45 cmH₂O a 80/min en el pulmón, que con una mecánica típica mueve ≈ ±2 L/min el flujo de la vía aérea al final de la espiración, como el grupo sin autodisparo de Imanaka (2000: 2,0 ± 0,9 L/min; 4,7 ± 1,3 en los que se autodisparaban con 1 L/min). No es esfuerzo: el equipo no la cuenta como músculo. Las maniobras se leen descontándolo, como lo hace el clínico: la meseta y la PEEP total son la media del último ciclo cardíaco, y la constante de tiempo se ajusta junto con una sinusoide a esa frecuencia (con la recta sola el latido bajaba la bondad del ajuste de 0,999 a 0,98 y ya no separaba un vaciamiento exponencial de uno que no lo es). Por eso un bloqueo espiratorio con tejido viscoelástico necesita ≈ 4 s. Los escenarios de lección no laten: en el pulmón didáctico de dos unidades (SC-17, una con R 5) el latido, que entra y sale por caminos de resistencia distinta (el regulador de PEEP y la rama espiratoria), bombeaba 57 mL hacia el pulmón y subía 1 cmH₂O la PEEP total; en los pacientes de los casos el efecto es menor de 4 mL.

Por omisión los escenarios usan la forma 'riseRelax': Pmus sube como cuarto de seno hasta el pico en `tiS` y relaja exponencialmente con τ = 0,15 s (P); la forma 'halfSine' sigue disponible. La variabilidad respiración a respiración es opcional y determinista (`variability`; SC-19 usa la de quien respira bien con soporte, ±35 % de amplitud y ±20 % de período, y CC-06/CC-08 la reducida de un destete difícil, ±12 % de amplitud, según Wysocki 2006): la amplitud y el período de cada esfuerzo se escalan ±frac con un generador de semilla de sesión, así que reproducir una sesión repite exactamente la misma secuencia de esfuerzos (P); sin `variability` el esfuerzo queda perfectamente periódico, como antes.

**Espiración activa (opcional).** El parámetro `expAmplitude` (panel docente «Esfuerzo espiratorio», 0–15 cmH₂O) añade una contracción espiratoria como Pmus NEGATIVA en medio seno `−A·sen(π·τe/Te)` que arranca al final de la inspiración neural (τ = tiS) con duración `expTiS` (0,6 s por omisión, tope 0,8·(período − tiS)); se suma a la cola de relajación, así que la suma pasa por cero sin discontinuidad, y con variabilidad se escala por el mismo factor de amplitud del ciclo (la serie del sorteo no cambia). En fuente de presión (PC/PS/espiración) la válvula espiratoria se trata como regulador ideal: la Pva queda fija y el flujo negativo lo absorbe la fuente (simplificación declarada). Cifras del banco BM-EA (`tests/bench/espiracionActiva.test.ts`; pulmón lineal C 0,05, R 10, VC 500 mL, esfuerzo neural 8 cmH₂O a 12/min, expAmplitude 8): pico de flujo espiratorio −1,17 frente a −0,59 L/s pasivo (+98 %); el pulmón baja de su FRC durante el pulso (V_min 0,2501 frente a 0,2504 L pasivo; con amplitud 15 cae a 0,104 L y el VTe mostrado 0,605 > VTi). Con limitación al flujo espiratorio (Pcrit 8, Rus 50 %) el flujo a **volumen igual** no crece — el tope (Pel − Pcrit)/Rus es independiente del esfuerzo — aunque el pico temprano sí sube porque a volumen alto el tope queda holgado: ese contraste es el punto docente.

## 9. Circuito compresible no compensado (opcional)

El parámetro `circuitComplianceLPerCmH2O` (panel docente «Compliance no compensada», 0–5 mL/cmH₂O) da a la tubuladura una distensibilidad Cc que retiene un volumen **V_circ = Cc·Py** referido al ambiente, con Py la presión del nodo en la pieza en Y. El sensor de flujo está del lado de la máquina, igual que con la fuga, así que el flujo mostrado es **Q_mostrado = Q_pulmón + Q_fuga + dV_circ/dt**: el VTi de pantalla sigue siendo el ajustado y el VTe recupera el gas comprimido, pero el pulmón recibe menos de lo entregado — la meseta baja y la Cstat medida por bloqueo sale ≈ C + Cc, que es el punto docente (el circuito «infla» la compliance medida y en tubuladuras pediátricas roba parte del VT).

En VC la presión del nodo se resuelve por bisección a cada paso: Py tal que `Paw(qSet − Cc·(Py − Py_prev)/h) = Py` (función decreciente, raíz única), y el pulmón integra con `qPulmón`. En la pausa inspiratoria el circuito y el pulmón equilibran en el primer paso de la oclusión: Py cae hasta `Pel(V + ΔV) = Py` con `ΔV = Cc·(Py_prev − Py)` (tau de transferencia ≪ paso; el intercambio no se dibuja en el sensor). En las fases de presión (PC, PS, espiración, espera) la fuente fija el nodo y la (de)compresión se aplica como `delta = clamp(Cc·Py − V_circ, ±Q_actuador·h − Q_otro·h)` repartida en varios pasos, contada en el flujo y en el VTe mostrados: pulmón, fuga y circuito comparten un solo presupuesto, así que el flujo total del sensor nunca supera el tope del actuador (antes la compresión tenía tope propio y el sensor llegaba a 2×160 L/min).

Por omisión Cc = 0: el circuito verificado. El R860 mide en el System Check la fuga, la compliance y la resistencia del circuito, que debe hacerse con el circuito y los accesorios que se usarán, y usa esos datos «for all internal compensations»; si no se hizo con el circuito actual, usa los del último y avisa que la entrega y la monitorización pueden ser inexactas (URM SW10, 6-5 a 6-7; R21, E-108). Los circuitos adultos recomendados tienen 1,977–2,411 mL/cmH₂O (13-21), y el equipo admite hasta 8. Con Cc > 0 el panel docente representa la parte que el equipo no compensa, como un circuito cambiado después del System Check: es la fila del manual «VT, compliance and resistance values are not accurate · System Check was not done with the current patient circuit» (5-13). El algoritmo de compensación no está publicado (P).

Simplificaciones declaradas: no hay inertancia ni ondas de presión; en las fases de presión Py no se recalcula por la compliance (la fuente fija el nodo, se ignora el acople con la resistencia espiratoria); con dos unidades el reparto del gas comprimido igualó presiones estáticas. Banco BM-CC en `tests/bench/circuito.test.ts` (tabla del §7).

## 10. Gasometría de modelo (docente)

El motor deriva una PaCO₂ y un pH del paciente virtual a partir de la ventilación que **recibe el pulmón**. No es una medición del ventilador —el equipo no mide gases arteriales— y por eso no aparece en el monitor: se lee en Aula · Fundamentos · Ventilación, rotulada «Gasometría (modelo)» (E-096, P). No realimenta la mecánica: las curvas y las mediciones son idénticas con cualquier gasometría.

**Ventilación alveolar.** El espacio muerto fisiológico tiene dos partes (Fletcher 1981): el de la **vía aérea** (VDaw), en serie, y el **alveolar**, unidades ventiladas con poca o ninguna perfusión. La vía aérea se sigue como un tapón que se llena y se vacía en orden: al espirar sale primero el gas inspirado que quedó en ella y después el alveolar; al inspirar, el gas alveolar que quedó en la vía aérea vuelve al alvéolo antes que el fresco. Así una respiración regular ventila VT − VDaw, dos respiraciones apiladas pagan la vía aérea una sola vez, y el volumen que mueve un esfuerzo que no dispara (o una oscilación) entra y sale de la vía aérea sin ventilar. Del gas alveolar que sale, la fracción alveolar f no lleva CO₂: **V̇A = (VT − VDaw)·(1 − f)·FR**. La vía aérea pesa más cuanto menor es el VT; la parte alveolar recorta lo mismo con cualquier VT. Cuenta el volumen que sale del pulmón (las dos unidades juntas, de modo que el pendelluft entre ellas no suma): la fuga y el gas comprimido en el circuito pasan por el sensor del ventilador pero no por el alvéolo, así que no ventilan. La V̇A publicada es la de las últimas respiraciones (hasta tres, del último minuto) sobre el tiempo que cubren, sin contar el de los bloqueos —una maniobra de medición no cambia el equilibrio de la ventilación programada, aunque la PaCO₂ sí sube mientras dura—, de modo que el equilibrio que se muestra y que evalúan los casos es el de la ventilación de ahora y responde en pocas respiraciones a un cambio; en apnea el tiempo sin respiraciones cuenta y la V̇A cae hasta 0 (E-094, P).

**Equilibrio y cinética.** Dos compartimentos de CO₂ unidos por la sangre (Farhi y Rahn): el **pulmón** (gas alveolar y tejido pulmonar, capacidad C_p = 3 L equivalentes) y la **sangre venosa y los tejidos** (C_t = C − C_p):

    C_t · dPvCO₂/dt = 0,863 · VCO₂ − G · (PvCO₂ − PACO₂)
    C_p · dPACO₂/dt = G · (PvCO₂ − PACO₂) − V̇A · PACO₂
    pH = 6,1 + log10(HCO₃⁻ / (0,03 · PaCO₂))
    HCO₃⁻ = HCO₃⁻habitual + 0,1·(PaCO₂ − PaCO₂habitual) si sube; + 0,2·(PaCO₂ − PaCO₂habitual) si baja

La producción entra en los tejidos; la sangre la lleva al pulmón con una conductancia G fija (gasto cardíaco por la pendiente de la curva de disociación), elegida para que en reposo la venosa mixta quede 6 mmHg por encima de la arterial (46 frente a 40, D-secundario de libro de texto): G = 0,863·200/6 ≈ 29 L/min, y con otra producción el gradiente cambia en proporción, como por Fick. Cada respiración lava la fracción VA/C_p del pulmón, así que el alvéolo sube y baja ≈ 4 mmHg en cada ciclo; la PaCO₂ que se informa es la de una muestra arterial, esa oscilación promediada por la mezcla en la sangre y los segundos de la extracción (constante de 10 s, P): queda en ±0,1 mmHg. En equilibrio sigue la ecuación de la ventilación alveolar, PaCO₂ = 0,863·VCO₂/V̇A (VCO₂ en mL/min STPD, V̇A en L/min BTPS; 0,863 = 760·(310/273)/1000). Las constantes de tiempo no son parámetros: salen del modelo. El tramo rápido (el pulmón alcanza a la sangre venosa) dura ≈ 5 s; el lento (los tejidos) vale τ ≈ C_t·(1/V̇A + 1/G): 11,6 min a V̇A 4,4 L/min, 6,5 min con la ventilación doble y 22 min con la mitad, más lento cuanto menos se ventila (E-095, E-114). Ésas son las del adulto real; el simulador las recorre ≈ 10 veces más deprisa (ver «Aceleración docente», más abajo).

| Parámetro (`patient.gas`) | Adulto de referencia | Rango validado |
| --- | --- | --- |
| VCO₂ (`vco2MlMin`) | 200 mL/min | 50–600 |
| Espacio muerto de la vía aérea (`deadspaceL`) | 165 mL | 0–600 mL |
| Espacio muerto alveolar (`alveolarDeadspaceFrac`, VDalv/VTalv) | 0,12 | 0–0,8 |
| HCO₃⁻ habitual (`hco3`) | 24 mEq/L | 5–50 |
| PaCO₂ habitual (`paco2Basal`) | 40 mmHg (EPOC hipercápnico: 60) | 20–100 |
| Depósitos en total (`storeL`, pulmón más tejidos) | 45 L | 5–200 |

La vía aérea (165 mL) y la fracción alveolar (0,12) salen de las dos medianas de Fletcher y Jonson (1984) en adultos anestesiados y ventilados —VD/VT 0,44 con VT 0,45 L y 0,31 con 0,75 L, con la vía aérea constante—; la fracción alveolar real baja algo con el VT, y aquí es constante (P). Los casos con enfermedad cambian sobre todo la fracción alveolar: 0,30 en el EPOC y 0,35 en el SDRA (VD/VT ≈ 0,6 con VT de 6 mL/kg, en torno a la media de 0,58 de Nuckton).

Con esos valores la **apnea** reproduce la forma medida en anestesiados con el tubo ocluido: +8,1 mmHg el primer minuto (el pulmón se pone a la altura de la sangre venosa en segundos) y 3,8 mmHg/min después (0,863·VCO₂/C), frente a +9,8 ± 1,9 y 3,4–4,4 de Kobayashi (1994) y +12 y 3,4 de Stock (1989), aproximación por tramos de una curva logarítmica (E-114, D). Tras una **hiperventilación aguda** la venosa se queda atrás, el gradiente venoarterial se abre y el primer minuto de apnea sube más, como halló Gentz (1998); con la hipocapnia ya asentada el gradiente vuelve a 6 y la subida es la misma. Tras un **cambio de ventilación** de ±10 % la PaCO₂ apenas se mueve en las diez primeras respiraciones y recorre la mayor parte del camino en 20 min, más despacio al bajar la ventilación que al subirla, como describió Taskar (1995): la gasometría de control se pide a los 20–30 minutos, no tras la siguiente respiración. La PaCO₂ inicial es la de equilibrio con la ventilación de los primeros segundos.

**Aceleración docente (E-128, P).** Todo lo anterior describe al adulto real, y así se comprueba (aceleración 1). Esperar 20–30 minutos delante de un simulador no enseña nada, así que el simulador divide el depósito de la sangre y los tejidos por 20 (`ACELERACION_TEJIDOS`): el equilibrio, que no depende de los depósitos, es el mismo, y el camino hacia él se recorre ≈ 10 veces más deprisa —τ lenta de 1,2 min a V̇A 4,4 L/min, 0,6 con la ventilación doble y 2,3 con la mitad—. El pulmón no se toca: con uno más pequeño, el lavado de cada respiración agranda la oscilación alveolar y su media deja de ser el equilibrio; por eso la aceleración del camino no llega a 20 y va de 9 a 11 veces con V̇A de 2 a 9 L/min. La apnea también va más rápido: ≈ 34 mmHg/min pasado el primer minuto, en lugar de 3,8. La interfaz lo dice donde se lee la PaCO₂ («≈ 10× más rápido» junto a «modelo», en la cabecera de la gasometría del panel), en «Datos del modelo» y en Aula · Fundamentos · Ventilación.

| Comprobación (`tests/unit/gasometria.test.ts`) | Valor |
| --- | --- |
| Banco SC-01: VT 500 mL, 15/min, VDaw 165 mL, f 0,12 | V̇A 4,4 L/min · PaCO₂ 39 mmHg · pH 7,41 · VD/VT 0,41 |
| Fletcher y Jonson: VT 0,45 y 0,75 L | VD/VT fisiológica 0,44 y 0,31 (sus dos medianas) |
| Un esfuerzo que mete y saca 80 mL a mitad de la espiración | misma V̇A que sin esfuerzo |
| Mismo volumen minuto con VT 0,75 × 10 y 0,375 × 20 | V̇A × 0,33 si todo el espacio muerto es de vía aérea (300 mL); × 1 si es alveolar (f 0,4) |
| PaCO₂ 40 con HCO₃⁻ 24 | pH 7,40 |
| Apnea desde el equilibrio | +8,1 mmHg el primer minuto, 3,8 mmHg/min después (Kobayashi 9,8 ± 1,9 y 3,4–4,4; Stock 12 y 3,4) |
| En equilibrio, venosa − arterial | 6 mmHg; × 1,25 con VCO₂ 250 |
| Apnea tras 5 min de hiperventilación (VT 0,8) | gradiente y subida del primer minuto mayores; tras 30 min, iguales que en eucapnia |
| VT ± 10 % | < 20 % del camino en 10 respiraciones, > 70 % en 20 min; τ lenta 30 % mayor al bajar |
| Duplicar la FR, pasado el tramo rápido, una τ lenta después | ≈ 63 % del camino al nuevo equilibrio |
| Muestra arterial frente al alvéolo, en un ciclo | < 0,3 mmHg frente a > 2 mmHg |
| Mecánica con VCO₂ 400 y VD 300 frente al banco | idéntica |
| Aceleración docente: τ lenta del adulto real ÷ la del simulador, V̇A 2–9 L/min | 9–11 (GAS-09) |
| VT de 500 a 400: lo que el adulto recorre en 20 min, el simulador en 2 | misma fracción del camino (± 0,1) y mismo equilibrio |
| Banco: FR de 15 a 10 | > 90 % del camino en 5 min (en el adulto real, τ > 15 min) |

**Tamponamiento agudo.** El bicarbonato del paciente es el de su PaCO₂ habitual; cuando la PaCO₂ se aparta de ella, los tampones no bicarbonato lo mueven en minutos según las reglas clásicas de Boston: +1 mEq/L por cada 10 mmHg de hipercapnia aguda (Brackett 1965) y −2 por cada 10 mmHg de hipocapnia aguda (Arbus 1969). Con PaCO₂ 60 en un sano el pH sale ≈ 7,26 (con el bicarbonato fijo salía 7,23). En el EPOC hipercápnico crónico de los casos el bicarbonato habitual es 32 a una PaCO₂ habitual de 60 (la compensación renal de +4 mEq/L por cada 10 mmHg): hiperventilado hasta 37 en minutos queda en ≈ 27 y el pH en ≈ 7,49, no en el 7,56 que daba el 32 fijo. La compensación renal (días) no se modela.

Simplificaciones declaradas: dos compartimentos y no los varios de los tejidos (en una apnea larga la subida real se va frenando a medida que entran los depósitos lentos, el músculo y el hueso); conductancia de la sangre fija (el gasto cardíaco no cambia con la hipercapnia); el primer minuto de apnea queda algo por debajo de lo medido, porque faltan el colapso del pulmón que absorbe O₂ con el tubo ocluido y el efecto Haldane; fracción alveolar de espacio muerto constante (la real baja algo con el VT; las dos medianas de Fletcher y Jonson no permiten separar cuánto, y su texto completo no fue accesible); sin mezcla parcial en el espacio muerto (una respiración menor que VD no ventila nada). La oxigenación tiene su propio modelo (§ oxigenación) y no realimenta el CO₂.

## 11. Lo que muestra el equipo: curva de volumen y alarmas

**Curva de volumen** (E-107). Es la del ventilador: la integral con signo del flujo de su sensor desde el inicio de la respiración, lo entregado menos lo que vuelve, reiniciada en cada respiración (URM SW10, 9-8: las curvas muestran «patient respiratory data received by the ventilator»). Sin fuga coincide con el volumen del pulmón. Con fuga, la rama espiratoria no vuelve a cero: termina en VTi − VTe y salta a cero con la respiración siguiente, que es como se reconoce una fuga en la curva. El volumen verdadero del pulmón sigue en los datos del modelo.

**Alarmas** (E-105, E-106; URM SW10, capítulo 8). Prioridades de la lista del equipo:

| Prioridad | Alarmas |
| --- | --- |
| Alta | Ppico alta (Pmáx), Ppico baja, apnea, paciente desconectado, VMesp alto y bajo, FR baja, FiO₂ alta y baja, PEEPe baja |
| Media | VTesp alto y bajo, FR alta, PEEPe alta |

| Regla del equipo | Qué hace el simulador |
| --- | --- |
| VTesp bajo «for 3 breaths» | Se activa cuando las tres últimas respiraciones están bajo el límite vigente |
| Retardo de 60 s tras un bloqueo | VMesp bajo, FR baja y FiO₂ no se activan en el minuto siguiente: la respiración ocluida alarga la ventana de VMesp y FR |
| Retardo de 60 s tras cambiar la FiO₂ | Las de FiO₂ esperan a que el sensor siga al mezclador (también con ↑O₂, P) |
| Retardo al pasar de espera a ventilar | 60 s las de volumen, FR, PEEPe y FiO₂; 10 s la desconexión. Cargar un escenario no cuenta: el paciente ya estaba ventilado |
| No habilitadas durante un bloqueo | Apnea, VMesp bajo y FR baja; Ppico baja en el espiratorio |
| Filtros | La desconexión retira la apnea, Ppico baja, VTesp bajo, VMesp bajo, FR baja y FiO₂ baja; la apnea, las de volumen y FR baja; Ppico alta, Ppico baja. La condición se sigue evaluando: sólo sale de la lista y de la banda |
| «Alarm limit always shows when an alarm occurs» (8-6) | La casilla en alarma muestra el límite violado («Mín. 600»), aunque los límites estén ocultos |
| Respiración manual: «0.25 second pause between delivery of breaths» (7-9) | Se pide en cualquier fase y se entrega tras 0,25 s de espiración; en CPAP/PS, con los ajustes de respaldo |

**Números del monitor** (E-109; URM SW10 13-22 a 13-24). Ppico, Pplat, Pmedia, PEEPe y los volúmenes son los de la última respiración. FR y VMesp, con sus variantes espontáneas, son el valor corrido del último minuto más una respiración, como en el equipo; antes eran las 8 últimas respiraciones. Así, tras un cambio, tardan un minuto en asentarse, y una respiración ocluida pesa en ellos ese minuto, que es por qué el equipo retiene 60 s sus alarmas tras un bloqueo. La resolución es la de la pantalla del equipo: VMesp en pasos de 0,01 L/min hasta 1 y de 0,1 desde ahí; VT en pasos de 0,1 mL bajo 50. La FiO₂ del monitor sigue la cadena del equipo (E-112): el mezclador llega al 90 % de un cambio en menos de 30 s (constante de 8 s), el sensor lo sigue y la pantalla muestra la media móvil de 10 s del sensor (URM SW10 13-21 y 13-24). Sigue siendo P el enclavamiento de las alarmas (U-11).

## Fuentes verificadas

1. Messina Z, Olarewaju O. *Pressure Controlled Ventilation*. StatPearls [Internet], NCBI Bookshelf; última actualización 31 de julio de 2023. https://www.ncbi.nlm.nih.gov/books/NBK555897/ — leído: flujo dinámico con presión en meseta; VT dependiente de C, R, esfuerzo, I:E y rampa; Tinsp determina el VT; flujo que no vuelve a cero como signo de Tinsp insuficiente.
2. Mellema MS. *Ventilator Waveforms*. Topics in Companion Animal Medicine 2013;28(3):112–123. doi:10.1053/j.tcam.2013.04.001. PDF docente (Cornell): https://confluence.cornell.edu/download/attachments/272203844/MellemaVentWaveforms.pdf — leído íntegro: escalón y subida de presión con flujo constante, PIP → Pplat en el bloqueo, flujo espiratorio que no vuelve a cero como detección de auto-PEEP sin bloqueo, rama inspiratoria casi vertical en PC y beak por sobredistensión en el P-V. (Contexto veterinario; la mecánica descrita es la general.)
3. Mireles-Cabodevila E, Chatburn RL. *The equation of motion: a brief guide to ventilator adjustment*. European Heart Journal: Acute Cardiovascular Care 2025;14(8):494–496. https://academic.oup.com/ehjacc/article/14/8/494/8195106 — leído: Pvent + Pmus = E·V + R·Q; τ = R·C; ~3 τ ≈ 95 % de la espiración; presión dependiente en VC y flujo/volumen dependientes en PC; Pplat aísla la carga elástica.
4. Chatburn RL. *How to Interpret Ventilator Waveforms Using the Taxonomy for Modes of Mechanical Ventilation*. Respiratory Care 2026;71(6):566–587. doi:10.1177/19433654251395626. PMID 41631602 — registro y resumen verificados en PubMed (E-utilities); el texto completo en SAGE devolvió HTTP 403 durante la verificación, así que sólo se cita por el resumen (derivación de la ecuación de movimiento y procedimiento de interpretación de curvas).
5. Natalini G, et al. *Effect of external PEEP in patients under controlled mechanical ventilation with an auto-PEEP of 5 cmH₂O or higher*. Annals of Intensive Care 2016. https://pmc.ncbi.nlm.nih.gov/articles/PMC4909663/ — leído: auto-PEEP medida como PEEPtot − PEEP aplicada mediante oclusiones teleespiratorias de 4 s; atrapamiento por vaciamiento incompleto y por limitación de flujo, más probable al subir la FR.

Fuentes del equipo (D) ya listadas en `02-diferencias-frente-al-dossier.md`: ficha JB23840CO (2014), curso JB72469XX (2020), guía de resolución de problemas JB79437XX (2020). No se citan fuentes que no se hayan podido abrir.

## Oxigenación de modelo

PaO₂ y SaO₂ se calculan en `src/engine/oxygenation.ts` con una mezcla venosa de tres clases de unidad (Riley y Cournand 1949): ideales, de V/Q bajo y shunt. Como la PaCO₂, son del modelo: están en el panel, nunca en el monitor, y no realimentan la mecánica (OXI-07).

- **Ecuación del gas alveolar**: PAO₂ = FiO₂ · 713 − PaCO₂ / R, con la FiO₂ que entrega el mezclador, la PaCO₂ del motor y R = VCO₂/VO₂ = 0,8. Si la PaCO₂ sube 20 mmHg, la PAO₂ baja 25 (OXI-03).
- **Shunt**: base + reclutable × (1 − fracción reclutada). No ve el gas inspirado. Con un 30 %, pasar de FiO₂ 0,5 a 1,0 sube la PaO₂ de ≈ 66 a ≈ 100 mmHg (OXI-04).
- **V/Q bajo**: el O₂ que entra por la ventilación iguala al que toma su sangre. Con la misma fracción del gasto y sin shunt, la misma subida de FiO₂ lleva la PaO₂ de ≈ 134 a ≈ 566 mmHg (OXI-04).
- **Contenido y Fick**: curva de Severinghaus (1979) y CvO₂ = CaO₂ − VO₂/GC, con el GC del modelo de corazón-pulmón (5 L/min con volemia normal; § siguiente) (OXI-01, OXI-02).
- **Cinética**: la PaO₂ sigue a su equilibrio con τ = 30 s, sin aceleración docente; el cierre de unidades tiene su propia constante (OXI-09).

Banco SC-01: PaO₂ 90 mmHg, SaO₂ 96,9 %, PaO₂/FiO₂ 427, gradiente alveoloarterial 11.

Simplificaciones declaradas: la PAO₂ es de estado estacionario, así que en apnea cae porque sube la PaCO₂ y no porque el pulmón se vacíe de O₂: no sirve para enseñar preoxigenación ni tiempos de desaturación. Tampoco hay efecto Bohr ni atelectasia por absorción. El gasto lo da el modelo de corazón-pulmón (§ siguiente). La PaO₂/FiO₂ sube al bajar la FiO₂ cuando el shunt es alto, como en un paciente: por eso CC-04 exige una FiO₂ mínima.

## Corazón-pulmón de modelo

El gasto cardíaco, la presión arterial media y la entrega de O₂ salen de `src/engine/circulation.ts`. Son del modelo, como la gasometría, y no realimentan la mecánica (CP-07).

- **Retorno venoso de Guyton**: GC = (Pmsf − Pad) / Rrv, y PAM = Pad + GC · Rvs. Con el banco: GC 5 L/min, Pad 4 mmHg, PAM 89 mmHg y un gradiente de retorno de ≈ 7,8 mmHg (CP-02, CP-03).
- **La presión pleural frena el retorno**: sube la Pad en la fracción de la presión media de la vía aérea que llega a la pleura, Cpulmón / (Cpulmón + Cpared). Es 0,25 con 50 mL/cmH₂O y 0,15 en el SDRA de CC-04 (CP-01). La presión abdominal devuelve la mitad de esa subida a la Pmsf.
- **La volemia es la Pmsf**. SC-01 de PEEP 5 a 15: GC 5,0 → 4,4 L/min y PAM 89 → 81. Hipovolémico (Pmsf 9): 3,7 → 3,1 L/min y PAM 67 → 59. Con 28 mL/cmH₂O, la misma PEEP cuesta menos gasto (CP-04).
- **El gasto alimenta la oxigenación**: menos gasto baja la PvO₂, y con shunt, la PaO₂ (CP-05). Entrega de O₂: DO₂ = GC × CaO₂.
- **CC-04 con el pulmón abierto y FiO₂ 0,5**: DO₂ ≈ 994 mL/min a PEEP 10, ≈ 949 a 16 y ≈ 918 a 20, menos que cerrado a PEEP 5 (≈ 957). La mejor PEEP es la más baja que lo mantiene abierto (CP-06, CP-08).

Simplificaciones declaradas: no hay poscarga del ventrículo derecho ni interdependencia ventricular, el mecanismo al que Jardin atribuyó la caída del gasto con la PEEP en el SDRA, así que en un pulmón rígido el modelo la subestima. Tampoco hay reflejos (frecuencia cardíaca, tono venoso), curva arterial ni variación latido a latido. El gasto sigue a su equilibrio con τ = 10 s y usa la presión media de la última respiración (en espera, la de la vía aérea). La transmisión usa la compliance del paciente, no la de la curva ni lo reclutado: en CC-04 queda en 0,15 aunque la Cstat pase de 29 a 43. Con muy poca volemia el gasto toca su suelo de 0,5 L/min y la sangre venosa se queda sin O₂.
