/**
 * Definicion de los instrumentos. Viven en el backend para que el cliente no
 * pueda alterar los items ni las escalas, y para que el dataset exportado
 * documente exactamente que se pregunto.
 */

export interface LikertItem {
  id: string;
  text: string;
  /** Solo en SUS: los items pares estan formulados en negativo. */
  reversed?: boolean;
}

export interface SliderItem {
  id: string;
  text: string;
  lowAnchor: string;
  highAnchor: string;
  min: number;
  max: number;
  step: number;
}

/** Cuestionario de antecedentes. Caracteriza la muestra y aporta covariables. */
export const BACKGROUND_FIELDS = [
  { id: 'edad', label: 'Edad', type: 'number', min: 18, max: 99 },
  {
    id: 'sexo',
    label: 'Sexo',
    type: 'select',
    options: ['Femenino', 'Masculino', 'Otro', 'Prefiero no responder'],
  },
  { id: 'carrera', label: 'Carrera que cursas', type: 'text' },
  { id: 'anioCursado', label: 'Ano de la carrera que cursas', type: 'number', min: 1, max: 10 },
  {
    id: 'aniosProgramando',
    label: 'Anos que llevas programando (incluye la universidad)',
    type: 'number',
    min: 0,
    max: 40,
  },
  {
    id: 'autopercepcionHabilidad',
    label: 'Como evaluas tu habilidad para programar, de 1 (muy baja) a 5 (muy alta)',
    type: 'scale',
    min: 1,
    max: 5,
  },
  {
    id: 'experienciaPython',
    label: 'Tu experiencia con Python',
    type: 'select',
    options: ['Ninguna', 'Basica', 'Intermedia', 'Avanzada'],
  },
  {
    id: 'usoPlataformasJuez',
    label:
      'Con que frecuencia usas jueces automaticos de curso o practica ' +
      '(plataformas de ejercicios con correccion automatica: HackerRank, LeetCode, Codeforces u otras)',
    type: 'select',
    options: ['Nunca', 'Ocasionalmente', 'Frecuentemente'],
  },
  {
    id: 'plataformasUsadas',
    label: 'Cuales has usado (deja en blanco si ninguna)',
    type: 'text',
    optional: true,
  },
  {
    id: 'usoAsistentesIA',
    label: 'Con que frecuencia usas asistentes de IA para programar',
    type: 'select',
    options: ['Nunca', 'A veces', 'Frecuentemente', 'Siempre'],
  },
] as const;

/**
 * Escala de esfuerzo mental invertido de Paas: un solo item de 5 puntos.
 * Se aplica inmediatamente al cerrar cada ejercicio.
 */
export const PAAS = {
  question: 'En el ejercicio que acabas de terminar, cuanto esfuerzo mental invertiste?',
  min: 1,
  max: 5,
  anchors: {
    1: 'Esfuerzo mental muy bajo',
    2: 'Esfuerzo mental bajo',
    3: 'Esfuerzo mental medio',
    4: 'Esfuerzo mental alto',
    5: 'Esfuerzo mental muy alto',
  },
  seenBefore: {
    question: 'Habias visto antes un problema equivalente a este?',
    options: [
      { value: 'NO', label: 'No' },
      { value: 'UNSURE', label: 'No estoy seguro' },
      { value: 'YES', label: 'Si' },
    ],
  },
} as const;

/**
 * NASA-TLX en version RAW (NTP 544). Cada subescala es una marca de 0 a 20,
 * los 20 intervalos de la escala. El indice es el promedio de las marcas
 * convertidas (marca x 5), de 0 a 100, sin las comparaciones pareadas.
 * Se aplica al cerrar cada bloque.
 */
const NASA_TLX_SCALE = { min: 0, max: 20, step: 1 } as const;

