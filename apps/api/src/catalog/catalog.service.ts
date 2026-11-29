import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { EXERCISES } from './exercises';
import { Exercise, Level, TestCase } from './exercise.types';

@Injectable()
export class CatalogService implements OnModuleInit {
  private readonly logger = new Logger(CatalogService.name);
  private readonly bySlug = new Map<string, Exercise>();
  /** Casos de prueba ya materializados (estaticos + generados) por slug. */
  private readonly testsBySlug = new Map<string, TestCase[]>();

  onModuleInit() {
    for (const exercise of EXERCISES) {
      this.bySlug.set(exercise.slug, exercise);
      const dynamic = exercise.dynamicTests ? exercise.dynamicTests() : [];
      this.testsBySlug.set(exercise.slug, [...exercise.tests, ...dynamic]);
    }
    this.assertPairing();
    this.logger.log(
      `Catalogo cargado: ${EXERCISES.length} ejercicios, ` +
        `${[...this.testsBySlug.values()].reduce((a, t) => a + t.length, 0)} casos de prueba`,
    );
  }

  /**
   * Verifica al arrancar que los conjuntos esten realmente emparejados. Si el
   * emparejamiento se rompe (por ejemplo al agregar un ejercicio a un solo
   * conjunto), el contrabalanceo deja de ser valido y el estudio quedaria
   * comparando ejercicios distintos entre condiciones.
   */
  private assertPairing() {
    const porNivel = new Map<string, { set1: string[]; set2: string[] }>();
    for (const ex of EXERCISES) {
      if (ex.level === 'WARMUP') continue;
      const entry = porNivel.get(ex.level) ?? { set1: [], set2: [] };
      (ex.set === 'SET_1' ? entry.set1 : entry.set2).push(ex.pairKey);
      porNivel.set(ex.level, entry);
    }
    for (const [level, { set1, set2 }] of porNivel) {
      const a = [...set1].sort().join(',');
      const b = [...set2].sort().join(',');
      if (a !== b) {
        throw new Error(
          `Emparejamiento roto en el nivel ${level}: SET_1 tiene [${a}] y SET_2 tiene [${b}]. ` +
            'Cada nivel debe tener exactamente un ejercicio por conjunto con el mismo pairKey.',
        );
      }
    }
  }

  all(): Exercise[] {
    return EXERCISES;
  }

  get(slug: string): Exercise {
    const exercise = this.bySlug.get(slug);
    if (!exercise) throw new NotFoundException(`Ejercicio desconocido: ${slug}`);
    return exercise;
  }

  tests(slug: string): TestCase[] {
    return this.testsBySlug.get(slug) ?? [];
  }

  visibleTests(slug: string): TestCase[] {
    return this.tests(slug).filter((t) => t.visible);
  }

  /** Ejercicio de un conjunto y nivel dados. */
  find(set: string, level: Level): Exercise {
    const exercise = EXERCISES.find((e) => e.set === set && e.level === level);
    if (!exercise) {
      throw new NotFoundException(`No hay ejercicio para el conjunto ${set} y el nivel ${level}`);
    }
    return exercise;
  }

  /**
   * Vista del ejercicio que se entrega al cliente. Nunca incluye la solucion de
   * referencia, los casos ocultos ni las pistas: el cliente solo recibe lo que
   * el FeedbackService decide revelar, para que inspeccionar el navegador no
   * permita ver la informacion de la condicion contraria.
   */
  publicView(slug: string) {
    const ex = this.get(slug);
    return {
      slug: ex.slug,
      title: ex.title,
      level: ex.level,
      statement: ex.statement,
      inputFormat: ex.inputFormat,
      outputFormat: ex.outputFormat,
      starterCode: ex.starterCode,
      timeLimitSec: ex.timeLimitSec,
      visibleTests: this.visibleTests(slug).map((t) => ({
        id: t.id,
        input: t.input,
        expected: t.expected,
      })),
      totalTests: this.tests(slug).length,
    };
  }
}
