export type Challan = {
  id: string;
  /** the number printed on the SMS or notice, as the rider typed it */
  number: string;
  amountPkr: number | null;
  /** the date on the notice, YYYY-MM-DD */
  date: string | null;
  paid: boolean;
  paidOn: string | null;
};

export type BikeDues = {
  bikeId: string;
  /** kept so the screen still reads correctly with no signal */
  bikeLabel: string;
  /** token tax is paid until this day (YYYY-MM-DD), as entered by the rider */
  tokenPaidUntil: string | null;
  /** when the rider last changed the token tax date */
  tokenUpdatedAt: number | null;
  /** ids of the scheduled local reminders */
  reminderIds: string[];
  challans: Challan[];
};
