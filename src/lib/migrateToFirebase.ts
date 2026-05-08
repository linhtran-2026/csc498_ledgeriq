import { collection, doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import backupData from '../../supabase-data-backup.json';

export async function migrateDataToFirebase() {
  try {
    const batch = writeBatch(db);

    console.log('Migrating categories...');
    for (const category of backupData.categories) {
      const categoryRef = doc(db, 'categories', category.id);
      batch.set(categoryRef, {
        name: category.name,
        type: category.type,
        createdAt: category.created_at
      });
    }

    console.log('Migrating user profiles...');
    for (const profile of backupData.user_profiles) {
      const profileRef = doc(db, 'user_profiles', profile.id);
      batch.set(profileRef, {
        email: profile.email,
        createdAt: profile.created_at,
        updatedAt: profile.updated_at
      });
    }

    console.log('Migrating transactions...');
    for (const transaction of backupData.transactions) {
      const transactionRef = doc(collection(db, 'transactions'));
      batch.set(transactionRef, transaction);
    }

    console.log('Migrating financial goals...');
    for (const goal of backupData.financial_goals) {
      const goalRef = doc(collection(db, 'financial_goals'));
      batch.set(goalRef, goal);
    }

    await batch.commit();
    console.log('Migration completed successfully!');
    return { success: true, message: 'Data migrated successfully' };
  } catch (error) {
    console.error('Migration failed:', error);
    return { success: false, error };
  }
}
