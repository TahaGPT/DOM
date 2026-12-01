export type DocType = 'licence' | 'registration' | 'insurance' | 'permit' | 'tokenTax';
export const RIDER_DOC_TYPES: DocType[] = ['licence'];
export const BIKE_DOC_TYPES: DocType[] = ['registration', 'insurance', 'permit', 'tokenTax'];

export type PaperDoc = {
  id: string;
  type: DocType;
  /** null for the rider's own documents (licence) */
  bikeId: string | null;
  /** kept on the document so it still reads correctly with no signal and after the bike is renamed or removed */
  bikeLabel: string | null;
  /** files inside DOM's private storage (front, back) */
  photos: string[];
  /** private; never shown in lists */
  number: string;
  issueDate: string | null;
  expiryDate: string | null;
  note: string;
  /** ids of the scheduled local reminders */
  reminderIds: string[];
  updatedAt: number;
};
