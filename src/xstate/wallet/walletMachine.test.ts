/**
 * At lest there are two ways to test a machine:
 *  
 * 1. Test the machine using timeout-based testing, where the test sends events to the machine and 
 * waits for some time, then ask to the machine for its current state and check if the state is the expected one.
 * I've found this method quite hard to implement and quite error-prone, as the machine becomes more complex it is easy to lose track of the internal state changes and events.
 * any change in the machine, even if it is not related to the test, have a big chance to break the test.
 *
 * 2. Test the machine as series of transitions states and check if the order of the transitions is the expected one.
 * StateA comes before StateB comes before StateC, etc.
 */

import { test, expect, vi, beforeEach, afterEach, describe } from 'vitest';

import {
  createAndStartActor,
  createControllablePromise,
  getLastState,
  getNestedState,
} from '@/__tests__/utils.js';
import { WalletController } from '@/services/wallet/controllers/walletController.js';
import { walletMachine } from '@/xstate/wallet/walletMachine.js';

// ============================================================================
// Test Constants
// ============================================================================
const MOCK_WALLET_ADDRESS = '0x1234567890123456789012345678901234567890';
const SUPPORTED_CHAIN_ID = 1; // Ethereum
const UNSUPPORTED_CHAIN_ID = 999; // Unsupported chain

// ============================================================================
// Mock Controller
// ============================================================================
const mockWalletController = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  switchChain: vi.fn(),
  fetchBalance: vi.fn(),
  isChainSupported: vi.fn(),
  getCurrentChainId: vi.fn(),
  getSupportedChains: vi.fn(),
  setCurrentChainId: vi.fn(),
} as unknown as WalletController;

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Reset all mocks to default successful behavior
 */
