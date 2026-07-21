import { ObjectId } from 'mongodb';
import { VoiceProvider, VoiceLanguage, NativeInboxStatus, VoiceCallDirection, VoiceCallStatus, HandoverReason, HandoverUrgency, NativeInboxChannelType, MessageDirection, MessageStatusEnum, SenderTypeEnum, InternalMessageType, NativeInboxContactSource, AssistantRole, SendingMessageMode, UnifiedInboxChannelTypeEnum, ImageQuality, TextDensity, ImageOrientation, ImageOcrKeyInformationCategory, ImageOcrVisualElementType } from '../schemas/enums.schema';
import { NativeInboxMessageMetadata } from '../schemas/omnichannel/native-inbox-common.schema';
import { ImageOcrDocumentTypeTag } from '../schemas/common.schema';
import { TelegramWebhookMessage } from '../schemas/omnichannel/telegram.schema';
import { FacebookWebhookMessage } from '../schemas/omnichannel/facebook.schema';


export interface VoiceSettingsDoc {
  greetingMessage?: string;
  maxCallDuration?: number;
  enableNoiseCancellation?: boolean;
  voiceProvider?: VoiceProvider;
  voiceProfile?: string;
  enableRecording?: boolean;
  playDialtone?: boolean;
  language?: VoiceLanguage;
}

export interface CallParticipantDoc {
  identity: string;
  displayName?: string;
  isAgent?: boolean;
  joinedAt?: Date;
  leftAt?: Date;
}

export interface VoiceInboxDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  name: string;
  status: NativeInboxStatus;
  voiceSettings?: VoiceSettingsDoc;
  businessEntityId?: ObjectId;
  agentName?: string;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface VoiceInboxSessionDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  voiceInboxId: ObjectId;
  roomName: string;
  roomSid?: string;
  callDirection: VoiceCallDirection;
  callStatus: VoiceCallStatus;
  participants?: CallParticipantDoc[];
  conversationId?: ObjectId;
  contactId?: ObjectId;
  businessEntityId?: ObjectId;
  startedAt: Date;
  answeredAt?: Date;
  endedAt?: Date;
  duration?: number;
  recordingUrl?: string;
  egressId?: string;
  transcript?: Array<{
    id: string;
    timestamp: Date;
    speaker: 'caller' | 'agent';
    text: string;
    isPartial?: boolean;
    confidence?: number;
  }>;
  errorMessage?: string;
  language?: VoiceLanguage;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface LivekitJobMetadata {
  language: VoiceLanguage;
  voiceSessionId: string;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  environmentName: string;
}
export type CreateVoiceSessionInput = Omit<VoiceInboxSessionDoc, '_id'>;
export type CreateVoiceInboxInput = Omit<VoiceInboxDoc, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

export interface HandoverRequestDoc {
  reason: HandoverReason;

  otherReason?: string;

  urgencyLevel?: HandoverUrgency;

  requiredSkills?: string[];

  shortSummaryForHumanAgent: string;
}

export interface HandoverStateDoc {
  isActive: boolean;

  reason?: HandoverReason;

  customReason?: string;

  requestedAt?: Date;

  notifiedAt?: Date;

  acceptedAt?: Date;

  completedAt?: Date;

  assignedAgentId?: string;

  agentNotes?: string;
}
export interface HandoverNotificationDoc {
  conversationId: string;

  tenantId: ObjectId;

  reason: HandoverReason;

  customReason?: string;

  customerMessage?: string;

  businessEntityName?: string;

  customerName?: string;

  requestedAt: Date;

  contextData?: Record<string, unknown>;
}

export type CreateNativeInboxFacebookMessageInput = Omit<NativeInboxFacebookMessageDoc, '_id' | 'createdAt' | 'deletedAt'>;
export type CreateNativeInboxTelegramMessageInput = Omit<NativeInboxTelegramMessageDoc, '_id' | 'createdAt' | 'deletedAt'>;

export interface NativeInboxDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  name: string;
  channel: NativeInboxChannelType;
  status: NativeInboxStatus;
  credentials: NativeInboxChannelCredentialsDoc;
  webhookUrl: string;
  webhookSecret?: string;
  defaultAiReplyAssistantAssignment?: ConversationAiAssignmentDoc;
  workingHours?: string;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface NativeInboxChannelCredentialsDoc {
  // Facebook/Instagram (Meta)
  pageId?: string;
  accessToken?: string;
  appSecret?: string;
  tokenExpiresAt?: Date;
  lastTokenRefreshAt?: Date;
  lastWebhookReceivedAt?: Date;

  // WhatsApp
  phoneNumberId?: string;
  businessAccountId?: string;

  // Telegram
  botToken?: string;
  botUsername?: string;

  // Email
  imapHost?: string;
  imapPort?: number;
  smtpHost?: string;
  smtpPort?: number;
  emailUser?: string;
  emailPassword?: string;

  // Voice/Video
  voiceProvider?: string;
  voiceAccountSid?: string;
  voiceAuthToken?: string;
  voicePhoneNumber?: string;

  // API Channel
  widgetToken?: string;
  allowedDomains?: string[];
  apiKeyId?: string;

  // LiveKit Voice
  livekitApiUrl?: string;
  livekitApiKey?: string;
  livekitApiSecret?: string;
  livekitSipTrunkId?: string;
  livekitSipOutboundTrunkId?: string;
  livekitDispatchRuleId?: string;
}

export interface BaseNativeInboxMessageDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  conversationId: ObjectId;
  inboxId: ObjectId;
  direction: MessageDirection;
  status: MessageStatusEnum;
  text?: string;
  sender: NativeInboxMessageSenderDoc;
  attachedImages?: NativeInboxMessageImageAttachmentDoc[];
  attachedVideos?: NativeInboxMessageVideoAttachmentDoc[];
  attachedAudios?: NativeInboxMessageAudioAttachmentDoc[];
  attachedFiles?: NativeInboxMessageFileAttachmentDoc[];
  attachedLocations?: NativeInboxMessageLocationAttachmentDoc[];
  attachedContacts?: NativeInboxMessageContactAttachmentDoc[];
  attachedStickers?: NativeInboxMessageStickerAttachmentDoc[];
  externalId?: string;
  externalReplyToId?: string;
  visibleForCustomer: boolean;
  visibleForAi: boolean;
  metadata?: NativeInboxMessageMetadata;
  internalData?: NativeInboxInternalMessageDataDoc;
  createdAt: Date;
  deletedAt?: Date;
}

export interface NativeInboxMessageSenderDoc {
  id: string;
  type: SenderTypeEnum;
}

export interface NativeInboxInternalMessageDataDoc {
  type: InternalMessageType;
  event?: {
    type: string;
    timestamp: Date;
    actorId?: string;
    metadata?: Record<string, unknown>;
  };
  relatedEntityIds?: {
    conversationId?: string;
    contactId?: string;
    userId?: string;
    previousValue?: string;
    newValue?: string;
  };
  // Additional metadata
  metadata?: Record<string, unknown>;
}

export interface NativeInboxConversationDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  inboxId: ObjectId;
  contactId: ObjectId;
  channel: NativeInboxChannelType;
  aiReplyAssistantAssignment?: ConversationAiAssignmentDoc;
  customAttributes?: Record<string, unknown>;
  externalId: string;
  lastInboundMessage?: {
    text?: string;
    createdAt: Date;
  };
  lastOutboundMessage?: {
    text?: string;
    createdAt: Date;
  };
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface NativeInboxContactDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  name?: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  channelIdentifiers: NativeInboxChannelIdentifierDoc[];
  source: NativeInboxContactSource;
  customAttributes?: Record<string, unknown>;
  lastActivityAt?: Date;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}

export interface ConversationAiAssignmentDoc {
  businessEntityId: ObjectId;
  environmentName: string;
  assistantRole: AssistantRole;
  sendingMessageMode: SendingMessageMode;
  handover?: HandoverDataDoc;
}
export interface HandoverDataDoc {
  handedOverAt: Date;
  handedOverBy: string;
  reason: string;
}

export interface NativeInboxMessageStickerAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  filename?: string;
  size?: number;
  width?: number;
  height?: number;
  isAnimated?: boolean;
  isVideo?: boolean;
}

export interface NativeInboxMessageContactAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  phoneNumber: string;
  firstName: string;
  lastName?: string;
  vcard?: string;
}
export interface NativeInboxMessageLocationAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  latitude: number;
  longitude: number;
  address?: string;
  title?: string;
}
export interface NativeInboxMessageFileAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  filename?: string;
  size?: number;
  thumbnailUrl?: string;
}
export interface NativeInboxMessageAudioAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  filename?: string;
  size?: number;
  duration?: number;
  performer?: string;
  title?: string;
}
export interface NativeInboxMessageVideoAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  filename?: string;
  size?: number;
  thumbnailUrl?: string;
  duration?: number;
  width?: number;
  height?: number;
}
export interface NativeInboxMessageImageAttachmentDoc {
  url: string;
  gcsUrl?: string;
  mimeType?: string;
  filename?: string;
  size?: number;
  thumbnailUrl?: string;
  ocr?: NativeInboxMessageImageAttachmentOcrDoc;
}
export interface NativeInboxMessageImageAttachmentOcrDoc {
  metadata: NativeInboxMessageAttachmentOcrMetadataDoc;
  documentStructure: NativeInboxMessageAttachmentDocumentStructureDoc;
  textContent: NativeInboxMessageAttachmentTextContentDoc;
  visualElements?: NativeInboxMessageAttachmentVisualElementDoc[];
  keyInformation: NativeInboxMessageAttachmentKeyInformationDoc[];
  actionableItems?: NativeInboxMessageAttachmentActionableItemDoc[];
  summary: string;
  contextForLlm: string;
}
export interface NativeInboxMessageAttachmentActionableItemDoc {
  action: string;
  deadline?: string;
  contact?: string;
  reference?: string;
}

