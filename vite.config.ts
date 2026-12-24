import { defineConfig } from 'vite';
import { ENGINE_VERSION } from './src/engine/version.ts';
import pkg from './package.json' with { type: 'json' };

if (pkg.version !== ENGINE_VERSION) throw new Error('La versión del paquete debe coincidir con ENGINE_VERSION.');

// Simulador EDUCATIVO · NO USO CLÍNICO. Sin backend, sin dependencias en tiempo de ejecución.
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'engine-version-html',
      transformIndexHtml: (html) => html.replaceAll('%ENGINE_VERSION%', ENGINE_VERSION),
    },
  ],
  build: { target: 'es2022', sourcemap: false },
  worker: { format: 'es' },
  // PORT cambia el puerto del servidor que se arranque (dev o preview) para que varios worktrees o sesiones corran a la
  // vez; es la variable que fija la app de escritorio con autoPort (.claude/launch.json). strictPort se queda: con el
  // puerto ocupado, Vite falla en vez de saltar a otro que nadie espera.
  server: { port: Number(process.env.PORT) || 5173, strictPort: true },
  preview: { port: Number(process.env.PORT) || 4173, strictPort: true },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/bench/**/*.test.ts', 'tests/validacion/**/*.test.ts'],
    environment: 'node',
    reporters: ['default'],
    // Estas pruebas simulan minutos de ventilación paso a paso: varias tardan segundos por derecho propio. Con los 5 s
    // por omisión, agotar el plazo no señalaba ninguna regresión —sólo que la máquina estaba ocupada— y ya hizo fallar
    // la integración continua tres veces sin que nada estuviera mal. El plazo sólo existe para atrapar un bucle infinito:
    // es el mismo para todas y dobla lo que tarda la más larga (111 s) en el servidor más lento que ha dado GitHub.
    testTimeout: 240_000,
  },
});
