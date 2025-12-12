import { AnyStateMachine, createActor, Subscription } from 'xstate';

// Helper function to create a controllable promise
export function createControllablePromise<T>() {
  let resolvePromise: (value: T) => void;
  let rejectPromise: (error: Error) => void;

  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  return {
    promise,
    resolve: (value: T) => resolvePromise!(value),
    reject: (error: Error) => rejectPromise!(error),
  };
}

/**
 * Create and start an actor for a given state machine, tracking state transitions.
 */
export function createAndStartActor<TMachine extends AnyStateMachine, TInput>(
  machine: TMachine,
  input: TInput,
  guards?: Record<string, (...args: unknown[]) => boolean>,
) {
  const providedMachine = guards ? machine.provide({ guards }) : machine;

  const actor = createActor(providedMachine, { input });

  const stateTransitions: unknown[] = [];
  const subscription: Subscription = actor.subscribe((snapshot) => {
    // We only care about the snapshot's value in tests; keep it as unknown for flexibility.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    stateTransitions.push((snapshot as any).value);
  });

  actor.start();

  return { actor, stateTransitions, subscription };
}

/**
 * Get the last state from a state transitions array.
 */
export function getLastState<TState>(stateTransitions: TState[]) {
  return stateTransitions[stateTransitions.length - 1];
}

/**
 * Get nested state value from a state object using a dot-delimited path.
 * In XState v5, nested states are represented as { parent: 'child' } where child is a string.
 * For example, { connected: 'chainReady' } means we're in connected.chainReady state.
 */
export function getNestedState(state: unknown, path: string) {
  const parts = path.split('.');
  let current: unknown = state;
  
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const isLastPart = i === parts.length - 1;
    
    // Traverse the object structure
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
      
      // If we're at the last part and current is a primitive, return it
      // This handles XState v5 nested states like { connected: 'chainReady' }
      if (isLastPart && (typeof current === 'string' || typeof current === 'number' || typeof current === 'boolean')) {
        return current;
      }
    } else {
      // If we can't traverse and we're not at the last part, return null
      // If we're at the last part and current is a primitive that doesn't match, also return null
      if (isLastPart && (typeof current === 'string' || typeof current === 'number' || typeof current === 'boolean')) {
        return current === part ? current : null;
      }
      return null;
    }
  }
  
  return current;
}

