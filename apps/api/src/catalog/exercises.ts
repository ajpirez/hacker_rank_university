import { Exercise, TestCase } from './exercise.types';

/**
 * Catalogo de ejercicios del experimento.
 *
 * Estructura: 1 calentamiento + 2 conjuntos equivalentes de 2 niveles (facil, medio).
 * Los ejercicios con el mismo `pairKey` son el par emparejado entre SET_1 y
 * SET_2; el contrabalanceo de secuencia hace que cada conjunto aparezca el
 * mismo numero de veces en cada condicion de retroalimentacion.
 *
 * Todos los ejercicios entregan un `starterCode` que ya resuelve la lectura de
 * la entrada. Es deliberado: el objeto de estudio es el razonamiento y la
 * depuracion, no el parseo de stdin. Si el participante tuviera que escribir el
 * parseo, los errores de formato actuarian como factor de confusion y una parte
 * del tiempo medido no correspondería a la variable manipulada.
 */

/** Generador congruencial lineal: mismos datos en cada ejecucion y en cada maquina. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TIME_LIMIT = { WARMUP: 180, N1: 360, N2: 600 } as const;

const READ_INTS_STARTER = `import sys

def resolver(nums):
    # TODO: escribe tu solucion aqui y devuelve el resultado.
    return 0

def main():
    datos = sys.stdin.read().split()
    n = int(datos[0])
    nums = [int(x) for x in datos[1:1 + n]]
    print(resolver(nums))

main()
`;

// ---------------------------------------------------------------------------
// Calentamiento
// ---------------------------------------------------------------------------

const WARMUP: Exercise = {
  slug: 'w0-suma-de-dos',
  set: 'WARMUP',
  level: 'WARMUP',
  conceptFamily: 'calentamiento',
  pairKey: 'warmup',
  title: 'Calentamiento: suma de dos numeros',
  timeLimitSec: TIME_LIMIT.WARMUP,
  executionTimeLimitMs: 2000,
  statement:
    'Este ejercicio no se puntua. Sirve para que conozcas la interfaz: el editor, ' +
    'el boton "Ejecutar" (que prueba con los casos visibles) y el boton "Enviar" ' +
    '(que evalua tu solucion contra todos los casos, incluidos los ocultos).\n\n' +
    'Dados dos numeros enteros, entrega su suma.',
  inputFormat: 'Una sola linea con dos enteros separados por un espacio.',
  outputFormat: 'Una linea con la suma de ambos.',
  starterCode: `import sys

def resolver(a, b):
    # TODO: devuelve la suma
    return 0

def main():
    datos = sys.stdin.read().split()
    a, b = int(datos[0]), int(datos[1])
    print(resolver(a, b))

main()
`,
  referenceSolution: `import sys

def main():
    datos = sys.stdin.read().split()
    print(int(datos[0]) + int(datos[1]))

main()
`,
  buggySolutions: [
    {
      label: 'resta en vez de sumar',
      code: `import sys
datos = sys.stdin.read().split()
print(int(datos[0]) - int(datos[1]))
`,
      expectVerdict: 'WRONG_ANSWER',
    },
  ],
  hints: {
    conceptual: 'Revisa que estes usando ambos numeros de la entrada.',
    strategic: 'Basta con imprimir el resultado del operador +.',
  },
  tests: [
    { id: 'w0-1', input: '2 3\n', expected: '5', visible: true },
    { id: 'w0-2', input: '-4 10\n', expected: '6', visible: true },
    { id: 'w0-3', input: '0 0\n', expected: '0', visible: false },
    { id: 'w0-4', input: '1000000 2000000\n', expected: '3000000', visible: false },
  ],
};

// ---------------------------------------------------------------------------
// SET_1 / N1  <->  SET_2 / N1
// Familia: recorrido unico con acumulador condicional.
// Bordes que discriminan: lista vacia, el cero, numeros negativos.
// ---------------------------------------------------------------------------

const S1_N1: Exercise = {
  slug: 's1-n1-suma-pares',
  set: 'SET_1',
  level: 'N1',
  conceptFamily: 'recorrido-acumulador-condicional',
  pairKey: 'acumulador-condicional',
  title: 'Suma de los numeros pares',
  timeLimitSec: TIME_LIMIT.N1,
  executionTimeLimitMs: 2000,
  statement:
    'Dada una lista de numeros enteros, entrega la suma de todos los que sean pares.\n\n' +
    'Recuerda que un numero es par si es divisible por 2. La lista puede venir vacia ' +
    'y puede contener numeros negativos.',
  inputFormat:
    'Linea 1: el entero n (0 <= n <= 100000), cantidad de numeros.\n' +
    'Linea 2: n enteros separados por espacios (-1000000 <= a_i <= 1000000).',
  outputFormat: 'Una linea con la suma de los numeros pares. Si no hay ninguno, entrega 0.',
  starterCode: READ_INTS_STARTER,
  referenceSolution: `import sys

def resolver(nums):
    total = 0
    for x in nums:
        if x % 2 == 0:
            total += x
    return total

def main():
    datos = sys.stdin.read().split()
    n = int(datos[0])
    nums = [int(x) for x in datos[1:1 + n]]
    print(resolver(nums))

main()
`,
  buggySolutions: [
    {
      label: 'suma los impares',
      code: `import sys
datos = sys.stdin.read().split()
n = int(datos[0])
nums = [int(x) for x in datos[1:1 + n]]
print(sum(x for x in nums if x % 2 != 0))
`,
      expectVerdict: 'WRONG_ANSWER',
    },
    {
      label: 'indexa datos[1] sin proteger la lista vacia',
      code: `import sys
datos = sys.stdin.read().split()
n = int(datos[0])
nums = [int(x) for x in datos[1:1 + n]]
total = nums[0] if nums[0] % 2 == 0 else 0
for x in nums[1:]:
    if x % 2 == 0:
        total += x
print(total)
`,
      expectVerdict: 'RUNTIME_ERROR',
    },
  ],
  hints: {
    conceptual:
      'Revisa tres situaciones por separado: que la lista venga vacia, que aparezca ' +
      'el numero 0 (que es par) y que aparezcan numeros negativos. Alguna de ellas ' +
      'no esta quedando bien clasificada por tu condicion.',
    strategic:
      'Un unico recorrido con un acumulador inicializado en 0 es suficiente. No ' +
      'necesitas construir una lista intermedia, ordenar, ni tratar el primer ' +
      'elemento como un caso aparte.',
  },
  tests: [
    { id: 's1n1-1', input: '5\n1 2 3 4 5\n', expected: '6', visible: true },
    { id: 's1n1-2', input: '3\n2 4 6\n', expected: '12', visible: true },
    { id: 's1n1-3', input: '0\n\n', expected: '0', visible: false, label: 'lista vacia' },
    { id: 's1n1-4', input: '4\n1 3 5 7\n', expected: '0', visible: false, label: 'sin pares' },
    {
      id: 's1n1-5',
      input: '6\n-2 -3 0 7 8 -10\n',
      expected: '-4',
      visible: false,
      label: 'negativos y cero',
    },
    { id: 's1n1-6', input: '1\n0\n', expected: '0', visible: false, label: 'solo el cero' },
  ],
  dynamicTests: () => [buildIntSumTest('s1n1-perf', 20000, 7717, (x) => x % 2 === 0)],
};

const S2_N1: Exercise = {
  slug: 's2-n1-suma-multiplos-3',
  set: 'SET_2',
  level: 'N1',
  conceptFamily: 'recorrido-acumulador-condicional',
  pairKey: 'acumulador-condicional',
  title: 'Suma de los multiplos de 3',
  timeLimitSec: TIME_LIMIT.N1,
  executionTimeLimitMs: 2000,
  statement:
    'Dada una lista de numeros enteros, entrega la suma de todos los que sean ' +
    'multiplos de 3.\n\n' +
    'Recuerda que un numero es multiplo de 3 si al dividirlo por 3 el resto es 0. ' +
    'La lista puede venir vacia y puede contener numeros negativos.',
  inputFormat:
    'Linea 1: el entero n (0 <= n <= 100000), cantidad de numeros.\n' +
    'Linea 2: n enteros separados por espacios (-1000000 <= a_i <= 1000000).',
  outputFormat:
    'Una linea con la suma de los multiplos de 3. Si no hay ninguno, entrega 0.',
  starterCode: READ_INTS_STARTER,
  referenceSolution: `import sys

def resolver(nums):
    total = 0
    for x in nums:
        if x % 3 == 0:
            total += x
    return total

def main():
    datos = sys.stdin.read().split()
    n = int(datos[0])
    nums = [int(x) for x in datos[1:1 + n]]
    print(resolver(nums))

main()
`,
  buggySolutions: [
    {
      label: 'suma los que NO son multiplos de 3',
      code: `import sys
datos = sys.stdin.read().split()
n = int(datos[0])
nums = [int(x) for x in datos[1:1 + n]]
print(sum(x for x in nums if x % 3 != 0))
`,
      expectVerdict: 'WRONG_ANSWER',
    },
    {
      label: 'excluye el cero, que si es multiplo de 3',
      code: `import sys
datos = sys.stdin.read().split()
n = int(datos[0])
nums = [int(x) for x in datos[1:1 + n]]
print(sum(x for x in nums if x > 0 and x % 3 == 0))
`,
      expectVerdict: 'WRONG_ANSWER',
    },
    {
      label: 'falla con la lista vacia',
      code: `import sys
datos = sys.stdin.read().split()
n = int(datos[0])
nums = [int(x) for x in datos[1:1 + n]]
mejor = nums[0]
total = 0
for x in nums:
    if x % 3 == 0:
        total += x
print(total)
`,
      expectVerdict: 'RUNTIME_ERROR',
    },
  ],
  hints: {
    conceptual:
      'Revisa tres situaciones por separado: que la lista venga vacia, que aparezca ' +
      'el numero 0 (que es multiplo de 3) y que aparezcan numeros negativos. Alguna ' +
      'de ellas no esta quedando bien clasificada por tu condicion.',
    strategic:
      'Un unico recorrido con un acumulador inicializado en 0 es suficiente. No ' +
      'necesitas construir una lista intermedia ni tratar el primer elemento como ' +
      'un caso aparte.',
  },
  tests: [
    { id: 's2n1-1', input: '5\n1 3 5 6 9\n', expected: '18', visible: true },
    { id: 's2n1-2', input: '3\n3 3 3\n', expected: '9', visible: true },
    { id: 's2n1-3', input: '0\n\n', expected: '0', visible: false, label: 'lista vacia' },
    {
      id: 's2n1-4',
      input: '4\n1 2 4 5\n',
      expected: '0',
      visible: false,
      label: 'sin multiplos',
    },
    {
      id: 's2n1-5',
      input: '6\n-3 -6 0 7 9 -1\n',
      expected: '0',
      visible: false,
      label: 'negativos y cero que se cancelan',
    },
    { id: 's2n1-6', input: '1\n0\n', expected: '0', visible: false, label: 'solo el cero' },
  ],
  dynamicTests: () => [buildIntSumTest('s2n1-perf', 20000, 4241, (x) => x % 3 === 0)],
};

// ---------------------------------------------------------------------------
// SET_1 / N2  <->  SET_2 / N2
// Familia: conteo con diccionario y segundo recorrido con criterio de desempate.
// Bordes que discriminan: empates, entrada de tamano 1, ausencia de resultado.
// ---------------------------------------------------------------------------

const S1_N2: Exercise = {
  slug: 's1-n2-palabra-mas-frecuente',
  set: 'SET_1',
  level: 'N2',
  conceptFamily: 'conteo-diccionario-desempate',
  pairKey: 'conteo-diccionario',
  title: 'La palabra mas frecuente',
  timeLimitSec: TIME_LIMIT.N2,
  executionTimeLimitMs: 3000,
  statement:
    'Dada una lista de palabras, entrega la que aparece mas veces.\n\n' +
    'Si dos o mas palabras empatan en cantidad de apariciones, entrega la menor ' +
    'en orden alfabetico.\n\n' +
    'Las palabras estan formadas solo por letras minusculas sin acentos.',
  inputFormat:
    'Linea 1: el entero n (1 <= n <= 100000), cantidad de palabras.\n' +
    'Linea 2: n palabras separadas por espacios.',
  outputFormat: 'Una linea con la palabra buscada.',
  starterCode: `import sys

def resolver(palabras):
    # TODO: escribe tu solucion aqui y devuelve la palabra buscada.
    return ""

def main():
    datos = sys.stdin.read().split()
    n = int(datos[0])
    palabras = datos[1:1 + n]
    print(resolver(palabras))

main()
`,
  referenceSolution: `import sys
from collections import Counter

def resolver(palabras):
    conteo = Counter(palabras)
    # Maximizar la frecuencia y, a igual frecuencia, minimizar la palabra.
    return min(conteo.items(), key=lambda par: (-par[1], par[0]))[0]

def main():
    datos = sys.stdin.read().split()
    n = int(datos[0])
    palabras = datos[1:1 + n]
    print(resolver(palabras))

main()
`,
  buggySolutions: [
    {
      label: 'ignora el criterio de desempate (usa max sobre el conteo)',
      code: `import sys
from collections import Counter
datos = sys.stdin.read().split()
n = int(datos[0])
palabras = datos[1:1 + n]
conteo = Counter(palabras)
print(max(conteo, key=lambda p: conteo[p]))
`,
      expectVerdict: 'WRONG_ANSWER',
    },
    {
      label: 'desempata por la mayor alfabetica en vez de la menor',
      code: `import sys
from collections import Counter
datos = sys.stdin.read().split()
n = int(datos[0])
palabras = datos[1:1 + n]
conteo = Counter(palabras)
print(max(conteo.items(), key=lambda par: (par[1], par[0]))[0])
`,
      expectVerdict: 'WRONG_ANSWER',
    },
  ],
  hints: {
    conceptual:
      'El enunciado fija un criterio de desempate: cuando dos palabras aparecen el ' +
      'mismo numero de veces debe ganar la menor en orden alfabetico. Comprueba que ' +
      'devuelve tu solucion ante un empate, porque las funciones de maximo suelen ' +
      'quedarse con la primera que encuentran y ese orden no es el alfabetico.',
    strategic:
      'Cuenta las apariciones en un diccionario en un solo recorrido y despues elige ' +
      'el resultado comparando la pareja (frecuencia, palabra): te conviene maximizar ' +
      'la frecuencia y, a igual frecuencia, minimizar la palabra.',
  },
  tests: [
    { id: 's1n2-1', input: '5\npan pan queso queso pan\n', expected: 'pan', visible: true },
    { id: 's1n2-2', input: '3\na b b\n', expected: 'b', visible: true },
    {
      id: 's1n2-3',
      input: '4\nsol luna sol luna\n',
      expected: 'luna',
      visible: false,
      label: 'empate entre dos',
    },
    { id: 's1n2-4', input: '1\nunico\n', expected: 'unico', visible: false, label: 'una palabra' },
    {
      id: 's1n2-5',
      input: '6\nb a b a c c\n',
      expected: 'a',
      visible: false,
      label: 'empate triple',
    },
    {
      id: 's1n2-6',
      input: '7\nzz z zz z zz aa aa\n',
      expected: 'zz',
      visible: false,
      label: 'ganadora clara con empate detras',
    },
    {
      id: 's1n2-7',
      input: '4\nbb bb aa aa\n',
      expected: 'aa',
      visible: false,
      label: 'empate donde la menor va segunda',
    },
  ],
  dynamicTests: () => [buildWordsTest('s1n2-perf', 60000, 9091)],
};

const S2_N2: Exercise = {
  slug: 's2-n2-primer-caracter-unico',
  set: 'SET_2',
  level: 'N2',
  conceptFamily: 'conteo-diccionario-desempate',
  pairKey: 'conteo-diccionario',
  title: 'Primer caracter que no se repite',
  timeLimitSec: TIME_LIMIT.N2,
  executionTimeLimitMs: 3000,
  statement:
    'Dada una cadena de texto, entrega la posicion (empezando en 0) del primer ' +
    'caracter que aparece exactamente una vez en toda la cadena.\n\n' +
    'Si todos los caracteres se repiten, entrega -1.\n\n' +
    'La cadena esta formada solo por letras minusculas sin acentos y sin espacios.',
  inputFormat: 'Una sola linea con la cadena s (1 <= largo de s <= 100000).',
  outputFormat:
    'Una linea con la posicion del primer caracter que no se repite, o -1 si no existe.',
  starterCode: `import sys

def resolver(s):
    # TODO: escribe tu solucion aqui y devuelve la posicion buscada.
    return -1

def main():
    s = sys.stdin.read().strip()
    print(resolver(s))

main()
`,
  referenceSolution: `import sys
from collections import Counter

def resolver(s):
    conteo = Counter(s)
    for i, c in enumerate(s):
        if conteo[c] == 1:
            return i
    return -1

def main():
    s = sys.stdin.read().strip()
    print(resolver(s))

main()
`,
  buggySolutions: [
    {
      label: 'devuelve el caracter en vez de la posicion',
      code: `import sys
from collections import Counter
s = sys.stdin.read().strip()
conteo = Counter(s)
for c in s:
    if conteo[c] == 1:
        print(c)
        break
else:
    print(-1)
`,
      expectVerdict: 'WRONG_ANSWER',
    },
    {
      label: 'no contempla el caso sin resultado',
      code: `import sys
from collections import Counter
s = sys.stdin.read().strip()
conteo = Counter(s)
for i, c in enumerate(s):
    if conteo[c] == 1:
        print(i)
        break
`,
      expectVerdict: 'WRONG_ANSWER',
    },
  ],
  hints: {
    conceptual:
      'Considera por separado dos situaciones que el enunciado define de forma ' +
      'explicita: que ningun caracter sea unico (hay un valor concreto que debes ' +
      'entregar) y que la cadena tenga un solo caracter. Ademas revisa si estas ' +
      'entregando la posicion o el caracter.',
    strategic:
      'Cuenta primero todas las apariciones en un diccionario y despues haz un ' +
      'segundo recorrido en orden para devolver el primer indice cuyo conteo sea 1. ' +
      'Contar las apariciones de cada caracter dentro del recorrido te deja en ' +
      'tiempo cuadratico.',
  },
  tests: [
    { id: 's2n2-1', input: 'programacion\n', expected: '0', visible: true },
    { id: 's2n2-2', input: 'aabb\n', expected: '-1', visible: true },
    { id: 's2n2-3', input: 'aabbc\n', expected: '4', visible: false, label: 'unico al final' },
    { id: 's2n2-4', input: 'z\n', expected: '0', visible: false, label: 'un solo caracter' },
    { id: 's2n2-5', input: 'abcabcx\n', expected: '6', visible: false, label: 'unico al final' },
    {
      id: 's2n2-6',
      input: 'aabbccddeeffg\n',
      expected: '12',
      visible: false,
      label: 'todos repetidos salvo el ultimo',
    },
    {
      id: 's2n2-7',
      input: 'abcdabcd\n',
      expected: '-1',
      visible: false,
      label: 'sin resultado con varios distintos',
    },
  ],
  dynamicTests: () => [buildFirstUniqueTest('s2n2-perf', 20000, 3313)],
};

// ---------------------------------------------------------------------------
// Generadores deterministas de los casos de rendimiento
// ---------------------------------------------------------------------------

function buildIntSumTest(
  id: string,
  n: number,
  seed: number,
  keep: (x: number) => boolean,
): TestCase {
  const rnd = lcg(seed);
  const nums: number[] = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * 2_000_001) - 1_000_000;
    nums.push(x);
    if (keep(x)) total += x;
  }
  return {
    id,
    input: `${n}\n${nums.join(' ')}\n`,
    expected: String(total),
    visible: false,
    label: `entrada grande (n=${n})`,
  };
}

function buildWordsTest(id: string, n: number, seed: number): TestCase {
  const rnd = lcg(seed);
  const alfabeto = 'abcdefghijklmnopqrstuvwxyz';
  const vocabulario: string[] = [];
  for (let i = 0; i < 300; i++) {
    const largo = 3 + Math.floor(rnd() * 5);
    let w = '';
    for (let j = 0; j < largo; j++) w += alfabeto[Math.floor(rnd() * 26)];
    vocabulario.push(w);
  }
  const palabras: string[] = [];
  const conteo = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const w = vocabulario[Math.floor(rnd() * vocabulario.length)];
    palabras.push(w);
    conteo.set(w, (conteo.get(w) ?? 0) + 1);
  }
  let mejor = '';
  let mejorConteo = -1;
  for (const [w, c] of conteo) {
    if (c > mejorConteo || (c === mejorConteo && w < mejor)) {
      mejor = w;
      mejorConteo = c;
    }
  }
  return {
    id,
    input: `${n}\n${palabras.join(' ')}\n`,
    expected: mejor,
    visible: false,
    label: `entrada grande (n=${n})`,
  };
}

function buildFirstUniqueTest(id: string, n: number, seed: number): TestCase {
  // Se construye con todos los caracteres repetidos salvo uno cerca del final,
  // para que una solucion cuadratica tenga que recorrer casi toda la cadena.
  const rnd = lcg(seed);
  const alfabeto = 'abcdefghijklmnopqrstuvwxy'; // se reserva la 'z' como unica
  const mitad = Math.floor((n - 1) / 2);
  const chars: string[] = [];
  for (let i = 0; i < mitad; i++) chars.push(alfabeto[Math.floor(rnd() * alfabeto.length)]);
  const s = chars.join('') + chars.join('') + 'z';
  const conteo = new Map<string, number>();
  for (const c of s) conteo.set(c, (conteo.get(c) ?? 0) + 1);
  let esperado = -1;
  for (let i = 0; i < s.length; i++) {
    if (conteo.get(s[i]) === 1) {
      esperado = i;
      break;
    }
  }
  return {
    id,
    input: `${s}\n`,
    expected: String(esperado),
    visible: false,
    label: `entrada grande (largo=${s.length})`,
  };
}



export const EXERCISES: Exercise[] = [WARMUP, S1_N1, S1_N2, S2_N1, S2_N2];
