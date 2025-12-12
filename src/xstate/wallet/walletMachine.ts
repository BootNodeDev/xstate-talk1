import { setup, assign, fromPromise } from 'xstate';

import { WalletController } from '@/services/wallet/controllers/walletController.js';

// Simple log action using console.log
const logAction = (message: string) => {
  return () => {
    console.log(`[WalletMachine] ${message}`);
  };
};

export const walletMachine = setup({
  types: {} as {
    context: {
      walletAddress: string | null;
      chainId: number | null;
      balance: string | null;
      error: string | null;
      // Services
      walletController: WalletController;
    };
    events:
      | { type: 'CONNECT'; address: string }
      | { type: 'DISCONNECT' }
      | { type: 'FETCH_BALANCE' }
      | { type: 'SWITCH_CHAIN'; chainId: number }
      | { type: 'RETRY' };
    input: {
      walletController: WalletController;
      walletAddress?: string;
    };
  },
  actors: {
    connectWallet: fromPromise(
      async ({ input }: { input: { walletController: WalletController; address: string } }) => {
        const result = await input.walletController.connect();
        return result;
      },
    ),
    disconnectWallet: fromPromise(
      async ({ input }: { input: { walletController: WalletController } }) => {
        await input.walletController.disconnect();
      },
    ),
    switchChain: fromPromise(
      async ({
        input,
      }: {
        input: { walletController: WalletController; chainId: number };
      }) => {
        const result = await input.walletController.switchChain(input.chainId);
        return result;
      },
    ),
    fetchBalance: fromPromise(
      async ({
        input,
      }: {
        input: { walletController: WalletController; address: string };
      }) => {
        const result = await input.walletController.fetchBalance(input.address);
        return result;
      },
    ),
  },
  guards: {
    isChainSupported: ({ context }): boolean => {
      if (!context.chainId) {
        return false;
      }
      return context.walletController.isChainSupported(context.chainId);
    },
  },
}).createMachine({
  id: 'WalletMachine',
  initial: 'disconnected',
  context: ({ input }) => ({
    walletAddress: input.walletAddress || null,
    chainId: null,
    balance: null,
    error: null,
    walletController: input.walletController,
  }),
  states: {
    disconnected: {
      description: 'Wallet is not connected',
      entry: logAction('State: disconnected'),
      on: {
        CONNECT: {
          target: 'connecting',
          actions: assign({
            walletAddress: ({ event }) => event.address,
            error: () => null,
          }),
        },
      },
    },
    connecting: {
      description: 'Connecting to wallet asynchronously',
      entry: logAction('State: connecting'),
      invoke: {
        src: 'connectWallet',
        input: ({ context }) => ({
          walletController: context.walletController,
          address: context.walletAddress!,
        }),
        onDone: {
          target: 'connected',
          actions: assign({
            chainId: ({ event }) => event.output.chainId,
            error: () => null,
          }),
        },
        onError: {
          target: 'error',
          actions: assign({
            error: ({ event }) => {
              if (event.error instanceof Error) {
                return event.error.message;
              }
              return typeof event.error === 'string' ? event.error : 'Connection failed';
            },
          }),
        },
      },
      on: {
        DISCONNECT: {
          target: 'disconnected',
          actions: assign({
            walletAddress: () => null,
            chainId: () => null,
            balance: () => null,
            error: () => null,
          }),
        },
      },
    },
    connected: {
      description: 'Wallet is connected, managing chain validation and operations',
      entry: logAction('State: connected'),
      initial: 'checkingChain',
      states: {
        checkingChain: {
          description: 'Validating if the current chain is supported',
          entry: logAction('State: connected.checkingChain'),
          // we could have used always instead of after: {0: [...]}
          // but always triggers a micro-step instead of a step
          // which dificult testing of the machine
          after: {
            0: [
              {
                guard: 'isChainSupported',
                target: 'chainReady',
              },
              {
                target: 'unsupportedChain',
              },
            ],
          },
        },
        chainReady: {
          description: 'Chain is supported and ready for operations',
          entry: logAction('State: connected.chainReady'),
          on: {
            FETCH_BALANCE: {
              target: 'fetchingBalance',
            },
          },
        },
        unsupportedChain: {
          description: 'Current chain is not supported, waiting for user to switch',
          entry: logAction('State: connected.unsupportedChain'),
          // User must send SWITCH_CHAIN event to change chains
          // This is handled by the global transition in the parent 'connected' state
        },
        fetchingBalance: {
          description: 'Fetching wallet balance asynchronously',
          entry: logAction('State: connected.fetchingBalance'),
          invoke: {
            src: 'fetchBalance',
            input: ({ context }) => ({
              walletController: context.walletController,
              address: context.walletAddress!,
            }),
            onDone: {
              target: 'chainReady',
              actions: assign({
                balance: ({ event }) => event.output.balance,
                error: () => null,
              }),
            },
            onError: {
              target: 'chainReady',
              actions: assign({
                error: ({ event }) => {
                  if (event.error instanceof Error) {
                    return event.error.message;
                  }
                  return typeof event.error === 'string' ? event.error : 'Failed to fetch balance';
                },
              }),
            },
          },
        },
        switchingChain: {
          description: 'Switching to a different chain asynchronously',
          entry: logAction('State: connected.switchingChain'),
          invoke: {
            src: 'switchChain',
            input: ({ context }) => ({
              walletController: context.walletController,
              chainId: context.chainId!,
            }),
            onDone: {
              target: 'checkingChain',
              actions: assign({
                chainId: ({ event }) => event.output.chainId,
                balance: () => null, // Reset balance when chain changes
                error: () => null,
              }),
            },
            onError: {
              target: 'checkingChain',
              actions: assign({
                error: ({ event }) => {
                  if (event.error instanceof Error) {
                    return event.error.message;
                  }
                  return typeof event.error === 'string' ? event.error : 'Failed to switch chain';
                },
              }),
            },
          },
        },
      },
      // Global transitions: SWITCH_CHAIN can interrupt any child state
      on: {
        SWITCH_CHAIN: {
          target: '.switchingChain',
          actions: assign({
            chainId: ({ event }) => event.chainId,
          }),
          // This transition will interrupt any ongoing operation (like fetchingBalance)
          // and immediately switch to switchingChain state
        },
        DISCONNECT: {
          target: 'disconnected',
          actions: [
            assign({
              walletAddress: () => null,
              chainId: () => null,
              balance: () => null,
              error: () => null,
            }),
            // Invoke disconnect to clean up
            ({ context }) => {
              context.walletController.disconnect().catch(() => {
                // Ignore errors during cleanup
              });
            },
          ],
        },
      },
    },
    error: {
      description: 'Error state accessible from any async operation',
      entry: logAction('State: error'),
      on: {
        RETRY: {
          target: 'disconnected',
          actions: assign({
            error: () => null,
          }),
        },
        DISCONNECT: {
          target: 'disconnected',
          actions: assign({
            walletAddress: () => null,
            chainId: () => null,
            balance: () => null,
            error: () => null,
          }),
        },
      },
    },
  },
});


