import { planSteps, warmUpEndMs } from '../engine/clock';
import { Simulator, type SimulatorInit } from '../engine/simulator';
import { profileFor } from '../profiles';
import { exportSession, importSession, replaySession } from '../history/session';
import type { Scenario } from '../scenarios';
import type { Discontinuity, EngineToMain, MainToEngine } from './protocol';

/** Máximo de pasos por lote: 1 s de tiempo simulado con dt = 4 ms. El exceso se descarta y se registra (TIM-04). */
export const MAX_STEPS_PER_BATCH = 250;
export const TICK_MS = 20;
export const FRAME_EVERY_TICKS = 2;

/**
 * Anfitrión del motor: reloj de pared → acumulador → pasos fijos. Se ejecuta dentro de un Worker o, como respaldo, en la página.
 * requestAnimationFrame NUNCA gobierna la fisiología; aquí sólo hay setInterval + tiempo acumulado con tope.
 */
export class EngineHost {
  private sim: Simulator | null = null;
  private running = false;
  private speed = 1;
  private pauseReason: string | null = null;
  private accMs = 0;
  private lastNow: number | null = null;
  private tickCount = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private discontinuities: Discontinuity[] = [];
  private generation = 0;
  private scenarioPerturbations: { atSimTimeMs: number; apply: () => void; note: string }[] = [];
  /** Objetivo absoluto: se pausa en el primer paso fijo que lo alcanza (VIS). */
  private autopauseAtMs: number | null = null;
  /** Las pausas automáticas que siguen a la actual, en orden creciente. */
  private autopauseThenMs: number[] = [];

  /**
   * `initialGeneration`: la última generación que vio la interfaz. El respaldo en página que sustituye a un Worker caído
   * sigue contando desde ella: si volviera a empezar en 0, al rehacer el init terminaba en el mismo número y la interfaz
   * no reconocía la sesión nueva (la lección seguía con las banderas y los tiempos de la anterior).
   */
  constructor(
    private readonly post: (m: EngineToMain) => void,
    private readonly now: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    initialGeneration = 0,
  ) {
    this.generation = initialGeneration;
  }

