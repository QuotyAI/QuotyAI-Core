import { ObjectId } from 'mongodb';
import { Currency } from '../handbooks/currencies.handbook.js';
import { PaymentMethod, ReceiptType, SocialMediaPlatform, Industry, IntegrationType, DialogQuality, SkillLanguage, FactTagEnum, ImageQuality, TextDensity, ImageOrientation } from '../schemas/enums.schema.js';
import { ExtractedEntity } from '../schemas/businesses/ocr.schema.js';
import { BusinessEntityManagementConfigDoc, ManagementNotificationReceiverSettingsDoc, SalesAssistantQuickConfigDoc } from './assistants.collections.js';
import { Money, ReceiptMenuItemDoc } from './common.collections.js';
import { BusinessCodeBaseHeadDoc } from './business-code-base.collections.js';

export interface BusinessEntityDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  name: string;

  primaryIndustry: Industry;

  secondaryIndustries?: Industry[];

  skillsPrimaryLanguageCode: SkillLanguage;

  skillsSecondaryLanguageCodes?: SkillLanguage[];

  currency?: Currency;

  timezone?: string;

  customAttributes?: Record<string, unknown>;

  salesAssistantQuickConfig?: SalesAssistantQuickConfigDoc;

  managementConfig?: BusinessEntityManagementConfigDoc;

  notificationSettings?: ManagementNotificationReceiverSettingsDoc[];

  codeBase?: BusinessCodeBaseHeadDoc;

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}

export interface GoogleCalendarIntegrationSettingsDoc {
  accessToken?: string;
  refreshToken?: string;
  expiryDate?: number;
  selectedCalendarIds?: string[];
  aiInstructions?: string;
}

export interface BusinessEntityIntegrationDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  integrationType: IntegrationType;

  settings: GoogleCalendarIntegrationSettingsDoc;

  createdAt: Date;

  updatedAt?: Date;
}

export interface GoogleCalendarSettingsDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  accessToken: string;

  refreshToken: string;

  expiryDate: number;

  selectedCalendarIds?: string[];

  aiInstructions?: string;

  createdAt: Date;

  updatedAt?: Date;
}

export interface BusinessEntitySocialMediaDataDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  platform: SocialMediaPlatform;

  pageUrl: string;

  handle?: string; // extracted handle/username

  rawData: Record<string, unknown>; // unstructured data from the API

  parsedData?: Record<string, unknown>; // structured data parsed from the API

  isProcessed: boolean; // whether this data has been processed into structured data

  scrapedAt: Date;

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}

export interface CuratedDialogExampleDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  chatwootConversationId?: number;

  chatwootMessageIds?: number[];

  sourceBotId: ObjectId;

  content: string;

  userMessage?: string;

  userMessageVectorEmbedding?: number[];

  alternativeUserMessage1?: string;

  alternativeUserMessageVectorEmbedding1?: number[];

  alternativeUserMessage2?: string;

  alternativeUserMessageVectorEmbedding2?: number[];

  alternativeUserMessage3?: string;

  alternativeUserMessageVectorEmbedding3?: number[];

  agentResponse?: string;

  language?: string;

  intent?: string;

  entities?: string;

  tags: FactTagEnum[];

  quality: DialogQuality;

  curatorNotes?: string;

  embeddingModelVersion?: number;

  createdAt: Date;

  deletedAt?: Date;
}

export interface BusinessEntityAttachmentFileDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  filename: string;

  originalName: string;

  mimeType: string;

  fileUrl: string; // GCP Storage URL for the file

  previewUrl?: string; // GCP Storage URL for the preview/thumbnail

  uploadedBy?: string;

  uploadedAt?: Date;

  lastUsedAt?: Date;

  deletedAt?: Date;

  generatedName?: string;

  generatedDescription?: string;

  extractedFullText?: string;

  extractedEntities?: ExtractedEntity[];

  extractedConfidence?: number;
}

export interface BusinessEntityReceiptDoc {
  _id: ObjectId;

  tenantId: ObjectId;

  businessEntityId: ObjectId;

  receiptId?: string;

  description?: string;

  type: ReceiptType;

  totalAmount?: Money;

  items?: ReceiptMenuItemDoc[];

  vendorName?: string;

  receiptDateTime?: Date;

  chatwootMessageId?: number;

  chatwootConversationId?: number;

  incompleteRemindersCount?: number;

  incompleteReminderSentAt?: Date;

  ocrMetadata?: {
    imageQuality: ImageQuality;
    estimatedTextDensity: TextDensity;
    hasVisualElements: boolean;
    orientation?: ImageOrientation;
  };

  paymentMethod?: PaymentMethod;

  createdAt: Date;

  updatedAt?: Date;

  deletedAt?: Date;
}
