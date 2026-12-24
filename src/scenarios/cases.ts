/**
 * Casos clínicos (Casos · Casos clínicos). Cada uno es un escenario sintético con su bloque `clinical`: viñeta,
 * pregunta, criterios de RESULTADO, revelación y referencias abiertas y leídas (registro en docs/08-casos-clinicos.md).
 * Los números de la viñeta y de la explicación salen del motor con esa mecánica (tests/unit/casosClinicos.test.ts).
 */
import type { EffortParams, SensorParams } from '../domain/types';
import { CARDIAC_REFERENCE, TISSUE_PRESETS, TUBE_PRESETS } from '../domain/mechanicsPresets';
import type { Scenario } from './index';

const passive: EffortParams = { enabled: false, amplitude: 0, ratePerMin: 12, tiS: 0.8, phaseS: 0, shape: 'riseRelax' };
const idealSensors: SensorParams = { fio2TauS: 6, fio2Bias: 0 };
const pubmed = (pmid: string): string => `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
/** Peso corporal predicho del protocolo ARDSNet (kg), con la talla en cm. */
const pbwHombre = (cm: number): number => Math.round((50 + 2.3 * (cm / 2.54 - 60)) * 10) / 10;

/** Fichas de lo que se cita en los casos, el Aula y la ayuda; registro de lo comprobado en docs/08-casos-clinicos.md. */
export const REF = {
  hess2014: {
    short: 'Hess, Respir Care 2014',
    citation: 'Hess DR. Respiratory mechanics in mechanically ventilated patients. Respir Care. 2014;59(11):1773-94.',
    url: pubmed('25336536'),
  },
  marini2011: {
    short: 'Marini, Am J Respir Crit Care Med 2011',
    citation:
      'Marini JJ. Dynamic hyperinflation and auto-positive end-expiratory pressure: lessons learned over 30 years. Am J Respir Crit Care Med. 2011;184(7):756-62.',
    url: pubmed('21700908'),
  },
  ardsnet2000: {
    short: 'ARDSNet, N Engl J Med 2000',
    citation:
      'Acute Respiratory Distress Syndrome Network. Ventilation with lower tidal volumes as compared with traditional tidal volumes for acute lung injury and the acute respiratory distress syndrome. N Engl J Med. 2000;342(18):1301-8.',
    url: pubmed('10793162'),
  },
  amato2015: {
    short: 'Amato, N Engl J Med 2015',
    citation:
      'Amato MB, Meade MO, Slutsky AS, et al. Driving pressure and survival in the acute respiratory distress syndrome. N Engl J Med. 2015;372(8):747-55.',
    url: pubmed('25693014'),
  },
  ardsnetCard: {
    short: 'ARDSNet, resumen del protocolo',
    citation:
      'NIH NHLBI ARDS Clinical Network. Mechanical Ventilation Protocol Summary (peso predicho, Pplat ≤ 30 cmH₂O, pH 7,30–7,45, FR hasta 35).',
    url: 'https://www.ardsnet.org/files/ventilator_protocol_2008-07.pdf',
  },
  nuckton2002: {
    short: 'Nuckton, N Engl J Med 2002',
    citation:
      'Nuckton TJ, Alonso JA, Kallet RH, et al. Pulmonary dead-space fraction as a risk factor for death in the acute respiratory distress syndrome. N Engl J Med. 2002;346(17):1281-6.',
    url: pubmed('11973365'),
  },
  roupie1995: {
    short: 'Roupie, Am J Respir Crit Care Med 1995',
    citation:
      'Roupie E, Dambrosio M, Servillo G, et al. Titration of tidal volume and induced hypercapnia in acute respiratory distress syndrome. Am J Respir Crit Care Med. 1995;152(1):121-8.',
    url: pubmed('7599810'),
  },
  terragni2007: {
    short: 'Terragni, Am J Respir Crit Care Med 2007',
    citation:
      'Terragni PP, Rosboch G, Tealdi A, et al. Tidal hyperinflation during low tidal volume ventilation in acute respiratory distress syndrome. Am J Respir Crit Care Med. 2007;175(2):160-6.',
    url: pubmed('17038660'),
  },
  grasso2007: {
    short: 'Grasso, Am J Respir Crit Care Med 2007',
    citation:
      'Grasso S, Stripoli T, De Michele M, et al. ARDSnet ventilatory protocol and alveolar hyperinflation: role of positive end-expiratory pressure. Am J Respir Crit Care Med. 2007;176(8):761-7.',
    url: pubmed('17656676'),
  },
  suarez2007: {
    short: 'Suarez-Sipmann, Crit Care Med 2007',
    citation:
      'Suarez-Sipmann F, Böhm SH, Tusman G, et al. Use of dynamic compliance for open lung positive end-expiratory pressure titration in an experimental study. Crit Care Med. 2007;35(1):214-21.',
    url: pubmed('17110872'),
  },
  art2017: {
    short: 'ART, JAMA 2017',
    citation:
      'Writing Group for the Alveolar Recruitment for ARDS Trial (ART) Investigators. Effect of lung recruitment and titrated PEEP vs low PEEP on mortality in patients with ARDS. JAMA. 2017;318(14):1335-1345.',
    url: pubmed('28973363'),
  },
  robertson2015: {
    short: 'Robertson, Eur Respir J 2015',
    citation: 'Robertson HT. Dead space: the physiology of wasted ventilation. Eur Respir J. 2015;45(6):1704-16.',
    url: pubmed('25395032'),
  },
  thille2006: {
    short: 'Thille, Intensive Care Med 2006',
    citation:
      'Thille AW, Rodriguez P, Cabello B, Lellouche F, Brochard L. Patient-ventilator asynchrony during assisted mechanical ventilation. Intensive Care Med. 2006;32(10):1515-22.',
    url: pubmed('16896854'),
  },
  thille2008: {
    short: 'Thille, Intensive Care Med 2008',
    citation:
      'Thille AW, Cabello B, Galia F, Lyazidi A, Brochard L. Reduction of patient-ventilator asynchrony by reducing tidal volume during pressure-support ventilation. Intensive Care Med. 2008;34(8):1477-86.',
    url: pubmed('18437356'),
  },
  blanch2015: {
    short: 'Blanch, Intensive Care Med 2015',
    citation:
      'Blanch L, Villagra A, Sales B, et al. Asynchronies during mechanical ventilation are associated with mortality. Intensive Care Med. 2015;41(4):633-41.',
    url: pubmed('25693449'),
  },
  georgopoulos2006: {
    short: 'Georgopoulos, Intensive Care Med 2006',
    citation:
      'Georgopoulos D, Prinianakis G, Kondili E. Bedside waveforms interpretation as a tool to identify patient-ventilator asynchronies. Intensive Care Med. 2006;32(1):34-47.',
    url: pubmed('16283171'),
  },
  imanaka2000: {
    short: 'Imanaka, Crit Care Med 2000',
    citation:
      'Imanaka H, Nishimura M, Takeuchi M, et al. Autotriggering caused by cardiogenic oscillation during flow-triggered mechanical ventilation. Crit Care Med. 2000;28(2):402-7.',
    url: pubmed('10708174'),
  },
  alotair2020: {
    short: 'Al Otair y BaHammam, Ann Thorac Med 2020',
    citation:
      'Al Otair HA, BaHammam AS. Ventilator- and interface-related factors influencing patient-ventilator asynchrony during noninvasive ventilation. Ann Thorac Med. 2020;15(1):1-8.',
    url: pubmed('32002040'),
  },
  malliotakis2008: {
    short: 'Malliotakis, Crit Care 2008',
    citation:
      'Malliotakis P, Linardakis M, Gavriilidis G, Georgopoulos D. Duration of salmeterol-induced bronchodilation in mechanically ventilated chronic obstructive pulmonary disease patients: a prospective clinical study. Crit Care. 2008;12(6):R140.',
    url: pubmed('19014570'),
  },
  tassaux2005: {
    short: 'Tassaux, Am J Respir Crit Care Med 2005',
    citation:
      'Tassaux D, Gainnier M, Battisti A, Jolliet P. Impact of expiratory trigger setting on delayed cycling and inspiratory muscle workload. Am J Respir Crit Care Med. 2005;172(10):1283-9.',
    url: pubmed('16109983'),
  },
  armaganidis2000: {
    short: 'Armaganidis, Crit Care Med 2000',
    citation:
      'Armaganidis A, Stavrakaki-Kallergi K, Koutsoukou A, Lymberis A, Milic-Emili J, Roussos C. Intrinsic positive end-expiratory pressure in mechanically ventilated patients with and without tidal expiratory flow limitation. Crit Care Med. 2000;28(12):3837-42.',
    url: pubmed('11153623'),
  },
  ranieri1993: {
    short: 'Ranieri, Am Rev Respir Dis 1993',
    citation:
      'Ranieri VM, Giuliani R, Cinnella G, et al. Physiologic effects of positive end-expiratory pressure in patients with chronic obstructive pulmonary disease during acute ventilatory failure and controlled mechanical ventilation. Am Rev Respir Dis. 1993;147(1):5-13.',
    url: pubmed('8420430'),
  },
  hess2005: {
    short: 'Hess, Respir Care 2005',
    citation: 'Hess DR. Ventilator waveforms and the physiology of pressure support ventilation. Respir Care. 2005;50(2):166-86.',
    url: pubmed('15691390'),
  },
  behazin2010: {
    short: 'Behazin, J Appl Physiol 2010',
    citation:
      'Behazin N, Jones SB, Cohen RI, Loring SH. Respiratory restriction and elevated pleural and esophageal pressures in morbid obesity. J Appl Physiol (1985). 2010;108(1):212-8.',
    url: pubmed('19910329'),
  },
  pirrone2016: {
    short: 'Pirrone, Crit Care Med 2016',
    citation:
      'Pirrone M, Fisher D, Chipman D, et al. Recruitment maneuvers and positive end-expiratory pressure titration in morbidly obese ICU patients. Crit Care Med. 2016;44(2):300-7.',
    url: pubmed('26584196'),
  },
  fumagalli2019: {
    short: 'Fumagalli, Anesthesiology 2019',
    citation:
      'Fumagalli J, Santiago RRS, Teggia Droghi M, et al. Lung recruitment in obese patients with acute respiratory distress syndrome. Anesthesiology. 2019;130(5):791-803.',
    url: pubmed('30844949'),
  },
  crotti2001: {
    short: 'Crotti, Am J Respir Crit Care Med 2001',
    citation:
      'Crotti S, Mascheroni D, Caironi P, et al. Recruitment and derecruitment during acute respiratory failure: a clinical study. Am J Respir Crit Care Med. 2001;164(1):131-40.',
    url: pubmed('11435251'),
  },
  hickling2001: {
    short: 'Hickling, Am J Respir Crit Care Med 2001',
    citation:
      'Hickling KG. Best compliance during a decremental, but not incremental, positive end-expiratory pressure trial is related to open-lung positive end-expiratory pressure: a mathematical model of acute respiratory distress syndrome lungs. Am J Respir Crit Care Med. 2001;163(1):69-78.',
    url: pubmed('11208628'),
  },
  grieco2017: {
    short: 'Grieco, Ann Transl Med 2017',
    citation: 'Grieco DL, Chen L, Brochard L. Transpulmonary pressure: importance and limits. Ann Transl Med. 2017;5(14):285.',
    url: pubmed('28828360'),
  },
  meza1998: {
    short: 'Meza, J Appl Physiol 1998',
    citation:
      'Meza S, Mendez M, Ostrowski M, Younes M. Susceptibility to periodic breathing with assisted ventilation during sleep in normal subjects. J Appl Physiol (1985). 1998;85(5):1929-40.',
    url: pubmed('9804601'),
  },
  parthasarathy2002: {
    short: 'Parthasarathy, Am J Respir Crit Care Med 2002',
    citation:
      'Parthasarathy S, Tobin MJ. Effect of ventilator mode on sleep quality in critically ill patients. Am J Respir Crit Care Med. 2002;166(11):1423-9.',
    url: pubmed('12406837'),
  },
  rialp2015: {
    short: 'Rialp, Respir Care 2015',
    citation:
      'Rialp G, Raurich JM, Llompart-Pou JA, Ayestarán I. Role of respiratory drive in hyperoxia-induced hypercapnia in ready-to-wean subjects with COPD. Respir Care. 2015;60(3):328-34.',
    url: pubmed('25492961'),
  },
  skatrud1983: {
    short: 'Skatrud, J Appl Physiol 1983',
    citation:
      'Skatrud JB, Dempsey JA. Interaction of sleep state and chemical stimuli in sustaining rhythmic ventilation. J Appl Physiol Respir Environ Exerc Physiol. 1983;55(3):813-22.',
    url: pubmed('6415011'),
  },
  grasselli2023: {
    short: 'Grasselli, Intensive Care Med 2023',
    citation:
      'Grasselli G, Calfee CS, Camporota L, et al. ESICM guidelines on acute respiratory distress syndrome: definition, phenotyping and respiratory support strategies. Intensive Care Med. 2023;49(7):727-59.',
    url: pubmed('37326646'),
  },
  qadir2024: {
    short: 'Qadir, Am J Respir Crit Care Med 2024',
    citation:
      'Qadir N, Sahetya S, Munshi L, et al. An update on management of adult patients with acute respiratory distress syndrome: an official American Thoracic Society clinical practice guideline. Am J Respir Crit Care Med. 2024;209(1):24-36.',
    url: pubmed('38032683'),
  },
  suter1975: {
    short: 'Suter, N Engl J Med 1975',
    citation:
      'Suter PM, Fairley B, Isenberg MD. Optimum end-expiratory airway pressure in patients with acute pulmonary failure. N Engl J Med. 1975;292(6):284-9.',
    url: pubmed('234174'),
  },
  pelosi1999: {
    short: 'Pelosi, Anesthesiology 1999',
    citation:
      'Pelosi P, Ravagnan I, Giurati G, et al. Positive end-expiratory pressure improves respiratory function in obese but not in normal subjects during anesthesia and paralysis. Anesthesiology. 1999;91(5):1221-31.',
    url: pubmed('10551570'),
  },
  hohmann2026: {
    short: 'Hohmann, Respiration 2026',
    citation:
      'Hohmann F, Fichtner F, Becher T, et al. Clinical guideline for treating acute respiratory insufficiency with invasive ventilation and extracorporeal membrane oxygenation: updated evidence-based recommendations for choosing modes and setting parameters of mechanical ventilation. Respiration. 2026;105(7):782-98.',
    url: pubmed('41379760'),
  },
  arnal2018: {
    short: 'Arnal, Respir Care 2018',
    citation:
      'Arnal JM, Garnero A, Saoli M, Chatburn RL. Parameters for simulation of adult subjects during mechanical ventilation. Respir Care. 2018;63(2):158-68.',
    url: pubmed('29042486'),
  },
  grasso2004: {
    short: 'Grasso, Crit Care Med 2004',
    citation:
      'Grasso S, Terragni P, Mascia L, et al. Airway pressure-time curve profile (stress index) detects tidal recruitment/hyperinflation in experimental acute lung injury. Crit Care Med. 2004;32(4):1018-27.',
    url: pubmed('15071395'),
  },
  stock1989: {
    short: 'Stock, J Clin Anesth 1989',
    citation:
      'Stock MC, Schisler JQ, McSweeney TD. The PaCO₂ rate of rise in anesthetized patients with airway obstruction. J Clin Anesth. 1989;1(5):328-32.',
    url: pubmed('2516732'),
  },
  telias2020: {
    short: 'Telias, Am J Respir Crit Care Med 2020',
    citation:
      'Telias I, Junhasavasdikul D, Rittayamai N, et al. Airway occlusion pressure as an estimate of respiratory drive and inspiratory effort during assisted ventilation. Am J Respir Crit Care Med. 2020;201(9):1086-98.',
    url: pubmed('32097569'),
  },
  gattinoni2016: {
    short: 'Gattinoni, Intensive Care Med 2016',
    citation:
      'Gattinoni L, Tonetti T, Cressoni M, et al. Ventilator-related causes of lung injury: the mechanical power. Intensive Care Med. 2016;42(10):1567-75.',
    url: pubmed('27620287'),
  },
  dangelo1989: {
    short: "D'Angelo, J Appl Physiol 1989",
    citation:
      "D'Angelo E, Calderini E, Torri G, et al. Respiratory mechanics in anesthetized paralyzed humans: effects of flow, volume, and time. J Appl Physiol (1985). 1989;67(6):2556-64.",
    url: pubmed('2606863'),
  },
  dangelo1991: {
    short: "D'Angelo, J Appl Physiol 1991",
    citation:
      "D'Angelo E, Robatto FM, Calderini E, et al. Pulmonary and chest wall mechanics in anesthetized paralyzed humans. J Appl Physiol (1985). 1991;70(6):2602-10.",
    url: pubmed('1885455'),
  },
  flevari2011: {
    short: 'Flevari, Anaesth Intensive Care 2011',
    citation:
      "Flevari AG, Maniatis N, Kremiotis TE, et al. Rohrer's constant, K2, as a factor of determining inspiratory resistance of common adult endotracheal tubes. Anaesth Intensive Care. 2011;39(3):410-7.",
    url: pubmed('21675060'),
  },
  pinede2021: {
    short: 'Pinède, Respir Care 2021',
    citation:
      'Pinède A, Cour M, Degivry F, et al. Bench assessment of expiratory valve resistance of current ICU ventilators in dynamic conditions. Respir Care. 2021;66(4):610-8.',
    url: pubmed('33144385'),
  },
  akoumianaki2013: {
    short: 'Akoumianaki, Chest 2013',
    citation:
      'Akoumianaki E, Lyazidi A, Rey N, et al. Mechanical ventilation-induced reverse-triggered breaths: a frequently unrecognized form of neuromechanical coupling. Chest. 2013;143(4):927-38.',
    url: pubmed('23187649'),
  },
  baedorf2021: {
    short: 'Baedorf Kassis, Am J Respir Crit Care Med 2021',
    citation:
      'Baedorf Kassis E, Su HK, Graham AR, et al. Reverse trigger phenotypes in acute respiratory distress syndrome. Am J Respir Crit Care Med. 2021;203(1):67-77.',
    url: pubmed('32809842'),
  },
} as const;
const k2 = (id: string): number => TUBE_PRESETS.find((t) => t.id === id)!.r2;
const tejido = (id: string) => {
  const t = TISSUE_PRESETS.find((x) => x.id === id)!;
  return { eVisc: t.eVisc, tauViscS: t.tauViscS };
};
/**
 * Pulmón intubado real en todos los casos: la resistencia de flujo turbulento del tubo endotraqueal (K₂ por diámetro
 * interno, Anaesth Intensive Care 2011; 8,0 mm en los hombres y 7,5 en las mujeres, P) y la relajación de esfuerzos de
 * los tejidos (D'Angelo 1989 en anestesiados sanos; en el SDRA, Eissa 1991 la encontró mayor: aquí 2× la sana, el
 * extremo bajo del preset, con el que un bloqueo de 2 s sigue dando una meseta estable). La resistencia lineal de cada
 * caso es la del paciente sin el tubo: la que mide el bloqueo las suma, como en la cabecera. Y el latido: la
 * oscilación cardiogénica que se ve en el flujo y en la presión (Imanaka 2000).
 */
const INTUBADO_H = { r2: k2('id80'), ...tejido('healthy'), cardiac: CARDIAC_REFERENCE };
const INTUBADA_M = { r2: k2('id75'), ...tejido('healthy'), cardiac: CARDIAC_REFERENCE };
/**
 * Latido de los casos pasivos con FR 10, 16 o 20: 75/min. Con los 80 de los demás caía en todas las respiraciones en el
 * mismo punto, y su onda, repetida idéntica, se leía en la rampa como mecánica del pulmón. Con 75 cambia de una a otra al
 * abrir y también con la FR de las soluciones (12, 14, 22 y 28), que con 85 volvía a ser casi múltiplo. CC-10 sigue a 80: su
 * lección es un máximo de la decremental que gana a sus vecinos por menos de 1 mL/cmH₂O. Frecuencia P (E-155).
 */
const LATIDO_SIN_FASE = { ...CARDIAC_REFERENCE, hz: 75 / 60 };
const SDRA_TEJIDO = { eVisc: 2 * tejido('healthy').eVisc, tauViscS: 1.0, cardiac: CARDIAC_REFERENCE };
/**
 * SDRA focal por neumonía, poco reclutable (Grasso 2007): curva presión-volumen sigmoidea (Venegas) sin codo inferior
 * útil y con el superior en ≈ 22 cmH₂O, a ≈ 400 mL sobre una PEEP de 10. Roupie (1995) encontró el codo superior en
 * todos sus SDRA, a 26 ± 6 cmH₂O y 610 ± 235 mL sobre la PEEP. Por encima, cada mililitro cuesta más presión: la Cstat
 * cae al subir el VT o la PEEP, y la presión motriz de 6 mL/kg roza 15, como en los pacientes «menos protegidos» de
 * Terragni (2007). Los valores son P, dentro de esos rangos.
 */
const SDRA_FOCAL = { b: 2.2, c: 4, d: 14 };
/**
 * Oxigenación de los dos SDRA. Dantzker (1979) midió en el SDRA un modo de shunt o V/Q < 0,01 que recibía cerca de la
 * mitad del gasto; Gattinoni (2006), un pulmón reclutable muy variable (13 ± 11 % de media) y un 24 % que no se recluta.
 * Valores P, elegidos para caer en el SDRA moderado de Berlín (PaO₂/FiO₂ 100–200) con FiO₂ 0,5: el del neumónico focal
 * no se recluta (CC-03); el de CC-04 tiene la mitad de su shunt en unidades que abren.
 */
/**
 * SDRA difuso y reclutable de CC-10 (E-139): la sigmoide del pulmón con lo que no abre (b 1,5 L, c 10, d 13: compliance
 * máxima b/4d ≈ 29 mL/cmH₂O y codo superior c + 1,32·d ≈ 27 cmH₂O, dentro de los 26 ± 6 de Roupie) y un 70 % más de
 * capacidad en unidades que abren y se cierran con umbrales DISPERSOS: 9 clases, aperturas N(26, 10) cmH₂O (de 10 a 42)
 * y cierres N(9,5, 4) (de 3,1 a 15,9), emparejados de forma comonótona (P). Crotti (2001) encontró las dos presiones
 * distribuidas como normales en SDRA, con moda 20 la de apertura y 5 la de cierre; aquí van 6 y 4,5 cmH₂O más arriba (P):
 * con sus modas, la Cstat a PEEP 6 queda a un 3 % del máximo y la incremental supera a la decremental en 24. El 9,5 (y no
 * 9) pone el cierre de la clase 8 en 13,4: con PEEP 12 la PEEP total (≈ 13,1) queda debajo y se cierra; con 13 (≈ 14,1),
 * no. Así la PEEP del máximo de la decremental (12) pierde de verdad lo que la de dos por encima sostiene. Hickling (2001)
 * halló con un modelo de este tipo la mejor compliance de la decremental 2–3,5 cmH₂O bajo la PEEP de pulmón abierto;
 * aquí, 3 (12 frente a 15). Valores P (banco BM-RD).
 */
const SDRA_DIFUSO = { b: 1.5, c: 10, d: 13 };
const RECLUTAMIENTO_DISPERSO = {
  frac: 0.7,
  pOpen: 26,
  pClose: 9.5,
  tauOpenS: 0.6,
  tauCloseS: 8,
  dist: { n: 9, pOpenSd: 10, pCloseSd: 4 },
};
export const SDRA_POCO_RECLUTABLE = { shuntBase: 0.25, lowVqFrac: 0.05, lowVqRatio: 0.1 };
export const SDRA_RECLUTABLE = { shuntBase: 0.15, shuntRecruitable: 0.15, lowVqFrac: 0.05, lowVqRatio: 0.1 };
/**
 * Oxigenación de CC-01, intubado por neumonía: lo que midió Gea (1991) en diez neumonías ventiladas, un shunt del 22 % y un
 * 11 % del gasto a V/Q menor de 0,1. Con los pulmones de un sano daba PaO₂/FiO₂ 409 con aire ambiente (E-154).
 */
const NEUMONIA_GAS = { shuntBase: 0.22, lowVqFrac: 0.11, lowVqRatio: 0.1 };
/**
 * Oxigenación de la EPOC. Con el 3 % de V/Q baja del sano, una exacerbación grave oxigenaba como él (SaO₂ 97 % con aire
 * ambiente). Un 30 % del gasto a V/Q 0,1 da una PaO₂/FiO₂ de 210–218 con FiO₂ 0,3: Barberà (1997) midió 245 ± 58 en la
 * exacerbación, con un shunt casi nulo, y por eso aquí el shunt es el del sano y la hipoxemia cede con poco oxígeno. Es una
 * fracción efectiva (P): el modelo tiene una sola clase de V/Q baja, y Torres (1989) encontró un 9,4 % del gasto (error
 * estándar 4,4; 8 pacientes) en V/Q baja en la EPOC ventilada, repartido en un continuo (E-154).
 */
export const EPOC_VQ = { lowVqFrac: 0.3, lowVqRatio: 0.1 };
/**
 * Limitación al flujo espiratorio de CC-06 (resistor de Starling): Armaganidis (Crit Care Med 2000) la encontró en 11 de
 * 13 pacientes ventilados por una insuficiencia de origen pulmonar, con PEEPi estática 7,1 ± 2,8 frente a 1,2 sin
 * ella; Ranieri (Am Rev Respir Dis 1993) midió en EPOC limitados PEEPi 9,8 y que la PEEP externa hasta ≈ 85 % de ella
 * (la presión crítica) no aumentaba el volumen ni la PEEP total. Presión crítica 9 cmH₂O (P, de ese orden).
 */
const EPOC_EFL = { pcrit: 9, rusFraction: 0.5 };
/**
 * Gasometría del EPOC (CC-02, CC-06, CC-08): la misma vía aérea que el adulto de referencia y un espacio muerto
 * alveolar mayor (unidades con V/Q alta), que da VDfis/VT ≈ 0,55–0,65 con VT de 6–7 mL/kg (P). Que lo alveolar escale
 * con el VT y no sea todo en serie es lo que deja la PaCO₂ casi igual cuando el VT baja y la frecuencia sube, como
 * midió Thille (2008). Bicarbonato de retención crónica de CO₂: con la gasometría a la vista, un EPOC con bicarbonato
 * normal mostraría una alcalosis respiratoria pura que no corresponde a su enfermedad.
 */
// HCO₃⁻ 32 a su PaCO₂ habitual de 60 mmHg: la compensación renal crónica de +4 mEq/L por cada 10 mmHg (reglas de Boston).
const EPOC_GAS = { alveolarDeadspaceFrac: 0.3, hco3: 32, paco2Basal: 60, ...EPOC_VQ };
/**
 * Mecánica de una EPOC exacerbada, intubada y pasiva (CC-02, CC-08), ajustada a la que midió Malliotakis (Crit Care 2008)
 * en diez pacientes con tubo 8,0, VT 0,52 L a 0,72 L/s y sin PEEP: compliance 54 mL/cmH₂O, Rint 17,6 y ΔR 7,7
 * cmH₂O·s/L (Rint incluye el tubo), y PEEPi 7,1 cmH₂O, que fija la presión crítica. La ΔR es la presión que cede después
 * de cerrar, dividida por el flujo. Malliotakis la atribuye al tejido viscoelástico y a las zonas de vaciamiento desigual;
 * aquí la da entera el tejido, unas cinco veces el sano (P). τ₂ no está publicada: la del tejido sano (P). CC-06 no la usa: está calibrado con otro estudio (Thille), y con ella su VT queda corto (E-149).
 */
const EPOC_MEDIDA = { crs: 0.054, rInsp: 14, eVisc: 15.7, tauViscS: 1.1, efl: { pcrit: 6, rusFraction: 0.5 } };
/**
 * Variabilidad respiración a respiración de un paciente en destete difícil: Wysocki (Crit Care Med 2006) separó a los
 * que fracasaban por un coeficiente de variación del impulso (VT/Ti) menor de 19 %; aquí la amplitud varía ±12 %
 * (CV ≈ 7 %). La frecuencia del esfuerzo queda fija para que los criterios de sincronía cuenten esfuerzos.
 */
const VARIABILIDAD_DESTETE = { amplitudeFrac: 0.12, periodFrac: 0 };
/**
 * Impulso de una EPOC despierta en destete (E-150). Sobre su PaCO₂ habitual hace más fuerza: Rialp (Respir Care 2015) midió
 * 0,22 cmH₂O de P0.1 por mmHg sobre una P0.1 de 2,85, un 7,7 % por mmHg, que son 13 mmHg de brecha (RIC 5,8–24). Por
 * debajo no hace menos (P): despierta, la hipocapnia no apaga el impulso (Skatrud y Dempsey 1983).
 */
const IMPULSO_EPOC = { gapMmHg: 13, minFactor: 1 };
const ESFUERZO_EPOC: EffortParams = {
  enabled: true,
  amplitude: 7.7,
  ratePerMin: 22,
  tiS: 0.8,
  phaseS: 0.3,
  shape: 'riseRelax',
  variability: VARIABILIDAD_DESTETE,
  chemo: IMPULSO_EPOC,
};
/**
 * CC-06, calibrado con Thille (Intensive Care Med 2008) sobre el paciente intubado (tubo 8,0 y rama espiratoria del
 * equipo, con limitación al flujo y la variabilidad de un destete difícil): con soporte 20 no dispara ≈ 40 % de los
 * esfuerzos (45 % en el estudio, RIC 36–52) con VT ≈ 8,7 mL/kg (10,2; RIC 7,2–11,5); con 13, disparan todos con ≈ 5,0
 * mL/kg (5,9; 4,9–6,7), y con 14 con ≈ 5,2. La amplitud es la de la vía ocluida (E-148). Frecuencia neural 26/min (26,5 en el estudio).
 * Con Rexp 24 (sólo en este caso). El impulso no cambia nada de eso: tras el inicio, con 13 o más la PaCO₂ no pasa de 60 (E-151).
 */
const ESFUERZO_THILLE: EffortParams = {
  enabled: true,
  amplitude: 8.65,
  ratePerMin: 26,
  tiS: 1,
  phaseS: 0.3,
  shape: 'riseRelax',
  variability: VARIABILIDAD_DESTETE,
  chemo: IMPULSO_EPOC,
};
const PS_BASE = { mode: 'CPAP_PS' as const, peep: 5, flowTrigger: 2 / 60, minRate: 'off' as const, pmax: 40 };
/**
 * CC-09, obesidad mórbida: la pleura a presión alta y una pared que se lleva buena parte de la presión motriz. La
 * mecánica es la de siempre; sólo el canal esofágico derivado lleva una Pes de reposo propia (E-138, docs/03 §8).
 * - Pared torácica de 50 mL/cmH₂O (Ecw 20 cmH₂O/L): con Crs 22, ΔPes/ΔP = Crs/Ccw = 0,44. Pelosi (Anesthesiology 1999)
 *   midió en obesos anestesiados sin lesión pulmonar Ecw 9,4 frente a 6,1 en no obesos, con presión abdominal 18,8; ésta
 *   es el doble, la de un crítico con el abdomen a tensión, y es P: hace falta ≥ 0,375 para que una meseta de 32 deje
 *   una PL de meseta por cociente bajo 20.
 * - Pes de reposo +11 cmH₂O (`pesOffsetCmH2O`; el adulto lleva −3): Behazin (2010) midió en obesos mórbidos relajados
 *   12,5 ± 3,9 cmH₂O en el volumen de relajación (6,9 ± 3,1 en no obesos). Sólo mueve el canal esofágico derivado: la
 *   mecánica, el volumen, el gas y el gasto son los mismos que con −3. Antes se hacía con P0 = −32, que daba la misma
 *   Pes pero sumaba 0,70 L ficticios al volumen absoluto y desplazaba lo que lee Pva − P0 (revisión de física).
 * - Corazón-pulmón: Pmsf 12 mmHg y 0,8 de la subida pleural devuelta por el abdomen (por omisión 11 y 0,5), P: un
 *   ajuste para el caso, no una medida. El gasto del modelo no ve la pleura de reposo alta (lee la presión media de la
 *   vía aérea por la transmisión Crs/Ccw), y la presión abdominal alta del obeso (Pelosi 1999) es la razón de devolver
 *   más al retorno venoso, no una cifra calibrada. Con los valores por omisión el gasto ya era de 3,5 L/min con PEEP
 *   14 y la PEEP que pide la PL lo dejaba en 2,7 con una PAM de 57: el caso enseñaría a no subirla, al revés que Pirrone
 *   (2016) y Fumagalli (2019), que la titularon en obesos hasta ≈ 21 cmH₂O.
 */
/**
 * CC-11, sobreasistencia en el destete (E-140): el esfuerzo responde a la PaCO₂ (`effort.chemo`, valores por omisión:
 * umbral apneico 6 mmHg bajo la PaCO₂ habitual de 40, retardo 6 s, τ 20 s). Pmus 7,5 con la vía ocluida (≈ 6 con flujo,
 * E-148) a 16/min a la PaCO₂ habitual, un esfuerzo que con soporte 8 deja la PaCO₂ cerca de 40. Con soporte 18 cada esfuerzo recibe un VT grande, la PaCO₂ cae bajo
 * el umbral y el impulso se apaga: apnea central, alarma y respaldo (Meza 1998; Parthasarathy y Tobin 2002). El disparo
 * va en 3 L/min: con 2, el latido de los casos dispara al ventilador durante la apnea (autodisparo, otro caso: CC-07).
 */
const ESFUERZO_QUIMICO: EffortParams = {
  enabled: true,
  amplitude: 7.5,
  ratePerMin: 16,
  tiS: 0.9,
  phaseS: 0.3,
  shape: 'riseRelax',
  chemo: {},
};
const OBESO_PARED = { chestWallComplianceL: 0.05, pmsfMmHg: 12, abdominalFraction: 0.8 };

export const CLINICAL_CASES: Scenario[] = [
  {
    id: 'CC-01',
    name: 'Presión pico alta',
    synthetic: true,
    category: 'Mecánica respiratoria',
    level: 1,
    description: 'La presión pico subió sin cambios en la programación. Mide antes de decidir.',
    clinical: {
      theme: 'Mecánica respiratoria',
      vignette:
        'Hombre de 64 años, intubado por neumonía, en volumen control desde ayer. Enfermería avisa que la presión pico subió a 29 cmH₂O en la última hora; la programación no ha cambiado y el volumen corriente se entrega completo.',
      question: '¿Qué explica el aumento de la presión pico? Mide en el ventilador antes de responder.',
      kind: 'diagnostico',
      options: [
        {
          id: 'r',
          text: 'Aumento de la resistencia de la vía aérea (secreciones, broncoespasmo, tubo acodado)',
          correct: true,
          why: 'La meseta es normal y casi todo el exceso desaparece al parar el flujo: Ppico − Pplat es la carga resistiva (R·Q).',
        },
        {
          id: 'c',
          text: 'Caída de la compliance (edema, atelectasia, neumotórax, intubación selectiva)',
          correct: false,
          why: 'Una compliance menor eleva también la presión meseta; aquí la Pplat sigue siendo normal.',
        },
        {
          id: 'autopeep',
          text: 'Auto-PEEP por tiempo espiratorio insuficiente',
          correct: false,
          why: 'El flujo espiratorio casi llega a cero y un bloqueo espiratorio encuentra ≈ 1 cmH₂O de PEEP intrínseca: pesa algo en la Cstat, pero no explica una presión pico alta con la meseta normal.',
        },
        {
          id: 'fuga',
          text: 'Fuga en el circuito o en el balón del tubo',
          correct: false,
          why: 'Una fuga baja las presiones y el volumen espirado; no eleva la presión pico.',
        },
      ],
      answerHint: 'Tu respuesta no explica la meseta que mediste.',
      criteria: [
        {
          id: 'mide',
          text: 'Mediste la presión meseta con un bloqueo inspiratorio',
          test: 'inspHold',
          hint: 'Falta medir la meseta con un bloqueo inspiratorio.',
        },
      ],
      reveal:
        'Con flujo constante, Pva = PEEP + R·Q + VT/C. El bloqueo inspiratorio detiene el flujo: lo que cae de Ppico a Pplat es la carga resistiva; lo que queda sobre la PEEP, la elástica.\n\nLa resistencia medida es ≈ 29 cmH₂O·s/L (25 de su vía aérea, unos 2 del tubo de 8,0 mm y el resto del tejido), casi el triple de la de referencia, con compliance normal (50 mL/cmH₂O). El bloqueo da una Cstat de ≈ 44 porque resta la PEEP programada y no la total: hay ≈ 1,1 cmH₂O de PEEP intrínseca.\n\nEn la cabecera, el siguiente paso es buscar la causa: aspirar secreciones, revisar el tubo y valorar broncoespasmo.',
      solution: {
        steps: [{ kind: 'bloqueo', which: 'inspHold', note: 'la meseta queda normal: lo que separa la pico de la meseta es resistivo' }],
      },
      references: [
        REF.hess2014,
        {
          short: 'Mireles-Cabodevila y Chatburn, Eur Heart J Acute Cardiovasc Care 2025',
          citation:
            'Mireles-Cabodevila E, Chatburn RL. The equation of motion: a brief guide to ventilator adjustment. Eur Heart J Acute Cardiovasc Care. 2025;14(8):494-496.',
          url: pubmed('40631448'),
        },
      ],
    },
    question: '¿Por qué un bloqueo inspiratorio separa la causa resistiva de la elástica?',
    answer: 'Porque con flujo cero desaparece el término R·Q: la presión que queda (Pplat) es sólo elástica.',
    patient: { crs: 0.05, rInsp: 25, rExp: 20, p0: 0, ...INTUBADO_H, cardiac: LATIDO_SIN_FASE, gas: NEUMONIA_GAS },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.4, vt: 0.45, rr: 16, ie: 1 / 3, peep: 5, pmax: 50, plimit: 100, pausePct: 0 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Ppico alta con Pplat normal: diferencia resistiva grande.',
    caution: 'Mecánica sintética de un compartimento; los valores ilustran la ecuación de movimiento, no a un paciente.',
  },
  {
    id: 'CC-02',
    name: 'Exacerbación de EPOC',
    synthetic: true,
    category: 'Mecánica obstructiva',
    level: 2,
    description: 'EPOC grave, sedada, en volumen control. Explica lo que ves en las curvas y corrígelo sin perder el control del pH.',
    clinical: {
      theme: 'Mecánica obstructiva',
      concept: {
        title: 'La auto-PEEP: qué es y cómo se mide',
        figure: 'autoPeep',
        points: [
          'Qué es: si la inspiración siguiente empieza antes de que el pulmón termine de vaciarse, queda volumen atrapado. Al final de la espiración ese volumen mantiene la presión alveolar por encima de la PEEP programada; esa diferencia es la PEEP intrínseca o auto-PEEP (PEEPi).',
          'Por qué no se ve: con la válvula espiratoria abierta el manómetro mide el circuito, que está a la PEEP programada (PEEPe). La presión alveolar queda detrás de la resistencia de la vía aérea.',
          'Cómo se sospecha: en la curva de flujo, el flujo espiratorio no vuelve a cero antes de la inspiración siguiente.',
          'Cómo se mide: al final de la espiración, un bloqueo espiratorio cierra las válvulas. Sin flujo, la presión de la vía aérea se iguala con la alveolar y se asienta en una meseta: la PEEP total. PEEPi = PEEP total − PEEPe. La paciente debe estar pasiva (un esfuerzo deforma la meseta) y el bloqueo debe durar hasta que la presión se asiente: en esta paciente, unos 6 s.',
          'De qué depende: del tiempo espiratorio frente a la constante de tiempo (τ = R·C). Con menos de unas tres constantes de tiempo, el pulmón no alcanza a vaciarse.',
        ],
      },
      vignette:
        'Mujer de 71 años con EPOC grave, intubada por una exacerbación. Antes de intubarla: pH 7,26, PaCO₂ 78 mmHg, HCO₃⁻ 34 mEq/L. Está sedada, sin esfuerzo propio, en volumen control: VT 500 mL, FR 20, I:E 1:2.',
      question:
        'Responde qué muestran las curvas y corrígelo: PEEP total ≤ 10 cmH₂O, medida con un bloqueo espiratorio tras tu último ajuste, y pH de equilibrio entre 7,30 y 7,45.',
      kind: 'mixto',
      options: [
        {
          id: 'peep',
          text: 'La PEEP programada frena la salida del aire',
          correct: false,
          why: 'Quitarla no lo corrige: la PEEP total baja a ≈ 10, pero la intrínseca sube de ≈ 8 a ≈ 10. Sigue faltando tiempo para espirar.',
        },
        {
          id: 'tiempo',
          text: 'Le falta tiempo para espirar: aire atrapado',
          correct: true,
          why: 'Con FR 20 e I:E 1:2 el tiempo espiratorio es de 2 s, menos de una constante de tiempo (≈ 2,3 s): el flujo espiratorio no llega a cero y queda una PEEP intrínseca de ≈ 8 cmH₂O.',
        },
        {
          id: 'activa',
          text: 'Espira activamente contra el ventilador',
          correct: false,
          why: 'Está sedada y sin esfuerzo propio: el flujo sale lento porque su vía aérea es estrecha, no porque empuje.',
        },
        {
          id: 'fuga',
          text: 'Fuga en el circuito: el sensor ve salir gas',
          correct: false,
          why: 'Con una fuga el volumen espirado sería menor que el inspirado; aquí coinciden, y la PEEP total medida supera a la programada.',
        },
      ],
      answerHint: 'Tu respuesta no explica lo que hace el flujo al final de la espiración.',
      criteria: [
        {
          id: 'mide',
          text: 'Mediste la PEEP total con un bloqueo espiratorio después de tu último ajuste',
          test: 'expHold',
          hint: 'Falta un bloqueo espiratorio válido tras el ajuste.',
        },
        {
          id: 'peeptot',
          text: 'La PEEP total medida queda en 10 cmH₂O o menos',
          test: 'peepTotMax',
          params: { max: 10 },
          hint: 'La PEEP total sigue alta o sin medir tras el ajuste.',
        },
        // 7,45 y no 7,50: con 7,50 se aprobaba quitando sólo la PEEP (PEEP total 9,93; pH 7,494), sin ventilar menos.
        {
          id: 'ph',
          text: 'El pH de equilibrio con tu ventilación queda entre 7,30 y 7,45',
          test: 'phEqRange',
          params: { min: 7.3, max: 7.45 },
          hint: 'Revisa cuánto ventilas.',
        },
      ],
      reveal:
        'Con FR 20 e I:E 1:2 el tiempo espiratorio es de 2 s, menos de una constante de tiempo: (Rexp + rama espiratoria del ventilador)·C = (40 + 3) × 0,054 ≈ 2,3 s. Es un cálculo: el monitor no da una τ porque este pulmón no se vacía como un solo compartimento. Cada inspiración empieza antes de que termine de vaciarse y la PEEP total queda en ≈ 13 cmH₂O (intrínseca ≈ 8).\n\nLo que desinfla es ventilar menos y dar más tiempo para espirar, sobre todo bajando la frecuencia: con FR 12 e I:E 1:4 la PEEP total baja a ≈ 8. Quitar sólo la PEEP externa no lo corrige: la total baja a ≈ 10, pero la intrínseca sube a ≈ 10. Y ventilar de más a quien retiene CO₂ (HCO₃⁻ 32 a su PaCO₂ habitual de ≈ 60) la deja en alcalosis: con la programación inicial la PaCO₂ de equilibrio sería ≈ 37 y el pH ≈ 7,49.\n\nArmaganidis encontró limitación al flujo espiratorio en 11 de 13 pacientes ventilados por enfermedad pulmonar: bajo una presión crítica, aquí ≈ 6 cmH₂O, el pulmón deja de vaciarse. Con la frecuencia ya corregida, una PEEP externa menor que ella casi no suma (Ranieri): quitarla deja la total en ≈ 7 en vez de ≈ 8. Si es mayor, o si el pulmón sigue muy atrapado, se suma entera.\n\nEl bloqueo espiratorio necesita unos 6 s, y el inspiratorio, 4: en la EPOC la presión se sigue repartiendo entre los tejidos y las zonas que se vacían a distinto ritmo (Malliotakis), y una oclusión corta no llega a una meseta estable.',
      solution: {
        steps: [
          { kind: 'ajuste', changes: { rr: 12, ie: 1 / 4 }, waitS: 60, note: 'más tiempo para espirar en cada ciclo' },
          { kind: 'bloqueo', which: 'expHold', note: 'mide la PEEP total después del ajuste, con 6 s de bloqueo' },
        ],
      },
      references: [REF.marini2011, REF.malliotakis2008, REF.armaganidis2000, REF.ranieri1993, REF.hess2014],
    },
    question: '¿Por qué bajar la frecuencia reduce el atrapamiento más que alargar sólo el I:E?',
    answer:
      'Porque el tiempo espiratorio depende de la duración del ciclo: a menor frecuencia, más segundos para vaciar el pulmón con la misma constante de tiempo.',
    patient: { rExp: 40, p0: 0, ...INTUBADA_M, ...EPOC_MEDIDA, cardiac: LATIDO_SIN_FASE, gas: EPOC_GAS },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.3, vt: 0.5, rr: 20, ie: 1 / 2, peep: 5, pmax: 60, plimit: 100, pausePct: 0 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Flujo espiratorio que no llega a cero y PEEP total mayor que la programada.',
    caution:
      'Limitación al flujo como resistor de Starling con una presión crítica fija de 6 cmH₂O, la que da la PEEP intrínseca medida en EPOC ventilados; sin efectos hemodinámicos.',
  },
  {
    id: 'CC-03',
    name: 'SDRA: volumen corriente protector',
    synthetic: true,
    category: 'Ventilación protectora',
    level: 2,
    description: 'VT de 8,5 mL/kg y presión motriz de 23 en un SDRA. Protege el pulmón sin perder el control del CO₂.',
    clinical: {
      theme: 'SDRA · ventilación protectora',
      vignette:
        'Hombre de 52 años, 175 cm, con SDRA por neumonía: PaO₂/FiO₂ 140 con PEEP 10 y FiO₂ 0,5. Lleva VT 600 mL (8,5 mL/kg de peso predicho) y FR 16, con pH 7,41 y PaCO₂ 38 mmHg.',
      question: `Programa una ventilación protectora sin bajar la PEEP: VT ≤ 6,5 mL/kg de peso predicho (≤ ${Math.round(6.5 * pbwHombre(175))} mL), Pplat ≤ 30 cmH₂O, presión motriz < 15 cmH₂O y pH de equilibrio 7,30–7,45 con FR ≤ 35. Mide la meseta con un bloqueo.`,
      kind: 'ajuste',
      criteria: [
        {
          id: 'vt',
          text: `VT ≤ 6,5 mL/kg predicho (≤ ${Math.round(6.5 * pbwHombre(175))} mL)`,
          test: 'vtMaxPerKg',
          params: { mlPerKg: 6.5, pbw: pbwHombre(175) },
          hint: 'VT alto: el peso predicho sale de la talla.',
        },
        {
          id: 'mide',
          text: 'Mediste la meseta tras tu último ajuste',
          test: 'inspHold',
          hint: 'Falta un bloqueo inspiratorio tras tu último ajuste.',
        },
        {
          id: 'pplat',
          text: 'Pplat ≤ 30 cmH₂O',
          test: 'pplatMax',
          params: { max: 30 },
          hint: 'Meseta sobre el límite, o sin medir tras el ajuste.',
        },
        {
          id: 'dp',
          text: 'Presión motriz < 15 cmH₂O',
          test: 'drivingBelow',
          params: { max: 15 },
          hint: 'Presión motriz alta o sin medir: mira el VT y la FR.',
        },
        {
          id: 'ph',
          text: 'pH de equilibrio entre 7,30 y 7,45',
          test: 'phEqRange',
          params: { min: 7.3, max: 7.45 },
          hint: 'Ajusta VT y FR.',
        },
        { id: 'fr', text: 'FR de 35 o menos', test: 'rrMax', params: { max: 35 }, hint: 'La frecuencia pasa del máximo del protocolo.' },
        {
          id: 'peep',
          text: 'PEEP de 10 cmH₂O o más',
          test: 'peepMin',
          params: { min: 10 },
          hint: 'Bajaste la PEEP: el caso pide mantenerla.',
        },
      ],
      reveal: `Peso predicho (ARDSNet): 50 + 2,3 × (talla en pulgadas − 60) = ${String(pbwHombre(175)).replace('.', ',')} kg; 6 mL/kg ≈ 425 mL. La curva presión-volumen de este pulmón tiene el codo superior en ≈ 22 cmH₂O (Roupie lo encontró en todos sus SDRA, a 26 ± 6). Con 600 mL la meseta lo pasa: Pplat ≈ 33, presión motriz ≈ 23 y Cstat ≈ 26 mL/cmH₂O.\n\nCon 425 mL y la FR 28 que pide el pH la presión motriz queda en ≈ 15,3 sobre la PEEP programada: aún no baja de 15 (≈ 14,2 si mides antes la PEEP total). Algo más de 1 es auto-PEEP, porque con esa FR el pulmón no termina de vaciarse. Con 400 mL (5,7 mL/kg) queda en ≈ 14 y la Pplat en ≈ 24. Subir la PEEP no ayuda en este pulmón poco reclutable: a 14 la presión motriz sube a ≈ 17, porque el volumen corriente cae más arriba en la curva (Grasso).\n\nLa presión motriz es la variable que mejor estratificó la supervivencia en el análisis de Amato. Terragni mostró que en los SDRA con más pulmón no aireado 6 mL/kg y Pplat ≤ 30 no bastan para evitar la hiperinsuflación. El protocolo ARDSNet permite bajar a 4 mL/kg y subir la FR hasta 35 para mantener el pH ≥ 7,30.\n\nEl precio es la ventilación alveolar: VD/VT pasa de 0,53 con 600 mL a 0,62 con 400 (Nuckton midió 0,58 de media en el SDRA). Con FR 16 la PaCO₂ de equilibrio subiría a ≈ 71 mmHg (pH 7,21); con 28 vuelve a ≈ 40 (pH ≈ 7,40). La oxigenación casi no se mueve: este pulmón no se recluta y su shunt es del 25 % del gasto, así que la PaO₂ es ≈ 70 mmHg con FiO₂ 0,5 (PaO₂/FiO₂ ≈ 140, SDRA moderado) con 600 o con 400 mL y con PEEP 10 o 14.`,
      solution: {
        steps: [
          { kind: 'ajuste', changes: { vt: 0.4, rr: 28 }, waitS: 30, note: 'VT bajo y FR alta para sostener el pH' },
          { kind: 'bloqueo', which: 'inspHold', note: 'mide la Pplat y la presión motriz después del ajuste' },
        ],
      },
      references: [REF.ardsnet2000, REF.amato2015, REF.ardsnetCard, REF.nuckton2002, REF.roupie1995, REF.terragni2007, REF.grasso2007],
    },
    question: '¿Por qué hay que subir la frecuencia al bajar el volumen corriente en un SDRA?',
    answer:
      'Porque el espacio muerto de la vía aérea no cambia: con un VT menor pesa más, el alvéolo se ventila menos y, sin más frecuencia, la PaCO₂ sube.',
    patient: {
      crs: 0.028,
      rInsp: 10,
      rExp: 10,
      p0: 0,
      r2: INTUBADO_H.r2,
      ...SDRA_TEJIDO,
      cardiac: LATIDO_SIN_FASE,
      sigmoid: SDRA_FOCAL,
      gas: { alveolarDeadspaceFrac: 0.35, ...SDRA_POCO_RECLUTABLE },
    },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.5, vt: 0.6, rr: 16, ie: 1 / 2, peep: 10, pmax: 50, plimit: 100, pausePct: 0 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Presión motriz alta con VT de 8,5 mL/kg.',
    caution:
      'Curva presión-volumen fija, sin reclutamiento, y fracción de espacio muerto alveolar constante: el SDRA real es heterogéneo, recluta o colapsa según la PEEP y su espacio muerto cambia con la PEEP y el VT. El caso fija la PEEP: este pulmón no se recluta, y subirla no mejora la oxigenación del modelo.',
  },
  {
    id: 'CC-04',
    name: 'PEEP decremental tras reclutamiento',
    synthetic: true,
    category: 'Ventilación protectora',
    level: 3,
    description: 'La misma PEEP da distinta compliance según la historia. Mide antes y después de abrir.',
    clinical: {
      theme: 'SDRA · reclutamiento y PEEP',
      aula: 'proteccion',
      vignette:
        'Mujer de 45 años con SDRA moderado. En volumen control: VT 400 mL, FR 18, PEEP 5, FiO₂ 0,5, con PaO₂/FiO₂ ≈ 125. El equipo decide probar una maniobra de reclutamiento seguida de una PEEP decremental guiada por la Cstat.',
      question:
        'Mide la Cstat a PEEP 5, abre el pulmón con PEEP 20 sostenida unos 30 s, baja a PEEP 9–12 y vuelve a medir. Deja la PEEP final entre 10 y 12, sin perder entrega de O₂ (DO₂), con FiO₂ 0,5.',
      kind: 'ajuste',
      criteria: [
        {
          id: 'antes',
          text: 'Mediste la Cstat a PEEP 5, antes de abrir',
          test: 'cstatBeforeOpening',
          hint: 'Sin Cstat antes de abrir; si ya abriste, reinicia.',
        },
        {
          id: 'abre',
          text: 'Abriste el pulmón con una PEEP alta sostenida',
          test: 'lesson:recruitedFull',
          hint: 'Pulmón cerrado ahora: ábrelo y no bajes de más.',
        },
        {
          id: 'despues',
          text: 'Tras abrir, a PEEP 9–12, Cstat ≥ 1,3 × la inicial',
          test: 'lesson:cstatDecremental',
          hint: 'Falta tras abrir una Cstat bien mayor que la inicial.',
        },
        {
          id: 'peep',
          text: 'La PEEP final queda entre 10 y 12 cmH₂O',
          test: 'peepRange',
          params: { min: 10, max: 12 },
          hint: 'La PEEP final queda fuera del rango pedido.',
        },
        {
          id: 'oxigena',
          text: 'P/F de equilibrio ≥ 180 con FiO₂ ≥ 0,5 (arranca en ≈ 125)',
          test: 'pafiEqMin',
          params: { min: 180, fio2Min: 0.5 },
          hint: 'P/F baja, o bajaste la FiO₂: el shunt no la ve.',
        },
        {
          id: 'do2',
          text: 'DO₂ de equilibrio > 970 mL/min con FiO₂ 0,5 (arranca en ≈ 955)',
          test: 'do2EqMin',
          params: { min: 970, fio2Max: 0.5 },
          hint: 'DO₂ baja: pulmón abierto, menor PEEP, sin subir FiO₂.',
        },
      ],
      reveal:
        'Este pulmón tiene unidades que sólo abren por encima de ≈ 28 cmH₂O de distensión y no se cierran hasta bajar de ≈ 9: histéresis. A PEEP 5 están cerradas y la Cstat es ≈ 29 mL/cmH₂O; tras abrirlas con PEEP 20, a PEEP 10–12 siguen abiertas y sube a ≈ 43. La misma PEEP da distinta mecánica según la historia, que es lo que aprovecha la titulación decremental (Suarez-Sipmann).\n\nLa oxigenación lo confirma: a PEEP 5 el shunt es del 30 % del gasto y la PaO₂/FiO₂ ≈ 124; abierto y a PEEP 11 baja al 15 % y la PaO₂/FiO₂ llega a ≈ 198. Subir la FiO₂ no lo habría logrado: el shunt no la ve. Si la PEEP vuelve a 5, el pulmón se cierra en segundos.\n\nLa PEEP también cuesta gasto, porque frena el retorno venoso. Con el pulmón abierto y FiO₂ 0,5 la DO₂ es ≈ 994 mL/min a PEEP 10, ≈ 979 a 12, ≈ 949 a 16 y ≈ 918 a 20: con 16 o más, menos que cerrado a PEEP 5 (≈ 957). Aquí la mejor PEEP es la más baja que mantiene abierto el pulmón. Suter vio que la de mayor transporte de O₂ coincidía con la de mayor compliance.\n\nPero mecánica no es pronóstico: en el ensayo ART, reclutar y titular la PEEP aumentó la mortalidad a 28 días (55,3 % frente a 49,3 % con PEEP baja). La ESICM sugiere no reclutar de rutina, y ella y la ATS recomiendan en contra de las maniobras prolongadas, de ≥ 35 cmH₂O durante 1 min o más (Grasselli 2023, Qadir 2024); aquí se abre para ver la histéresis.',
      solution: {
        steps: [
          { kind: 'bloqueo', which: 'inspHold', note: 'mide la Cstat a la PEEP inicial' },
          { kind: 'ajuste', changes: { peep: 20 }, waitS: 30, note: 'abre el pulmón: PEEP alta sostenida' },
          { kind: 'ajuste', changes: { peep: 11 }, waitS: 30, note: 'baja a la PEEP decremental' },
          { kind: 'bloqueo', which: 'inspHold', note: 'vuelve a medir la Cstat' },
        ],
      },
      references: [REF.suarez2007, REF.suter1975, REF.art2017, REF.grasselli2023, REF.qadir2024],
    },
    question: '¿Por qué la PEEP decremental encuentra más compliance que la ascendente a la misma PEEP?',
    answer: 'Porque lo abierto a presión alta no se cierra hasta caer por debajo de su presión de cierre, que es menor.',
    patient: {
      crs: 0.03,
      rInsp: 10,
      rExp: 12,
      p0: 0,
      r2: INTUBADA_M.r2,
      ...SDRA_TEJIDO,
      recruit: { frac: 0.6, pOpen: 28, pClose: 9, tauOpenS: 0.6, tauCloseS: 8 },
      gas: SDRA_RECLUTABLE,
    },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.5, vt: 0.4, rr: 18, ie: 1 / 2, peep: 5, pmax: 60, plimit: 100, pausePct: 0 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'La Cstat a la misma PEEP cambia tras la apertura.',
    caution:
      'Un único par de umbrales de apertura y cierre. El gasto cae con la presión pleural pero no con la poscarga del ventrículo derecho, que en el SDRA pesa más: la caída real puede ser mayor. No es una pauta clínica de reclutamiento.',
  },
  {
    id: 'CC-05',
    name: 'Hipercapnia con pulmones sanos',
    synthetic: true,
    category: 'Intercambio gaseoso',
    level: 2,
    description: 'PaCO₂ 87 con pulmones sanos. El volumen minuto no lo es todo.',
    clinical: {
      theme: 'CO₂ · espacio muerto',
      aula: 'ventilacion',
      vignette:
        'Hombre de 58 años, 175 cm, sin enfermedad pulmonar, en el posoperatorio de una cirugía abdominal y aún sedado. Programa: VT 400 mL, FR 10, FiO₂ 0,4. Lleva un intercambiador de calor y humedad y un alargador en la pieza en Y. Suena la alarma de volumen minuto bajo. Gasometría: pH 7,14, PaCO₂ 87 mmHg, HCO₃⁻ 29 mEq/L.',
      question: 'Normaliza la PaCO₂ de equilibrio (35–45 mmHg) sin superar 8 mL/kg de peso predicho y sin provocar atrapamiento.',
      kind: 'ajuste',
      criteria: [
        {
          id: 'paco2',
          text: 'La PaCO₂ de equilibrio queda entre 35 y 45 mmHg',
          test: 'paco2EqRange',
          params: { min: 35, max: 45 },
          hint: 'Cuenta la ventilación alveolar.',
        },
        {
          id: 'vt',
          text: `VT de 8 mL/kg de peso predicho o menos (≤ ${Math.round(8 * pbwHombre(175))} mL)`,
          test: 'vtMaxPerKg',
          params: { mlPerKg: 8, pbw: pbwHombre(175) },
          hint: 'VT alto: el peso predicho sale de la talla.',
        },
        {
          id: 'peepi',
          text: 'Sin atrapamiento: PEEP intrínseca de 2 cmH₂O o menos',
          test: 'autoPeepMax',
          params: { max: 2 },
          hint: 'Hay atrapamiento: falta tiempo espiratorio.',
        },
      ],
      reveal:
        'La PaCO₂ depende de la ventilación alveolar, no del volumen minuto: V̇A = (VT − VD) × (1 − f) × FR, con VD el espacio muerto de la vía aérea y f la fracción alveolar (0,12 en un pulmón sano). Con 200 mL de vía aérea, 400 mL × 10 dan 4 L/min de volumen minuto y sólo 1,8 de ventilación alveolar (VD/VT 0,56).\n\nSubir la FR a 18 la lleva a 3,2 L/min y la PaCO₂ a ≈ 49. Con VT 500 y FR 14 —casi el mismo volumen minuto— sube a 3,7 y la PaCO₂ queda en ≈ 42: con un VT mayor se desperdicia una fracción menor. Cambiar el intercambiador por un humidificador activo y quitar el alargador (≈ 35 mL menos) ayuda, pero no basta: con VT 400 y FR 10 la PaCO₂ sólo baja a ≈ 75.\n\nEn un paciente la PaCO₂ tarda 20–30 min en llegar al nuevo equilibrio, que es cuando se pide la gasometría de control; el simulador recorre ese camino unas 10 veces más rápido.',
      solution: {
        steps: [{ kind: 'ajuste', changes: { vt: 0.5, rr: 14 }, waitS: 35, note: 'más VT con casi el mismo volumen minuto' }],
        alternatives: [{ vt: 0.4, rr: 22 }],
      },
      references: [REF.robertson2015, REF.ardsnetCard],
    },
    question: '¿Por qué, a igual volumen minuto, un VT mayor baja más la PaCO₂?',
    answer:
      'Porque el espacio muerto se paga en cada respiración: con menos respiraciones de más volumen, la fracción desperdiciada (VD/VT) es menor.',
    // Sedado: VCO₂ algo menor que la de un adulto despierto en reposo (≈ 2,5 mL/kg/min, P).
    patient: { crs: 0.05, rInsp: 10, rExp: 10, p0: 0, ...INTUBADO_H, cardiac: LATIDO_SIN_FASE, gas: { deadspaceL: 0.2, vco2MlMin: 180 } },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.4, vt: 0.4, rr: 10, ie: 1 / 2, peep: 5, pmax: 40, plimit: 100, pausePct: 0 },
    // Límite de volumen minuto bajo programado para este paciente (5 L/min): el de su viñeta, no el 4 por omisión.
    alarmLimits: { mveLow: 5 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Volumen minuto bajo y fracción de espacio muerto alta.',
    caution:
      'Espacio muerto de la vía aérea fijo y fracción alveolar constante. El tope de 8 mL/kg es una elección del caso. La gasometría es del modelo, no del equipo.',
  },
  {
    id: 'CC-06',
    name: 'Destete difícil en EPOC',
    synthetic: true,
    category: 'Sincronía',
    level: 2,
    description: 'Un EPOC en presión de soporte que respira con esfuerzo. Explica qué pasa y corrígelo.',
    clinical: {
      theme: 'EPOC · destete',
      vignette:
        'Hombre de 66 años, 170 cm, con EPOC, en destete con presión de soporte 20 cmH₂O y PEEP 5. Respira con esfuerzo: cuentas 26 esfuerzos por minuto en el tórax, pero el ventilador marca una frecuencia menor y avisa de un volumen espirado alto.',
      question: `Responde por qué hay menos respiraciones que esfuerzos y corrígelo, con un VT espirado medio ≥ 5 mL/kg de peso predicho (≥ ${Math.round(5 * pbwHombre(170))} mL) y un pH ≥ 7,35. Comprueba un minuto después de tu último cambio.`,
      kind: 'mixto',
      options: [
        {
          id: 'umbral',
          text: 'Umbral de disparo poco sensible',
          correct: false,
          why: 'El umbral de 2 L/min ya es sensible. Antes de mover flujo el esfuerzo tiene que vencer la PEEP intrínseca que deja el VT grande, y ésa no cambia con el umbral.',
        },
        {
          id: 'falta',
          text: 'Le falta soporte: necesita más presión',
          correct: false,
          why: 'El VT ya es de ≈ 9 mL/kg. Con más soporte el VT crece, queda más aire atrapado y se pierden más esfuerzos.',
        },
        {
          id: 'inefectivos',
          text: 'Esfuerzos inefectivos por aire atrapado',
          correct: true,
          why: 'Con soporte 20 el VT es grande y no alcanza a salir: el esfuerzo siguiente llega con PEEP intrínseca por vencer y no dispara (Thille).',
        },
        {
          id: 'doble',
          text: 'Doble disparo en los esfuerzos largos',
          correct: false,
          why: 'Un doble disparo daría más respiraciones que esfuerzos; aquí el ventilador cuenta menos.',
        },
      ],
      answerHint: 'Tu respuesta no explica por qué el ventilador cuenta menos respiraciones que esfuerzos.',
      criteria: [
        {
          id: 'disparo',
          text: 'Durante el último minuto disparan al menos el 95 % de los esfuerzos',
          test: 'effortsTriggered',
          params: { fraction: 0.95 },
          hint: 'Hay esfuerzos que no disparan.',
        },
        {
          id: 'vt',
          text: `VT espirado medio del último minuto de 5 mL/kg de peso predicho o más (≥ ${Math.round(5 * pbwHombre(170))} mL)`,
          test: 'vteMinPerKg',
          params: { mlPerKg: 5, pbw: pbwHombre(170) },
          hint: 'VT espirado corto: revisa el soporte.',
        },
        // Con poco soporte la PaCO₂ sube y él hace más fuerza, de más durante un par de minutos: con soporte 5 a 8 ese VT
        // pasaba de 5 mL/kg unos 40 segundos. Hace más fuerza sobre 60 mmHg, y desde ≈ 61 el pH que se lee ya baja
        // de 7,35 (E-151).
        {
          id: 'ph',
          text: 'pH ≥ 7,35 todo el último minuto',
          test: 'sinAcidemia',
          hint: 'Acidemia en el último minuto.',
        },
        // Con soporte 20 y ciclaje del 80 % todos disparaban, pero la inspiración duraba la mitad que la del paciente.
        {
          id: 'ets',
          text: 'Ciclaje espiratorio del 50 % o menos',
          test: 'etsMax',
          params: { max: 0.5 },
          hint: 'Ciclaje alto: cortaría la inspiración antes de tiempo.',
        },
      ],
      reveal:
        'Con soporte 20 el volumen corriente es grande (≈ 575 mL, 8,7 mL/kg) y, en un pulmón obstructivo, no alcanza a salir antes del esfuerzo siguiente: éste llega con PEEP intrínseca por vencer y no dispara. Se pierden unos cuatro de cada diez. En las curvas, un esfuerzo inefectivo es una muesca en el flujo espiratorio que no va seguida de una respiración (Georgopoulos).\n\nCon 13 cmH₂O disparan todos, pero el VT espirado medio queda justo en el límite (≈ 330 mL, 5,0 mL/kg); con 14 es de ≈ 345 (5,2 mL/kg). La PaCO₂ de equilibrio pasa de ≈ 39 mmHg (pH 7,47) a ≈ 52 (pH 7,39), cerca de la habitual: no sube más porque los esfuerzos que se perdían ahora disparan y la frecuencia del ventilador casi se duplica (de ≈ 15 a 26/min). Bajar de más tampoco sirve: con soporte 8 el VT queda corto, la PaCO₂ sube y él tiene que hacer un 40 % más de fuerza.\n\nThille asoció los esfuerzos inefectivos a más soporte, volúmenes mayores y un disparo menos sensible. Al bajar el soporte de 20 a 13 cmH₂O, el VT pasó de 10 a 6 mL/kg y los inefectivos, del 45 % al 0 %, sin cambios en la frecuencia del paciente ni en la PaCO₂. Son la asincronía más frecuente, y Blanch halló más mortalidad en quienes tenían más asincronías.',
      solution: {
        steps: [
          { kind: 'ajuste', changes: { psupport: 14 }, waitS: 65, note: 'menos soporte: el VT baja y los esfuerzos vuelven a disparar' },
        ],
      },
      references: [REF.thille2008, REF.thille2006, REF.blanch2015, REF.georgopoulos2006, REF.rialp2015],
    },
    question: '¿Por qué más soporte puede significar peor sincronía?',
    answer:
      'Porque un VT mayor deja menos tiempo para vaciar el pulmón: la PEEP intrínseca resultante se interpone entre el esfuerzo y el disparo.',
    patient: { crs: 0.06, rInsp: 15, rExp: 24, p0: 0, ...INTUBADO_H, efl: EPOC_EFL, gas: EPOC_GAS },
    effort: ESFUERZO_THILLE,
    sensors: idealSensors,
    settings: { ...PS_BASE, fio2: 0.3, psupport: 20, expTriggerPct: 0.25 },
    // Límite de VT alto programado para este paciente: ≈ 10 mL/kg de peso predicho (66 kg), no el 750 mL por omisión.
    alarmLimits: { vteHigh: 0.65 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Frecuencia del ventilador menor que la del paciente.',
    caution:
      'Esfuerzo sintético periódico de frecuencia fija; limitación al flujo como resistor de Starling (presión crítica de 9 cmH₂O, propuesta por el simulador). En el estudio de referencia la PaCO₂ casi no cambió con la corrección; aquí sube algo más porque la frecuencia del esfuerzo no responde a la PaCO₂. Su fuerza sí: aumenta cuando la PaCO₂ pasa de la habitual (60 mmHg), con una pendiente tomada de otros EPOC en destete (Rialp), pero no disminuye cuando baja de ella.',
  },
  {
    id: 'CC-07',
    name: 'Taquipnea en una paciente sedada',
    synthetic: true,
    category: 'Sincronía',
    level: 1,
    description: 'El monitor cuenta más respiraciones que las programadas. Explica por qué y corrígelo.',
    clinical: {
      theme: 'Sedación · asistida-controlada',
      vignette:
        'Mujer de 80 años, sedada tras un paro cardiorrespiratorio, en asistida-controlada por volumen a FR 12 con disparo por flujo de 2 L/min. El monitor marca una FR mayor que la programada y un VT espirado menor que el inspirado. El balón del tubo pierde aire y aún no se puede cambiar.',
      question:
        'Responde por qué hay más respiraciones que las programadas y corrígelo sin apagar el disparo asistido ni insensibilizarlo de más (por flujo, ≤ 6 L/min).',
      kind: 'mixto',
      options: [
        {
          id: 'despierta',
          text: 'Despierta y sus esfuerzos disparan',
          correct: false,
          why: 'Antes de esos disparos no hay caída de presión ni esfuerzo en las curvas: nadie los pide.',
        },
        {
          id: 'doble',
          text: 'Doble disparo: respiraciones apiladas',
          correct: false,
          why: 'Las respiraciones de más llegan tras espirar, separadas, no apiladas sobre la anterior.',
        },
        {
          id: 'alarma',
          text: 'El equipo sube la FR por una alarma',
          correct: false,
          why: 'En asistida-controlada el equipo no cambia la frecuencia por su cuenta: sólo entrega más respiraciones si algo las dispara.',
        },
        {
          id: 'fuga',
          text: 'Autodisparo: la fuga cruza el umbral',
          correct: true,
          why: 'A PEEP 5 la fuga pierde ≈ 3 L/min, más que el umbral de 2, y el latido suma ≈ ±2 L/min: el equipo entrega respiraciones que nadie pidió.',
        },
      ],
      answerHint: 'Tu respuesta no explica quién dispara las respiraciones de más.',
      criteria: [
        {
          id: 'auto',
          text: 'Las tres últimas respiraciones tras tu ajuste no son disparadas',
          test: 'noAutotrigger',
          hint: 'Aún hay autodisparo.',
        },
        {
          id: 'trig',
          text: 'Disparo asistido activo, por flujo, de 6 L/min o menos',
          test: 'flowTriggerMax',
          params: { maxLpm: 6 },
          hint: 'El disparo debe seguir activo, por flujo y bajo el tope.',
        },
      ],
      reveal:
        'El ventilador toma el gas que se escapa por una inspiración y, si supera el umbral de disparo, entrega una respiración que nadie pidió: autodisparo. A PEEP 5 esta fuga pierde ≈ 3 L/min, más que el umbral de 2, y el latido suma una oscilación de ≈ ±2 L/min (del orden de lo que Imanaka midió tras cirugía cardíaca en quienes no autodisparaban): con 4–5 L/min el umbral todavía se cruza cuando coinciden, y con 6 el autodisparo cesa.\n\nLa fuga es uno de los factores principales de asincronía en ventilación no invasiva (Al Otair y BaHammam). Insensibilizar de más también tiene su costo cuando el paciente sí respira: esfuerzos inefectivos.\n\nLa solución definitiva es corregir la fuga, y es urgente: sin autodisparo la ventilación cae (VTesp ≈ 200 mL, pH de equilibrio ≈ 7,21).',
      solution: {
        steps: [{ kind: 'ajuste', changes: { flowTrigger: 6 / 60 }, waitS: 30, note: 'un umbral por encima de la fuga y del latido' }],
      },
      references: [REF.imanaka2000, REF.alotair2020],
    },
    question: '¿Cómo distinguir un autodisparo de una respiración del paciente?',
    answer:
      'En el autodisparo no hay deflexión negativa de presión ni esfuerzo previo, y aparece aunque el paciente esté sedado y sin esfuerzo.',
    patient: { crs: 0.05, rInsp: 10, rExp: 10, p0: 0, ...INTUBADA_M, leakLpmAt10: 4.4 },
    effort: passive,
    sensors: idealSensors,
    settings: {
      vt: 0.5,
      rr: 12,
      ie: 1 / 3,
      peep: 5,
      pmax: 40,
      plimit: 100,
      pausePct: 0,
      assistControl: true,
      flowTrigger: 2 / 60,
      biasFlow: 8 / 60,
    },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Respiraciones asistidas con el esfuerzo apagado.',
    caution: 'Fuga en la pieza en Y que crece con la presión como un orificio, sin compensación de fugas.',
  },
  {
    id: 'CC-08',
    name: 'Incomodidad en presión de soporte',
    synthetic: true,
    category: 'Sincronía',
    level: 3,
    description: 'Una EPOC incómoda en presión de soporte. Explica qué pasa y corrígelo sin dejarla en acidosis.',
    clinical: {
      theme: 'EPOC · presión de soporte',
      vignette:
        'Mujer de 69 años con EPOC, en presión de soporte 18 cmH₂O y FiO₂ 0,3. Está incómoda, pide que le quiten el aire y el ventilador cuenta menos respiraciones que las que ella intenta.',
      question:
        'Responde qué la incomoda y corrígelo: en el último minuto la inspiración del ventilador no dura más de 0,3 s que la suya, disparan todos sus esfuerzos y el pH no baja de 7,35; el de equilibrio, tampoco.',
      kind: 'mixto',
      options: [
        {
          id: 'precoz',
          text: 'Ciclado precoz: corta su inspiración',
          correct: false,
          why: 'Al revés: la máquina sigue insuflando más de 1 s después de que su esfuerzo terminó.',
        },
        {
          id: 'hambre',
          text: 'Hambre de flujo: le falta flujo al inspirar',
          correct: false,
          why: 'En el hambre de flujo la presión se hunde mientras la paciente tira; aquí se mantiene, y lo que sobra es tiempo inspiratorio.',
        },
        {
          id: 'tardio',
          text: 'Ciclado tardío: insufla cuando ya espira',
          correct: true,
          why: 'Con un criterio de ciclado del 5 % el flujo de un pulmón obstructivo tarda en caer: la insuflación sigue más de 1 s después de su esfuerzo, y ella espira contra la máquina.',
        },
        {
          id: 'umbral',
          text: 'Umbral de disparo poco sensible',
          correct: false,
          why: 'Algunos esfuerzos no disparan, pero no por el umbral: llegan cuando la insuflación anterior, alargada, aún no la deja espirar. Corregir el final de la inspiración los recupera.',
        },
      ],
      answerHint: 'Tu respuesta no explica lo que pasa al final de cada inspiración.',
      criteria: [
        {
          id: 'ciclado',
          text: 'Durante el último minuto, la inspiración del ventilador no dura más de 0,3 s que la de la paciente',
          test: 'cyclingDelayMax',
          params: { maxS: 0.3 },
          hint: 'Ciclado aún tardío.',
        },
        {
          id: 'disparo',
          text: 'Durante el último minuto disparan al menos el 95 % de los esfuerzos',
          test: 'effortsTriggered',
          params: { fraction: 0.95 },
          hint: 'Hay esfuerzos que no disparan.',
        },
        // Bajar el soporte también acorta la inspiración en un obstructivo, a costa de ventilar: la PaCO₂ sube y la paciente lo
        // compensa en parte con más fuerza. En régimen estable sólo hace más fuerza con la PaCO₂ sobre 60, que con su
        // bicarbonato es un pH bajo 7,35. Mientras cambia no: por eso el pH se pide durante todo el minuto en que se juzga la
        // sincronía. Medido segundo a segundo, con uno y con dos ajustes, en E-150.
        {
          id: 'ph',
          text: 'pH ≥ 7,35 todo el último minuto, y en el equilibrio',
          test: 'sinAcidemia',
          params: { eqMin: 7.35 },
          hint: 'Acidemia reciente o en camino.',
        },
        {
          id: 'ets',
          text: 'Ciclaje espiratorio del 50 % o menos',
          test: 'etsMax',
          params: { max: 0.5 },
          hint: 'Ciclaje alto: cortaría la inspiración antes de tiempo.',
        },
      ],
      reveal:
        'En soporte de presión la inspiración termina cuando el flujo cae a un porcentaje del pico. En un pulmón obstructivo cae lento y, con un criterio del 5 %, la máquina sigue insuflando más de 1 s después de que la paciente terminó: ciclado tardío. Ella espira contra el ventilador y cerca de la mitad de sus esfuerzos no dispara.\n\nCon 25–50 % la inspiración mecánica termina con la neural; Tassaux mostró en pacientes obstructivos que subir el criterio reduce el retraso y la PEEP intrínseca. Bajar el soporte también la acorta, pero ventila menos: con 12 la PaCO₂ sube a ≈ 63 mmHg y ella hace casi un cuarto más de fuerza.\n\nUn criterio demasiado alto corta la inspiración antes que la paciente: ciclado precoz, otra asincronía (Hess).',
      solution: {
        steps: [
          {
            kind: 'ajuste',
            changes: { expTriggerPct: 0.25 },
            waitS: 65,
            note: 'cicla antes: la inspiración termina con la de la paciente',
          },
        ],
      },
      references: [REF.tassaux2005, REF.hess2005, REF.rialp2015],
    },
    question: '¿Por qué el ciclado tardío es más frecuente en pulmones obstructivos?',
    answer:
      'Porque con una constante de tiempo larga el flujo inspiratorio tarda en caer al porcentaje del pico que termina la inspiración.',
    patient: { rExp: 25, p0: 0, ...INTUBADA_M, ...EPOC_MEDIDA, gas: EPOC_GAS },
    effort: ESFUERZO_EPOC,
    sensors: idealSensors,
    settings: { ...PS_BASE, fio2: 0.3, psupport: 18, expTriggerPct: 0.05 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Ti mecánico mucho mayor que el neural.',
    caution:
      'Esfuerzo sintético periódico de frecuencia fija. Su fuerza aumenta cuando la PaCO₂ pasa de la habitual (60 mmHg), con una pendiente tomada de otros EPOC en destete (Rialp), pero no disminuye cuando baja de ella: es una simplificación de la respiración despierta.',
  },
  {
    id: 'CC-09',
    name: 'Meseta alta en obesidad mórbida',
    synthetic: true,
    category: 'Ventilación protectora',
    level: 3,
    description: 'Un paciente obeso con la meseta sobre 30 y un balón esofágico. Mide antes de decidir.',
    clinical: {
      theme: 'Obesidad · presión transpulmonar',
      vignette: `Hombre de 47 años, 170 cm y 150 kg, sedado tras una laparotomía. Volumen control: VT 400 mL (6 mL/kg de peso predicho), FR 20, PEEP 14. Pplat 32–33 cmH₂O: proponen bajar el VT a 4 mL/kg. Tiene un balón esofágico.`,
      question: `Mide la PL con bloqueos y di qué le pasa al pulmón. Tras tu último ajuste: PL teleespiratoria ≥ 0, PL de meseta ≤ 25 cmH₂O y VT de 6 a 8 mL/kg (${Math.ceil(6 * pbwHombre(170))}–${Math.floor(8 * pbwHombre(170))} mL).`,
      kind: 'mixto',
      options: [
        {
          id: 'sobredistension',
          text: 'Sobredistensión: sobra volumen corriente',
          correct: false,
          why: 'La meseta incluye lo que cuesta mover una pared y un abdomen pesados: la PL de meseta es ≈ 18 y la ΔPL ≈ 10. Bajar el VT no corrige lo que pasa al final de la espiración.',
        },
        {
          id: 'plNegativa',
          text: 'PL teleespiratoria negativa: pleura sobre la PEEP',
          correct: true,
          why: 'Con PEEP 14 la Pes teleespiratoria es ≈ 17 y la PL teleespiratoria queda en ≈ −3. En un pulmón real eso lo cierra al espirar (Fumagalli, Pirrone); este modelo no representa el cierre. Falta PEEP, no sobra volumen.',
        },
        {
          id: 'atrapamiento',
          text: 'Aire atrapado que eleva la meseta',
          correct: false,
          why: 'El bloqueo espiratorio da una PEEP total casi igual a la programada (≈ 14,2): la intrínseca es mínima y no explica la meseta.',
        },
        {
          id: 'peep',
          text: 'PEEP de más: bajarla bajaría la meseta',
          correct: false,
          why: 'Bajarla baja la meseta, pero hunde más la PL teleespiratoria (≈ −5 con PEEP 10): la pleura superaría aún más a la PEEP.',
        },
      ],
      answerHint: 'Tu respuesta no explica lo que mide la PL al final de la espiración.',
      criteria: [
        {
          id: 'plee',
          text: 'PL teleespiratoria ≥ 0 cmH₂O, con un bloqueo espiratorio tras tu último ajuste',
          test: 'plEeMin',
          params: { min: 0 },
          hint: 'PL teleespiratoria negativa, o sin medir tras el ajuste.',
        },
        {
          id: 'plplat',
          text: 'PL de meseta ≤ 25 cmH₂O (la de la tabla, por cociente), con un bloqueo inspiratorio tras tu último ajuste',
          test: 'plPlatMax',
          params: { max: 25 },
          hint: 'PL de meseta de la tabla alta, o sin medir.',
        },
        {
          id: 'vt',
          text: `VT de 6 a 8 mL/kg de peso predicho (${Math.ceil(6 * pbwHombre(170))}–${Math.floor(8 * pbwHombre(170))} mL)`,
          test: 'vtRangePerKg',
          params: { min: 6, max: 8, pbw: pbwHombre(170) },
          hint: 'VT fuera del rango: el peso predicho sale de la talla.',
        },
      ],
      reveal:
        'En la obesidad mórbida la pleura está a presión alta ya en reposo: Behazin midió una presión esofágica de 12,5 ± 3,9 cmH₂O en obesos relajados, frente a 6,9 en no obesos. Aquí, con PEEP 14, la Pes teleespiratoria es ≈ 17,3 y la PL teleespiratoria (PEEP total − Pes) queda en ≈ −3. En un pulmón real eso lo cierra al final de cada espiración (Fumagalli, Pirrone); este modelo no representa ese cierre, sólo la presión que lo causaría.\n\nLa meseta de 32–33 no es toda del pulmón: la pared se lleva el 44 % de la presión motriz. La PL de meseta de la tabla, la que juzga el caso, es la del cociente de elastancias, Pplat × (1 − ΔPes/ΔP) ≈ 18,3: estima la parte no dependiente del pulmón, la más expuesta a sobredistenderse, y el límite de 20–25 es el de Grieco. La directa, Pplat − Pes, es la de la curva (≈ 7,2): más baja, porque el modelo tiene una sola presión pleural.\n\nBajar el VT a 300 mL deja la meseta en ≈ 27,9, «dentro» de 30, pero la PL teleespiratoria sigue en ≈ −3 y la PaCO₂ de equilibrio sube a ≈ 71 mmHg (pH 7,20). Lo que falta es PEEP: con 22 la PL teleespiratoria pasa a ≈ +1,5 y la de meseta queda en ≈ 22,8, con una Pplat de ≈ 40,5. Con 20 apenas pasa de 0 (≈ 0,3); con 26 la de meseta ronda 25 y con 27 lo pasa.\n\nPirrone tituló así la PEEP y la encontró en ≈ 21 cmH₂O, frente a los 11,6 que ponían los clínicos. Fumagalli, en obesos con SDRA, midió una PL teleespiratoria de −5 ± 5 con la PEEP de la tabla ARDSNet (13) y tituló 21–22. En los dos bajó la elastancia pulmonar y mejoró la oxigenación. Aquí no: este pulmón no se recluta, y la Cstat (≈ 22 mL/cmH₂O) y la presión motriz (≈ 18) son las mismas con 10, 14, 22 o 28.',
      solution: {
        steps: [
          {
            kind: 'ajuste',
            changes: { peep: 22 },
            waitS: 30,
            note: 'más PEEP: la que contrarresta la presión pleural al final de la espiración',
          },
          { kind: 'bloqueo', which: 'expHold', note: 'mide la PEEP total y la PL teleespiratoria' },
          { kind: 'bloqueo', which: 'inspHold', note: 'mide la Pplat y la PL de meseta' },
        ],
      },
      references: [REF.behazin2010, REF.pelosi1999, REF.pirrone2016, REF.fumagalli2019, REF.grieco2017],
      pesPlCurve: true,
    },
    question: '¿Por qué una Pplat de 40 puede ser segura en este paciente y una de 28 no?',
    answer:
      'Porque la Pplat es la presión de todo el sistema: en este paciente una parte grande distiende la pared y el abdomen. Lo que distiende el pulmón es la PL, y al final de la espiración puede ser negativa aunque la vía aérea esté a 14.',
    patient: {
      crs: 0.022,
      rInsp: 10,
      rExp: 10,
      p0: 0,
      pesOffsetCmH2O: 11,
      ...INTUBADO_H,
      cardiac: LATIDO_SIN_FASE,
      gas: { shuntBase: 0.15 },
      circulation: OBESO_PARED,
    },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.4, vt: 0.4, rr: 20, ie: 1 / 2, peep: 14, pmax: 60, plimit: 100, pausePct: 0 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Pplat sobre 30 con PL de meseta baja y PL teleespiratoria negativa.',
    caution:
      'La presión esofágica y la transpulmonar son del modelo, no del equipo: una sola presión pleural para todo el pulmón, una Pes de reposo de 11 cmH₂O y una pared el doble de rígida que la medida en obesos anestesiados (Pelosi 1999), por el abdomen a tensión: son elecciones del caso. En otros obesos la pared es casi normal y lo alto es la presión pleural (Behazin, Fumagalli). Este pulmón no se cierra con la PL teleespiratoria negativa ni se recluta: subir la PEEP no mejora aquí la compliance ni la oxigenación, como sí lo hace en muchos obesos. Grieco da el cociente de elastancias por buen sustituto al menos en el no obeso. El gasto cardíaco no ve la pleura de reposo alta, y cuánto baja con la PEEP está ajustado para el caso.',
  },
  {
    id: 'CC-10',
    name: 'Elegir la PEEP en un SDRA',
    synthetic: true,
    category: 'Ventilación protectora',
    level: 3,
    description: 'Un SDRA con la PEEP de la tabla. Mide la Cstat a varias PEEP antes de elegir.',
    clinical: {
      theme: 'SDRA · titulación de la PEEP',
      aula: 'proteccion',
      vignette: `Hombre de 52 años, 170 cm, con un SDRA por neumonía bilateral, sedado y sin esfuerzo. Volumen control: VT 400 mL (6 mL/kg de peso predicho), FR 20, PEEP 8, FiO₂ 0,6. PaO₂/FiO₂ ≈ 130.`,
      question: 'Mide la Cstat con bloqueos a varias PEEP, di qué le pasa a este pulmón y deja la PEEP que elijas, con FiO₂ 0,6.',
      kind: 'mixto',
      options: [
        {
          id: 'reclutable',
          text: 'Pulmón que se abre y se cierra con la PEEP',
          correct: true,
          why: 'Tras una presión alta sostenida la misma PEEP da más Cstat, y bajando la PEEP la Cstat pasa por un máximo: por encima sobredistiende y por debajo vuelven a cerrarse unidades, primero las de cierre más alto.',
        },
        {
          id: 'sobredistension',
          text: 'Sobredistensión: a esta PEEP sobra presión',
          correct: false,
          why: 'Con PEEP 8 la presión motriz es ≈ 12 y la Cstat sube al abrir, no al bajar la PEEP. La sobredistensión aparece arriba: con PEEP 24 la Cstat cae a ≈ 24.',
        },
        {
          id: 'pocoReclutable',
          text: 'No se recluta: la PEEP sólo sobredistiende',
          correct: false,
          why: 'Subiendo la PEEP de 2 en 2 la Cstat apenas cambia (≈ 31–32 de 6 a 16), y así lo parece. Pero tras una presión alta sostenida la Cstat a la misma PEEP sube hasta un 20 %: hay pulmón que abrir. El de CC-03 es el que no se recluta.',
        },
        {
          id: 'atrapamiento',
          text: 'Aire atrapado que eleva la meseta',
          correct: false,
          why: 'El bloqueo espiratorio da una PEEP total de ≈ 8,7 con PEEP 8: menos de 1 cmH₂O de PEEP intrínseca, que no explica una meseta de ≈ 21.',
        },
      ],
      answerHint: 'Tu respuesta no explica por qué la Cstat cambia con la historia de presiones.',
      criteria: [
        {
          id: 'abre',
          text: 'Abriste el pulmón con una presión alta sostenida',
          test: 'recruitedOnce',
          hint: 'Sin apertura completa: falta presión o tiempo.',
        },
        {
          id: 'titula',
          text: 'Tras abrir, bajaste la PEEP midiendo la Cstat hasta pasar su máximo',
          test: 'decrementalMax',
          hint: 'Tras abrir, mide arriba y abajo de la mejor Cstat.',
        },
        {
          id: 'peep',
          text: 'PEEP final 1–4 cmH₂O sobre la de mayor Cstat medida tras abrir',
          test: 'peepSobreMejorCstat',
          params: { min: 1, max: 4 },
          hint: 'PEEP final fuera del margen sobre tu mejor Cstat.',
        },
        {
          id: 'abierto',
          text: 'Tres minutos después del último ajuste, lo abierto sigue abierto',
          test: 'recruitedMin',
          params: { min: 0.85, afterS: 180 },
          hint: 'Hay pulmón cerrado: ábrelo y sostenlo.',
        },
        {
          id: 'oxigena',
          text: 'P/F de equilibrio ≥ 175 con FiO₂ ≥ 0,6 (arranca en ≈ 130)',
          test: 'pafiEqMin',
          params: { min: 175, fio2Min: 0.6, afterS: 180 },
          hint: 'P/F baja, o bajaste la FiO₂: el shunt no la ve.',
        },
      ],
      reveal:
        'Este pulmón tiene unidades que abren y se cierran a presiones distintas. Crotti encontró en el SDRA las dos repartidas como una campana, con la moda de apertura en 20 cmH₂O y la de cierre en 5; aquí van de ≈ 10 a ≈ 42 y de ≈ 3 a ≈ 16, algo más arriba.\n\nSubiendo la PEEP de 2 en 2 la Cstat apenas cambia (≈ 31–32 mL/cmH₂O de 8 a 16) y después cae (≈ 27 a 20): cada escalón abre algo y sobredistiende lo ya abierto. Tras abrir con PEEP 26 durante 30 s, la bajada sí tiene un máximo: ≈ 30 a 20, 35 a 16, 37,3 a 12, 36,7 a 10 y ≈ 32 a 6. Por encima la curva presión-volumen se aplana; por debajo se cierran, una a una, las unidades de cierre más alto.\n\nEse máximo no es la PEEP que mantiene el pulmón abierto: cuando aparece, ya se ha empezado a cerrar algo. Hickling, con un modelo de este tipo, lo halló 2–3,5 cmH₂O por debajo de ella; Suarez-Sipmann, en cerdos, situó el inicio del colapso en la PEEP de la compliance máxima y dejó la PEEP un escalón por encima. Y bajar para buscarlo cierra pulmón: si no se vuelve a abrir, con 14 queda abierto sólo ≈ 73 % de lo ganado (PaO₂/FiO₂ ≈ 158). Reabierto, a los 3–4 minutos con 12 queda ≈ 78 % (≈ 166); con 13 o 14, ≈ 89 % (≈ 180), y con 15, todo (≈ 196). La Cstat no lo distingue (≈ 39–40 de 12 a 15).\n\nLa PEEP también cuesta gasto: 5,0 L/min a PEEP 8, 4,8 a 14 y 4,4 durante la apertura. Y mecánica no es pronóstico: en el ensayo ART, reclutar y titular la PEEP aumentó la mortalidad a 28 días (55,3 % frente a 49,3 % con PEEP baja). La ESICM sugiere no reclutar de rutina, y ella y la ATS recomiendan en contra de las maniobras prolongadas, de ≥ 35 cmH₂O durante 1 min o más (Grasselli 2023, Qadir 2024); aquí se abre para ver la histéresis.',
      solution: {
        steps: [
          { kind: 'bloqueo', which: 'inspHold', note: 'mide la Cstat a la PEEP de partida' },
          { kind: 'ajuste', changes: { peep: 26 }, waitS: 30, note: 'abre el pulmón: PEEP alta sostenida' },
          { kind: 'ajuste', changes: { peep: 20 }, waitS: 30, note: 'empieza a bajar la PEEP' },
          { kind: 'bloqueo', which: 'inspHold', note: 'Cstat a PEEP 20' },
          { kind: 'ajuste', changes: { peep: 18 }, waitS: 30, note: 'baja 2' },
          { kind: 'bloqueo', which: 'inspHold', note: 'Cstat a PEEP 18' },
          { kind: 'ajuste', changes: { peep: 16 }, waitS: 30, note: 'baja 2' },
          { kind: 'bloqueo', which: 'inspHold', note: 'Cstat a PEEP 16' },
          { kind: 'ajuste', changes: { peep: 14 }, waitS: 30, note: 'baja 2' },
          { kind: 'bloqueo', which: 'inspHold', note: 'Cstat a PEEP 14' },
          { kind: 'ajuste', changes: { peep: 12 }, waitS: 30, note: 'baja 2' },
          { kind: 'bloqueo', which: 'inspHold', note: 'Cstat a PEEP 12' },
          { kind: 'ajuste', changes: { peep: 10 }, waitS: 30, note: 'baja 2: la Cstat ya cae' },
          { kind: 'bloqueo', which: 'inspHold', note: 'Cstat a PEEP 10' },
          { kind: 'ajuste', changes: { peep: 26 }, waitS: 30, note: 'vuelve a abrir lo que se cerró al bajar' },
          { kind: 'ajuste', changes: { peep: 14 }, waitS: 180, note: 'la PEEP de la mejor Cstat más 2; espera a que se asiente' },
        ],
      },
      references: [REF.crotti2001, REF.hickling2001, REF.suarez2007, REF.art2017, REF.grasselli2023, REF.qadir2024],
    },
    question: '¿Por qué la PEEP se deja un poco por encima de la de mayor compliance y no en ella?',
    answer:
      'Porque en la decremental el máximo de compliance aparece cuando ya han empezado a cerrarse las unidades de cierre más alto. En este pulmón, tras reabrir, con la PEEP del máximo (12) en unos minutos queda abierto el 78 % de lo ganado (PaO₂/FiO₂ ≈ 166); dos por encima (14), el 89 % (≈ 179), y tres por encima (15), todo (≈ 196).',
    patient: {
      crs: 0.03,
      rInsp: 10,
      rExp: 12,
      p0: 0,
      r2: INTUBADO_H.r2,
      ...SDRA_TEJIDO,
      sigmoid: SDRA_DIFUSO,
      recruit: RECLUTAMIENTO_DISPERSO,
      gas: SDRA_RECLUTABLE,
    },
    effort: passive,
    sensors: idealSensors,
    settings: { fio2: 0.6, vt: 0.4, rr: 20, ie: 1 / 2, peep: 8, pmax: 60, plimit: 100, pausePct: 0 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'La Cstat a la misma PEEP depende de lo que se abrió antes.',
    caution:
      'Nueve clases de unidades con umbrales de apertura y cierre repartidos, sobre una curva presión-volumen fija: sin gravedad, sin regiones y con una sola presión pleural. Los umbrales están algo por encima de las modas de Crotti. Las cifras valen con VT 400, FR 20 e I:E 1:2: otro ajuste cambia la PEEP intrínseca y desplaza el máximo y la diferencia entre él y dos por encima. La apertura aquí es inocua; en los pacientes del ensayo ART aumentó el barotrauma. No es una pauta clínica.',
  },
  {
    id: 'CC-11',
    name: 'Alarmas de apnea en el destete',
    synthetic: true,
    category: 'Sincronía',
    level: 2,
    description: 'Un posoperado en presión de soporte hace alarmas de apnea una y otra vez.',
    clinical: {
      theme: 'Destete · control respiratorio',
      aula: 'ventilacion',
      vignette: `Hombre de 58 años, 175 cm, segundo día tras una cirugía abdominal, poco sedado. Con soporte 18 cmH₂O y PEEP 5 respira volúmenes grandes; en uno o dos minutos salta la alarma de apnea y el equipo pasa a su respaldo. Al volver al soporte, se repite.`,
      question: `Responde por qué deja de respirar y corrígelo: en CPAP/PS, sin respaldo, con al menos el 95 % de sus esfuerzos disparados y cada respiración pedida por él. Comprueba 3 minutos después de tu último cambio.`,
      kind: 'mixto',
      options: [
        {
          id: 'fatiga',
          text: 'Fatiga muscular: le falta soporte',
          correct: false,
          why: 'Los esfuerzos vuelven en cuanto sube la PaCO₂: en el respaldo dispara casi todos. Con más soporte la apnea llega antes.',
        },
        {
          id: 'sobreasistencia',
          text: 'Soporte de más: el CO₂ bajo apaga el impulso',
          correct: true,
          why: 'Cada esfuerzo recibe un volumen grande, la PaCO₂ cae unos milímetros bajo la habitual y el centro respiratorio deja de mandar esfuerzos: una apnea central. En el respaldo la PaCO₂ sube y los esfuerzos vuelven; al volver al mismo soporte, se repite.',
        },
        {
          id: 'sedacion',
          text: 'Sedación excesiva que suprime el impulso',
          correct: false,
          why: 'Con la misma sedación, menos soporte devuelve un esfuerzo regular: lo que apaga el impulso es la PaCO₂ baja que deja el soporte.',
        },
        {
          id: 'umbral',
          text: 'Disparo poco sensible: no ve sus esfuerzos',
          correct: false,
          why: 'Durante la apnea no hay esfuerzo que ver: la Pmus queda plana. Con 2 L/min el latido dispara al ventilador sin que el paciente lo pida.',
        },
      ],
      answerHint: 'Tu respuesta no explica por qué el paciente deja de respirar con el soporte y vuelve a hacerlo en el respaldo.',
      criteria: [
        // Tres minutos: con soporte 14–15 la PaCO₂ oscila en ciclos de ≈ 70–100 s y un minuto aprobaba en las fases
        // tranquilas; tres cubren dos ciclos. Los disparos cuentan sólo con esfuerzo verdadero: con 1 L/min el latido
        // disparaba sin esfuerzo y aprobaba (revisión física, CAS-11).
        {
          id: 'soporte',
          text: '3 min en CPAP/PS, sin respaldo, todo disparado por el paciente',
          test: 'soporteSinRespaldo',
          params: { ventanaS: 180 },
          hint: 'No hay 3 min en CPAP/PS sin respaldo.',
        },
        {
          id: 'disparo',
          text: 'En los últimos 3 min disparan al menos el 95 % de los esfuerzos',
          test: 'effortsTriggered',
          params: { fraction: 0.95, ventanaS: 180 },
          hint: 'Faltan disparos del paciente.',
        },
        {
          id: 'esfuerzo',
          text: 'En los últimos 3 min cada respiración la pide un esfuerzo suyo',
          test: 'disparosConEsfuerzo',
          params: { ventanaS: 180 },
          hint: 'Hay disparos sin esfuerzo suyo.',
        },
      ],
      reveal:
        'Con soporte 18 cada esfuerzo recibe ≈ 725 mL (10 mL/kg de peso predicho) y la PaCO₂ baja de la habitual (40) a ≈ 30 mmHg en menos de un minuto. Unos milímetros bajo la habitual, aquí 6, el centro respiratorio deja de mandar esfuerzos y la Pmus queda plana: es una apnea central, no un esfuerzo que el ventilador no ve. A los 30 s el equipo alarma y pasa a su respaldo (A/C PC); en él la PaCO₂ vuelve a ≈ 39 y con ella los esfuerzos. Confirmar otra vez CPAP/PS con 18 lo repite en ≈ 1,3 min.\n\nCon 14 o 15 la PaCO₂ sube y baja, con pausas de 20–25 s que no hacen saltar la alarma; con 16 llegan a los 30 s y casi siempre vuelve el respaldo. Por eso el caso se juzga sobre 3 minutos. Con 13 o menos respira sin pausas; con 8, PaCO₂ ≈ 40 y VT ≈ 460 mL (6,6 mL/kg). Bajar el soporte no saca del respaldo: hay que confirmar el modo. Un disparo más sensible tampoco lo resuelve: con 1 o 2 L/min el latido dispara al ventilador y la alarma calla, pero esas respiraciones no las pide el paciente. En el respaldo la lectura en vivo marca ciclado tardío: es cierto, pero no es el problema.\n\nMeza provocó respiración periódica con apneas centrales en 11 de 12 sanos dormidos al subir la presión de soporte, con el umbral de apnea entre 1,5 y 5,8 mmHg bajo su PCO₂. Parthasarathy y Tobin vieron apneas centrales con presión de soporte en 6 de 11 críticos, más a menudo con insuficiencia cardíaca (83 % frente a 20 %). Despierto, el impulso no depende sólo del CO₂: tras hiperventilar, Skatrud y Dempsey casi nunca vieron apneas en vigilia (1 de 28 ensayos) y sí en sueño.',
      solution: {
        steps: [
          {
            kind: 'ajuste',
            changes: { psupport: 8 },
            waitS: 120,
            note: 'menos soporte; si la PaCO₂ aún está baja puede venir una última apnea y el respaldo',
          },
          { kind: 'ajuste', changes: { mode: 'CPAP_PS' }, waitS: 185, note: 'confirma el modo: el equipo sale del respaldo' },
        ],
      },
      references: [REF.meza1998, REF.parthasarathy2002, REF.skatrud1983],
    },
    question: '¿Por qué más soporte puede dejar a un paciente sin respirar?',
    answer:
      'Porque el soporte baja la PaCO₂, y el impulso respiratorio depende de ella: unos milímetros bajo la habitual, en sueño o con sedación, el centro respiratorio deja de mandar esfuerzos.',
    patient: { crs: 0.05, rInsp: 8, rExp: 8, p0: 0, ...INTUBADO_H },
    effort: ESFUERZO_QUIMICO,
    sensors: idealSensors,
    settings: { ...PS_BASE, psupport: 18, expTriggerPct: 0.25, flowTrigger: 3 / 60, apneaTimeS: 30 },
    initialV: 'equilibrium',
    perturbations: [],
    observe: 'Respiraciones grandes, después una apnea y el respaldo del equipo.',
    caution:
      'El impulso del modelo responde sólo a la PaCO₂: sin oxígeno, vigilia ni reflejos, con frecuencia neural fija y el umbral de apnea 6 mmHg bajo la PaCO₂ habitual (propuesto: lo medido en sueño va de 1,5 a 6). La PaCO₂ del modelo sube y baja ≈ 10 veces más deprisa que en un paciente, y el receptor no: con la cinética de un adulto real, soporte 18 o 20 deja esfuerzos débiles y perdidos, con pausas de 19–26 s (PaCO₂ ≈ 32–41), sin llegar a 30 s de apnea. La apnea y el vaivén con el respaldo de este caso dependen de esa aceleración. Hay más oscilaciones sostenidas al alcance: soporte 14 o 15, o 16 y 18 con la apnea a los 60 s o con frecuencia mínima. No es una pauta clínica.',
  },
];
