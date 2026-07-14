import { getLogger } from '@logtape/logtape';
import { SendTelegramMessageResult } from '../../../schemas/omnichannel/telegram.schema.js';

/**
 * Telegram Bot API response types
 */
interface TelegramApiResponse<T = unknown> {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
}

interface TelegramMessageResponse {
  message_id: number;
  date: number;
  chat: {
    id: number;
    type: string;
  };
  text?: string;
}

interface TelegramFileResponse {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
}

interface TelegramUserResponse {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
}

/**
 * Options for sending a message
 */
interface SendMessageOptions {
  replyToMessageId?: number;
  parseMode?: 'HTML' | 'Markdown' | 'MarkdownV2';
  disableWebPagePreview?: boolean;
  protectContent?: boolean;
  allowSendingWithoutReply?: boolean;
}

/**
 * Options for reply keyboard
 */
interface ReplyKeyboardOptions {
  resizeKeyboard?: boolean;
  oneTimeKeyboard?: boolean;
  selective?: boolean;
  inputFieldPlaceholder?: string;
}

/**
 * Inline keyboard button
 */
interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
  switch_inline_query?: string;
  switch_inline_query_current_chat?: string;
}

/**
 * Keyboard button for reply keyboard
 */
interface KeyboardButton {
  text: string;
  request_contact?: boolean;
  request_location?: boolean;
}

/**
 * Telegram contact object
 */
interface TelegramContact {
  phone_number: string;
  first_name: string;
  last_name?: string;
  user_id?: number;
  vcard?: string;
}

/**
 * Chat action types for sendChatAction
 */
export enum TelegramChatAction {
  TYPING = 'typing',
  UPLOAD_PHOTO = 'upload_photo',
  RECORD_VIDEO = 'record_video',
  UPLOAD_VIDEO = 'upload_video',
  RECORD_VOICE = 'record_voice',
  UPLOAD_VOICE = 'upload_voice',
  UPLOAD_DOCUMENT = 'upload_document',
  CHOOSE_STICKER = 'choose_sticker',
  FIND_LOCATION = 'find_location',
  RECORD_VIDEO_NOTE = 'record_video_note',
  UPLOAD_VIDEO_NOTE = 'upload_video_note',
}

/**
 * Telegram SDK Service
 * 
 * Low-level API communication with Telegram Bot API.
 * Handles message sending, keyboard interactions, and file operations.
 * Does NOT handle attachment processing - use OmnichannelMessageAttachmentsService for that.
 */
export class TelegramSdkService {
  private readonly logger = getLogger(TelegramSdkService.name);
  private readonly apiBaseUrl = 'https://api.telegram.org/bot';

  /**
   * Build the full API URL for a bot token and method
   */
  private buildApiUrl(botToken: string, method: string): string {
    return `${this.apiBaseUrl}${botToken}/${method}`;
  }