function resetMocks() {
  vi.clearAllMocks();
  (mockWalletController.connect as ReturnType<typeof vi.fn>).mockResolvedValue({
    chainId: SUPPORTED_CHAIN_ID,
  });
  (mockWalletController.disconnect as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
  (mockWalletController.switchChain as ReturnType<typeof vi.fn>).mockResolvedValue({
    chainId: SUPPORTED_CHAIN_ID,
  });
  (mockWalletController.fetchBalance as ReturnType<typeof vi.fn>).mockResolvedValue({
    balance: '1000000000000000000',
  });
  (mockWalletController.isChainSupported as ReturnType<typeof vi.fn>).mockImplementation(
    (chainId: number) => chainId === SUPPORTED_CHAIN_ID,
  );
  (mockWalletController.getCurrentChainId as ReturnType<typeof vi.fn>).mockReturnValue(
    SUPPORTED_CHAIN_ID,
  );
  (mockWalletController.getSupportedChains as ReturnType<typeof vi.fn>).mockReturnValue([
    SUPPORTED_CHAIN_ID,
  ]);
}

/**
 * Create default input for wallet machine
 */
function createWalletMachineDefaultInput() {
  return {
    walletController: mockWalletController,
    walletAddress: MOCK_WALLET_ADDRESS,
  };
}

// ============================================================================
// Tests
// ============================================================================

describe('walletMachine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllTimers();
  });

  describe('disconnected', () => {
    test('should start in disconnected state', () => {
      const { actor, stateTransitions, subscription } = createAndStartActor(
        walletMachine,
        createWalletMachineDefaultInput(),
      );

      // Initial state should be disconnected
      expect(stateTransitions[0]).toBe('disconnected');

      actor.stop();
      subscription.unsubscribe();
    });

    test('should transition to connecting on CONNECT event', async () => {
      const connectPromise = createControllablePromise<{ chainId: number }>();
      (mockWalletController.connect as ReturnType<typeof vi.fn>).mockReturnValue(
        connectPromise.promise,
      );

      const { actor, stateTransitions, subscription } = createAndStartActor(
        walletMachine,
        createWalletMachineDefaultInput(),
      );

      // Initial state
      expect(stateTransitions[0]).toBe('disconnected');

      // Send CONNECT event
      actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
      await Promise.resolve();

      // Should transition to connecting
      expect(stateTransitions[1]).toBe('connecting');

      actor.stop();
      subscription.unsubscribe();
    });
  });

  describe('connecting', () => {
    test('should transition to connected on successful connection', async () => {
      const { actor, stateTransitions, subscription } = createAndStartActor(
        walletMachine,
        createWalletMachineDefaultInput(),
      );

      // Send CONNECT event
      actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
      await vi.runAllTimersAsync();

      // Should be in connected state
      const lastState = getLastState(stateTransitions);
      expect(typeof lastState).toBe('object');
      expect(lastState).toHaveProperty('connected');

      actor.stop();
      subscription.unsubscribe();
    });

    test('should transition to error on connection failure', async () => {
      (mockWalletController.connect as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Connection failed'),
      );

      const { actor, stateTransitions, subscription } = createAndStartActor(
        walletMachine,
        createWalletMachineDefaultInput(),
      );

      actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
      await vi.runAllTimersAsync();

      // Should be in error state
      const lastState = getLastState(stateTransitions);
      expect(lastState).toBe('error');

      actor.stop();
      subscription.unsubscribe();
    });
  });

  describe('connected', () => {
    describe('checkingChain', () => {
      test('should transition to chainReady if chain is supported', async () => {
        const { actor, stateTransitions, subscription } = createAndStartActor(
          walletMachine,
          createWalletMachineDefaultInput(),
        );

        actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
        await vi.runAllTimersAsync();

        // Should be in chainReady state
        const lastState = getLastState(stateTransitions);
        const chainState = getNestedState(lastState, 'connected.chainReady') as string | null;
        expect(chainState).toBe('chainReady');

        actor.stop();
        subscription.unsubscribe();
      });

      test('should transition to unsupportedChain if chain is not supported', async () => {
        (mockWalletController.connect as ReturnType<typeof vi.fn>).mockResolvedValue({
          chainId: UNSUPPORTED_CHAIN_ID,
        });
        (mockWalletController.isChainSupported as ReturnType<typeof vi.fn>).mockReturnValue(
          false,
        );

        const { actor, stateTransitions, subscription } = createAndStartActor(
          walletMachine,
          createWalletMachineDefaultInput(),
        );

        actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
        await vi.runAllTimersAsync();

        // Should be in unsupportedChain state
        const lastState = getLastState(stateTransitions);
        const chainState = getNestedState(
          lastState,
          'connected.unsupportedChain',
        ) as string | null;
        expect(chainState).toBe('unsupportedChain');

        actor.stop();
        subscription.unsubscribe();
      });
    });

    describe('chainReady', () => {
      test('should transition to fetchingBalance on FETCH_BALANCE event', async () => {
        const balancePromise = createControllablePromise<{ balance: string }>();
        (mockWalletController.fetchBalance as ReturnType<typeof vi.fn>).mockReturnValue(
          balancePromise.promise,
        );

        const { actor, stateTransitions, subscription } = createAndStartActor(
          walletMachine,
          createWalletMachineDefaultInput(),
        );

        actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
        await vi.runAllTimersAsync();

        // Send FETCH_BALANCE event
        actor.send({ type: 'FETCH_BALANCE' });
        await Promise.resolve();

        // Should be in fetchingBalance state
        const lastState = getLastState(stateTransitions);
        const balanceState = getNestedState(
          lastState,
          'connected.fetchingBalance',
        ) as string | null;
        expect(balanceState).toBe('fetchingBalance');

        actor.stop();
        subscription.unsubscribe();
      });

      test('should update balance and return to chainReady after successful fetch', async () => {
        const balancePromise = createControllablePromise<{ balance: string }>();
        (mockWalletController.fetchBalance as ReturnType<typeof vi.fn>).mockReturnValue(
          balancePromise.promise,
        );

        const { actor, stateTransitions, subscription } = createAndStartActor(
          walletMachine,
          createWalletMachineDefaultInput(),
        );

        actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
        await vi.runAllTimersAsync();

        actor.send({ type: 'FETCH_BALANCE' });
        await Promise.resolve();

        // Resolve the balance promise
        balancePromise.resolve({ balance: '2000000000000000000' });
        await vi.runAllTimersAsync();

        // Should be back in chainReady state
        const lastState = getLastState(stateTransitions);
        const chainState = getNestedState(lastState, 'connected.chainReady') as string | null;
        expect(chainState).toBe('chainReady');
        expect(actor.getSnapshot().context.balance).toBe('2000000000000000000');

        actor.stop();
        subscription.unsubscribe();
      });
    });

    describe('switchingChain (Global Transition)', () => {
      test('should interrupt fetchingBalance and switch chain', async () => {
        const balancePromise = createControllablePromise<{ balance: string }>();
        (mockWalletController.fetchBalance as ReturnType<typeof vi.fn>).mockReturnValue(
          balancePromise.promise,
        );

        const switchPromise = createControllablePromise<{ chainId: number }>();
        (mockWalletController.switchChain as ReturnType<typeof vi.fn>).mockReturnValue(
          switchPromise.promise,
        );

        // Mock isChainSupported to return true for chainId 137 (Polygon)
        (mockWalletController.isChainSupported as ReturnType<typeof vi.fn>).mockImplementation(
          (chainId: number) => chainId === SUPPORTED_CHAIN_ID || chainId === 137,
        );

        const { actor, stateTransitions, subscription } = createAndStartActor(
          walletMachine,
          createWalletMachineDefaultInput(),
        );

        actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
        await vi.runAllTimersAsync();

        actor.send({ type: 'FETCH_BALANCE' });
        await Promise.resolve();

        // Send SWITCH_CHAIN while fetching balance - should interrupt
        actor.send({ type: 'SWITCH_CHAIN', chainId: 137 });
        await Promise.resolve();

        // Should be in switchingChain state
        const lastState = getLastState(stateTransitions);
        const switchState = getNestedState(
          lastState,
          'connected.switchingChain',
        ) as string | null;
        expect(switchState).toBe('switchingChain');

        // Resolve switch promise
        switchPromise.resolve({ chainId: 137 });
        await vi.runAllTimersAsync();

        // Should go back to checkingChain after switch, then to chainReady since chain is supported
        const finalState = getLastState(stateTransitions);
        const chainState = getNestedState(
          finalState,
          'connected.chainReady',
        ) as string | null;
        expect(chainState).toBe('chainReady');

        actor.stop();
        subscription.unsubscribe();
      });
    });

    test('should handle DISCONNECT from connected state', async () => {
      const { actor, stateTransitions, subscription } = createAndStartActor(
        walletMachine,
        createWalletMachineDefaultInput(),
      );

      actor.send({ type: 'CONNECT', address: MOCK_WALLET_ADDRESS });
      await vi.runAllTimersAsync();

      actor.send({ type: 'DISCONNECT' });
      await vi.runAllTimersAsync();

      // Should be back in disconnected state
      const lastState = getLastState(stateTransitions);
      expect(lastState).toBe('disconnected');
      expect(actor.getSnapshot().context.walletAddress).toBeNull();
      expect(actor.getSnapshot().context.chainId).toBeNull();

      actor.stop();
      subscription.unsubscribe();
    });
  });
});

