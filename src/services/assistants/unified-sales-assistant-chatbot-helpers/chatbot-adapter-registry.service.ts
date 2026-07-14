import { injectable } from 'tsyringe';
import { InboxBridgeType, UnifiedInboxChannelType, StatelessApiChannelType, NativeInboxChannelType } from '../../../schemas/enums.schema.js';
import { IChatAdapter } from '../inbox-adapters/chat-adapter.interface.js';
import { StatelessApiAdapter } from '../inbox-adapters/stateless-api.adapter.js';
import { ChatwootChatAdapter } from '../inbox-adapters/chatwoot-chat.adapter.js';
import { FacebookChatAdapter } from '../inbox-adapters/facebook-chat.adapter.js';
import { TelegramChatAdapter } from '../inbox-adapters/telegram-chat.adapter.js';
/**
 * Manages the adapter map for all supported channel types.
 * Provides channel resolution and enumeration.
 */
@injectable()
export class ChatbotAdapterRegistryService {
  private readonly adapters: Map<UnifiedInboxChannelType, IChatAdapter>;

  constructor(
    private readonly statelessApiAdapter: StatelessApiAdapter,
    private readonly chatwootAdapter: ChatwootChatAdapter,
    private readonly facebookAdapter: FacebookChatAdapter,
    private readonly telegramAdapter: TelegramChatAdapter,
  ) {
    this.adapters = new Map<UnifiedInboxChannelType, IChatAdapter>();
    this.adapters.set(InboxBridgeType.CHATWOOT, this.chatwootAdapter);
    this.adapters.set(NativeInboxChannelType.FACEBOOK, this.facebookAdapter);
    this.adapters.set(NativeInboxChannelType.TELEGRAM, this.telegramAdapter);
    this.adapters.set(StatelessApiChannelType.STATELESS_API, this.statelessApiAdapter);
  }

  getAdapter(channelType: UnifiedInboxChannelType): IChatAdapter | undefined {
    return this.adapters.get(channelType);
  }

  getRequiredAdapter(channelType: UnifiedInboxChannelType): IChatAdapter {
    const adapter = this.adapters.get(channelType);
    if (!adapter) {
      throw new Error(`No adapter found for channel: ${channelType}`);
    }
    return adapter;
  }

  isChannelSupported(channelType: UnifiedInboxChannelType): boolean {
    return this.adapters.has(channelType);
  }

  getSupportedChannels(): UnifiedInboxChannelType[] {
    return Array.from(this.adapters.keys());
  }
}