  /**
   * Make a request to the Telegram Bot API
   */
  private async makeApiRequest<T>(
    botToken: string,
    method: string,
    body: Record<string, unknown>,
  ): Promise<TelegramApiResponse<T>> {
    this.logger.debug(`makeApiRequest called: ${method}`);
    try {
      const url = this.buildApiUrl(botToken, method);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json() as TelegramApiResponse<T>;
      this.logger.debug(`makeApiRequest ${method} result: ${data.ok ? 'OK' : 'FAILED'} ${data.description || ''}`);
      return data;
    } catch (error) {
      this.logger.error('makeApiRequest ERROR {*}', { method, error });
      return {
        ok: false,
        description: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get bot information
   */
  async getBotInfo(botToken: string): Promise<TelegramUserResponse | null> {
    try {
      const response = await this.makeApiRequest<TelegramUserResponse>(
        botToken,
        'getMe',
        {},
      );

      if (!response.ok) {
        this.logger.error('Telegram getMe error', { error: response.description });
        return null;
      }

      return response.result || null;
    } catch (error) {
      this.logger.error('Error getting bot info {*}', { error });
      return null;
    }
  }

  /**
   * Validate a bot token by calling getMe
   */
  async validateBotToken(botToken: string): Promise<boolean> {
    const botInfo = await this.getBotInfo(botToken);
    return botInfo !== null && botInfo.is_bot === true;
  }

  /**
   * Get file information and download path
   */
  async getFile(botToken: string, fileId: string): Promise<TelegramFileResponse | null> {
    try {
      const response = await this.makeApiRequest<TelegramFileResponse>(
        botToken,
        'getFile',
        { file_id: fileId },
      );

      if (!response.ok) {
        this.logger.error('Telegram getFile error', { error: response.description });
        return null;
      }

      return response.result || null;
    } catch (error) {
      this.logger.error('Error getting file {*}', { error });
      return null;
    }
  }

  /**
   * Get the full download URL for a file
   */
  getFileDownloadUrl(botToken: string, filePath: string): string {
    return `https://api.telegram.org/file/bot${botToken}/${filePath}`;
  }

  /**
   * Set webhook for the bot
   */
  async setWebhook(
    botToken: string,
    webhookUrl: string,
    secretToken?: string,
  ): Promise<boolean> {
    try {
      const body: Record<string, unknown> = {
        url: webhookUrl,
        allowed_updates: ['message', 'edited_message', 'callback_query'],
      };

      if (secretToken) {
        body.secret_token = secretToken;
      }

      const response = await this.makeApiRequest<boolean>(
        botToken,
        'setWebhook',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram setWebhook error', { error: response.description });
        return false;
      }

      return response.result === true;
    } catch (error) {
      this.logger.error('Error setting webhook {*}', { error });
      return false;
    }
  }

  /**
   * Delete webhook for the bot
   */
  async deleteWebhook(botToken: string, dropPendingUpdates?: boolean): Promise<boolean> {
    try {
      const body: Record<string, unknown> = {};
      if (dropPendingUpdates !== undefined) {
        body.drop_pending_updates = dropPendingUpdates;
      }

      const response = await this.makeApiRequest<boolean>(
        botToken,
        'deleteWebhook',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram deleteWebhook error', { error: response.description });
        return false;
      }

      return response.result === true;
    } catch (error) {
      this.logger.error('Error deleting webhook {*}', { error });
      return false;
    }
  }

  /**
   * Get webhook info for the bot
   */
  async getWebhookInfo(botToken: string): Promise<{
    url: string;
    has_custom_certificate: boolean;
    pending_update_count: number;
    ip_address?: string;
    last_error_date?: number;
    last_error_message?: string;
  } | null> {
    try {
      const response = await this.makeApiRequest<{
        url: string;
        has_custom_certificate: boolean;
        pending_update_count: number;
        ip_address?: string;
        last_error_date?: number;
        last_error_message?: string;
      }>(botToken, 'getWebhookInfo', {});

      if (!response.ok) {
        this.logger.error('Telegram getWebhookInfo error', { error: response.description });
        return null;
      }

      return response.result || null;
    } catch (error) {
      this.logger.error('Error getting webhook info {*}', { error });
      return null;
    }
  }

  /**
   * Send a chat action (typing indicator, upload status, etc.)
   */
  async sendChatAction(
    botToken: string,
    chatId: string | number,
    action: TelegramChatAction,
  ): Promise<boolean> {
    try {
      const response = await this.makeApiRequest<boolean>(
        botToken,
        'sendChatAction',
        {
          chat_id: chatId,
          action: action,
        },
      );

      if (!response.ok) {
        this.logger.error('Telegram sendChatAction error', { error: response.description });
        return false;
      }

      return response.result === true;
    } catch (error) {
      this.logger.error('Error sending chat action {*}', { error });
      return false;
    }
  }

  /**
   * Answer a callback query (inline keyboard button click)
   */
  async answerCallbackQuery(
    botToken: string,
    callbackQueryId: string,
    text?: string,
    showAlert?: boolean,
    url?: string,
  ): Promise<boolean> {
    try {
      const body: Record<string, unknown> = {
        callback_query_id: callbackQueryId,
      };

      if (text) body.text = text;
      if (showAlert !== undefined) body.show_alert = showAlert;
      if (url) body.url = url;

      const response = await this.makeApiRequest<boolean>(
        botToken,
        'answerCallbackQuery',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram answerCallbackQuery error', { error: response.description });
        return false;
      }

      return response.result === true;
    } catch (error) {
      this.logger.error('Error answering callback query {*}', { error });
      return false;
    }
  }

  // ============================================================================
  // Message sending methods
  // ============================================================================

  /**
   * Send a text message to a chat
   */
  async sendMessage(
    botToken: string,
    chatId: string | number,
    text: string,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        text: text,
      };

      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;
      if (options?.disableWebPagePreview !== undefined) body.disable_web_page_preview = options.disableWebPagePreview;
      if (options?.protectContent !== undefined) body.protect_content = options.protectContent;
      if (options?.allowSendingWithoutReply !== undefined) body.allow_sending_without_reply = options.allowSendingWithoutReply;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendMessage',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendMessage error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending message {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a photo to a chat
   */
  async sendPhoto(
    botToken: string,
    chatId: string | number,
    photo: string,
    caption?: string,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        photo: photo,
      };

      if (caption) body.caption = caption;
      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendPhoto',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendPhoto error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending photo {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a document to a chat
   */
  async sendDocument(
    botToken: string,
    chatId: string | number,
    document: string,
    caption?: string,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        document: document,
      };

      if (caption) body.caption = caption;
      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendDocument',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendDocument error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending document {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a video to a chat
   */
  async sendVideo(
    botToken: string,
    chatId: string | number,
    video: string,
    caption?: string,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        video: video,
      };

      if (caption) body.caption = caption;
      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendVideo',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendVideo error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending video {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send an audio file to a chat
   */
  async sendAudio(
    botToken: string,
    chatId: string | number,
    audio: string,
    caption?: string,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        audio: audio,
      };

      if (caption) body.caption = caption;
      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendAudio',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendAudio error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending audio {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a voice message to a chat
   */
  async sendVoice(
    botToken: string,
    chatId: string | number,
    voice: string,
    caption?: string,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        voice: voice,
      };

      if (caption) body.caption = caption;
      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendVoice',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendVoice error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending voice {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a location to a chat
   */
  async sendLocation(
    botToken: string,
    chatId: string | number,
    latitude: number,
    longitude: number,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        latitude: latitude,
        longitude: longitude,
      };

      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendLocation',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendLocation error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending location {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a contact to a chat
   */
  async sendContact(
    botToken: string,
    chatId: string | number,
    contact: TelegramContact,
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        phone_number: contact.phone_number,
        first_name: contact.first_name,
      };

      if (contact.last_name) body.last_name = contact.last_name;
      if (contact.vcard) body.vcard = contact.vcard;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendContact',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendContact error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending contact {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send an inline keyboard to a chat
   */
  async sendInlineKeyboard(
    botToken: string,
    chatId: string | number,
    text: string,
    keyboard: InlineKeyboardButton[][],
    options?: SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        text: text,
        reply_markup: { inline_keyboard: keyboard },
      };

      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;
      if (options?.disableWebPagePreview !== undefined) body.disable_web_page_preview = options.disableWebPagePreview;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendMessage',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendInlineKeyboard error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending inline keyboard {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Send a reply keyboard to a chat
   */
  async sendReplyKeyboard(
    botToken: string,
    chatId: string | number,
    text: string,
    keyboard: KeyboardButton[][],
    options?: ReplyKeyboardOptions & SendMessageOptions,
  ): Promise<SendTelegramMessageResult> {
    try {
      const replyMarkup: Record<string, unknown> = { keyboard: keyboard };

      if (options?.resizeKeyboard !== undefined) replyMarkup.resize_keyboard = options.resizeKeyboard;
      if (options?.oneTimeKeyboard !== undefined) replyMarkup.one_time_keyboard = options.oneTimeKeyboard;
      if (options?.selective !== undefined) replyMarkup.selective = options.selective;
      if (options?.inputFieldPlaceholder) replyMarkup.input_field_placeholder = options.inputFieldPlaceholder;

      const body: Record<string, unknown> = {
        chat_id: chatId,
        text: text,
        reply_markup: replyMarkup,
      };

      if (options?.parseMode) body.parse_mode = options.parseMode;
      if (options?.replyToMessageId) body.reply_to_message_id = options.replyToMessageId;
      if (options?.disableWebPagePreview !== undefined) body.disable_web_page_preview = options.disableWebPagePreview;

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendMessage',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram sendReplyKeyboard error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error sending reply keyboard {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Remove the reply keyboard from a chat
   */
  async removeKeyboard(
    botToken: string,
    chatId: string | number,
    text: string,
    selective?: boolean,
  ): Promise<SendTelegramMessageResult> {
    try {
      const body: Record<string, unknown> = {
        chat_id: chatId,
        text: text,
        reply_markup: { remove_keyboard: true, selective: selective ?? false },
      };

      const response = await this.makeApiRequest<TelegramMessageResponse>(
        botToken,
        'sendMessage',
        body,
      );

      if (!response.ok) {
        this.logger.error('Telegram removeKeyboard error', { error: response.description });
        return { success: false, error: response.description || 'Unknown error' };
      }

      return {
        success: true,
        messageId: response.result?.message_id?.toString(),
        chatId: response.result?.chat.id.toString(),
      };
    } catch (error) {
      this.logger.error('Error removing keyboard {*}', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
}
