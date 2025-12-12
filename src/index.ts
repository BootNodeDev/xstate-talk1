import { createActor } from 'xstate';

import { WalletController } from '@/services/wallet/controllers/walletController.js';
import { walletMachine } from '@/xstate/wallet/walletMachine.js';

async function main() {
  console.log('=== XState v5 Wallet Machine Example ===\n');

  // Create wallet controller
  const walletController = new WalletController();

  // Create and start the wallet machine actor
  const walletActor = createActor(walletMachine, {
    input: {
      walletController,
    },
  });

  // Subscribe to state changes and log them
  walletActor.subscribe((snapshot) => {
    const { context, value } = snapshot;
    console.log(`\n[State Change] Current state: ${JSON.stringify(value)}`);
    console.log(`[Context]`, {
      walletAddress: context.walletAddress,
      chainId: context.chainId,
      balance: context.balance,
      error: context.error,
    });
  });

  // Start the machine
  walletActor.start();
  console.log('Machine started in "disconnected" state\n');

  // Wait a bit for the initial state
  await new Promise((resolve) => setTimeout(resolve, 100));

  // Demonstrate: Connect wallet
  console.log('--- Sending CONNECT event ---');
  walletActor.send({
    type: 'CONNECT',
    address: '0x1234567890123456789012345678901234567890',
  });

  // Wait for connection to complete
  await new Promise((resolve) => setTimeout(resolve, 200));

  // Demonstrate: Fetch balance
  console.log('\n--- Sending FETCH_BALANCE event ---');
  walletActor.send({ type: 'FETCH_BALANCE' });

  // Wait for balance fetch to start
  await new Promise((resolve) => setTimeout(resolve, 100));

  // Demonstrate: Global SWITCH_CHAIN event (interrupts fetchingBalance)
  console.log('\n--- Sending SWITCH_CHAIN event (should interrupt fetchingBalance) ---');
  walletActor.send({ type: 'SWITCH_CHAIN', chainId: 137 }); // Polygon

  // Wait for chain switch to complete
  await new Promise((resolve) => setTimeout(resolve, 300));

  // Demonstrate: Fetch balance again after chain switch
  console.log('\n--- Sending FETCH_BALANCE event again ---');
  walletActor.send({ type: 'FETCH_BALANCE' });

  // Wait for balance fetch
  await new Promise((resolve) => setTimeout(resolve, 200));

  // Demonstrate: Disconnect
  console.log('\n--- Sending DISCONNECT event ---');
  walletActor.send({ type: 'DISCONNECT' });

  // Wait a bit before exiting
  await new Promise((resolve) => setTimeout(resolve, 100));

  console.log('\n=== Example completed ===');
  walletActor.stop();
}

main().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});


