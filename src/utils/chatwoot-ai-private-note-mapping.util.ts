import { ChatwootPrivateNoteCategory } from "../schemas/enums.schema";

/**
 * Private note format configuration
 */
export interface ChatwootPrivateNoteFormat {
  prefix: string;
  formatContent: (content: string, metadata?: Record<string, any>) => string;
}

/**
 * Private note format configurations
 */
export const CHATWOOT_PRIVATE_NOTE_FORMATS: Record<ChatwootPrivateNoteCategory, ChatwootPrivateNoteFormat> = {
  [ChatwootPrivateNoteCategory.USER_OCR_ATTACHMENT]: {
    prefix: '[USER_OCR_ATTACHMENT]',
    formatContent: (content: string) => {
      return `${CHATWOOT_PRIVATE_NOTE_FORMATS[ChatwootPrivateNoteCategory.USER_OCR_ATTACHMENT].prefix}\n${content}`;
    }
  },
  [ChatwootPrivateNoteCategory.AI_SILENT_RESPONSE]: {
    prefix: '[AI_SILENT_RESPONSE]',
    formatContent: (content: string) => {
      return `${CHATWOOT_PRIVATE_NOTE_FORMATS[ChatwootPrivateNoteCategory.AI_SILENT_RESPONSE].prefix}\n${content}`;
    }
  },
  [ChatwootPrivateNoteCategory.ERROR]: {
    prefix: '[ERROR]',
    formatContent: (content: string) => {
      return `${CHATWOOT_PRIVATE_NOTE_FORMATS[ChatwootPrivateNoteCategory.ERROR].prefix}\n${content}`;
    }
  },
  [ChatwootPrivateNoteCategory.SYSTEM]: {
    prefix: '[SYSTEM]',
    formatContent: (content: string) => {
      return `${CHATWOOT_PRIVATE_NOTE_FORMATS[ChatwootPrivateNoteCategory.SYSTEM].prefix}\n${content}`;
    }
  },
  [ChatwootPrivateNoteCategory.HANDOVER]: {
    prefix: '[HANDOVER]',
    formatContent: (content: string) => {
      return `${CHATWOOT_PRIVATE_NOTE_FORMATS[ChatwootPrivateNoteCategory.HANDOVER].prefix}\n${content}`;
    }
  }
};
