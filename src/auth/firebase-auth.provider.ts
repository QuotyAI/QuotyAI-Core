import admin from 'firebase-admin';
import { AuthProvider, AuthUser, CustomClaims, CreateUserOptions } from './auth-provider.interface.js';

export class FirebaseAuthProvider implements AuthProvider {
  name = 'firebase';

  async verifyToken(token: string): Promise<AuthUser> {
    try {
      const decodedToken = await admin.auth().verifyIdToken(token);

      return {
        externalId: decodedToken.uid,
        email: decodedToken.email || '',
        emailVerified: decodedToken.email_verified || false,
        role: decodedToken.role || 'user',
        provider: 'firebase',
        metadata: {
          creationTime: decodedToken.auth_time ? new Date(decodedToken.auth_time * 1000).toISOString() : undefined,
          lastSignInTime: decodedToken.auth_time ? new Date(decodedToken.auth_time * 1000).toISOString() : undefined,
        },
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`Firebase token verification failed: ${errMsg}`);
    }
  }

  async getUserById(id: string): Promise<AuthUser | null> {
    try {
      const userRecord = await admin.auth().getUser(id);

      return {
        externalId: userRecord.uid,
        email: userRecord.email || '',
        emailVerified: userRecord.emailVerified,
        role: (userRecord.customClaims as CustomClaims)?.role || 'user',
        provider: 'firebase',
        metadata: {
          creationTime: userRecord.metadata.creationTime,
          lastSignInTime: userRecord.metadata.lastSignInTime,
        },
      };
    } catch (error) {
      // Firebase errors have a 'code' property
      const firebaseError = error as { code?: string; message?: string };
      if (firebaseError.code === 'auth/user-not-found') {
        return null;
      }
      const errMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to get Firebase user: ${errMsg}`);
    }
  }

  async createUser(email: string, password: string, options?: CreateUserOptions): Promise<AuthUser> {
    try {
      const userRecord = await admin.auth().createUser({
        email,
        password,
        ...options,
      });

      // Set custom claims if provided
      if (options?.role || options?.tenantId) {
        await admin.auth().setCustomUserClaims(userRecord.uid, {
          role: options.role || 'user',
          tenantId: options.tenantId,
        });
      }

      return {
        externalId: userRecord.uid,
        email: userRecord.email || '',
        emailVerified: userRecord.emailVerified,
        role: options?.role || 'user',
        provider: 'firebase',
        metadata: {
          creationTime: userRecord.metadata.creationTime,
          lastSignInTime: userRecord.metadata.lastSignInTime,
        },
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to create Firebase user: ${errMsg}`);
    }
  }

  async deleteUser(id: string): Promise<void> {
    try {
      await admin.auth().deleteUser(id);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to delete Firebase user: ${errMsg}`);
    }
  }
}
