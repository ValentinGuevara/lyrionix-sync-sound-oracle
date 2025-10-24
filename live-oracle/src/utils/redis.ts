import { createClient, type RedisClientType } from 'redis';
import { log } from './logger.js';

export class RedisManager {
  private client: RedisClientType;
  private pubClient: RedisClientType;
  private isConnected: boolean = false;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;

  constructor() {
    const redisConfig = {
      url: process.env.REDIS_URL || 'redis://localhost:6379',
      socket: {
        reconnectStrategy: (retries: number) => {
          if (retries > this.maxReconnectAttempts) {
            log('❌ Redis: Max reconnection attempts reached');
            return new Error('Max reconnection attempts reached');
          }
          return Math.min(retries * 100, 3000);
        }
      }
    };

    this.client = createClient(redisConfig);
    this.pubClient = createClient(redisConfig);

    this.setupEventHandlers();
  }

  private setupEventHandlers() {
    this.client.on('connect', () => {
      log('🔗 Redis: Connected');
      this.isConnected = true;
      this.reconnectAttempts = 0;
    });

    this.client.on('error', (err) => {
      log(`❌ Redis Error: ${err.message}`);
      this.isConnected = false;
    });

    this.client.on('end', () => {
      log('🔌 Redis: Connection ended');
      this.isConnected = false;
    });

    this.client.on('reconnecting', () => {
      this.reconnectAttempts++;
      log(`🔄 Redis: Reconnecting (attempt ${this.reconnectAttempts})`);
    });
  }

  async connect(): Promise<void> {
    try {
      await this.client.connect();
      await this.pubClient.connect();
      log('✅ Redis: Successfully connected');
    } catch (error) {
      log(`❌ Redis: Failed to connect - ${error}`);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.disconnect();
      await this.pubClient.disconnect();
      log('🔌 Redis: Disconnected');
    } catch (error) {
      log(`❌ Redis: Error during disconnect - ${error}`);
    }
  }

  isRedisConnected(): boolean {
    return this.isConnected;
  }

  // Publish a message to a Redis channel
  async publish(channel: string, message: string): Promise<void> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, skipping publish to ${channel}`);
      return;
    }

    try {
      await this.pubClient.publish(channel, message);
      log(`📡 Redis: Published to ${channel}`);
    } catch (error) {
      log(`❌ Redis: Failed to publish to ${channel} - ${error}`);
    }
  }

  // Subscribe to a Redis channel
  async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, cannot subscribe to ${channel}`);
      return;
    }

    try {
      await this.client.subscribe(channel, callback);
      log(`📺 Redis: Subscribed to ${channel}`);
    } catch (error) {
      log(`❌ Redis: Failed to subscribe to ${channel} - ${error}`);
    }
  }

  // Unsubscribe from a Redis channel
  async unsubscribe(channel: string): Promise<void> {
    if (!this.isConnected) {
      return;
    }

    try {
      await this.client.unsubscribe(channel);
      log(`📺 Redis: Unsubscribed from ${channel}`);
    } catch (error) {
      log(`❌ Redis: Failed to unsubscribe from ${channel} - ${error}`);
    }
  }

  // Set a key-value pair with optional expiration
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, skipping set ${key}`);
      return;
    }

    try {
      if (ttlSeconds) {
        await this.pubClient.setEx(key, ttlSeconds, value);
      } else {
        await this.pubClient.set(key, value);
      }
      log(`💾 Redis: Set ${key} = ${value}${ttlSeconds ? ` (TTL: ${ttlSeconds}s)` : ''}`);
    } catch (error) {
      log(`❌ Redis: Failed to set ${key} - ${error}`);
    }
  }

  // Get a value by key
  async get(key: string): Promise<string | null> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, cannot get ${key}`);
      return null;
    }

    try {
      const value = await this.pubClient.get(key);
      log(`📖 Redis: Get ${key} = ${value || 'null'}`);
      return value;
    } catch (error) {
      log(`❌ Redis: Failed to get ${key} - ${error}`);
      return null;
    }
  }

  // Delete a key
  async del(key: string): Promise<void> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, cannot delete ${key}`);
      return;
    }

    try {
      await this.pubClient.del(key);
      log(`🗑️ Redis: Deleted ${key}`);
    } catch (error) {
      log(`❌ Redis: Failed to delete ${key} - ${error}`);
    }
  }

  // Increment a counter
  async incr(key: string): Promise<number> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, cannot increment ${key}`);
      return 0;
    }

    try {
      const value = await this.pubClient.incr(key);
      log(`🔢 Redis: Incremented ${key} = ${value}`);
      return value;
    } catch (error) {
      log(`❌ Redis: Failed to increment ${key} - ${error}`);
      return 0;
    }
  }

  // Get all keys matching a pattern
  async keys(pattern: string): Promise<string[]> {
    if (!this.isConnected) {
      log(`⚠️ Redis: Not connected, cannot get keys for pattern ${pattern}`);
      return [];
    }

    try {
      const keys = await this.pubClient.keys(pattern);
      log(`🔍 Redis: Found ${keys.length} keys matching ${pattern}`);
      return keys;
    } catch (error) {
      log(`❌ Redis: Failed to get keys for pattern ${pattern} - ${error}`);
      return [];
    }
  }
}

// Export a singleton instance
export const redisManager = new RedisManager();
