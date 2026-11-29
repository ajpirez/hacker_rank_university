/**
 * Verificacion automatizada previa a la recoleccion de datos.
 *
 * El protocolo exige comprobar, antes de la primera sesion, que el juez y la
 * escalera de pistas se comporten exactamente como estan especificados. Este
 * script envia a los ejercicios la solucion de referencia y las soluciones
 * defectuosas conocidas, y verifica:
 *
 *   1. que la solucion de referencia sea ACEPTADA y supere todos los casos;
 *   2. que cada solucion defectuosa produzca el veredicto declarado (respuesta
 *      incorrecta, excepcion o exceso de tiempo);
 *   3. que la condicion BIN no filtre nada mas que el veredicto y el conteo;
 *   4. que la condicion PROG entregue exactamente 1, 2 y 3 pistas tras el
 *      primer, segundo y tercer fallo.
 *
 * Ejecutar con:  pnpm verify:catalog
 */

import { EXERCISES } from '../src/catalog/exercises';
import { CatalogService } from '../src/catalog/catalog.service';
import { JudgeService } from '../src/judge/judge.service';
import { FeedbackService } from '../src/judge/feedback.service';
import { LocalPythonRunner } from '../src/runner/local-python.runner';
import { DockerPythonRunner } from '../src/runner/docker-python.runner';
import { CodeRunner } from '../src/runner/runner.interface';

const failures: string[] = [];

function check(ok: boolean, description: string, detail = '') {
  if (ok) {
    console.log(`  ok    ${description}`);
  } else {
    console.log(`  FALLA ${description}${detail ? ` -> ${detail}` : ''}`);
    failures.push(`${description}${detail ? ` (${detail})` : ''}`);
  }
}

async function main() {
  const runner: CodeRunner =
    (process.env.RUNNER || 'local') === 'docker'
      ? new DockerPythonRunner()
      : new LocalPythonRunner();

  const catalog = new CatalogService();
  catalog.onModuleInit();
  const judge = new JudgeService(runner, catalog);
  const feedback = new FeedbackService();

  console.log(`\nVerificando ${EXERCISES.length} ejercicios con el runner "${runner.name}"\n`);

  for (const exercise of EXERCISES) {
    const tests = catalog.tests(exercise.slug);
    console.log(`${exercise.slug}  (${exercise.set}/${exercise.level}, ${tests.length} casos)`);

    // 1. Solucion de referencia.
    const reference = await judge.judgeSubmission(exercise, exercise.referenceSolution);
    check(
      reference.verdict === 'ACCEPTED' && reference.testsPassed === reference.testsTotal,
      'la solucion de referencia es aceptada',
      `veredicto=${reference.verdict} ${reference.testsPassed}/${reference.testsTotal}` +
        (reference.errorClass ? ` clase=${reference.errorClass}` : ''),
    );

    // 2. Soluciones defectuosas conocidas.
    for (const buggy of exercise.buggySolutions) {
      const result = await judge.judgeSubmission(exercise, buggy.code);
      check(
        result.verdict === buggy.expectVerdict,
        `"${buggy.label}" produce ${buggy.expectVerdict}`,
        `veredicto=${result.verdict} ${result.testsPassed}/${result.testsTotal}`,
      );

      if (result.verdict === buggy.expectVerdict && buggy.expectVerdict !== 'ACCEPTED') {
        // 3. La condicion de control no debe revelar nada extra.
        const bin = feedback.build({
          mode: 'BIN',
          exercise,
          result,
          failedAttempts: 3,
        });
        check(
          bin.hintLevel === 0 &&
            bin.hints === undefined &&
            bin.failingTest === undefined &&
            bin.errorClass === undefined &&
            bin.errorMessage === undefined,
          'la condicion BIN solo revela veredicto y conteo',
          JSON.stringify(Object.keys(bin)),
        );

        // 4. La escalera de pistas de PROG avanza 1 -> 2 -> 3.
        for (const failedAttempts of [1, 2, 3, 4]) {
          const prog = feedback.build({ mode: 'PROG', exercise, result, failedAttempts });
          const expectedHints = Math.min(failedAttempts, 3);
          check(
            prog.hintLevel === expectedHints &&
              (prog.hints?.length ?? 0) === expectedHints &&
              prog.failingTest !== undefined,
            `PROG entrega ${expectedHints} pista(s) tras ${failedAttempts} fallo(s)`,
            `nivel=${prog.hintLevel} pistas=${prog.hints?.length ?? 0}`,
          );
        }

        // Ninguna pista debe contener codigo ejecutable: la especificacion dice
        // que las pistas describen la estrategia, nunca la solucion.
        const prog3 = feedback.build({ mode: 'PROG', exercise, result, failedAttempts: 3 });
        const hintText = (prog3.hints ?? []).map((h) => h.text).join('\n');
        // Los patrones exigen sintaxis de Python, no palabras sueltas: el texto
        // esta en espanol y terminos como "define" o "imprime" no son codigo.
        const codePatterns = [
          /\bdef\s+\w+\s*\(/,
          /\breturn\s+\S/,
          /\bfor\s+\w+\s+in\s+\w/,
          /\bprint\s*\(/,
          /\bif\s+.+:\s*$/m,
          /[\w\]]\s*(==|!=|<=|>=)\s*[\w'"]/,
          /\w+\[\s*\w+\s*\]/,
        ];
        const offending = codePatterns.find((pattern) => pattern.test(hintText));
        check(
          offending === undefined,
          'las pistas no contienen codigo',
          offending ? `coincide con ${offending}` : '',
        );
      }
    }

    // Un envio aceptado nunca debe gatillar pistas.
    const accepted = feedback.build({
      mode: 'PROG',
      exercise,
      result: reference,
      failedAttempts: 0,
    });
    check(
      accepted.hintLevel === 0 && (accepted.hints?.length ?? 0) === 0,
      'un envio aceptado no entrega pistas',
    );

    console.log('');
  }

  // Emparejamiento de conjuntos: si se rompe, el contrabalanceo compara
  // ejercicios distintos entre condiciones y el diseno deja de ser valido.
  console.log('emparejamiento de conjuntos');
  for (const level of ['N1', 'N2']) {
    const set1 = EXERCISES.find((e) => e.set === 'SET_1' && e.level === level);
    const set2 = EXERCISES.find((e) => e.set === 'SET_2' && e.level === level);
    check(
      !!set1 && !!set2 && set1.pairKey === set2.pairKey,
      `el nivel ${level} tiene un par equivalente`,
      `${set1?.slug} <-> ${set2?.slug}`,
    );
    check(
      !!set1 && !!set2 && set1.timeLimitSec === set2.timeLimitSec,
      `el nivel ${level} usa el mismo limite de tiempo en ambos conjuntos`,
    );
    // Longitud de la solucion de referencia comparable: es el proxy declarado en
    // la propuesta para sostener que los ejercicios son de dificultad pareja.
    const lines = (code?: string) =>
      (code ?? '').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length;
    const diff = Math.abs(lines(set1?.referenceSolution) - lines(set2?.referenceSolution));
    check(diff <= 4, `el nivel ${level} tiene soluciones de largo comparable`, `diferencia=${diff} lineas`);
  }

  console.log('');
  if (failures.length > 0) {
    console.error(`${failures.length} comprobacion(es) fallaron:\n`);
    for (const failure of failures) console.error(`  - ${failure}`);
    console.error('\nNO iniciar la recoleccion de datos hasta corregir esto.');
    process.exit(1);
  }
  console.log('Todas las comprobaciones pasaron. El catalogo esta listo para recolectar.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
