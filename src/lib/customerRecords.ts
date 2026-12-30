import type { Client } from '../../types';

export type CustomerRecordGroup = Client & {
  duplicateIds: string[];
};

export const normalizeCustomerName = (name: string): string =>
  name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export const groupDuplicateCustomers = (clients: Client[]): CustomerRecordGroup[] => {
  const grouped = new Map<string, CustomerRecordGroup>();

  for (const client of clients) {
    if (client.type !== 'customer') continue;
    const key = normalizeCustomerName(client.name || '');
    if (!key) {
      grouped.set(`id:${client.id}`, { ...client, duplicateIds: [client.id] });
      continue;
    }

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { ...client, duplicateIds: [client.id] });
      continue;
    }

    existing.duplicateIds.push(client.id);
    if (!existing.responsiblePerson && client.responsiblePerson) existing.responsiblePerson = client.responsiblePerson;
    if (!existing.phone && client.phone) existing.phone = client.phone;
    if (!existing.email && client.email) existing.email = client.email;
  }

  return Array.from(grouped.values());
};
