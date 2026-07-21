import { ObjectId } from 'mongodb';
import { AssistantTone, HandoverSensitivity, PitchIntensity, SendingMessageMode } from '../schemas/enums.schema';
import { UnifiedConversationId } from './omnichannel.collections';
import { HandoverStateDoc } from './omnichannel.collections';
import { QuoteResult } from './common.collections';
import { LlmConversationHistoryMessage } from '../schemas/common.schema';

export interface SalesAssistantQuickConfigDoc {
  displayBusinessName?: string;

  displayAssistantName?: string;

  impersonateHumanAssistant?: boolean;

  checkExternalAvailability?: boolean;

  canQuote?: boolean;

  makeReservations?: boolean;

  provideIntroduction?: boolean;

  tone?: AssistantTone;

  pitchIntensity?: PitchIntensity;

  handoverSensitivity?: HandoverSensitivity;

  preferredLanguageCode?: string;

  sendingMessageMode?: SendingMessageMode;

  notifyCustomerBeforeHandover?: boolean;
}


export interface SalesAssistantConversationStateDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  conversationId: UnifiedConversationId;

  createdAt: Date;

  updatedAt: Date;

  customerName?: string;

  activeBusinessEntityId?: string;

  latestQuoteResult?: QuoteResult;

  latestCustomerOrderInputParameters?: Record<string, unknown>;

  sentAttachmentsInstructionsIds?: string[];

  handoverState?: HandoverStateDoc;
}

export interface ManagementNotificationReceiverSettingsDoc {
  inboxBridgeId: string;
  chatwootConversationId: number;
}

export interface BusinessEntityManagementConfigDoc {
  whitelistedUserHandles?: string[];

  notifyHandoverEvents?: boolean;

  handoverEventReceivers?: ManagementNotificationReceiverSettingsDoc[];
}

export interface SalesAssistantPlaygroundTestDialogDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  name: string;

  description?: string;

  messages: LlmConversationHistoryMessage[];

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}

export interface SalesAssistantLoadedSkill {
  skillId: string;
  skillName: string;
  lockedBy?: string;
  skillContent: string;
  generatedCode: string;
}

