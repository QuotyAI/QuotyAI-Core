import type { Event } from '@langchain/protocol';

export interface SimulationStep {
  delayMs: number;
  event: Event;
  /** When true, the simulation engine pauses after emitting this event and waits for input.respond. */
  interrupt?: boolean;
}

export interface SimulationScenario {
  id: string;
  name: string;
  description: string;
  steps: SimulationStep[];
}
