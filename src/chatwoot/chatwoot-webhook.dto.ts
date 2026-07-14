export class ChatwootAccount {
  id?: number;

  name?: string;
}

export class ChatwootInbox {
  id?: number;

  name?: string;
}

export class ChatwootContactInbox {
  id?: number;

  contact_id?: number;

  inbox_id?: number;

  source_id?: string;

  created_at?: string;

  updated_at?: string;

  hmac_verified?: boolean;

  pubsub_token?: string;
}

export class ChatwootSender {
  account?: ChatwootAccount;

  additional_attributes?: Record<string, any>;

  avatar?: string;

  custom_attributes?: Record<string, any>;

  email?: string;

  id?: number;

  identifier?: string;

  name?: string;

  phone_number?: string;

  thumbnail?: string;

  blocked?: boolean;

  type?: string;
}

export class ChatwootMessageMeta {
  sender?: ChatwootSender;

  assignee?: any;

  team?: any;

  hmac_verified?: boolean;
}

export class ChatwootAttachment {
  id?: number;

  message_id?: number;

  file_type?: string;

  account_id?: number;

  extension?: string;

  data_url?: string;

  thumb_url?: string;

  file_size?: number;

  width?: number;

  height?: number;
}

export class ChatwootContentAttributes {
  in_reply_to_external_id?: string;

  in_reply_to?: number;
}

export class ChatwootMessage {
  id?: number;

  content?: string;

  account_id?: number;

  inbox_id?: number;

  conversation_id?: number;

  message_type?: number;

  created_at?: number;

  updated_at?: string;

  private?: boolean;

  status?: string;

  source_id?: string;

  content_type?: string;

  content_attributes?: ChatwootContentAttributes;

  sender_type?: string;

  sender_id?: number;

  external_source_ids?: Record<string, any>;

  additional_attributes?: Record<string, any>;

  processed_message_content?: string;

  sentiment?: Record<string, any>;

  conversation?: Record<string, any>;

  attachments?: ChatwootAttachment[];

  sender?: ChatwootSender;
}

export interface ChatwootConversation {
  id: number;

  inbox_id?: number;

  additional_attributes?: Record<string, any>;

  can_reply?: boolean;

  channel?: string;

  contact_inbox?: ChatwootContactInbox;

  messages?: ChatwootMessage[];

  labels?: string[];

  meta?: ChatwootMessageMeta;

  status?: string;

  custom_attributes?: Record<string, any>;

  snoozed_until?: any;

  unread_count?: number;

  first_reply_created_at?: any;

  priority?: any;

  waiting_since?: number;

  agent_last_seen_at?: number;

  contact_last_seen_at?: number;

  last_activity_at?: number;

  timestamp?: number;

  created_at?: number;

  updated_at?: number;
}

export type ChatwootWebhookPayload = {
  account?: ChatwootAccount;

  additional_attributes?: Record<string, any>;

  content_attributes?: ChatwootContentAttributes;

  content_type?: string;

  content?: string;

  conversation: ChatwootConversation;

  created_at?: string;

  id?: number;

  inbox?: ChatwootInbox;

  message_type?: string;

  private?: boolean;

  sender?: ChatwootSender;

  source_id?: string;

  attachments?: ChatwootAttachment[];

  event?: string;
  
  sender_type?: string;
}