  handle(m: MainToEngine): void {
    switch (m.type) {
      case 'init':
        try {
          this.sim = new Simulator(m.init, profileFor(m.init));
          this.generation += 1;
        } catch (e) {
          // Nunca silencioso: el cliente lo notifica por onDegraded y la interfaz lo muestra.
          this.post({ type: 'initError', reason: (e as Error).message });
          return;
        }
        // El protocolo es un contrato: un número que no lo es congelaría el reloj sin decir nada (`?speed=abc`).
        if (!Number.isFinite(m.speed) || m.speed <= 0) {
          this.post({ type: 'initError', reason: `velocidad inválida: ${String(m.speed)}` });
          this.sim = null;
          return;
        }
        if (m.autopauseAtMs !== undefined && m.autopauseAtMs !== null && !Number.isFinite(m.autopauseAtMs)) {
          this.post({ type: 'initError', reason: `autopausa inválida: ${String(m.autopauseAtMs)}` });
          this.sim = null;
          return;
        }
        const siguientes = m.autopauseThenMs ?? [];
        if (siguientes.some((t, k) => !Number.isFinite(t) || t <= (k === 0 ? (m.autopauseAtMs ?? -Infinity) : siguientes[k - 1]!))) {
          this.post({ type: 'initError', reason: `autopausas inválidas: ${siguientes.join(', ')}` });
          this.sim = null;
          return;
        }
        this.speed = m.speed;
        this.running = m.running;
        this.pauseReason = m.running ? null : 'inicio';
        this.autopauseAtMs = m.autopauseAtMs ?? null;
        this.autopauseThenMs = [...siguientes];
        this.accMs = 0;
        this.lastNow = null;
        this.discontinuities = [];
        this.setPerturbations(m.scenario?.perturbations ?? []);
        if (m.warmUp !== false) this.warmUp(this.sim);
        this.applyDuePerturbations();
        this.finishAutopause();
        this.startTimer();
        this.postFrame();
        break;
      case 'command': {
        if (!this.sim) {
          this.post({ type: 'commandResult', id: m.id, accepted: false, reason: 'Motor no inicializado' });
          return;
        }
        const r = this.sim.command(m.cmd, m.actor);
        this.post({ type: 'commandResult', id: m.id, accepted: r.accepted, ...(r.reason ? { reason: r.reason } : {}) });
        this.postFrame();
        break;
      }
      case 'control':
        if (m.action === 'pause') {
          this.running = false;
          this.pauseReason = m.reason;
          this.sim?.noteEvent('pause', 'system', { paused: true, reason: m.reason });
        } else {
          this.running = true;
          this.pauseReason = null;
          this.lastNow = null;
          this.accMs = 0;
          this.sim?.noteEvent('pause', 'system', { paused: false });
        }
        this.postFrame();
        break;
      case 'setSpeed':
        if (typeof m.speed === 'number' && Number.isFinite(m.speed)) this.speed = Math.max(0.1, Math.min(4, m.speed));
        break;
      case 'visibility':
        if (m.hidden && this.running) {
          this.running = false;
          this.pauseReason = 'segundo plano';
          this.sim?.noteEvent('pause', 'system', { paused: true, reason: 'pestaña oculta', wallIso: new Date().toISOString() });
        }
        // Política P: al volver la pestaña la simulación sigue pausada; la reanudación es manual y no se recupera el tiempo perdido.
        this.postFrame();
        break;
      case 'requestFrame':
        this.postFrame();
        break;
      case 'exportSession':
        // Sin simulador hay que responder igual: una orden sin respuesta deja la promesa del cliente colgada.
        if (this.sim) this.post({ type: 'session', id: m.id, file: exportSession(this.sim) });
        else this.post({ type: 'commandResult', id: m.id, accepted: false, reason: 'no hay simulación que exportar' });
        break;
      case 'importSession': {
        const r = importSession(m.text);
        if (!r.ok) {
          this.post({ type: 'importResult', id: m.id, ok: false, errors: r.errors });
          return;
        }
        let replayed: Simulator;
        try {
          replayed = replaySession(r.session);
        } catch (e) {
          this.post({ type: 'importResult', id: m.id, ok: false, errors: [`Reproducción fallida: ${(e as Error).message}`] });
          return;
        }
        this.sim = replayed;
        this.generation += 1;
        this.scenarioPerturbations = []; // una sesión importada no hereda perturbaciones del escenario previo (regla 9)
        this.discontinuities = [];
        this.autopauseAtMs = null;
        this.autopauseThenMs = [];
        this.running = false;
        this.pauseReason = 'sesión importada (reproducida); pulse Reanudar';
        this.accMs = 0;
        this.lastNow = null;
        this.post({ type: 'importResult', id: m.id, ok: true, warnings: r.warnings });
        this.postFrame();
        break;
      }
      case 'loadScenario':
        try {
          this.loadScenario(m.scenario, m.keepSettings, m.seed);
        } catch (e) {
          this.post({ type: 'initError', reason: `escenario ${m.scenario?.id ?? '?'}: ${(e as Error).message}` });
        }
        break;
      default:
        break;
    }
  }

  private loadScenario(sc: Scenario, keepSettings: boolean, seed?: number): void {
    if (seed !== undefined && !Number.isSafeInteger(seed)) throw new Error(`semilla inválida: ${String(seed)}`);
    const prev = this.sim;
    const base: SimulatorInit = prev ? { ...prev.init } : ({} as SimulatorInit);
    const init: SimulatorInit = {
      ...base,
      ...(seed !== undefined ? { seed } : {}),
      patient: { ...sc.patient },
      effort: { ...sc.effort },
      sensors: { ...sc.sensors },
      // Los ajustes parten de los valores iniciales del perfil, no del escenario anterior: un escenario en VC no hereda el modo PC.
      settings: keepSettings && prev ? { ...prev.controller.settings } : { ...profileFor(base).defaults.settings, ...(sc.settings ?? {}) },
      // Los límites de alarma que el usuario ya configuró se conservan al cambiar de escenario (salvo que el escenario fije otros).
      alarmLimits: { ...(prev ? prev.alarms.limits : base.alarmLimits), ...(sc.alarmLimits ?? {}) },
      initialV: sc.initialV ?? 'equilibrium',
      startVentilating: true,
    };
    this.sim = new Simulator(init, profileFor(init));
    this.generation += 1;
    this.sim.noteEvent('scenario', 'instructor', { scenarioId: sc.id, name: sc.name, synthetic: true });
    this.autopauseAtMs = null;
    this.autopauseThenMs = [];
    this.setPerturbations(sc.perturbations);
    this.warmUp(this.sim);
    this.running = true;
    this.pauseReason = null;
    this.accMs = 0;
    this.lastNow = null;
    this.postFrame();
  }