export interface NativeInboxMessageAttachmentKeyInformationDoc {
  category: ImageOcrKeyInformationCategory;
  value: string;
  context?: string;
}

export interface NativeInboxMessageAttachmentVisualElementDoc {
  type: ImageOcrVisualElementType;
  content: string;
  location?: string;
}

export interface NativeInboxMessageAttachmentTextContentDoc {
  rawText: string;
  structuredText?: string;
  handwrittenText?: string[];
  printedText?: string[];
}
export interface NativeInboxMessageAttachmentDocumentStructureDoc {
  documentTypeTags: ImageOcrDocumentTypeTag[];
  numberOfPages?: number;
  sections?: NativeInboxMessageAttachmentDocumentSectionDoc[];
  language?: string;
  isHandwritten?: boolean;
  isScanned?: boolean;
}
export interface NativeInboxMessageAttachmentDocumentSectionDoc {
  title: string;
  content: string;
}
export interface NativeInboxMessageAttachmentOcrMetadataDoc {
  imageQuality: ImageQuality;
  orientation?: ImageOrientation;
  estimatedTextDensity: TextDensity;
  hasVisualElements: boolean;
}
export interface NativeInboxChannelIdentifierDoc {
  channel: NativeInboxChannelType;
  identifier: string;
  username?: string;
}
export type NativeInboxPublic = Omit<NativeInboxDoc, 'credentials' | 'webhookSecret'>;
export type CreateNativeInboxContactInput = Omit<NativeInboxContactDoc, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;
export type CreateNativeInboxMessageInput = Omit<BaseNativeInboxMessageDoc, '_id' | 'createdAt' | 'deletedAt'>;
export type CreateNativeInboxConversationInput = Omit<NativeInboxConversationDoc, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'displayId'>;
export interface NativeInboxTelegramMessageDoc extends BaseNativeInboxMessageDoc {
  // The complete Telegram message object (as received from Telegram API)
  // Using structured TelegramMessageEvent format for better queryability
  events: (TelegramWebhookMessage)[];
}
export interface NativeInboxFacebookMessageDoc extends BaseNativeInboxMessageDoc {
  // The complete Facebook message object (as received from Meta API)
  events: FacebookWebhookMessage[];
}
export interface ChatwootInboxBridgeDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  name: string;

  isActive: boolean;

  parentExternalAccountId?: ObjectId; // Reference to ExternalChatwootAccount (for external bots)

  chatwootHost?: string; // Chatwoot host URL

  chatwootUserAdminToken?: string; // User admin API token for Chatwoot

  chatwootAccountId?: number; // Chatwoot account ID

  chatwootAgentBotId?: number;

  chatwootAgentBotAccessToken?: string; // Bot access token for Chatwoot

  createdChatwootInboxId?: number; // Only for internal quotyAI chatwoot. We use webhooks to receives messages and agentBot to send messages, normally we don't need inboxId stored in bridge.

  latestConnectedChatwootInboxId?: number; // Latest inbox ID that was connected/reconnected to the agent bot

  apiKeyId: ObjectId; // Reference to ApiKey for authentication

  assistantRole?: AssistantRole; // Role of the assistant (sales or accountant)

  businessEntityId?: ObjectId; // Reference to BusinessEntity (when role=SALES)

  environmentName?: string; // Code-base environment to load skills/config from (when role=SALES)

  managementUrl?: string; // URL to manage the bot in Chatwoot

  messengerUrl?: string; // URL to access the bot (e.g., t.me link for Telegram)

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}
export interface UnifiedConversationId {
  channel: UnifiedInboxChannelTypeEnum;
  value: string;
}
export interface ExternalChatwootReviewedConversationDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  accountId: string;

  inboxId: number;

  conversationId: number;

  reviewerNotes?: string;

  reviewerId?: string;

  reviewedAt: Date;

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}
// COLLECTION

export interface ExternalChatwootAccountDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  name: string;

  host: string; // Chatwoot instance host URL

  accountId: number; // Chatwoot account ID

  userAdminAccessToken: string; // Admin access token for the external account

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}

