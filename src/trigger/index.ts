export { HoldTrigger, type HoldTriggerOptions, type TriggerState, type TriggerUpdate } from './hold';
export { SequenceTrigger, type SequenceState, type SequenceTriggerOptions, type SequenceUpdate } from './sequence';

/**
 * Instellingen van de trigger op één plek, zodat je ze makkelijk kan aanpassen
 * en in je README/fouttabel kan verwijzen naar de waarden die je testte.
 */
export const TRIGGER_CONFIG = {
  /** Zekerheid > 90%, zoals de opdracht voorstelt. */
  threshold: 0.9,
  /** 1,5 seconde onafgebroken herkend. */
  holdMs: 1500,
  /** Eén of twee flikkerende frames (~10 per seconde) worden vergeven. */
  graceMs: 250,
} as const;
