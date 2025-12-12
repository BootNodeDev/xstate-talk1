/**
 * WalletController - Business logic layer for wallet-related operations
 * This controller contains mocked logic for wallet connection, chain switching, and balance fetching
 */
export class WalletController {
  // Mock supported chain IDs
  private readonly supportedChains: number[] = [1, 137, 42161]; // Ethereum, Polygon, Arbitrum

  // Mock current chain ID (simulates wallet's current chain)
  private currentChainId: number | null = null;

  // Mock wallet connection status
  private isConnected: boolean = false;

  /**
   * Connect to the wallet
   * Simulates an asynchronous wallet connection
   */
  async connect(): Promise<{ chainId: number }> {
    // Simulate async operation
    await new Promise((resolve) => setTimeout(resolve, 100));

    // For testing, we'll use a supported chain by default
    this.currentChainId = 1; // Ethereum mainnet
    this.isConnected = true;

    return { chainId: this.currentChainId };
  }

  /**
   * Disconnect from the wallet
   */
  async disconnect(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 50));
    this.isConnected = false;
    this.currentChainId = null;
  }

  /**
   * Check if a chain ID is supported
   */
  isChainSupported(chainId: number): boolean {
    return this.supportedChains.includes(chainId);
  }

  /**
   * Get the current chain ID
   */
  getCurrentChainId(): number | null {
    return this.currentChainId;
  }

  /**
   * Switch to a different chain
   * Simulates an asynchronous chain switch operation
   */
  async switchChain(chainId: number): Promise<{ chainId: number }> {
    // Simulate async operation
    await new Promise((resolve) => setTimeout(resolve, 200));
    
    if (!this.isConnected) {
      throw new Error('Wallet is not connected');
    }

    this.currentChainId = chainId;

    return { chainId: this.currentChainId };
  }

  /**
   * Fetch balance for the current wallet address
   * Simulates an asynchronous balance fetch operation
   */
  async fetchBalance(_address: string): Promise<{ balance: string }> {
    // Simulate async operation
    await new Promise((resolve) => setTimeout(resolve, 150));

    if (!this.isConnected) {
      throw new Error('Wallet is not connected');
    }

    // Mock balance (in wei)
    const mockBalance = '1000000000000000000'; // 1 ETH

    return { balance: mockBalance };
  }

  /**
   * Get supported chains
   */
  getSupportedChains(): number[] {
    return [...this.supportedChains];
  }

  /**
   * Set current chain ID (for testing purposes)
   */
  setCurrentChainId(chainId: number | null): void {
    this.currentChainId = chainId;
  }
}


