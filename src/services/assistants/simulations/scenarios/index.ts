import { type SimulationScenario } from '../types.js';
import { addOfferingScenario } from './add-offering.scenario.js';
import { queryOfferingsScenario } from './query-offerings.scenario.js';
import { humanInTheLoopScenario } from './human-in-the-loop.scenario.js';
import { errorAndExceptionsScenario } from './error-and-exceptions.scenario.js';

export const SCENARIOS: Record<string, SimulationScenario> = {
  'add-offering': addOfferingScenario,
  'query-offerings': queryOfferingsScenario,
  'human-in-the-loop': humanInTheLoopScenario,
  'error-and-exceptions': errorAndExceptionsScenario,
};

export function getScenario(id: string): SimulationScenario | undefined {
  return SCENARIOS[id];
}
