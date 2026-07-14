import { inject, injectable } from 'tsyringe';
import { ChangeStream, ChangeStreamDocument, Collection, ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import { QuotyAIMongoDb } from '../../config/database.config.js';
import { eventBus } from '../../services/event-bus.js';

@injectable()
export class ChangeStreamWatcher {
  private readonly logger = getLogger('ChangeStreamWatcher');
  private streams: ChangeStream[] = [];

  constructor(private db: QuotyAIMongoDb) {}

  start() {
    this.logger.info('Starting Change Stream watcher...');
    this.watchConversations();
    this.watchTelegramMessages();
    this.watchFacebookMessages();
    this.watchAssistants();
    this.watchBusinessEntities();
    this.watchTenants();
    this.logger.info('Change Stream watcher started for 6 collections');
  }

  stop() {
    this.logger.info('Stopping Change Stream watcher...');
    for (const stream of this.streams) {
      stream.close().catch(() => {});
    }
    this.streams = [];
    this.logger.info('Change Stream watcher stopped');
  }

  private watchConversations() {
    this.watch(this.db.nativeInboxConversationsCollection, 'conversations', (change) => {
      if (change.operationType === 'insert') {
        const doc = change.fullDocument!;
        eventBus.emit('conversation:created', {
          conversationId: doc._id,
          tenantId: doc.tenantId,
        });
      } else if (change.operationType === 'update' || change.operationType === 'replace') {
        const doc = (change as any).fullDocument;
        if (doc) {
          eventBus.emit('conversation:updated', {
            conversationId: doc._id,
            tenantId: doc.tenantId,
          });
        }
      } else if (change.operationType === 'delete') {
        eventBus.emit('conversation:deleted', {
          conversationId: change.documentKey._id,
          tenantId: new ObjectId(),
        });
      }
    });
  }

  private watchTelegramMessages() {
    this.watch(this.db.telegramRawMessagesCollection, 'telegram-messages', (change) => {
      if (change.operationType === 'insert') {
        const doc = change.fullDocument!;
        eventBus.emit('message:new', {
          messageId: doc._id,
          conversationId: doc.conversationId,
          inboxId: doc.inboxId,
          tenantId: doc.tenantId,
          channel: 'telegram',
        });
      }
    });
  }

  private watchFacebookMessages() {
    this.watch(this.db.facebookRawMessagesCollection, 'facebook-messages', (change) => {
      if (change.operationType === 'insert') {
        const doc = change.fullDocument!;
        eventBus.emit('message:new', {
          messageId: doc._id,
          conversationId: doc.conversationId,
          inboxId: doc.inboxId,
          tenantId: doc.tenantId,
          channel: 'facebook',
        });
      }
    });
  }

  private watchAssistants() {
    this.watch(this.db.salesAssistantsCollection, 'assistants', (change) => {
      if (change.operationType === 'insert') {
        const doc = change.fullDocument!;
        eventBus.emit('assistant:created', {
          salesAssistantId: doc._id,
          tenantId: doc.tenantId,
        });
      } else if (change.operationType === 'update' || change.operationType === 'replace') {
        const doc = (change as any).fullDocument;
        if (doc) {
          eventBus.emit('assistant:updated', {
            salesAssistantId: doc._id,
            tenantId: doc.tenantId,
          });
          // Detect activation/deactivation
          if (change.operationType === 'update' && change.updateDescription?.updatedFields?.isActive !== undefined) {
            const event = doc.isActive ? 'assistant:activated' : 'assistant:deactivated';
            eventBus.emit(event, {
              salesAssistantId: doc._id,
              tenantId: doc.tenantId,
            });
          }
        }
      }
    });
  }

  private watchBusinessEntities() {
    this.watch(this.db.businessEntitiesCollection, 'business-entities', (change) => {
      if (change.operationType === 'insert') {
        const doc = change.fullDocument!;
        eventBus.emit('business:created', {
          businessEntityId: doc._id,
          tenantId: doc.tenantId,
        });
      } else if (change.operationType === 'update' || change.operationType === 'replace') {
        const doc = (change as any).fullDocument;
        if (doc) {
          eventBus.emit('business:updated', {
            businessEntityId: doc._id,
            tenantId: doc.tenantId,
          });
        }
      }
    });
  }

  private watchTenants() {
    this.watch(this.db.tenantsCollection, 'tenants', (change) => {
      if (change.operationType === 'insert') {
        const doc = change.fullDocument!;
        eventBus.emit('tenant:created', {
          tenantId: doc._id,
        });
      }
    });
  }

  private watch(
    collection: Collection<any>,
    name: string,
    handler: (change: ChangeStreamDocument) => void,
  ) {
    try {
      const stream = collection.watch([], { fullDocument: 'updateLookup' });
      stream.on('change', handler);
      stream.on('error', (error) => {
        this.logger.error(`Change Stream error on {name}: {error}`, { name, error: error.message });
      });
      this.streams.push(stream);
      this.logger.debug(`Watching change stream for {name}`, { name });
    } catch (error) {
      this.logger.error(`Failed to start Change Stream for {name}: {error}`, { name, error: String(error) });
    }
  }
}