export const NASA_TLX_ITEMS: SliderItem[] = [
  {
    id: 'demandaMental',
    text:
      'Exigencia mental: cuanta actividad mental y perceptiva fue necesaria ' +
      '(pensar, decidir, calcular, recordar, buscar)? Era una tarea facil o dificil, simple o compleja?',
    lowAnchor: 'Muy baja',
    highAnchor: 'Muy alta',
    ...NASA_TLX_SCALE,
  },
  {
    id: 'demandaFisica',
    text:
      'Exigencia fisica: cuanta actividad fisica fue necesaria ' +
      '(pulsar, accionar, mantener la postura)? Era una tarea relajada o cansada?',
    lowAnchor: 'Muy baja',
    highAnchor: 'Muy alta',
    ...NASA_TLX_SCALE,
  },
  {
    id: 'demandaTemporal',
    text:
      'Exigencia temporal: cuanta presion de tiempo sentiste por el ritmo de la tarea? ' +
      'Era un ritmo lento y pausado o rapido y frenetico?',
    lowAnchor: 'Muy baja',
    highAnchor: 'Muy alta',
    ...NASA_TLX_SCALE,
  },
  {
    id: 'rendimiento',
    text:
      'Rendimiento: hasta que punto crees que tuviste exito en lo que la tarea pedia?',
    lowAnchor: 'Muy bien',
    highAnchor: 'Muy mal',
    ...NASA_TLX_SCALE,
  },
  {
    id: 'esfuerzo',
    text:
      'Esfuerzo: cuanto tuviste que trabajar, fisica o mentalmente, para alcanzar tu nivel de resultado?',
    lowAnchor: 'Muy bajo',
    highAnchor: 'Muy alto',
    ...NASA_TLX_SCALE,
  },
  {
    id: 'frustracion',
    text:
      'Frustracion: durante la tarea, que tan inseguro, desanimado, irritado, tenso o preocupado te sentiste?',
    lowAnchor: 'Muy baja',
    highAnchor: 'Muy alta',
    ...NASA_TLX_SCALE,
  },
];

/** System Usability Scale de Brooke: 10 items Likert de 5 puntos. */
export const SUS_ITEMS: LikertItem[] = [
  { id: 'sus1', text: 'Creo que me gustaria usar esta plataforma con frecuencia.' },
  { id: 'sus2', text: 'Encontre la plataforma innecesariamente compleja.', reversed: true },
  { id: 'sus3', text: 'Pense que la plataforma era facil de usar.' },
  {
    id: 'sus4',
    text: 'Creo que necesitaria apoyo tecnico para poder usar esta plataforma.',
    reversed: true,
  },
  {
    id: 'sus5',
    text: 'Encontre que las distintas funciones de la plataforma estaban bien integradas.',
  },
  { id: 'sus6', text: 'Pense que habia demasiada inconsistencia en la plataforma.', reversed: true },
  {
    id: 'sus7',
    text: 'Imagino que la mayoria de las personas aprenderia a usar esta plataforma muy rapido.',
  },
  { id: 'sus8', text: 'Encontre la plataforma muy engorrosa de usar.', reversed: true },
  { id: 'sus9', text: 'Me senti muy seguro usando la plataforma.' },
  {
    id: 'sus10',
    text: 'Necesite aprender muchas cosas antes de poder empezar a usar esta plataforma.',
    reversed: true,
  },
];

/**
 * Puntaje SUS segun el procedimiento estandar: los items directos aportan
 * (respuesta - 1), los inversos aportan (5 - respuesta), y la suma se multiplica
 * por 2,5 para llevarla al rango 0-100.
 *
 * El resultado NO es un porcentaje: 68 es el promedio de referencia habitual.
 */
export function scoreSus(answers: Record<string, number>): number | null {
  let sum = 0;
  for (const item of SUS_ITEMS) {
    const raw = answers[item.id];
    if (!Number.isInteger(raw) || raw < 1 || raw > 5) return null;
    sum += item.reversed ? 5 - raw : raw - 1;
  }
  return sum * 2.5;
}

/**
 * Indice NASA-TLX RAW, de 0 a 100.
 * Cada marca (0 a 20) se convierte multiplicando por 5, como en la NTP 544,
 * y el indice es el promedio de esas seis puntuaciones convertidas.
 * Rendimiento ya trae las anclas invertidas (0 = muy bien, 20 = muy mal),
 * asi que no se recodifica.
 */
export function scoreNasaTlx(answers: Record<string, number>): number | null {
  let sum = 0;
  for (const item of NASA_TLX_ITEMS) {
    const raw = answers[item.id];
    if (!Number.isInteger(raw) || raw < item.min || raw > item.max) return null;
    sum += raw * 5;
  }
  return sum / NASA_TLX_ITEMS.length;
}