  private setPerturbations(perturbations: Scenario['perturbations']): void {
    this.scenarioPerturbations = perturbations.map((p) => ({
      atSimTimeMs: p.atSimTimeMs,
      note: p.note,
      apply: () => {
        if (p.patient) this.sim?.command({ type: 'setPatient', params: p.patient }, 'scenario');
        if (p.effort) this.sim?.command({ type: 'setEffort', params: p.effort }, 'scenario');
        if (p.sensors) this.sim?.command({ type: 'setSensors', params: p.sensors }, 'scenario');
      },
    }));
  }

  /** Adelanta tres ciclos (12–20 s), respetando perturbaciones y autopausa desde t=0. */
  private warmUp(sim: Simulator): void {
    if (sim.ventilationState !== 'ventilating') return;
    const endMs = Math.min(warmUpEndMs(sim.controller.settings.rr), this.autopauseAtMs ?? Infinity);
    while (sim.simTimeMs < endMs) {
      this.applyDuePerturbations();
      sim.step();
    }
    this.applyDuePerturbations();
  }

  private finishAutopause(): boolean {
    const sim = this.sim;
    if (!sim || this.autopauseAtMs === null || sim.simTimeMs < this.autopauseAtMs) return false;
    this.running = false;
    this.pauseReason = 'pausa automática';
    this.autopauseAtMs = this.autopauseThenMs.shift() ?? null;
    this.accMs = 0;
    sim.noteEvent('pause', 'system', { paused: true, reason: 'pausa automática', simTimeMs: sim.simTimeMs });
    return true;
  }

  private startTimer(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Un tic del reloj de pared: acumula tiempo real × velocidad y ejecuta pasos fijos con tope. */
  tick(nowOverride?: number): void {
    const sim = this.sim;
    if (!sim) return;
    const now = nowOverride ?? this.now();
    if (this.running) {
      if (this.lastNow !== null) this.accMs += (now - this.lastNow) * this.speed;
      this.lastNow = now;
      const plan = planSteps(this.accMs, sim.clock.dtMs, MAX_STEPS_PER_BATCH);
      if (plan.droppedMs > 0) {
        const d: Discontinuity = {
          atSimTimeMs: sim.simTimeMs,
          droppedMs: plan.droppedMs,
          reason: 'presupuesto de cómputo superado o temporizador retenido',
          wallIso: new Date().toISOString(),
        };
        this.discontinuities.push(d);
        if (this.discontinuities.length > 50) this.discontinuities.shift();
        sim.noteEvent('discontinuity', 'system', d);
      }
      let steps = plan.steps;
      if (this.autopauseAtMs !== null) {
        const left = Math.max(0, Math.ceil((this.autopauseAtMs - sim.simTimeMs) / sim.clock.dtMs));
        steps = Math.min(steps, left);
      }
      for (let i = 0; i < steps; i++) {
        this.applyDuePerturbations();
        sim.step();
      }
      this.accMs = plan.remainderMs;
      this.applyDuePerturbations();
      if (this.finishAutopause()) this.postFrame();
    } else {
      this.lastNow = now;
    }
    this.tickCount += 1;
    if (this.running && this.tickCount % FRAME_EVERY_TICKS === 0) this.postFrame();
  }

  private applyDuePerturbations(): void {
    const sim = this.sim;
    if (!sim || !this.scenarioPerturbations.length) return;
    const due = this.scenarioPerturbations.filter((p) => p.atSimTimeMs <= sim.simTimeMs);
    if (!due.length) return;
    this.scenarioPerturbations = this.scenarioPerturbations.filter((p) => p.atSimTimeMs > sim.simTimeMs);
    for (const p of due) p.apply();
  }

  private postFrame(): void {
    if (!this.sim) return;
    this.post({
      type: 'frame',
      frame: this.sim.frame(),
      running: this.running,
      speed: this.speed,
      pauseReason: this.pauseReason,
      discontinuities: [...this.discontinuities],
      generation: this.generation,
    });
  }
}
